import type { AiSafetySignal } from '../safety/classifySafety.ts';
import type { EntityMatch } from '../search/types.ts';

export type EngineId = 'lexical' | 'embeddings' | 'webllm' | 'chrome-ai' | 'jev';

export type EngineStatus =
  | 'off' // available but not enabled by the user
  | 'unavailable' // this browser/device/server cannot run it
  | 'queued'
  | 'downloading'
  | 'loading'
  | 'indexing'
  | 'ready'
  | 'error';

export type Device = 'webgpu' | 'wasm' | 'cpu' | 'cloud' | 'browser';

export interface EngineState {
  id: EngineId;
  status: EngineStatus;
  /** 0–1 while downloading/indexing. */
  progress: number | null;
  detail: string;
  device: Device | null;
  model: string | null;
  /** Approximate one-time download size. */
  sizeMB: number | null;
  lastLatencyMs: number | null;
  error: string | null;
}

export interface IntentResult {
  matches: EntityMatch[];
  latencyMs: number;
  /** Shown in the AI inspector, e.g. "best: better-sleep 0.71". */
  note: string;
  safety?: AiSafetySignal;
}

/**
 * Every understanding provider implements this — the spec's `IntentEngine`
 * (`DecisionEngine.classifyConcern` is `parseConcern`). Engines only ever
 * return ids from the curated catalogue; ranking stays deterministic.
 */
export interface IntentEngine {
  readonly id: EngineId;
  initialize(): Promise<void>;
  parseConcern(text: string, signal?: AbortSignal): Promise<IntentResult>;
  dispose?(): void;
}

export type ProgressReporter = (patch: Partial<EngineState>) => void;

export class EngineUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EngineUnavailableError';
  }
}

export function abortable<T>(promise: Promise<T>, signal: AbortSignal | undefined, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new DOMException('Timed out', 'TimeoutError')), timeoutMs);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    if (signal?.aborted) return onAbort();
    signal?.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (v) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}
