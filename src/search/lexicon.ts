import type { Dataset } from '../data/schema.ts';
import { normalize, stem, STOPWORDS, tokenize } from './normalize.ts';
import type { EntityKind } from './types.ts';

export interface LexEntry {
  kind: EntityKind;
  id: string;
  /** Normalised phrase, as typed by a person. */
  phrase: string;
  /** Display label for suggestions. */
  label: string;
  /** 1 = canonical name, lower = alias. */
  weight: number;
}

export interface Lexicon {
  /** Stemmed tokens joined with a space. */
  exact: Map<string, LexEntry[]>;
  /** Stemmed tokens joined without spaces: "head ache" ≈ "headache". */
  compact: Map<string, LexEntry[]>;
  /** Stemmed single words, the fuzzy-correction vocabulary. */
  vocab: Set<string>;
  maxTokens: number;
  entries: LexEntry[];
}

/** Same-span tie-break: a literal food or nutrient name beats a looser alias. */
export const KIND_PRIORITY: Record<EntityKind, number> = { food: 5, nutrient: 4, concern: 3, signal: 2, limit: 1 };

/**
 * Unambiguous query for a body signal. A bare title such as "Vitamin B12"
 * would resolve to the nutrient, so signal buttons submit this instead.
 */
export function signalQuery(s: { kind: 'low' | 'excess'; title: string }): string {
  return s.kind === 'low' ? `signs of low ${s.title}` : `signs of ${s.title.toLowerCase()}`;
}

export const phraseKey = (tokens: string[]) => tokens.map(stem).join(' ');
export const compactKey = (tokens: string[]) => stem(tokens.join(''));

export function buildLexicon(data: Dataset): Lexicon {
  const entries: LexEntry[] = [];
  const add = (kind: EntityKind, id: string, label: string, texts: (string | null | undefined)[], weight: number) => {
    for (const t of texts) {
      if (!t) continue;
      const phrase = normalize(t);
      if (phrase) entries.push({ kind, id, phrase, label, weight });
    }
  };

  for (const c of data.concerns) {
    add('concern', c.id, c.name, [c.name, c.id.replace(/-/g, ' ')], 1);
    add('concern', c.id, c.name, c.aliases, 0.95);
  }
  for (const n of data.nutrients) {
    add('nutrient', n.id, n.name, [n.name, n.shortName], 1);
    add('nutrient', n.id, n.name, n.aliases, 0.95);
  }
  for (const f of data.foods) {
    add('food', f.id, f.name, [f.name], 1);
    add('food', f.id, f.name, [...f.localNames, ...f.alternateNames], 0.95);
  }
  for (const s of data.signals) {
    add('signal', s.id, s.title, [signalQuery(s)], 1);
    add('signal', s.id, s.title, s.phrases, 0.9);
  }
  for (const l of data.limits) add('limit', l.id, l.name, [l.name, ...l.aliases], 0.9);

  const exact = new Map<string, LexEntry[]>();
  const compact = new Map<string, LexEntry[]>();
  const vocab = new Set<string>();
  let maxTokens = 1;
  const push = (map: Map<string, LexEntry[]>, key: string, e: LexEntry) => {
    const list = map.get(key);
    if (!list) map.set(key, [e]);
    else if (!list.some((x) => x.kind === e.kind && x.id === e.id)) list.push(e);
  };
  for (const e of entries) {
    const tokens = tokenize(e.phrase);
    maxTokens = Math.max(maxTokens, tokens.length);
    push(exact, phraseKey(tokens), e);
    if (tokens.length <= 3) push(compact, compactKey(tokens), e);
    for (const t of tokens) if (!STOPWORDS.has(t) && t.length >= 4) vocab.add(stem(t));
  }
  return { exact, compact, vocab, maxTokens, entries };
}

export interface Suggestion {
  kind: EntityKind;
  id: string;
  label: string;
  /** The phrase that matched what was typed, when it differs from the label. */
  hint: string | null;
}

/** Typeahead: entities whose name or alias starts with (or contains a word starting with) the text. */
export function suggest(lexicon: Lexicon, text: string, limit = 7, kinds?: EntityKind[]): Suggestion[] {
  const q = normalize(text);
  if (q.length < 2) return [];
  const scored = new Map<string, { s: Suggestion; score: number }>();
  for (const e of lexicon.entries) {
    if (kinds && !kinds.includes(e.kind)) continue;
    let score = 0;
    if (e.phrase === q) score = 3;
    else if (e.phrase.startsWith(q)) score = 2;
    else if (e.phrase.includes(` ${q}`)) score = 1;
    if (!score) continue;
    score += e.weight * 0.5 + KIND_PRIORITY[e.kind] * 0.01 - e.phrase.length * 0.001;
    const key = `${e.kind}:${e.id}`;
    const prev = scored.get(key);
    if (!prev || prev.score < score) {
      const hint = normalize(e.label) === e.phrase ? null : e.phrase;
      scored.set(key, { s: { kind: e.kind, id: e.id, label: e.label, hint }, score });
    }
  }
  return [...scored.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.s);
}
