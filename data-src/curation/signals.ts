/**
 * Deck "Warning Signs" (slides 67–71): body signals the deck links with a
 * nutrient running low — or with too much of something. Signs overlap, so the
 * UI always says "confirm with a blood test".
 */
export interface SignalSeed {
  id: string;
  title: string;
  kind: 'low' | 'excess';
  nutrient?: string;
  limit?: string;
  signs: string[];
  /** Extra phrasings people type for these signs. */
  phrases: string[];
  fix: string;
  foods: string[];
  slide: number;
}

export const SIGNAL_SEEDS: SignalSeed[] = [
  { id: 'low-b12', title: 'Vitamin B12', kind: 'low', nutrient: 'vitamin-b12', signs: ['Tingling hands & feet', 'Tired, pale skin', 'Memory fog, mouth ulcers'], phrases: ['tingling hands', 'tingling feet', 'pins and needles', 'numb hands', 'jhunjhuni', 'b12 deficiency', 'low b12'], fix: 'Curd, milk, paneer, eggs, fish', foods: ['curd', 'milk', 'paneer', 'egg', 'rohu'], slide: 67 },
  { id: 'low-vitamin-d', title: 'Vitamin D', kind: 'low', nutrient: 'vitamin-d', signs: ['Bone & back pain', 'Frequent infections', 'Low mood, weak muscles'], phrases: ['bone pain', 'vitamin d deficiency', 'low vitamin d', 'vit d low', 'body pain all the time'], fix: '15–20 min sun, eggs, mushrooms', foods: ['egg', 'mushroom', 'milk', 'mackerel'], slide: 67 },
  { id: 'low-iron', title: 'Iron', kind: 'low', nutrient: 'iron', signs: ['Breathless & always tired', 'Pale nails, hair fall', 'Cold hands, craving ice'], phrases: ['craving ice', 'pale nails', 'cold hands', 'iron deficiency', 'low iron', 'low ferritin'], fix: 'Greens, dates, rajma + lemon', foods: ['spinach', 'dates', 'rajma', 'lemon'], slide: 67 },
  { id: 'low-calcium', title: 'Calcium', kind: 'low', nutrient: 'calcium', signs: ['Muscle cramps', 'Brittle nails, weak teeth', 'Tingling fingers'], phrases: ['brittle nails', 'weak teeth', 'calcium deficiency', 'low calcium'], fix: 'Ragi, milk, curd, til', foods: ['ragi', 'milk', 'curd', 'sesame-seeds'], slide: 67 },
  { id: 'low-magnesium', title: 'Magnesium', kind: 'low', nutrient: 'magnesium', signs: ['Eyelid twitching, cramps', 'Poor sleep, anxiety', 'Frequent headaches'], phrases: ['eyelid twitching', 'eye twitching', 'eye twitch', 'aankh phadakna', 'magnesium deficiency', 'low magnesium'], fix: 'Pumpkin seeds, almonds, banana', foods: ['pumpkin-seeds', 'almonds', 'banana'], slide: 67 },
  { id: 'low-protein', title: 'Protein', kind: 'low', nutrient: 'protein', signs: ['Hair fall, weak nails', 'Slow healing', 'Muscle loss, swollen feet'], phrases: ['muscle loss', 'slow healing', 'protein deficiency', 'low protein'], fix: 'Dal, paneer, eggs, soya, chana', foods: ['moong-dal', 'paneer', 'egg', 'soybean', 'kala-chana'], slide: 67 },
  { id: 'low-zinc', title: 'Zinc', kind: 'low', nutrient: 'zinc', signs: ['Frequent colds', 'Wounds heal slowly', 'Dull taste & smell'], phrases: ['loss of taste', 'dull taste', 'wounds heal slowly', 'zinc deficiency'], fix: 'Pumpkin seeds, chana, cashews', foods: ['pumpkin-seeds', 'kala-chana', 'cashews'], slide: 68 },
  { id: 'low-iodine', title: 'Iodine', kind: 'low', nutrient: 'iodine', signs: ['Neck swelling (goitre)', 'Weight gain, feeling cold', 'Dry skin, slow thinking'], phrases: ['feeling cold all the time', 'always cold', 'iodine deficiency'], fix: 'Iodised salt, curd, fish', foods: ['curd', 'rohu', 'egg'], slide: 68 },
  { id: 'low-vitamin-a', title: 'Vitamin A', kind: 'low', nutrient: 'vitamin-a', signs: ['Poor night vision', 'Dry, itchy eyes', 'Rough, bumpy skin'], phrases: ['night blindness', 'poor night vision', 'dry eyes', 'vitamin a deficiency'], fix: 'Carrot, papaya, mango, greens', foods: ['carrot', 'papaya', 'mango', 'spinach'], slide: 68 },
  { id: 'low-vitamin-c', title: 'Vitamin C', kind: 'low', nutrient: 'vitamin-c', signs: ['Bleeding gums', 'Bruise easily', 'Wounds heal slowly'], phrases: ['bleeding gums', 'gums bleeding', 'bruise easily', 'vitamin c deficiency'], fix: 'Amla, guava, lemon, orange', foods: ['amla', 'guava', 'lemon', 'orange'], slide: 68 },
  { id: 'low-folate', title: 'Folate (B9)', kind: 'low', nutrient: 'folate', signs: ['Mouth ulcers', 'Fatigue, anaemia', 'Key risk in pregnancy'], phrases: ['folate deficiency', 'folic acid deficiency'], fix: 'Methi, rajma, sprouts, greens', foods: ['methi-leaves', 'rajma', 'moong-sprouts', 'spinach'], slide: 68 },
  { id: 'low-omega-3', title: 'Omega-3', kind: 'low', nutrient: 'omega-3', signs: ['Dry skin & eyes', 'Poor focus', 'Stiff joints'], phrases: ['stiff joints', 'joint stiffness', 'omega 3 deficiency'], fix: 'Walnuts, flax, chia, fish', foods: ['walnuts', 'flaxseed', 'chia-seeds', 'mackerel'], slide: 68 },
  { id: 'low-b1', title: 'Vitamin B1', kind: 'low', nutrient: 'b-vitamins', signs: ['Tired, irritable', 'Pins & needles in legs', 'Poor appetite'], phrases: ['poor appetite', 'no appetite', 'bhookh nahi lagti', 'loss of appetite'], fix: 'Whole wheat, dal, peanuts, til', foods: ['whole-wheat-atta', 'moong-dal', 'peanuts', 'sesame-seeds'], slide: 69 },
  { id: 'low-b6', title: 'Vitamin B6', kind: 'low', nutrient: 'b-vitamins', signs: ['Cracked lip corners', 'Low mood, irritability', 'Weak immunity'], phrases: ['cracked lips', 'cracked lip corners', 'angular cheilitis', 'lips cracking at corners'], fix: 'Chana, banana, peanuts, fish', foods: ['kala-chana', 'banana', 'peanuts', 'rohu'], slide: 69 },
  { id: 'low-potassium', title: 'Potassium', kind: 'low', nutrient: 'potassium', signs: ['Muscle weakness', 'Cramps, constipation', 'Skipped heartbeats'], phrases: ['muscle weakness', 'low potassium'], fix: 'Banana, nariyal pani, dal, aloo', foods: ['banana', 'coconut-water', 'moong-dal', 'potato'], slide: 69 },
  { id: 'low-vitamin-k', title: 'Vitamin K', kind: 'low', nutrient: 'vitamin-k', signs: ['Bruise easily', 'Nosebleeds, gum bleeding', 'Heavy periods'], phrases: ['nosebleeds', 'easy bruising'], fix: 'Palak, methi, cabbage, broccoli', foods: ['spinach', 'methi-leaves', 'cabbage', 'broccoli'], slide: 69 },
  { id: 'low-fibre', title: 'Fibre', kind: 'low', nutrient: 'fiber', signs: ['Constipation', 'Hungry soon after meals', 'Sugar spikes'], phrases: ['hungry soon after eating', 'always hungry', 'sugar spikes'], fix: 'Whole grains, dal, fruit, salad', foods: ['oats', 'moong-dal', 'apple', 'kachumber-salad'], slide: 69 },
  { id: 'low-water', title: 'Water', kind: 'low', nutrient: 'water', signs: ['Dark yellow urine', 'Headache, dizziness', 'Dry lips, tiredness'], phrases: ['dark urine', 'dark yellow urine', 'dry lips', 'dry mouth'], fix: '8–10 glasses, chaas, nimbu pani', foods: ['water', 'buttermilk', 'nimbu-pani'], slide: 69 },
  { id: 'too-much-sugar', title: 'Too much sugar', kind: 'excess', limit: 'sugar', signs: ['Energy crash after meals', 'Constant sweet cravings', 'Weight gain, belly fat'], phrases: ['sugar cravings', 'sweet cravings', 'crash after eating'], fix: 'Fruit over mithai; skip cola', foods: ['guava', 'apple', 'papaya'], slide: 71 },
  { id: 'too-much-salt', title: 'Too much salt', kind: 'excess', limit: 'extra-salt', signs: ['Puffy face, swollen feet', 'Always thirsty', 'High BP, headaches'], phrases: ['puffy face', 'water retention'], fix: 'Under 5 g (1 tsp) a day', foods: ['banana', 'coconut-water', 'cucumber'], slide: 71 },
  { id: 'too-much-caffeine', title: 'Too much caffeine', kind: 'excess', limit: 'excess-caffeine', signs: ['Jittery, racing heart', 'Poor sleep, anxiety', 'Acidity, headaches'], phrases: ['jittery', 'too much coffee', 'too much chai', 'too much tea'], fix: 'Max 2–3 cups; none after 4 pm', foods: ['water', 'tulsi-tea', 'buttermilk'], slide: 71 },
  { id: 'too-much-fried', title: 'Too much fried food', kind: 'excess', limit: 'fried-food', signs: ['Heaviness, acidity', 'Weight gain', 'High cholesterol'], phrases: ['heaviness after eating', 'eat too much junk', 'too much oily food'], fix: 'Steam, roast; never reuse oil', foods: ['kachumber-salad', 'idli-dosa', 'moong-sprouts'], slide: 71 },
];
