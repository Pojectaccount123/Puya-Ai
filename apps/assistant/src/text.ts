// Small text helpers for speaking answers and sending spoken questions (the same as MeiteiLon's).

// Sentences end with ꯫ (or । . ! ?) followed by a space.
export function sentences(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  const t = text.trim();
  const re = /[꯫।.!?]\s+/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t))) {
    out.push(t.slice(start, m.index + 1));
    start = m.index + m[0].length;
  }
  if (start < t.length) out.push(t.slice(start));
  return out.filter(Boolean);
}
// A sentence in pieces of at most maxWords words, split after commas first, then evenly. The voice
// needs memory in proportion to the length of what it says at once: a 25-word sentence (14 s of audio)
// takes about 0.8 GB more than the same words in pieces, which is too much for a phone.
export function speechPieces(sentence: string, maxWords = 12): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  for (const clause of sentence.split(/(?<=,)\s+/u)) {
    const words = clause.split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    if (cur.length && cur.length + words.length > maxWords) { out.push(cur.join(' ')); cur = []; }
    if (words.length <= maxWords) { cur.push(...words); continue; }
    const size = Math.ceil(words.length / Math.ceil(words.length / maxWords));
    for (let i = 0; i < words.length; i += size) out.push(words.slice(i, i + size).join(' '));
  }
  if (cur.length) out.push(cur.join(' '));
  return out;
}
export const dropListMarker = (s: string) => s.replace(/\s*[0-9꯰-꯹]+[.)]$/u, '').trim();
export const endsSentence = (s: string) => /[꯫।.!?]$/u.test(s);

// The recogniser writes no punctuation; a question mark where the words end like a question helps the model.
const QUESTION_END = ['ꯅꯣ', 'ꯒꯦ', 'ꯔꯥ', 'ꯀꯔꯤ', 'ꯀꯅꯥ', 'ꯀꯗꯥꯏ'];
export function asQuestion(heard: string): string {
  if (!heard || /[꯫?!.]$/u.test(heard)) return heard;
  const last = heard.split(/\s+/).pop() || '';
  return heard + (QUESTION_END.some(e => last.endsWith(e)) ? '?' : '꯫');
}
