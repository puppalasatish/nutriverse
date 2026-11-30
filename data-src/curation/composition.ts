/**
 * Composition rules: when a measured USDA FoodData Central value is high enough
 * to link a food to a nutrient topic. Values are per 100 g of the cited record.
 *
 * Reference intakes are the EU nutrient reference values (Regulation (EU)
 * No 1169/2011, Annex XIII); "source"/"high" follow the EU nutrition-claim
 * conditions (Regulation (EC) No 1924/2006, Annex) — 15% of the reference per
 * 100 g for a source (7.5% per 100 ml for drinks), twice that for high.
 * Choline uses the US Daily Value; the amino-acid rules use the WHO/FAO/UNU
 * 2007 adult requirements for a 70 kg adult.
 */

export type Unit = 'g' | 'mg' | 'µg';

/** USDA nutrient numbers read from each record (per 100 g). */
export const USDA_NUTRIENTS: Record<string, { name: string; unit: Unit | 'kcal' }> = {
  '203': { name: 'Protein', unit: 'g' },
  '204': { name: 'Total fat', unit: 'g' },
  '205': { name: 'Carbohydrate, by difference', unit: 'g' },
  '208': { name: 'Energy', unit: 'kcal' },
  '255': { name: 'Water', unit: 'g' },
  '262': { name: 'Caffeine', unit: 'mg' },
  '269': { name: 'Total sugars', unit: 'g' },
  '291': { name: 'Fibre, total dietary', unit: 'g' },
  '301': { name: 'Calcium', unit: 'mg' },
  '303': { name: 'Iron', unit: 'mg' },
  '304': { name: 'Magnesium', unit: 'mg' },
  '305': { name: 'Phosphorus', unit: 'mg' },
  '306': { name: 'Potassium', unit: 'mg' },
  '307': { name: 'Sodium', unit: 'mg' },
  '309': { name: 'Zinc', unit: 'mg' },
  '312': { name: 'Copper', unit: 'mg' },
  '315': { name: 'Manganese', unit: 'mg' },
  '317': { name: 'Selenium', unit: 'µg' },
  '320': { name: 'Vitamin A, RAE', unit: 'µg' },
  '321': { name: 'Beta-carotene', unit: 'µg' },
  '323': { name: 'Vitamin E (alpha-tocopherol)', unit: 'mg' },
  '328': { name: 'Vitamin D (D2 + D3)', unit: 'µg' },
  '337': { name: 'Lycopene', unit: 'µg' },
  '338': { name: 'Lutein + zeaxanthin', unit: 'µg' },
  '401': { name: 'Vitamin C', unit: 'mg' },
  '404': { name: 'Thiamin', unit: 'mg' },
  '405': { name: 'Riboflavin', unit: 'mg' },
  '406': { name: 'Niacin', unit: 'mg' },
  '410': { name: 'Pantothenic acid', unit: 'mg' },
  '415': { name: 'Vitamin B6', unit: 'mg' },
  '417': { name: 'Folate, total', unit: 'µg' },
  '418': { name: 'Vitamin B12', unit: 'µg' },
  '421': { name: 'Choline, total', unit: 'mg' },
  '430': { name: 'Vitamin K (phylloquinone)', unit: 'µg' },
  '501': { name: 'Tryptophan', unit: 'g' },
  '505': { name: 'Lysine', unit: 'g' },
  '578': { name: 'Vitamin B12, added', unit: 'µg' },
  '606': { name: 'Fatty acids, total saturated', unit: 'g' },
  '619': { name: '18:3 undifferentiated', unit: 'g' },
  '621': { name: '22:6 n-3 (DHA)', unit: 'g' },
  '629': { name: '20:5 n-3 (EPA)', unit: 'g' },
  '645': { name: 'Fatty acids, total monounsaturated', unit: 'g' },
  '646': { name: 'Fatty acids, total polyunsaturated', unit: 'g' },
  '851': { name: '18:3 n-3 c,c,c (ALA)', unit: 'g' },
};

export type Values = Record<string, number>;

export interface RuleResult {
  amount: number | null;
  unit: Unit | null;
  percentReference: number | null;
  level: 'source' | 'high';
  note: string | null;
}

