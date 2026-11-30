/**
 * Sentence-embedding worker (Transformers.js + ONNX Runtime Web). Runs off the
 * main thread so the food universe keeps animating while the model loads or
 * thinks. Weights are cached by the browser after the first download.
 */
import { env, pipeline } from '@huggingface/transformers';
import type { WorkerScope } from './workerScope.ts';

export type EmbedRequest =
  | { type: 'init'; model: string; device: 'webgpu' | 'wasm'; dtype: string }
  | { type: 'embed'; id: number; texts: string[] };

export type EmbedResponse =
  | { type: 'progress'; loaded: number; total: number; file: string }
  | { type: 'ready'; device: 'webgpu' | 'wasm'; dtype: string; fallbackReason: string | null }
  | { type: 'vectors'; id: number; dims: number; data: Float32Array }
  | { type: 'error'; id: number | null; message: string };

interface TensorLike {
  data: ArrayLike<number>;
  dims: number[];
}
type Extractor = (texts: string[], opts: { pooling: 'mean'; normalize: boolean }) => Promise<TensorLike>;
type PipelineFactory = (task: string, model: string, opts: object) => Promise<Extractor>;

interface ProgressInfo {
  status: string;
  file?: string;
  loaded?: number;
  total?: number;
}

env.allowLocalModels = false;

const scope = self as unknown as WorkerScope<EmbedRequest>;
const post = (msg: EmbedResponse, transfer: Transferable[] = []) => scope.postMessage(msg, transfer);

let extractor: Extractor | null = null;
const files = new Map<string, { loaded: number; total: number }>();

function onProgress(p: ProgressInfo) {
  if (p.status !== 'progress' || !p.file || !p.total) return;
  files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
  let loaded = 0;
  let total = 0;
  for (const f of files.values()) {
    loaded += f.loaded;
    total += f.total;
  }
  post({ type: 'progress', loaded, total, file: p.file });
}

async function load(model: string, device: 'webgpu' | 'wasm', dtype: string) {
  const create = pipeline as unknown as PipelineFactory;
  return create('feature-extraction', model, { device, dtype, progress_callback: onProgress });
}

scope.onmessage = async (event: MessageEvent<EmbedRequest>) => {
  const msg = event.data;
  if (msg.type === 'init') {
    try {
      extractor = await load(msg.model, msg.device, msg.dtype);
      post({ type: 'ready', device: msg.device, dtype: msg.dtype, fallbackReason: null });
    } catch (err) {
      if (msg.device === 'wasm') {
        post({ type: 'error', id: null, message: err instanceof Error ? err.message : String(err) });
        return;
      }
      // WebGPU can fail on blocklisted drivers — retry on WebAssembly.
      try {
        files.clear();
        extractor = await load(msg.model, 'wasm', 'q8');
        post({ type: 'ready', device: 'wasm', dtype: 'q8', fallbackReason: err instanceof Error ? err.message : String(err) });
      } catch (err2) {
        post({ type: 'error', id: null, message: err2 instanceof Error ? err2.message : String(err2) });
      }
    }
    return;
  }
  if (msg.type === 'embed') {
    if (!extractor) {
      post({ type: 'error', id: msg.id, message: 'Model not loaded' });
      return;
    }
    try {
      const out = await extractor(msg.texts, { pooling: 'mean', normalize: true });
      const data = Float32Array.from(out.data);
      post({ type: 'vectors', id: msg.id, dims: out.dims[out.dims.length - 1] ?? 384, data }, [data.buffer]);
    } catch (err) {
      post({ type: 'error', id: msg.id, message: err instanceof Error ? err.message : String(err) });
    }
  }
};
