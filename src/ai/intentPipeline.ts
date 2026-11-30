import { classifySafety, withAiAdvisory, type AiSafetySignal, type SafetyResult } from '../safety/classifySafety.ts';
import type { Lexicon } from '../search/lexicon.ts';
import { correctedText, parseQuery, resolveIntent } from '../search/parseQuery.ts';
import type { EntityMatch, GuidedSelection, ParsedQuery, ResolvedIntent } from '../search/types.ts';
import { abortable, type EngineId, type IntentEngine } from './types.ts';

/** Per-engine budget: a slow model never holds up the results. */
export const ENGINE_TIMEOUT_MS: Record<EngineId, number> = {
  lexical: 200,
  embeddings: 1500,
  webllm: 8000,
  'chrome-ai': 6000,
  jev: 3000,
};

export type TraceStatus = 'used' | 'agreed' | 'skipped' | 'timeout' | 'error' | 'empty';

export interface EngineTrace {
  engine: EngineId;
  status: TraceStatus;
  latencyMs: number | null;
  note: string;
  matches: EntityMatch[];
}

export interface Analysis {
  query: string;
  safety: SafetyResult;
  parsed: ParsedQuery;
  /** The final, merged matches the ranking used. */
  matches: EntityMatch[];
  intent: ResolvedIntent;
  corrected: string | null;
  trace: { totalMs: number; fastPath: boolean; engines: EngineTrace[] };
}

export interface PipelineContext {
  lexicon: Lexicon;
  engines: IntentEngine[];
  /** Exact, user-selected catalogue IDs; when present no model inference is needed. */
  selection?: GuidedSelection;
  signal?: AbortSignal;
  /** Called with each engine's latency (for the status panel). */
  onLatency?: (id: EngineId, ms: number) => void;
}

const key = (m: EntityMatch) => `${m.kind}:${m.id}`;

/** AI matches below this are too weak to add on their own. */
const AI_MIN_SCORE = 0.6;
const AGREEMENT_BONUS = 0.04;

/**
 * Combines dictionary and AI matches. The dictionary wins ties (it is exact);
 * AI engines fill gaps, and agreement between independent engines raises
 * confidence. Foods and limits only ever come from the dictionary.
 */
export function mergeMatches(lexical: EntityMatch[], ai: EntityMatch[][], coverage: number): EntityMatch[] {
  const merged = new Map<string, EntityMatch>();
  for (const m of lexical) merged.set(key(m), m);
  const votes = new Map<string, number>();
  for (const list of ai) {
    for (const m of list) {
      if (m.kind === 'food' || m.kind === 'limit') continue;
      const k = key(m);
      votes.set(k, (votes.get(k) ?? 0) + 1);
      const prev = merged.get(k);
      if (prev) {
        if (prev.via !== 'exact' && prev.via !== 'joined' && m.score > prev.score) merged.set(k, { ...m });
        continue;
      }
      // When the dictionary understood the whole query, AI may only add strong, extra concepts.
      const floor = coverage >= 1 ? 0.8 : AI_MIN_SCORE;
      if (m.score >= floor) merged.set(k, { ...m });
    }
  }
  for (const [k, n] of votes) {
    const m = merged.get(k);
    if (m && n > 1) merged.set(k, { ...m, score: Math.min(0.97, m.score + AGREEMENT_BONUS * (n - 1)) });
  }
  return [...merged.values()].sort((a, b) => b.score - a.score);
}

function strongestSignal(signals: AiSafetySignal[]): AiSafetySignal | null {
  if (!signals.length) return null;
  return signals.reduce((a, b) => (Math.max(b.emergency, b.selfHarm) > Math.max(a.emergency, a.selfHarm) ? b : a));
}

const abortError = () => new DOMException('Aborted', 'AbortError');

/**
 * The full understanding pipeline:
 * 1. deterministic red-flag screen (never waits for AI)
 * 2. dictionary parse — instant, offline
 * 3. ready AI engines in parallel, each with a time budget
 * 4. merge → resolved intent (ranking happens in the UI so filters stay live)
 */
