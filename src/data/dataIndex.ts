import type {
  Concern,
  Dataset,
  DietPlan,
  Food,
  FoodImage,
  Limit,
  Medicine,
  Nutrient,
  Pairing,
  Relationship,
  Signal,
  Source,
} from './schema.ts';

/** Read-only lookup tables built once from the validated dataset. */
export interface DataIndex {
  data: Dataset;
  foods: Map<string, Food>;
  nutrients: Map<string, Nutrient>;
  concerns: Map<string, Concern>;
  limits: Map<string, Limit>;
  medicines: Map<string, Medicine>;
  sources: Map<string, Source>;
  diets: Map<string, DietPlan>;
  signals: Map<string, Signal>;
  relsByConcern: Map<string, Relationship[]>;
  relsByFood: Map<string, Relationship[]>;
  pairingsByFood: Map<string, Pairing[]>;
}

const byId = <T extends { id: string }>(items: T[]) => new Map(items.map((i) => [i.id, i]));

function group<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = out.get(k);
    if (list) list.push(item);
    else out.set(k, [item]);
  }
  return out;
}

export function buildIndex(data: Dataset): DataIndex {
  const relsByConcern = group(data.relationships, (r) => r.concernId);
  for (const list of relsByConcern.values()) list.sort((a, b) => b.relevanceScore - a.relevanceScore);
  const pairingsByFood = new Map<string, Pairing[]>();
  for (const p of data.pairings) {
    for (const f of p.foodIds) pairingsByFood.set(f, [...(pairingsByFood.get(f) ?? []), p]);
  }
  return {
    data,
    foods: byId(data.foods),
    nutrients: byId(data.nutrients),
    concerns: byId(data.concerns),
    limits: byId(data.limits),
    medicines: byId(data.medicines),
    sources: byId(data.sources),
    diets: byId(data.diets),
    signals: byId(data.signals),
    relsByConcern,
    relsByFood: group(data.relationships, (r) => r.foodId),
    pairingsByFood,
  };
}

/** Public URL of a food photo at the closest available size. */
export function imageUrl(image: FoodImage, want: number): string {
  const size = image.sizes.find((s) => s >= want) ?? image.sizes[image.sizes.length - 1];
  return `${import.meta.env.BASE_URL}${image.base}-${size}.webp`;
}

/** Concerns where this food is a strong match, best first. */
export function concernsForFood(index: DataIndex, foodId: string, min = 0.6): Concern[] {
  return (index.relsByFood.get(foodId) ?? [])
    .filter((r) => r.relevanceScore >= min)
    .sort((a, b) => b.relevanceScore - a.relevanceScore)
    .map((r) => index.concerns.get(r.concernId))
    .filter((c): c is Concern => Boolean(c));
}
