"""Builds src/roman/mayek_words.json: the Meitei Mayek words of the clean BPCC human translations that occur
at least 3 times, most frequent first. The Romanised keyboard shows the spellings that are real words first.

    MM_DATA=/path/to/mm_data python apps/mobile/scripts/build_word_list.py
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
sys.path.insert(0, ROOT)
from data_pipeline.spelling import clean_counts  # noqa: E402

MIN_COUNT = 3

counts = clean_counts(os.path.join(os.environ["MM_DATA"], "parallel", "bpcc_train.jsonl"))
words = [w for w, k in sorted(counts.items(), key=lambda x: (-x[1], x[0])) if k >= MIN_COUNT]
out = os.path.join(ROOT, "apps", "mobile", "src", "roman", "mayek_words.json")
with open(out, "w", encoding="utf-8") as f:
    json.dump({"about": f"Meitei Mayek words seen at least {MIN_COUNT} times in the BPCC human translations, most "
                        "frequent first (apps/mobile/scripts/build_word_list.py).",
               "words": " ".join(words)}, f, ensure_ascii=False)
print(len(words), "words ->", out, os.path.getsize(out), "bytes")
