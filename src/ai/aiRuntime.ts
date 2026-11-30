import type { Dataset } from '../data/schema.ts';
import type { Lexicon } from '../search/lexicon.ts';
import { detectCapabilities, type Capabilities } from './capabilities.ts';
import { buildConcepts, type Concept } from './concepts.ts';
import { ChromeAiIntentEngine } from './engines/chromeAiEngine.ts';
import { LocalEmbeddingEngine } from './engines/embeddingEngine.ts';
import { JevIntentEngine, probeJev } from './engines/jevEngine.ts';
import { FallbackIntentEngine } from './engines/lexicalEngine.ts';
import { WEBLLM_MODELS, WebLlmIntentEngine, defaultWebLlmModel } from './engines/webLlmEngine.ts';
import { EngineUnavailableError, type EngineId, type EngineState, type IntentEngine } from './types.ts';

export type OptionalEngine = Exclude<EngineId, 'lexical'>;

export interface AiSettings {
  embeddings: boolean;
  webllm: boolean;
  webllmModel: string | null;
  'chrome-ai': boolean;
  jev: boolean;
}

export interface AiSnapshot {
  caps: Capabilities | null;
  engines: Record<EngineId, EngineState>;
  settings: AiSettings;
  /** Whether this deployment has a Jev key configured server-side. */
  jevAvailable: boolean;
  /** Where understanding happens — shown in the top-bar badge. */
  processing: 'device' | 'hybrid';
  booted: boolean;
}

export const ENGINE_ORDER: EngineId[] = ['lexical', 'embeddings', 'webllm', 'chrome-ai', 'jev'];

export const ENGINE_INFO: Record<EngineId, { name: string; tech: string; where: string; blurb: string }> = {
  lexical: {
    name: 'Instant dictionary',
    tech: 'Aliases · joined-word & typo matching (Damerau–Levenshtein)',
    where: 'This device',
    blurb: '1,000+ curated phrasings in English, Hinglish and Telugu. Always on, works offline, < 1 ms.',
  },
  embeddings: {
    name: 'Semantic understanding',
    tech: 'MiniLM-L6 sentence embeddings · Transformers.js · WebGPU / WebAssembly',
    where: 'This device',
    blurb: 'Understands meaning, not just words: "mind won\'t switch off at bedtime" → better sleep. Runs in a Web Worker.',
  },
  webllm: {
    name: 'Browser LLM',
    tech: 'WebLLM (MLC) · Qwen2.5 / Llama 3.2 · WebGPU',
    where: 'This device',
    blurb: 'A real language model inside your tab. Its output is JSON-schema-constrained to curated topic ids.',
  },
  'chrome-ai': {
    name: 'Chrome built-in AI',
    tech: 'Prompt API · Gemini Nano',
    where: 'This device (managed by Chrome)',
    blurb: 'Uses the on-device model that ships with Chrome — no download from this site.',
  },
  jev: {
    name: 'Jev by TypeSafe',
    tech: 'System One · calibrated Choice + Noul answers',
    where: 'Cloud (server proxy)',
    blurb: 'Calibrated probabilities for every topic plus yes/no safety checks. Opt-in: text leaves the device.',
  },
};

const STORAGE_KEY = 'nutriverse.ai.v1';

const DEFAULT_SETTINGS: AiSettings = { embeddings: true, webllm: false, webllmModel: null, 'chrome-ai': false, jev: false };

