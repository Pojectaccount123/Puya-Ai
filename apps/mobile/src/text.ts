// MeiteiLon's prompt format and the small text helpers shared by chat, translation and voice
// (the same as the web app's llm.js and app.js).

const IM_START = '<|im_start|>', IM_END = '<|im_end|>';
export const STOP = [IM_END, '<|endoftext|>'];
export const BOXED_INSTR = 'ꯑꯔꯣꯏꯕ ꯄꯥꯎꯈꯨꯝ \\boxed{} ꯃꯅꯨꯡꯗ ꯏꯕꯤꯌꯨ꯫';   // "Write the final answer inside \boxed{}."

export type Message = { role: 'user' | 'assistant'; content: string };

// The chat format MeiteiLon was trained with (training/chat_format.py). Direct answers get an empty
// <think> block; step-by-step answers write their working inside it.
export function renderPrompt(messages: Message[], think = false): string {
  let s = messages.map(m => `${IM_START}${m.role}\n${m.content}${IM_END}\n`).join('');
  s += `${IM_START}assistant\n<think>\n`;
  if (!think) s += '\n</think>\n\n';
  return s;
}

export function splitReasoning(text: string): [string, string] {
  const t = text.replace('<think>', '');
  if (!t.includes('</think>')) return ['', t.trim()];
  const i = t.indexOf('</think>');
  return [t.slice(0, i).trim(), t.slice(i + '</think>'.length).trim()];
}

const LANG = { en: 'English', mni: 'Manipuri (Meetei Mayek)' };
export function translatePrompt(text: string, toMayek: boolean): string {
  const [src, tgt] = toMayek ? [LANG.en, LANG.mni] : [LANG.mni, LANG.en];
  return `Translate the following ${src} text into ${tgt}. Output only the translation.\n\n${text}`;
}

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
export const dropListMarker = (s: string) => s.replace(/\s*[0-9꯰-꯹]+[.)]$/u, '').trim();
export const endsSentence = (s: string) => /[꯫।.!?]$/u.test(s);

const MAYEK_DIGITS = '꯰꯱꯲꯳꯴꯵꯶꯷꯸꯹';
const toLatin = (s: string) => s.replace(/[꯰-꯹]/gu, d => String(MAYEK_DIGITS.indexOf(d)));
const toMayek = (s: string) => s.replace(/[0-9]/g, d => MAYEK_DIGITS[+d]);

// A worked solution ends with \boxed{answer}. MeiteiLon often drops the opening brace ("\boxed ꯸꯰꯰}"),
// and while it is still writing the closing one is missing too. Returns the text without it, and the
// answer written in the same digits as the question.
const BOXED = /\\boxed\s*\{?\s*([^{}\n]*?)\s*(?:\}|\n|$)/u;
export function finalAnswer(text: string, question = ''): { text: string; answer: string | null } {
  const m = text.match(BOXED);
  if (!m || m.index === undefined) return { text: text.trim(), answer: null };
  const rest = (text.slice(0, m.index) + text.slice(m.index + m[0].length)).replace(/ {2,}/g, ' ').trim();
  let v = m[1].replace(/^\$+|\$+$/g, '').trim();
  if (/[0-9]/.test(question)) v = toLatin(v);
  else if (/[꯰-꯹]/u.test(question)) v = toMayek(v);
  else if (/[0-9]/.test(v) && /[꯰-꯹]/u.test(v)) v = toLatin(v);
  return { text: rest, answer: v || null };
}

// The recogniser writes no punctuation; a question mark where the words end like a question helps the model.
const QUESTION_END = ['ꯅꯣ', 'ꯒꯦ', 'ꯔꯥ', 'ꯀꯔꯤ', 'ꯀꯅꯥ', 'ꯀꯗꯥꯏ'];
export function asQuestion(heard: string): string {
  if (!heard || /[꯫?!.]$/u.test(heard)) return heard;
  const last = heard.split(/\s+/).pop() || '';
  return heard + (QUESTION_END.some(e => last.endsWith(e)) ? '?' : '꯫');
}
