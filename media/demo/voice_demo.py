"""Run real spoken questions through the voice assistant and keep everything the video needs.

    python media/demo/voice_demo.py --qdir QUESTIONS_DIR --out OUT_DIR 00002_55 00002_3947 ...

For each recording: MeiteiLon STT transcript, MeiteiLon-2B reply (greedy, at most two sentences, as the
app does), MeiteiLon TTS speech for each reply sentence, sentence timings, loudness envelopes at 30 fps,
and the real time each stage took on this machine.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time

import numpy as np
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from voice.llm import Thinker  # noqa: E402
from voice.stt import Listener  # noqa: E402
from voice.tts import Speaker  # noqa: E402

SENT = re.compile(r"(?<=[꯫।!?])\s+|(?<=[^\d꯰-꯹]\.)\s+")  # a list number like "1." is not a sentence end
GAP = 0.32


def envelope(x, sr, fps=30):
    hop = sr // fps
    n = len(x) // hop
    e = np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12)
    return (e / (e.max() + 1e-9)).round(3).tolist()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("names", nargs="+")
    ap.add_argument("--qdir", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--voices", nargs="*", help="F or M per clip (default: F)")
    ap.add_argument("--seed", type=int, default=1234)
    ap.add_argument("--threads", type=int, default=4)
    a = ap.parse_args()
    import torch
    torch.set_num_threads(a.threads)
    os.makedirs(a.out, exist_ok=True)
    meta = {m["name"]: m for m in json.load(open(os.path.join(a.qdir, "meta.json"), encoding="utf-8"))}
    ear, brain, mouth = Listener(threads=a.threads), Thinker(), Speaker(threads=a.threads)
    for k, name in enumerate(a.names):
        voice = (a.voices or ["F"] * len(a.names))[k]
        wav, sr = sf.read(os.path.join(a.qdir, name + ".wav"), dtype="float32")
        t = time.time(); transcript = ear(wav, sr); t_listen = time.time() - t
        t = time.time(); reply = brain(transcript, max_new_tokens=140, max_sentences=2); t_think = time.time() - t
        sents = [s for s in SENT.split(reply) if s.strip()]
        t = time.time()
        chunks, timing, pos = [], [], 0.0
        for s in sents:
            audio, rate = mouth(s, speaker=voice, seed=a.seed)
            timing.append([round(pos, 3), round(pos + len(audio) / rate, 3)])
            chunks += [audio, np.zeros(int(GAP * rate), np.float32)]
            pos += len(audio) / rate + GAP
        t_speak = time.time() - t
        answer = np.concatenate(chunks[:-1]) if chunks else np.zeros(1, np.float32)
        sf.write(os.path.join(a.out, f"{name}_answer.wav"), answer, rate)
        rec = {"name": name, "voice": voice, "reference": meta[name]["text"], "speaker_gender": meta[name]["gender"],
               "transcript": transcript, "reply": reply, "sentences": sents, "timing": timing,
               "question_seconds": round(len(wav) / sr, 3), "answer_seconds": round(len(answer) / rate, 3),
               "seconds": {"listen": round(t_listen, 1), "think": round(t_think, 1), "speak": round(t_speak, 1)},
               "env_question": envelope(wav if wav.ndim == 1 else wav.mean(1), sr), "env_answer": envelope(answer, rate)}
        with open(os.path.join(a.out, f"{name}.json"), "w", encoding="utf-8") as f:
            json.dump(rec, f, ensure_ascii=False)
        print(name, "|", transcript, "|", reply, "|", rec["seconds"], flush=True)


if __name__ == "__main__":
    main()
