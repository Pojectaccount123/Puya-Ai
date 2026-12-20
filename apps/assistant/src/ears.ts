// The speech recogniser on the phone: the int8 ONNX model through ONNX Runtime, then prefix beam search
// with the character language model (the same decoder as the web app and the Python package).

import { ungzip } from 'pako';
import { BeamDecoder, greedy, TOKENS } from './core/ctc.js';
import { CharLM } from './core/lm.js';
import { chunkBounds, normalize } from './core/signal.js';
import { Tensor, type Ort } from './ort';

// Where the files are: the model as a path native code opens, the language model as bytes.
export type EarsFiles = { model: string; lm: () => Promise<Uint8Array> };

const V = TOKENS.length;
const DECODER = { alpha: 0.35, beta: 0.0, beam: 32 };     // the model card's settings (onnx/meta.json)

type Session = Awaited<ReturnType<Ort['InferenceSession']['create']>>;

export class Ears {
  private session: Session | null = null;
  private decoder: BeamDecoder | null = null;
  private loading: Promise<void> | null = null;
  private ort: Ort;
  private files: EarsFiles;
  constructor(ort: Ort, files: EarsFiles) {
    this.ort = ort;
    this.files = files;
  }

  load(): Promise<void> {
    this.loading ||= (async () => {
      this.session = await this.ort.InferenceSession.create(this.files.model);
      const gz = await this.files.lm();
      this.decoder = new BeamDecoder(new CharLM(ungzip(gz)), DECODER);
    })().catch(e => { this.loading = null; throw e; });
    return this.loading;
  }

  // 16 kHz mono samples -> Meitei Mayek text (no punctuation).
  // Frees the recogniser (about 2 GB once loaded) so the chat model and the voice have room;
  // the next load() reads it again.
  async unload(): Promise<void> {
    const loading = this.loading;
    this.loading = null;
    if (!loading) return;
    try { await loading; } catch { return; }
    this.session?.release();
    this.session = null;
    this.decoder = null;
  }

  async transcribe(samples: Float32Array): Promise<string> {
    await this.load();
    const bounds = chunkBounds(samples) as [number, number][];
    const parts: Float32Array[] = [];
    let frames = 0;
    for (const [a, b] of bounds) {
      const piece = normalize(samples.subarray(a, b));
      const out = await this.session!.run({ audio: new Tensor('float32', piece, [1, piece.length]) });
      const lp = out.logp;
      parts.push(lp.data as Float32Array);
      frames += lp.dims[1];
    }
    const all = new Float32Array(frames * V);
    let o = 0;
    for (const p of parts) { all.set(p, o); o += p.length; }
    await new Promise(r => setTimeout(r, 0));
    return this.decoder ? this.decoder.decode(all, frames, V) : greedy(all, frames, V);
  }
}
