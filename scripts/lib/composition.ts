/**
 * Applies the composition rules in data-src/curation/composition.ts to cached
 * USDA FoodData Central records.
 */
import {
  FORTIFICATION,
  NUTRIENT_RULES,
  UMBRELLA_RULES,
  type RuleResult,
  type Unit,
  type Values,
} from '../../data-src/curation/composition.ts';

export interface CompositionRecord {
  dataset: 'usda-sr-legacy' | 'usda-fndds';
  description: string;
  category: string | null;
  /** Per 100 g, keyed by USDA nutrient number. */
  values: Values;
}

export interface CompositionFile {
  meta: {
    license: string;
    citation: string;
    datasets: { id: string; title: string; release: string; url: string; sha256: string }[];
    nutrients: Record<string, { name: string; unit: string }>;
    basis: string;
  };
  records: Record<string, CompositionRecord>;
}

export const compositionSourceId = (fdcId: number) => `usda-fdc-${fdcId}`;

/** Grams (or ml) in a serving description such as "per 1 cup (145 g)". */
export function servingGrams(text: string): number | null {
  const m = /(\d+(?:\.\d+)?)\s*(?:g|ml)\b/i.exec(text);
  return m ? Number(m[1]) : null;
}

/** Rounds to a sensible number of significant figures for display. */
export function roundAmount(x: number): number {
  const digits = x >= 100 ? 0 : x >= 10 ? 1 : x >= 1 ? 2 : 3;
  const f = 10 ** digits;
  return Math.round(x * f) / f;
}

export function formatAmount(amount: number, unit: Unit | string): string {
  const v = roundAmount(amount);
  const text = v >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : String(v);
  return `${text} ${unit}`;
}

const B_LABELS: Record<string, string> = {
  thiamin: 'thiamin (B1)',
  riboflavin: 'riboflavin (B2)',
  niacin: 'niacin (B3)',
  'vitamin-b6': 'vitamin B6',
  'pantothenic-acid': 'pantothenic acid (B5)',
};

/** Nutrients a record says were added (fortification) and are therefore not linked. */
export function fortifiedNutrients(record: CompositionRecord): Set<string> {
  const desc = record.description.replace(/without added[^,;]*/gi, '');
  const out = new Set<string>();
  for (const f of FORTIFICATION) if (f.pattern.test(desc)) for (const n of f.nutrients) out.add(n);
  if ((record.values['578'] ?? 0) > 0) out.add('vitamin-b12');
  return out;
}

export interface EvaluateOptions {
  /** Grams in one typical serving. */
  grams: number;
  /** Drinks use the EU 7.5%-per-100 ml source level. */
  liquid: boolean;
  exclude?: Iterable<string>;
}

/** Nutrient topics a record qualifies for, keyed by nutrient id. */
export function evaluateRecord(record: CompositionRecord, opts: EvaluateOptions): Map<string, RuleResult> {
  const skip = new Set([...(opts.exclude ?? []), ...fortifiedNutrients(record)]);
  const out = new Map<string, RuleResult>();
  for (const rule of NUTRIENT_RULES) {
    if (skip.has(rule.nutrientId)) continue;
    const m = rule.measure(record.values);
    if (!m) continue;
    const level = rule.level(record.values, m.amount, opts.liquid);
    if (!level) continue;
    if (rule.servingMinimum !== null && (m.amount * opts.grams) / 100 < rule.servingMinimum) continue;
    out.set(rule.nutrientId, {
      amount: roundAmount(m.amount),
      unit: m.unit,
      percentReference: rule.reference ? roundAmount((m.amount / rule.reference) * 100) : null,
      level,
      note: m.note ?? null,
    });
  }
  const rank = (r: RuleResult) => (r.level === 'high' ? 2 : 1);
  if (!skip.has('omega-3')) {
    const comps = UMBRELLA_RULES['omega-3']!.components.map((id) => [id, out.get(id)] as const).filter((x) => x[1]);
    if (comps.length) {
      // EPA + DHA wins ties: it is the form the body uses directly.
      const [id, best] = comps.reduce((a, b) => (rank(b[1]!) >= rank(a[1]!) ? b : a));
      out.set('omega-3', {
        ...best!,
        percentReference: null,
        note: id === 'epa-dha' ? 'Amount is EPA + DHA.' : 'Amount is ALA (plant omega-3).',
      });
    }
  }
  if (!skip.has('b-vitamins')) {
    const comps = UMBRELLA_RULES['b-vitamins']!.components.filter((id) => out.has(id));
    if (comps.length) {
      out.set('b-vitamins', {
        amount: null,
        unit: null,
        percentReference: null,
        level: comps.some((id) => out.get(id)!.level === 'high') ? 'high' : 'source',
        note: `Meets the threshold for ${comps.map((id) => B_LABELS[id]).join(', ')}.`,
      });
    }
  }
  return out;
}