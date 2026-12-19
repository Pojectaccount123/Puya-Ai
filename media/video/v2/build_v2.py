"""Build content.js and the soundtrack for video 2 from real voice-assistant runs (media/demo/voice_demo.py).

    python media/video/v2/build_v2.py RUN_DIR QUESTIONS_DIR 00002_55 00002_3947 --wav soundtrack.wav

The recorded questions, the transcripts, the replies and the synthesised answers are used as they came
out; only the waiting time between them is shortened. English lines are IndicTrans2 translations.
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
SR = 48000


def it2(python, texts):
    with tempfile.TemporaryDirectory() as d:
        src, dst = os.path.join(d, "in.jsonl"), os.path.join(d, "out.jsonl")
        with open(src, "w", encoding="utf-8") as f:
            for t in texts:
                f.write(json.dumps({"t": t}, ensure_ascii=False) + "\n")
        subprocess.run([python, os.path.join(ROOT, "media/demo/it2_translate.py"), src, dst, "--src", "mni", "--dst", "en",
                        "--field", "t", "--to", "en"], check=True, cwd=ROOT)
        out = [json.loads(l)["en"] for l in open(dst, encoding="utf-8")]
    import re
    return [re.sub(r"\s+([,.;:!?])", r"\1", o).strip() for o in out]


def chunks(text, a, b, maxc=64):
    """Split a spoken sentence into subtitle lines (at commas and colons, else between words), timed by length."""
    import re
    parts, cur = [], ""
    for piece in re.split(r"(?<=[,:;])\s+", text):
        for w in piece.split(" "):
            if cur and len(cur) + 1 + len(w) > maxc:
                parts.append(cur); cur = w
            else:
                cur = f"{cur} {w}".strip()
        if len(cur) > maxc * 0.45:
            parts.append(cur); cur = ""
    if cur:
        if parts and len(cur) < maxc * 0.35:
            parts[-1] += " " + cur
        else:
            parts.append(cur)
    tot = sum(len(p) for p in parts)
    out, t = [], a
    for p in parts:
        d = (b - a) * len(p) / tot
        out.append((p, round(t, 3), round(t + d, 3))); t += d
    return out


def load48(path):
    x, sr = sf.read(path, dtype="float32")
    if x.ndim > 1:
        x = x.mean(1)
    g = np.gcd(sr, SR)
    return resample_poly(x, SR // g, sr // g).astype(np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("run_dir")
    ap.add_argument("qdir")
    ap.add_argument("names", nargs=2)
    ap.add_argument("--it2", default="/home/user/it2env/bin/python")
    ap.add_argument("--wav", required=True)
    a = ap.parse_args()
    recs = [json.load(open(os.path.join(a.run_dir, n + ".json"), encoding="utf-8")) for n in a.names]
    texts = []
    for r in recs:
        texts += [r["transcript"]] + r["sentences"]
    gl = it2(a.it2, texts)

    # schedule (seconds)
    ex, t, k = [], 0.0, 0
    scenes = {}
    for i, r in enumerate(recs):
        start = t
        qa = start + (1.0 if i == 0 else 0.6)
        qb = qa + r["question_seconds"]
        th = qb + 1.5           # transcript on screen
        aa = th + 1.3           # "thinking" (the real wait is longer; see the fine print)
        ab = aa + r["answer_seconds"]
        end = ab + 1.1
        n = 1 + len(r["sentences"])
        lines, lines_en, timing = [], [], []
        for s_, en, (sa, sb) in zip(r["sentences"], gl[k + 1:k + n], r["timing"]):
            for txt, ca, cb in chunks(s_, sa, sb):
                lines.append(txt); lines_en.append(en); timing.append([ca, cb])
        ex.append({"start": round(start, 3), "qa": round(qa, 3), "qb": round(qb, 3), "th": round(th, 3), "aa": round(aa, 3),
                   "ab": round(ab, 3), "end": round(end, 3), "transcript": r["transcript"], "transcript_en": gl[k],
                   "sentences": lines, "sentences_en": lines_en, "timing": timing,
                   "env_q": r["env_question"], "env_a": r["env_answer"], "voice": r["voice"],
                   "real_seconds": r["seconds"]})
        k += n
        t = end
        if i == 0:
            scenes["i1"] = [round(t, 3), round(t + 3.4, 3)]
            t += 3.4
    scenes["pipe"] = [round(t, 3), round(t + 7.6, 3)]; t += 7.6
    scenes["off"] = [round(t, 3), round(t + 4.2, 3)]; t += 4.2
    scenes["end"] = [round(t, 3), round(t + 7.8, 3)]; t += 7.8
    duration = round(t, 3)
    secs = [e["real_seconds"] for e in ex]
    fine = ("Real recordings from the IndicVoices dataset (CC BY 4.0). Transcripts, replies and the spoken answers are real, "
            "unedited outputs of MeiteiLon STT, MeiteiLon-2B (greedy, two sentences) and MeiteiLon TTS. Waiting time is "
            f"shortened: on a 4-core laptop CPU each answer took {min(s['think'] + s['speak'] for s in secs):.0f}–"
            f"{max(s['think'] + s['speak'] for s in secs):.0f} s. English lines are IndicTrans2 translations.")
    V = {"duration": duration, "scenes": scenes, "ex": ex, "fine": fine}
    with open(os.path.join(HERE, "content.js"), "w", encoding="utf-8") as f:
        f.write("// generated by build_v2.py from real voice-assistant runs; do not edit by hand\n")
        f.write("window.V = " + json.dumps(V, ensure_ascii=False) + ";\n")

    # soundtrack: music bed (ducked under speech) + the real voices
    cues = {"duration": duration, "bpm": 72, "key": "A", "mood": "night",
            "sections": [[0, scenes["pipe"][0], "quiet"], [scenes["pipe"][0], scenes["end"][0], "lift"], [scenes["end"][0], duration, "end"]],
            "whoosh": [scenes["i1"][0], scenes["pipe"][0], scenes["end"][0]], "tick": [x for e in ex for x in (e["qa"] - 0.2, e["qb"] + 0.05)], "fade_out": 4.0}
    with tempfile.TemporaryDirectory() as d:
        cj, mw = os.path.join(d, "cues.json"), os.path.join(d, "music.wav")
        json.dump(cues, open(cj, "w"))
        subprocess.run([sys.executable, os.path.join(ROOT, "media/video/score.py"), cj, mw], check=True)
        music, _ = sf.read(mw, dtype="float32")
    n = int(duration * SR)
    music = np.pad(music, ((0, max(0, n - len(music))), (0, 0)))[:n]
    duck = np.full(n, 0.55, np.float32)
    voice = np.zeros(n, np.float32)
    for r, e in zip(recs, ex):
        for path, at in ((os.path.join(a.qdir, r["name"] + ".wav"), e["qa"]), (os.path.join(a.run_dir, r["name"] + "_answer.wav"), e["aa"])):
            x = load48(path)
            x = x / (np.abs(x).max() + 1e-9) * 0.85
            i = int(at * SR)
            voice[i:i + len(x)] += x[: max(0, n - i)]
            lo, hi = max(0, i - int(0.35 * SR)), min(n, i + len(x) + int(0.5 * SR))
            duck[lo:hi] = 0.2
    # smooth the ducking curve
    k = int(0.25 * SR)
    duck = np.convolve(duck, np.ones(k) / k, mode="same").astype(np.float32)
    mix = music * duck[:, None] + voice[:, None] * 0.9
    mix *= 0.95 / max(1e-9, np.abs(mix).max())
    sf.write(a.wav, mix, SR)
    print("duration", duration, "scenes", scenes)
    for e in ex:
        print(e["transcript"], "|", e["transcript_en"])
        for line, tm in zip(e["sentences"], e["timing"]):
            print("   ", tm, line)


if __name__ == "__main__":
    main()
