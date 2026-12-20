"""The feedback collector and both apps remove personal details with the same rules."""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
CASES = json.loads((ROOT / "tests/fixtures/scrub_cases.json").read_text(encoding="utf-8"))
sys.path.insert(0, str(ROOT / "deploy/feedback"))
from scrub import scrub  # noqa: E402


@pytest.mark.parametrize("text,want", CASES)
def test_server(text, want):
    assert scrub(text) == want


@pytest.mark.skipif(not shutil.which("node"), reason="needs node")
@pytest.mark.parametrize("module", ["deploy/web/scrub.js", "apps/mobile/src/scrub.ts", "apps/assistant/src/scrub.ts"])
def test_apps(module):
    script = (f"const {{ scrub }} = await import({json.dumps(str(ROOT / module))});"
              f"const cases = {json.dumps(CASES, ensure_ascii=False)};"
              "console.log(JSON.stringify(cases.map(([t]) => scrub(t))));")
    out = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", script],
                         capture_output=True, text=True, check=True).stdout
    assert json.loads(out) == [w for _, w in CASES]