export interface NutrientRule {
  nutrientId: string;
  /** Human-readable rule shown with the nutrient. */
  threshold: string;
  /** Sources for the threshold (ids in the dataset's source list). */
  sources: string[];
  /** Per-100 g amount for the rule's main measure, or null when it is missing. */
  measure: (v: Values) => { amount: number; unit: Unit; note?: string } | null;
  /** Reference value in `unit`, used for percentReference; null if there is none. */
  reference: number | null;
  /** Classifies the per-100 g values; null when the food does not qualify. */
  level: (v: Values, amount: number, liquid: boolean) => 'source' | 'high' | null;
  /** Amount one typical serving must reach (in `unit`) so pinch-sized foods do not qualify. */
  servingMinimum: number | null;
}

const has = (v: Values, n: string) => typeof v[n] === 'number';
const energyShare = (v: Values, grams: number, kcalPerGram: number) =>
  has(v, '208') && v['208']! > 0 ? (grams * kcalPerGram) / v['208']! : 0;

const EU = ['eu-nrv-2011', 'eu-nutrition-claims-2006'];

/** EU NRV-based vitamin/mineral rule: source ≥15% NRV per 100 g (7.5% for drinks), high ≥2×. */
function nrv(nutrientId: string, number: string, unit: Unit, reference: number, label: string, sources = EU): NutrientRule {
  return {
    nutrientId,
    threshold: `Source: ≥15% of the reference intake (${label}) per 100 g — 7.5% for drinks — and ≥5% in a typical serving; high: twice the source level.`,
    sources: [...sources, 'usda-sr-legacy'],
    measure: (v) => (has(v, number) ? { amount: v[number]!, unit } : null),
    reference,
    level: (_v, amount, liquid) => {
      const pct = (amount / reference) * 100;
      const source = liquid ? 7.5 : 15;
      return pct >= 2 * source ? 'high' : pct >= source ? 'source' : null;
    },
    servingMinimum: reference * 0.05,
  };
}

function fixed(
  nutrientId: string,
  measure: NutrientRule['measure'],
  source: number,
  high: number,
  threshold: string,
  sources: string[],
  reference: number | null = null,
): NutrientRule {
  return {
    nutrientId,
    threshold,
    sources: [...sources, 'usda-sr-legacy'],
    measure,
    reference,
    level: (_v, amount) => (amount >= high ? 'high' : amount >= source ? 'source' : null),
    servingMinimum: source / 3,
  };
}

const single =
  (number: string, unit: Unit, scale = 1) =>
  (v: Values) =>
    has(v, number) ? { amount: v[number]! * scale, unit } : null;

const ala = (v: Values) =>
  has(v, '851')
    ? { amount: v['851']!, unit: 'g' as const }
    : has(v, '619')
      ? { amount: v['619']!, unit: 'g' as const, note: 'USDA reports total 18:3 fatty acids for this record; almost all is ALA in plant foods.' }
      : null;
const epaDha = (v: Values) =>
  has(v, '629') || has(v, '621') ? { amount: ((v['629'] ?? 0) + (v['621'] ?? 0)) * 1000, unit: 'mg' as const } : null;
const fattyAcids = (v: Values) => (v['606'] ?? 0) + (v['645'] ?? 0) + (v['646'] ?? 0);
const per100kcal = (v: Values, amount: number) => (has(v, '208') && v['208']! > 0 ? (amount * 100) / v['208']! : amount);

