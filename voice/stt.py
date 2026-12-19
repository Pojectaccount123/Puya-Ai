"""Speech in: MeiteiLon STT (Chingkheinganba/meiteilon-stt), audio to Meitei Mayek text.

Omnilingual ASR CTC 1B fine-tuned with a Meitei Mayek output layer, decoded with its character
8-gram language model.
"""
from __future__ import annotations

import numpy as np


class Listener:
    def __init__(self, repo: str = "Chingkheinganba/meiteilon-stt", device: str | None = None,
                 threads: int | None = None):
        from meiteilon_stt.recognize import Recognizer
        from voice.hub import local_or_repo
        repo = local_or_repo(repo, ("config.json", "model.safetensors", "meiteilon_stt.json"),
                             ["config.json", "model.safetensors", "meiteilon_stt.json", "decoder.json", "lm_*.pkl.gz"])
        self.asr = Recognizer.from_pretrained(repo, device=device, threads=threads)

    def __call__(self, wav: np.ndarray, sr: int) -> str:
        wav = np.asarray(wav, dtype=np.float32)
        if wav.ndim == 2:                       # stereo -> mono
            wav = wav.mean(axis=1 if wav.shape[1] <= 2 else 0)
        if wav.size == 0:
            return ""
        return self.asr.transcribe_batch([(wav, sr)])[0].strip()
