// Reading Gemini's answer stream (server-sent events) and putting Gemini's errors into plain words.
// Nothing here needs React Native, so the tests run it in Node (tests/test_assistant_gemini.py).

export type ApiError = {
  code: number;            // HTTP status
  status: string;          // e.g. RESOURCE_EXHAUSTED
  message: string;
  reason: string;          // e.g. API_KEY_INVALID
  perDay: boolean;         // a daily quota ran out (not a per-minute one)
};

export type Chunk = {
  text: string;            // the answer's text in this piece (Gemini's thoughts are left out)
  signature?: string;      // Gemini's thought signature, sent back with the next question
  finish?: string;         // finishReason, on the last piece
  blocked?: string;        // promptFeedback.blockReason: the question itself was refused
  error?: ApiError;        // an error sent inside the stream
};

// The complete events in what has arrived so far, starting at `from`, and where the next one starts.
// An event is one or more "data:" lines ending with a blank line.
export function readEvents(buffer: string, from: number): { events: string[]; next: number } {
  const events: string[] = [];
  const end = /\r?\n\r?\n/g;
  let at = from;
  for (;;) {
    end.lastIndex = at;
    const m = end.exec(buffer);
    if (!m) break;
    const data = buffer.slice(at, m.index).split(/\r?\n/)
      .filter(line => line.startsWith('data:'))
      .map(line => line.slice(5).replace(/^ /, ''))
      .join('\n');
    if (data) events.push(data);
    at = m.index + m[0].length;
  }
  return { events, next: at };
}

export function parseChunk(data: string): Chunk {
  let j: any;
  try { j = JSON.parse(data); } catch { return { text: '' }; }
  if (j?.error) return { text: '', error: apiError(j) };
  const cand = j?.candidates?.[0];
  let text = '';
  let signature: string | undefined;
  for (const p of cand?.content?.parts ?? []) {
    if (typeof p?.thoughtSignature === 'string' && p.thoughtSignature) signature = p.thoughtSignature;
    if (p?.thought) continue;
    if (typeof p?.text === 'string') text += p.text;
  }
  return { text, signature, finish: cand?.finishReason, blocked: j?.promptFeedback?.blockReason };
}

// An error body from the API: {"error": {...}} (or a list holding one), with the HTTP status as fallback.
export function apiError(body: unknown, httpStatus = 0): ApiError {
  const b = body as any;
  const e = Array.isArray(b) ? b[0]?.error : b?.error;
  const details = JSON.stringify(e?.details ?? []);
  const message = typeof e?.message === 'string' ? e.message : '';
  return {
    code: Number(e?.code) || httpStatus,
    status: typeof e?.status === 'string' ? e.status : '',
    message,
    reason: /"reason":"([A-Z_]+)"/.exec(details)?.[1] ?? '',
    perDay: /PerDay/i.test(details) || /per ?day|daily/i.test(message),
  };
}

export const NO_INTERNET = "There's no internet connection. Answers need the internet; Transcribe and Read Aloud work without it.";

// What to tell the person, and whether the next (lighter) Gemini model might still answer.
export function words(e: ApiError): { message: string; tryNext: boolean } {
  const m = e.message;
  if (e.reason === 'API_KEY_INVALID' || /api key not valid|invalid api key/i.test(m)) {
    return { message: "This Gemini key doesn't work. Check it in Settings, or make a new one.", tryNext: false };
  }
  if (/leak/i.test(m) || e.reason === 'API_KEY_SERVICE_BLOCKED') {
    return { message: 'Google has switched this key off. Make a new key and add it in Settings.', tryNext: false };
  }
  if (/location is not supported|not available in your (country|region)|free tier is not available/i.test(m)) {
    return { message: "Gemini's free key doesn't work in your country. You can turn on billing in Google AI Studio "
      + 'to use it there.', tryNext: false };
  }
  if (e.code === 401) {
    return { message: 'Your new key is still being switched on. Wait a minute, then try again.', tryNext: false };
  }
  if (e.code === 403) {
    return { message: "This key can't use Gemini. Make a new key in Google AI Studio and add it in Settings.", tryNext: false };
  }
  if (e.code === 429 && e.perDay) {
    return { message: "You've used today's free Gemini answers. They come back tomorrow afternoon.", tryNext: true };
  }
  if (e.code === 429) {
    return { message: 'Too many questions in a short time. Wait a minute, then try again.', tryNext: false };
  }
  if (e.code === 404) {
    return { message: "Gemini isn't available right now. Please update MeiteiLon Assistant.", tryNext: true };
  }
  if (e.code >= 500) {
    return { message: 'Gemini is busy right now. Please try again in a moment.', tryNext: true };
  }
  return { message: hideKeys(`Gemini couldn't answer (${e.code || 'error'}${m ? `: ${m.slice(0, 160)}` : ''}).`), tryNext: false };
}

// Why an answer came back empty.
export function emptyAnswer(finish?: string, blocked?: string): string {
  if (blocked || /SAFETY|BLOCKLIST|PROHIBITED|SPII/.test(finish ?? '')) {
    return "Gemini won't answer this question. Try asking in a different way.";
  }
  if (finish === 'MAX_TOKENS') return 'The answer was too long. Try asking for a shorter one.';
  return "Gemini didn't answer. Please try again.";
}

// Anything that looks like an API key, hidden (in error messages and reports).
export function hideKeys(text: string, key?: string | null): string {
  let out = text.replace(/AIza[0-9A-Za-z_\-]{30,}/g, '[key]');
  if (key && key.length >= 20) out = out.split(key).join('[key]');
  return out;
}
