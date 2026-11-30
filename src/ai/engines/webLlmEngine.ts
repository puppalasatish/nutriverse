import type { Capabilities } from '../capabilities.ts';
import type { Concept } from '../concepts.ts';
import { EngineUnavailableError, type IntentEngine, type IntentResult, type ProgressReporter } from '../types.ts';
import { answerToMatches, buildSchema, buildSystemPrompt, parseLlmAnswer } from './llmPrompt.ts';
import type { MLCEngineInterface } from './webllmRuntime.ts';

export interface WebLlmModelOption {
  id: string;
  label: string;
  sizeMB: number;
  needsF16: boolean;
}

/** Small instruction models that fit comfortably in a browser tab. */
export const WEBLLM_MODELS: WebLlmModelOption[] = [
  { id: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', label: 'Qwen2.5 0.5B (fast)', sizeMB: 290, needsF16: true },
  { id: 'Qwen2.5-0.5B-Instruct-q4f32_1-MLC', label: 'Qwen2.5 0.5B (f32)', sizeMB: 300, needsF16: false },
  { id: 'SmolLM2-360M-Instruct-q4f16_1-MLC', label: 'SmolLM2 360M (smallest)', sizeMB: 200, needsF16: true },
  { id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC', label: 'Llama 3.2 1B (smarter)', sizeMB: 700, needsF16: true },
  { id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', label: 'Qwen2.5 1.5B (best)', sizeMB: 1000, needsF16: true },
];

export const defaultWebLlmModel = (caps: Capabilities) =>
  caps.shaderF16 ? WEBLLM_MODELS[0]! : WEBLLM_MODELS[1]!;

/**
 * Optional browser-local instruction model (MLC WebLLM on WebGPU). Output is
 * constrained by a JSON schema whose enums are the curated ids, so it can only
 * choose topics — it never writes advice or invents foods.
 */
export class WebLlmIntentEngine implements IntentEngine {
  readonly id = 'webllm' as const;
  private engine: MLCEngineInterface | null = null;
  private readonly system: string;
  private readonly schema: string;

  constructor(
    private readonly concepts: Concept[],
    private readonly caps: Capabilities,
    private readonly model: WebLlmModelOption,
    private readonly report: ProgressReporter,
  ) {
    this.system = buildSystemPrompt(concepts);
    this.schema = JSON.stringify(buildSchema(concepts));
  }

  async initialize(): Promise<void> {
    if (!this.caps.webgpu) throw new EngineUnavailableError('WebLLM needs WebGPU (Chrome/Edge 113+ on a supported GPU)');
    if (this.model.needsF16 && !this.caps.shaderF16) throw new EngineUnavailableError('This GPU lacks shader-f16; pick an f32 model');
    this.report({ status: 'downloading', progress: 0, device: 'webgpu', model: this.model.id, sizeMB: this.model.sizeMB, detail: 'Loading WebLLM runtime…' });
    const { CreateWebWorkerMLCEngine } = await import('./webllmRuntime.ts');
    const worker = new Worker(new URL('../../workers/webllm.worker.ts', import.meta.url), { type: 'module', name: 'webllm' });
    this.engine = await CreateWebWorkerMLCEngine(worker, this.model.id, {
      initProgressCallback: (p) => {
        const loading = /loading model from cache|shader|compil/i.test(p.text);
        this.report({ status: loading ? 'loading' : 'downloading', progress: p.progress, detail: p.text.split('. ')[0] ?? p.text });
      },
    });
    // Warm-up compiles the GPU kernels so the first real query is fast.
    await this.ask('energy');
    this.report({ status: 'ready', progress: 1, detail: `Ready · ${this.model.label}` });
  }

  private async ask(text: string) {
    const reply = await this.engine!.chat.completions.create({
      messages: [
        { role: 'system', content: this.system },
        { role: 'user', content: text },
      ],
      temperature: 0,
      max_tokens: 80,
      response_format: { type: 'json_object', schema: this.schema },
    });
    return reply.choices[0]?.message?.content ?? '';
  }

  async parseConcern(text: string, signal?: AbortSignal): Promise<IntentResult> {
    if (!this.engine) throw new Error('WebLLM is not ready');
    const t0 = performance.now();
    const onAbort = () => this.engine?.interruptGenerate();
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      const raw = await this.ask(text);
      const answer = parseLlmAnswer(raw, this.concepts);
      return {
        matches: answer ? answerToMatches(answer, this.concepts, 'llm') : [],
        latencyMs: performance.now() - t0,
        note: answer ? `json: ${JSON.stringify(answer)}` : `unparseable output: ${raw.slice(0, 60)}`,
        ...(answer ? { safety: { emergency: answer.urgent ? 0.75 : 0, selfHarm: 0, source: 'local LLM' } } : {}),
      };
    } finally {
      signal?.removeEventListener('abort', onAbort);
    }
  }

  dispose() {
    void this.engine?.unload();
    this.engine = null;
  }
}
