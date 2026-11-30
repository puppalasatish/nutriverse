/** Deck "Partners" slides 29–34 and the grains & pulses board (56). */
export interface PairingSeed {
  id: string;
  title: string;
  foods: string[];
  nutrients: string[];
  note: string;
  slide: number;
}

export const PAIRING_SEEDS: PairingSeed[] = [
  {
    id: 'vitamin-d-calcium',
    title: 'Vitamin D unlocks calcium',
    foods: ['egg', 'mushroom', 'curd', 'ragi', 'sesame-seeds', 'milk'],
    nutrients: ['vitamin-d', 'calcium'],
    note: 'Without vitamin D the gut absorbs only 10–15% of calcium; with enough D it rises to 30–40%. Add 15–20 min of morning sun.',
    slide: 29,
  },
  {
    id: 'vitamin-c-iron',
    title: 'Vitamin C boosts plant iron',
    foods: ['lemon', 'amla', 'spinach', 'rajma', 'kala-chana', 'guava'],
    nutrients: ['vitamin-c', 'iron'],
    note: 'Plant iron absorbs up to 3× better with vitamin C — squeeze lemon on palak or chana, or have amla with the meal.',
    slide: 30,
  },
  {
    id: 'haldi-pepper',
    title: 'Haldi + kali mirch',
    foods: ['turmeric', 'black-pepper', 'ghee', 'haldi-doodh'],
    nutrients: ['curcumin'],
    note: 'Curcumin absorbs poorly alone; piperine in black pepper lifts absorption up to 20×, and a little fat helps too.',
    slide: 31,
  },
  {
    id: 'vitamin-d-magnesium',
    title: 'Vitamin D needs magnesium',
    foods: ['pumpkin-seeds', 'almonds', 'cashews', 'spinach', 'banana'],
    nutrients: ['magnesium', 'vitamin-d'],
    note: 'Magnesium activates vitamin D in the body — pair sunshine and D foods with magnesium-rich seeds and nuts.',
    slide: 32,
  },
  {
    id: 'b12-calcium',
    title: 'B12 needs calcium',
    foods: ['curd', 'paneer', 'buttermilk', 'egg', 'rohu'],
    nutrients: ['vitamin-b12', 'calcium'],
    note: 'Gut uptake of B12 depends on calcium — dairy brings both together.',
    slide: 32,
  },
  {
    id: 'fat-adek',
    title: 'Vitamins A, D, E, K need fat',
    foods: ['carrot', 'ghee', 'spinach', 'peanuts', 'almonds', 'walnuts'],
    nutrients: ['vitamin-a', 'vitamin-e', 'vitamin-k', 'healthy-fats'],
    note: 'These four vitamins dissolve in fat — a little ghee or a few nuts with carrots and greens helps you absorb them.',
    slide: 33,
  },
  {
    id: 'dal-rice',
    title: 'Dal + rice = complete protein',
    foods: ['moong-dal', 'toor-dal', 'white-rice', 'whole-wheat-atta'],
    nutrients: ['protein'],
    note: 'Pulses and grains fill each other’s missing amino acids — dal-chawal and dal-roti are complete-protein classics.',
    slide: 56,
  },
];
