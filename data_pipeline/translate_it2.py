"""English -> Meetei Mayek translation with IndicTrans2 (ai4bharat, MIT) on CPU or GPU.

IndicTrans2's model code needs transformers 4.x and IndicTransToolkit; run this module in a separate
environment, e.g.
    python -m venv --system-site-packages it2env
    it2env/bin/pip install "transformers==4.51.3" "tokenizers<0.22" sentencepiece IndicTransToolkit

It translates sentence by sentence (the model is trained on sentences), caches every sentence in
$MM_DATA/cache/it2_<model>.jsonl so an interrupted run resumes, and exposes the same
`translate_many` interface as data_pipeline/translate_llm.Translator (outputs that fail the
number / script checks are returned as None).

Usage (build the Mayek GSM8K set):
    it2env/bin/python -m data_pipeline.build_math --backend it2 --model ai4bharat/indictrans2-en-indic-1B --splits test
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from data_pipeline.translate_llm import check  # noqa: E402

MM = os.environ.get("MM_DATA", "/home/user/mm_data")

# sentence boundary: . ! ? followed by space and an uppercase letter, digit, quote or $ (keeps 3.5, $1.50, e.g.)
_SENT = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'$(])")


def split_sentences(text: str) -> list[str]:
    out = []
    for para in text.split("\n"):
        para = para.strip()
        if para:
            out.extend(s.strip() for s in _SENT.split(para) if s.strip())
    return out


def postprocess(s: str) -> str:
    s = re.sub(r"\s*\uABED\s*", "\uABED", s)  # detokenizer leaves spaces around APUN IYEK: ꯀ ꯭ ꯂ -> ꯀ꯭ꯂ
    s = re.sub(r"\s+([\uABEB?!,.:;)])", r"\1", s)  # no space before ꯫ ? ! , . : ; )
    return re.sub(r"\s{2,}", " ", s).strip()


class IT2Translator:
    def __init__(self, model: str = "ai4bharat/indictrans2-en-indic-1B", tgt_lang: str = "mni_Mtei", batch: int = 16,
                 beams: int = 4, threads: int | None = None, max_len: int = 256):
        import torch
        from IndicTransToolkit.processor import IndicProcessor
        from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

        if threads:
            torch.set_num_threads(threads)
        self.torch = torch
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.tok = AutoTokenizer.from_pretrained(model, trust_remote_code=True)
        dtype = torch.float16 if self.device == "cuda" else torch.float32
        self.model = AutoModelForSeq2SeqLM.from_pretrained(model, trust_remote_code=True, torch_dtype=dtype).to(self.device).eval()
        self.ip = IndicProcessor(inference=True)
        self.tgt, self.batch, self.beams, self.max_len = tgt_lang, batch, beams, max_len
        os.makedirs(os.path.join(MM, "cache"), exist_ok=True)
        suffix = "" if beams == 4 else f"_b{beams}"  # separate caches per decoding setting
        self.cache_path = os.path.join(MM, "cache", f"it2_{model.split('/')[-1]}_{tgt_lang}{suffix}.jsonl")
        self.cache: dict[str, str] = {}
        if os.path.exists(self.cache_path):
            for line in open(self.cache_path, encoding="utf-8"):
                r = json.loads(line)
                self.cache[r["k"]] = r["t"]

    @staticmethod
    def _key(s: str) -> str:
        return hashlib.md5(s.encode("utf-8")).hexdigest()

    def _translate_sentences(self, sents: list[str], log_every: int = 200):
        todo = sorted({s for s in sents if self._key(s) not in self.cache}, key=len)
        if not todo:
            return
        t0, done = time.time(), 0
        with open(self.cache_path, "a", encoding="utf-8") as f:
            for i in range(0, len(todo), self.batch):
                chunk = todo[i:i + self.batch]
                pre = self.ip.preprocess_batch(chunk, src_lang="eng_Latn", tgt_lang=self.tgt)
                enc = self.tok(pre, truncation=True, padding="longest", return_tensors="pt").to(self.device)
                with self.torch.no_grad():
                    gen = self.model.generate(**enc, use_cache=True, min_length=0, max_length=self.max_len,
                                              num_beams=self.beams, num_return_sequences=1)
                dec = self.tok.batch_decode(gen, skip_special_tokens=True, clean_up_tokenization_spaces=True)
                outs = self.ip.postprocess_batch(dec, lang=self.tgt)
                for s, o in zip(chunk, outs):
                    o = postprocess(o)
                    self.cache[self._key(s)] = o
                    f.write(json.dumps({"k": self._key(s), "s": s, "t": o}, ensure_ascii=False) + "\n")
                f.flush()
                done += len(chunk)
                if done // log_every != (done - len(chunk)) // log_every:
                    print(f"  it2 {done}/{len(todo)} sentences, {done / (time.time() - t0):.2f}/s", flush=True)

    def translate_many(self, texts: list[str], workers: int = 1) -> list[str | None]:
        split = [split_sentences(t) for t in texts]
        self._translate_sentences([s for ss in split for s in ss])
        out = []
        for t, ss in zip(texts, split):
            m = " ".join(self.cache[self._key(s)] for s in ss)
            out.append(m if ss and check(t, m) else None)
        return out
