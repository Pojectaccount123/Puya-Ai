"""The brain: MeiteiLon-2B, answering in Meitei Mayek."""
from __future__ import annotations

import re
import sys
from pathlib import Path

import torch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from training.chat_format import IM_END, render_prompt, split_reasoning  # noqa: E402

DEFAULT_MODEL = "Chingkheinganba/qwen3.5-2b-mayek16k-sft"
SENTENCE_END = re.compile(r"(?<=[꯫।.!?])\s+")


class Thinker:
    def __init__(self, model: str = DEFAULT_MODEL, device: str | None = None, dtype=None):
        from transformers import AutoModelForCausalLM, AutoTokenizer
        from voice.hub import local_or_repo
        model = local_or_repo(model, ("config.json", "model.safetensors", "tokenizer.json"))
        self.device = torch.device(device or ("cuda" if torch.cuda.is_available() else "cpu"))
        self.tok = AutoTokenizer.from_pretrained(model)
        self.model = AutoModelForCausalLM.from_pretrained(model, dtype=dtype or torch.bfloat16).to(self.device).eval()
        self.end_ids = [i for i in {self.tok.convert_tokens_to_ids(IM_END), self.tok.eos_token_id}
                        if isinstance(i, int) and i >= 0]

    def prompt(self, message: str, history: list[tuple[str, str]] | None = None) -> str:
        msgs = []
        for user, bot in history or []:
            msgs += [{"role": "user", "content": user}, {"role": "assistant", "content": bot}]
        msgs.append({"role": "user", "content": message})
        return render_prompt(msgs, think=False)

    @torch.no_grad()
    def __call__(self, message: str, history: list[tuple[str, str]] | None = None, max_new_tokens: int = 160,
                 temperature: float = 0.0, max_sentences: int | None = None) -> str:
        ids = self.tok(self.prompt(message, history), return_tensors="pt", add_special_tokens=False).to(self.device)
        kw = dict(do_sample=temperature > 0, temperature=temperature or None, top_p=0.9 if temperature else None,
                  repetition_penalty=1.1, no_repeat_ngram_size=6)
        out = self.model.generate(**ids, max_new_tokens=max_new_tokens, eos_token_id=self.end_ids,
                                  pad_token_id=self.tok.pad_token_id or self.end_ids[0],
                                  **{k: v for k, v in kw.items() if v is not None})
        text = self.tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=False)
        reply = split_reasoning(text)[1]
        reply = reply.replace("<|endoftext|>", "").strip()
        if max_sentences:
            parts = SENTENCE_END.split(reply)
            if len(parts) > 1 and not re.search(r"[꯫।.!?]$", parts[-1]):
                parts = parts[:-1]              # drop a sentence cut off by the token limit
            reply = " ".join(parts[:max_sentences])
        return reply

    @torch.no_grad()
    def stream(self, message: str, history: list[tuple[str, str]] | None = None, max_new_tokens: int = 160):
        """Yield the reply as it grows (for the app)."""
        from threading import Thread
        from transformers import TextIteratorStreamer
        ids = self.tok(self.prompt(message, history), return_tensors="pt", add_special_tokens=False).to(self.device)
        streamer = TextIteratorStreamer(self.tok, skip_prompt=True, skip_special_tokens=True)
        Thread(target=self.model.generate, kwargs=dict(
            **ids, streamer=streamer, max_new_tokens=max_new_tokens, do_sample=False, eos_token_id=self.end_ids,
            pad_token_id=self.tok.pad_token_id or self.end_ids[0], repetition_penalty=1.1,
            no_repeat_ngram_size=6)).start()
        text = ""
        for piece in streamer:
            text += piece
            yield split_reasoning(text)[1] if "</think>" in text else text.replace("<think>", "").strip()
