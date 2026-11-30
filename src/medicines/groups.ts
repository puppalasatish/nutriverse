import type { MedicineGroup } from '../data/schema.ts';

export const GROUP_COLOR: Record<MedicineGroup, string> = {
  'pain-fever': '#f87171',
  'cold-flu': '#60a5fa',
  allergy: '#c084fc',
  'cough-throat': '#fbbf24',
  'acidity-gas': '#34d399',
  'loose-motions': '#fb923c',
  constipation: '#a3e635',
  'muscle-pain': '#f472b6',
  'headache-balm': '#facc15',
  supplement: '#22d3ee',
};

export const GROUP_LABEL: Record<MedicineGroup, string> = {
  'pain-fever': 'Pain & fever',
  'cold-flu': 'Cold & flu',
  allergy: 'Allergy',
  'cough-throat': 'Cough & throat',
  'acidity-gas': 'Acidity & gas',
  'loose-motions': 'Loose motions',
  constipation: 'Constipation',
  'muscle-pain': 'Muscle & joint pain',
  'headache-balm': 'Balms & rubs',
  supplement: 'Supplements',
};
