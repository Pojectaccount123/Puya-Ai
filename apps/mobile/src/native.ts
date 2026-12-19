// The app's native module behind the ONNX shim, the microphone and the speaker.

import { PermissionsAndroid, Platform } from 'react-native';
import Native from '../modules/meiteilon-native';
import { resample } from './audio';
import { Ears } from './ears';
import { modelFile, nativePath } from './models';
import { Mouth } from './mouth';
import { makeOrt } from './ort';

export const ort = makeOrt({
  load: (path, threads) => Native.ortLoad(path, threads),
  feed: (id, name, type, dims, bytes) => Native.ortFeed(id, name, type, dims, bytes),
  run: (id, outputs) => Native.ortRun(id, outputs),
  take: (id, name) => Native.ortTake(id, name),
  release: id => Native.ortRelease(id),
}, 4);

export async function askMicrophone(): Promise<boolean> {
  if (Native.recPermitted()) return true;
  if (Platform.OS === 'android') {
    const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
      title: 'Microphone',
      message: 'MeiteiLon listens to your question. The recording stays on this phone.',
      buttonPositive: 'Allow',
    });
    return r === PermissionsAndroid.RESULTS.GRANTED;
  }
  return (await Native.recPermission?.()) ?? false;
}

export const startRecording = () => Native.recStart();

// Why Android closed the app last time it was on screen, as one line (Android only, shown once).
export function lastExitNote(): string {
  try {
    const x = Native.lastExit?.();
    if (!x) return '';
    const mem = x.memoryMB > 0 ? `, using ${(x.memoryMB / 1024).toFixed(1)} GB` : '';
    const more = x.description ? ` (${x.description.slice(0, 100)})` : '';
    return `MeiteiLon closed last time because ${x.reason}${mem}${more}.`;
  } catch {
    return '';
  }
}

// The recording as 16 kHz mono samples.
export async function stopRecording(): Promise<Float32Array> {
  const { rate } = await Native.recStop();
  return resample(new Float32Array(Native.recTake()), rate);
}

// Sounds play one after another, each as soon as it is ready.
let queue: Promise<void> = Promise.resolve();
let generation = 0;
export function play(wav: Uint8Array): Promise<void> {
  const mine = generation;
  queue = queue.then(async () => {
    if (mine !== generation) return;
    Native.playStage(wav);
    await Native.playStaged();
  }).catch(() => undefined);
  return queue;
}
export function stopPlaying() {
  generation++;
  Native.stopPlayback();
}

// ---------------------------------------------------------------- the speech models, from the downloaded files

export const ears = new Ears(ort, {
  model: nativePath(modelFile('stt', 'model.int8.onnx')),
  lm: () => modelFile('stt', 'lm.bin.gz').bytes(),
});

export const mouth = new Mouth(ort, {
  meta: () => modelFile('tts', 'meta.json').text(),
  graph: name => nativePath(modelFile('tts', name + '.onnx')),
});
