// The voice on the phone: MeiteiLon TTS's four ONNX graphs through ONNX Runtime, driven by the same
// JavaScript engine as the web app. 16 decoder steps (the web app's CPU setting): about twice as fast as 32.

import { MeiteiLonEngine, wavBytes } from './core/engine.js';
import type { Ort } from './ort';

// Where the files are: meta.json's text, and each graph as a path native code opens.
export type MouthFiles = { meta: () => Promise<string>; graph: (name: string) => string };

export const STEPS = 16;

export class Mouth {
  private engine: MeiteiLonEngine | null = null;
  private loading: Promise<void> | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private generation = 0;
  private ort: Ort;
  private files: MouthFiles;
  constructor(ort: Ort, files: MouthFiles) {
    this.ort = ort;
    this.files = files;
  }

  load(): Promise<void> {
    this.loading ||= (async () => {
      const meta = JSON.parse(await this.files.meta());
      this.engine = await MeiteiLonEngine.create(this.ort, meta, (name: string) => this.files.graph(name), () => ['cpu']);
    })().catch(e => { this.loading = null; throw e; });
    return this.loading;
  }

  // Frees the voice's four models and the working memory they grew while speaking (about 1 GB after a
  // long sentence); the next load() reads them again. Speech already asked for finishes first.
  async unload(): Promise<void> {
    const loading = this.loading;
    if (!loading) return;
    await this.chain;
    if (this.loading !== loading) return;            // reloaded meanwhile: that engine is in use
    this.loading = null;
    try { await loading; } catch { return; }
    const engine = this.engine;
    this.engine = null;
    for (const s of Object.values(engine?.sessions ?? {})) (s as { release(): void }).release();
  }

  // Drops the speech asked for that has not been made yet (each such speak() rejects with Cancelled).
  cancel() {
    this.generation++;
  }

  // Meitei Mayek text -> 16-bit WAV bytes (24 kHz).
  // One sentence at a time, in the order asked.
  speak(text: string, voice: 'F' | 'M' = 'F'): Promise<Uint8Array> {
    const mine = this.generation;
    const job = this.chain.then(async () => {
      if (mine !== this.generation) throw new Cancelled();
      await this.load();
      const out = await this.engine!.synthesize(text, { speaker: voice, style: 'NEWS', nSteps: STEPS } as any);
      return wavBytes(out.samples, out.sampleRate) as Uint8Array;
    });
    this.chain = job.catch(() => undefined);
    return job;
  }
}

export class Cancelled extends Error {
  constructor() { super('Cancelled'); this.name = 'Cancelled'; }
}
