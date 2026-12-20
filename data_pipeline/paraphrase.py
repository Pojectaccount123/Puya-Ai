"""The many ways one question is typed in Meetei Mayek, for training and testing the chat model.

Manipuri speakers ask the same thing in forms that differ only slightly: ꯅꯪꯒꯤ ꯃꯤꯡ ꯀꯩ ꯀꯧꯒꯦ? and
ꯅꯪꯅꯤ ꯃꯤꯡ ꯀꯔꯤ ꯀꯧꯕꯒꯦ? both ask "what is your name?". A model that saw only one form answers the
others badly. variants() rewrites a question with rules for these alternations, then optionally adds the
typing slips people make on a phone. Only questions are rewritten: answers stay as written, so the model
learns to understand every form and still answer in correct spelling.

Alternations (REWRITES), each applied to whole words:
  formality    ꯅꯍꯥꯛ ↔ ꯅꯪ with the case ending re-voiced (ꯅꯍꯥꯛꯀꯤ ↔ ꯅꯪꯒꯤ, ꯅꯍꯥꯛꯄꯨ ↔ ꯅꯪꯕꯨ, ꯅꯍꯥꯛꯇ ↔ ꯅꯪꯗ)
  wh-ending    ...ꯕꯅꯣ ↔ ...ꯕꯒꯦ (ꯂꯩꯔꯤꯕꯅꯣ ↔ ꯂꯩꯔꯤꯕꯒꯦ), and ...ꯕꯒꯦ ↔ ...ꯒꯦ (ꯀꯧꯕꯒꯦ ↔ ꯀꯧꯒꯦ)
  what         ꯀꯔꯤ ↔ ꯀꯩ before ꯀꯧ- (ꯃꯤꯡ ꯀꯔꯤ ꯀꯧꯕꯒꯦ ↔ ꯃꯤꯡ ꯀꯩ ꯀꯧꯒꯦ)
  long -ꯥ      case endings with and without the long vowel (ꯅꯍꯥꯛꯅꯥ ↔ ꯅꯍꯥꯛꯅ, ꯌꯨꯃꯗꯥ ↔ ꯌꯨꯃꯗ): both are in use
  end mark     ? or ꯫ or nothing
Typing slips (TYPOS): a full consonant for a word-final lonsum letter (ꯃꯤꯡ → ꯃꯤꯉ), ꯌ for ꯏ after
ꯥ/ꯣ (ꯍꯥꯏ → ꯍꯥꯌ), ꯡ for ꯪ (ꯅꯪ → ꯅꯡ).

The rules were checked against BPCC's human translations (question endings ꯕꯒꯦ/ꯕꯅꯣ/ꯒꯦ all occur), and
the alternations need a native speaker's review: `python -m data_pipeline.paraphrase --review` prints
examples.
"""
from __future__ import annotations

import argparse
import json
import random
import re

PUNCT = "?!꯫.,\"'"
# suffix-initial consonants are voiceless after ꯛ (ꯅꯍꯥꯛ) and voiced after ꯪ (ꯅꯪ)
_VOICE = str.maketrans("ꯀꯄꯇ", "ꯒꯕꯗ")
_DEVOICE = str.maketrans("ꯒꯕꯗ", "ꯀꯄꯇ")
CASES = ("", "ꯅ", "ꯅꯥ", "ꯀꯤ", "ꯄꯨ", "ꯇ", "ꯇꯥ", "ꯁꯨ", "ꯉꯣꯟꯗ", "ꯉꯣꯟꯗꯥ", "ꯀꯤꯗꯃꯛ", "ꯅꯤ", "ꯇꯤ", "ꯁꯤ")
FORMAL = {"ꯅꯍꯥꯛ" + c: "ꯅꯪ" + c[:1].translate(_VOICE) + c[1:] for c in CASES}
INFORMAL = {v: k for k, v in FORMAL.items()}
LONSUM_FULL = {"ꯛ": "ꯀ", "ꯜ": "ꯂ", "ꯝ": "ꯃ", "ꯞ": "ꯄ", "ꯟ": "ꯅ", "ꯠ": "ꯇ", "ꯡ": "ꯉ"}
_LONG = re.compile(r"(ꯅ|ꯗ|ꯇ)ꯥ$")       # -ꯅꯥ -ꯗꯥ -ꯇꯥ
_SHORT_CASE = re.compile(r"(?<=[\uABC0-\uABEA])(ꯅ|ꯗ|ꯇ)$")


def _split(word: str) -> tuple[str, str]:
    core = word.rstrip(PUNCT)
    return core, word[len(core):]


