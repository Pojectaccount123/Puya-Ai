"""Form responses become clean feedback lines: junk dropped, details removed, last copy of an answer kept."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "deploy/feedback"))
from to_jsonl import clean, convert, split  # noqa: E402


def test_convert():
    items, dropped = convert(ROOT / "tests/fixtures/feedback_responses.csv")
    assert dropped == 2                                       # "spam" and the wrong model
    assert [(i["question"], i["rating"], i["correction"]) for i in items] == [
        ("ꯑꯃꯨꯛ", "up", None),
        ("ꯍꯦꯜꯂꯣ [number]", "down", "ꯑꯇꯣꯞꯄ"),                 # the later copy, with the rating changed
    ]
    assert list(items[0]) == ["question", "answer", "rating", "correction", "model", "date"]


def test_assistant_reports_are_kept_apart():
    base = {"question": "ꯑꯃꯨꯛ", "answer": "ꯍꯣꯏ", "rating": "down", "correction": None, "date": "2026-12-20T10:00:00Z"}
    own = clean({**base, "model": "meiteilon-2b-v4"})
    report = clean({**base, "model": "meiteilon-assistant-gemini-3.8-flash"})
    assert own and report
    assert split([own, report]) == ([own], [report])
