import type { TokenCorrection } from './fuzzy.ts';

export type EntityKind = 'concern' | 'nutrient' | 'food' | 'signal' | 'limit';

/** How a match was found — shown in the AI inspector. */
export type MatchVia = 'selected' | 'exact' | 'joined' | 'fuzzy' | 'semantic' | 'llm' | 'chrome-ai' | 'jev';

/** Explicit catalogue choices from the guided-search controls. */
export interface GuidedSelection {
  concernIds: string[];
  nutrientIds: string[];
  /** Free text the user typed into the pickers. Safety screens this, never the generated label query. */
  typedText?: string;
}

export interface EntityMatch {
  kind: EntityKind;
  id: string;
  /** 0–1 confidence. */
  score: number;
  /** The query text that produced the match (or the model label). */
  phrase: string;
  via: MatchVia;
}

export interface ParsedQuery {
  raw: string;
  normalized: string;
  matches: EntityMatch[];
  corrections: TokenCorrection[];
  /** Share of meaningful query words explained by matches (0–1). */
  coverage: number;
  /** "foods for iron", "vitamin c rich foods"… */
  nutrientFocus: boolean;
}

export type SearchMode = 'concern' | 'nutrient' | 'food' | 'signal' | 'limit' | 'none';

export interface ResolvedIntent {
  mode: SearchMode;
  /** Explicit goal + nutrient selections require a documented match to at least one selected nutrient. */
  requireNutrientMatch?: boolean;
  concernIds: string[];
  nutrientIds: string[];
  foodIds: string[];
  signalIds: string[];
  limitIds: string[];
  confidence: number;
}
