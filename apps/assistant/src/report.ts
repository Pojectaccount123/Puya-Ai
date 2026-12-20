// "Report this answer": sends the question, Gemini's answer and an optional note to the MeiteiLon team,
// through the same Google Form as MeiteiLon's feedback (deploy/feedback). Only when the person taps
// Send; phone numbers, email addresses and the like are removed first (src/scrub.ts).
// The model field marks these as Gemini answers: they are for checking reports, not for training.

import { MODEL } from './gemini';
import { scrub } from './scrub';

const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLScDa2iFth7T2SAKNZBV5_mFpOqCzoidjCD3pxRMuLp4O3EPlw/formResponse';
const FIELD = 'entry.1625844112';
export const REPORT_MODEL = `meiteilon-assistant-${MODEL}`;

const now = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

export async function sendReport(question: string, answer: string, note: string): Promise<void> {
  const item = {
    question: scrub(question).slice(0, 4000),
    answer: scrub(answer).slice(0, 8000),
    rating: 'down',
    correction: note.trim() ? scrub(note.trim()).slice(0, 4000) : null,
    model: REPORT_MODEL,
    date: now(),
  };
  const r = await fetch(FORM, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `${FIELD}=${encodeURIComponent(JSON.stringify(item))}`,
  });
  if (!r.ok) throw new Error(`The report could not be sent (${r.status}). Please try again.`);
}
