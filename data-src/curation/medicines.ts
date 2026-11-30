import type { Medicine } from '../../src/data/schema.ts';
import { concernIdFor, RESEARCH, tidy } from './research.ts';
import { MEDICINE_SOURCE_IDS } from './sources.ts';

export type MedicineSeed = Omit<Medicine, 'sourceRefs'> & { sources: string[] };

/**
 * Ingredient name → stable key. Order matters: the first match wins, so more
 * specific names (levocetirizine, calcium pantothenate, peppermint oil) come
 * before the generic ones they contain.
 */
const INGREDIENT_KEYS: [RegExp, string][] = [
  [/paracetamol/i, 'paracetamol'],
  [/ibuprofen/i, 'ibuprofen'],
  [/aspirin|acetylsalicylic/i, 'aspirin'],
  [/diclofenac/i, 'diclofenac'],
  [/caffeine/i, 'caffeine'],
  [/chlorphen/i, 'chlorphenamine'],
  [/phenylephrine/i, 'phenylephrine'],
  [/diphenhydramine/i, 'diphenhydramine'],
  [/levocetirizine/i, 'levocetirizine'],
  [/cetirizine/i, 'cetirizine'],
  [/fexofenadine/i, 'fexofenadine'],
  [/hyoscine/i, 'hyoscine-butylbromide'],
  [/methyl salicylate|wintergreen|gaultheria|gandhapura/i, 'methyl-salicylate'],
  [/peppermint/i, 'peppermint-oil'],
  [/spearmint/i, 'spearmint-oil'],
  [/menthol|mentha|pudin|mint extract/i, 'menthol'],
  [/camphor|karpoor|karpura/i, 'camphor'],
  [/eucalyptus|nilgiri/i, 'eucalyptus-oil'],
  [/thymol|ajwain/i, 'thymol'],
  [/turpentine/i, 'turpentine-oil'],
  [/linseed/i, 'linseed-oil'],
  [/dichlorobenzyl/i, 'dichlorobenzyl-alcohol'],
  [/amylmetacresol/i, 'amylmetacresol'],
  [/ammonium chloride/i, 'ammonium-chloride'],
  [/sodium citrate/i, 'sodium-citrate'],
  [/aluminium hydroxide/i, 'aluminium-hydroxide'],
  [/magnesium aluminium silicate/i, 'magnesium-aluminium-silicate'],
  [/magnesium hydroxide/i, 'magnesium-hydroxide'],
  [/simethicone|dimethicone/i, 'simeticone'],
  [/sodium bicarbonate|svarjiksara/i, 'sodium-bicarbonate'],
  [/citric acid|nimbukamlam/i, 'citric-acid'],
  [/sodium chloride/i, 'sodium-chloride'],
  [/potassium chloride/i, 'potassium-chloride'],
  [/dextrose/i, 'dextrose'],
  [/loperamide/i, 'loperamide'],
  [/ispaghula|psyllium/i, 'ispaghula'],
  [/bisacodyl/i, 'bisacodyl'],
  [/pantothen/i, 'vitamin-b5'],
  [/ascorb/i, 'vitamin-c'],
  [/cholecalciferol|vitamin d3/i, 'vitamin-d'],
  [/calcium/i, 'calcium'],
  [/thiamine/i, 'vitamin-b1'],
  [/riboflavin/i, 'vitamin-b2'],
  [/pyridox/i, 'vitamin-b6'],
  [/cobalamin|b12/i, 'vitamin-b12'],
  [/niacin/i, 'vitamin-b3'],
  [/folic/i, 'folic-acid'],
  [/biotin/i, 'biotin'],
];

function ingredientKey(name: string, medicine: string): string {
  const hit = INGREDIENT_KEYS.find(([re]) => re.test(name));
  if (!hit) throw new Error(`medicine ${medicine}: no ingredient key for "${name}"`);
  return hit[1];
}

export const MEDICINE_SEEDS: MedicineSeed[] = RESEARCH.medicines.map((m) => ({
  id: m.id,
  brand: m.brand,
  otherNames: m.otherBrands,
  group: m.category as Medicine['group'],
  form: m.form,
  activeIngredients: m.activeIngredients.map((a) => ({ name: a.name, strength: a.strength || null })),
  ingredientKeys: [...new Set(m.activeIngredients.map((a) => ingredientKey(a.name, m.id)))],
  usedFor: m.commonlyUsedFor.map(tidy),
  access: m.access,
  status: tidy(m.prescriptionNote),
  drowsy: m.drowsy,
  cautions: m.keyCautions.map(tidy),
  avoidIf: m.avoidIf.map(tidy),
  kidsNote: m.kidsNote ? tidy(m.kidsNote) : null,
  pregnancyNote: m.pregnancyNote ? tidy(m.pregnancyNote) : null,
  verificationNote: m.verificationNote ? tidy(m.verificationNote) : null,
  relatedConcernIds: [...new Set(m.relatedConcernIds.map(concernIdFor))],
  sources: MEDICINE_SOURCE_IDS.get(m.id) ?? [],
}));
