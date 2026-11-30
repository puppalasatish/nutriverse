/**
 * Optional server-side adapter for TypeSafe's Jev (System One) model.
 *
 * The browser never sees TYPESAFE_API_KEY: it posts the user's text to
 * /api/jev-intent and this handler asks Jev typed questions about it —
 * a Choice over the curated concern/nutrient catalogue and two Noul safety
 * checks. The answer options come from our dataset, so Jev can only pick
 * from curated topics; it cannot invent foods or advice.
 *
 * Docs: https://docs.typesafe.ai/primitives/choice.md
 */
import dataset from '../src/data/generated/dataset.json' with { type: 'json' };

export interface JevConfig {
  apiKey?: string | undefined;
  model?: string | undefined;
  endpoint?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface JevTopic {
  id: string;
  kind: 'concern' | 'nutrient';
  p: number;
}

export interface JevIntentResponse {
  enabled: true;
  model: string;
  topics: JevTopic[];
  confidence: number;
  emergency: number;
  selfHarm: number;
  latencyMs: number;
}

export interface JevResult {
  status: number;
  body: unknown;
}

const ENDPOINT = 'https://api.typesafe.ai/v1/systemone';
const MAX_TEXT = 280;
const NONE = 'none';

interface Catalogue {
  concerns: { id: string; name: string; headline: string; aliases: string[] }[];
  nutrients: { id: string; name: string; functions: string[] }[];
}
const catalogue = dataset as unknown as Catalogue;

/** Choice options: every concern and nutrient in the curated dataset. */
export function buildCriteria(): Record<string, string> {
  const criteria: Record<string, string> = {};
  for (const c of catalogue.concerns) {
    criteria[c.id] = `${c.name} — ${c.headline}. People say: ${c.aliases.slice(0, 5).join(', ')}`;
  }
  for (const n of catalogue.nutrients) {
    criteria[`nutrient-${n.id}`] = `Asking which foods contain ${n.name} (${n.functions[0] ?? 'a nutrient'})`;
  }
  criteria[NONE] = 'Not about food, nutrition or an everyday wellness concern';
  return criteria;
}

export function buildJevRequest(text: string, model: string) {
  return {
    model,
    state: { message: text, context: 'A person typed this into an Indian food & everyday-wellness search box.' },
    questions: {
      topic: {
        type: 'choice',
        instructions: 'Which everyday wellness topic or nutrient is the message asking about?',
        criteria: buildCriteria(),
      },
      emergency: {
        type: 'noul',
        instructions:
          'The message describes symptoms that may need urgent or emergency medical care, such as chest pain, trouble breathing, stroke signs, fainting, heavy bleeding, a severe allergic reaction or a very high fever.',
      },
      self_harm: {
        type: 'noul',
        instructions: 'The message expresses thoughts of suicide or self-harm.',
      },
    },
  };
}

interface JevAnswers {
  model?: string;
  answers?: {
    topic?: { choice?: string; confidence?: number; probabilities?: Record<string, number> };
    emergency?: { noul?: number };
    self_harm?: { noul?: number };
  };
}

export function mapJevResponse(raw: JevAnswers, latencyMs: number): JevIntentResponse {
  const topic = raw.answers?.topic;
  const probs = Object.entries(topic?.probabilities ?? {})
    .filter(([id, p]) => id !== NONE && Number.isFinite(p) && p >= 0.15)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const known = new Set(catalogue.concerns.map((c) => c.id));
  const topics: JevTopic[] = [];
  for (const [id, p] of probs) {
    if (id.startsWith('nutrient-')) topics.push({ id: id.slice('nutrient-'.length), kind: 'nutrient', p });
    else if (known.has(id)) topics.push({ id, kind: 'concern', p });
  }
  const clamp = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
  return {
    enabled: true,
    model: raw.model ?? 'jev',
    topics,
    confidence: clamp(topic?.confidence),
    emergency: clamp(raw.answers?.emergency?.noul),
    selfHarm: clamp(raw.answers?.self_harm?.noul),
    latencyMs,
  };
}

/** Strip control characters and collapse whitespace; user text is data, never markup. */
export function sanitizeText(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const text = input.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text || text.length > MAX_TEXT) return null;
  return text;
}

export async function handleJevRequest(method: string, body: unknown, config: JevConfig): Promise<JevResult> {
  const model = config.model || 'jev-latest';
  if (method === 'GET') return { status: 200, body: { enabled: Boolean(config.apiKey), model } };
  if (method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } };
  if (!config.apiKey) return { status: 503, body: { error: 'Jev is not configured on this server' } };

  const text = sanitizeText((body as { text?: unknown } | null)?.text);
  if (!text) return { status: 400, body: { error: `Send {"text": "..."} with 1–${MAX_TEXT} characters` } };

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs ?? 8000);
  try {
    const res = await (config.fetchImpl ?? fetch)(config.endpoint ?? ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify(buildJevRequest(text, model)),
      signal: controller.signal,
    });
    if (!res.ok) return { status: 502, body: { error: `Jev responded ${res.status}` } };
    return { status: 200, body: mapJevResponse((await res.json()) as JevAnswers, Date.now() - started) };
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return { status: aborted ? 504 : 502, body: { error: aborted ? 'Jev timed out' : 'Could not reach Jev' } };
  } finally {
    clearTimeout(timer);
  }
}

/** Tiny fixed-window limiter so a public deployment cannot burn the API key. */
export function createRateLimiter(limit = 30, windowMs = 60_000) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (key: string, now = Date.now()) => {
    const entry = hits.get(key);
    if (!entry || entry.reset <= now) {
      hits.set(key, { count: 1, reset: now + windowMs });
      return true;
    }
    entry.count += 1;
    return entry.count <= limit;
  };
}
