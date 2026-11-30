import { idbGet, idbPrune, idbSet } from '../../lib/idbCache.ts';
import { normalize, splitClauses } from '../../search/normalize.ts';
import type { EntityMatch } from '../../search/types.ts';
import type { EmbedRequest, EmbedResponse } from '../../workers/embedding.worker.ts';
import type { Capabilities } from '../capabilities.ts';
import { hashConcepts, type Concept } from '../concepts.ts';
import { EngineUnavailableError, type IntentEngine, type IntentResult, type ProgressReporter } from '../types.ts';

export const EMBEDDING_MODEL = 'Xenova/all-MiniLM-L6-v2';
const DIMS = 384;
const BATCH = 48;
const CACHE_PREFIX = 'concept-vectors:';

/**
 * Cosine thresholds tuned for MiniLM (fp16 and q8) on short wellness phrases.
 * - `margin`: how far a concept must stand out from the average concept.
 * - `noise`: how much closer the query must be to the concept than to the
 *   keyboard-mash anchors below. Real phrases clear it by ≥0.41, nonsense
 *   ("kjhsdf", "qwzx blorft") sits at or below 0.18 because it lands nearer noise.
 */
export const SEMANTIC = { accept: 0.52, strong: 0.66, margin: 0.34, noise: 0.25 } as const;

/** An open-set "reject" class: meaningless strings whose neighbourhood marks gibberish. */
export const NOISE_ANCHORS = [
  'xkcd', 'jfkd', 'sdfg', 'wxyz', 'plmokn', 'ghfj', 'trewq', 'mnbvc', 'vbnm', 'hjkl',
  'lkjhgf', 'zxcvb', 'yuiop', 'dfghj', 'xcvb nmkl', 'fjdksl', 'pqrst', 'tyui', 'qazwsx', 'wsxedc',
];
const NOISE_OWNER = -1;

/** Concepts that are similar enough, clearly closer than the rest and than noise — best first. */
export function distinctive(best: Map<number, number>, extra = 0, noise = -1): [number, number][] {
  if (!best.size) return [];
  let mean = 0;
  for (const s of best.values()) mean += s;
  mean /= best.size;
  return [...best.entries()]
    .filter(([, s]) => s >= SEMANTIC.accept + extra && s - mean >= SEMANTIC.margin && s - noise >= SEMANTIC.noise)
    .sort((a, b) => b[1] - a[1]);
}

interface CachedVectors {
  dims: number;
  owners: number[];
  data: Float32Array;
}

/** Maps a cosine similarity onto the 0–1 confidence scale used by lexical matches. */
export const simToScore = (sim: number) => Math.max(0, Math.min(0.94, 0.55 + (sim - SEMANTIC.accept) * 1.6));

/**
 * LocalIntentEngine: on-device semantic search. MiniLM-L6 (~22 MB int8 / 43 MB
 * fp16) embeds every curated phrasing once — cached in IndexedDB — then each
 * query is one fast forward pass plus a dot-product scan.
 */
export class LocalEmbeddingEngine implements IntentEngine {
  readonly id = 'embeddings' as const;
  private worker: Worker | null = null;
  private seq = 0;
  private pending = new Map<number, { resolve: (v: Float32Array[]) => void; reject: (e: Error) => void }>();
  private vectors: Float32Array | null = null;
  private owners: number[] = [];
  private onReady: ((r: Extract<EmbedResponse, { type: 'ready' }>) => void) | null = null;
  private onInitError: ((e: Error) => void) | null = null;

  constructor(
    private readonly concepts: Concept[],
    private readonly datasetVersion: string,
    private readonly caps: Capabilities,
    private readonly report: ProgressReporter,
  ) {}

