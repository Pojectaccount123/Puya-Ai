// MeiteiLon-2B on the phone: the Q4_K_M GGUF on llama.cpp (llama.rn), on the GPU (Metal) on iPhones
// and on the CPU on Android. Greedy decoding with a light repetition penalty, as it was evaluated.

import { Platform } from 'react-native';
import { initLlama, type LlamaContext } from 'llama.rn';
import { modelFile, nativePath, PACKS } from './models';
import { renderPrompt, splitReasoning, STOP, type Message } from './text';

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

export async function stopBrain() {
  try { await ctx?.stopCompletion(); } catch {}
}

// Calls onUpdate(reasoning, answer) as the reply grows; resolves with the final [reasoning, answer].
// One reply at a time.
export function generate(messages: Message[], opts: { think?: boolean; maxTokens?: number;
  onUpdate?: (reasoning: string, answer: string) => boolean | void }): Promise<[string, string]> {
  const { think = false, maxTokens = 400, onUpdate } = opts;
  const job = lock.then(async () => {
    const c = await loadBrain();
    let text = think ? '' : '</think>';
    let stopped = false;
    const result = await c.completion({
      prompt: renderPrompt(messages, think),
      n_predict: maxTokens,
      temperature: 0,
      top_k: 1,
      penalty_repeat: 1.1,
      penalty_last_n: 64,
      stop: STOP,
    }, data => {
      if (stopped) return;
      text += data.token;
      const parts: [string, string] = think && !text.includes('</think>') ? [text.trim(), ''] : splitReasoning(text);
      if (onUpdate && onUpdate(parts[0], parts[1]) === true) {
        stopped = true;
        c.stopCompletion().catch(() => {});
      }
    });
    void result;
    return think && !text.includes('</think>') ? [text.trim(), ''] as [string, string] : splitReasoning(text);
  });
  lock = job.catch(() => undefined);
  return job;
}
