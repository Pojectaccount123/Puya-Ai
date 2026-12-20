// Answers from Google Gemini, with the person's own free API key (src/key.ts), straight from the phone to
// Google's Gemini API over HTTPS. The key goes only in the x-goog-api-key header, never in a URL.
//
// Gemini 3.8 Flash answers first. When its free daily allowance is used up (or it is busy), Gemini 3.5
// Flash-Lite, which has its own allowance, answers instead.

import { loadKey } from './key';
import { apiError, emptyAnswer, hideKeys, NO_INTERNET, parseChunk, readEvents, words } from './sse';

export const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'] as const;
export type Model = (typeof MODELS)[number];
const API = 'https://generativelanguage.googleapis.com/v1beta/models/';

const HISTORY = 16;                 // earlier messages sent with each question: the last 8 questions and answers
const FIRST_MS = 60_000;            // waiting for the answer to start
const STALL_MS = 45_000;            // no new piece of the answer for this long: stop
const REST_MS = 60 * 60_000;        // a model whose daily allowance ran out is skipped for an hour

export type Message = { role: 'user' | 'model'; text: string; model?: Model; signature?: string };
export type Answer = { text: string; model: Model; signature?: string };

// A message the person should see as it is.
export class Plain extends Error {
  constructor(message: string) { super(message); this.name = 'Plain'; }
}
// The next model may still answer; rest: skip this one for a while (its daily allowance ran out, or it is gone).
class NextModel extends Plain {
  constructor(message: string, readonly rest: boolean) { super(message); }
}

const resting: Partial<Record<Model, number>> = {};

// Written for the voice: Gemini's answer is shown and read out by MeiteiLon TTS, which reads only
// Meitei Mayek (other letters are skipped) and speaks digits as Manipuri numbers.
export function instructions(today = new Date()): string {
  const date = today.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return [
    'You are MeiteiLon Assistant, a friendly and helpful assistant for people who speak Manipuri (Meiteilon).',
    `Today's date is ${date}.`,
    'Always reply in Manipuri written in Meitei Mayek script (Unicode U+ABC0 to U+ABFF). Never use Bengali script, '
      + 'Latin letters or English words, even for names, unless the user asks for English. Write numbers with digits.',
    'Your replies are read aloud by a voice that can only read Meitei Mayek, so write plain sentences only: no markdown, '
      + 'lists, headings, tables, emoji, links or code. End each sentence with ꯫ or ?.',
    'Keep replies short and conversational, usually one to three sentences. Give more only when the user asks for it, '
      + 'for example a story, a letter or step-by-step help.',
    'Many messages come from speech recognition and may have spelling mistakes or missing words. Work out what the user '
      + 'most likely meant. If you really cannot tell, ask a short question.',
    'Be honest: if you are not sure, or the question is about recent events you may not know about, say so.',
  ].join('\n');
}

export function request(model: Model, history: Message[], question: string) {
  const turns: Message[] = [...history.slice(-HISTORY), { role: 'user', text: question }];
  while (turns.length > 1 && turns[0].role !== 'user') turns.shift();   // a conversation starts with the person
  return {
    systemInstruction: { parts: [{ text: instructions() }] },
    contents: turns.map(m => ({
      role: m.role,
      // A thought signature only means something to the model that made it.
      parts: [m.role === 'model' && m.model === model && m.signature ? { text: m.text, thoughtSignature: m.signature } : { text: m.text }],
    })),
    generationConfig: { maxOutputTokens: 2048, thinkingConfig: { thinkingLevel: 'LOW' } },
  };
}

// Streams Gemini's answer: onText gets the whole answer so far each time more arrives. Rejects with a
// Plain error to show, or an AbortError when stopped.
export async function ask(history: Message[], question: string, onText: (all: string) => void,
                          signal: AbortSignal): Promise<Answer> {
  const key = await loadKey();
  if (!key) throw new Plain('Add your free Gemini key first: Settings, Gemini key.');
  const now = Date.now();
  const awake = MODELS.filter(m => !((resting[m] ?? 0) > now));
  let last: Plain | null = null;
  for (const model of awake.length ? awake : MODELS) {
    try {
      return await stream(model, key, history, question, onText, signal);
    } catch (e) {
      if (!(e instanceof NextModel)) throw e;
      if (e.rest) resting[model] = Date.now() + REST_MS;
      last = e;
    }
  }
  throw new Plain(last?.message ?? "Gemini didn't answer. Please try again.");
}

function abortError() {
  const e = new Error('Stopped');
  e.name = 'AbortError';
  return e;
}

// XMLHttpRequest, because React Native's fetch cannot read a response while it is still arriving.
function stream(model: Model, key: string, history: Message[], question: string, onText: (all: string) => void,
                 signal: AbortSignal): Promise<Answer> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const xhr = new XMLHttpRequest();
    let used = 0;
    let text = '';
    let signature: string | undefined;
    let finish: string | undefined;
    let blocked: string | undefined;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const settle = (f: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      f();
    };
    const fail = (e: Error) => { try { xhr.abort(); } catch {} settle(() => reject(e)); };
    function onAbort() { fail(abortError()); }
    const wait = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => fail(new Plain('Gemini took too long to answer. Please try again.')), ms);
    };
    // Reads the complete events that have arrived; false once the stream reported an error.
    const take = (all: string): boolean => {
      const { events, next } = readEvents(all, used);
      used = next;
      for (const ev of events) {
        const c = parseChunk(ev);
        if (c.error) { fail(new Plain(words(c.error).message)); return false; }
        if (c.signature) signature = c.signature;
        if (c.finish) finish = c.finish;
        if (c.blocked) blocked = c.blocked;
        if (c.text) { text += c.text; onText(text); }
      }
      return true;
    };

    xhr.open('POST', `${API}${model}:streamGenerateContent?alt=sse`);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('x-goog-api-key', key);
    xhr.onprogress = () => {
      if (settled || xhr.status !== 200) return;
      wait(STALL_MS);
      take(xhr.responseText);
    };
    xhr.onload = () => {
      if (settled) return;
      if (xhr.status === 200) {
        if (!take(xhr.responseText + '\n\n')) return;       // the last event may lack its blank line
        if (!text.trim()) { fail(new Plain(emptyAnswer(finish, blocked))); return; }
        settle(() => resolve({ text, model, signature }));
        return;
      }
      let body: unknown = null;
      try { body = JSON.parse(xhr.responseText); } catch {}
      const err = apiError(body, xhr.status);
      const w = words(err);
      fail(w.tryNext ? new NextModel(w.message, err.perDay || err.code === 404) : new Plain(hideKeys(w.message, key)));
    };
    xhr.onerror = () => fail(new Plain(NO_INTERNET));
    xhr.ontimeout = () => fail(new Plain('Gemini took too long to answer. Please try again.'));
    signal.addEventListener('abort', onAbort);
    wait(FIRST_MS);
    xhr.send(JSON.stringify(request(model, history, question)));
  });
}

// Checks a key before it is saved, without using any of its free answers: asks Gemini about the model.
// null if the key works, otherwise what to tell the person.
export async function checkKey(key: string): Promise<string | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20_000);
  try {
    const r = await fetch(API + MODELS[0], { headers: { 'x-goog-api-key': key }, signal: ctl.signal });
    if (r.ok) return null;
    let body: unknown = null;
    try { body = await r.json(); } catch {}
    return hideKeys(words(apiError(body, r.status)).message, key);
  } catch (e: any) {
    return e?.name === 'AbortError' ? 'Google took too long to answer. Please try again.' : NO_INTERNET;
  } finally {
    clearTimeout(timer);
  }
}
