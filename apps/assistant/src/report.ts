// "Report this answer": sends the question, Gemini's answer and an optional note to the MeiteiLon team,
// through the same Google Form as MeiteiLon's feedback (deploy/feedback). Only when the person taps
// Send; phone numbers, email addresses and the like are removed first (src/scrub.ts), and so is
// anything that looks like a Gemini key.
// The model field marks these as Gemini answers: they are for checking reports, not for training.

import { savedKey } from './key';
import { scrub } from './scrub';
import { hideKeys } from './sse';

const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLScDa2iFth7T2SAKNZBV5_mFpOqCzoidjCD3pxRMuLp4O3EPlw/formResponse';
const FIELD = 'entry.1625844112';
export const reportModel = (model: string) => `meiteilon-assistant-${model}`;

const now = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const clean = (s: string, max: number) => hideKeys(scrub(s), savedKey()).slice(0, max);

export async function sendReport(question: string, answer: string, note: string, model: string): Promise<void> {
  const item = {
    question: clean(question, 4000),
    answer: clean(answer, 8000),
    rating: 'down',
    correction: note.trim() ? clean(note.trim(), 4000) : null,
    model: reportModel(model),
    date: now(),
  };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 30_000);
  try {
    const r = await fetch(FORM, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: `${FIELD}=${encodeURIComponent(JSON.stringify(item))}`,
      signal: ctl.signal,
    });
    if (!r.ok) throw new Error(`The report could not be sent (${r.status}). Please try again.`);
  } catch (e: any) {
    if (e?.message?.startsWith('The report')) throw e;
    throw new Error("Couldn't send the report. Check your internet connection and try again.");
  } finally {
    clearTimeout(timer);
  }
}
