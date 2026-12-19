"""Speech out: MeiteiLon TTS, run from its ONNX export (Chingkheinganba/meiteilon-tts-web).

The text frontend (normalization, Meitei Mayek syllable parser) comes from the MeiteiLon TTS package;
the synthesis loop below is the same as the browser demo's (text graph, prosody graph, flow-matching
mel decoder with classifier-free guidance, BigVGAN vocoder).
"""
from __future__ import annotations

import json
import os
from collections import Counter
from pathlib import Path

import numpy as np

TOKEN_INPUTS = ("sym", "role", "sylpos", "tone_mark", "syl_idx", "word_idx")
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


class Speaker:
    def __init__(self, repo: str = "Chingkheinganba/meiteilon-tts-web", threads: int | None = None):
        import onnxruntime as ort
        from meiteilon.frontend.tokenizer import Tokenizer
        from voice.hub import local_or_repo
        folder = Path(local_or_repo(repo, ("meta.json", "text.onnx", "prosody.onnx", "flow.onnx", "vocoder.onnx"),
                                    ["*.onnx", "meta.json"]))
        if not folder.is_dir():
            from huggingface_hub import snapshot_download
            folder = Path(snapshot_download(repo, allow_patterns=["*.onnx", "meta.json"]))
        self.meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
        opt = ort.SessionOptions()
        opt.intra_op_num_threads = threads or min(8, os.cpu_count() or 4)
        opt.inter_op_num_threads = 1
        self.sess = {k: ort.InferenceSession(str(folder / f"{k}.onnx"), opt, providers=["CPUExecutionProvider"])
                     for k in ("text", "prosody", "flow", "vocoder")}
        self.tok = Tokenizer("parser")
        self.sample_rate = self.meta["sample_rate"]

    def _run(self, name: str, feeds: dict):
        sess = self.sess[name]
        return sess.run(None, {i.name: feeds[i.name] for i in sess.get_inputs()})

    def _sentence(self, norm, speaker: int, style: int, rng: np.random.Generator, n_steps: int,
                  length_scale: float) -> np.ndarray:
        s = self.meta["sampling"]
        ts = self.tok(norm)
        feeds = {k: np.asarray(v)[None].astype(np.int64) for k, v in ts.as_dict().items()}
        feeds |= {"speaker": np.array([speaker], np.int64), "style": np.array([style], np.int64),
                  "length_scale": np.array([length_scale], np.float32)}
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

    def __call__(self, text: str, speaker: str = "F", style: str = "NEWS", seed: int | None = None,
                 n_steps: int | None = None, length_scale: float = 1.0) -> tuple[np.ndarray, int]:
        """Meitei Mayek text -> (float32 waveform, sample rate). Characters it cannot read are skipped."""
        from meiteilon.frontend.normalize import normalize_text
        s = self.meta["sampling"]
        rng = np.random.default_rng(s["seed"] if seed is None else seed)
        spk = [x.upper() for x in self.meta["speakers"]].index(speaker.upper())
        sty = [x.upper() for x in self.meta["styles"]].index(style.upper())
        parts = []
        for sent, pause in split_sentences(normalize_text(text)):
            parts.append(self._sentence(sent, spk, sty, rng, n_steps or s["n_steps"], length_scale))
            parts.append(np.zeros(int(pause * self.sample_rate), np.float32))
        if not parts:
            return np.zeros(0, np.float32), self.sample_rate
        return np.concatenate(parts[:-1]).astype(np.float32), self.sample_rate
