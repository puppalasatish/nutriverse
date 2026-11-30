import { describe, expect, it } from 'vitest';
import { CHIP_CONCERNS, EXAMPLE_QUERIES } from '../app/describe.ts';
import { data, lexicon, search, understand } from '../test/fixtures.ts';
import { correctedText } from './parseQuery.ts';
import { signalQuery, suggest } from './lexicon.ts';

describe('query understanding (dictionary engine)', () => {
  it('understands every example query and quick chip without AI', () => {
    for (const q of EXAMPLE_QUERIES) {
      expect(understand(q.text).intent.mode === 'none', q.text).toBe(Boolean(q.needsAi));
    }
    for (const c of CHIP_CONCERNS) {
      const name = data.concerns.find((x) => x.id === c.id)!.name;
      expect(understand(name).intent.concernIds, name).toContain(c.id);
    }
  });

  it('resolves every concern, nutrient and signal by its own name', () => {
    for (const c of data.concerns) expect(understand(c.name).intent.concernIds, c.name).toContain(c.id);
    for (const n of data.nutrients) expect(understand(`foods rich in ${n.name}`).intent.nutrientIds, n.name).toContain(n.id);
    for (const s of data.signals) expect(understand(signalQuery(s)).intent.signalIds, s.title).toContain(s.id);
  });

  it('combines two goals and marks foods that serve both', () => {
    const { intent, result } = search('i cant sleep and feel stressed');
    expect(intent.concernIds).toEqual(expect.arrayContaining(['better-sleep', 'stress-mood']));
    expect(result.foods.some((f) => f.shared)).toBe(true);
  });

  it('corrects typos and explains the correction', () => {
    const { parsed, intent } = understand('immunty boost');
    expect(intent.concernIds).toEqual(['immunity']);
    expect(correctedText(parsed)).toBe('immunity boost');
    expect(understand('iorn').intent.nutrientIds).toEqual(['iron']);
    expect(understand('bloting').intent.concernIds).toEqual(['bloating-gas']);
  });

  it('never "corrects" an everyday word into a food', () => {
    // fear→pear, wife→wine, price→rice, told→cold were all one edit away.
    for (const q of ['fear', 'my wife', 'price', 'told', 'pain', 'live']) {
      expect(understand(q).parsed.matches.filter((m) => m.via === 'fuzzy'), q).toEqual([]);
    }
  });

  it('understands Hinglish and everyday phrasing', () => {
    expect(understand('thakan').intent.concernIds).toEqual(['energy']);
    expect(understand('bp high').intent.concernIds).toEqual(['high-bp']);
    expect(understand('periods pain').intent.concernIds).toEqual(['period-cramps']);
  });

  it('switches to food mode for "what goes well with …"', () => {
    const { intent, result } = search('what goes well with spinach');
    expect(intent.mode).toBe('food');
    expect(result.foods[0]?.food.id).toBe('spinach');
  });

  it('keeps "hydration" as a wellness goal, not the water nutrient', () => {
    expect(understand('hydration').intent.concernIds).toContain('hydration');
  });

  it('returns no intent for gibberish instead of guessing', () => {
    expect(understand('asdfgh qwerty').intent.mode).toBe('none');
  });

  it('suggests as you type', () => {
    const s = suggest(lexicon, 'slee');
    expect(s.length).toBeGreaterThan(0);
    expect(s.some((x) => x.id === 'better-sleep')).toBe(true);
  });
});
