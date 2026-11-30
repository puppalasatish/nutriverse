/**
 * Maps deck tile captions to food ids. Lookups try the full caption first
 * (e.g. "Pumpkin · Zinc" means the seeds), then the caption before " · ",
 * then food ids / names / aliases. An empty array marks a caption that is not
 * a food (sunlight, salt…) — those become lifestyle tips instead.
 */
export const LABEL_FOODS: Record<string, string[]> = {
  // non-foods
  'morning sun': [],
  sun: [],
  sunlight: [],
  'iodised salt': [],
  'sendha namak': [],
  'pinch of sendha namak': [],
  'soda water': [],
  cheese: [],
  makkhan: [],
  'black tea': [],
  thali: [],
  balanced: [],
  '20× more': [],

  // fish & meat
  fish: ['rohu', 'mackerel'],
  'fatty fish': ['mackerel', 'sardine'],
  'small fish': ['sardine'],
  'sea fish': ['pomfret', 'mackerel'],
  'fish (low-mercury)': ['rohu', 'sardine'],
  eggs: ['egg'],
  'egg yolk': ['egg'],

  // dairy & drinks
  'fortified milk': ['milk'],
  'warm milk': ['milk'],
  'low-fat milk': ['milk'],
  chaas: ['buttermilk'],
  'salted chaas': ['buttermilk'],
  'nimbu-salt water': ['nimbu-pani'],
  'squeeze of lemon': ['lemon'],
  'lemon after cooking': ['lemon'],
  'clear veg soup': ['clear-soup'],
  'desi ghee': ['ghee'],
  'haldi doodh': ['haldi-doodh'],

  // pulses & grains
  'toor dal': ['toor-dal'],
  'dal tadka': ['toor-dal'],
  dal: ['moong-dal', 'toor-dal'],
  chana: ['kala-chana'],
  sprouts: ['moong-sprouts'],
  'sprout pulses': ['moong-sprouts'],
  'moong sprouts': ['moong-sprouts'],
  'snack smart: sprouts & chana': ['moong-sprouts', 'kala-chana'],
  'soak overnight': ['rajma'],
  soya: ['soybean'],
  'soya chunks': ['soybean'],
  'whole-wheat roti': ['whole-wheat-atta'],
  roti: ['whole-wheat-atta'],
  'jowar & bajra': ['jowar', 'bajra'],
  millets: ['jowar', 'bajra', 'foxtail-millet'],
  'idli & dosa': ['idli-dosa'],
  'ferment batter': ['idli-dosa'],

  // vegetables
  greens: ['spinach', 'methi-leaves'],
  bhindi: ['okra'],
  lauki: ['bottle-gourd'],
  methi: ['methi-leaves'],
  moringa: ['moringa'],
  'moringa leaves': ['moringa'],
  mushrooms: ['mushroom'],
  'sun-dried mushrooms': ['mushroom'],
  pumpkin: ['pumpkin'],
  'kachumber salad': ['kachumber-salad'],
  salad: ['kachumber-salad'],
  'salad first': ['kachumber-salad'],
  'veg first': ['kachumber-salad'],
  "steam, don't boil": ['broccoli'],
  'carrot + a little fat': ['carrot'],
  'cook tomatoes': ['tomato'],

  // nuts & seeds (seed boards say "Pumpkin · Zinc" for the seeds)
  'pumpkin · zinc': ['pumpkin-seeds'],
  'seeds · zinc': ['pumpkin-seeds'],
  sunflower: ['sunflower-seeds'],
  flax: ['flaxseed'],
  'flax seeds': ['flaxseed'],
  chia: ['chia-seeds'],
  'sesame (til)': ['sesame-seeds'],
  sesame: ['sesame-seeds'],
  til: ['sesame-seeds'],
  nuts: ['almonds', 'walnuts'],
  coconut: ['coconut'],

  // kitchen
  haldi: ['turmeric'],
  'haldi + pepper': ['turmeric', 'black-pepper'],
  jeera: ['cumin'],
  saunf: ['fennel-seeds'],
  'kali mirch': ['black-pepper'],
  adrak: ['ginger'],
  lahsun: ['garlic'],
  tulsi: ['tulsi'],
};

/** Tile boards whose captions do not line up with the foods they show. */
export const SKIP_TILE_BOARDS = new Set<string>([
  '31:THE SIDEKICK', // pepper board captions describe tadka partners, not pepper sources
  '34:WATCH OUT', // blockers → limits
  '61:RED LIGHT', // limits
  '65:READ THE LABEL', // limits
  '85:THE TRUTH ABOUT', // habits, handled by the weight-loss concern
  '86:LOSE',
  '86:MAINTAIN',
  '86:GAIN',
  '118:YOUR DAILY PLATE',
]);