export const NUTRIENT_RULES: NutrientRule[] = [
  {
    nutrientId: 'protein',
    threshold: 'Source: protein gives ≥12% of the energy and ≥5 g per 100 g; high: ≥20% of the energy and ≥10 g per 100 g.',
    sources: ['eu-nutrition-claims-2006', 'usda-sr-legacy'],
    measure: single('203', 'g'),
    reference: 50,
    level: (v, g) => {
      const share = energyShare(v, g, 4);
      return share >= 0.2 && g >= 10 ? 'high' : share >= 0.12 && g >= 5 ? 'source' : null;
    },
    servingMinimum: 2.5,
  },
  fixed('fiber', single('291', 'g'), 3, 6, 'Source: ≥3 g fibre per 100 g; high: ≥6 g per 100 g.', ['eu-nutrition-claims-2006'], 25),
  {
    nutrientId: 'complex-carbs',
    threshold: 'Carbohydrate gives ≥40% of the energy, with ≥3 g fibre per 100 g and sugars no more than a quarter of the carbohydrate; high when fibre is ≥6 g.',
    sources: ['usda-sr-legacy'],
    measure: single('205', 'g'),
    reference: null,
    level: (v, carbs) => {
      if (!has(v, '291') || !has(v, '269')) return null;
      if (energyShare(v, carbs, 4) < 0.4 || v['291']! < 3 || v['269']! > carbs * 0.25) return null;
      return v['291']! >= 6 ? 'high' : 'source';
    },
    servingMinimum: 5,
  },
  {
    nutrientId: 'healthy-fats',
    threshold: 'High unsaturated fat: ≥70% of the fatty acids are unsaturated and they give >20% of the energy (≥3 g fat per 100 g).',
    sources: ['eu-nutrition-claims-2006', 'usda-sr-legacy'],
    measure: (v) => (has(v, '645') && has(v, '646') ? { amount: v['645']! + v['646']!, unit: 'g' } : null),
    reference: null,
    level: (v, unsat) => {
      const fa = fattyAcids(v);
      return (v['204'] ?? 0) >= 3 && fa > 0 && unsat / fa >= 0.7 && energyShare(v, unsat, 9) > 0.2 ? 'high' : null;
    },
    servingMinimum: 1,
  },
  {
    nutrientId: 'monounsaturated-fat',
    threshold: 'High monounsaturated fat: ≥45% of the fatty acids are monounsaturated and they give >20% of the energy.',
    sources: ['eu-nutrition-claims-2006', 'usda-sr-legacy'],
    measure: single('645', 'g'),
    reference: null,
    level: (v, mufa) => {
      const fa = fattyAcids(v);
      return fa > 0 && mufa / fa >= 0.45 && energyShare(v, mufa, 9) > 0.2 ? 'high' : null;
    },
    servingMinimum: 1,
  },
  {
    nutrientId: 'polyunsaturated-fat',
    threshold: 'High polyunsaturated fat: ≥45% of the fatty acids are polyunsaturated and they give >20% of the energy.',
    sources: ['eu-nutrition-claims-2006', 'usda-sr-legacy'],
    measure: single('646', 'g'),
    reference: null,
    level: (v, pufa) => {
      const fa = fattyAcids(v);
      return fa > 0 && pufa / fa >= 0.45 && energyShare(v, pufa, 9) > 0.2 ? 'high' : null;
    },
    servingMinimum: 1,
  },
  {
    nutrientId: 'ala',
    threshold: 'Source: ≥0.3 g ALA per 100 g and per 100 kcal; high: ≥0.6 g.',
    sources: ['eu-nutrition-claims-2006', 'ods-omega-3', 'usda-sr-legacy'],
    measure: ala,
    reference: null,
    level: (v, g) => {
      const low = Math.min(g, per100kcal(v, g));
      return low >= 0.6 ? 'high' : low >= 0.3 ? 'source' : null;
    },
    servingMinimum: 0.1,
  },
  {
    nutrientId: 'epa-dha',
    threshold: 'Source: ≥40 mg EPA + DHA per 100 g and per 100 kcal; high: ≥80 mg.',
    sources: ['eu-nutrition-claims-2006', 'ods-omega-3', 'usda-sr-legacy'],
    measure: epaDha,
    reference: null,
    level: (v, mg) => {
      const low = Math.min(mg, per100kcal(v, mg));
      return low >= 80 ? 'high' : low >= 40 ? 'source' : null;
    },
    servingMinimum: 13,
  },
  fixed('water', single('255', 'g'), 85, 90, 'Water makes up ≥85% of the food by weight; high: ≥90%.', []),
  nrv('vitamin-a', '320', 'µg', 800, '800 µg RAE'),
  {
    ...nrv('beta-carotene', '321', 'µg', 9600, '1,440 µg beta-carotene ≈ 15% of 800 µg RAE at 12:1'),
    threshold: 'Source: ≥1,440 µg beta-carotene per 100 g (≈15% of the 800 µg vitamin A reference at 12 µg beta-carotene : 1 µg RAE) and ≥5% in a typical serving; high: twice that.',
  },
  fixed('lycopene', single('337', 'µg'), 1000, 3000, 'Source: ≥1,000 µg lycopene per 100 g; high: ≥3,000 µg. There is no reference intake, so these are editorial cut-offs.', []),
  fixed(
    'lutein-zeaxanthin',
    single('338', 'µg'),
    1000,
    3000,
    'Source: ≥1,000 µg lutein + zeaxanthin per 100 g; high: ≥3,000 µg. There is no reference intake, so these are editorial cut-offs.',
    [],
  ),
  nrv('vitamin-d', '328', 'µg', 5, '5 µg'),
  nrv('vitamin-e', '323', 'mg', 12, '12 mg'),
  nrv('vitamin-k', '430', 'µg', 75, '75 µg'),
  nrv('vitamin-c', '401', 'mg', 80, '80 mg'),
  nrv('thiamin', '404', 'mg', 1.1, '1.1 mg'),
  nrv('riboflavin', '405', 'mg', 1.4, '1.4 mg'),
  nrv('niacin', '406', 'mg', 16, '16 mg'),
  nrv('vitamin-b6', '415', 'mg', 1.4, '1.4 mg'),
  nrv('pantothenic-acid', '410', 'mg', 6, '6 mg'),
  nrv('folate', '417', 'µg', 200, '200 µg'),
  nrv('vitamin-b12', '418', 'µg', 2.5, '2.5 µg'),
  nrv('choline', '421', 'mg', 550, '550 mg US Daily Value', ['ods-choline']),
  nrv('potassium', '306', 'mg', 2000, '2,000 mg'),
  nrv('calcium', '301', 'mg', 800, '800 mg'),
  nrv('phosphorus', '305', 'mg', 700, '700 mg'),
  nrv('magnesium', '304', 'mg', 375, '375 mg'),
  nrv('iron', '303', 'mg', 14, '14 mg'),
  nrv('zinc', '309', 'mg', 10, '10 mg'),
  nrv('copper', '312', 'mg', 1, '1 mg'),
  nrv('manganese', '315', 'mg', 2, '2 mg'),
  nrv('selenium', '317', 'µg', 55, '55 µg'),
  fixed(
    'tryptophan',
    single('501', 'mg', 1000),
    140,
    280,
    'Source: ≥140 mg per 100 g (half the 280 mg daily requirement of a 70 kg adult, WHO/FAO/UNU 2007); high: ≥280 mg.',
    ['who-protein-2007'],
    280,
  ),
  fixed(
    'lysine',
    single('505', 'mg', 1000),
    1050,
    2100,
    'Source: ≥1,050 mg per 100 g (half the 2,100 mg daily requirement of a 70 kg adult, WHO/FAO/UNU 2007); high: ≥2,100 mg.',
    ['who-protein-2007'],
    2100,
  ),
];

