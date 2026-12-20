"""The three models behind the app, all on the CPU.

    Brain  MeiteiLon-2B (GGUF, llama.cpp)       text in, Meitei Mayek text out
    Ears   MeiteiLon STT (int8 ONNX + char LM)   16 kHz speech in, Meitei Mayek text out
    Mouth  MeiteiLon TTS (ONNX, BigVGAN)         Meitei Mayek text in, 24 kHz speech out

The same files run in the phone app, so what the web app does is what the phone does offline.
"""
from __future__ import annotations

import json
import os
import re
import threading
from collections import Counter
from pathlib import Path

import numpy as np

from chat_format import IM_END, render_prompt, split_reasoning

LLM_REPO, LLM_FILE, LLM_REV = "Chingkheinganba/meiteilon-2b-gguf", "meiteilon-2b-v4-Q8_0.gguf", \
    "46b34c30c3e72174286821ce47687a964877683e"
STT_REPO, STT_REV = "Chingkheinganba/meiteilon-stt", "da60c660953a43dba3cd829bd3f2a242381b39f2"
TTS_REPO, TTS_REV = "Chingkheinganba/meiteilon-tts-web", "5258d7bb5372d8c6f7f12a0bc315a468d1f486c5"
STT_FILES = ["onnx/model.int8.onnx", "decoder.json", "lm_char8.pkl.gz"]
TTS_FILES = ["meta.json", "text.onnx", "prosody.onnx", "flow.onnx", "vocoder.onnx"]

THREADS = int(os.environ.get("THREADS", "0")) or os.cpu_count() or 2
# Flow-matching steps per sentence. The TTS's own default is 32; 16 makes speech about a quarter faster on a
# CPU and measured only slightly less natural (UTMOS -0.05 +- 0.04 on 30 sentences).
TTS_STEPS = int(os.environ.get("TTS_STEPS", "16"))
SENTENCE_END = re.compile(r"(?<=[꯫।.!?])\s+")
LIST_MARKER = re.compile(r"\s*[0-9꯰-꯹]+[.)]$")


def fetch(repo: str, name: str, revision: str) -> str:
    from huggingface_hub import hf_hub_download
    return hf_hub_download(repo, name, revision=revision)


def download_all() -> None:
    """Called once while the image is built, so the app starts without downloading."""
    fetch(LLM_REPO, LLM_FILE, LLM_REV)
    for name in STT_FILES:
        fetch(STT_REPO, name, STT_REV)
    for name in TTS_FILES:
        fetch(TTS_REPO, name, TTS_REV)


def first_sentences(text: str, n: int) -> str:
    """The first n whole sentences (a sentence cut off at the token limit, or a bare "1." list marker, is dropped)."""
    parts = [p for p in SENTENCE_END.split(text.strip()) if p]
    if len(parts) > 1 and not re.search(r"[꯫।.!?]$", parts[-1]):
        parts = parts[:-1]
    out = " ".join(parts[:n])
    return LIST_MARKER.sub("", out).strip()


class Brain:
    def __init__(self, n_ctx: int = 4096):
        from llama_cpp import Llama
        self.llm = Llama(model_path=fetch(LLM_REPO, LLM_FILE, LLM_REV), n_ctx=n_ctx, n_threads=THREADS,
                         n_batch=256, verbose=False)
        self.n_ctx = n_ctx
        self.lock = threading.Lock()

    def prompt(self, messages: list[dict], think: bool, budget: int) -> str:
        """Render the conversation, dropping the oldest turns until it fits next to the reply budget."""
        msgs = list(messages)
        while True:
            p = render_prompt(msgs, think=think)
            if len(msgs) <= 1 or len(self.llm.tokenize(p.encode(), add_bos=False, special=True)) + budget <= self.n_ctx:
                return p
            msgs = msgs[2:]

    def stream(self, messages: list[dict], think: bool = False, max_tokens: int = 400):
        """Yield (reasoning, answer) as the reply grows. Greedy decoding, the settings the model was tested with."""
        prompt = self.prompt(messages, think, max_tokens)
        with self.lock:
            text = ""
            for chunk in self.llm.create_completion(prompt, max_tokens=max_tokens, temperature=0.0,
                                                    repeat_penalty=1.1, stop=[IM_END, "<|endoftext|>"],
                                                    stream=True):
                text += chunk["choices"][0]["text"]
                if think:
                    if "</think>" in text:
                        yield split_reasoning(text)
                    else:
                        yield text.strip(), ""
                else:
                    yield "", text.strip()


