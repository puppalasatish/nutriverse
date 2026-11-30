import type { AiSnapshot } from '../ai/aiRuntime.ts';
import type { DataIndex } from '../data/dataIndex.ts';
import type { EvidenceLevel } from '../data/schema.ts';
import type { RankResult } from '../ranking/rankFoods.ts';
import type { EntityKind, EntityMatch, MatchVia, ResolvedIntent, SearchMode } from '../search/types.ts';

export const VIA_LABEL: Record<MatchVia, string> = {
  selected: 'Selected by you',
  exact: 'Dictionary',
  joined: 'Dictionary',
  fuzzy: 'Typo fix',
  semantic: 'Semantic AI',
  llm: 'Browser LLM',
  'chrome-ai': 'Gemini Nano',
  jev: 'Jev',
};

export const KIND_LABEL: Record<EntityKind, string> = {
  concern: 'Goal',
  nutrient: 'Nutrient',
  food: 'Food',
  signal: 'Body signal',
  limit: 'Limit',
};

export const MODE_LABEL: Record<SearchMode, string> = {
  concern: 'Wellness goal',
  nutrient: 'Nutrient explorer',
  food: 'Food neighbours',
  signal: 'Body signal',
  limit: 'Worth limiting',
  none: 'Not sure yet',
};

export const EVIDENCE_LABEL: Record<EvidenceLevel, { label: string; hint: string }> = {
  guideline: { label: 'Guideline', hint: 'Public-health guidance (ICMR-NIN, WHO, NHS, NIH) supports this link.' },
  'nutrient-basis': { label: 'Nutrient basis', hint: 'A documented source of a nutrient with a known role.' },
  emerging: { label: 'Emerging', hint: 'Small or early studies only.' },
  traditional: { label: 'Traditional', hint: 'Common household practice; little clinical evidence.' },
};

export function entityName(index: DataIndex, kind: EntityKind, id: string): string {
  switch (kind) {
    case 'concern':
      return index.concerns.get(id)?.name ?? id;
    case 'nutrient':
      return index.nutrients.get(id)?.name ?? id;
    case 'food':
      return index.foods.get(id)?.name ?? id;
    case 'signal':
      return index.signals.get(id)?.title ?? id;
    case 'limit':
      return index.limits.get(id)?.name ?? id;
  }
}

const joinNames = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** The central label above the universe, e.g. "Foods that may support better sleep". */
export function resultTitle(index: DataIndex, intent: ResolvedIntent): string {
  switch (intent.mode) {
    case 'concern': {
      if (intent.concernIds.length === 1) return index.concerns.get(intent.concernIds[0]!)?.headline ?? 'Foods that may help';
      return `Foods that may support ${joinNames(intent.concernIds.map((id) => (index.concerns.get(id)?.name ?? id).toLowerCase()))}`;
    }
    case 'nutrient':
      return `Foods with ${joinNames(intent.nutrientIds.map((id) => index.nutrients.get(id)?.name ?? id))}`;
    case 'food': {
      const f = index.foods.get(intent.foodIds[0] ?? '');
      return f ? `Foods that pair well with ${f.name}` : 'Related foods';
    }
    case 'signal': {
      const s = index.signals.get(intent.signalIds[0] ?? '');
      return s ? `Foods often suggested for “${s.title.toLowerCase()}”` : 'Foods for this sign';
    }
    case 'limit': {
      const l = index.limits.get(intent.limitIds[0] ?? '');
      return l ? `${l.name}: worth limiting` : 'Worth limiting';
    }
    case 'none':
      return 'Let’s find the right words';
  }
}

export function resultSummary(result: RankResult): string {
  const n = result.foods.length;
  const hidden = result.filteredOut ? ` · ${result.filteredOut} excluded by filters or safety rules` : '';
  return `${n} food${n === 1 ? '' : 's'}${hidden}`;
}

/** Foods to glow in the idle sky while the user types (cheap, dictionary-only). */
export function previewFoodIds(index: DataIndex, matches: EntityMatch[]): string[] {
  const out: string[] = [];
  const add = (ids: string[]) => {
    for (const id of ids) if (!out.includes(id) && index.foods.get(id)?.image) out.push(id);
  };
  for (const m of matches) {
    if (m.kind === 'food') add([m.id]);
    if (m.kind === 'concern') add((index.relsByConcern.get(m.id) ?? []).slice(0, 5).map((r) => r.foodId));
    if (m.kind === 'nutrient') add((index.nutrients.get(m.id)?.foodIds ?? []).slice(0, 5));
    if (m.kind === 'signal') add((index.signals.get(m.id)?.foodIds ?? []).slice(0, 5));
  }
  return out.slice(0, 6);
}

const LOADING = ['queued', 'downloading', 'loading', 'indexing'];
const SHORT_ENGINE = { embeddings: 'Semantic', webllm: 'LLM', 'chrome-ai': 'Nano', jev: 'Jev' } as const;
const LONG_ENGINE = { embeddings: 'Semantic model', webllm: 'Browser LLM', 'chrome-ai': 'Gemini Nano', jev: 'Jev' } as const;

/** Summarises the understanding stack for the top-bar badge: "On-device AI · Semantic + LLM". */
export function aiBadge(ai: AiSnapshot): { text: string; tone: 'ready' | 'busy' | 'basic' | 'cloud'; progress: number | null } {
  const e = ai.engines;
  if (!ai.booted) return { text: 'Preparing local intelligence…', tone: 'busy', progress: null };
  const loading = (['webllm', 'embeddings', 'chrome-ai', 'jev'] as const).find((id) => LOADING.includes(e[id].status));
  if (loading) {
    const p = e[loading].progress;
    return { text: `Loading ${LONG_ENGINE[loading]}${p !== null && p > 0 ? ` ${Math.round(p * 100)}%` : '…'}`, tone: 'busy', progress: p };
  }
  const ready = (['embeddings', 'webllm', 'chrome-ai', 'jev'] as const).filter((id) => e[id].status === 'ready');
  if (!ready.length) return { text: 'Dictionary mode · offline-ready', tone: 'basic', progress: null };
  const names = ready.map((id) => SHORT_ENGINE[id]);
  return { text: `${ai.processing === 'hybrid' ? 'Hybrid AI' : 'On-device AI'} · ${names.join(' + ')}`, tone: ai.processing === 'hybrid' ? 'cloud' : 'ready', progress: null };
}

/** Spec chip order. */
export const CHIP_CONCERNS: { id: string; label: string }[] = [
  { id: 'better-sleep', label: 'Better Sleep' },
  { id: 'immunity', label: 'Immunity' },
  { id: 'digestion', label: 'Digestion' },
  { id: 'energy', label: 'Energy' },
  { id: 'focus', label: 'Focus' },
  { id: 'constipation', label: 'Constipation' },
  { id: 'hydration', label: 'Hydration' },
  { id: 'workout-recovery', label: 'Recovery' },
];

/** Queries that show off what the understanding layer can do. */
export const EXAMPLE_QUERIES: { text: string; shows: string; needsAi?: true }[] = [
  { text: 'I want better immunity and energy', shows: 'two goals at once' },
  { text: 'mind won’t switch off at bedtime', shows: 'meaning, not keywords', needsAi: true },
  { text: 'neend nahi aati', shows: 'Hinglish' },
  { text: 'foods rich in iron', shows: 'nutrient explorer' },
  { text: 'what goes well with spinach', shows: 'food neighbours' },
  { text: 'hair fall and tiredness', shows: 'body signals' },
  { text: 'imunity', shows: 'typo fixing' },
];
