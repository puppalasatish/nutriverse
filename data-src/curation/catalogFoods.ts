/**
 * Additional foods built entirely from USDA FoodData Central records
 * (SR Legacy for single foods, FNDDS survey foods for dishes). Every number
 * shown for these foods — energy, highlights, nutrient links — is computed at
 * build time from the cited record; this file only supplies names, serving
 * sizes and kitchen context. Local names are included only where they are
 * well established.
 */
import type { Allergen, Category, Diet, FoodGroup } from '../../src/data/schema.ts';
import { ENRICHMENT_NUTRIENTS } from './composition.ts';

export type CatalogKind =
  | 'fruit'
  | 'veg'
  | 'green'
  | 'pulse'
  | 'grain'
  | 'dairy'
  | 'egg'
  | 'meat'
  | 'fish'
  | 'shellfish'
  | 'nut'
  | 'seed'
  | 'oil'
  | 'spice'
  | 'herb'
  | 'drink'
  | 'pantry'
  | 'dish';

export const CATALOG_KINDS: Record<CatalogKind, { group: FoodGroup; categories: Category[]; diet: Diet; allergens: Allergen[] }> = {
  fruit: { group: 'fruit', categories: ['fruits'], diet: 'veg', allergens: [] },
  veg: { group: 'vegetable', categories: ['vegetables'], diet: 'veg', allergens: [] },
  green: { group: 'vegetable', categories: ['greens', 'vegetables'], diet: 'veg', allergens: [] },
  pulse: { group: 'pulses-grains', categories: ['pulses'], diet: 'veg', allergens: [] },
  grain: { group: 'pulses-grains', categories: ['grains'], diet: 'veg', allergens: [] },
  dairy: { group: 'dairy', categories: ['dairy'], diet: 'veg', allergens: ['milk'] },
  egg: { group: 'non-veg', categories: ['eggs'], diet: 'egg', allergens: ['egg'] },
  meat: { group: 'non-veg', categories: ['meat'], diet: 'non-veg', allergens: [] },
  fish: { group: 'non-veg', categories: ['fish'], diet: 'non-veg', allergens: ['fish'] },
  shellfish: { group: 'non-veg', categories: ['seafood'], diet: 'non-veg', allergens: ['shellfish'] },
  nut: { group: 'nuts-seeds', categories: ['nuts'], diet: 'veg', allergens: ['tree-nuts'] },
  seed: { group: 'nuts-seeds', categories: ['seeds'], diet: 'veg', allergens: [] },
  oil: { group: 'kitchen', categories: ['oils'], diet: 'veg', allergens: [] },
  spice: { group: 'kitchen', categories: ['spices'], diet: 'veg', allergens: [] },
  herb: { group: 'kitchen', categories: ['herbs'], diet: 'veg', allergens: [] },
  drink: { group: 'drinks', categories: ['drinks'], diet: 'veg', allergens: [] },
  pantry: { group: 'kitchen', categories: ['dishes'], diet: 'veg', allergens: [] },
  dish: { group: 'pulses-grains', categories: ['dishes'], diet: 'veg', allergens: [] },
};

export interface CatalogSeed {
  id: string;
  fdcId: number;
  name: string;
  kind: CatalogKind;
  /** Household measure, e.g. "1 cup"; grams are added when the serving text is built. */
  serving: string;
  grams: number;
  /** exact = same food · close = same food, different variety or form. */
  match: 'exact' | 'close';
  note?: string;
  localNames: string[];
  aliases: string[];
  group?: FoodGroup;
  categories?: Category[];
  diet?: Diet;
  allergens?: Allergen[];
  liquid?: boolean;
  tagline?: string;
  tip?: string;
  caution?: string;
  excludeNutrients?: string[];
  /** Extra source ids (e.g. for a caution) cited after the composition record. */
  sources?: string[];
}

type Extra = Partial<Omit<CatalogSeed, 'id' | 'fdcId' | 'name' | 'kind' | 'serving' | 'grams'>> & {
  local?: string[];
  alias?: string[];
};

function c(id: string, fdcId: number, name: string, kind: CatalogKind, serving: string, grams: number, x: Extra = {}): CatalogSeed {
  const { local, alias, ...rest } = x;
  return { id, fdcId, name, kind, serving, grams, match: 'exact', localNames: local ?? [], aliases: alias ?? [], ...rest };
}

