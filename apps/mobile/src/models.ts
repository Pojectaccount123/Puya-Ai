// The model files, pinned to exact revisions on Hugging Face, downloaded once into the app's storage.
// Chat and translation need the language model (1.3 GB); voice also needs the recogniser and the voice (1.4 GB).

import { Directory, File, Paths } from 'expo-file-system';

const HF = 'https://huggingface.co/Chingkheinganba/';
const LLM = HF + 'meiteilon-2b-gguf/resolve/46b34c30c3e72174286821ce47687a964877683e/';
const STT = HF + 'meiteilon-stt/resolve/da60c660953a43dba3cd829bd3f2a242381b39f2/onnx/';
const TTS = HF + 'meiteilon-tts-web/resolve/5258d7bb5372d8c6f7f12a0bc315a468d1f486c5/';

export type Pack = 'llm' | 'voice';
type Item = { url: string; dir: string; name: string; bytes: number };

export const PACKS: Record<Pack, Item[]> = {
  llm: [
    { url: LLM + 'meiteilon-2b-v4-Q4_K_M.gguf', dir: 'llm', name: 'meiteilon-2b-v4-Q4_K_M.gguf', bytes: 1313410464 },
  ],
  voice: [
    { url: STT + 'model.int8.onnx', dir: 'stt', name: 'model.int8.onnx', bytes: 1021648065 },
    { url: STT + 'lm.bin.gz', dir: 'stt', name: 'lm.bin.gz', bytes: 12529724 },
    { url: TTS + 'meta.json', dir: 'tts', name: 'meta.json', bytes: 6315 },
    { url: TTS + 'text.onnx', dir: 'tts', name: 'text.onnx', bytes: 27778613 },
    { url: TTS + 'prosody.onnx', dir: 'tts', name: 'prosody.onnx', bytes: 14658473 },
    { url: TTS + 'flow.onnx', dir: 'tts', name: 'flow.onnx', bytes: 51805554 },
    { url: TTS + 'vocoder.onnx', dir: 'tts', name: 'vocoder.onnx', bytes: 228191718 },
  ],
};

export const packBytes = (p: Pack) => PACKS[p].reduce((a, it) => a + it.bytes, 0);
export const gigabytes = (n: number) => (n / 1e9).toFixed(1) + ' GB';

const root = () => new Directory(Paths.document, 'models');
export const modelFile = (dir: string, name: string) => new File(root(), dir, name);

// A path native code can open (no file:// prefix).
export const nativePath = (f: File) => decodeURIComponent(f.uri.replace(/^file:\/\//, ''));

function have(it: Item): boolean {
  const f = modelFile(it.dir, it.name);
  return f.exists && f.size === it.bytes;
}

export const ready = (p: Pack) => PACKS[p].every(have);

// Files an earlier version of the app downloaded (an older model, say): deleted before a download.
function dropOldFiles(p: Pack) {
  const wanted = new Set(Object.values(PACKS).flat().map(it => it.dir + '/' + it.name));
  for (const dir of new Set(PACKS[p].map(it => it.dir))) {
    const d = new Directory(root(), dir);
    if (!d.exists) continue;
    for (const entry of d.list()) {
      if (entry instanceof File && !wanted.has(dir + '/' + entry.name)) {
        try { entry.delete(); } catch {}
      }
    }
  }
}

// Downloads whatever is missing; each file goes to name.part first and is renamed once its size is right.
export async function download(p: Pack, onProgress: (loaded: number, total: number) => void, signal?: AbortSignal) {
  const items = PACKS[p];
  const total = packBytes(p);
  const done: Record<string, number> = {};
  const report = () => onProgress(Object.values(done).reduce((a, b) => a + b, 0), total);
  dropOldFiles(p);
  for (const it of items) {
    const key = it.dir + '/' + it.name;
    if (have(it)) { done[key] = it.bytes; report(); continue; }
    new Directory(root(), it.dir).create({ intermediates: true, idempotent: true });
    const part = modelFile(it.dir, it.name + '.part');
    if (part.exists) part.delete();
    await File.downloadFileAsync(it.url, part, {
      idempotent: true,
      signal,
      onProgress: ({ bytesWritten }) => { done[key] = Math.min(bytesWritten, it.bytes); report(); },
    });
    if (!part.exists || part.size !== it.bytes) {
      if (part.exists) part.delete();
      throw new Error('The download was incomplete. Please check your connection and try again.');
    }
    const dest = modelFile(it.dir, it.name);
    if (dest.exists) dest.delete();
    part.moveSync(dest);
    done[key] = it.bytes;
    report();
  }
}

export function remove(p: Pack) {
  for (const it of PACKS[p]) {
    const f = modelFile(it.dir, it.name);
    if (f.exists) f.delete();
  }
}
