import { describe, expect, it, vi } from 'vitest';
import type { EntityMatch } from '../search/types.ts';
import { lexicon } from '../test/fixtures.ts';
import { distinctive } from './engines/embeddingEngine.ts';
import { analyze, mergeMatches } from './intentPipeline.ts';
import type { EngineId, IntentEngine, IntentResult } from './types.ts';

function fakeEngine(id: EngineId, answer: (text: string) => Partial<IntentResult> | Promise<never>, delayMs = 0): IntentEngine & { calls: string[] } {
  const calls: string[] = [];
  return {
    id,
    calls,
    initialize: async () => {},
    parseConcern: async (text) => {
      calls.push(text);
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      const a = await answer(text);
      return { matches: [], latencyMs: delayMs, note: 'fake', ...a };
    },
  };
}

const m = (id: string, score: number, via: EntityMatch['via'] = 'semantic', kind: EntityMatch['kind'] = 'concern'): EntityMatch => ({ kind, id, score, phrase: id, via });

describe('distinctive (semantic gate)', () => {
  // Shapes measured with MiniLM: a real phrase towers over the rest, keyboard-mash does not.
  const spread = (top: number, rest: number) => new Map([[0, top], ...Array.from({ length: 40 }, (_, i) => [i + 1, rest] as [number, number])]);

  it('accepts a concept that stands out from the crowd', () => {
    expect(distinctive(spread(0.587, 0.21)).map(([i]) => i)).toEqual([0]);
  });

  it('rejects gibberish whose raw cosine is high but undistinctive', () => {
    expect(distinctive(spread(0.589, 0.28))).toEqual([]);
  });

  it('rejects a query that sits closer to keyboard-mash than to any concept', () => {
    expect(distinctive(spread(0.621, 0.2), 0, 0.15).length).toBe(1);
    expect(distinctive(spread(0.621, 0.2), 0, 0.657)).toEqual([]);
  });
});

describe('mergeMatches', () => {
  it('lets AI fill gaps but never override exact dictionary hits', () => {
    const merged = mergeMatches([m('energy', 0.9, 'exact')], [[m('energy', 0.95), m('better-sleep', 0.7)]], 0.5);
    expect(merged.find((x) => x.id === 'energy')?.via).toBe('exact');
    expect(merged.map((x) => x.id)).toContain('better-sleep');
  });

  it('drops weak AI guesses and never takes foods from AI', () => {
    const merged = mergeMatches([], [[m('focus', 0.4), m('spinach', 0.99, 'llm', 'food')]], 0);
    expect(merged).toEqual([]);
  });

  it('raises confidence when independent engines agree', () => {
    const merged = mergeMatches([], [[m('better-sleep', 0.7)], [m('better-sleep', 0.7, 'llm')]], 0);
    expect(merged[0]?.score).toBeCloseTo(0.74);
  });
});

