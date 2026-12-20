// Optional feedback: 👍/👎 on answers, a suggested better answer, and the one-time choice to share.
// Nothing is sent unless the person chose to share. Each item goes to a Google Form as one JSON line
// (deploy/feedback/README.md); items wait in this browser (localStorage) while it is offline.

import { scrub } from "./scrub.js";

export const MODEL_NAME = "meiteilon-2b-v4";
// The form's formResponse address and the entry of its one question. Not secret: the form is public.
export const FORM = "https://docs.google.com/forms/d/e/1FAIpQLScDa2iFth7T2SAKNZBV5_mFpOqCzoidjCD3pxRMuLp4O3EPlw/formResponse";
export const FIELD = "entry.1625844112";
const SHARE = "meiteilon-share", OUTBOX = "meiteilon-outbox";

export const sharing = () => localStorage.getItem(SHARE);            // "yes", "no", or null: not asked yet

export function setSharing(on) {
  localStorage.setItem(SHARE, on ? "yes" : "no");
  if (on) flush(); else localStorage.removeItem(OUTBOX);               // off: anything not yet sent is dropped
}

const outbox = () => { try { return JSON.parse(localStorage.getItem(OUTBOX)) || []; } catch { return []; } };
const keep = items => localStorage.setItem(OUTBOX, JSON.stringify(items.slice(-300)));

function record(a) {
  if (sharing() !== "yes") return;
  keep([...outbox(), {
    question: scrub(a.question), answer: scrub(a.answer), rating: a.rating,
    correction: a.correction ? scrub(a.correction) : null, model: MODEL_NAME, date: a.date,
  }]);
  flush();
}

let retry = 0;
const later = () => { if (!retry) retry = setTimeout(() => { retry = 0; flush(); }, 60000); };

// A beacon: the browser sends it even if the page closes, and the page's isolation headers do not get in
// the way, because no answer is read back. Twenty at a time; the rest a minute later.
export function flush() {
  if (sharing() !== "yes" || !FORM || !FIELD) return;
  const items = outbox();
  if (!items.length) return;
  if (!navigator.onLine) { later(); return; }
  let sent = 0;
  for (const item of items.slice(0, 20)) {
    if (!navigator.sendBeacon(FORM, new URLSearchParams({ [FIELD]: JSON.stringify(item) }))) break;
    sent++;
  }
  keep(outbox().slice(sent));
  if (sent < items.length) later();
}
addEventListener("online", () => flush());

// One answer in the conversation: {question, answer, date, rating, correction, asking, sent}.
// An answer is sent once it is settled: rated (and the better-answer box closed), or followed by
// another question, a new chat or leaving the page. A later change of rating sends it again; the
// collector's README says to keep the last line for each question, answer and date.
export function settle(answers, force = false) {
  answers.forEach((a, i) => {
    const ready = force || i < answers.length - 1 || a.rating === "up" || (a.rating === "down" && !a.asking);
    const state = `${a.rating}|${a.correction || ""}`;
    if (ready && a.sent !== state) { record(a); a.sent = state; }
  });
}

export const now = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");
