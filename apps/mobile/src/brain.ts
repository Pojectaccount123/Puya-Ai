// MeiteiLon-2B on the phone: the Q4_K_M GGUF on llama.cpp (llama.rn), on the GPU (Metal) on iPhones
// and on the CPU on Android. Greedy decoding with a light repetition penalty, as it was evaluated.

import { Platform } from 'react-native';
import { initLlama, type LlamaContext } from 'llama.rn';
import { modelFile, nativePath, PACKS } from './models';
import { renderPrompt, splitReasoning, STOP, type Message } from './text';
import misspelt from './misspelt_tokens.json';

// Tokens that spell Mayek words wrongly (tokenizer/misspelt_tokens.json). A -100 logit bias keeps
// MeiteiLon from ever writing them.
const MISSPELT_BIAS = misspelt.token_ids.map(t => [t, -100]);

let ctx: LlamaContext | null = null;
let loading: Promise<LlamaContext> | null = null;
let lock: Promise<unknown> = Promise.resolve();

export function loadBrain(): Promise<LlamaContext> {
  if (ctx) return Promise.resolve(ctx);
  if (!loading) {
    const it = PACKS.llm[0];
    loading = initLlama({
      model: nativePath(modelFile(it.dir, it.name)),
      n_ctx: 4096,
      n_batch: 256,
      n_gpu_layers: Platform.OS === 'ios' ? 99 : 0,
      use_mlock: false,
    }).then(c => { ctx = c; return c; }, e => { loading = null; throw e; });
  }
  return loading;
}

export const brainLoaded = () => !!ctx;

// llama.rn's stopCompletion() returns undefined although its types say Promise<void>, so never chain on it.
function stop(c: LlamaContext) {
  try { void Promise.resolve(c.stopCompletion()).catch(() => {}); } catch {}
}

export async function stopBrain() {
  if (ctx) stop(ctx);
}

// Frees the language model (about 2 GB) for the speech tools, after any reply being written has stopped.
// The next reply loads it again.
export function releaseBrain(): Promise<void> {
  if (ctx) stop(ctx);
  const job = lock.then(async () => {
    const c = ctx ?? (loading ? await loading.catch(() => null) : null);
    ctx = null;
    loading = null;
    if (c) await c.release();
  });
  lock = job.catch(() => undefined);
  return job;
}

export function generate(messages: Message[], opts: { think?: boolean; maxTokens?: number;
  onUpdate?: (reasoning: string, answer: string) => boolean | void }): Promise<[string, string]> {
  const { think = false, maxTokens = 400, onUpdate } = opts;
  const job = lock.then(async () => {
    const c = await loadBrain();
    let text = think ? '' : '</think>';
    let stopped = false;
    let failure: unknown = null;
    const result = await c.completion({
      prompt: renderPrompt(messages, think),
      n_predict: maxTokens,
      temperature: 0,
      top_k: 1,
      penalty_repeat: 1.1,
      penalty_last_n: 64,
      stop: STOP,
      logit_bias: MISSPELT_BIAS,
    }, data => {
      // This runs inside llama.rn's native callback, where an uncaught error closes the app:
      // keep any error here and report it when the completion has ended.
      if (stopped) return;
      try {
        text += data.token;
        const parts: [string, string] = think && !text.includes('</think>') ? [text.trim(), ''] : splitReasoning(text);
        if (onUpdate && onUpdate(parts[0], parts[1]) === true) {
          stopped = true;
          stop(c);
        }
      } catch (e) {
        failure = e;
        stopped = true;
        stop(c);
      }
    });
    void result;
    if (failure) throw failure;
    return think && !text.includes('</think>') ? [text.trim(), ''] as [string, string] : splitReasoning(text);
  });
  lock = job.catch(() => undefined);
  return job;
}