const LIVER = 'Very rich in retinol (vitamin A) — keep portions small and avoid liver in pregnancy.';
/** Default kitchen tip and caution for each kind; a seed's own tip/caution is added after these. */
export const KIND_NOTES: Record<CatalogKind, { tip: string; caution: string }> = {
  fruit: {
    tip: 'Eat the whole fruit rather than juice to keep the fibre.',
    caution: 'If you are managing blood sugar, keep portions moderate and pair fruit with nuts or curd.',
  },
  veg: {
    tip: 'Steam, stir-fry or cook briefly to keep more of the water-soluble vitamins.',
    caution: 'Wash well before cooking or eating raw.',
  },
  green: {
    tip: 'Cook with a little oil to help absorb vitamins A, E and K; a squeeze of lemon helps iron uptake.',
    caution: 'Wash leaves thoroughly in running water before cooking.',
  },
  pulse: {
    tip: 'Soak and cook well; pairing with rice or roti completes the protein.',
    caution: 'Can cause gas or bloating — soaking, sprouting and hing help.',
  },
  grain: {
    tip: 'Prefer whole-grain forms and pair with dal or vegetables.',
    caution: 'Watch portions if you are managing blood sugar.',
  },
  dairy: {
    tip: 'Choose plain, unsweetened forms.',
    caution: 'People with lactose intolerance often tolerate curd better than milk.',
  },
  egg: {
    tip: 'Cook until the white is fully set.',
    caution: 'Avoid raw or runny eggs in pregnancy and for young children.',
  },
  meat: {
    tip: 'Cook thoroughly and pair with vegetables.',
    caution: 'Choose lean cuts and limit processed and red meat.',
  },
  fish: {
    tip: 'Steam, grill or cook in a curry rather than deep-frying.',
    caution: 'Cook fish thoroughly; buy from a trusted source and keep it chilled.',
  },
  shellfish: {
    tip: 'Cook until the flesh turns opaque.',
    caution: 'Cook shellfish thoroughly; buy fresh from a trusted source and keep it chilled.',
  },
  nut: {
    tip: 'A small handful (about 30 g) a day, unsalted.',
    caution: 'Energy-dense — keep to a handful.',
  },
  seed: {
    tip: 'Sprinkle on curd, salads or porridge; grind small seeds so they are digested.',
    caution: 'Energy-dense — about one to two tablespoons a day.',
  },
  oil: {
    tip: 'Rotate cooking oils and measure with a spoon rather than pouring.',
    caution: 'All oils are energy-dense; keep total added fat modest.',
  },
  spice: {
    tip: 'Values are per 100 g — a pinch in cooking adds flavour but little of any nutrient.',
    caution: 'Cooking amounts are safe for most people; concentrated supplements are different.',
  },
  herb: {
    tip: 'Add fresh herbs at the end of cooking to keep their aroma.',
    caution: 'Wash well before use.',
  },
  drink: {
    tip: 'Unsweetened is best.',
    caution: 'Watch added sugar.',
  },
  pantry: {
    tip: 'Use as a flavouring in small amounts.',
    caution: 'Use in moderation.',
  },
  dish: {
    tip: 'Pair with vegetables and a protein for a balanced plate.',
    caution: 'Recipes vary — home versions may differ in oil, salt and sugar from the analysed recipe.',
  },
};

