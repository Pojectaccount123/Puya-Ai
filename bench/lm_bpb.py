"""MayekBench / language modelling: bits-per-byte of any HF causal LM on held-out Mayek text.

Bits-per-byte (not per-token loss) is comparable across tokenizers.  Each document is scored
independently: we prepend the model's BOS if it has one, and long documents are scored with a
sliding window (stride = window/2, only the new half of each window is counted).

Usage:
  python -m bench.lm_bpb --model Qwen/Qwen3.5-0.8B-Base --data native-test [--max-docs 300]
Data choices: native-test, translit-test (from the corpus test split), smol (eval_sets).
"""
from __future__ import annotations

import argparse
import glob
import json
import math
import os
import sys
import time

import torch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MM = os.environ.get("MM_DATA", "/home/user/mm_data")


def load_eval_docs(name: str, max_docs: int | None = None) -> list[str]:
    if name in ("native-test", "translit-test", "native-val", "translit-val"):
        import pyarrow.parquet as pq

        cat, split = name.split("-")
        docs = []
        for f in sorted(glob.glob(os.path.join(MM, "corpus", split, f"{cat}-*.parquet"))):
            docs += pq.read_table(f, columns=["text"]).column("text").to_pylist()
    elif name == "smol":
        docs = [l.strip() for l in open(os.path.join(MM, "eval_sets", "smolsent_mni_mtei.txt"), encoding="utf-8") if l.strip()]
    else:
        docs = [l.rstrip("\n") for l in open(name, encoding="utf-8") if l.strip()]
    docs.sort(key=lambda d: hash(d) % 10_000_019)  # deterministic subsample order
    return docs[:max_docs] if max_docs else docs


@torch.no_grad()
def score_docs(model, tok, docs, window=1024, device="cpu", dtype=torch.bfloat16):
    bos = tok.bos_token_id
    tot_bits, tot_bytes, tot_tok = 0.0, 0, 0
    for d in docs:
        ids = tok.encode(d, add_special_tokens=False)
        prefix = [bos] if bos is not None else [tok.eos_token_id or 0]
        ids = prefix + ids
        nll = 0.0
        stride = window // 2
        prev_end = 1  # tokens < prev_end already scored (position 0 = prefix, never scored)
        for start in range(0, max(1, len(ids) - 1), stride):
            end = min(start + window, len(ids))
            x = torch.tensor([ids[start:end]], device=device)
            with torch.autocast(device_type=device if isinstance(device, str) else device.type, dtype=dtype):
                logits = model(x).logits.float()
            logp = torch.log_softmax(logits[0, :-1], -1)
            tgt = x[0, 1:]
            lp = logp.gather(-1, tgt[:, None])[:, 0]
            # positions (in ids) of targets: start+1 .. end-1 ; count only those >= prev_end
            first = max(prev_end, start + 1) - (start + 1)
            nll -= float(lp[first:].sum())
            tot_tok += lp[first:].numel()
            prev_end = end
            if end == len(ids):
                break
        tot_bits += nll / math.log(2)
        tot_bytes += len(d.encode("utf-8"))
    return tot_bits / tot_bytes, tot_tok, tot_bytes


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--tokenizer", default=None)
    ap.add_argument("--data", default="native-test")
    ap.add_argument("--max-docs", type=int, default=None)
    ap.add_argument("--window", type=int, default=1024)
    ap.add_argument("--out", default="results/bench_lm_bpb.jsonl")
    args = ap.parse_args()
    from transformers import AutoModelForCausalLM, AutoTokenizer

    tok = AutoTokenizer.from_pretrained(args.tokenizer or args.model)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    model = AutoModelForCausalLM.from_pretrained(args.model, torch_dtype=torch.bfloat16).to(device).eval()
    docs = load_eval_docs(args.data, args.max_docs)
    t0 = time.time()
    bpb, ntok, nbytes = score_docs(model, tok, docs, args.window, device)
    r = {"model": args.model, "data": args.data, "docs": len(docs), "bytes": nbytes, "tokens": ntok,
         "bytes_per_token": nbytes / max(1, ntok), "bpb": bpb, "seconds": round(time.time() - t0)}
    print(json.dumps(r))
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    with open(args.out, "a") as f:
        f.write(json.dumps(r) + "\n")


if __name__ == "__main__":
    main()