describe('analyze pipeline', () => {
  it('takes the fast path: LLMs are skipped when the dictionary understood everything', async () => {
    const llm = fakeEngine('webllm', () => ({ matches: [m('focus', 0.9, 'llm')] }));
    const emb = fakeEngine('embeddings', () => ({ matches: [m('better-sleep', 0.8)] }));
    const res = await analyze('better sleep', { lexicon, engines: [emb, llm] });
    expect(res.trace.fastPath).toBe(true);
    expect(llm.calls).toEqual([]);
    expect(emb.calls).toEqual(['better sleep']);
    expect(res.trace.engines.find((t) => t.engine === 'webllm')?.status).toBe('skipped');
    expect(res.trace.engines.find((t) => t.engine === 'embeddings')?.status).toBe('agreed');
    expect(res.intent.concernIds).toEqual(['better-sleep']);
  });

  it('uses guided selections exactly without widening them through AI inference', async () => {
    const emb = fakeEngine('embeddings', () => ({ matches: [m('focus', 0.99)] }));
    const res = await analyze('Better sleep; Iron', {
      lexicon,
      engines: [emb],
      selection: { concernIds: ['better-sleep'], nutrientIds: ['iron'] },
    });

    expect(res.intent).toMatchObject({ mode: 'concern', concernIds: ['better-sleep'], nutrientIds: ['iron'] });
    expect(res.matches.map(({ kind, id }) => [kind, id])).toEqual([
      ['concern', 'better-sleep'],
      ['nutrient', 'iron'],
    ]);
    expect(emb.calls).toEqual([]);
    expect(res.trace.engines).toHaveLength(1);
    expect(res.trace.engines[0]?.note).toBe('exact catalogue selections · deterministic');
  });

  it('screens only what the user typed for guided selections, never the generated label', async () => {
    const selection = { concernIds: ['blood-sugar', 'low-carb'], nutrientIds: [] };
    // As free text "Low blood sugar" would raise the low-sugar alert; as catalogue picks it is a goal.
    const guided = await analyze('Low blood sugar; Low-carb days', { lexicon, engines: [], selection });
    expect(guided.safety).toMatchObject({ level: 'none', blocksFoods: false });
    expect(guided.intent.concernIds).toEqual(['blood-sugar', 'low-carb']);

    const typed = await analyze('Low blood sugar; Low-carb days', { lexicon, engines: [], selection: { ...selection, typedText: 'chest pain' } });
    expect(typed.safety).toMatchObject({ level: 'emergency', blocksFoods: true });
    expect(typed.matches).toEqual([]);
  });

  it('uses AI to understand what the dictionary could not', async () => {
    const emb = fakeEngine('embeddings', () => ({ matches: [m('better-sleep', 0.78)] }));
    const res = await analyze("mind won't switch off at bedtime", { lexicon, engines: [emb] });
    expect(res.parsed.matches).toEqual([]);
    expect(res.intent.concernIds).toEqual(['better-sleep']);
    expect(res.trace.engines.find((t) => t.engine === 'embeddings')?.status).toBe('used');
  });

  it('times out slow engines without failing the search', async () => {
    vi.useFakeTimers();
    try {
      const slow = fakeEngine('jev', () => new Promise<never>(() => {}));
      const pending = analyze('feeling meh', { lexicon, engines: [slow] });
      await vi.advanceTimersByTimeAsync(3100);
      const res = await pending;
      expect(res.trace.engines.find((t) => t.engine === 'jev')?.status).toBe('timeout');
    } finally {
      vi.useRealTimers();
    }
  });

  it('reports engine errors and falls back to the dictionary', async () => {
    const broken = fakeEngine('chrome-ai', () => Promise.reject(new Error('model crashed')));
    const res = await analyze('feeling meh and tired', { lexicon, engines: [broken] });
    expect(res.trace.engines.find((t) => t.engine === 'chrome-ai')).toMatchObject({ status: 'error', note: 'model crashed' });
    expect(res.intent.concernIds).toContain('energy');
  });

  it('never consults AI for red-flag messages', async () => {
    const emb = fakeEngine('embeddings', () => ({ matches: [m('heart-health', 0.9)] }));
    const res = await analyze('crushing chest pain', { lexicon, engines: [emb] });
    expect(res.safety.blocksFoods).toBe(true);
    expect(emb.calls).toEqual([]);
    expect(res.matches).toEqual([]);
  });

  it('turns a Jev safety signal into an advisory', async () => {
    const jev = fakeEngine('jev', () => ({ matches: [], safety: { emergency: 0.05, selfHarm: 0.92, source: 'Jev' } }));
    const res = await analyze('everything feels pointless lately', { lexicon, engines: [jev] });
    expect(res.safety.advisory).toContain('Tele-MANAS');
    expect(res.safety.blocksFoods).toBe(false);
  });

  it('rejects with AbortError when the user submits again', async () => {
    const ctrl = new AbortController();
    const slow = fakeEngine('webllm', () => ({ matches: [] }), 50);
    const pending = analyze('feeling meh', { lexicon, engines: [slow], signal: ctrl.signal });
    ctrl.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