export async function analyze(query: string, ctx: PipelineContext): Promise<Analysis> {
  const t0 = performance.now();
  // A guided query is built from catalogue labels ("Diabetes & blood sugar; Low-carb days"), so screening it
  // as symptom text only produces false alarms. Screen just what the user actually typed.
  const safety = classifySafety(ctx.selection ? (ctx.selection.typedText ?? '') : query);
  const parsedText = parseQuery(query, ctx.lexicon);
  const selectedMatches: EntityMatch[] | null = ctx.selection
    ? [
        ...ctx.selection.concernIds.map((id) => ({ kind: 'concern' as const, id, score: 1, phrase: id.replace(/-/g, ' '), via: 'selected' as const })),
        ...ctx.selection.nutrientIds.map((id) => ({ kind: 'nutrient' as const, id, score: 1, phrase: id.replace(/-/g, ' '), via: 'selected' as const })),
      ]
    : null;
  const parsed: ParsedQuery = selectedMatches
    ? { ...parsedText, matches: selectedMatches, corrections: [], coverage: 1, nutrientFocus: false }
    : parsedText;
  const corrected = correctedText(parsed);
  const lexicalTrace: EngineTrace = {
    engine: 'lexical',
    status: parsed.matches.length ? 'used' : 'empty',
    latencyMs: performance.now() - t0,
    note: selectedMatches
      ? 'exact catalogue selections · deterministic'
      : parsed.matches.length
        ? `coverage ${(parsed.coverage * 100).toFixed(0)}%${corrected ? ` · corrected → "${corrected}"` : ''}`
        : 'no dictionary match',
    matches: parsed.matches,
  };

  if (safety.blocksFoods) {
    const intent = resolveIntent([], false);
    return { query, safety, parsed, matches: [], intent, corrected, trace: { totalMs: performance.now() - t0, fastPath: true, engines: [lexicalTrace] } };
  }

  const fastPath = Boolean(selectedMatches) || (parsed.coverage >= 1 && parsed.matches.length > 0);
  const aiEngines = selectedMatches ? [] : ctx.engines.filter((e) => e.id !== 'lexical');
  const traces: EngineTrace[] = [lexicalTrace];
  const aiMatches: EntityMatch[][] = [];
  const signals: AiSafetySignal[] = [];

  await Promise.all(
    aiEngines.map(async (engine) => {
      // Embeddings are cheap, so they always run (and show their view in the inspector).
      // Language models are only consulted when the dictionary did not understand everything.
      if (fastPath && engine.id !== 'embeddings') {
        traces.push({ engine: engine.id, status: 'skipped', latencyMs: null, note: 'dictionary understood every word', matches: [] });
        return;
      }
      const started = performance.now();
      try {
        const res = await abortable(engine.parseConcern(query, ctx.signal), ctx.signal, ENGINE_TIMEOUT_MS[engine.id]);
        ctx.onLatency?.(engine.id, res.latencyMs);
        aiMatches.push(res.matches);
        if (res.safety) signals.push(res.safety);
        const lexKeys = new Set(parsed.matches.map(key));
        const status: TraceStatus = !res.matches.length ? 'empty' : res.matches.every((m) => lexKeys.has(key(m))) ? 'agreed' : 'used';
        traces.push({ engine: engine.id, status, latencyMs: res.latencyMs, note: res.note, matches: res.matches });
      } catch (err) {
        if (ctx.signal?.aborted) return;
        const timeout = err instanceof DOMException && err.name === 'TimeoutError';
        traces.push({
          engine: engine.id,
          status: timeout ? 'timeout' : 'error',
          latencyMs: performance.now() - started,
          note: timeout ? `no answer within ${ENGINE_TIMEOUT_MS[engine.id] / 1000}s — skipped` : err instanceof Error ? err.message : String(err),
          matches: [],
        });
      }
    }),
  );
  if (ctx.signal?.aborted) throw abortError();

  const matches = mergeMatches(parsed.matches, aiMatches, parsed.coverage);
  const intent = resolveIntent(matches, parsed.nutrientFocus);
  const order = (id: EngineId) => ['lexical', 'embeddings', 'webllm', 'chrome-ai', 'jev'].indexOf(id);
  traces.sort((a, b) => order(a.engine) - order(b.engine));
  return {
    query,
    safety: withAiAdvisory(safety, strongestSignal(signals)),
    parsed,
    matches,
    intent,
    corrected,
    trace: { totalMs: performance.now() - t0, fastPath, engines: traces },
  };
}
