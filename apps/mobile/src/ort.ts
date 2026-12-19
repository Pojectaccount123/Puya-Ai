// The slice of the onnxruntime-web API that the speech code uses (Tensor, InferenceSession), on top of
// a native backend: the app's own module on phones, onnxruntime-node in the tests.

export type TensorType = 'float32' | 'int64' | 'int32' | 'bool' | 'uint8';
type Data = Float32Array | BigInt64Array | Int32Array | Uint8Array;

export interface Backend {
  load(path: string, threads: number): Promise<{ id: number; inputs: string[]; outputs: string[] }>;
  feed(id: number, name: string, type: string, dims: number[], bytes: Uint8Array): void;
  run(id: number, outputs: string[]): Promise<{ name: string; type: string; dims: number[] }[]>;
  take(id: number, name: string): ArrayBuffer;
  release(id: number): void;
}

const ARRAYS: Record<string, (b: ArrayBuffer) => Data> = {
  float32: b => new Float32Array(b),
  int64: b => new BigInt64Array(b),
  int32: b => new Int32Array(b),
  bool: b => new Uint8Array(b),
  uint8: b => new Uint8Array(b),
};

export class Tensor {
  type: TensorType;
  data: Data;
  dims: number[];
  constructor(type: TensorType, data: Data, dims: number[]) {
    this.type = type;
    this.data = data;
    this.dims = dims;
  }
  dispose() {}
}

export function makeOrt(backend: Backend, threads = 4) {
  class InferenceSession {
    private chain: Promise<unknown> = Promise.resolve();
    readonly id: number;
    readonly inputNames: string[];
    readonly outputNames: string[];
    private constructor(id: number, inputNames: string[], outputNames: string[]) {
      this.id = id;
      this.inputNames = inputNames;
      this.outputNames = outputNames;
    }

    // path: a model file on the device. Options are accepted for compatibility and ignored.
    static async create(path: string, _options?: unknown) {
      const s = await backend.load(path, threads);
      return new InferenceSession(s.id, s.inputs, s.outputs);
    }

    // One run at a time per session: the inputs fed belong to the next run.
    run(feeds: Record<string, Tensor>, outputs: string[] = this.outputNames): Promise<Record<string, Tensor>> {
      const job = this.chain.then(async () => {
        for (const [name, t] of Object.entries(feeds)) {
          const d = t.data;
          backend.feed(this.id, name, t.type, t.dims, new Uint8Array(d.buffer as ArrayBuffer, d.byteOffset, d.byteLength));
        }
        const info = await backend.run(this.id, outputs);
        const out: Record<string, Tensor> = {};
        for (const o of info) {
          const make = ARRAYS[o.type];
          if (!make) throw new Error(`Unsupported output type ${o.type}`);
          out[o.name] = new Tensor(o.type as TensorType, make(backend.take(this.id, o.name)), o.dims);
        }
        return out;
      });
      this.chain = job.catch(() => undefined);
      return job;
    }

    release() { backend.release(this.id); }
  }
  return { Tensor, InferenceSession, env: { wasm: {} } };
}

export type Ort = ReturnType<typeof makeOrt>;
