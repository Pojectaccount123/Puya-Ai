// Answers from Google Gemini, through Firebase AI Logic. There is no API key in the app that could be
// copied and misused: Firebase App Check proves each request comes from this app (Play Integrity in
// Google Play builds, a debug token typed into Settings in test builds), and Firebase holds the key.

import { getApp } from '@react-native-firebase/app';
import { getToken, initializeAppCheck, ReactNativeFirebaseAppCheckProvider } from '@react-native-firebase/app-check';
import { getAI, getGenerativeModel, GoogleAIBackend, ThinkingLevel, type Content, type GenerativeModel } from '@react-native-firebase/ai';
import { getPrefs } from './prefs';

export const MODEL = 'gemini-3.8-flash';
export const TEST_BUILD = process.env.EXPO_PUBLIC_APP_VARIANT === 'test';

const HISTORY = 16;              // earlier messages sent with each question: the last 8 questions and answers
const TIMEOUT_MS = 60_000;          // the SDK's own limit, to the first byte
const STALL_MS = 45_000;            // no new piece of the answer (or no first piece) for this long: stop

export type Message = { role: 'user' | 'model'; text: string };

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

// A message the person should see as it is (no "Something went wrong:" in front).
export class Plain extends Error {
  constructor(message: string) { super(message); this.name = 'Plain'; }
}

let model: GenerativeModel | null = null;
let checked: Promise<void> | null = null;

function setUp(): GenerativeModel {
  if (model) return model;
  const provider = new ReactNativeFirebaseAppCheckProvider();
  if (TEST_BUILD) {
    const key = getPrefs().testKey.trim();
    if (!key) throw new Plain('This test version needs its test key. Add it in Settings, then close and reopen the app.');
    provider.configure({ android: { provider: 'debug', debugToken: key } });
  } else {
    provider.configure({ android: { provider: 'playIntegrity' } });
  }
  const appCheck = initializeAppCheck(getApp(), { provider, isTokenAutoRefreshEnabled: true });
  // One App Check token before the first question: the SDK would otherwise send the question without
  // one when attestation fails, and the only answer would be a bare "403".
  checked = getToken(appCheck, false).then(() => undefined);
  const ai = getAI(getApp(), { backend: new GoogleAIBackend(), appCheck });
  model = getGenerativeModel(ai, {
    model: MODEL,
    generationConfig: { maxOutputTokens: 2048, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
  });
  return model;
}

async function ready(): Promise<GenerativeModel> {
  const m = setUp();
  try {
    await checked;
  } catch (e) {
    checked = null;
    model = null;                    // try attestation again next time
    throw new Plain(TEST_BUILD
      ? 'The test key was not accepted. Check it in Settings, then close and reopen the app.'
      : 'This copy of the app could not be verified by Google Play. Please install MeiteiLon Assistant from Google Play '
        + `and try again.${detail(e)}`);
  }
  return m;
}

const detail = (e: unknown) => {
  const m = String((e as Error)?.message || e || '').slice(0, 160);
  return m ? ` (${m})` : '';
};

const toContent = (m: Message): Content => ({ role: m.role, parts: [{ type: 'text', text: m.text }] });

// Streams Gemini's answer to `question`, with the conversation so far. onText gets the whole answer
// each time more arrives. Rejects with a Plain error to show, or an AbortError when stopped.
export async function ask(history: Message[], question: string, onText: (all: string) => void, signal: AbortSignal): Promise<string> {
  const m = await ready();
  const contents = [...history.slice(-HISTORY), { role: 'user', text: question } as Message].map(toContent);
  // The SDK's own timeout stops at the first byte; this one also catches an answer that stalls midway.
  const inner = new AbortController();
  const stop = () => inner.abort();
  signal.addEventListener('abort', stop, { once: true });
  let stalled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { stalled = true; inner.abort(); }, STALL_MS);
  };
  let text = '';
  try {
    wait();
    const result = await m.generateContentStream({ contents, systemInstruction: instructions() },
      { signal: inner.signal, timeout: TIMEOUT_MS });
    for await (const chunk of result.stream) {
      wait();
      if (inner.signal.aborted) break;
      let piece = '';
      try { piece = chunk.text(); } catch { piece = ''; }
      if (piece) { text += piece; onText(text); }
    }
    if (signal.aborted) throw abortError();
    if (stalled) throw new Plain('Gemini took too long to answer. Please try again.');
    if (!text.trim()) {
      const done = await result.response;
      const reason = done.candidates?.[0]?.finishReason || done.promptFeedback?.blockReason || '';
      throw new Plain(/SAFETY|BLOCK|PROHIBITED|RECITATION|SPII/i.test(String(reason))
        ? "Gemini didn't answer that question. Please ask something else."
        : 'No answer came back. Please try again.');
    }
  } catch (e) {
    if (signal.aborted) throw abortError();
    if (stalled) throw new Plain('Gemini took too long to answer. Please try again.');
    throw explain(e);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
  return text.trim();
}

function abortError() {
  const e = new Error('Stopped');
  e.name = 'AbortError';
  return e;
}

// Firebase AI errors, in words for the person using the app.
export function explain(e: unknown): Error {
  if (e instanceof Plain) return e;
  const msg = String((e as Error)?.message || e || '');
  const status = Number(/\[(\d{3})[ \]]/.exec(msg)?.[1] || (e as any)?.customErrorData?.status || 0);
  if ((e as Error)?.name === 'AbortError' || /abort|timed? ?out|timeout/i.test(msg)) {
    return new Plain('Gemini took too long to answer. Please try again.');
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    return new Plain('Too many questions are being asked right now. Please wait a minute and try again.');
  }
  if (status === 403 || /app ?check|PERMISSION_DENIED/i.test(msg)) {
    return new Plain(TEST_BUILD
      ? 'The test key was not accepted. Check it in Settings, then close and reopen the app.'
      : 'This copy of the app could not be verified. Please install MeiteiLon Assistant from Google Play.');
  }
  if (/location is not supported|not available in your (country|region)|FAILED_PRECONDITION/i.test(msg)) {
    return new Plain('Gemini is not available where you are.');
  }
  if (status >= 500) return new Plain('Gemini is busy right now. Please try again in a moment.');
  if (/network|fetch|connect|offline|unreachable|resolve host/i.test(msg) && !status) {
    return new Plain("There's no internet connection. Answers need the internet; the speech tools work without it.");
  }
  return new Plain(`Something went wrong: ${msg.slice(0, 200)}`);
}
