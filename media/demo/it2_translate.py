"""Translate one field of a JSON-lines file with IndicTrans2 (run in the IndicTrans2 environment).

    it2env/bin/python media/demo/it2_translate.py in.jsonl out.jsonl --src en --dst mni --field q_en --to q_mni

Used for the demo material: English questions are put into Meitei Mayek by an independent system,
and the model's Meitei Mayek answers are put back into English so they can be checked.
"""
from __future__ import annotations

import argparse
import json
import os
import sys

import torch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from bench.mt_it2 import translate  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("inp")
    ap.add_argument("out")
    ap.add_argument("--src", choices=["en", "mni"], required=True)
    ap.add_argument("--dst", choices=["en", "mni"], required=True)
    ap.add_argument("--field", required=True)
    ap.add_argument("--to", required=True)
    ap.add_argument("--threads", type=int, default=4)
    a = ap.parse_args()
    from IndicTransToolkit.processor import IndicProcessor
    from transformers import AutoModelForSeq2SeqLM, AutoTokenizer
    torch.set_num_threads(a.threads)
    name = "ai4bharat/indictrans2-en-indic-1B" if a.src == "en" else "ai4bharat/indictrans2-indic-en-1B"
    code = {"en": "eng_Latn", "mni": "mni_Mtei"}
    tok = AutoTokenizer.from_pretrained(name, trust_remote_code=True)
    model = AutoModelForSeq2SeqLM.from_pretrained(name, trust_remote_code=True, torch_dtype=torch.float32).eval()
    rows = [json.loads(l) for l in open(a.inp, encoding="utf-8")]
    # long answers are translated sentence by sentence, then joined
    pieces, owner = [], []
    for i, r in enumerate(rows):
        text = (r.get(a.field) or "").replace("\n", " ")
        parts = [p.strip() for p in text.replace("꯫", "꯫\n").replace("? ", "?\n").split("\n") if p.strip()] or [""]
        for p in parts:
            pieces.append(p[:600])
            owner.append(i)
    out = translate(model, tok, IndicProcessor(inference=True), pieces, code[a.src], code[a.dst], "cpu", beams=4)
    joined = [[] for _ in rows]
    for i, o in zip(owner, out):
        joined[i].append(o)
    with open(a.out, "w", encoding="utf-8") as f:
        for r, j in zip(rows, joined):
            f.write(json.dumps({**r, a.to: " ".join(x for x in j if x)}, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
