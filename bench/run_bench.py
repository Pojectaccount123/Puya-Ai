"""MayekBench v0 task runner for Hugging Face causal LMs (base or chat), CPU or GPU.

Tasks
  sib        SIB-200 topic classification (7 classes), 5-shot, scored by label likelihood
             (acc = sum log-prob, acc_norm = log-prob per label byte)
  mt_en2mni  English -> Meetei Mayek, 4-shot (FLORES dev demos), greedy; chrF++ on
             FLORES devtest (silver Mayek refs) and SMOL (gold Mayek refs)
  mt_mni2en  Meetei Mayek -> English, same data
  math       GSM8K translated to Mayek (data_pipeline/build_math.py), chat format with reasoning,
             accuracy of the \\boxed{} answer (chat / SFT models only)

Language modelling bits-per-byte is in bench/lm_bpb.py.

Usage:
  python -m bench.run_bench --model Qwen/Qwen3.5-2B-Base --tasks sib mt_en2mni --limit 100
  python -m bench.run_bench --model ckpt/sft/final --chat --tasks math mt_en2mni
Results are appended to results/mayekbench.jsonl.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import random
import sys
import time

import torch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from training.chat_format import render_prompt  # noqa: E402

MM = os.environ.get("MM_DATA", "/home/user/mm_data")
BENCH = os.path.join(MM, "bench")
SIB_LABELS = ["science/technology", "travel", "politics", "sports", "health", "entertainment", "geography"]


def jl(name):
    return [json.loads(l) for l in open(os.path.join(BENCH, name), encoding="utf-8")]


class LM:
    def __init__(self, path, device, tokenizer=None):
        from transformers import AutoTokenizer

        from training.cpt import load_model

        self.tok = AutoTokenizer.from_pretrained(tokenizer or path)
        self.model = load_model(path).to(device).eval()
        self.device = device

    @torch.no_grad()
    def loglik(self, context: str, continuations: list[str]) -> list[tuple[float, int]]:
        """Sum log-prob of each continuation given context.  The context is run once; each
        continuation reuses a copy of its cache, so memory stays at a few positions' logits."""
        import copy

        ctx = self.tok.encode(context, add_special_tokens=False)
        x = torch.tensor([ctx], device=self.device)
        with torch.autocast(device_type=self.device, dtype=torch.bfloat16):
            out = self.model(input_ids=x, use_cache=True, logits_to_keep=1)
        last = out.logits[0, -1:].float()
        res = []
        for c in continuations:
            ids = self.tok.encode(c, add_special_tokens=False)
            logits = last
            if len(ids) > 1:
                pkv = copy.deepcopy(out.past_key_values)
                y = torch.tensor([ids[:-1]], device=self.device)
                with torch.autocast(device_type=self.device, dtype=torch.bfloat16):
                    o2 = self.model(input_ids=y, past_key_values=pkv, use_cache=True)
                logits = torch.cat([last, o2.logits[0].float()], 0)
            lp = torch.log_softmax(logits, -1).gather(-1, torch.tensor(ids, device=self.device)[:, None])[:, 0]
            res.append((float(lp.sum()), len(ids)))
        return res

    @torch.no_grad()
    def generate(self, prompts: list[str], max_new: int, stop: list[str], batch: int = 8) -> list[str]:
        self.tok.padding_side = "left"
        if self.tok.pad_token_id is None:
            self.tok.pad_token = self.tok.eos_token
        outs = []
        for i in range(0, len(prompts), batch):
            enc = self.tok(prompts[i:i + batch], return_tensors="pt", padding=True, add_special_tokens=False).to(self.device)
            with torch.autocast(device_type=self.device, dtype=torch.bfloat16):
                g = self.model.generate(**enc, max_new_tokens=max_new, do_sample=False, pad_token_id=self.tok.pad_token_id)
            for row in g[:, enc["input_ids"].shape[1]:]:
                t = self.tok.decode(row, skip_special_tokens=False)
                for s in stop:
                    t = t.split(s)[0]
                outs.append(t.strip())
        return outs


def task_sib(lm: LM, limit=None, shots=5, chat=False):
    train, test = jl("sib200_train.jsonl"), jl("sib200_test.jsonl")[:limit]
    rng = random.Random(0)
    head = "Topic classification of Manipuri sentences. Topics: " + ", ".join(SIB_LABELS) + ".\n\n"
    acc = accn = 0
    for r in test:
        demos = rng.sample(train, shots)
        ctx = head + "".join(f"Sentence: {d['mni_mtei']}\nTopic: {d['category']}\n\n" for d in demos)
        ctx += f"Sentence: {r['mni_mtei']}\nTopic:"
        if chat:
            ctx = render_prompt([{"role": "user", "content": ctx}], think=False)
        scores = lm.loglik(ctx, [" " + l for l in SIB_LABELS])
        s = [x[0] for x in scores]
        sn = [x[0] / len(l.encode()) for x, l in zip(scores, SIB_LABELS)]
        acc += SIB_LABELS[s.index(max(s))] == r["category"]
        accn += SIB_LABELS[sn.index(max(sn))] == r["category"]
    return {"sib_acc": acc / len(test), "sib_acc_norm": accn / len(test), "sib_n": len(test)}