class Ears:
    RATE = 16000

    def __init__(self):
        import onnxruntime as ort
        from meiteilon_stt.decode import BeamDecoder
        from meiteilon_stt.lm import NGram
        opt = ort.SessionOptions()
        opt.intra_op_num_threads, opt.inter_op_num_threads = THREADS, 1
        self.sess = ort.InferenceSession(fetch(STT_REPO, STT_FILES[0], STT_REV), opt,
                                         providers=["CPUExecutionProvider"])
        cfg = json.loads(Path(fetch(STT_REPO, "decoder.json", STT_REV)).read_text())
        lm = NGram.load(fetch(STT_REPO, cfg["lm"], STT_REV))
        self.decoder = BeamDecoder(lm, alpha=cfg["alpha"], beta=cfg["beta"], beam=cfg.get("beam", 32))
        self.lock = threading.Lock()

    def __call__(self, wav: np.ndarray, sr: int) -> str:
        from scipy.signal import resample_poly
        x = np.asarray(wav, dtype=np.float32)
        if x.ndim > 1:
            x = x.mean(axis=1)
        if np.issubdtype(np.asarray(wav).dtype, np.integer):
            x = x / float(np.iinfo(np.asarray(wav).dtype).max)
        if sr != self.RATE:
            g = np.gcd(int(sr), self.RATE)
            x = resample_poly(x, self.RATE // g, int(sr) // g).astype(np.float32)
        x = x[: 60 * self.RATE]                                     # the app takes up to a minute
        if len(x) < self.RATE // 4:
            return ""
        x = (x - x.mean()) / np.sqrt(x.var() + 1e-7)               # what the model was trained on
        with self.lock:
            lp = self.sess.run(["logp"], {"audio": x[None].astype(np.float32)})[0][0]
        return self.decoder(lp).strip()


# ---- speech out: the synthesis loop of the MeiteiLon TTS browser demo ----
SENTENCE_PAUSE = {"major": 0.30, "question": 0.35, "exclaim": 0.35}
MINOR_SPLIT_PAUSE = 0.15
MAX_WORDS = 30


def split_sentences(norm, max_words: int = MAX_WORDS):
    """[(sentence, pause after in seconds)], as the TTS package splits long text."""
    from meiteilon.frontend.normalize import Chunk, NormalizedText
    sentences, cur = [], []
    for ch in norm.chunks:
        cur.append(ch)
        if ch.kind == "break" and ch.text in SENTENCE_PAUSE:
            sentences.append(cur)
            cur = []
    if any(c.kind == "word" for c in cur):
        sentences.append(cur + [Chunk("break", "major")])
    out = []
    for sent in sentences:
        pause = SENTENCE_PAUSE.get(sent[-1].text, 0.3) if sent[-1].kind == "break" else 0.3
        parts, n_words = [[]], 0
        for ch in sent:
            parts[-1].append(ch)
            n_words += ch.kind == "word"
            if ch.kind == "break" and ch.text == "minor" and n_words >= max_words:
                parts.append([])
                n_words = 0
        parts = [p for p in parts if any(c.kind == "word" for c in p)]
        for j, p in enumerate(parts):
            out.append((NormalizedText(p, Counter()), pause if j == len(parts) - 1 else MINOR_SPLIT_PAUSE))
    return out


class Mouth:
    def __init__(self):
        import onnxruntime as ort
        from meiteilon.frontend.tokenizer import Tokenizer
        folder = Path(fetch(TTS_REPO, "meta.json", TTS_REV)).parent
        for name in TTS_FILES:
            fetch(TTS_REPO, name, TTS_REV)
        self.meta = json.loads((folder / "meta.json").read_text())
        opt = ort.SessionOptions()
        opt.intra_op_num_threads, opt.inter_op_num_threads = THREADS, 1
        self.sess = {k: ort.InferenceSession(str(folder / f"{k}.onnx"), opt, providers=["CPUExecutionProvider"])
                     for k in ("text", "prosody", "flow", "vocoder")}
        self.tok = Tokenizer("parser")
        self.rate = self.meta["sample_rate"]
        self.lock = threading.Lock()

    def _run(self, name: str, feeds: dict):
        sess = self.sess[name]
        return sess.run(None, {i.name: feeds[i.name] for i in sess.get_inputs()})

    def _sentence(self, norm, speaker: int, style: int, rng: np.random.Generator, n_steps: int) -> np.ndarray:
        s = self.meta["sampling"]
        ts = self.tok(norm)
        feeds = {k: np.asarray(v)[None].astype(np.int64) for k, v in ts.as_dict().items()}
        feeds |= {"speaker": np.array([speaker], np.int64), "style": np.array([style], np.int64),
                  "length_scale": np.array([1.0], np.float32)}
        durations, hp, mu_x, g, _ = self._run("text", feeds)
        d = np.rint(durations[0]).astype(np.int64)
        idx = np.repeat(np.arange(len(d)), d)
        T = len(idx)
        S, P = max(ts.n_syllables, 1), self.meta["n_points"]
        noise = (rng.standard_normal((1, S, P)) * s["prosody_temperature"]).astype(np.float32)
        mu_y, c, g_dec, *_ = self._run("prosody", {
            "hp": hp, "mu_x": mu_x, "g": g, "role": feeds["role"], "syl_idx": feeds["syl_idx"],
            "durations": durations, "frame_token": idx.astype(np.int64),
            "frames": np.arange(T, dtype=np.float32), "noise": noise})
        x = (rng.standard_normal((1, self.meta["n_mels"], T)) * s["temperature"]).astype(np.float32)
        u = np.linspace(0, 1, n_steps + 1, dtype=np.float32)
        if s.get("sway"):
            u = u + s["sway"] * (np.cos(0.5 * np.pi * u) - 1 + u)
        w = np.array([s["guidance"]], np.float32)
        for i in range(n_steps):
            x = self.sess["flow"].run(None, {"x": x, "mu": mu_y, "c": c, "g": g_dec, "t": u[i:i + 1],
                                             "dt": u[i + 1:i + 2] - u[i:i + 1], "w": w})[0]
        log_mel = x[0] * np.asarray(self.meta["mel_std"], np.float32)[:, None] + \
            np.asarray(self.meta["mel_mean"], np.float32)[:, None]
        return self.sess["vocoder"].run(None, {"mel": log_mel[None].astype(np.float32)})[0][0]

    def sentences(self, text: str, speaker: str = "F", style: str = "NEWS"):
        """Yield one waveform (float32, self.rate) per sentence, each followed by its pause."""
        from meiteilon.frontend.normalize import normalize_text
        s = self.meta["sampling"]
        rng = np.random.default_rng(s["seed"])
        spk = [x.upper() for x in self.meta["speakers"]].index(speaker.upper())
        sty = [x.upper() for x in self.meta["styles"]].index(style.upper())
        for sent, pause in split_sentences(normalize_text(text)):
            with self.lock:
                wav = self._sentence(sent, spk, sty, rng, TTS_STEPS or s["n_steps"])
            yield np.concatenate([wav, np.zeros(int(pause * self.rate), np.float32)]).astype(np.float32)

    def __call__(self, text: str, speaker: str = "F") -> tuple[np.ndarray, int]:
        parts = list(self.sentences(text, speaker))
        return (np.concatenate(parts) if parts else np.zeros(0, np.float32)), self.rate
