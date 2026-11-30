import type { DataIndex } from '../data/dataIndex.ts';
import type { Concern, ConcernKind, Nutrient } from '../data/schema.ts';
import { normalize } from '../search/normalize.ts';
import { GENERAL_GOAL_ID, GENERAL_NUTRIENT_ID, realConcernIds, realNutrientIds } from './plan.ts';

const MAX_QUERY_LENGTH = 200;

const CONCERN_KIND_LABEL: Record<ConcernKind, string> = {
  wellness: 'Wellness',
  symptom: 'Symptom',
  condition: 'Condition',
  'womens-health': "Women's health",
  'life-stage': 'Life stage',
  goal: 'Goal',
  organ: 'Body system',
};

export interface PickerOption {
  id: string;
  label: string;
  detail: string;
  searchText: string;
}

/** Every typed word must appear somewhere in the option ("sleep better" finds "Better sleep"). */
export function optionMatches(option: PickerOption, filter: string): boolean {
  const words = normalize(filter).split(' ').filter(Boolean);
  return words.every((w) => option.searchText.includes(w));
}

export const GENERAL_GOAL: PickerOption = {
  id: GENERAL_GOAL_ID,
  label: 'No specific issue',
  detail: 'General wellness \u00b7 balanced everyday foods',
  searchText: normalize('no specific issue no issues none nothing no problem no concerns general wellness overall health healthy fine balanced everyday'),
};

export const GENERAL_NUTRIENT: PickerOption = {
  id: GENERAL_NUTRIENT_ID,
  label: 'General \u00b7 balanced mix',
  detail: 'No particular nutrient \u00b7 variety across food groups',
  searchText: normalize('general balanced mix all nutrients any nutrient everything no preference no specific nutrient none variety'),
};

const PLANNING_BASIS_LABEL: Record<NonNullable<Concern['planningBasis']>, string> = {
  ingredient: 'Food planning',
  'nutrient-role': 'Nutrient role',
  'condition-guidance': 'Health guidance',
};

/** "Health guidance \u00b7 Condition": says how the catalogue backs the goal, then what kind of goal it is. */
export function concernDetail(concern: Pick<Concern, 'kind' | 'planningBasis'>): string {
  const kind = CONCERN_KIND_LABEL[concern.kind];
  return concern.planningBasis ? `${PLANNING_BASIS_LABEL[concern.planningBasis]} \u00b7 ${kind}` : kind;
}

export function nutrientDetail(nutrient: Nutrient): string {
  const kind = nutrient.kind === 'macro' ? 'Macronutrient' : nutrient.kind.charAt(0).toUpperCase() + nutrient.kind.slice(1);
  return `${kind} \u00b7 ${nutrient.shortName}`;
}

/** Human-readable text for an exact guided search; the selected IDs travel separately. */
export function buildGuidedQuery(index: DataIndex, concernIds: string[], nutrientIds: string[]): string {
  const concerns = realConcernIds(concernIds)
    .map((id) => index.concerns.get(id)?.name)
    .filter((name): name is string => Boolean(name));
  const nutrients = realNutrientIds(nutrientIds)
    .map((id) => index.nutrients.get(id)?.name)
    .filter((name): name is string => Boolean(name));
  if (!concerns.length && !nutrients.length) return '';
  const query = concerns.length ? [...concerns, ...nutrients].join('; ') : `foods rich in ${nutrients.join(' and ')}`;
  return query.length > MAX_QUERY_LENGTH ? '' : query;
}