function loadSettings(): AiSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AiSettings>;
    const model = typeof parsed.webllmModel === 'string' && WEBLLM_MODELS.some((m) => m.id === parsed.webllmModel) ? parsed.webllmModel : null;
    return {
      embeddings: parsed.embeddings !== false,
      webllm: parsed.webllm === true,
      webllmModel: model,
      'chrome-ai': parsed['chrome-ai'] === true,
      jev: parsed.jev === true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

const blankState = (id: EngineId): EngineState => ({
  id,
  status: id === 'lexical' ? 'ready' : 'off',
  progress: null,
  detail: id === 'lexical' ? 'Ready · always on' : 'Off',
  device: id === 'lexical' ? 'cpu' : null,
  model: null,
  sizeMB: null,
  lastLatencyMs: null,
  error: null,
});

/**
 * Owns the lifecycle of every understanding engine and exposes an immutable
 * snapshot for React (`useSyncExternalStore`). Engines load lazily, in the
 * background, and any failure degrades to the always-on dictionary.
 */
export class AiRuntime {
  private snapshot: AiSnapshot;
  private listeners = new Set<() => void>();
  private instances = new Map<EngineId, IntentEngine>();
  private generation = new Map<EngineId, number>();
  private concepts: Concept[] = [];
  private datasetVersion = '';
  private lexical: FallbackIntentEngine | null = null;

  constructor(
    private readonly options: { autoStart?: boolean; fetchImpl?: typeof fetch; capabilities?: () => Promise<Capabilities> } = {},
  ) {
    const engines = Object.fromEntries(ENGINE_ORDER.map((id) => [id, blankState(id)])) as Record<EngineId, EngineState>;
    this.snapshot = { caps: null, engines, settings: loadSettings(), jevAvailable: false, processing: 'device', booted: false };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.snapshot;

  private set(patch: Partial<AiSnapshot>) {
    const next = { ...this.snapshot, ...patch };
    const jevOn = next.settings.jev && next.engines.jev.status === 'ready';
    next.processing = jevOn ? 'hybrid' : 'device';
    this.snapshot = next;
    for (const l of this.listeners) l();
  }

  private patchEngine(id: EngineId, patch: Partial<EngineState>) {
    this.set({ engines: { ...this.snapshot.engines, [id]: { ...this.snapshot.engines[id], ...patch } } });
  }

  /** Called once the dataset is loaded. Detection and model loading never block the UI. */
  async boot(data: Dataset, lexicon: Lexicon): Promise<void> {
    this.concepts = buildConcepts(data);
    this.datasetVersion = data.meta.version;
    this.lexical = new FallbackIntentEngine(lexicon);
    this.instances.set('lexical', this.lexical);
    const caps = await (this.options.capabilities ?? detectCapabilities)();
    const jev = await probeJev(this.options.fetchImpl);
    const engines = { ...this.snapshot.engines };
    if (!caps.workers || !caps.wasm) engines.embeddings = { ...engines.embeddings, status: 'unavailable', detail: 'Needs Web Workers + WebAssembly' };
    if (!caps.webgpu) engines.webllm = { ...engines.webllm, status: 'unavailable', detail: 'Needs WebGPU (Chrome / Edge 113+)' };
    if (caps.chromeAi === 'unavailable') engines['chrome-ai'] = { ...engines['chrome-ai'], status: 'unavailable', detail: 'Prompt API not exposed by this browser' };
    if (!jev.enabled) engines.jev = { ...engines.jev, status: 'unavailable', detail: 'No TYPESAFE_API_KEY on this server' };
    this.set({ caps, engines, jevAvailable: jev.enabled, booted: true });
    if (this.options.autoStart === false) return;
    for (const id of ENGINE_ORDER) {
      if (id !== 'lexical' && this.snapshot.settings[id] && this.snapshot.engines[id].status === 'off') void this.start(id);
    }
  }

  setEnabled(id: OptionalEngine, enabled: boolean) {
    this.updateSettings({ [id]: enabled });
    if (enabled) void this.start(id);
    else this.stop(id);
  }

  setWebLlmModel(modelId: string) {
    this.updateSettings({ webllmModel: modelId });
    if (this.snapshot.settings.webllm) {
      this.stop('webllm');
      void this.start('webllm');
    }
  }

  private updateSettings(patch: Partial<AiSettings>) {
    const settings = { ...this.snapshot.settings, ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      /* private mode */
    }
    this.set({ settings });
  }

  private create(id: OptionalEngine): IntentEngine {
    const caps = this.snapshot.caps!;
    const report = (patch: Partial<EngineState>) => this.patchEngine(id, patch);
    switch (id) {
      case 'embeddings':
        return new LocalEmbeddingEngine(this.concepts, this.datasetVersion, caps, report);
      case 'webllm': {
        const model = WEBLLM_MODELS.find((m) => m.id === this.snapshot.settings.webllmModel) ?? defaultWebLlmModel(caps);
        return new WebLlmIntentEngine(this.concepts, caps, model, report);
      }
      case 'chrome-ai':
        return new ChromeAiIntentEngine(this.concepts, caps, report);
      case 'jev':
        return new JevIntentEngine(this.concepts, report, this.options.fetchImpl);
    }
  }

  async start(id: OptionalEngine): Promise<void> {
    const state = this.snapshot.engines[id];
    if (!this.snapshot.caps || state.status === 'unavailable' || this.instances.has(id)) return;
    const gen = (this.generation.get(id) ?? 0) + 1;
    this.generation.set(id, gen);
    const engine = this.create(id);
    this.instances.set(id, engine);
    this.patchEngine(id, { status: 'queued', progress: 0, detail: 'Queued…', error: null });
    try {
      await engine.initialize();
      if (this.generation.get(id) !== gen) return engine.dispose?.();
      this.patchEngine(id, { status: 'ready', progress: 1 });
    } catch (err) {
      if (this.generation.get(id) !== gen) return;
      engine.dispose?.();
      this.instances.delete(id);
      const message = err instanceof Error ? err.message : String(err);
      this.patchEngine(id, {
        status: err instanceof EngineUnavailableError ? 'unavailable' : 'error',
        progress: null,
        detail: err instanceof EngineUnavailableError ? message : 'Failed to load — using the dictionary instead',
        error: message,
      });
    }
  }

  stop(id: OptionalEngine) {
    this.generation.set(id, (this.generation.get(id) ?? 0) + 1);
    this.instances.get(id)?.dispose?.();
    this.instances.delete(id);
    const cur = this.snapshot.engines[id];
    if (cur.status !== 'unavailable') this.patchEngine(id, { status: 'off', progress: null, detail: 'Off', error: null });
  }

  /** Engines that can answer right now (always includes the dictionary). */
  readyEngines(): IntentEngine[] {
    return ENGINE_ORDER.flatMap((id) => {
      const engine = this.instances.get(id);
      return engine && this.snapshot.engines[id].status === 'ready' ? [engine] : [];
    });
  }

  recordLatency(id: EngineId, ms: number) {
    this.patchEngine(id, { lastLatencyMs: Math.round(ms) });
  }

  dispose() {
    for (const e of this.instances.values()) e.dispose?.();
    this.instances.clear();
  }
}