export const CATALOG_SEEDS: CatalogSeed[] = [
  // ── Fruits
  c('avocado', 171705, 'Avocado', 'fruit', '½ fruit', 100, { local: ['butter fruit'], alias: ['avocados'] }),
  c('cherries', 171719, 'Cherries', 'fruit', '1 cup', 138, { alias: ['cherry', 'sweet cherries'] }),
  c('peach', 169928, 'Peach', 'fruit', '1 medium', 150, { local: ['aadu'], alias: ['peaches'] }),
  c('plum', 169949, 'Plum', 'fruit', '2 small', 130, { local: ['aloo bukhara'], alias: ['plums'] }),
  c('mandarin', 169105, 'Mandarin', 'fruit', '1 medium', 90, { local: ['kinnow'], alias: ['tangerine', 'mandarins', 'clementine'] }),
  c('pomelo', 167754, 'Pomelo', 'fruit', '1 cup segments', 190, { local: ['chakotra'], alias: ['pummelo'] }),
  c('mulberries', 169913, 'Mulberries', 'fruit', '1 cup', 140, { local: ['shahtoot'], alias: ['mulberry'] }),
  c('soursop', 167761, 'Soursop', 'fruit', '1 cup pulp', 225, { local: ['lakshman phal'], alias: ['graviola'] }),
  c('passion-fruit', 169108, 'Passion fruit', 'fruit', 'pulp of 2 fruits', 36, { alias: ['passionfruit'] }),
  c('acerola', 171686, 'Acerola cherry', 'fruit', '5 cherries', 25, { alias: ['acerola', 'barbados cherry'] }),
  c('loquat', 169908, 'Loquat', 'fruit', '5 fruits', 50, { local: ['lokat'] }),
  c('persimmon', 169941, 'Persimmon', 'fruit', '1 fruit', 168, { local: ['japani phal'], alias: ['kaki'] }),
  c('starfruit', 171715, 'Star fruit', 'fruit', '1 medium', 90, {
    local: ['kamrakh'],
    alias: ['carambola', 'starfruit'],
    caution:
      'Avoid star fruit (and its juice) if you have kidney disease or reduced kidney function — it contains a toxin the kidneys must clear and can cause serious poisoning.',
    sources: ['nkf-starfruit'],
  }),
  c('jujube', 168151, 'Jujube', 'fruit', '10 fruits', 100, {
    local: ['ber'],
    alias: ['indian jujube', 'ber fruit'],
    match: 'close',
    note: 'USDA analysed the Chinese jujube; Indian ber is the closely related Ziziphus mauritiana.',
  }),
  c('rose-apple', 168171, 'Rose apple', 'fruit', '4 fruits', 100, { alias: ['rose apples'] }),
  c('breadfruit', 171714, 'Breadfruit', 'fruit', '1 cup', 220, { local: ['kadachakka', 'neer phanas'] }),
  c('cape-gooseberry', 173043, 'Cape gooseberry', 'fruit', '1 cup', 140, { local: ['rasbhari'], alias: ['physalis', 'golden berry', 'groundcherry'] }),
  c('blueberries', 171711, 'Blueberries', 'fruit', '1 cup', 148, { alias: ['blueberry'] }),
  c('raspberries', 167755, 'Raspberries', 'fruit', '1 cup', 123, { alias: ['raspberry'] }),
  c('blackberries', 173946, 'Blackberries', 'fruit', '1 cup', 144, { alias: ['blackberry'] }),
  c('cranberries', 171722, 'Cranberries', 'fruit', '½ cup fresh', 55, { alias: ['cranberry'] }),
  c('fresh-apricot', 171697, 'Fresh apricot', 'fruit', '3 fruits', 105, { alias: ['fresh apricots'] }),
  c('fresh-fig', 173021, 'Fresh fig', 'fruit', '2 medium', 100, { alias: ['fresh figs', 'green fig'] }),
  c('grapefruit', 173033, 'Grapefruit', 'fruit', '½ fruit', 125, { alias: ['grape fruit'] }),
  c('honeydew', 169911, 'Honeydew melon', 'fruit', '1 cup', 170, { alias: ['honeydew'] }),
  c('nectarine', 169914, 'Nectarine', 'fruit', '1 medium', 140, { alias: ['nectarines'] }),
  c('kumquat', 168154, 'Kumquat', 'fruit', '5 fruits', 95, { alias: ['kumquats'] }),
  c('longan', 169089, 'Longan', 'fruit', '10 fruits', 32, { alias: ['dragon eye'] }),
  c('durian', 168192, 'Durian', 'fruit', '1 cup', 240, {}),
  c('quince', 168163, 'Quince', 'fruit', '1 fruit', 92, { local: ['bihi'] }),
  c('ramphal', 171725, 'Ramphal', 'fruit', '1 cup pulp', 140, { alias: ["bullock's heart", 'netted custard apple'] }),
  c('roselle', 168170, 'Roselle fruit', 'fruit', '1 cup', 57, { alias: ['roselle calyces', 'hibiscus sabdariffa'] }),
  c('pitanga', 169129, 'Surinam cherry', 'fruit', '10 fruits', 70, { alias: ['pitanga'] }),
  c('prickly-pear', 167750, 'Prickly pear', 'fruit', '1 fruit', 103, { alias: ['cactus pear'] }),

  // ── Vegetables and greens
  c('raw-banana', 168215, 'Raw banana', 'veg', '1 medium', 150, {
    local: ['kachha kela', 'vazhakkai', 'aratikaya'],
    alias: ['plantain', 'green banana', 'cooking banana'],
    tip: 'Use in curries, poriyal or baked chips rather than deep-fried wafers.',
  }),
  c('white-radish', 168451, 'White radish', 'veg', '1 cup sliced', 115, { local: ['mooli', 'mullangi'], alias: ['daikon', 'radish'] }),
  c('turnip', 170465, 'Turnip', 'veg', '1 cup cubed', 130, { local: ['shalgam'], alias: ['turnips'] }),
  c('turnip-greens', 170061, 'Turnip greens', 'green', '1 cup chopped', 55, { alias: ['turnip leaves'] }),
  c('kohlrabi', 168424, 'Kohlrabi', 'veg', '1 cup', 135, { local: ['ganth gobhi', 'nol kol', 'monji'] }),
  c('beet-greens', 170375, 'Beet greens', 'green', '1 cup', 40, { alias: ['beetroot leaves', 'beet leaves'] }),
  c('drumstick-pods', 170483, 'Drumstick pods', 'veg', '1 cup pieces', 100, {
    local: ['sahjan ki phali', 'murungakkai', 'munagakaya'],
    alias: ['drumsticks', 'moringa pods'],
  }),
  c('ridge-gourd', 168414, 'Ridge gourd', 'veg', '1 cup', 95, {
    local: ['turai', 'beerakaya', 'peerkangai'],
    alias: ['luffa', 'tori'],
    match: 'close',
    note: 'USDA analysed the smooth towel gourd (Luffa aegyptiaca); ridge gourd is the closely related Luffa acutangula.',
  }),
  c('ash-gourd', 170069, 'Ash gourd', 'veg', '1 cup', 130, { local: ['petha', 'kumbalanga'], alias: ['winter melon', 'wax gourd'] }),
  c('yardlong-beans', 169222, 'Yardlong beans', 'veg', '1 cup chopped', 90, { local: ['barbati', 'payaru'], alias: ['long beans', 'snake beans'] }),
  c('hyacinth-beans', 169234, 'Hyacinth beans', 'veg', '1 cup', 80, { local: ['sem', 'avarekai', 'chikkudukaya'], alias: ['flat beans', 'papdi', 'lablab beans'] }),
  c('broad-beans', 170377, 'Broad beans', 'veg', '1 cup', 110, { local: ['bakla'], alias: ['fava beans', 'fresh broad beans'] }),
  c('winged-beans', 170476, 'Winged beans', 'veg', '1 cup', 45, { alias: ['goa beans', 'four-angled beans'] }),
  c('colocasia-root', 169308, 'Colocasia root', 'veg', '1 cup sliced', 105, { local: ['arbi', 'seppankizhangu', 'chamagadda'], alias: ['taro root', 'taro'] }),
  c('yam', 170071, 'Yam', 'veg', '1 cup cubed', 150, { local: ['ratalu'], alias: ['purple yam', 'greater yam'] }),
  c('cassava', 169985, 'Tapioca root', 'veg', '1 cup', 103, {
    local: ['kappa', 'maravalli kizhangu'],
    alias: ['cassava', 'yuca'],
    caution: 'Always peel and cook thoroughly — raw cassava contains cyanide-forming compounds.',
  }),
  c('sweet-potato-leaves', 169303, 'Sweet potato leaves', 'green', '1 cup', 35, { alias: ['sweet potato greens'] }),
  c('pumpkin-leaves', 169272, 'Pumpkin leaves', 'green', '1 cup', 40, { alias: ['pumpkin greens'] }),
  c('pumpkin-flowers', 169270, 'Pumpkin flowers', 'veg', '1 cup', 35, { local: ['kumro phool'], alias: ['squash blossoms'] }),
  c('cowpea-leaves', 169224, 'Cowpea leaves', 'green', '1 cup', 30, { alias: ['lobia leaves', 'cowpea greens'] }),
  c('chayote', 170402, 'Chayote', 'veg', '1 cup', 130, { local: ['chow chow', 'seemebadnekai', 'iskus'], alias: ['chayote squash'] }),
  c('spring-onion', 170005, 'Spring onion', 'veg', '½ cup chopped', 50, { local: ['hara pyaz'], alias: ['scallions', 'green onion'] }),
  c('leek', 169246, 'Leek', 'veg', '1 cup', 90, { alias: ['leeks'] }),
  c('romaine', 169247, 'Romaine lettuce', 'green', '2 cups shredded', 94, { alias: ['lettuce', 'cos lettuce'] }),
  c('sweet-corn', 169998, 'Sweet corn', 'veg', '1 medium cob', 100, { local: ['bhutta', 'makka'], alias: ['corn', 'corn on the cob'] }),
  c('kale', 168421, 'Kale', 'green', '1 cup chopped', 21, {}),
  c('collard-greens', 170406, 'Collard greens', 'green', '1 cup chopped', 36, { local: ['haakh'], alias: ['collards'] }),
  c('purslane', 169274, 'Purslane', 'green', '1 cup', 43, { local: ['kulfa', 'luni'] }),
  c('dill-leaves', 172233, 'Dill leaves', 'green', '½ cup chopped', 20, { local: ['suva bhaji', 'sabbasige soppu'], alias: ['dill greens', 'dill weed'] }),
  c('water-spinach', 169301, 'Water spinach', 'green', '1 cup', 56, { local: ['kalmi saag'], alias: ['kangkong', 'kalmi'] }),
  c('jute-leaves', 168419, 'Jute leaves', 'green', '1 cup', 28, { local: ['pat shak', 'nalita'], alias: ['jute mallow'] }),
  c('green-pigeon-peas', 170025, 'Green pigeon peas', 'veg', '½ cup', 75, {
    local: ['tuvar lilva'],
    alias: ['fresh pigeon peas', 'green toor'],
    categories: ['vegetables', 'pulses'],
  }),
  c('oyster-mushroom', 168580, 'Oyster mushroom', 'veg', '1 cup sliced', 86, { local: ['dhingri'], alias: ['oyster mushrooms'] }),
  c('shiitake', 169242, 'Shiitake mushroom', 'veg', '4 mushrooms', 60, { alias: ['shiitake'] }),
  c('pak-choi', 170390, 'Pak choi', 'green', '1 cup shredded', 70, { alias: ['bok choy', 'chinese cabbage'] }),
  c('celery', 169988, 'Celery', 'veg', '1 cup chopped', 100, {}),
  c('zucchini', 169291, 'Zucchini', 'veg', '1 cup chopped', 124, { alias: ['courgette'] }),
  c('asparagus', 168389, 'Asparagus', 'veg', '6 spears', 100, {}),
  c('brussels-sprouts', 170383, 'Brussels sprouts', 'veg', '1 cup', 88, {}),
  c('rocket-leaves', 169387, 'Rocket leaves', 'green', '1 cup', 20, { local: ['taramira'], alias: ['arugula', 'rocket'] }),
  c('garden-cress', 168407, 'Garden cress', 'green', '½ cup', 25, { alias: ['cress', 'cress leaves'] }),
  c('watercress', 170068, 'Watercress', 'green', '1 cup', 34, {}),
  c('fennel-bulb', 169385, 'Fennel bulb', 'veg', '1 cup sliced', 87, { alias: ['florence fennel'] }),
  c('sesbania-flowers', 168459, 'Sesbania flowers', 'veg', '1 cup', 20, { local: ['agathi poo', 'hadga'], alias: ['agathi flowers'] }),
  c('arrowroot', 168490, 'Arrowroot', 'veg', '1 cup sliced', 120, { local: ['koova'], alias: ['arrowroot tuber'] }),
  c('green-soybeans', 169282, 'Green soybeans', 'veg', '½ cup shelled', 75, { alias: ['edamame'], allergens: ['soy'] }),
  c('lima-beans', 168396, 'Lima beans', 'veg', '½ cup', 80, { local: ['double beans'], alias: ['butter beans'] }),
  c('red-cabbage', 169977, 'Red cabbage', 'veg', '1 cup chopped', 89, { alias: ['purple cabbage'] }),
  c('green-capsicum', 170427, 'Green capsicum', 'veg', '1 medium', 119, { alias: ['green bell pepper'] }),
  c('shallots', 170499, 'Shallots', 'veg', '2 tbsp chopped', 20, { local: ['sambar onion', 'chinna vengayam'], alias: ['small onions'] }),
  c('snow-peas', 170010, 'Snow peas', 'veg', '1 cup', 63, { alias: ['mangetout', 'edible-pod peas'] }),
  c('lentil-sprouts', 168427, 'Lentil sprouts', 'pulse', '1 cup', 77, { alias: ['sprouted lentils', 'sprouted masoor'] }),
  c('soybean-sprouts', 169284, 'Soybean sprouts', 'pulse', '1 cup', 70, { alias: ['soy sprouts', 'sprouted soybeans'], allergens: ['soy'] }),

  // ── Kitchen produce and herbs
  c('green-chilli', 170497, 'Green chilli', 'spice', '2 chillies', 10, { local: ['hari mirch'], alias: ['green chillies', 'green chili'] }),
  c('tamarind', 167763, 'Tamarind', 'spice', '1 tbsp pulp', 15, { local: ['imli', 'chintapandu', 'puli'], alias: ['tamarind pulp'] }),
  c('parsley', 170416, 'Parsley', 'herb', '2 tbsp chopped', 8, {}),
  c('sweet-basil', 172232, 'Sweet basil', 'herb', '2 tbsp chopped', 5, { alias: ['italian basil'] }),

  // ── Pulses and soy
  c('moth-beans', 172425, 'Moth beans', 'pulse', '¼ cup dry', 50, { local: ['matki', 'math'], alias: ['moth dal', 'matki usal'] }),
  c('dried-peas', 172428, 'Dried peas', 'pulse', '¼ cup dry', 50, { local: ['vatana', 'matar dal'], alias: ['split peas', 'dried green peas'] }),
  c('adzuki-beans', 173727, 'Adzuki beans', 'pulse', '¼ cup dry', 50, { local: ['red chori'], alias: ['azuki beans', 'red cowpeas'] }),
  c('tofu', 172475, 'Tofu', 'pulse', '100 g', 100, { local: ['soya paneer'], alias: ['bean curd'], allergens: ['soy'] }),
  c('soy-milk', 172446, 'Soy milk', 'drink', '1 glass', 240, {
    alias: ['soya milk', 'unfortified soy milk'],
    allergens: ['soy'],
    note: 'Unfortified soy milk; fortified brands add calcium, vitamin D and B12.',
  }),
  c('val-beans', 175210, 'Val beans', 'pulse', '¼ cup dry', 50, { local: ['val', 'val dal'], alias: ['dried hyacinth beans', 'dried lablab beans'] }),

  // ── Grains and flours
  c('maize-flour', 169697, 'Maize flour', 'grain', '1 makki roti (~40 g flour)', 40, { local: ['makki ka atta'], alias: ['makki atta', 'cornmeal'] }),
  c('semolina', 168933, 'Semolina', 'grain', '¼ cup dry', 42, { local: ['sooji', 'rava'], alias: ['suji'], allergens: ['gluten'] }),
  c('amaranth-grain', 170682, 'Amaranth grain', 'grain', '¼ cup dry', 48, { local: ['rajgira', 'ramdana'], alias: ['amaranth seeds'] }),
  c('buckwheat', 170286, 'Buckwheat', 'grain', '¼ cup dry', 43, { local: ['kuttu'], alias: ['kuttu atta'] }),
  c('wheat-bran', 169722, 'Wheat bran', 'grain', '2 tbsp', 8, { local: ['chokar'], allergens: ['gluten'] }),
  c('wheat-germ', 168892, 'Wheat germ', 'grain', '2 tbsp', 14, { allergens: ['gluten'] }),
  c('whole-wheat-bread', 172688, 'Whole-wheat bread', 'grain', '2 slices', 64, { alias: ['brown bread', 'atta bread'], allergens: ['gluten'] }),
  c('broken-wheat', 170688, 'Broken wheat', 'grain', '¼ cup dry', 35, { local: ['dalia'], alias: ['bulgur', 'daliya'], allergens: ['gluten'] }),
  c('sabudana', 169717, 'Sabudana', 'grain', '¼ cup dry', 38, { alias: ['sago', 'tapioca pearls'] }),
  c('popcorn', 170246, 'Popcorn', 'grain', '3 cups air-popped', 24, { alias: ['air-popped popcorn'] }),
  c('proso-millet', 169702, 'Proso millet', 'grain', '¼ cup dry', 50, { local: ['chena', 'barri'], alias: ['common millet'] }),
  c('rice-flour', 169714, 'Rice flour', 'grain', '¼ cup', 40, { local: ['chawal ka atta'], alias: ['rice atta'] }),
  c('oat-bran', 168872, 'Oat bran', 'grain', '¼ cup', 24, {}),

  // ── Dairy
  c('butter', 173430, 'Butter', 'dairy', '1 tsp', 5, { local: ['makhan'], alias: ['salted butter'] }),
  c('buffalo-milk', 171280, 'Buffalo milk', 'dairy', '1 glass', 240, { local: ['bhains ka doodh'], liquid: true }),
  c('goat-milk', 171278, 'Goat milk', 'dairy', '1 glass', 240, { local: ['bakri ka doodh'], liquid: true }),
  c('processed-cheese', 171290, 'Processed cheese', 'dairy', '1 slice', 21, { alias: ['cheese slice', 'cheese slices'] }),
  c('mozzarella', 170845, 'Mozzarella', 'dairy', '30 g', 30, { alias: ['pizza cheese'] }),
  c('hung-curd', 171304, 'Hung curd', 'dairy', '½ cup', 120, { alias: ['greek yogurt', 'strained yogurt'], match: 'close', note: 'USDA analysed plain whole-milk Greek yogurt, which is strained the same way as hung curd.' }),
  c('fresh-cream', 170859, 'Fresh cream', 'dairy', '1 tbsp', 15, { local: ['malai'], alias: ['cream'] }),
  c('skimmed-milk-powder', 170877, 'Skimmed milk powder', 'dairy', '2 tbsp', 15, { alias: ['milk powder', 'skim milk powder'] }),

  // ── Eggs, poultry and meat
  c('duck-egg', 172189, 'Duck egg', 'egg', '1 egg', 70, { alias: ['duck eggs'] }),
  c('quail-egg', 172191, 'Quail egg', 'egg', '5 eggs', 45, { local: ['bater ka anda'], alias: ['quail eggs'] }),
  c('egg-white', 172183, 'Egg white', 'egg', 'whites of 2 eggs', 66, { alias: ['egg whites'] }),
  c('chicken-liver', 171060, 'Chicken liver', 'meat', '75 g', 75, { local: ['kaleji'], alias: ['chicken kaleji'], caution: LIVER }),
  c('lamb-liver', 172531, 'Lamb liver', 'meat', '75 g', 75, { alias: ['mutton liver', 'mutton kaleji'], caution: LIVER }),
  c('chicken-gizzard', 171456, 'Chicken gizzard', 'meat', '100 g', 100, { alias: ['gizzards'] }),
  c('duck', 172410, 'Duck', 'meat', '100 g', 100, { alias: ['duck meat'] }),
  c('pork', 167810, 'Pork', 'meat', '100 g', 100, { alias: ['pork loin'] }),
  c('turkey', 171098, 'Turkey breast', 'meat', '100 g', 100, { alias: ['turkey'] }),

  // ── Fish and seafood
  c('salmon', 173686, 'Salmon', 'fish', '100 g', 100, { alias: ['atlantic salmon'] }),
  c('tuna', 175159, 'Yellowfin tuna', 'fish', '100 g', 100, {
    alias: ['tuna'],
    caution: 'Large predatory fish such as tuna carry more mercury — in pregnancy and for children choose lower-mercury fish more often.',
  }),
  c('tilapia', 175176, 'Tilapia', 'fish', '100 g', 100, {}),
  c('catfish', 174186, 'Catfish', 'fish', '100 g', 100, { local: ['magur'] }),
  c('anchovy', 174182, 'Anchovy', 'fish', '100 g', 100, {
    local: ['nethili', 'natholi'],
    alias: ['anchovies'],
    match: 'close',
    note: 'USDA analysed the European anchovy; Indian nethili are closely related Stolephorus species.',
  }),
  c('trout', 173717, 'Trout', 'fish', '100 g', 100, { alias: ['rainbow trout'] }),
  c('herring', 175116, 'Herring', 'fish', '100 g', 100, { alias: ['atlantic herring'] }),
  c('milkfish', 173675, 'Milkfish', 'fish', '100 g', 100, { local: ['poomeen'] }),
  c('mullet', 175123, 'Mullet', 'fish', '100 g', 100, { local: ['kanambu'], alias: ['grey mullet'] }),
  c('snapper', 173698, 'Snapper', 'fish', '100 g', 100, { alias: ['red snapper'] }),
  c('grouper', 171962, 'Grouper', 'fish', '100 g', 100, { local: ['kalava'], alias: ['reef cod'] }),
  c('sea-bass', 175142, 'Sea bass', 'fish', '100 g', 100, {
    local: ['bhetki'],
    alias: ['barramundi', 'asian sea bass'],
    match: 'close',
    note: 'USDA analysed mixed sea bass species; bhetki is the Asian sea bass (Lates calcarifer).',
  }),
  c('fish-roe', 175132, 'Fish roe', 'fish', '50 g', 50, { local: ['machher dim'], alias: ['roe', 'fish eggs'] }),
  c('squid', 174223, 'Squid', 'shellfish', '100 g', 100, { alias: ['calamari'] }),
  c('cuttlefish', 174215, 'Cuttlefish', 'shellfish', '100 g', 100, {}),
  c('octopus', 174218, 'Octopus', 'shellfish', '100 g', 100, {}),
  c('mussels', 174216, 'Mussels', 'shellfish', '100 g', 100, { local: ['kallummakkaya'], alias: ['green mussels'] }),
  c('oysters', 175172, 'Oysters', 'shellfish', '6 medium', 84, { alias: ['oyster'] }),
  c('scallops', 174220, 'Scallops', 'shellfish', '100 g', 100, { alias: ['scallop'] }),
  c('lobster', 174211, 'Spiny lobster', 'shellfish', '100 g', 100, { alias: ['lobster', 'rock lobster'] }),

  // ── Nuts and seeds
  c('brazil-nuts', 170569, 'Brazil nuts', 'nut', '2 nuts', 10, {
    alias: ['brazil nut'],
    caution: 'Extremely high in selenium — one or two nuts a day is plenty.',
  }),
  c('hazelnuts', 170581, 'Hazelnuts', 'nut', '20 nuts', 28, { alias: ['hazelnut', 'filberts'] }),
  c('macadamia', 170178, 'Macadamia nuts', 'nut', '10 nuts', 28, { alias: ['macadamia'] }),
  c('pecans', 170182, 'Pecans', 'nut', '15 halves', 28, { alias: ['pecan'] }),
  c('chestnuts', 170575, 'Chestnuts', 'nut', '5 roasted', 40, { alias: ['chestnut'] }),
  c('peanut-butter', 172470, 'Peanut butter', 'seed', '2 tbsp', 32, {
    alias: ['peanut spread'],
    allergens: ['peanuts'],
    categories: ['nuts'],
  }),
  c('safflower-seeds', 170558, 'Safflower seeds', 'seed', '2 tbsp', 18, { local: ['kardi'] }),
  c('tahini', 169410, 'Tahini', 'seed', '1 tbsp', 15, { alias: ['sesame paste', 'sesame butter'], allergens: ['sesame'] }),

  // ── Cooking oils
  c('olive-oil', 171413, 'Olive oil', 'oil', '1 tbsp', 14, { alias: ['extra virgin olive oil'] }),
  c('sunflower-oil', 171025, 'Sunflower oil', 'oil', '1 tbsp', 14, {}),
  c('soybean-oil', 171411, 'Soybean oil', 'oil', '1 tbsp', 14, { alias: ['soya oil', 'soya bean oil'] }),
  c('palm-oil', 171015, 'Palm oil', 'oil', '1 tbsp', 14, { alias: ['palmolein'] }),
  c('canola-oil', 172336, 'Canola oil', 'oil', '1 tbsp', 14, { alias: ['rapeseed oil'] }),
  c('safflower-oil', 171027, 'Safflower oil', 'oil', '1 tbsp', 14, { local: ['kardi tel'], match: 'close', note: 'USDA analysed the high-oleic type; traditional high-linoleic safflower oil has more polyunsaturated fat.' }),
  c('cottonseed-oil', 171024, 'Cottonseed oil', 'oil', '1 tbsp', 14, { local: ['binola tel'] }),
  c('corn-oil', 171029, 'Corn oil', 'oil', '1 tbsp', 14, { alias: ['maize oil'] }),
  c('almond-oil', 171031, 'Almond oil', 'oil', '1 tsp', 5, { local: ['badam rogan'], alias: ['badam oil'] }),
  c('flaxseed-oil', 167702, 'Flaxseed oil', 'oil', '1 tsp', 5, {
    local: ['alsi tel'],
    alias: ['linseed oil'],
    tip: 'Use cold — drizzle on salads, chutneys or curd rather than cooking with it.',
  }),

  // ── Spices and pantry
  c('bay-leaf', 170917, 'Bay leaf', 'spice', '2 leaves', 0.6, { local: ['tej patta'], alias: ['bay leaves'] }),
  c('nutmeg', 171326, 'Nutmeg', 'spice', '¼ tsp ground', 0.6, { local: ['jaiphal'] }),
  c('mace', 170927, 'Mace', 'spice', '¼ tsp', 0.5, { local: ['javitri'] }),
  c('saffron', 170934, 'Saffron', 'spice', 'a pinch', 0.05, { local: ['kesar'] }),
  c('caraway', 170918, 'Caraway seeds', 'spice', '1 tsp', 2, { local: ['shahi jeera'], alias: ['caraway'], categories: ['spices', 'seeds'] }),
  c('curry-powder', 170924, 'Curry powder', 'spice', '1 tsp', 2, { alias: ['curry masala'] }),
  c('celery-seed', 170920, 'Celery seed', 'spice', '1 tsp', 2, { local: ['ajmud'], categories: ['spices', 'seeds'] }),
  c('cocoa-powder', 169593, 'Cocoa powder', 'pantry', '1 tbsp', 5, { alias: ['unsweetened cocoa'] }),
  c('honey', 169640, 'Honey', 'pantry', '1 tbsp', 21, {
    local: ['shahad'],
    caution: 'Still a sugar — keep it occasional, and never give honey to babies under one year.',
  }),

  // ── Drinks
  c('black-tea', 173227, 'Black tea', 'drink', '1 cup', 240, { local: ['sulaimani'], alias: ['plain tea', 'tea without milk'] }),
  c('hibiscus-tea', 171946, 'Hibiscus tea', 'drink', '1 cup', 240, { alias: ['roselle tea'] }),
  c('chamomile-tea', 174156, 'Chamomile tea', 'drink', '1 cup', 240, { alias: ['chamomile'] }),
  c('sugarcane-juice', 2710606, 'Sugarcane juice', 'drink', '1 glass', 240, {
    local: ['ganne ka ras'],
    alias: ['sugar cane juice'],
    caution: 'Mostly sugar — not suitable as a regular drink if you manage blood sugar; drink only freshly pressed, hygienically prepared juice.',
  }),
  c('coconut-milk', 170172, 'Coconut milk', 'pantry', '¼ cup', 60, {
    local: ['nariyal doodh'],
    alias: ['thick coconut milk'],
    liquid: true,
    tip: 'Use in moderation in curries and stews; thin it with water for lighter dishes.',
  }),

  // ── Dishes (FNDDS survey recipes)
  c('cooked-dal', 2707427, 'Cooked dal', 'dish', '1 katori', 150, { alias: ['lentil soup'], categories: ['dishes', 'pulses'] }),
  c('sambar', 2707430, 'Sambar', 'dish', '1 katori', 150, { alias: ['sambhar'], categories: ['dishes', 'pulses'] }),
  c('naan', 2707613, 'Naan', 'dish', '1 naan', 90, { excludeNutrients: ENRICHMENT_NUTRIENTS, match: 'close', note: 'FNDDS US recipe made with enriched refined flour or white rice, so thiamin, riboflavin, niacin, folate and iron are not linked.', categories: ['dishes', 'grains'], allergens: ['gluten', 'milk'] }),
  c('puri', 2707714, 'Puri', 'dish', '2 puris', 50, { excludeNutrients: ENRICHMENT_NUTRIENTS, match: 'close', note: 'FNDDS US recipe made with enriched refined flour or white rice, so thiamin, riboflavin, niacin, folate and iron are not linked.', alias: ['poori'], categories: ['dishes', 'grains'], allergens: ['gluten'] }),
  c('paratha', 2707715, 'Paratha', 'dish', '1 paratha', 80, { excludeNutrients: ENRICHMENT_NUTRIENTS, match: 'close', note: 'FNDDS US recipe made with enriched refined flour or white rice, so thiamin, riboflavin, niacin, folate and iron are not linked.', alias: ['parantha'], categories: ['dishes', 'grains'], allergens: ['gluten'] }),
  c('samosa', 2708730, 'Samosa', 'dish', '1 samosa', 90, { excludeNutrients: ENRICHMENT_NUTRIENTS, match: 'close', note: 'FNDDS US recipe made with enriched refined flour or white rice, so thiamin, riboflavin, niacin, folate and iron are not linked.', categories: ['dishes', 'grains'], allergens: ['gluten'] }),
  c('upma', 2709128, 'Upma', 'dish', '1 plate', 200, { excludeNutrients: ENRICHMENT_NUTRIENTS, match: 'close', note: 'FNDDS US recipe made with enriched refined flour or white rice, so thiamin, riboflavin, niacin, folate and iron are not linked.', alias: ['rava upma'], categories: ['dishes', 'grains'], allergens: ['gluten'] }),
  c('vada', 2709130, 'Vada', 'dish', '2 vadas', 100, { alias: ['medu vada'], categories: ['dishes', 'pulses'] }),
  c('palak-paneer', 2709631, 'Palak paneer', 'dish', '1 katori', 150, { group: 'vegetable', categories: ['dishes', 'vegetables'], allergens: ['milk'] }),
  c('chana-saag', 2709632, 'Chana saag', 'dish', '1 katori', 150, { categories: ['dishes', 'pulses'] }),
  c('pakora', 2710066, 'Pakora', 'dish', '4 pieces', 80, { alias: ['pakoda', 'bhajji'], group: 'vegetable', categories: ['dishes', 'vegetables'] }),
  c('vegetable-curry', 2710067, 'Vegetable curry', 'dish', '1 katori', 150, { alias: ['mixed veg curry', 'sabzi'], group: 'vegetable', categories: ['dishes', 'vegetables'] }),
  c('khichdi', 2709030, 'Khichdi', 'dish', '1 plate', 200, { excludeNutrients: ENRICHMENT_NUTRIENTS,
    alias: ['khichri'],
    categories: ['dishes', 'grains'],
    match: 'close',
    note: 'FNDDS rice cooked with lentils and fat; US white rice is enriched, so thiamin, riboflavin, niacin, folate and iron are not linked.',
  }),
  c('papad', 2707429, 'Papad', 'dish', '1 papad', 12, { alias: ['papadum', 'appalam'], categories: ['dishes', 'pulses'] }),
  c('chicken-curry', 2706437, 'Chicken curry', 'dish', '1 katori', 150, { group: 'non-veg', categories: ['dishes', 'meat'], diet: 'non-veg' }),
  c('fish-curry', 2706460, 'Fish curry', 'dish', '1 katori', 150, { group: 'non-veg', categories: ['dishes', 'fish'], diet: 'non-veg', allergens: ['fish'] }),
  c('chicken-biryani', 2706538, 'Chicken biryani', 'dish', '1 plate', 250, { excludeNutrients: ENRICHMENT_NUTRIENTS, match: 'close', note: 'FNDDS US recipe made with enriched refined flour or white rice, so thiamin, riboflavin, niacin, folate and iron are not linked.', group: 'non-veg', categories: ['dishes', 'meat', 'grains'], diet: 'non-veg' }),
  c('vegetable-biryani', 2708985, 'Vegetable biryani', 'dish', '1 plate', 250, { excludeNutrients: ENRICHMENT_NUTRIENTS, match: 'close', note: 'FNDDS US recipe made with enriched refined flour or white rice, so thiamin, riboflavin, niacin, folate and iron are not linked.', alias: ['veg biryani', 'veg pulao'], categories: ['dishes', 'grains'] }),
  c('kheer', 2705685, 'Kheer', 'dish', '1 katori', 150, { excludeNutrients: ENRICHMENT_NUTRIENTS, alias: ['rice pudding', 'payasam'], match: 'close', note: 'FNDDS rice pudding (made with US enriched rice, so added B vitamins and iron are not linked); home kheer is usually richer in milk and sugar.', group: 'dairy', categories: ['dishes', 'dairy'], allergens: ['milk'] }),
  c('barfi', 2705700, 'Barfi', 'dish', '1 piece', 30, { alias: ['burfi'], group: 'dairy', categories: ['dishes', 'dairy'], allergens: ['milk'] }),
];