def _chrf(hyps, refs):
    from sacrebleu.metrics import CHRF

    return CHRF(word_order=2).corpus_score(hyps, [refs]).score


def task_mt(lm: LM, direction: str, limit=None, chat=False, batch=8):
    demos = sorted(jl("flores_dev.jsonl"), key=lambda r: abs(len(r["en"]) - 100))[:4]
    src_k, tgt_k = ("en", "mni_mtei") if direction == "en2mni" else ("mni_mtei", "en")
    names = {"en": "English", "mni_mtei": "Manipuri (Meetei Mayek)"}
    res = {}
    for set_name, rows in (("flores", jl("flores_devtest.jsonl")), ("smol", jl("smol.jsonl"))):
        rows = rows[:limit]
        if chat:
            instr = f"Translate the following {names[src_k]} text into {names[tgt_k]}. Output only the translation."
            prompts = [render_prompt([{"role": "user", "content": f"{instr}\n\n{r[src_k]}"}], think=False) for r in rows]
            stop = ["<|im_end|>"]
        else:
            shot = "".join(f"{names[src_k]}: {d[src_k]}\n{names[tgt_k]}: {d[tgt_k]}\n\n" for d in demos)
            prompts = [shot + f"{names[src_k]}: {r[src_k]}\n{names[tgt_k]}:" for r in rows]
            stop = ["\n", "<|endoftext|>", "<|im_end|>"]
        max_new = 256 if tgt_k == "en" else 192  # extended tokenizers need fewer; base Qwen needs ~14 tok/word
        hyps = lm.generate(prompts, max_new, stop, batch=batch)
        res[f"mt_{direction}_{set_name}_chrf"] = _chrf(hyps, [r[tgt_k] for r in rows])
        res[f"mt_{direction}_{set_name}_n"] = len(rows)
        res[f"mt_{direction}_{set_name}_sample"] = hyps[:2]
    return res


def task_math(lm: LM, limit=None, max_new=1024, batch=8):
    from training.rewards import answers_match, extract_answer

    p = os.path.join(MM, "math", "gsm8k_mni_test.jsonl")
    if not os.path.exists(p):
        return {"math_error": "run data_pipeline/build_math.py first"}
    from data_pipeline.build_math import BOXED_INSTR

    rows = [json.loads(l) for l in open(p, encoding="utf-8")][:limit]
    prompts = [render_prompt([{"role": "user", "content": f"{r['question_mni']}\n\n{BOXED_INSTR}"}]) for r in rows]
    outs = lm.generate(prompts, max_new, ["<|im_end|>"], batch=batch)
    ok = [answers_match(extract_answer(o + "<|im_end|>"), r["answer"]) for o, r in zip(outs, rows)]
    return {"math_acc": sum(ok) / max(1, len(ok)), "math_n": len(ok)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--tokenizer", default=None)
    ap.add_argument("--tasks", nargs="*", default=["sib", "mt_en2mni", "mt_mni2en"])
    ap.add_argument("--chat", action="store_true", help="use the chat format (instruct / SFT models)")
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--batch", type=int, default=8)
    ap.add_argument("--threads", type=int, default=4)
    ap.add_argument("--out", default="results/mayekbench.jsonl")
    args = ap.parse_args()
    torch.set_num_threads(args.threads)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    lm = LM(args.model, device, args.tokenizer)
    res = {"model": args.model, "chat": args.chat, "limit": args.limit}
    t0 = time.time()
    for t in args.tasks:
        if t == "sib":
            res.update(task_sib(lm, args.limit, chat=args.chat))
        elif t in ("mt_en2mni", "mt_mni2en"):
            res.update(task_mt(lm, t[3:], args.limit, chat=args.chat, batch=args.batch))
        elif t == "math":
            res.update(task_math(lm, args.limit, batch=args.batch))
        print(json.dumps({k: v for k, v in res.items()}, ensure_ascii=False), flush=True)
    res["seconds"] = round(time.time() - t0)
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    with open(args.out, "a", encoding="utf-8") as f:
        f.write(json.dumps(res, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
