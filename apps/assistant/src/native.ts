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
      message: 'MeiteiLon Assistant listens to your question. The recording stays on this phone; only the words are sent for an answer.',
      buttonPositive: 'Allow',
    });
    return r === PermissionsAndroid.RESULTS.GRANTED;
  }
  return (await Native.recPermission?.()) ?? false;
}

export const startRecording = () => Native.recStart();

// The last time Android closed the app (Android only), as one line. note: for the voice tab, only a
// close that happened on screen and was not reported before, and only once.
export function lastExit(note: boolean): string {
  try {
    const x = Native.lastExit?.(note);
    if (!x || (note && !(x.fresh && x.onScreen))) return '';
    const when = new Date(x.time).toLocaleString();
    const mem = x.memoryMB > 0 ? `, using ${(x.memoryMB / 1024).toFixed(1)} GB` : '';
    const more = x.description ? ` (${x.description.slice(0, 120)})` : '';
    return note
      ? `The app closed last time because ${x.reason}${mem}${more}.`
      : `Last closed by Android: ${x.reason}${mem}, ${x.onScreen ? 'while on screen' : 'in the background'}, ${when}${more}.`;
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