  async initialize(): Promise<void> {
    if (!this.caps.workers || !this.caps.wasm) throw new EngineUnavailableError('Web Workers or WebAssembly are not available');
    const device = this.caps.webgpu && this.caps.shaderF16 ? 'webgpu' : 'wasm';
    const dtype = device === 'webgpu' ? 'fp16' : 'q8';
    this.report({
      status: 'downloading',
      progress: 0,
      device,
      model: EMBEDDING_MODEL,
      sizeMB: dtype === 'fp16' ? 43 : 22,
      detail: 'Preparing local intelligence…',
    });

    this.worker = new Worker(new URL('../../workers/embedding.worker.ts', import.meta.url), { type: 'module', name: 'embeddings' });
    this.worker.onmessage = (e: MessageEvent<EmbedResponse>) => this.handle(e.data);
    this.worker.onerror = (e) => this.onInitError?.(new Error(e.message || 'Embedding worker crashed'));

    const ready = await new Promise<Extract<EmbedResponse, { type: 'ready' }>>((resolve, reject) => {
      this.onReady = resolve;
      this.onInitError = reject;
      this.post({ type: 'init', model: EMBEDDING_MODEL, device, dtype });
    });
    this.onInitError = null;
    this.report({
      status: 'indexing',
      progress: 0,
      device: ready.device,
      detail: ready.fallbackReason ? 'WebGPU failed — running on WebAssembly' : 'Model loaded',
    });

    const cacheKey = `${CACHE_PREFIX}${EMBEDDING_MODEL}|${ready.dtype}|${this.datasetVersion}|${hashConcepts(this.concepts)}|noise${NOISE_ANCHORS.length}`;
    const cached = await idbGet<CachedVectors>(cacheKey);
    if (cached && cached.dims === DIMS && cached.data.length === cached.owners.length * DIMS) {
      this.vectors = cached.data;
      this.owners = cached.owners;
      this.report({ status: 'ready', progress: 1, detail: `Ready · ${this.owners.length} phrasings (cached)` });
      return;
    }

    const texts: string[] = [];
    const owners: number[] = [];
    this.concepts.forEach((c, i) => {
      for (const t of c.texts) {
        texts.push(t);
        owners.push(i);
      }
    });
    for (const t of NOISE_ANCHORS) {
      texts.push(t);
      owners.push(NOISE_OWNER);
    }
    const data = new Float32Array(texts.length * DIMS);
    for (let start = 0; start < texts.length; start += BATCH) {
      const batch = await this.embed(texts.slice(start, start + BATCH));
      batch.forEach((v, j) => data.set(v, (start + j) * DIMS));
      const done = Math.min(texts.length, start + BATCH);
      this.report({ progress: done / texts.length, detail: `Indexing ${done}/${texts.length} phrasings` });
    }
    this.vectors = data;
    this.owners = owners;
    void idbSet(cacheKey, { dims: DIMS, owners, data } satisfies CachedVectors).then(() => idbPrune(CACHE_PREFIX, cacheKey));
    this.report({ status: 'ready', progress: 1, detail: `Ready · ${owners.length} phrasings indexed` });
  }

  private post(msg: EmbedRequest) {
    this.worker?.postMessage(msg);
  }

  private handle(msg: EmbedResponse) {
    switch (msg.type) {
      case 'progress':
        this.report({
          progress: msg.total ? msg.loaded / msg.total : null,
          detail: `Downloading model · ${(msg.loaded / 1e6).toFixed(1)} / ${(msg.total / 1e6).toFixed(1)} MB`,
        });
        break;
      case 'ready':
        this.onReady?.(msg);
        break;
      case 'vectors': {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        const out: Float32Array[] = [];
        for (let i = 0; i < msg.data.length; i += msg.dims) out.push(msg.data.subarray(i, i + msg.dims));
        p.resolve(out);
        break;
      }
      case 'error': {
        const err = new Error(msg.message);
        if (msg.id === null) this.onInitError?.(err);
        else {
          this.pending.get(msg.id)?.reject(err);
          this.pending.delete(msg.id);
        }
      }
    }
  }

  private embed(texts: string[]): Promise<Float32Array[]> {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.post({ type: 'embed', id, texts });
    });
  }

  /** Best similarity per concept for the query vector, plus its closeness to noise. */
  private score(q: Float32Array): { best: Map<number, number>; noise: number } {
    const best = new Map<number, number>();
    let noise = -1;
    const vectors = this.vectors!;
    for (let row = 0; row < this.owners.length; row++) {
      const off = row * DIMS;
      let dot = 0;
      for (let k = 0; k < DIMS; k++) dot += q[k]! * vectors[off + k]!;
      const owner = this.owners[row]!;
      if (owner === NOISE_OWNER) noise = Math.max(noise, dot);
      else if (dot > (best.get(owner) ?? -1)) best.set(owner, dot);
    }
    return { best, noise };
  }

  async parseConcern(text: string, signal?: AbortSignal): Promise<IntentResult> {
    if (!this.vectors) throw new Error('Embedding engine is not ready');
    const t0 = performance.now();
    const norm = normalize(text);
    const clauses = splitClauses(norm).filter((c) => c !== norm);
    const vecs = await this.embed([norm, ...clauses].slice(0, 4));
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    // The whole sentence picks the dominant concepts; each clause may add its own best one.
    const wholeScores = this.score(vecs[0]!);
    const whole = [...wholeScores.best.entries()].sort((a, b) => b[1] - a[1]);
    const picked = new Map<number, number>();
    distinctive(wholeScores.best, 0, wholeScores.noise).slice(0, 2).forEach(([i, s]) => picked.set(i, s));
    for (const v of vecs.slice(1)) {
      const clause = this.score(v);
      const [top] = distinctive(clause.best, 0.04, clause.noise);
      if (top) picked.set(top[0], Math.max(picked.get(top[0]) ?? 0, top[1]));
    }

    const matches: EntityMatch[] = [...picked.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([i, sim]) => {
        const c = this.concepts[i]!;
        return { kind: c.kind, id: c.id, score: simToScore(sim), phrase: c.label, via: 'semantic' as const };
      });
    const [bestIdx, bestSim] = whole[0] ?? [-1, 0];
    const bestLabel = this.concepts[bestIdx]?.label ?? '—';
    const gibberish = bestSim - wholeScores.noise < SEMANTIC.noise;
    return {
      matches,
      latencyMs: performance.now() - t0,
      note: `nearest: ${bestLabel} (cos ${bestSim.toFixed(2)})${gibberish ? ' · looks like noise' : ''}${clauses.length ? ` · ${clauses.length} clauses` : ''}`,
    };
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
  }
}
