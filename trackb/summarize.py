"""Summarize Track B runs into results/trackb_ablations.{md,json}."""
from __future__ import annotations

import glob
import json
import os

MM = os.environ.get("MM_DATA", "/home/user/mm_data")

DESC = {
    "mix16k": "native x4 + translit, 16K ext",
    "native16k": "native only, 16K ext",
    "translit16k": "translit only (no native), 16K ext",
    "mix8k": "native x4 + translit, 8K ext",
    "mix32k": "native x4 + translit, 32K ext",
    "scarce-native16k": "only 0.5M native tokens, no translit",
    "scarce-mix16k": "0.5M native tokens x31 + translit",
    "native16k-v2": "native only, 16K ext, tokenizer v2 + corpus v2",
    "mix16k-v2": "native x4 + translit, 16K ext, tokenizer v2 + corpus v2",
}


def main():
    rows = []
    for f in sorted(glob.glob(os.path.join(MM, "runs", "*", "result.json"))):
        r = json.load(open(f))
        if "skipped" in r:
            continue
        name = os.path.basename(os.path.dirname(f))
        ft = r["final_test"]
        rows.append({
            "run": name, "setup": DESC.get(name, ""), "vocab": r["cfg"]["vocab_size"],
            "params_M": round(r["params_total"] / 1e6, 1), "steps": r["log"][-1]["step"] if r["log"] else None,
            "train_MB": round(r["log"][-1]["train_bytes"] / 1e6, 1) if r["log"] else None,
            "native_test_bpb": ft.get("test-native_bpb"), "smol_bpb": ft.get("smol_bpb"),
            "translit_test_bpb": ft.get("test-translit_bpb"), "hours": round(r["train_seconds"] / 3600, 2),
        })
    os.makedirs("results", exist_ok=True)
    json.dump(rows, open("results/trackb_ablations.json", "w"), indent=1)
    lines = ["# Track B ablations (small from-scratch models, CPU)", "",
             "Same model (d=256, 6 layers, GQA 4/2, seq 512) and same number of steps (1500 x 8192 tokens)",
             "for every run.  Bits-per-byte on held-out data; lower is better.  SMOL = gold native Mayek",
             "sentences never seen in training.", "",
             "| run | setup | vocab | params | train MB | native test bpb | SMOL bpb | translit test bpb |",
             "|---|---|---:|---:|---:|---:|---:|---:|"]
    f = lambda x: "—" if x is None else f"{x:.4f}"  # noqa: E731
    for r in rows:
        lines.append(f"| {r['run']} | {r['setup']} | {r['vocab']:,} | {r['params_M']}M | {r['train_MB']} | "
                     f"{f(r['native_test_bpb'])} | {f(r['smol_bpb'])} | {f(r['translit_test_bpb'])} |")
    open("results/trackb_ablations.md", "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
