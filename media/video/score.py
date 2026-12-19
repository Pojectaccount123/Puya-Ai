"""Procedural music bed for the launch videos (no samples, no licensed audio).

    python media/video/score.py cues.json out.wav

cues.json: {"duration": 72, "bpm": 90, "key": "D", "mood": "light" | "night",
            "sections": [[start, end, "intro" | "demo" | "quiet" | "lift" | "end"], ...],
            "whoosh": [t, ...], "tick": [t, ...], "keys": [t, ...]}

Layers: warm low-passed pad chords, a felt-piano arpeggio (in "demo" and "lift"), a soft sub on
downbeats, and a long synthetic reverb. "night" is slower, darker and sparser (for the voice video).
"""
from __future__ import annotations

import json
import sys

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt, sawtooth

SR = 48000
NOTE = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def lowpass(x, cut, order=4):
    return sosfilt(butter(order, cut, btype="low", fs=SR, output="sos"), x)


def bandpass(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], btype="band", fs=SR, output="sos"), x)


def env_adsr(n, a, r):
    e = np.ones(n)
    na, nr = int(a * SR), int(r * SR)
    if na:
        e[:na] = np.sin(np.linspace(0, np.pi / 2, na)) ** 2
    if nr:
        e[-nr:] *= np.cos(np.linspace(0, np.pi / 2, nr)) ** 2
    return e


def pad_note(f, dur, bright, rng):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for d in (-0.07, 0.0, 0.06):        # detuned saws, in cents/100 semitones
        ph = rng.uniform(0, 2 * np.pi)
        x += sawtooth(2 * np.pi * f * 2 ** (d / 12) * t + ph)
    x = lowpass(x / 3, bright)
    return x * env_adsr(n, min(1.6, dur / 3), min(2.0, dur / 2))


def felt(f, dur=2.4, vel=1.0):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = (np.sin(2 * np.pi * f * t) + 0.32 * np.sin(4 * np.pi * f * t) * np.exp(-t * 3)
         + 0.12 * np.sin(6 * np.pi * f * t) * np.exp(-t * 6))
    e = np.exp(-t * 2.2) * (1 - np.exp(-t * 600))
    return lowpass(x * e * vel, 3800)


def sub(f, dur):
    n = int(dur * SR)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * f * t) * np.exp(-t * 1.4) * (1 - np.exp(-t * 80))


def reverb_ir(seconds, decay, seed):
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    t = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-t / decay)
    ir = lowpass(ir, 6000)
    ir[: int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR))
    return ir / np.sqrt((ir ** 2).sum())


def whoosh(dur=0.9, rng=None):
    """Noise whose band sweeps upward, in overlapping windows."""
    n = int(dur * SR)
    x = rng.standard_normal(n)
    out = np.zeros(n)
    K = 16
    for k in range(K):
        c = 400 * 10 ** (k / (K - 1))
        y = bandpass(x, c / 1.6, min(c * 1.6, SR / 2 - 200))
        s0 = k * n // K
        s1 = min(n, s0 + 2 * n // K)
        out[s0:s1] += y[s0:s1] * np.hanning(s1 - s0)
    return out * np.sin(np.linspace(0, np.pi, n)) ** 2 * 0.4


def tick():
    n = int(0.06 * SR)
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * 1320 * t) * np.exp(-t * 90) * 0.35


def keyclick(rng):
    """A soft keyboard press: a short band-limited noise click with a small low thump."""
    n = int(0.045 * SR)
    t = np.arange(n) / SR
    x = bandpass(rng.standard_normal(n), 1800, 6500) * np.exp(-t * 160)
    x += 0.5 * np.sin(2 * np.pi * rng.uniform(150, 190) * t) * np.exp(-t * 90)
    return x * 0.5


def place(buf, x, t, gain=1.0, pan=0.0):
    i = int(t * SR)
    if i < 0:
        x, i = x[-i:], 0
    if i >= buf.shape[1]:
        return
    j = min(buf.shape[1], i + len(x))
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    buf[0, i:j] += x[: j - i] * gain * l * 1.414
    buf[1, i:j] += x[: j - i] * gain * r * 1.414


def section_at(sections, t):
    for a, b, name in sections:
        if a <= t < b:
            return name
    return "end"


