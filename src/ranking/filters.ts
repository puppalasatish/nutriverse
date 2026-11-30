import type { Allergen, Diet, Food, FoodGroup } from '../data/schema.ts';

/** Diet filter options. "egg" = vegetarian plus eggs; "non-veg" = only meat, fish and eggs. */
export type DietFilter = 'all' | 'veg' | 'egg' | 'non-veg';

export interface FoodFilters {
  diet: DietFilter;
  groups: FoodGroup[];
  excludeAllergens: Allergen[];
}

export const DEFAULT_FILTERS: FoodFilters = { diet: 'all', groups: [], excludeAllergens: [] };

const DIET_ALLOWS: Record<DietFilter, Diet[]> = {
  all: ['veg', 'egg', 'non-veg'],
  veg: ['veg'],
  egg: ['veg', 'egg'],
  'non-veg': ['egg', 'non-veg'],
};

export function passesFilters(food: Food, filters: FoodFilters): boolean {
  if (!DIET_ALLOWS[filters.diet].includes(food.diet)) return false;
  if (filters.groups.length && !filters.groups.includes(food.group)) return false;
  if (filters.excludeAllergens.some((a) => food.allergens.includes(a))) return false;
  return true;
}

export const filtersActive = (f: FoodFilters) => f.diet !== 'all' || f.groups.length > 0 || f.excludeAllergens.length > 0;

export const DIET_LABELS: Record<DietFilter, string> = {
  all: 'All',
  veg: 'Vegetarian',
  egg: 'Veg + Egg',
  'non-veg': 'Non-veg',
};

export const GROUP_LABELS: Record<FoodGroup, string> = {
  fruit: 'Fruit',
  vegetable: 'Vegetables',
  'nuts-seeds': 'Nuts & Seeds',
  'pulses-grains': 'Pulses & Grains',
  dairy: 'Dairy',
  'non-veg': 'Meat & Fish',
  kitchen: 'Kitchen & Spices',
  drinks: 'Drinks',
};

export const ALLERGEN_LABELS: Record<Allergen, string> = {
  'tree-nuts': 'Tree nuts',
  peanuts: 'Peanuts',
  milk: 'Milk',
  egg: 'Egg',
  fish: 'Fish',
  shellfish: 'Shellfish',
  soy: 'Soy',
  gluten: 'Gluten',
  sesame: 'Sesame',
  mustard: 'Mustard',
};
