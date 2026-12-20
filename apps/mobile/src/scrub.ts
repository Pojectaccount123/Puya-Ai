// Remove the personal details a shared question can carry: email addresses, @handles, phone and ID
// numbers, and a name given as "my name is ...". A name anywhere else cannot be told apart from other
// words, which is why the app also asks people not to type personal details.
// Same rules as deploy/feedback/scrub.py and deploy/web/scrub.js (tests/test_feedback_scrub.py).

const DIGIT = "0-9\uABF0-\uABF9\u09E6-\u09EF";          // ASCII, Meitei Mayek and Bengali digits
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const HANDLE = /(^|[^A-Za-z0-9_@])@[A-Za-z0-9_.]{2,}/g;
const NUMBER = new RegExp(`\\+?[${DIGIT}]+(?:[ \\-][${DIGIT}]+)*`, "g");
const GROUP = new RegExp(`[${DIGIT}]+`, "g");
const WORD = "[^\\s.,!?;:꯫]+";                            // a word, without the punctuation after it
const NAMES = [
  new RegExp(`\\b([Mm]y name is|[Mm]y name's)\\s+${WORD}(?:\\s+[A-Z]${WORD})?`, "g"),
  new RegExp(`(ꯑꯩꯒꯤ\\s+ꯃꯤꯡ\\S*(?:\\s+ꯑꯁꯤ)?)\\s+${WORD}`, "g"),
  new RegExp(`(ꯑꯩꯕꯨ)\\s+${WORD}(?=\\s+(?:ꯍꯥꯌꯅ\\s+)?ꯀꯧ)`, "g"),
  new RegExp(`\\b([Ee]igi\\s+ming\\w*)\\s+${WORD}`, "g"),
];

function number(m: string) {
  const groups = m.match(GROUP) ?? [];
  const total = groups.reduce((a, g) => a + g.length, 0), longest = Math.max(...groups.map(g => g.length));
  return longest >= 7 || total >= 10 ? "[number]" : m;
}

export function scrub(text: string): string {
  text = text.replace(EMAIL, "[email]").replace(HANDLE, "$1[handle]").replace(NUMBER, number);
  for (const re of NAMES) text = text.replace(re, "$1 [name]");
  return text;
}
