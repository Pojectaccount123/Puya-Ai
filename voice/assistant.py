"""MeiteiLon voice assistant: speak Manipuri, hear Manipuri back.

    speech --(MeiteiLon STT)--> Meitei Mayek text --(MeiteiLon-2B)--> reply --(MeiteiLon TTS)--> speech

Everything runs locally; nothing is sent to a server.

    python -m voice.assistant --wav question.wav --out answer.wav
    python -m voice.assistant --text "ꯊꯥ ꯈꯨꯗꯤꯡꯒꯤ ꯀꯔꯝꯅ ꯁꯦꯜ ꯇꯨꯡꯁꯤꯟꯕ ꯉꯝꯒꯅꯤ?" --out answer.wav
    python -m voice.assistant --chat           # talk in turns: give a .wav path or type text
"""
from __future__ import annotations

import argparse
import time
from dataclasses import dataclass, field

import numpy as np


QUESTION_END = ("ꯅꯣ", "ꯒꯦ", "ꯔꯥ", "ꯀꯔꯤ", "ꯀꯅꯥ", "ꯀꯗꯥꯏ")


def as_question(heard: str) -> str:
    """The recogniser writes no punctuation; a question mark where the words end like a question helps the model."""
    if heard and heard[-1] not in "꯫?!.":
        heard += "?" if heard.split()[-1].endswith(QUESTION_END) else "꯫"
    return heard


@dataclass
class Turn:
    transcript: str
    reply: str
    audio: np.ndarray
    sample_rate: int
    seconds: dict = field(default_factory=dict)


class Assistant:
    def __init__(self, llm: str | None = None, stt: str | None = None, tts: str | None = None,
                 speaker: str = "F", memory: int = 0, max_sentences: int = 3, threads: int | None = None):
        from .llm import DEFAULT_MODEL, Thinker
        from .stt import Listener
        from .tts import Speaker
        if threads:
            import torch
            torch.set_num_threads(threads)
        self.listener = Listener(stt or "Chingkheinganba/meiteilon-stt", threads=threads)
        self.thinker = Thinker(llm or DEFAULT_MODEL)
        self.speaker = Speaker(tts or "Chingkheinganba/meiteilon-tts-web", threads=threads)
        self.voice, self.memory, self.max_sentences = speaker, memory, max_sentences
        self.history: list[tuple[str, str]] = []

    def hear(self, wav: np.ndarray, sr: int) -> str:
        return self.listener(wav, sr)

    def think(self, text: str) -> str:
        hist = self.history[-self.memory:] if self.memory else None
        reply = self.thinker(text, history=hist, max_new_tokens=140, max_sentences=self.max_sentences)
        self.history.append((text, reply))
        return reply

    def speak(self, text: str) -> tuple[np.ndarray, int]:
        return self.speaker(text, speaker=self.voice)

    def respond(self, wav: np.ndarray | None = None, sr: int | None = None, text: str | None = None) -> Turn:
        sec = {}
        t = time.time()
        transcript = text if text is not None else self.hear(wav, sr)
        sec["listen"] = time.time() - t
        t = time.time()
        reply = self.think(transcript if text is not None else as_question(transcript)) if transcript else ""
        sec["think"] = time.time() - t
        t = time.time()
        audio, rate = self.speak(reply) if reply else (np.zeros(0, np.float32), self.speaker.sample_rate)
        sec["speak"] = time.time() - t
        return Turn(transcript, reply, audio, rate, sec)


def main() -> None:
    import soundfile as sf
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--wav", help="a recording of your question (any sample rate)")
    src.add_argument("--text", help="type the question instead of speaking it")
    src.add_argument("--chat", action="store_true", help="several turns in a row")
    ap.add_argument("--out", default="answer.wav", help="where to write the spoken answer")
    ap.add_argument("--voice", default="F", choices=["F", "M"])
    ap.add_argument("--memory", type=int, default=0, help="earlier turns the model sees (0: each question alone)")
    ap.add_argument("--threads", type=int)
    ap.add_argument("--llm", help="MeiteiLon-2B repo id or folder")
    a = ap.parse_args()
    bot = Assistant(llm=a.llm, speaker=a.voice, memory=a.memory, threads=a.threads)

    def one(wav=None, sr=None, text=None, out=a.out):
        turn = bot.respond(wav, sr, text)
        print(f"you:       {turn.transcript}")
        print(f"MeiteiLon: {turn.reply}")
        if turn.audio.size:
            sf.write(out, turn.audio, turn.sample_rate)
            print(f"           -> {out}  ({len(turn.audio) / turn.sample_rate:.1f} s of speech; "
                  + ", ".join(f"{k} {v:.1f} s" for k, v in turn.seconds.items()) + ")")

    if a.wav:
        wav, sr = sf.read(a.wav, dtype="float32")
        one(wav, sr)
    elif a.text:
        one(text=a.text)
    else:
        n = 0
        while True:
            try:
                line = input("\n.wav path or text (empty to stop)> ").strip()
            except EOFError:
                break
            if not line:
                break
            n += 1
            out = a.out.replace(".wav", f"_{n}.wav")
            if line.lower().endswith((".wav", ".flac", ".ogg", ".mp3")):
                wav, sr = sf.read(line, dtype="float32")
                one(wav, sr, out=out)
            else:
                one(text=line, out=out)


if __name__ == "__main__":
    main()