def main():
    cues = json.load(open(sys.argv[1]))
    out = sys.argv[2]
    dur, bpm = cues["duration"], cues.get("bpm", 90)
    mood = cues.get("mood", "light")
    root = 48 + NOTE[cues.get("key", "D")]          # D3
    rng = np.random.default_rng(7)
    beat = 60 / bpm
    bar = 4 * beat
    # chord shapes, semitones from the key root: I maj9, vi m9, IV maj7(#11 colour), V sus/add9
    prog = ([0, 4, 7, 11, 14], [-3, 0, 4, 7, 11], [-7, -3, 0, 4, 9], [-5, 0, 2, 7, 11]) if mood == "light" else \
        ([0, 7, 10, 14, 15], [-4, 3, 7, 10, 14], [-7, 0, 3, 7, 10], [-2, 2, 5, 9, 12])
    dry = np.zeros((2, int((dur + 4) * SR)))
    sections = cues["sections"]
    # pads: one chord per bar
    nb = int(np.ceil(dur / bar))
    for b in range(nb):
        t = b * bar
        name = section_at(sections, t)
        ch = prog[b % 4]
        bright = {"intro": 900, "demo": 1500, "quiet": 700, "lift": 2200, "end": 1200}.get(name, 1200)
        if mood == "night":
            bright *= 0.7
        g = {"intro": 0.10, "demo": 0.12, "quiet": 0.10, "lift": 0.14, "end": 0.12}.get(name, 0.1)
        for k, s in enumerate(ch):
            x = pad_note(hz(root + s), bar + 1.8, bright, rng)
            place(dry, x, t, g / len(ch) * 2.2, pan=(k - 2) * 0.22)
        if name in ("demo", "lift", "end") or (mood == "night" and name != "intro"):
            place(dry, sub(hz(root - 12 + ch[0]), bar), t, 0.16 if mood == "light" else 0.2)
    # felt-piano arpeggio in eighths (light) or sparse quarters (night)
    step = beat / 2 if mood == "light" else beat * 1.5
    pattern = [0, 2, 4, 1, 3, 4, 2, 1] if mood == "light" else [4, 2, 3, 1]
    i = 0
    t = 0.0
    while t < dur:
        name = section_at(sections, t)
        if name in ("demo", "lift") or (name == "end" and t < dur - 3):
            b = int(t // bar)
            ch = prog[b % 4]
            note = root + 12 + ch[pattern[i % len(pattern)]]
            vel = (0.55 if i % 4 == 0 else 0.38) * (1.15 if name == "lift" else 1.0)
            if mood == "night":
                vel *= 0.8
            place(dry, felt(hz(note)), t + rng.uniform(-0.006, 0.006), 0.11 * vel, pan=rng.uniform(-0.35, 0.35))
        i += 1
        t += step
    for t in cues.get("whoosh", []):
        place(dry, whoosh(0.9, rng), t - 0.45, 0.05)
    for t in cues.get("tick", []):
        place(dry, tick(), t, 0.10)
    keys = np.zeros_like(dry)                       # key presses stay dry, close to the listener
    for t in cues.get("keys", []):
        place(keys, keyclick(rng), t, rng.uniform(0.05, 0.075), pan=rng.uniform(-0.15, 0.15))
    # reverb
    wet = np.stack([fftconvolve(dry[0], reverb_ir(3.2, 0.9, 1))[: dry.shape[1]],
                    fftconvolve(dry[1], reverb_ir(3.2, 0.9, 2))[: dry.shape[1]]])
    mix = 0.72 * dry + 0.55 * wet + keys
    mix = mix[:, : int(dur * SR)]
    # fades and a gentle master
    n = mix.shape[1]
    fade_in, fade_out = int(0.8 * SR), int(cues.get("fade_out", 3.0) * SR)
    mix[:, :fade_in] *= np.linspace(0, 1, fade_in)
    mix[:, -fade_out:] *= np.linspace(1, 0, fade_out) ** 1.5
    mix = np.tanh(mix * 1.6) / 1.6
    mix *= 0.5 / max(1e-9, np.abs(mix).max())
    import soundfile as sf
    sf.write(out, mix.T.astype(np.float32), SR)
    print("wrote", out, f"{n / SR:.1f}s")


if __name__ == "__main__":
    main()
