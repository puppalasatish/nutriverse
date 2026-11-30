import type { Source } from '../../src/data/schema.ts';
import { RESEARCH, tidy } from './research.ts';

const KINDS: Record<string, Source['kind']> = {
  guideline: 'guideline',
  'composition-table': 'composition-table',
  factsheet: 'factsheet',
  'condition-guide': 'condition-guide',
  'medicine-guide': 'medicine-guide',
  helpline: 'helpline',
};

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

function fromResearch(): Source[] {
  return RESEARCH.sources.map((s) => {
    const kind = s.publisher === 'Wikipedia' && s.kind !== 'helpline' ? 'reference' : KINDS[s.kind];
    if (!kind) throw new Error(`source ${s.id}: unknown kind ${s.kind}`);
    const year = s.year == null || s.year === '' ? null : Number(s.year);
    return {
      id: s.id,
      title: tidy(s.title),
      publisher: s.publisher,
      kind,
      url: s.url,
      year: Number.isFinite(year) ? year : null,
      note: s.note ? tidy(s.note) : null,
    };
  });
}

const base: Source[] = [
  {
    id: 'deck',
    title: 'FOOD_VIT_MIN_PPT_V5 — Food, Vitamins & Minerals deck',
    publisher: 'Project source deck',
    kind: 'deck',
    url: null,
    year: null,
    note: 'Food photos, decoded food cards and wellness boards were extracted from this 272-slide deck. Supplementary items are curated separately; ORS uses an original illustration. Deck provenance is not clinical validation.',
  },
  ...fromResearch(),
  {
    id: 'nhs-tiredness',
    title: 'Tiredness and fatigue',
    publisher: 'NHS',
    kind: 'condition-guide',
    url: 'https://www.nhs.uk/symptoms/tiredness-and-fatigue/',
    year: null,
    note: null,
  },
];

/**
 * Product and guide pages cited by individual medicines. Pages already in the
 * shared list reuse that id; others get an id derived from the URL.
 */
const byUrl = new Map(base.filter((s) => s.url).map((s) => [s.url!, s.id]));
const productSources: Source[] = [];
export const MEDICINE_SOURCE_IDS = new Map<string, string[]>();
for (const m of RESEARCH.medicines) {
  const ids: string[] = [];
  for (const s of m.sources) {
    let id = byUrl.get(s.url);
    if (!id) {
      const path = new URL(s.url).pathname.split('/').filter(Boolean).at(-1) ?? m.id;
      id = slug(`${s.publisher.replace(/^tata\s+/i, '')}-${path}`).slice(0, 70).replace(/-+$/, '');
      const nhs = /nhs/i.test(s.publisher);
      productSources.push({
        id,
        title: tidy(s.title),
        publisher: s.publisher,
        kind: nhs ? 'medicine-guide' : /wikipedia|medlineplus/i.test(s.publisher) ? 'reference' : 'product-page',
        url: s.url,
        year: null,
        note: null,
      });
      byUrl.set(s.url, id);
    }
    if (!ids.includes(id)) ids.push(id);
  }
  MEDICINE_SOURCE_IDS.set(m.id, ids);
}

export const SOURCE_SEEDS: Source[] = [...base, ...productSources];
