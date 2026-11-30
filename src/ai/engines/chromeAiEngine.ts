import { chromeLanguageModel, type Capabilities, type ChromeLanguageModelSession } from '../capabilities.ts';
import type { Concept } from '../concepts.ts';
import { EngineUnavailableError, type IntentEngine, type IntentResult, type ProgressReporter } from '../types.ts';
import { answerToMatches, buildSchema, buildSystemPrompt, parseLlmAnswer } from './llmPrompt.ts';

const LANG = [{ type: 'text' as const, languages: ['en'] }];

/**
 * Chrome's built-in Gemini Nano via the Prompt API — no download from us, the
 * browser manages the model. Same JSON-schema contract as WebLLM.
 */
export class ChromeAiIntentEngine implements IntentEngine {
  readonly id = 'chrome-ai' as const;
  private base: ChromeLanguageModelSession | null = null;
  private readonly schema: object;

  constructor(
    private readonly concepts: Concept[],
    private readonly caps: Capabilities,
    private readonly report: ProgressReporter,
  ) {
    this.schema = buildSchema(concepts);
  }

  async initialize(): Promise<void> {
    const lm = chromeLanguageModel();
    if (!lm || this.caps.chromeAi === 'unavailable') {
      throw new EngineUnavailableError('Chrome built-in AI (Prompt API) is not available in this browser');
    }
    this.report({ status: this.caps.chromeAi === 'available' ? 'loading' : 'downloading', progress: 0, device: 'browser', model: 'Gemini Nano', detail: 'Starting Gemini Nano…' });
    this.base = await lm.create({
      initialPrompts: [{ role: 'system', content: buildSystemPrompt(this.concepts) }],
      expectedInputs: LANG,
      expectedOutputs: LANG,
      monitor: (m) =>
        m.addEventListener('downloadprogress', (e) => {
          const loaded = (e as Event & { loaded?: number }).loaded ?? 0;
          this.report({ status: 'downloading', progress: loaded, detail: `Chrome is downloading Gemini Nano · ${(loaded * 100).toFixed(0)}%` });
        }),
    });
    this.report({ status: 'ready', progress: 1, detail: 'Ready · Gemini Nano (built into Chrome)' });
  }

  async parseConcern(text: string, signal?: AbortSignal): Promise<IntentResult> {
    if (!this.base) throw new Error('Chrome AI is not ready');
    const t0 = performance.now();
    // A fresh clone per query keeps earlier questions out of the context window.
    const session = this.base.clone ? await this.base.clone(signal ? { signal } : {}) : this.base;
    try {
      const raw = await session.prompt(text, { responseConstraint: this.schema, ...(signal ? { signal } : {}) });
      const answer = parseLlmAnswer(raw, this.concepts);
      return {
        matches: answer ? answerToMatches(answer, this.concepts, 'chrome-ai') : [],
        latencyMs: performance.now() - t0,
        note: answer ? `json: ${JSON.stringify(answer)}` : `unparseable output: ${raw.slice(0, 60)}`,
        ...(answer ? { safety: { emergency: answer.urgent ? 0.75 : 0, selfHarm: 0, source: 'Gemini Nano' } } : {}),
      };
    } finally {
      if (session !== this.base) session.destroy();
    }
  }

  dispose() {
    this.base?.destroy();
    this.base = null;
  }
}
