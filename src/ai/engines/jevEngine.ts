import type { EntityMatch } from '../../search/types.ts';
import type { Concept } from '../concepts.ts';
import { EngineUnavailableError, type IntentEngine, type IntentResult, type ProgressReporter } from '../types.ts';

/** Mirrors server/jev.ts `JevIntentResponse` (kept separate so no server code ships to the browser). */
interface JevIntentResponse {
  enabled: true;
  model: string;
  topics: { id: string; kind: 'concern' | 'nutrient'; p: number }[];
  confidence: number;
  emergency: number;
  selfHarm: number;
  latencyMs: number;
}

export const JEV_ENDPOINT = 'api/jev-intent';

const isResponse = (v: unknown): v is JevIntentResponse =>
  !!v && typeof v === 'object' && Array.isArray((v as JevIntentResponse).topics) && typeof (v as JevIntentResponse).confidence === 'number';

/** Asks the deployment whether a Jev key is configured. Never throws. */
export async function probeJev(fetchImpl: typeof fetch = fetch): Promise<{ enabled: boolean; model: string | null }> {
  try {
    const res = await fetchImpl(JEV_ENDPOINT, { headers: { Accept: 'application/json' } });
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) return { enabled: false, model: null };
    const body = (await res.json()) as { enabled?: unknown; model?: unknown };
    return { enabled: body.enabled === true, model: typeof body.model === 'string' ? body.model : null };
  } catch {
    return { enabled: false, model: null };
  }
}

/**
 * TypeSafe Jev (System One) — calibrated typed answers from a server-side
 * proxy. Jev chooses among our curated topic ids and returns probabilities
 * plus Noul (yes/no) safety signals. Opt-in: this is the only engine that
 * sends text off the device, and the UI says so.
 */
export class JevIntentEngine implements IntentEngine {
  readonly id = 'jev' as const;
  private model = 'jev';

  constructor(
    private readonly concepts: Concept[],
    private readonly report: ProgressReporter,
    private readonly fetchImpl: typeof fetch = (...args) => fetch(...args),
  ) {}

  async initialize(): Promise<void> {
    this.report({ status: 'loading', progress: null, device: 'cloud', detail: 'Checking the Jev proxy…' });
    const probe = await probeJev(this.fetchImpl);
    if (!probe.enabled) throw new EngineUnavailableError('Jev is not configured on this deployment (set TYPESAFE_API_KEY on the server)');
    this.model = probe.model ?? 'jev';
    this.report({ status: 'ready', progress: 1, model: this.model, detail: `Ready · ${this.model} via server proxy` });
  }

  async parseConcern(text: string, signal?: AbortSignal): Promise<IntentResult> {
    const t0 = performance.now();
    const res = await this.fetchImpl(JEV_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text.slice(0, 280) }),
      ...(signal ? { signal } : {}),
    });
    if (!res.ok) throw new Error(`Jev proxy responded ${res.status}`);
    const body: unknown = await res.json();
    if (!isResponse(body)) throw new Error('Unexpected Jev response');

    const label = (kind: string, id: string) => this.concepts.find((c) => c.kind === kind && c.id === id)?.label;
    const matches: EntityMatch[] = body.topics.flatMap((t) => {
      const name = label(t.kind, t.id);
      if (!name) return [];
      // Calibrated probability, tempered by the overall answer confidence.
      const score = Math.min(0.95, t.p * (0.6 + 0.4 * body.confidence) + 0.15);
      return [{ kind: t.kind, id: t.id, score, phrase: name, via: 'jev' as const }];
    });
    return {
      matches,
      latencyMs: performance.now() - t0,
      note: `${body.model}: ${body.topics.map((t) => `${t.id} ${(t.p * 100).toFixed(0)}%`).join(', ') || 'none'} · conf ${(body.confidence * 100).toFixed(0)}% · emergency ${(body.emergency * 100).toFixed(0)}%`,
      safety: { emergency: body.emergency, selfHarm: body.selfHarm, source: 'Jev' },
    };
  }
}
