"""Remove the personal details a shared question can carry: email addresses, @handles, phone and ID
numbers, and a name given as "my name is ...". A name anywhere else cannot be told apart from other
words, which is why the apps also ask people not to type personal details.

The apps run the same rules before anything leaves the device (deploy/web/scrub.js,
apps/mobile/src/scrub.ts); tests/test_feedback_scrub.py checks that all three agree.
"""
import re

DIGIT = "0-9\uABF0-\uABF9\u09E6-\u09EF"          # ASCII, Meitei Mayek and Bengali digits
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
HANDLE = re.compile(r"(^|[^A-Za-z0-9_@])@[A-Za-z0-9_.]{2,}")
NUMBER = re.compile(rf"\+?[{DIGIT}]+(?:[ \-][{DIGIT}]+)*")
GROUP = re.compile(rf"[{DIGIT}]+")
WORD = r"[^\s.,!?;:꯫]+"                          # a word, without the punctuation after it
NAMES = [
    (re.compile(rf"\b([Mm]y name is|[Mm]y name's)\s+{WORD}(?:\s+[A-Z]{WORD})?"), r"\1 [name]"),
    (re.compile(rf"(ꯑꯩꯒꯤ\s+ꯃꯤꯡ\S*(?:\s+ꯑꯁꯤ)?)\s+{WORD}"), r"\1 [name]"),
    (re.compile(rf"(ꯑꯩꯕꯨ)\s+{WORD}(?=\s+(?:ꯍꯥꯌꯅ\s+)?ꯀꯧ)"), r"\1 [name]"),
    (re.compile(rf"\b([Ee]igi\s+ming\w*)\s+{WORD}"), r"\1 [name]"),
]


def _number(m: re.Match) -> str:
    groups = GROUP.findall(m.group(0))
    total, longest = sum(map(len, groups)), max(map(len, groups))
    return "[number]" if longest >= 7 or total >= 10 else m.group(0)


def scrub(text: str) -> str:
    text = EMAIL.sub("[email]", text)
    text = HANDLE.sub(r"\1[handle]", text)
    text = NUMBER.sub(_number, text)
    for pattern, repl in NAMES:
        text = pattern.sub(repl, text)
    return text
