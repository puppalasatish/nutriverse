import type { Food } from '../data/schema.ts';

interface CautionRule {
  id: string;
  concerns: readonly string[];
  sourceId: string;
  action: 'note' | 'omit';
  message: string;
  matches: (food: Food) => boolean;
}

const isSeafood = (food: Food) => food.categories.some(c => c === 'fish' || c === 'seafood');
// Only shortlist positively identified lower-mercury choices for these modes.
// An omitted species is not necessarily high in mercury.
const verifiedFish = new Set(['sardine', 'prawns', 'clams', 'crab', 'salmon', 'atlantic-salmon', 'sardines', 'shrimp', 'tilapia', 'anchovy', 'haddock', 'pollock', 'flounder', 'cod', 'scallops', 'squid']);
export const FOOD_CAUTION_RULES: CautionRule[] = [
  { id: 'omit-starfruit-in-kidney-disease', concerns: ['kidney-care'], sourceId: 'nkf-starfruit', action: 'omit',
    matches: food => food.id === 'starfruit', message: 'People with kidney disease should avoid starfruit (carambola).' },
  { id: 'omit-liver-in-pregnancy', concerns: ['pregnancy'], sourceId: 'nhs-pregnancy-foods', action: 'omit',
    matches: food => food.id.split('-').includes('liver'), message: 'Avoid liver and liver products during pregnancy because of their high retinol content.' },
  { id: 'check-renal-minerals', concerns: ['kidney-care'], sourceId: 'niddk-ckd-healthy-eating', action: 'note',
    matches: food => food.nutrients.includes('potassium') || food.nutrients.includes('phosphorus'),
    message: 'Kidney care: potassium and phosphorus limits depend on your labs and treatment. Confirm whether this food and portion fit your own plan.' },
  { id: 'unverified-fish-species', concerns: ['pregnancy', 'kids-growth'], sourceId: 'fda-fish-choices', action: 'omit',
    matches: food => isSeafood(food) && !verifiedFish.has(food.id),
    message: 'This planner omits seafood that it has not matched to a lower-mercury choice. Check the species and local fish advisory.' },
  { id: 'fish-preparation', concerns: ['pregnancy', 'kids-growth'], sourceId: 'fda-fish-choices', action: 'note',
    matches: food => isSeafood(food) && verifiedFish.has(food.id),
    message: 'Choose fully cooked seafood. Check local fish advisories; portion size and frequency depend on age and pregnancy guidance.' },
];

export function foodCautions(food: Food, selectedConcerns: readonly string[]) {
  return FOOD_CAUTION_RULES.filter(rule => rule.concerns.some(id => selectedConcerns.includes(id)) && rule.matches(food));
}
