import type { EntityMatch, MatchVia } from '../../search/types.ts';
import type { Concept } from '../concepts.ts';

/** Shared prompt + JSON-schema contract for the on-device LLMs (WebLLM, Chrome built-in AI). */
export interface LlmAnswer {
  topics: string[];
  nutrients: string[];
  urgent: boolean;
}

export function buildSystemPrompt(concepts: Concept[]): string {
  // Keep the entire allow-list in the small browser models' context; aliases
  // already participate in the lexical and embedding engines.
  const topics = concepts.filter((c) => c.kind === 'concern').map((c) => `${c.id} = ${c.label}`);
  const nutrients = concepts.filter((c) => c.kind === 'nutrient').map((c) => c.id);
  return [
    'You classify a message typed into an Indian food and everyday-wellness search box.',
    'Pick up to 3 topic ids that match what the person is asking about, most relevant first.',
    'Pick nutrient ids only when the person asks which foods contain a nutrient.',
    'Set urgent to true only if the message describes symptoms that may need urgent medical care.',
    'Use only ids from the lists. Reply with JSON only.',
    '',
    'TOPICS:',
    ...topics,
    '',
    `NUTRIENTS: ${nutrients.join(', ')}`,
  ].join('\n');
}

export function buildSchema(concepts: Concept[]) {
  return {
    type: 'object',
    properties: {
      topics: {
        type: 'array',
        items: { type: 'string', enum: concepts.filter((c) => c.kind === 'concern').map((c) => c.id) },
        maxItems: 3,
      },
      nutrients: {
        type: 'array',
        items: { type: 'string', enum: concepts.filter((c) => c.kind === 'nutrient').map((c) => c.id) },
        maxItems: 2,
      },
      urgent: { type: 'boolean' },
    },
    required: ['topics', 'nutrients', 'urgent'],
    additionalProperties: false,
  } as const;
}

/** Parses model output defensively: unknown ids are dropped, never trusted. */
export function parseLlmAnswer(raw: string, concepts: Concept[]): LlmAnswer | null {
  const json = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1);
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  const known = (kind: Concept['kind']) => new Set(concepts.filter((c) => c.kind === kind).map((c) => c.id));
  const pick = (v: unknown, allowed: Set<string>, max: number) =>
    Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && allowed.has(x)))].slice(0, max) : [];
  return {
    topics: pick(obj.topics, known('concern'), 3),
    nutrients: pick(obj.nutrients, known('nutrient'), 2),
    urgent: obj.urgent === true,
  };
}

export function answerToMatches(answer: LlmAnswer, concepts: Concept[], via: MatchVia): EntityMatch[] {
  const label = (kind: string, id: string) => concepts.find((c) => c.kind === kind && c.id === id)?.label ?? id;
  return [
    ...answer.topics.map((id, i) => ({ kind: 'concern' as const, id, score: 0.82 - i * 0.07, phrase: label('concern', id), via })),
    ...answer.nutrients.map((id, i) => ({ kind: 'nutrient' as const, id, score: 0.8 - i * 0.07, phrase: label('nutrient', id), via })),
  ];
}
