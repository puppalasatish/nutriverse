import type { Concern, Food, Nutrient, Relationship, Source, SourceRef } from '../../src/data/schema.ts';
import { PLANNING_GOALS, PLANNING_SOURCES } from './planningGoals.ts';

/** Match documented ingredient identities or measured nutrient pairs, never symptom keywords. */
export function expandFoodGoals(foods: Food[], nutrients: Nutrient[], concerns: Concern[], relationships: Relationship[], sources: Source[]) {
  sources.push(...PLANNING_SOURCES);
  const bySource = new Map(sources.map(s => [s.id, s]));
  const byNutrient = new Map(nutrients.map(n => [n.id, n]));

  for (const goal of PLANNING_GOALS) {
    const goalRefs = goal.sources.map(sourceId => {
      if (!bySource.get(sourceId)?.url) throw new Error(`${goal.id}: missing guidance source ${sourceId}`);
      return { sourceId };
    });
    const keyNutrients = goal.nutrients;
    for (const id of keyNutrients) if (!byNutrient.has(id)) throw new Error(`${goal.id}: unknown nutrient criterion "${id}"`);
    const measured = goal.nutrients.length > 0;
    const rows: Relationship[] = [];
    for (const food of foods) {
      if (!goal.accepts(food) || food.id === 'ors') continue;
      // Do not infer a wellness relationship from deck mentions, proxy species,
      // or 100 g of a seasoning/oil that is normally used by the spoonful.
      if (measured && (food.composition?.match === 'proxy' || food.group === 'kitchen')) continue;
      const pairs = food.nutrientEvidence.filter(e => e.origin === 'composition' && e.amount !== null && keyNutrients.includes(e.nutrientId));
      if (measured && !pairs.length) continue;
      const matched = [...new Set(pairs.map(e => e.nutrientId))];
      const identityRefs: SourceRef[] = measured
        ? [...new Set(pairs.map(e => e.sourceId))].map(sourceId => ({ sourceId }))
        : food.composition?.match === 'exact' ? [{ sourceId: food.composition.sourceId }] : food.sourceRefs.slice(0, 1);
      const labels = matched.map(n => byNutrient.get(n)!.shortName).join(', ');
      rows.push({
        concernId: goal.id, foodId: food.id, nutrients: matched, origin: measured ? 'nutrient' : 'curated',
        evidenceLevel: measured ? 'nutrient-basis' : 'guideline', relevanceScore: measured ? Math.min(0.82, 0.70 + matched.length * 0.035) : 0.75,
        reason: measured
          ? `${food.composition?.match === 'close' ? 'A related preparation' : 'The cited preparation'} of ${food.name} provides ${labels}; this is a composition match.`
          : `${food.name} fits this ingredient choice: ${goal.name.toLowerCase()}.`,
        caution: null, sourceRefs: [...identityRefs, ...goalRefs],
      });
    }
    if (!rows.length) throw new Error(`Planning goal "${goal.id}" has no documented matches`);
    concerns.push({
      id: goal.id, name: goal.name, headline: goal.name, kind: goal.clinicalNote ? 'condition' : 'goal', icon: measured ? '🔎' : '🥗',
      planningBasis: goal.clinicalNote ? 'condition-guidance' : measured ? 'nutrient-role' : 'ingredient',
      aliases: goal.id === 'everyday-variety' ? [goal.alias, 'no issues', 'no health issues', 'general wellness', 'balanced meals', 'general'] : [goal.alias],
      description: goal.rationale, notice: goal.clinicalNote ?? (measured ? 'Based on food composition and normal nutrient roles, not evidence that eating this food will treat symptoms.' : 'A meal-planning idea based on dietary guidance, not a medical diet.'),
      keyNutrients, avoidOrLimit: [], lifestyleTips: [], escalationRules: goal.escalation ? [goal.escalation] : [], guidance: [], labTests: [], medicineIds: [],
      related: [], chip: false, sourceRefs: goalRefs,
    });
    relationships.push(...rows);
  }
}
