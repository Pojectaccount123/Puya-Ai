// Runs the app's speech code (src/ort.ts, src/ears.ts, src/mouth.ts, src/audio.ts) in Node, with
// onnxruntime-node standing in for the app's native module, and checks it against onnxruntime-node used
// directly. Bundle and run (see README.md):
//   npx esbuild scripts/check-speech.ts --bundle --platform=node --format=esm --external:onnxruntime-node --outfile=/tmp/check.mjs
//   node /tmp/check.mjs <stt onnx dir> <tts dir> <question.wav>

import * as fs from 'node:fs';
import * as ortNode from 'onnxruntime-node';
import { parseWav, resample } from '../src/audio';
import { Ears } from '../src/ears';
import { MeiteiLonEngine } from '../src/core/engine.js';
import { Mouth, STEPS } from '../src/mouth';
import { makeOrt, type Backend } from '../src/ort';

const [sttDir, ttsDir, wavPath] = process.argv.slice(2);

// The native module's contract, on onnxruntime-node: inputs are copied when fed, outputs handed back as
// fresh ArrayBuffers.
function nodeBackend(): Backend {
  const sessions = new Map<number, { s: ortNode.InferenceSession; feeds: Record<string, ortNode.Tensor>;
    outs: Record<string, ArrayBuffer> }>();
  let next = 1;
  const ctor: Record<string, any> = { float32: Float32Array, int64: BigInt64Array, int32: Int32Array, bool: Uint8Array, uint8: Uint8Array };
  return {
    async load(path, threads) {
      const s = await ortNode.InferenceSession.create(path, { intraOpNumThreads: threads, graphOptimizationLevel: 'all' });
      const id = next++;
      sessions.set(id, { s, feeds: {}, outs: {} });
      return { id, inputs: [...s.inputNames], outputs: [...s.outputNames] };
    },
    feed(id, name, type, dims, bytes) {
      const copy = bytes.slice().buffer;
      const C = ctor[type];
      sessions.get(id)!.feeds[name] = new ortNode.Tensor(type as any, new C(copy), dims);
    },
    async run(id, outputs) {
      const h = sessions.get(id)!;
      const feeds = h.feeds;
      h.feeds = {};
      const r = await h.s.run(feeds, outputs);
      return outputs.map(n => {
        const t = r[n];
        const d = t.data as ArrayBufferView;
        h.outs[n] = (d.buffer as ArrayBuffer).slice(d.byteOffset, d.byteOffset + d.byteLength);
        return { name: n, type: t.type, dims: [...t.dims] };
      });
    },
    take(id, name) {
      const h = sessions.get(id)!;
      const b = h.outs[name];
      delete h.outs[name];
      return b;
    },
    release(id) { sessions.delete(id); },
  };
}

const ort = makeOrt(nodeBackend(), 2);

// 1. Recogniser: the sample question, 24 kHz -> 16 kHz with the app's resampler.
const wav = parseWav(new Uint8Array(fs.readFileSync(wavPath)));
const samples = resample(wav.samples, wav.rate);
const ears = new Ears(ort, { model: `${sttDir}/model.int8.onnx`, lm: async () => new Uint8Array(fs.readFileSync(`${sttDir}/lm.bin.gz`)) });
let t = Date.now();
const heard = await ears.transcribe(samples);
console.log(`heard (${((Date.now() - t) / 1000).toFixed(1)} s): ${heard}`);

// 2. Voice: the same sentence through the shim and through onnxruntime-node directly must give the same audio.
const text = 'ꯏꯁꯩ ꯅꯣꯡꯃꯥꯏ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏ꯫';
const mouth = new Mouth(ort, { meta: async () => fs.readFileSync(`${ttsDir}/meta.json`, 'utf8'), graph: n => `${ttsDir}/${n}.onnx` });
t = Date.now();
const viaShim = await mouth.speak(text, 'F');
console.log(`voice through the shim: ${viaShim.length} bytes in ${((Date.now() - t) / 1000).toFixed(1)} s`);
const meta = JSON.parse(fs.readFileSync(`${ttsDir}/meta.json`, 'utf8'));
const direct = await MeiteiLonEngine.create(ortNode, meta, async (n: string) => new Uint8Array(fs.readFileSync(`${ttsDir}/${n}.onnx`)), () => ['cpu']);
const ref = await direct.synthesize(text, { speaker: 'F', style: 'NEWS', nSteps: STEPS } as any);
const shimSamples = parseWav(viaShim).samples;
let maxDiff = 0;
const n = Math.min(shimSamples.length, ref.samples.length);
for (let i = 0; i < n; i++) maxDiff = Math.max(maxDiff, Math.abs(shimSamples[i] - Math.max(-1, Math.min(1, ref.samples[i]))));
console.log(`samples: shim ${shimSamples.length}, direct ${ref.samples.length}; largest difference ${maxDiff.toFixed(5)}`);
fs.writeFileSync(process.env.OUT_WAV || '/tmp/check-voice.wav', viaShim);
const ok = heard.length > 0 && shimSamples.length === ref.samples.length && maxDiff < 2e-4;
console.log(ok ? 'OK' : 'MISMATCH');
process.exit(ok ? 0 : 1);
