"""Real model outputs for the demo material, written to one JSON-lines file.

    python media/demo/generate.py --questions questions_mni.jsonl --out outputs.jsonl

Every row is produced by MeiteiLon-2B with greedy decoding (no sampling, so it can be reproduced),
with the same prompt format as training and evaluation:
  chat         questions put into Meitei Mayek by IndicTrans2
  mt_en2mni /  held-out sentences from IN22-Conv and FLORES+ devtest (the benchmark subsets),
  mt_mni2en    with the benchmark's prompt; sentence chrF against the reference is stored
  math         GSM8K test problems in Meitei Mayek, step-by-step reasoning, checked against the answer
  baseline     Qwen3.5-2B (the general chat model of the same size) on the same Meitei Mayek questions
  tokens       how many pieces each tokenizer cuts the same sentences into
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time

import torch

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from training.chat_format import IM_END, render_prompt, split_reasoning  # noqa: E402

MM = os.environ.get("MM_DATA", "/home/user/mm_data")
MODEL = "Chingkheinganba/qwen3.5-2b-mayek16k-sft"
BASELINE = "Qwen/Qwen3.5-2B"


def jl(path):
    return [json.loads(l) for l in open(path, encoding="utf-8")]


class Gen:
    def __init__(self, name):
        from transformers import AutoModelForCausalLM, AutoTokenizer
        self.tok = AutoTokenizer.from_pretrained(name)
        self.model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.bfloat16).eval()
        self.stop = [i for i in {self.tok.convert_tokens_to_ids(IM_END), self.tok.eos_token_id} if isinstance(i, int)]

    @torch.no_grad()
    def __call__(self, prompt, max_new=160):
        ids = self.tok(prompt, return_tensors="pt", add_special_tokens=False)
        t = time.time()
        out = self.model.generate(**ids, max_new_tokens=max_new, do_sample=False, eos_token_id=self.stop,
                                  pad_token_id=self.stop[0], repetition_penalty=1.1, no_repeat_ngram_size=6)
        new = out[0, ids["input_ids"].shape[1]:]
        return self.tok.decode(new, skip_special_tokens=False), len(new), time.time() - t


def chrf(hyp, ref):
    from sacrebleu.metrics import CHRF
    return CHRF().sentence_score(hyp, [ref]).score


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--questions", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--parts", nargs="*", default=["tokens", "chat", "mt", "math", "baseline"])
    ap.add_argument("--threads", type=int, default=4)
    a = ap.parse_args()
    torch.set_num_threads(a.threads)
    f = open(a.out, "a", encoding="utf-8")

    def emit(row):
        f.write(json.dumps(row, ensure_ascii=False) + "\n")
        f.flush()
        print(row["part"], row.get("id", ""), flush=True)

    qs = jl(a.questions)
    if "tokens" in a.parts:
        from transformers import AutoTokenizer
        ours, base = AutoTokenizer.from_pretrained(MODEL), AutoTokenizer.from_pretrained("Qwen/Qwen3.5-2B-Base")
        for r in qs[:12]:
            s = r["q_mni"]
            emit({"part": "tokens", "id": r["id"], "text": s,
                  "ours": [ours.decode([t]) for t in ours(s, add_special_tokens=False)["input_ids"]],
                  "base": len(base(s, add_special_tokens=False)["input_ids"]),
                  "base_pieces": [base.convert_ids_to_tokens(t) for t in base(s, add_special_tokens=False)["input_ids"]]})
    if {"chat", "mt", "math"} & set(a.parts):
        g = Gen(MODEL)
        if "chat" in a.parts:
            for r in qs:
                raw, n, sec = g(render_prompt([{"role": "user", "content": r["q_mni"]}], think=False), 200)
                emit({"part": "chat", "id": r["id"], "q_en": r["q_en"], "q_mni": r["q_mni"],
                      "answer": split_reasoning(raw)[1], "tokens": n, "seconds": round(sec, 1)})
        if "mt" in a.parts:
            names = {"en": "English", "mni_mtei": "Manipuri (Meetei Mayek)"}
            for set_name, file, k in (("in22conv", "in22_conv.jsonl", 14), ("flores", "flores_devtest.jsonl", 8)):
                rows = [r for r in jl(os.path.join(MM, "bench", file))[:200] if 30 <= len(r["en"]) <= 120][:k]
                for r in rows:
                    for src, tgt, d in (("en", "mni_mtei", "en2mni"), ("mni_mtei", "en", "mni2en")):
                        instr = f"Translate the following {names[src]} text into {names[tgt]}. Output only the translation."
                        raw, n, sec = g(render_prompt([{"role": "user", "content": f"{instr}\n\n{r[src]}"}], think=False), 120)
                        hyp = split_reasoning(raw)[1]
                        emit({"part": "mt_" + d, "id": r["id"], "set": set_name, "src": r[src], "ref": r[tgt],
                              "hyp": hyp, "chrf": round(chrf(hyp, r[tgt]), 1), "seconds": round(sec, 1)})
        if "math" in a.parts:
            from data_pipeline.build_math import BOXED_INSTR
            from training.rewards import answers_match, extract_answer
            rows = sorted(jl(os.path.join(MM, "math", "gsm8k_mni_test.jsonl")), key=lambda r: len(r["question_en"]))[:14]
            for r in rows:
                raw, n, sec = g(render_prompt([{"role": "user", "content": f"{r['question_mni']}\n\n{BOXED_INSTR}"}]), 420)
                reasoning, answer = split_reasoning(raw)
                emit({"part": "math", "id": r["id"], "q_en": r["question_en"], "q_mni": r["question_mni"],
                      "gold": r["answer"], "reasoning": reasoning, "answer": answer,
                      "correct": bool(answers_match(extract_answer(raw if IM_END in raw else raw + IM_END), r["answer"])),
                      "tokens": n, "seconds": round(sec, 1)})
        del g
    if "baseline" in a.parts:
        g = Gen(BASELINE)
        for r in qs[:8]:
            msgs = [{"role": "user", "content": r["q_mni"]}]
            try:
                p = g.tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True, enable_thinking=False)
            except TypeError:
                p = g.tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
            raw, n, sec = g(p, 120)
            emit({"part": "baseline", "model": BASELINE, "id": r["id"], "q_en": r["q_en"], "q_mni": r["q_mni"],
                  "answer": raw.split(IM_END)[0].replace("<think>", "").replace("</think>", "").strip(),
                  "seconds": round(sec, 1)})


if __name__ == "__main__":
    main()
