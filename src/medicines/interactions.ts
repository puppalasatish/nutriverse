import type { Medicine } from '../data/schema.ts';

export type InteractionLevel = 'danger' | 'warn' | 'info';

export interface Interaction {
  id: string;
  level: InteractionLevel;
  title: string;
  text: string;
  medicineIds: string[];
}

const TOPICAL_FORMS = /\b(?:balm|gel|ointment|cream|spray|roll-?on|rub)\b/i;
export const isTopical = (m: Medicine) => TOPICAL_FORMS.test(m.form) || m.group === 'headache-balm';

const NSAIDS = ['ibuprofen', 'aspirin', 'diclofenac', 'naproxen', 'mefenamic-acid', 'aceclofenac'];
const ANTIHISTAMINES = ['chlorphenamine', 'diphenhydramine', 'cetirizine', 'levocetirizine', 'fexofenadine'];
const DECONGESTANTS = ['phenylephrine', 'pseudoephedrine'];
const ANTACIDS = ['aluminium-hydroxide', 'magnesium-hydroxide', 'sodium-bicarbonate', 'magnesium-aluminium-silicate'];
const LAXATIVES = ['bisacodyl', 'ispaghula'];

const has = (m: Medicine, keys: string[]) => m.ingredientKeys.some((k) => keys.includes(k));
export const shortBrand = (m: Medicine) => m.brand.replace(/\s*\(.*?\)\s*/g, ' ').trim();
const names = (ms: Medicine[]) => ms.map(shortBrand).join(' + ');

/**
 * Flags common, preventable mistakes when people combine everyday medicines —
 * above all the same ingredient hidden in two brands. It is a safety net,
 * not a full drug-interaction database.
 */
export function checkInteractions(selected: Medicine[]): Interaction[] {
  const out: Interaction[] = [];
  const oral = selected.filter((m) => !isTopical(m));

  const para = oral.filter((m) => m.ingredientKeys.includes('paracetamol'));
  if (para.length >= 2) {
    out.push({
      id: 'double-paracetamol',
      level: 'danger',
      title: 'Paracetamol twice',
      text: `${names(para)} all contain paracetamol. Taking them together can push you past the safe limit (no more than 4 g a day for adults — less if you drink alcohol, weigh under 50 kg or have liver problems), and a paracetamol overdose damages the liver without early warning signs. Choose one.`,
      medicineIds: para.map((m) => m.id),
    });
  }

  const nsaidOral = oral.filter((m) => has(m, NSAIDS));
  if (nsaidOral.length >= 2) {
    out.push({
      id: 'double-nsaid',
      level: 'danger',
      title: 'Two anti-inflammatory painkillers',
      text: `${names(nsaidOral)} are both NSAIDs. Together they raise the risk of stomach bleeding and kidney strain without better pain relief.`,
      medicineIds: nsaidOral.map((m) => m.id),
    });
  }
  const nsaidTopical = selected.filter((m) => isTopical(m) && has(m, NSAIDS));
  if (nsaidOral.length && nsaidTopical.length) {
    out.push({
      id: 'nsaid-oral-topical',
      level: 'info',
      title: 'Painkiller tablet plus painkiller gel',
      text: `${names([...nsaidOral, ...nsaidTopical])}: the gel adds a little more NSAID. Usually fine for a few days on a small area, but ask a pharmacist if you use it often.`,
      medicineIds: [...nsaidOral, ...nsaidTopical].map((m) => m.id),
    });
  }

  const antihist = oral.filter((m) => has(m, ANTIHISTAMINES));
  if (antihist.length >= 2) {
    out.push({
      id: 'double-antihistamine',
      level: 'warn',
      title: 'Two antihistamines',
      text: `${names(antihist)} each contain an antihistamine. Doubling up rarely helps and adds drowsiness, dry mouth and dizziness. Do not drive after taking them.`,
      medicineIds: antihist.map((m) => m.id),
    });
  }

  const drowsy = oral.filter((m) => m.drowsy);
  if (drowsy.length >= 2 && antihist.length < 2) {
    out.push({
      id: 'drowsy-stack',
      level: 'warn',
      title: 'Drowsiness adds up',
      text: `${names(drowsy)} can each make you sleepy. Together the effect is stronger — avoid alcohol, driving and machinery.`,
      medicineIds: drowsy.map((m) => m.id),
    });
  }

  const decon = oral.filter((m) => has(m, DECONGESTANTS));
  if (decon.length >= 2) {
    out.push({
      id: 'double-decongestant',
      level: 'warn',
      title: 'Two decongestants',
      text: `${names(decon)} each contain phenylephrine, which can raise blood pressure and heart rate. Avoid doubling up, especially with high BP, heart or thyroid problems.`,
      medicineIds: decon.map((m) => m.id),
    });
  }

  const caffeine = oral.filter((m) => m.ingredientKeys.includes('caffeine'));
  if (caffeine.length >= 2) {
    out.push({
      id: 'double-caffeine',
      level: 'info',
      title: 'Extra caffeine',
      text: `${names(caffeine)} each contain caffeine. Together with tea or coffee it can cause jitters, a racing heart or poor sleep.`,
      medicineIds: caffeine.map((m) => m.id),
    });
  }

  const stopper = oral.filter((m) => m.ingredientKeys.includes('loperamide'));
  const laxative = oral.filter((m) => has(m, LAXATIVES));
  if (stopper.length && laxative.length) {
    out.push({
      id: 'opposite-gut',
      level: 'warn',
      title: 'These work in opposite directions',
      text: `${names([...stopper, ...laxative])}: one slows the gut, the other speeds it up. Taking both makes little sense — check with a pharmacist.`,
      medicineIds: [...stopper, ...laxative].map((m) => m.id),
    });
  }

  const antacid = oral.filter((m) => has(m, ANTACIDS));
  const others = oral.filter((m) => !has(m, ANTACIDS) && m.group !== 'loose-motions' && m.group !== 'cough-throat');
  if (antacid.length && others.length) {
    out.push({
      id: 'antacid-spacing',
      level: 'info',
      title: 'Space out antacids',
      text: `${names(antacid)} can reduce how well some tablets are absorbed. Keep about 2 hours between the antacid and ${names(others)}.`,
      medicineIds: [...antacid, ...others].map((m) => m.id),
    });
  }

  // Catch-all: any other active ingredient present in two oral products.
  const reported = new Set(['paracetamol', 'caffeine', ...NSAIDS, ...ANTIHISTAMINES, ...DECONGESTANTS, ...ANTACIDS, 'simeticone']);
  const byKey = new Map<string, Medicine[]>();
  for (const m of oral) for (const k of m.ingredientKeys) if (!reported.has(k)) byKey.set(k, [...(byKey.get(k) ?? []), m]);
  for (const [key, ms] of byKey) {
    if (ms.length < 2) continue;
    const label = key.replace(/-/g, ' ');
    out.push({
      id: `double-${key}`,
      level: 'warn',
      title: `${label[0]!.toUpperCase()}${label.slice(1)} twice`,
      text: `${names(ms)} share the same active ingredient (${label}). Check the total dose before combining.`,
      medicineIds: ms.map((m) => m.id),
    });
  }

  const order: Record<InteractionLevel, number> = { danger: 0, warn: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}