/** Umbrella topics that link when any component qualifies. */
export const UMBRELLA_RULES: Record<string, { components: string[]; threshold: string }> = {
  'omega-3': {
    components: ['ala', 'epa-dha'],
    threshold: 'Linked when a food meets the ALA or the EPA + DHA rule (EU omega-3 claim: ≥0.3 g ALA or ≥40 mg EPA + DHA per 100 g and per 100 kcal).',
  },
  'b-vitamins': {
    components: ['thiamin', 'riboflavin', 'niacin', 'vitamin-b6', 'pantothenic-acid'],
    threshold: 'Linked when a food is a source of at least one of thiamin, riboflavin, niacin, B6 or pantothenic acid.',
  },
};

/** Nutrients US enrichment adds to refined flour and white rice. */
export const ENRICHMENT_NUTRIENTS = ['thiamin', 'riboflavin', 'niacin', 'folate', 'iron'];

/**
 * Nutrients to ignore when the record says they were added — the app is about
 * what a food naturally brings, and Indian fortification differs from the US.
 */
export const FORTIFICATION: { pattern: RegExp; nutrients: string[] }[] = [
  { pattern: /added vitamin d|fortified with vitamin d|vitamin d fortified|with vitamin d added/i, nutrients: ['vitamin-d'] },
  { pattern: /added vitamin a|vitamin a added|with added vitamin a/i, nutrients: ['vitamin-a'] },
  { pattern: /added calcium|calcium fortified|fortified with calcium/i, nutrients: ['calcium'] },
  { pattern: /\benriched\b/i, nutrients: ENRICHMENT_NUTRIENTS },
];

