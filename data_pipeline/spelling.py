"""Fix one kind of Meetei Mayek misspelling: a full consonant where a lonsum (final) letter belongs,
or ꯌ where ꯏ belongs. ꯉꯃꯍꯜꯂꯤ for ꯉꯝꯍꯜꯂꯤ, ꯑꯗꯣꯃꯒꯤ for ꯑꯗꯣꯝꯒꯤ, ꯑꯩꯈꯣꯌ for ꯑꯩꯈꯣꯏ: the word sounds almost right,
because a bare consonant is read with a short "a", but it is wrong.

The machine-translated Alpaca set has about 29 such words per 1,000, and the v3 chat model writes
about 27 per 1,000; professional translations (BPCC) have 0.3. A word is corrected only when it is
rare in clean text and becomes a common word once some of those letters are swapped, so correct
rare words are left alone.

  python -m data_pipeline.spelling FILE.jsonl --field answer     # errors per 1,000 words, with examples
"""
from __future__ import annotations

import argparse
import collections
import gzip
import itertools
import json
import os
import re

FULL2LON = {"ꯀ": "ꯛ", "ꯂ": "ꯜ", "ꯃ": "ꯝ", "ꯄ": "ꯞ", "ꯅ": "ꯟ", "ꯇ": "ꯠ", "ꯉ": "ꯡ", "ꯌ": "ꯏ"}
_AFTER = set("ꯣꯤꯥꯦꯧꯨꯩꯪ꯭")   # vowel signs and the apun: a letter followed by one of these is not final
WORD = re.compile(r"[\uABC0-\uABEA\uABED]+")


def _open(path):
    return gzip.open(path, "rt", encoding="utf-8") if path.endswith(".gz") else open(path, encoding="utf-8")


def clean_counts(bpcc: str, chat_mni: str | None = None) -> collections.Counter:
    """Word counts from clean Mayek: the BPCC human translations, plus the IndicTrans2 conversations if given."""
    c = collections.Counter()
    with _open(bpcc) as f:
        for line in f:
            c.update(WORD.findall(json.loads(line)["mni"]))
    if chat_mni and os.path.exists(chat_mni):
        with _open(chat_mni) as f:
            for line in f:
                for m in json.loads(line).get("mni", []):
                    c.update(WORD.findall(m["content"]))
    return c


class Speller:
    def __init__(self, counts: collections.Counter, rare: int = 2, common: int = 20, max_swaps: int = 3):
        self.counts, self.rare, self.common, self.max_swaps = counts, rare, common, max_swaps
        self._cache: dict[str, str | None] = {}

    def fix_word(self, w: str) -> str | None:
        """The corrected word, or None when w is not this kind of misspelling."""
        if w in self._cache:
            return self._cache[w]
        best = None
        if self.counts[w] < self.rare:
            pos = [i for i, ch in enumerate(w) if ch in FULL2LON and (i == len(w) - 1 or w[i + 1] not in _AFTER)]
            for k in range(1, min(self.max_swaps, len(pos)) + 1):
                for swap in itertools.combinations(pos, k):
                    v = "".join(FULL2LON[ch] if i in swap else ch for i, ch in enumerate(w))
                    if self.counts[v] >= self.common and (best is None or self.counts[v] > self.counts[best]):
                        best = v
                if best:
                    break
        self._cache[w] = best
        return best

    def fix_text(self, text: str) -> tuple[str, int]:
        n = 0

        def sub(m):
            nonlocal n
            v = self.fix_word(m.group())
            if v:
                n += 1
                return v
            return m.group()
        return WORD.sub(sub, text), n

    def errors(self, texts) -> tuple[int, list[tuple[str, str]]]:
        """(Mayek words, [(misspelt, fixed), ...]) over the texts."""
        n, errs = 0, []
        for t in texts:
            for w in WORD.findall(t):
                n += 1
                v = self.fix_word(w)
                if v:
                    errs.append((w, v))
        return n, errs


def default_speller() -> Speller | None:
    """A speller from $MM_DATA/parallel/bpcc_train.jsonl, or None if that file is not there."""
    path = os.path.join(os.environ.get("MM_DATA", ""), "parallel", "bpcc_train.jsonl")
    return Speller(clean_counts(path)) if os.path.exists(path) else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+", help="JSONL files")
    ap.add_argument("--field", default="answer")
    a = ap.parse_args()
    sp = default_speller()
    if sp is None:
        raise SystemExit("needs $MM_DATA/parallel/bpcc_train.jsonl")
    for path in a.files:
        with _open(path) as f:
            texts = [json.loads(line).get(a.field, "") for line in f]
        n, errs = sp.errors(texts)
        print(f"{path}: {n} words, {1000 * len(errs) / max(n, 1):.1f} misspelt per 1,000;",
              collections.Counter(errs).most_common(8))


if __name__ == "__main__":
    main()
