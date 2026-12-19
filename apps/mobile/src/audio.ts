// Audio helpers free of native code: WAV parsing and writing, and resampling to the recogniser's 16 kHz.

export const RATE = 16000;

// 16-bit PCM WAV -> float samples and rate (the sample clips and the voice's output are in this form).
export function parseWav(bytes: Uint8Array): { samples: Float32Array; rate: number } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('not a WAV file');
  let o = 12, rate = RATE, channels = 1, bits = 16;
  while (o + 8 <= bytes.length) {
    const id = tag(o), size = v.getUint32(o + 4, true);
    if (id === 'fmt ') {
      channels = v.getUint16(o + 10, true);
      rate = v.getUint32(o + 12, true);
      bits = v.getUint16(o + 22, true);
    } else if (id === 'data') {
      if (bits !== 16) throw new Error('only 16-bit WAV is supported');
      const n = Math.floor(Math.min(size, bytes.length - o - 8) / 2 / channels);
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = v.getInt16(o + 8 + i * 2 * channels, true) / 32768;
      return { samples: out, rate };
    }
    o += 8 + size + (size & 1);
  }
  throw new Error('no audio in the WAV file');
}

// Linear-interpolation resampling with a light low-pass when going down (enough for speech recognition).
export function resample(x: Float32Array, from: number, to = RATE): Float32Array {
  if (from === to) return x;
  let src = x;
  if (to < from) {
    const k = Math.max(1, Math.round(from / to));
    if (k > 1) {
      src = new Float32Array(x.length);
      let acc = 0;
      for (let i = 0; i < x.length; i++) {
        acc += x[i];
        if (i >= k) acc -= x[i - k];
        src[i] = acc / Math.min(i + 1, k);
      }
    }
  }
  const n = Math.floor(src.length * to / from);
  const out = new Float32Array(n);
  const step = from / to;
  for (let i = 0; i < n; i++) {
    const p = i * step, j = Math.floor(p), f = p - j;
    out[i] = j + 1 < src.length ? src[j] * (1 - f) + src[j + 1] * f : src[src.length - 1];
  }
  return out;
}
