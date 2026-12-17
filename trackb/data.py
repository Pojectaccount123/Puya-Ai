"""Tokenize the corpus into compact token streams for small-model training.

A small model cannot afford a 250K-row embedding, so the token ids actually used in the corpus are
remapped to a compact vocabulary (0 = <eos>, 1 = <unk>).  Bits-per-byte is unaffected by the
remapping.  For every split we store the token stream and the exact UTF-8 byte count of the text
it encodes, which is what bits-per-byte is normalized by.

Output layout ($MM_DATA/tok/<name>/):
  vocab.json               compact id -> original tokenizer id
  <split>-<category>.bin   uint32 token stream, documents separated by <eos>
  meta.json                byte and token counts per stream
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import random
import sys
from collections import Counter

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

MM = os.environ.get("MM_DATA", "/home/user/mm_data")


def load_docs(split: str, category: str, include_nc: bool = True):
    import pyarrow.parquet as pq

    docs = []
    for f in sorted(glob.glob(os.path.join(MM, "corpus", split, f"{category}-*.parquet"))):
        t = pq.read_table(f, columns=["text", "license"])
        for text, lic in zip(t.column("text").to_pylist(), t.column("license").to_pylist()):
            if not include_nc and "nc" in lic:
                continue
            docs.append(text)
    return docs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tokenizer", required=True, help="HF tokenizer dir/name, or 'bytes'")
    ap.add_argument("--name", required=True)
    ap.add_argument("--max-train-docs", type=int, default=None)
    ap.add_argument("--no-nc", action="store_true")
    args = ap.parse_args()
    out = os.path.join(MM, "tok", args.name)
    os.makedirs(out, exist_ok=True)
    if args.tokenizer == "bytes":
        enc = lambda s: list(s.encode("utf-8"))  # noqa: E731
    else:
        from transformers import AutoTokenizer

        tok = AutoTokenizer.from_pretrained(args.tokenizer)
        enc = lambda s: tok.encode(s, add_special_tokens=False)  # noqa: E731

    streams = {}
    for split in ("train", "val", "test"):
        for cat in ("native", "translit"):
            docs = load_docs(split, cat, include_nc=not args.no_nc)
            if split == "train" and args.max_train_docs:
                random.Random(0).shuffle(docs)
                docs = docs[: args.max_train_docs]
            ids, nbytes = [], 0
            for d in docs:
                ids.append(enc(d))
                nbytes += len(d.encode("utf-8"))
            streams[(split, cat)] = (ids, nbytes, len(docs))
            print(split, cat, len(docs), "docs", nbytes, "bytes", sum(map(len, ids)), "tokens", flush=True)
    # compact vocab from train streams (val/test unseen ids -> unk)
    cnt = Counter()
    for (split, _), (ids, _, _) in streams.items():
        if split == "train":
            for x in ids:
                cnt.update(x)
    vocab = [-1, -2] + [i for i, _ in cnt.most_common()]
    remap = {orig: k for k, orig in enumerate(vocab) if orig >= 0}
    json.dump(vocab, open(os.path.join(out, "vocab.json"), "w"))
    meta = {"tokenizer": args.tokenizer, "vocab_size": len(vocab), "streams": {}}
    for (split, cat), (ids, nbytes, ndocs) in streams.items():
        flat = []
        for x in ids:
            flat.extend(remap.get(t, 1) for t in x)
            flat.append(0)
        arr = np.asarray(flat, dtype=np.uint32)
        arr.tofile(os.path.join(out, f"{split}-{cat}.bin"))
        meta["streams"][f"{split}-{cat}"] = {"tokens": int(arr.size), "bytes": nbytes, "docs": ndocs,
                                             "bytes_per_token": nbytes / max(1, arr.size - ndocs)}
    json.dump(meta, open(os.path.join(out, "meta.json"), "w"), indent=1)
    print(json.dumps(meta, indent=1))


if __name__ == "__main__":
    main()
