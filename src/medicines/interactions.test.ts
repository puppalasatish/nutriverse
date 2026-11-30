import { describe, expect, it } from 'vitest';
import { medicine } from '../test/fixtures.ts';
import { checkInteractions } from './interactions.ts';

const ids = (...names: string[]) => checkInteractions(names.map(medicine)).map((i) => i.id);

describe('OTC medicine combination checker', () => {
  it('catches paracetamol hidden in two brands (Dolo + Coldact Plus)', () => {
    const issues = checkInteractions([medicine('dolo-650'), medicine('coldact-plus')]);
    expect(issues[0]?.id).toBe('double-paracetamol');
    expect(issues[0]?.level).toBe('danger');
  });

  it('flags two antihistamines (Coldact + Cetirizine)', () => {
    expect(ids('coldact-capsule', 'cetirizine')).toContain('double-antihistamine');
  });

  it('flags two NSAIDs and opposite-acting gut medicines', () => {
    expect(ids('disprin', 'combiflam')).toContain('double-nsaid');
    expect(ids('loperamide', 'dulcolax')).toContain('opposite-gut');
  });

  it('treats balms and gels as topical', () => {
    expect(ids('combiflam', 'volini-gel')).toEqual(['nsaid-oral-topical']);
    expect(ids('vicks-vaporub', 'zandu-balm')).toEqual([]);
  });

  it('sorts dangers first and stays quiet for safe pairs', () => {
    const levels = checkInteractions([medicine('dolo-650'), medicine('vicks-action-500-advanced'), medicine('digene')]).map((i) => i.level);
    expect(levels[0]).toBe('danger');
    expect(levels).toEqual([...levels].sort((a, b) => ['danger', 'warn', 'info'].indexOf(a) - ['danger', 'warn', 'info'].indexOf(b)));
    expect(ids('dolo-650', 'electral-ors')).toEqual([]);
  });
});
