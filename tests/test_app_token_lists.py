"""The web and phone apps ship their own copy of tokenizer/misspelt_tokens.json (each app can only
load files inside its own folder). The copies must stay identical to the original."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ORIGINAL = ROOT / "tokenizer" / "misspelt_tokens.json"
COPIES = [ROOT / "deploy" / "web" / "misspelt_tokens.json", ROOT / "apps" / "mobile" / "src" / "misspelt_tokens.json"]


def test_app_copies_match_the_original():
    original = json.loads(ORIGINAL.read_text(encoding="utf-8"))
    assert original["token_ids"], "no token ids"
    for copy in COPIES:
        assert json.loads(copy.read_text(encoding="utf-8")) == original, f"{copy.relative_to(ROOT)} is out of date"
