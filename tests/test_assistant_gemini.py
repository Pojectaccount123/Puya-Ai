"""MeiteiLon Assistant reads Gemini's answer stream and errors correctly (apps/assistant/src/sse.ts)."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
SSE = ROOT / "apps/assistant/src/sse.ts"
pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="needs node")


def run(body: str):
    script = f"const m = await import({json.dumps(str(SSE))});\nconst out = await (async () => {{ {body} }})();\nconsole.log(JSON.stringify(out));"
    res = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", script],
                         capture_output=True, text=True)
    assert res.returncode == 0, res.stderr
    return json.loads(res.stdout)


def event(obj) -> str:
    return "data: " + json.dumps(obj, ensure_ascii=False) + "\r\n\r\n"


PIECES = [
    {"candidates": [{"content": {"role": "model", "parts": [{"text": "thinking…", "thought": True}]}}]},
    {"candidates": [{"content": {"role": "model", "parts": [{"text": "ꯈꯨꯔꯨꯝꯖꯔꯤ꯫ "}]}}]},
    {"candidates": [{"content": {"role": "model", "parts": [{"text": "ꯑꯩꯍꯥꯛ ꯃꯩꯇꯩꯂꯣꯟ꯫", "thoughtSignature": "c2ln"}]},
                     "finishReason": "STOP"}]},
]


def test_stream_arriving_in_small_pieces():
    stream = "".join(event(p) for p in PIECES)
    got = run(f"""
      const all = {json.dumps(stream)};
      let used = 0, text = '', sig, finish;
      for (let n = 1; n <= all.length; n += 7) {{           // the response grows a few characters at a time
        const r = m.readEvents(all.slice(0, n), used); used = r.next;
        for (const e of r.events) {{ const c = m.parseChunk(e); text += c.text; sig = c.signature ?? sig; finish = c.finish ?? finish; }}
      }}
      const r = m.readEvents(all + '\\n\\n', used);
      for (const e of r.events) {{ const c = m.parseChunk(e); text += c.text; sig = c.signature ?? sig; finish = c.finish ?? finish; }}
      return {{ text, sig, finish }};
    """)
    assert got == {"text": "ꯈꯨꯔꯨꯝꯖꯔꯤ꯫ ꯑꯩꯍꯥꯛ ꯃꯩꯇꯩꯂꯣꯟ꯫", "sig": "c2ln", "finish": "STOP"}


def test_half_an_event_waits():
    got = run(f"return m.readEvents({json.dumps(event(PIECES[1]) + 'data: {\"cand')}, 0);")
    assert len(got["events"]) == 1 and got["next"] == len(event(PIECES[1]))


def test_refused_question():
    got = run("return m.parseChunk(JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } }));")
    assert got["blocked"] == "SAFETY" and got["text"] == ""
    assert "won't answer" in run("return m.emptyAnswer(undefined, 'SAFETY');")


def err(code, status, message, details=()):
    return {"error": {"code": code, "status": status, "message": message, "details": list(details)}}


CASES = [
    (err(400, "INVALID_ARGUMENT", "API key not valid. Please pass a valid API key.",
         [{"@type": "type.googleapis.com/google.rpc.ErrorInfo", "reason": "API_KEY_INVALID"}]), 400, "doesn't work", False),
    (err(403, "PERMISSION_DENIED", "Your API key was reported as leaked. Please use another API key."), 403, "switched this key off", False),
    (err(400, "FAILED_PRECONDITION", "User location is not supported for the API use."), 400, "your country", False),
    (err(401, "UNAUTHENTICATED", "Request had invalid authentication credentials."), 401, "still being switched on", False),
    (err(429, "RESOURCE_EXHAUSTED", "You exceeded your current quota.",
         [{"@type": "type.googleapis.com/google.rpc.QuotaFailure",
           "violations": [{"quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier"}]}]), 429, "today's free", True),
    (err(429, "RESOURCE_EXHAUSTED", "You exceeded your current quota.",
         [{"@type": "type.googleapis.com/google.rpc.QuotaFailure",
           "violations": [{"quotaId": "GenerateRequestsPerMinutePerProjectPerModel-FreeTier"}]}]), 429, "short time", False),
    (err(503, "UNAVAILABLE", "The model is overloaded."), 503, "busy", True),
    (None, 502, "busy", True),
    (err(404, "NOT_FOUND", "models/gemini-x is not found"), 404, "update", True),
]


@pytest.mark.parametrize("body,status,words,next_model", CASES)
def test_errors_in_plain_words(body, status, words, next_model):
    got = run(f"return m.words(m.apiError({json.dumps(body)}, {status}));")
    assert words in got["message"] and got["tryNext"] is next_model


def test_error_inside_the_stream():
    got = run(f"return m.parseChunk({json.dumps(json.dumps(err(500, 'INTERNAL', 'oops')))});")
    assert got["error"]["code"] == 500


def test_keys_never_shown():
    key = "AIzaSyA1b2C3d4E5f6G7h8I9j0KlMnOpQrStUvW"
    got = run(f"return [m.hideKeys('bad key {key} here'), m.hideKeys('x my-own-gemini-key-0123456789abcdef y', 'my-own-gemini-key-0123456789abcdef'),"
              f" m.words(m.apiError({{error: {{code: 400, message: 'Key {key} has a problem'}}}}, 400)).message];")
    assert got[0] == "bad key [key] here" and got[1] == "x [key] y"
    assert key not in got[2] and "[key]" in got[2]
