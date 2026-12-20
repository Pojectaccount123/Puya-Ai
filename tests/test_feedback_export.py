"""Form responses become clean feedback lines: junk dropped, details removed, last copy of an answer kept."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "deploy/feedback"))
from to_jsonl import convert  # noqa: E402


def test_convert():
    items, dropped = convert(ROOT / "tests/fixtures/feedback_responses.csv")
    assert dropped == 2                                       # "spam" and the wrong model
    assert [(i["question"], i["rating"], i["correction"]) for i in items] == [
        ("ꯑꯃꯨꯛ", "up", None),
        ("ꯍꯦꯜꯂꯣ [number]", "down", "ꯑꯇꯣꯞꯄ"),                 # the later copy, with the rating changed
    ]
    assert list(items[0]) == ["question", "answer", "rating", "correction", "model", "date"]
