import type { Lexicon } from '../../search/lexicon.ts';
import { parseQuery } from '../../search/parseQuery.ts';
import type { IntentEngine, IntentResult } from '../types.ts';

/** Always-available deterministic engine: alias dictionary + joined words + typo correction. */
export class FallbackIntentEngine implements IntentEngine {
  readonly id = 'lexical' as const;
  constructor(private readonly lexicon: Lexicon) {}

  async initialize(): Promise<void> {}

  async parseConcern(text: string): Promise<IntentResult> {
    const t0 = performance.now();
    const parsed = parseQuery(text, this.lexicon);
    return {
      matches: parsed.matches,
      latencyMs: performance.now() - t0,
      note: parsed.matches.length ? `coverage ${(parsed.coverage * 100).toFixed(0)}%` : 'no dictionary match',
    };
  }
}
