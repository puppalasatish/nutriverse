import type { Dataset } from './schema.ts';
import { FOOD_CAUTION_RULES } from '../safety/foodCautions.ts';

export type QualityPriority = 'Medium' | 'High' | 'Highest';

export interface QualityTarget {
  id: string;
  label: string;
  current: number;
  currentDetail: string;
  target: string;
  minimum: number;
  progress: number;
  priority: QualityPriority;
}

export interface QualityArea {
  id: string;
  label: string;
  current: string;
  target: string;
  priority: QualityPriority;
}

export interface NutrientCoverage {
  id: string;
  name: string;
  foods: number;
  vegetarianFoods: number;
  eggFoods: number;
  nonVegetarianFoods: number;
  foodGroups: string[];
}

export interface DataQualityReport {
  counts: {
    foods: number;
    concerns: number;
    nutrients: number;
    foodGoalLinks: number;
    foodNutrientLinks: number;
  };
  targets: QualityTarget[];
  qualityAreas: QualityArea[];
  evidence: {
    sourceCitedLinks: number;
    deckOnlyLinks: number;
    nonDeckCitedLinks: number;
    independentlySupportedLinks: number;
  };
  aliases: {
    labels: number;
    foodsWithAliases: number;
    foodsWithLocalNames: number;
  };
  cautions: {
    foodsWithText: number;
    foodsWithAllergenCodes: number;
    conditionRules: number;
  };
  nutrientGaps: NutrientCoverage[];
  regionalTagsTracked: false;
  measuredNutrientPairs: number;
}

const EVIDENCE_LEVELS = new Set(['guideline', 'nutrient-basis']);
const SUPPORTING_SOURCE_KINDS = new Set(['guideline', 'composition-table', 'factsheet', 'condition-guide']);

export function assessDataQuality(data: Dataset): DataQualityReport {
  const sourceById = new Map(data.sources.map((source) => [source.id, source]));
  const foodGoalLinks = data.relationships.length;
  const sourceCitedLinks = data.relationships.filter((relationship) => relationship.sourceRefs.length > 0).length;
  const deckOnlyLinks = data.relationships.filter((relationship) => relationship.sourceRefs.every((ref) => ref.sourceId === 'deck')).length;
  const nonDeckCitedLinks = data.relationships.filter((relationship) => relationship.sourceRefs.some((ref) => ref.sourceId !== 'deck')).length;
  const independentlySupportedLinks = data.relationships.filter(
    (relationship) =>
      EVIDENCE_LEVELS.has(relationship.evidenceLevel) &&
      relationship.sourceRefs.some((ref) => SUPPORTING_SOURCE_KINDS.has(sourceById.get(ref.sourceId)?.kind ?? '')),
  ).length;
  const foodNutrientLinks = data.foods.reduce((sum, food) => sum + food.nutrients.length, 0);
  const measuredNutrientPairs = data.foods.reduce((sum, food) => sum + new Set(food.nutrientEvidence.filter(e => e.origin === 'composition' && e.amount !== null && food.composition?.match !== 'proxy').map(e => e.nutrientId)).size, 0);
  const target = (id: string, label: string, current: number, minimum: number, priority: QualityPriority, currentDetail = current.toLocaleString()): QualityTarget => ({
    id, label, current, minimum, priority, currentDetail, target: `${minimum.toLocaleString()}+`,
    progress: Math.min(100, Math.floor(100 * current / minimum)),
  });
  const targets = [
    target('foods', 'Distinct foods', data.foods.length, 350, 'Medium'),
    target('concerns', 'Health & food-planning goals', data.concerns.length, 150, 'Medium'),
    target('nutrients', 'Nutrient topics', data.nutrients.length, 45, 'Medium'),
    target('evidence', 'Externally sourced food–goal links', independentlySupportedLinks, 3500, 'Highest'),
  ];

  const aliases = {
    labels: data.foods.reduce((sum, food) => sum + food.localNames.length + food.alternateNames.length, 0),
    foodsWithAliases: data.foods.filter((food) => food.localNames.length + food.alternateNames.length > 0).length,
    foodsWithLocalNames: data.foods.filter((food) => food.localNames.length > 0).length,
  };
  const cautions = {
    foodsWithText: data.foods.filter((food) => food.cautionConditions.length > 0).length,
    foodsWithAllergenCodes: data.foods.filter((food) => food.allergens.length > 0).length,
    conditionRules: FOOD_CAUTION_RULES.length,
  };
  const qualityAreas: QualityArea[] = [
    {
      id: 'food-nutrients',
      label: 'Food ↔ nutrient relationships',
      current: `${foodNutrientLinks.toLocaleString()} reciprocal links, including ${measuredNutrientPairs.toLocaleString()} with a quantified amount from a food-specific record. An unlisted nutrient does not mean zero.`,
      target: 'Comprehensive, source-backed coverage',
      priority: 'Highest',
    },
    {
      id: 'aliases',
      label: 'Food aliases',
      current: `${aliases.labels} local/common labels across ${aliases.foodsWithAliases}/${data.foods.length} foods; ${aliases.foodsWithLocalNames} have local names`,
      target: 'Indian + common names',
      priority: 'High',
    },
    {
      id: 'cautions',
      label: 'Contraindications & cautions',
      current: `${cautions.foodsWithText}/${data.foods.length} foods have caution text; ${cautions.foodsWithAllergenCodes} have allergen codes. ${cautions.conditionRules} contextual rules cover selected kidney, pregnancy and child goals; they are not a full clinical screen.`,
      target: 'Structured caution rules',
      priority: 'High',
    },
    {
      id: 'relationship-evidence',
      label: 'Evidence/source per relationship',
      current: `${sourceCitedLinks}/${foodGoalLinks} cite sources; ${deckOnlyLinks} cite only the deck. ${independentlySupportedLinks} carry a dietary-guidance or nutrient-basis label and an external nutrition reference.`,
      target: 'Independent, evidence-tiered support',
      priority: 'High',
    },
  ];

  const nutrientGaps = ['vitamin-d', 'vitamin-b12', 'omega-3', 'iodine'].map((id) => {
    const nutrient = data.nutrients.find((item) => item.id === id);
    if (!nutrient) throw new Error(`Data quality report requires nutrient "${id}"`);
    const linkedFoods = data.foods.filter((food) => nutrient.foodIds.includes(food.id));
    return {
      id,
      name: nutrient.name,
      foods: nutrient.foodIds.length,
      vegetarianFoods: linkedFoods.filter((food) => food.diet === 'veg').length,
      eggFoods: linkedFoods.filter((food) => food.diet === 'egg').length,
      nonVegetarianFoods: linkedFoods.filter((food) => food.diet === 'non-veg').length,
      foodGroups: [...new Set(linkedFoods.map((food) => food.group))].sort(),
    };
  });

  return {
    counts: {
      foods: data.foods.length,
      concerns: data.concerns.length,
      nutrients: data.nutrients.length,
      foodGoalLinks,
      foodNutrientLinks,
    },
    targets,
    qualityAreas,
    evidence: { sourceCitedLinks, deckOnlyLinks, nonDeckCitedLinks, independentlySupportedLinks },
    aliases,
    cautions,
    nutrientGaps,
    regionalTagsTracked: false,
    measuredNutrientPairs,
  };
}