export interface CompositionLink {
  fdcId: number;
  /** exact = same food · close = same food, different form/variety · proxy = nearest analysed relative (no nutrient links). */
  match: 'exact' | 'close' | 'proxy';
  note?: string;
  /** Typical serving in grams when the food's serving text has no weight. */
  servingGrams?: number;
  /** Treat as a drink (EU 7.5% per 100 ml source level). */
  liquid?: boolean;
  /** Nutrients not to link from this record (e.g. US fortification the Indian food lacks). */
  excludeNutrients?: string[];
}

/** USDA records for the deck/curated foods. Foods without an entry have no analysed match. */
export const LEGACY_COMPOSITION: Record<string, CompositionLink> = {
  almonds: { fdcId: 170567, match: 'exact' },
  walnuts: { fdcId: 170187, match: 'exact' },
  cashews: { fdcId: 170162, match: 'exact' },
  pistachios: { fdcId: 170184, match: 'exact' },
  peanuts: { fdcId: 172430, match: 'exact' },
  chilgoza: { fdcId: 170591, match: 'close', note: 'USDA analysed pine nuts in general; chilgoza is the Himalayan Pinus gerardiana.' },
  'dry-coconut': { fdcId: 170170, match: 'close', note: 'Desiccated coconut meat, the nearest analysed form of copra.' },
  dates: { fdcId: 171726, match: 'exact' },
  raisins: { fdcId: 168165, match: 'exact' },
  'dried-figs': { fdcId: 174665, match: 'exact' },
  'dried-apricots': { fdcId: 173941, match: 'exact' },
  prunes: { fdcId: 168162, match: 'exact' },
  mango: { fdcId: 169910, match: 'exact' },
  banana: { fdcId: 173944, match: 'exact' },
  papaya: { fdcId: 169926, match: 'exact' },
  guava: { fdcId: 173044, match: 'exact' },
  orange: { fdcId: 169097, match: 'exact' },
  lemon: { fdcId: 167746, match: 'exact', servingGrams: 45, liquid: true },
  apple: { fdcId: 171688, match: 'exact' },
  pomegranate: { fdcId: 169134, match: 'exact' },
  grapes: { fdcId: 174683, match: 'exact' },
  watermelon: { fdcId: 167765, match: 'exact' },
  muskmelon: { fdcId: 169092, match: 'exact' },
  pineapple: { fdcId: 169124, match: 'exact' },
  jamun: { fdcId: 168150, match: 'exact' },
  chikoo: { fdcId: 167759, match: 'exact' },
  'custard-apple': { fdcId: 168175, match: 'exact' },
  jackfruit: { fdcId: 174687, match: 'exact' },
  litchi: { fdcId: 169086, match: 'exact' },
  kiwi: { fdcId: 168153, match: 'exact' },
  strawberry: { fdcId: 167762, match: 'exact' },
  pear: { fdcId: 169118, match: 'exact' },
  spinach: { fdcId: 168462, match: 'exact' },
  moringa: { fdcId: 168416, match: 'exact' },
  'amaranth-leaves': { fdcId: 168385, match: 'exact' },
  carrot: { fdcId: 170393, match: 'exact' },
  beetroot: { fdcId: 169145, match: 'exact' },
  tomato: { fdcId: 170457, match: 'exact' },
  onion: { fdcId: 170000, match: 'exact' },
  garlic: { fdcId: 169230, match: 'exact' },
  ginger: { fdcId: 169231, match: 'exact' },
  'sweet-potato': { fdcId: 168482, match: 'exact' },
  'bottle-gourd': { fdcId: 169232, match: 'exact' },
  'bitter-gourd': { fdcId: 168393, match: 'exact' },
  okra: { fdcId: 169260, match: 'exact' },
  brinjal: { fdcId: 169228, match: 'exact' },
  broccoli: { fdcId: 170379, match: 'exact' },
  cauliflower: { fdcId: 169986, match: 'exact' },
  cabbage: { fdcId: 169975, match: 'exact' },
  pumpkin: { fdcId: 168448, match: 'exact' },
  'green-peas': { fdcId: 170419, match: 'exact' },
  'french-beans': { fdcId: 169961, match: 'exact' },
  cucumber: { fdcId: 168409, match: 'exact' },
  capsicum: { fdcId: 170108, match: 'exact' },
  mushroom: { fdcId: 169251, match: 'exact' },
  sarson: { fdcId: 169256, match: 'exact' },
  bathua: { fdcId: 169244, match: 'exact' },
  'arbi-leaves': { fdcId: 168487, match: 'exact' },
  'bamboo-shoot': { fdcId: 169210, match: 'exact' },
  'lotus-stem': { fdcId: 169250, match: 'exact' },
  'moong-dal': { fdcId: 174256, match: 'close', note: 'Whole mung beans (dry); the split dal is the same seed without the husk.' },
  'masoor-dal': { fdcId: 174284, match: 'exact' },
  'toor-dal': { fdcId: 172436, match: 'close', note: 'Whole pigeon peas (dry); toor dal is the split, husked seed.' },
  'urad-dal': { fdcId: 174259, match: 'close', note: 'Whole black gram (dry); urad dal is the split seed.' },
  'kabuli-chana': { fdcId: 173756, match: 'exact' },
  'kala-chana': { fdcId: 173756, match: 'close', note: 'USDA analyses chickpeas without separating the desi (kala) type.' },
  rajma: { fdcId: 173744, match: 'exact' },
  lobia: { fdcId: 173758, match: 'exact' },
  soybean: { fdcId: 174270, match: 'exact' },
  sattu: { fdcId: 174288, match: 'close', note: 'Chickpea flour; sattu is flour of roasted chickpeas.' },
  jowar: { fdcId: 169716, match: 'exact' },
  'white-rice': { fdcId: 169756, match: 'exact', note: 'Unenriched long-grain white rice (raw grain).' },
  'brown-rice': { fdcId: 169703, match: 'exact' },
  'whole-wheat-atta': { fdcId: 168893, match: 'exact' },
  oats: { fdcId: 173904, match: 'exact' },
  quinoa: { fdcId: 168874, match: 'exact' },
  barley: { fdcId: 170284, match: 'close', note: 'Pearled barley; whole (hulled) barley has more fibre.' },
  milk: { fdcId: 172217, match: 'close', note: 'Whole milk (3.25% fat) without added vitamins — the nearest analysed match to toned milk (3% fat).', liquid: true },
  curd: { fdcId: 171284, match: 'exact' },
  ghee: { fdcId: 173412, match: 'exact' },
  paneer: {
    fdcId: 2705740,
    match: 'close',
    note: 'FNDDS survey food "Cheese, paneer", a US recipe; its vitamin D reflects US vitamin D-fortified milk, so vitamin D is not linked.',
    excludeNutrients: ['vitamin-d'],
  },
  buttermilk: {
    fdcId: 172225,
    match: 'close',
    note: 'Cultured whole-milk buttermilk; Indian chaas is usually thinner and often salted. Vitamin D is not linked because US buttermilk is usually made from fortified milk.',
    liquid: true,
    excludeNutrients: ['vitamin-d'],
  },
  egg: { fdcId: 171287, match: 'exact' },
  chicken: { fdcId: 171077, match: 'exact' },
  mutton: { fdcId: 175303, match: 'exact', note: 'Goat meat (raw).' },
  prawns: { fdcId: 175179, match: 'exact' },
  clams: { fdcId: 174214, match: 'exact' },
  mackerel: { fdcId: 175119, match: 'close', note: 'Atlantic mackerel.' },
  surmai: { fdcId: 175122, match: 'close', note: 'King mackerel, the species sold as surmai/seer fish.' },
  crab: { fdcId: 174204, match: 'close', note: 'Blue crab.' },
  rohu: { fdcId: 171952, match: 'proxy', note: 'Common carp — USDA has not analysed rohu.' },
  hilsa: { fdcId: 173696, match: 'proxy', note: 'American shad, a relative — USDA has not analysed hilsa.' },
  'indian-mackerel': { fdcId: 173672, match: 'proxy', note: 'Another mackerel species — USDA has not analysed Rastrelliger kanagurta.' },
  sardine: { fdcId: 175139, match: 'proxy', note: 'Atlantic sardine, canned in oil — not the fresh Indian oil sardine.' },
  pomfret: { fdcId: 171951, match: 'proxy', note: 'Butterfish, a relative — USDA has not analysed pomfret.' },
  turmeric: { fdcId: 172231, match: 'exact' },
  cinnamon: { fdcId: 171320, match: 'exact' },
  cardamom: { fdcId: 170919, match: 'exact', servingGrams: 0.5 },
  'black-pepper': { fdcId: 170931, match: 'exact', servingGrams: 0.6 },
  clove: { fdcId: 171321, match: 'exact', servingGrams: 0.2 },
  'red-chilli': { fdcId: 170932, match: 'close', note: 'Ground red (cayenne) pepper; Indian chilli varieties differ in heat and colour.' },
  coriander: { fdcId: 169997, match: 'exact', note: 'Fresh coriander leaves.', servingGrams: 4 },
  'mustard-seeds': { fdcId: 170929, match: 'exact' },
  mint: { fdcId: 173475, match: 'exact' },
  tulsi: { fdcId: 172232, match: 'proxy', note: 'Sweet basil — USDA has not analysed holy basil.' },
  'mustard-oil': { fdcId: 172337, match: 'exact' },
  'groundnut-oil': { fdcId: 171410, match: 'exact' },
  'coconut-oil': { fdcId: 171412, match: 'exact' },
  'sesame-oil': { fdcId: 171016, match: 'exact' },
  'rice-bran-oil': { fdcId: 171013, match: 'exact' },
  flaxseed: { fdcId: 169414, match: 'exact' },
  'chia-seeds': { fdcId: 170554, match: 'exact' },
  'pumpkin-seeds': { fdcId: 170556, match: 'exact' },
  'sunflower-seeds': { fdcId: 170562, match: 'exact' },
  'sesame-seeds': { fdcId: 170150, match: 'exact' },
  'melon-seeds': { fdcId: 169407, match: 'close', note: 'Dried watermelon seed kernels.' },
  'hemp-hearts': { fdcId: 170148, match: 'exact' },
  'poppy-seeds': { fdcId: 171330, match: 'exact' },
  'fenugreek-seeds': { fdcId: 171324, match: 'exact', servingGrams: 5 },
  cumin: { fdcId: 170923, match: 'exact' },
  'fennel-seeds': { fdcId: 171323, match: 'exact' },
  'dill-seeds': { fdcId: 170925, match: 'exact', servingGrams: 2 },
  makhana: { fdcId: 170149, match: 'proxy', note: 'Dried lotus seeds — makhana is the related fox nut (Euryale ferox), which USDA has not analysed.' },
  'coconut-water': { fdcId: 170174, match: 'exact', liquid: true },
  'green-tea': { fdcId: 171917, match: 'exact', servingGrams: 240, liquid: true },
  'black-coffee': { fdcId: 171890, match: 'exact', servingGrams: 240, liquid: true },
  'idli-dosa': { fdcId: 2708346, match: 'close', note: 'FNDDS survey food "Idli"; the US recipe uses enriched rice, so thiamin, riboflavin, niacin, folate and iron are not linked.', servingGrams: 120, excludeNutrients: ENRICHMENT_NUTRIENTS },
  'moong-sprouts': { fdcId: 169957, match: 'exact' },
  'dark-chocolate': { fdcId: 170273, match: 'exact' },
  potato: { fdcId: 170026, match: 'exact' },
  coconut: { fdcId: 170169, match: 'exact' },
};