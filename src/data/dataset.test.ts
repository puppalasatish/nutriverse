import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { data, search } from '../test/fixtures.ts';
import { DatasetError, parseDataset } from './loadDataset.ts';
import { checkIntegrity, medicineSchema } from './schema.ts';

const publicDir = path.resolve(import.meta.dirname, '../../public');

describe('curated dataset', () => {
  it('has the scale the app advertises', () => {
    expect(data.meta.deck.slides).toBe(272);
    expect(data.foods.length).toBeGreaterThanOrEqual(150);
    expect(data.concerns.length).toBeGreaterThanOrEqual(50);
    expect(data.medicines.length).toBeGreaterThanOrEqual(30);
  });

  it('passes integrity checks, including every image on disk', () => {
    expect(checkIntegrity(data, (p) => existsSync(path.join(publicDir, p)))).toEqual([]);
  });

  it('rejects one-sided food-nutrient links', () => {
    const broken = structuredClone(data);
    const food = broken.foods.find((item) => item.nutrients.length > 0)!;
    const nutrientId = food.nutrients[0]!;
    food.nutrients = food.nutrients.filter((id) => id !== nutrientId);
    expect(checkIntegrity(broken)).toContainEqual(
      expect.objectContaining({ message: expect.stringContaining(`food link "${food.id}" is missing its reciprocal nutrient reference`) }),
    );
  });

  it('rejects nutrient-side-only food links', () => {
    const broken = structuredClone(data);
    const nutrient = broken.nutrients.find((item) => item.foodIds.length > 0)!;
    const foodId = nutrient.foodIds[0]!;
    nutrient.foodIds = nutrient.foodIds.filter((id) => id !== foodId);
    expect(checkIntegrity(broken)).toContainEqual(
      expect.objectContaining({ message: expect.stringContaining(`nutrient link "${nutrient.id}" is missing its reciprocal food reference`) }),
    );
  });

  it('includes common Indian medicine brands without calling prescription products OTC', () => {
    const brands = data.medicines.map((m) => m.brand.toLowerCase()).join(' | ');
    for (const b of ['dolo', 'crocin', 'coldact', 'cetirizine', 'digene', 'electral', 'vicks']) expect(brands).toContain(b);
    for (const id of ['coldact-capsule', 'coldact-plus', 'cetirizine', 'combiflam']) {
      expect(data.medicines.find((m) => m.id === id)?.access).toBe('prescription');
    }
    const dolo = data.medicines.find((m) => m.id === 'dolo-650')!;
    expect(dolo.access).toBe('otc');
    expect(medicineSchema.safeParse({ ...dolo, access: undefined }).success).toBe(false);
  });

  it('rejects malformed or broken data with a readable error', () => {
    expect(() => parseDataset({ foods: 'nope' })).toThrow(DatasetError);
    const broken = structuredClone(data);
    broken.relationships[0]!.foodId = 'does-not-exist';
    expect(() => parseDataset(broken)).toThrow(/broken references/);
  });

  it('distinguishes iron-absorption partners and carbohydrate mentions from nutrient sources', () => {
    expect(search('foods rich in iron').result.foods.some((f) => f.food.id === 'lemon')).toBe(false);
    expect(data.foods.find((f) => f.id === 'lemon')?.nutrients).toContain('vitamin-c');
    expect(data.pairings.some((p) => p.foodIds.includes('lemon') && p.nutrientIds.includes('iron'))).toBe(true);
    expect(data.foods.find((f) => f.id === 'white-rice')?.nutrients).not.toContain('water');
  });

  it('rejects out-of-range slide citations and slides attached to non-deck sources', () => {
    const broken = structuredClone(data);
    broken.foods[0]!.sourceRefs = [{ sourceId: 'deck', slide: data.meta.deck.slides + 1 }];
    expect(checkIntegrity(broken)).toContainEqual(expect.objectContaining({ message: expect.stringContaining('invalid deck slide') }));
    broken.foods[0]!.sourceRefs = [{ sourceId: 'nhs-insomnia', slide: 1 }];
    expect(checkIntegrity(broken)).toContainEqual(expect.objectContaining({ message: expect.stringContaining('invalid deck slide') }));
  });
});
describe('measured food composition', () => {
  const food = (id: string) => data.foods.find((f) => f.id === id)!;
  const measured = (id: string, nutrientId: string) =>
    food(id).nutrientEvidence.find((e) => e.nutrientId === nutrientId && e.origin === 'composition');

  it('covers at least 350 foods and 45 nutrient topics', () => {
    expect(data.foods.length).toBeGreaterThanOrEqual(350);
    expect(data.nutrients.length).toBeGreaterThanOrEqual(45);
  });

  it('cites the exact USDA record behind each measured pair', () => {
    const e = measured('spinach', 'vitamin-k')!;
    expect(e).toMatchObject({ sourceId: 'usda-fdc-168462', per: '100 g', level: 'high' });
    expect(e.amount).toBeGreaterThan(400);
    const source = data.sources.find((s) => s.id === e.sourceId)!;
    expect(source.url).toBe('https://fdc.nal.usda.gov/food-details/168462/nutrients');
    expect(source.note).toMatch(/CC0/);
  });

  it('links nothing from proxy records', () => {
    const proxies = data.foods.filter((f) => f.composition?.match === 'proxy');
    expect(proxies.map((f) => f.id)).toContain('rohu');
    for (const f of proxies) expect(f.nutrientEvidence.filter((e) => e.origin === 'composition')).toEqual([]);
  });

  it('rejects composition evidence that cites another record', () => {
    const broken = structuredClone(data);
    const f = broken.foods.find((x) => x.id === 'spinach')!;
    f.nutrientEvidence.find((e) => e.origin === 'composition')!.sourceId = 'usda-fdc-170567';
    expect(checkIntegrity(broken)).toContainEqual(
      expect.objectContaining({ message: expect.stringContaining('own composition record') }),
    );
  });

  it('only finds vitamin B12 in animal foods and ignores US fortification', () => {
    const b12 = data.foods.filter((f) => measured(f.id, 'vitamin-b12'));
    expect(b12.length).toBeGreaterThan(20);
    for (const f of b12) expect(f.diet !== 'veg' || f.allergens.includes('milk')).toBe(true);
    expect(measured('paneer', 'vitamin-d')).toBeUndefined();
    expect(measured('naan', 'iron')).toBeUndefined();
  });

  it('qualifies B12, vitamin D and ALA and separates the B vitamins', () => {
    const nutrient = (id: string) => data.nutrients.find((n) => n.id === id)!;
    expect(nutrient('vitamin-b12').qualifier).toMatch(/fortified/i);
    expect(nutrient('vitamin-d').qualifier).toMatch(/sun/i);
    expect(nutrient('ala').qualifier).toMatch(/EPA/);
    for (const id of ['thiamin', 'riboflavin', 'niacin', 'vitamin-b6', 'pantothenic-acid', 'folate', 'vitamin-b12']) {
      expect(nutrient(id).threshold).toBeTruthy();
      expect(data.foods.some((f) => measured(f.id, id))).toBe(true);
    }
    expect(nutrient('b-vitamins').aliases).not.toContain('b6');
  });

  it('gives every food a unique name and keeps catalog cautions', () => {
    const names = data.foods.map((f) => f.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    const starfruit = food('starfruit');
    expect(starfruit.cautionConditions.join(' ')).toMatch(/kidney/i);
    expect(starfruit.sourceRefs.map((r) => r.sourceId)).toContain('nkf-starfruit');
  });
});
