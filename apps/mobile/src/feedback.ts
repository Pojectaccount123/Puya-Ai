// Optional feedback: 👍/👎 on answers, a suggested better answer, and the one-time choice to share.
// Nothing is sent unless the person chose to share. Each item goes to a Google Form as one JSON line
// (deploy/feedback/README.md); items wait in a file on the phone until the form has taken them.
// Same behaviour as the web app (deploy/web/feedback.js).

import { File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';
import { scrub } from './scrub';

export const MODEL_NAME = 'meiteilon-2b-v4';
// The form's formResponse address and the entry of its one question. Not secret: the form is public.
export const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLScDa2iFth7T2SAKNZBV5_mFpOqCzoidjCD3pxRMuLp4O3EPlw/formResponse';
export const FIELD = 'entry.1625844112';

export type Rating = 'up' | 'down' | null;
export type Share = 'yes' | 'no' | null;          // null: not asked yet
// One answer in the conversation. It is sent once settled: rated (and the better-answer sheet closed),
// or followed by another question, a new chat or leaving the app. A later change sends it again.
export type Answer = { question: string; answer: string; date: string; rating: Rating; correction: string | null;
  asking?: boolean; sent?: string };
type Item = { question: string; answer: string; rating: Rating; correction: string | null; model: string; date: string };

const prefsFile = () => new File(Paths.document, 'prefs.json');
const outboxFile = () => new File(Paths.document, 'feedback-outbox.json');

function read<T>(file: () => File, fallback: T): T {
  try { const f = file(); return f.exists ? JSON.parse(f.textSync()) : fallback; } catch { return fallback; }
}
function write(file: () => File, value: unknown) {
  try { Promise.resolve(file().write(JSON.stringify(value))).catch(() => {}); } catch {}
}

let share: Share = null;
let outbox: Item[] = [];
let started = false;
const listeners = new Set<() => void>();

function start() {
  if (started) return;
  started = true;
  share = read<{ share?: Share }>(prefsFile, {}).share ?? null;
  outbox = read<Item[]>(outboxFile, []);
}

export function getSharing(): Share { start(); return share; }

export function setSharing(on: boolean) {
  start();
  share = on ? 'yes' : 'no';
  write(prefsFile, { share });
  if (!on) { outbox = []; write(outboxFile, outbox); }   // off: anything not yet sent is dropped
  listeners.forEach(l => l());
  if (on) flush();
}

export function useSharing(): Share {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => { listeners.delete(cb); }; }, getSharing);
}

function record(a: Answer) {
  if (getSharing() !== 'yes') return;
  outbox = [...outbox, {
    question: scrub(a.question), answer: scrub(a.answer), rating: a.rating,
    correction: a.correction ? scrub(a.correction) : null, model: MODEL_NAME, date: a.date,
  }].slice(-300);
  write(outboxFile, outbox);
  flush();
}

let sending = false;
let retry: ReturnType<typeof setTimeout> | null = null;

// Twenty at a time, one form response each; whatever is left, or failed, is tried again a minute later.
export async function flush(): Promise<void> {
  start();
  if (sending || share !== 'yes' || !outbox.length || !FORM || !FIELD) return;
  sending = true;
  let sent = 0;
  for (const item of outbox.slice(0, 20)) {
    try {
      const r = await fetch(FORM, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: `${FIELD}=${encodeURIComponent(JSON.stringify(item))}` });
      if (!r.ok) break;
    } catch { break; }                          // offline: try again later
    sent++;
  }
  if (share === 'yes' && sent) { outbox = outbox.slice(sent); write(outboxFile, outbox); }
  sending = false;
  if (outbox.length && !retry) retry = setTimeout(() => { retry = null; flush(); }, 60000);
}

export function settle(answers: Answer[], force = false) {
  answers.forEach((a, i) => {
    const ready = force || i < answers.length - 1 || a.rating === 'up' || (a.rating === 'down' && !a.asking);
    const state = `${a.rating}|${a.correction ?? ''}`;
    if (ready && a.sent !== state) { record(a); a.sent = state; }
  });
}

export const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
