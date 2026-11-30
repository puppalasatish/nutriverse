import { readFileSync } from 'node:fs';
import type { Medicine } from '../../src/data/schema.ts';

/**
 * Typed view of data-src/research/otc-and-sources.json — web research on
 * common Indian over-the-counter products, public-health sources (ICMR-NIN,
 * WHO, NHS, NIH ODS) and cited concern notes. URLs were checked when the
 * research was done; see the README for the verification notes.
 */
export interface ResearchSource {
  id: string;
  title: string;
  publisher: string;
  url: string | null;
  year?: string | number | null;
  kind: string;
  note?: string;
}

export interface ResearchMedicine {
  id: string;
  access: Medicine['access'];
  brand: string;
  otherBrands: string[];
  form: string;
  category: string;
  activeIngredients: { name: string; strength: string | null }[];
  commonlyUsedFor: string[];
  relatedConcernIds: string[];
  keyCautions: string[];
  avoidIf: string[];
  drowsy: boolean;
  kidsNote?: string | null;
  pregnancyNote?: string | null;
  prescriptionNote: string;
  verificationNote?: string;
  sources: { title: string; url: string; publisher: string }[];
}

export interface ResearchConcernNote {
  concernId: string;
  notes: { text: string; sourceId: string }[];
  seekCareIf: { text: string; sourceId: string }[];
}

interface Research {
  generatedAt: string;
  medicines: ResearchMedicine[];
  sources: ResearchSource[];
  concernNotes: ResearchConcernNote[];
}

export const RESEARCH = JSON.parse(
  readFileSync(new URL('../research/otc-and-sources.json', import.meta.url), 'utf8'),
) as Research;

/** The research is ASCII-only; restore typographic dashes for display. */
export const tidy = (s: string) => s.replace(/ - /g, ' – ').replace(/(\d)-(\d)/g, '$1–$2');

/** Research concern ids that differ from this app's concern ids. */
export const RESEARCH_CONCERN_IDS: Record<string, string> = {
  dehydration: 'hydration',
  'post-workout': 'workout-recovery',
  indigestion: 'digestion',
  'bone-health': 'bones',
  'low-energy': 'energy',
};
export const concernIdFor = (id: string) => RESEARCH_CONCERN_IDS[id] ?? id;
