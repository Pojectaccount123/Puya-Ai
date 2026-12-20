"""Turn the MeiteiLon feedback form's responses into one JSON line per item.

Both apps send each shared item to a Google Form as a JSON line. Download the responses as CSV (in the
form: Responses, the three dots, Download responses (.csv); or in the linked Sheet: File, Download,
Comma-separated values), then:

    python deploy/feedback/to_jsonl.py responses.csv -o feedback.jsonl
    python deploy/feedback/to_jsonl.py responses.csv -o feedback.jsonl --push   # also to the private HF dataset

Each line is {"question", "answer", "rating", "correction", "model", "date"}. Rows that are not feedback
items are dropped, personal details are removed again (scrub.py), and when an answer was sent more than
once (its rating changed) only the last one is kept.
"""
import argparse
import csv
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from scrub import scrub  # noqa: E402

DATASET = "Chingkheinganba/meiteilon-feedback"
LIMITS = {"question": 4000, "answer": 8000, "correction": 4000}
MODEL = re.compile(r"^meiteilon-[a-z0-9.\-]{1,40}$")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?Z)?$")


def clean(item):
    """The item as it is stored, or None if it is not a feedback item."""
    if not isinstance(item, dict):
        return None
    out = {}
    for key in ("question", "answer", "correction"):
        v = item.get(key)
        if v is None and key == "correction":
            out[key] = None
            continue
        if not isinstance(v, str) or len(v) > LIMITS[key]:
            return None
        v = v.strip()
        out[key] = scrub(v) if v else None
    if not out["question"] or out["answer"] is None:
        return None
    rating, model, date = item.get("rating"), item.get("model"), item.get("date")
    if rating not in ("up", "down", None):
        return None
    if not isinstance(model, str) or not MODEL.match(model) or not isinstance(date, str) or not DATE.match(date):
        return None
    return {"question": out["question"], "answer": out["answer"], "rating": rating,
            "correction": out["correction"], "model": model, "date": date}


def convert(csv_path):
    """Feedback items from the responses CSV, oldest first, the last copy of each answer only."""
    with open(csv_path, newline="", encoding="utf-8-sig") as f:
        rows = list(csv.reader(f))
    if not rows:
        return [], 0
    head = [h.strip().lower() for h in rows[0]]
    col = head.index("item") if "item" in head else len(head) - 1     # the form's one question
    kept, dropped = {}, 0
    for row in rows[1:]:
        try:
            item = clean(json.loads(row[col]))
        except (IndexError, ValueError):
            item = None
        if item is None:
            dropped += 1
            continue
        key = (item["question"], item["answer"], item["date"])
        kept.pop(key, None)                    # re-insert so the order follows the last copy
        kept[key] = item
    return list(kept.values()), dropped


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("csv", help="responses downloaded from the form or its Sheet")
    ap.add_argument("-o", "--out", default="feedback.jsonl")
    ap.add_argument("--push", action="store_true", help=f"also upload to the private dataset {DATASET}")
    args = ap.parse_args()
    items, dropped = convert(args.csv)
    with open(args.out, "w", encoding="utf-8") as f:
        for it in items:
            f.write(json.dumps(it, ensure_ascii=False) + "\n")
    print(f"{len(items)} items to {args.out}; {dropped} rows were not feedback items")
    if args.push:
        from huggingface_hub import HfApi
        HfApi().upload_file(path_or_fileobj=args.out, path_in_repo="data/feedback.jsonl", repo_id=DATASET,
                            repo_type="dataset", commit_message=f"Feedback: {len(items)} items")
        print(f"uploaded to {DATASET}")


if __name__ == "__main__":
    main()
