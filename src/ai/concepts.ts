import type { Dataset } from '../data/schema.ts';
import type { EntityKind } from '../search/types.ts';

/** A concept the AI engines may choose — always an id from the curated dataset. */
export interface Concept {
  key: string; // `${kind}:${id}`
  kind: Extract<EntityKind, 'concern' | 'nutrient' | 'signal'>;
  id: string;
  label: string;
  /** Short description for LLM prompts. */
  hint: string;
  /** Example phrasings embedded for semantic search. */
  texts: string[];
}

const ascii = (s: string) => /^[\x20-\x7e]+$/.test(s);

/**
 * How people describe a concern in their own words. Embedded only — the dictionary
 * never sees these, so matching them is genuine semantic understanding.
 */
const EXPERIENCES: Record<string, string[]> = {
  'better-sleep': ['my mind keeps racing in bed', 'lying awake for hours', 'unable to unwind before bed', 'tossing and turning all night'],
  'stress-mood': ['feeling overwhelmed', 'on edge all the time', 'mood swings and irritability'],
  energy: ['running on empty', 'dragging myself through the day', 'no stamina left'],
  focus: ['mind keeps wandering', 'hard to concentrate at work'],
  'bloating-gas': ['tummy feels tight and puffy', 'stomach swells after food'],
  constipation: ['not going to the toilet regularly', 'stools are hard'],
};

export function buildConcepts(data: Dataset): Concept[] {
  const out: Concept[] = [];
  for (const c of data.concerns) {
    const aliases = c.aliases.filter(ascii);
    out.push({
      key: `concern:${c.id}`,
      kind: 'concern',
      id: c.id,
      label: c.name,
      hint: `${c.name}: ${aliases.slice(0, 4).join(', ')}`,
      texts: [...new Set([c.name, c.headline, ...aliases, ...(EXPERIENCES[c.id] ?? []), `foods for ${c.name.toLowerCase()}`])],
    });
  }
  for (const n of data.nutrients) {
    out.push({
      key: `nutrient:${n.id}`,
      kind: 'nutrient',
      id: n.id,
      label: n.name,
      hint: `${n.name} (nutrient)`,
      texts: [...new Set([n.name, `foods rich in ${n.name}`, `${n.name} rich foods`, ...n.aliases.filter(ascii)])],
    });
  }
  for (const s of data.signals) {
    out.push({
      key: `signal:${s.id}`,
      kind: 'signal',
      id: s.id,
      label: s.title,
      hint: `${s.title}: ${s.signs.slice(0, 3).join(', ')}`,
      texts: [...new Set([...s.phrases.filter(ascii), ...s.signs.filter(ascii).slice(0, 4)])],
    });
  }
  return out;
}

/** Stable short hash so cached vectors are invalidated when the catalogue changes. */
export function hashConcepts(concepts: Concept[]): string {
  let h = 2166136261;
  for (const c of concepts) {
    for (const t of [c.key, ...c.texts]) {
      for (let i = 0; i < t.length; i++) {
        h ^= t.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
    }
  }
  return (h >>> 0).toString(36);
}
