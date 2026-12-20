// The speech models, pinned to exact revisions on Hugging Face, downloaded once into the app's storage
// (1.4 GB): MeiteiLon STT to hear questions and MeiteiLon TTS to read answers out, both on the phone.
// Every file is checked against its SHA-256 before it is used: a changed or damaged file is thrown away.

import { Directory, File, Paths } from 'expo-file-system';
import Native from '../modules/meiteilon-native';

const HF = 'https://huggingface.co/Chingkheinganba/';
const STT = HF + 'meiteilon-stt/resolve/da60c660953a43dba3cd829bd3f2a242381b39f2/onnx/';
const TTS = HF + 'meiteilon-tts-web/resolve/5258d7bb5372d8c6f7f12a0bc315a468d1f486c5/';

export type Pack = 'voice';
type Item = { url: string; dir: string; name: string; bytes: number; sha256: string };

export const PACKS: Record<Pack, Item[]> = {
  voice: [
    { url: STT + 'model.int8.onnx', dir: 'stt', name: 'model.int8.onnx', bytes: 1021648065,
      sha256: 'ed97c2af929eb46a08c5404c92b7f042467d097b7ef68070c13f5550632dd192' },
    { url: STT + 'lm.bin.gz', dir: 'stt', name: 'lm.bin.gz', bytes: 12529724,
      sha256: 'f6da93c23f0104fd5444ab51941e7c453204f06fba5f86938c5f5c6d7974485d' },
    { url: TTS + 'meta.json', dir: 'tts', name: 'meta.json', bytes: 6315,
      sha256: '55bdb6a471a3c641a79f51756b158b303d3d45c94d52ede3e8f160a8b4d8bac4' },
    { url: TTS + 'text.onnx', dir: 'tts', name: 'text.onnx', bytes: 27778613,
      sha256: 'f66d81bac1c6476d60409748fc6ce902380c271cae3f2b27b5898fe03d975d17' },
    { url: TTS + 'prosody.onnx', dir: 'tts', name: 'prosody.onnx', bytes: 14658473,
      sha256: 'cf62072fe4da5cdbe537d28404f70b7fe786c1df261301af3667a8f203b3be36' },
    { url: TTS + 'flow.onnx', dir: 'tts', name: 'flow.onnx', bytes: 51805554,
      sha256: '7a75a4bbb0dd67986024fa85ca6b01ba72fa02f3fe51fb303aa412ff2799ac8d' },
    { url: TTS + 'vocoder.onnx', dir: 'tts', name: 'vocoder.onnx', bytes: 228191718,
      sha256: 'cf2bf228a452e02c8a83d754af5f223f2388cec7607eab7023bfcce3e11c8da8' },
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

// Downloads whatever is missing; each file goes to name.part first and is renamed once its size and
// SHA-256 are right.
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
    if ((await Native.sha256(nativePath(part))) !== it.sha256) {
      part.delete();
      throw new Error('A downloaded file was damaged, so it was deleted. Please try again.');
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
