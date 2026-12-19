// MeiteiLon-2B in the browser: the Q4_K_M GGUF on llama.cpp compiled to WebAssembly (wllama), on the
// GPU through WebGPU when the browser has it, else on the CPU. Downloaded once and kept in the browser's
// storage (OPFS).

import { Wllama } from "./wllama/index.js";

export const MODEL_URL = globalThis.MEITEILON_MODEL_URL || "https://huggingface.co/Chingkheinganba/meiteilon-2b-gguf/resolve/"
  + "c9cea09fd7fb0a8c8c8b2b3212303a33b67b8c08/meiteilon-2b-Q4_K_M.gguf";
export const MODEL_BYTES = 1313404896;

const IM_START = "<|im_start|>", IM_END = "<|im_end|>";
export const BOXED_INSTR = "ꯑꯔꯣꯏꯕ ꯄꯥꯎꯈꯨꯝ \\boxed{} ꯃꯅꯨꯡꯗ ꯏꯕꯤꯌꯨ꯫";   // "Write the final answer inside \boxed{}."

// The chat format MeiteiLon was trained with (training/chat_format.py). Direct answers get an empty
// <think> block; step-by-step answers write their working inside it.
export function renderPrompt(messages, think = false) {
  let s = messages.map(m => `${IM_START}${m.role}\n${m.content}${IM_END}\n`).join("");
  s += `${IM_START}assistant\n<think>\n`;
  if (!think) s += "\n</think>\n\n";
  return s;
}

export function splitReasoning(text) {
  const t = text.replace("<think>", "");
  if (!t.includes("</think>")) return ["", t.trim()];
  const [r, a] = t.split("</think>", 2);
  return [r.trim(), a.trim()];
}

// Sentences end with ꯫ (or । . ! ?) followed by a space.
const SENTENCE_END = /(?<=[꯫।.!?])\s+/u;
const LIST_MARKER = /\s*[0-9꯰-꯹]+[.)]$/u;
export const sentences = text => text.trim().split(SENTENCE_END).filter(Boolean);
export const dropListMarker = s => s.replace(LIST_MARKER, "").trim();

const MAYEK_DIGITS = "꯰꯱꯲꯳꯴꯵꯶꯷꯸꯹";
const toLatin = s => s.replace(/[꯰-꯹]/gu, d => String(MAYEK_DIGITS.indexOf(d)));
const toMayek = s => s.replace(/[0-9]/g, d => MAYEK_DIGITS[+d]);

// A worked solution ends with \boxed{answer}. MeiteiLon often drops the opening brace ("\boxed ꯸꯰꯰}"),
// and while it is still writing the closing one is missing too. Returns the text without it, and the
// answer written in the same digits as the question.
const BOXED = /\\boxed\s*\{?\s*([^{}\n]*?)\s*(?:\}|\n|$)/u;
export function finalAnswer(text, question = "") {
  const m = text.match(BOXED);
  if (!m) return { text: text.trim(), answer: null };
  const rest = (text.slice(0, m.index) + text.slice(m.index + m[0].length)).replace(/ {2,}/g, " ").trim();
  let v = m[1].replace(/^\$+|\$+$/g, "").trim();
  if (/[0-9]/.test(question)) v = toLatin(v);
  else if (/[꯰-꯹]/u.test(question)) v = toMayek(v);
  else if (/[0-9]/.test(v) && /[꯰-꯹]/u.test(v)) v = toLatin(v);
  return { text: rest, answer: v || null };
}

export class Brain {
  constructor() {
    const quiet = { debug() {}, log() {}, warn: console.warn, error: console.error };
    this.w = new Wllama({ default: new URL("./wllama/wasm/wllama.wasm", import.meta.url).href }, { logger: quiet });
    this.ready = null;
  }

  async cached() {
    try {
      const name = await this.w.cacheManager.getNameFromURL(MODEL_URL);
      return (await this.w.cacheManager.getSize(name)) === MODEL_BYTES;
    } catch { return false; }
  }

  load(onProgress = () => {}) {
    this.ready ||= this.w.loadModelFromUrl(MODEL_URL, {
      n_ctx: 4096,
      progressCallback: ({ loaded, total }) => onProgress(loaded, total || MODEL_BYTES),
    }).catch(e => { this.ready = null; throw e; });
    return this.ready;
  }

  // Yields [reasoning, answer] as the reply grows. Greedy decoding with a light repetition penalty: the
  // settings MeiteiLon was evaluated with.
  async *stream(messages, { think = false, maxTokens = 400, signal } = {}) {
    await this.ready;
    let release;
    const before = this.lock || Promise.resolve();
    this.lock = new Promise(r => { release = r; });       // one reply at a time
    await before;
    try { yield* this.#generate(messages, think, maxTokens, signal); } finally { release(); }
  }

  async *#generate(messages, think, maxTokens, signal) {
    const it = await this.w.createCompletion({
      prompt: renderPrompt(messages, think), max_tokens: maxTokens, temperature: 0, repeat_penalty: 1.1,
      stop: [IM_END, "<|endoftext|>"], stream: true, abortSignal: signal,
    });
    let text = think ? "" : "</think>";
    for await (const chunk of it) {
      text += chunk.choices[0]?.text || "";
      yield think && !text.includes("</think>") ? [text.trim(), ""] : splitReasoning(text);
    }
  }
}
