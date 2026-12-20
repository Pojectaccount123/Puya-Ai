import { NativeModule, requireNativeModule } from 'expo';

export type OrtSessionInfo = { id: number; inputs: string[]; outputs: string[] };
export type OrtOutputInfo = { name: string; type: string; dims: number[] };

declare class MeiteilonNativeModule extends NativeModule<{}> {
  // SHA-256 of a file, in hex.
  sha256(path: string): Promise<string>;

  // ONNX Runtime: feed copies an input, run uses the inputs fed since the last run, take hands one output back.
  ortLoad(path: string, threads: number): Promise<OrtSessionInfo>;
  ortFeed(id: number, name: string, type: string, dims: number[], data: Uint8Array): void;
  ortRun(id: number, outputs: string[]): Promise<OrtOutputInfo[]>;
  ortTake(id: number, name: string): ArrayBuffer;
  ortRelease(id: number): void;

  // Android only: the last time Android closed the app for a reason other than the user.
  lastExit?(markSeen: boolean): { reason: string; description: string; memoryMB: number; onScreen: boolean;
    fresh: boolean; time: number } | null;

  // Microphone: float32 mono samples at the returned rate (16 kHz on iOS; 16 kHz on Android when the phone allows it).
  recPermitted(): boolean;
  recPermission?(): Promise<boolean>;      // iOS only; Android asks through PermissionsAndroid
  recStart(): Promise<number>;
  recStop(): Promise<{ rate: number; samples: number }>;
  recTake(): ArrayBuffer;

  // Speaker: 16-bit PCM WAV bytes; playStaged resolves when the sound has played or was stopped.
  playStage(wav: Uint8Array): void;
  playStaged(): Promise<void>;
  stopPlayback(): void;
}

export default requireNativeModule<MeiteilonNativeModule>('MeiteilonNative');