def _formality(words, i, rng, lex):
    core, p = _split(words[i])
    if core in FORMAL:
        return FORMAL[core] + p
    if core in INFORMAL:
        return INFORMAL[core] + p
    return None


def _wh(words, i, rng, lex):
    core, p = _split(words[i])
    if core.endswith("ꯕꯅꯣ"):
        return core[:-3] + "ꯕꯒꯦ" + p
    if core.endswith("ꯕꯒꯦ") and len(core) > 4:
        return core[:-3] + rng.choice(["ꯕꯅꯣ", "ꯒꯦ"]) + p
    if core.endswith("ꯒꯦ") and not core.endswith("ꯕꯒꯦ") and not core.endswith("ꯒꯗꯒꯦ") and len(core) > 3:
        return core[:-2] + "ꯕꯒꯦ" + p
    return None


def _what(words, i, rng, lex):
    core, p = _split(words[i])
    if i + 1 < len(words) and words[i + 1].startswith("ꯀꯧ"):
        if core == "ꯀꯔꯤ":
            return "ꯀꯩ" + p
        if core == "ꯀꯩ":
            return "ꯀꯔꯤ" + p
    return None


def _long(words, i, rng, lex):
    core, p = _split(words[i])
    if len(core) < 3 or core in FORMAL or core in INFORMAL:
        return None
    new = core[:-1] if _LONG.search(core) else core + "ꯥ" if _SHORT_CASE.search(core) else None
    if new and lex is not None and lex.get(new, 0) >= 5 and lex.get(core, 0) >= 1:
        return new + p
    return None


REWRITES = [_formality, _wh, _what, _long]


def _typo(words, i, rng, lex):
    core, p = _split(words[i])
    if not core:
        return None
    if core[-1] in LONSUM_FULL:
        return core[:-1] + LONSUM_FULL[core[-1]] + p
    m = [j for j in range(1, len(core)) if core[j] == "ꯏ" and core[j - 1] in "ꯥꯣ"]
    if m:
        j = rng.choice(m)
        return core[:j] + "ꯌ" + core[j + 1:] + p
    if "ꯪ" in core:
        return core.replace("ꯪ", "ꯡ", 1) + p
    return None


TYPOS = [_typo]


def _apply(words, rules, rng, k, lex=None):
    """Apply up to k rule edits at random positions where a rule changes the word."""
    words = list(words)
    spots = [(i, r) for i in range(len(words)) for r in rules]
    rng.shuffle(spots)
    done = 0
    for i, r in spots:
        if done >= k:
            break
        new = r(words, i, rng, lex)
        if new and new != words[i]:
            words[i] = new
            done += 1
    return words, done


def _end_mark(text: str, rng) -> str:
    core = text.rstrip(" ?꯫!")
    return core + rng.choice(["?", "?", "", "꯫"]) if text.rstrip().endswith("?") else text


def variants(question: str, rng: random.Random, n: int = 3, typo_rate: float = 0.3, tries: int = 12,
             lex: dict | None = None) -> list[str]:
    """Up to n distinct rewrites of a Mayek question (never the question itself). lex: word counts from real
    text; without it the long/short -ꯥ rewrite is off."""
    if "\n" in question or len(question) > 300:
        return []
    out = []
    for _ in range(tries):
        words, _ = _apply(question.split(), REWRITES, rng, rng.randint(1, 3), lex)
        if rng.random() < typo_rate:
            words, _ = _apply(words, TYPOS, rng, rng.randint(1, 2))
        v = _end_mark(" ".join(words), rng)
        if v != question and v not in out:
            out.append(v)
        if len(out) >= n:
            break
    return out


def lexicon() -> dict:
    """Word counts of the human-translated BPCC text ($MM_DATA/parallel/bpcc_train.jsonl)."""
    import os
    from collections import Counter
    c = Counter()
    path = os.path.join(os.environ.get("MM_DATA", ""), "parallel", "bpcc_train.jsonl")
    for line in open(path, encoding="utf-8"):
        c.update(w.strip(PUNCT) for w in json.loads(line)["mni"].split())
    return c


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--review", action="store_true", help="print rewrites of the MayekQA questions for review")
    ap.add_argument("--items", default="bench/mayekqa.jsonl")
    ap.add_argument("--n", type=int, default=3)
    a = ap.parse_args()
    rng = random.Random(0)
    lex = lexicon()
    for line in open(a.items, encoding="utf-8"):
        x = json.loads(line)
        print(x["q_mni"], "|", x["q_en"])
        for v in variants(x["q_mni"], rng, a.n, lex=lex):
            print("   ", v)


if __name__ == "__main__":
    main()
