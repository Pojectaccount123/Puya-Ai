"""Build content.js for video 1 from real model outputs (media/demo/generate.py).

    python media/video/v1/build_content.py OUTPUTS.jsonl [MORE_OUTPUTS.jsonl ...] [--it2 /path/to/it2env/bin/python]

Every Meitei Mayek line in the video is a model output, cut at a sentence boundary and never edited.
English glosses of the shown text are made by IndicTrans2 (an independent system), not by hand.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))

# what is shown: (output id, number of leading sentences kept)
CHAT = ("q16", 2)
CARDS = [("r07", 1, "School"), ("r19", 1, "Work"), ("r08", 2, "Family")]
MT1, MT2 = ("mt_en2mni", "in22conv-13"), ("mt_mni2en", "in22conv-15")
MATH = "gsm8k-test-776"
BASE = "q00"
TOK_SENTENCE = "ꯑꯩ ꯃꯅꯤꯄꯨꯔꯗꯒꯤ ꯂꯥꯛꯂꯤ꯫"
SENT = re.compile(r"(?<=[꯫])\s+")
MAYEK_DIGITS = str.maketrans("꯰꯱꯲꯳꯴꯵꯶꯷꯸꯹", "0123456789")


def head(text, n):
    return " ".join(SENT.split(text.strip())[:n]).strip()


def it2_gloss(it2, texts):
    with tempfile.TemporaryDirectory() as d:
        src, dst = os.path.join(d, "in.jsonl"), os.path.join(d, "out.jsonl")
        with open(src, "w", encoding="utf-8") as f:
            for t in texts:
                f.write(json.dumps({"t": t}, ensure_ascii=False) + "\n")
        env = {**os.environ, "HF_TOKEN": os.environ.get("HF_TOKEN", "")}
        subprocess.run([it2, os.path.join(ROOT, "media/demo/it2_translate.py"), src, dst, "--src", "mni", "--dst", "en",
                        "--field", "t", "--to", "en"], check=True, env=env, cwd=ROOT)
        return [json.loads(l)["en"] for l in open(dst, encoding="utf-8")]


def tidy_en(s):
    s = re.sub(r"\s+([,.;:!?])", r"\1", s)
    s = re.sub(r"\*\s*\*", "", s)
    return re.sub(r"\s+", " ", s).strip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("outputs", nargs="+")
    ap.add_argument("--it2", default="/home/user/it2env/bin/python")
    ap.add_argument("--out", default=os.path.join(HERE, "content.js"))
    a = ap.parse_args()
    rows = [json.loads(l) for p in a.outputs for l in open(p, encoding="utf-8")]
    chat = {r["id"]: r for r in rows if r["part"] == "chat"}
    base = {r["id"]: r for r in rows if r["part"] == "baseline"}
    mt = {(r["part"], r["id"]): r for r in rows if r["part"].startswith("mt_")}
    math = {r["id"]: r for r in rows if r["part"] == "math"}
    toks = [r for r in rows if r["part"] == "tokens"]

    c_chat = chat[CHAT[0]]
    shown = [head(c_chat["answer"], CHAT[1])] + [head(chat[i]["answer"], n) for i, n, _ in CARDS]
    glosses = [tidy_en(g) for g in it2_gloss(a.it2, shown)]

    m = math[MATH]
    assert m["correct"], "the maths example must be a correct answer"
    boxed = re.search(r"\\boxed\{([^}]*)\}", m["answer"]).group(1)

    b = base[BASE]["answer"]
    b_first = tidy_en(re.sub(r"\*+", "", b.split("\n")[0]))

    from transformers import AutoTokenizer  # pieces for the tokenizer scene
    tb = AutoTokenizer.from_pretrained("Qwen/Qwen3.5-2B-Base")
    to = AutoTokenizer.from_pretrained("Chingkheinganba/qwen3.5-2b-mayek16k-sft")
    bs = list(range(33, 127)) + list(range(161, 173)) + list(range(174, 256))
    cs, n = bs[:], 0
    for x in range(256):
        if x not in bs:
            bs.append(x); cs.append(256 + n); n += 1
    inv = {chr(c): x for x, c in zip(bs, cs)}
    base_pieces = [" ".join(f"{inv[ch]:02X}" for ch in tb.convert_ids_to_tokens(i))
                   for i in tb.encode(TOK_SENTENCE, add_special_tokens=False)]
    our_pieces = [to.decode([i]) for i in to.encode(TOK_SENTENCE, add_special_tokens=False)]

    C = {
        "chat": {"q": c_chat["q_mni"], "q_en": c_chat["q_en"], "a": shown[0], "a_en": glosses[0]},
        "mt1": {"src": mt[MT1]["src"], "hyp": mt[MT1]["hyp"], "chrf": mt[MT1]["chrf"]},
        "mt2": {"src": mt[MT2]["src"], "hyp": tidy_en(mt[MT2]["hyp"]), "chrf": mt[MT2]["chrf"]},
        "mt_source": "Sentences from IN22, a public test set kept out of training.",
        "math": {"q": m["q_mni"], "q_en": m["q_en"], "steps": [s for s in m["reasoning"].split("\n") if s.strip()],
                 "answer": boxed, "answer_latin": boxed.translate(MAYEK_DIGITS)},
        "cards": [{"tag": tag, "q": chat[i]["q_mni"], "q_en": chat[i]["q_en"], "a": shown[k + 1], "a_en": glosses[k + 1]}
                  for k, (i, _, tag) in enumerate(CARDS)],
        "base": {"who": f"Qwen3.5-2B, asked \u201c{base[BASE]['q_en']}\u201d in Meitei Mayek", "text": b_first,
                 "guesses": ["Tibetan", "Thai", "Burmese", "Vietnamese"],
                 "note": f"{sum(1 for r in base.values() if re.search(r'[一-鿿]', r['answer']))} of its {len(base)} replies to our questions came back in Chinese."},
        "tok": {"sentence": TOK_SENTENCE, "gloss": "\u201cI come from Manipur.\u201d", "base": base_pieces, "ours": our_pieces},
        "results": {
            "rows": [
                {"name": "MeiteiLon-2B", "v": 0.900, "ours": True},
                {"name": "ManipuriGPT-135M", "v": 0.990},
                {"name": "Qwen2.5-3B Manipuri fine-tune", "v": 1.064},
                {"name": "Qwen3.5-2B", "v": 1.896},
            ],
            "topic": "Topic test (SIB-200): MeiteiLon <b>50%</b> &nbsp;·&nbsp; next best Manipuri model 17%",
            "note": "Bits per byte on FLORES+ devtest, LLMs only. Sarvam-Translate (7.2) and its Manipuri fine-tune (4.1) are off the "
                    "chart. Dedicated translation systems still translate better than MeiteiLon. Llama-based models "
                    "were not tested (gated).",
        },
        "fine": "Real outputs from the MeiteiLon-2B chat model, greedy decoding, cut at sentence ends and otherwise unedited. "
                "Questions were machine-translated from English; English lines are IndicTrans2 translations. "
                "Typing, waiting and streaming speeds are illustrative. Benchmarks: MayekBench, December 2026.",
    }
    with open(a.out, "w", encoding="utf-8") as f:
        f.write("// generated by build_content.py from real model outputs; do not edit by hand\n")
        f.write("window.C = " + json.dumps(C, ensure_ascii=False, indent=1) + ";\n")
    print(json.dumps(C, ensure_ascii=False, indent=1)[:4000])


if __name__ == "__main__":
    main()
