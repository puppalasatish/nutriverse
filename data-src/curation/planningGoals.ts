import type { Category, Concern, Food, Source } from '../../src/data/schema.ts';

// These are food-selection criteria for education and planning, not new diagnoses.
// For nutrient criteria, the build must join to a qualifying composition record.
export interface PlanningGoal {
  id: string;
  name: string;
  alias: string;
  rationale: string;
  sources: string[];
  nutrients: string[];
  accepts: (food: Food) => boolean;
  clinicalNote?: string;
  escalation?: Concern['escalationRules'][number];
}

const WHO = 'who-healthy-diet';
const PLATE = 'harvard-healthy-plate';
const DASH = 'nhlbi-dash-plan';
const PULSES = 'harvard-legumes';
const PREP = 'harvard-meal-prep';
const VIT = 'med-vitamins';
const FIBRE = 'harvard-fibre';
const OMEGA = 'harvard-omega-types';
const ml = (id: string, title: string, article: string): Source => ({
  id, title, publisher: 'MedlinePlus Medical Encyclopedia', kind: 'factsheet',
  url: `https://medlineplus.gov/ency/article/${article}.htm`, year: null, note: null,
});
const harvard = (id: string, title: string, page: string): Source => ({
  id, title, publisher: 'Harvard T.H. Chan School of Public Health', kind: 'factsheet',
  url: `https://nutritionsource.hsph.harvard.edu/${page}/`, year: null, note: null,
});
const digestiveGuide = (slug: string, title: string): Source => ({
  id: `niddk-${slug}`, title: `Eating, diet and nutrition: ${title}`, publisher: 'NIH NIDDK', kind: 'condition-guide',
  url: `https://www.niddk.nih.gov/health-information/digestive-diseases/${slug}/eating-diet-nutrition`, year: null, note: null,
});
export const PLANNING_SOURCES: Source[] = [
  digestiveGuide('diverticulosis-diverticulitis', 'diverticular disease'),
  digestiveGuide('hemorrhoids', 'haemorrhoids'),
  digestiveGuide('gallstones', 'gallstones'),
  digestiveGuide('lactose-intolerance', 'lactose intolerance'),
  digestiveGuide('irritable-bowel-syndrome', 'irritable bowel syndrome'),
  { id: 'nhs-osteoporosis', title: 'Osteoporosis', publisher: 'NHS', kind: 'condition-guide',
    url: 'https://www.nhs.uk/conditions/osteoporosis/', year: null, note: null },
  { id: 'nhs-pregnancy-foods', title: 'Foods to avoid in pregnancy', publisher: 'NHS', kind: 'condition-guide',
    url: 'https://www.nhs.uk/pregnancy/keeping-well/foods-to-avoid/', year: null, note: null },
  { id: 'nkf-starfruit', title: 'Starfruit and kidney disease', publisher: 'National Kidney Foundation', kind: 'condition-guide',
    url: 'https://www.kidney.org/kidney-topics/why-you-should-avoid-eating-starfruit', year: null, note: null },
  { id: 'niddk-stones', title: 'Eating, diet and nutrition for kidney stones', publisher: 'NIH NIDDK', kind: 'condition-guide',
    url: 'https://www.niddk.nih.gov/health-information/urologic-diseases/kidney-stones/eating-diet-nutrition', year: null, note: null },
  ml(VIT, 'Vitamins: functions and food sources', '002399'),
  ml('med-zinc', 'Zinc in diet', '002416'), ml('med-copper', 'Copper in diet', '002419'),
  ml('med-iron', 'Iron in diet', '002422'), ml('med-calcium', 'Calcium in diet', '002412'),
  ml('med-potassium', 'Potassium in diet', '002413'), ml('med-magnesium', 'Magnesium in diet', '002423'),
  ml('med-phosphorus', 'Phosphorus in diet', '002424'), ml('med-selenium', 'Selenium in diet', '002414'),
  ml('med-protein', 'Protein in diet', '002467'), ml('med-amino-acids', 'Amino acids', '002222'),
  ml('med-iodine', 'Iodine in diet', '002421'), ml('med-b6', 'Vitamin B6', '002402'),
  ml('med-b5', 'Pantothenic acid and biotin', '002410'), ml('med-vitamin-c', 'Vitamin C', '002404'),
  ml('med-b12', 'Vitamin B12', '002403'), ml('med-thiamin', 'Thiamin', '002401'),
  ml('med-niacin', 'Niacin', '002409'),
  harvard(PLATE, 'Healthy Eating Plate', 'healthy-eating-plate'),
  harvard(PREP, 'Meal Prep Guide', 'meal-prep'), harvard(PULSES, 'Legumes and Pulses', 'legumes-pulses'),
  harvard(FIBRE, 'Fiber: types and food sources', 'carbohydrates/fiber'),
  harvard(OMEGA, 'Omega-3 fatty acids: ALA, EPA and DHA', 'what-should-you-eat/fats-and-cholesterol/types-of-fat/omega-3-fats'),
  harvard('harvard-choline', 'Choline', 'choline'), harvard('harvard-manganese', 'Manganese', 'manganese'),
  harvard('harvard-b2', 'Riboflavin', 'riboflavin-vitamin-b2'),
  harvard('harvard-water', 'Water and unsweetened drinks', 'water'),
  { id: 'niddk-ckd-healthy-eating', title: 'Healthy Eating for Adults with Chronic Kidney Disease', publisher: 'NIH NIDDK',
    kind: 'condition-guide', url: 'https://www.niddk.nih.gov/health-information/kidney-disease/chronic-kidney-disease-ckd/healthy-eating-adults-chronic-kidney-disease', year: null, note: null },
  { id: 'fda-fish-choices', title: 'Advice about eating fish: choices by species', publisher: 'US FDA and EPA',
    kind: 'guideline', url: 'https://www.fda.gov/food/consumers/advice-about-eating-fish', year: null, note: null },
  { id: DASH, title: 'DASH eating plan: food groups and choices', publisher: 'NIH National Heart, Lung, and Blood Institute',
    kind: 'guideline', url: 'https://www.nhlbi.nih.gov/health/dash-eating-plan', year: null, note: null },
];

type Criterion = PlanningGoal['accepts'];
const categories = (...cats: Category[]): Criterion => f => cats.some(c => f.categories.includes(c));
const ids = (list: string): Criterion => {
  const set = new Set(list.split(' '));
  return f => set.has(f.id);
};
const any = (...checks: Criterion[]): Criterion => f => checks.some(check => check(f));
const all = (...checks: Criterion[]): Criterion => f => checks.every(check => check(f));
const fruit: Criterion = f => f.group === 'fruit' && f.categories.includes('fruits');
const veg: Criterion = f => f.group === 'vegetable';
const produce = any(fruit, veg);
const pulses = categories('pulses');
const nuts: Criterion = f => f.categories.includes('nuts') && !f.id.includes('coconut');
const seeds: Criterion = f => f.group === 'nuts-seeds' && f.categories.includes('seeds') && f.id !== 'quinoa';
const leafy = categories('greens');
const fish = categories('fish');
const seafood = categories('fish', 'seafood');
const plant: Criterion = f => f.diet === 'veg' && !f.allergens.includes('milk') && !f.categories.includes('dairy');
const dairy: Criterion = f => f.categories.includes('dairy') && f.id !== 'ghee' && f.id !== 'butter';
const whole = ids('brown-rice oats quinoa ragi jowar bajra foxtail-millet kodo-millet little-millet barnyard-millet whole-wheat-atta teff buckwheat wild-rice hulled-barley bulgur freekeh wheat-berries whole-wheat-pasta');
const millet = ids('ragi jowar bajra foxtail-millet kodo-millet little-millet barnyard-millet proso-millet');
const oils = ids('groundnut-oil sesame-oil rice-bran-oil olive-oil canola-oil sunflower-oil soybean-oil safflower-oil corn-oil');
const mainProtein = any(pulses, nuts, fish, ids('chicken tofu tempeh'));
const brassicas = ids('broccoli cauliflower cabbage sarson kale collard-greens bok-choy brussels-sprouts kohlrabi watercress turnip-greens arugula radish daikon');
const starch = ids('potato sweet-potato taro yam cassava plantain green-peas corn');
const saltFlavour = any(categories('spices', 'herbs'), ids('ginger garlic lemon lime onion curry-leaves'));
const foodGoal = (id: string, name: string, alias: string, rationale: string, source: string, accepts: Criterion): PlanningGoal =>
  ({ id, name, alias, rationale, sources: [source], nutrients: [], accepts });
const composition = (id: string, name: string, alias: string, rationale: string, sources: string, nutrients: string, accepts: Criterion = () => true): PlanningGoal =>
  ({ id, name, alias, rationale, sources: sources.split(' '), nutrients: nutrients.split(' '), accepts });

export const PLANNING_GOALS: PlanningGoal[] = [
  { ...composition('lactose-intolerance', 'Calcium choices with lactose intolerance', 'lactose intolerance non milk calcium foods', 'These plant ingredients have a documented calcium contribution. Tolerance varies; some people also tolerate yoghurt or lactose-free milk.', 'niddk-lactose-intolerance', 'calcium', all(plant, any(leafy, pulses, ids('tofu broccoli orange almonds brazil-nuts')))),
    clinicalNote: 'Lactose intolerance and milk allergy are different. This list is not an allergy check. For a milk allergy, check labels and possible cross-contact.',
    escalation: { level: 'see-doctor', text: 'Persistent symptoms after dairy need assessment before you remove a food group, especially for a child.' } },
  { ...foodGoal('ibs-oats', 'Soluble fibre for IBS with constipation', 'irritable bowel syndrome constipation IBS C soluble fibre', 'Plain oats are one soluble-fibre option to discuss for constipation in diagnosed IBS. Increase gradually and monitor individual tolerance.', 'niddk-irritable-bowel-syndrome', ids('oats')),
    clinicalNote: 'This is not a low-FODMAP prescription.',
    escalation: { level: 'see-doctor', text: 'New bowel symptoms, unexplained weight loss or rectal bleeding need medical assessment rather than an IBS checklist.' } },
  { ...composition('osteoporosis', 'Dietary support for osteoporosis care', 'osteoporosis low bone density food choices', 'Calcium and vitamin D contribute to bone health. This list identifies foods with a documented amount of at least one, not a way to reverse bone loss.', 'nhs-osteoporosis med-calcium', 'calcium vitamin-d'),
    clinicalNote: 'Food does not replace a fracture-risk assessment or prescribed treatment.',
    escalation: { level: 'urgent', text: 'Seek medical care for a suspected fracture or ongoing pain after a fall.' } },
  { ...foodGoal('kidney-stone-fluid', 'Discuss hydration after a kidney stone', 'kidney stone prevention fluid hydration', 'Plain water is the usual first-choice fluid for stone prevention. Other dietary changes depend on the stone type; a calcium stone is not by itself a reason to avoid all dietary calcium.', 'niddk-stones', ids('water')),
    clinicalNote: 'Do not increase fluids if you have a prescribed fluid limit without asking your care team. This is prevention, not treatment.',
    escalation: { level: 'urgent', text: 'Severe side pain, fever with a suspected stone, or inability to pass urine needs urgent medical assessment.' } },
  { ...composition('diverticulosis-fibre', 'Fibre after diverticulitis recovery', 'diverticulosis food after recovery', 'After recovery, a clinician may recommend gradually increasing dietary fibre. These options have a qualifying fibre value for the cited preparation.', 'niddk-diverticulosis-diverticulitis', 'fiber', any(produce, pulses, whole)),
    clinicalNote: 'For use after recovery and only if your clinician has advised more fibre. Do not use this checklist for an acute flare.',
    escalation: { level: 'urgent', text: 'Abdominal pain with fever, especially after past diverticulitis, needs prompt medical assessment.' } },
  { ...composition('piles-fibre', 'Fibre choices for haemorrhoids', 'piles hemorrhoids haemorrhoids fibre', 'A clinician may advise higher-fibre foods and appropriate fluid intake for softer stools. This is not a diagnosis of the cause of bleeding.', 'niddk-hemorrhoids', 'fiber', any(produce, pulses, whole)),
    clinicalNote: 'Ask your clinician about fibre and fluid targets if you have restrictions.',
    escalation: { level: 'see-doctor', text: 'Rectal bleeding should be medically assessed; do not assume it is piles. Heavy bleeding or faintness needs emergency care.' } },
  { ...composition('gallstone-risk', 'Food choices for gallstone prevention', 'reduce gallstone risk gallbladder health', 'Fibre-containing vegetables, fruit, pulses and whole grains are ingredients in a prevention pattern. Rapid weight loss can increase gallstone risk.', 'niddk-gallstones', 'fiber', any(produce, pulses, whole)),
    clinicalNote: 'Prevention, not treatment for existing stones.',
    escalation: { level: 'urgent', text: 'Severe or persistent upper abdominal pain, fever or jaundice needs urgent medical assessment, not a food change.' } },
  foodGoal('everyday-variety', 'Build a varied everyday plate', 'general healthy eating', 'Rotate vegetables, fruit, whole grains and protein foods over the week rather than relying on one ingredient.', WHO, any(produce, whole, mainProtein)),
  foodGoal('produce-half', 'Fill half the plate with produce', 'half my plate with vegetables and fruit', 'Choose fruit and vegetables in different colours to build the produce part of a meal. Count potatoes as a starch here.', PLATE, f => produce(f) && !starch(f)),
  foodGoal('whole-fruit-swap', 'Choose whole fruit instead of juice', 'swap fruit juice for whole fruit', 'Use whole fruit in place of juice. Its intact structure and fibre make this a different choice from a drink.', WHO, fruit),
  foodGoal('vegetable-side', 'Add a vegetable side to dinner', 'more vegetables at dinner', 'Choose a vegetable to steam, roast or cook into a side. For salty or sweet preparations, the additions matter.', WHO, veg),
  foodGoal('leafy-variety', 'Rotate leafy greens', 'more leafy vegetables', 'Vary the leaves used in cooked greens and mixed vegetable dishes. Cook each variety appropriately.', PLATE, leafy),
  foodGoal('brassica-variety', 'Try another cabbage-family vegetable', 'rotate cruciferous vegetables', 'Broccoli, mustard greens and their relatives are options for varying the vegetable part of the plate.', PLATE, brassicas),
  foodGoal('orange-vegetables', 'Add an orange vegetable', 'orange vegetables for my plate', 'Use carrot, pumpkin or another orange vegetable for colour and variety; these are food choices, not a supplement.', PLATE, ids('carrot pumpkin sweet-potato winter-squash butternut-squash acorn-squash kabocha-squash')),
  foodGoal('red-purple-produce', 'Include red or purple produce', 'red and purple fruits and vegetables', 'Choose one red or purple fruit or vegetable when varying the colours in a meal.', PLATE, ids('beetroot brinjal pomegranate jamun strawberry plum blackberry raspberry cranberry blueberry red-cabbage purple-cabbage tomato cherries cherry radicchio')),
  foodGoal('pulse-rotation', 'Rotate beans and dals', 'more lentils and beans', 'Change the pulse used in dal, soup or a bean dish. Cook dried pulses fully before eating.', PULSES, pulses),
  foodGoal('whole-grain-swap', 'Replace a refined grain', 'swap maida or white rice for whole grains', 'Try an intact grain or a whole-grain staple instead of a refined one; look for whole grain on packaged products.', PLATE, whole),
  foodGoal('millet-rotation', 'Vary the millet in a staple meal', 'millet alternatives for roti', 'Try a different whole millet for porridge, pilaf or roti. The preparation and accompaniments are part of the meal.', WHO, millet),
  foodGoal('nut-snack', 'Choose plain nuts for a snack', 'unsalted nuts instead of namkeen', 'Replace a salty snack with a small portion of plain, unsalted nuts. Check the pack for added salt.', DASH, nuts),
  foodGoal('seed-topping', 'Add an edible seed topping', 'seeds for topping breakfast', 'Use an edible seed in its usual prepared form as a topping. This is about variety, not eating every seed daily.', DASH, seeds),
  foodGoal('less-added-salt', 'Season with less added salt', 'flavour without extra salt', 'Use herbs, spices or citrus for flavour rather than adding another spoon of salt. Check blends for added salt.', WHO, saltFlavour),
  foodGoal('unsaturated-oil-swap', 'Swap a solid fat for a plant oil', 'alternatives to butter or ghee', 'Use a modest amount of unsaturated oil in place of a solid cooking fat; this is a substitution, not an extra serving.', PLATE, oils),
  foodGoal('unsweetened-drinks', 'Replace a sugary drink', 'drinks without added sugar', 'Water is a simple default. If choosing tea or coffee, leave out added sugar; caffeine is optional.', PLATE, ids('water green-tea black-coffee black-tea')),
  foodGoal('protein-quarter', 'Build the protein quarter of a plate', 'what goes on the protein part of my plate', 'Choose a protein food, such as legumes, fish, nuts or poultry, alongside vegetables and a staple.', PLATE, mainProtein),
  foodGoal('dash-shopping', 'Shop for a DASH-style week', 'DASH shopping list', 'These are ingredients from food groups used in DASH, not an individually prescribed sodium or blood-pressure plan. Choose plain or unsalted versions.', DASH, any(produce, whole, pulses, nuts, seeds, fish, oils, ids('chicken'))),
  foodGoal('meatless-main', 'Make a meatless main dish', 'meatless monday ingredients', 'Centre one meal on cooked legumes or soy foods and add vegetables and a staple.', PULSES, any(pulses, ids('tofu tempeh edamame'))),
  foodGoal('less-processed-meat', 'Replace processed meat in a meal', 'alternatives to sausages and bacon', 'Try fish, plain poultry or beans rather than using processed meat as the protein ingredient.', PLATE, any(fish, pulses, ids('chicken tofu tempeh'))),
  foodGoal('unrefined-carbs', 'Choose less-refined carbohydrate foods', 'unrefined carbs for meals', 'Build meals around whole grains, fruit, vegetables and pulses rather than relying on refined starch.', WHO, any(whole, produce, pulses)),
  foodGoal('soluble-fibre-options', 'Include a soluble-fibre food', 'foods with soluble fibre', 'Oats, legumes and some fruits, seeds and nuts supply soluble fibre. The amount and type vary by food.', FIBRE, any(pulses, nuts, ids('oats barley chia-seeds apple blueberry blueberries'))),
  foodGoal('insoluble-fibre-options', 'Vary insoluble-fibre foods', 'foods with insoluble fibre', 'Whole grains, legumes and some vegetables, nuts and fruit skins add insoluble fibre. Most plant foods contain a mixture.', FIBRE, any(whole, pulses, leafy, ids('almonds walnuts pear apple wheat-bran'))),
  foodGoal('packable-snack', 'Pack a snack that travels well', 'portable snacks for work', 'Pick unsalted nuts, edible dried fruit or a sturdy piece of whole fruit for a planned snack.', PREP, any(nuts, categories('dry-fruits'), ids('apple pear orange mosambi banana guava tangerine clementine'))),
  foodGoal('make-ahead-staples', 'Batch-cook a staple', 'batch cooking for the week', 'Prepare a cooked whole grain, pulse or plain protein ahead, cool it promptly and refrigerate or freeze in meal-sized portions.', PREP, any(whole, pulses, fish, ids('chicken'))),
  foodGoal('pantry-basics', 'Stock a shelf-stable pantry', 'healthy pantry shopping list', 'Choose plain dried pulses, dry whole grains, spices and cooking oils for meals between shopping trips.', PREP, any(whole, ids('moong-dal masoor-dal toor-dal urad-dal kabuli-chana kala-chana rajma lobia'), categories('spices'), oils)),
  foodGoal('plant-lunchbox', 'Assemble a plant-based lunchbox', 'plant based packed lunch', 'Combine cooked pulses or whole grains with vegetables; these are ingredients for the box, not complete lunches on their own.', PLATE, any(veg, whole, pulses)),
  foodGoal('roasting-tray', 'Prep vegetables for a roasting tray', 'vegetables for batch roasting', 'Cut suitable vegetables to a similar size and roast until cooked. Refrigerate leftovers promptly.', PREP, ids('carrot beetroot potato sweet-potato brinjal cauliflower broccoli pumpkin onion capsicum mushroom parsnip turnip fennel-bulb brussels-sprouts butternut-squash zucchini')),
  foodGoal('grain-bowl', 'Make a mixed grain bowl', 'whole grain bowl toppings', 'Start with a whole grain, then choose a cooked pulse or leafy vegetable to add texture and variety.', PLATE, any(whole, pulses, leafy)),
  foodGoal('water-flavour', 'Flavour water without syrup', 'ideas for infused water', 'Try slices of washed citrus or cucumber, or a few mint leaves, instead of syrup. Keep cut produce chilled.', 'harvard-water', ids('lemon lime mint cucumber orange strawberry')),
  foodGoal('whole-food-dessert', 'Build a fruit and nut dessert', 'fruit dessert instead of sweets', 'Pair whole fruit with plain nuts rather than making sweets the default end to a meal.', WHO, any(fruit, nuts)),
  foodGoal('soy-rotation', 'Try a soy-based protein', 'soy options instead of meat', 'Choose cooked soybeans or a soy product as a protein ingredient. Check sodium on prepared products.', 'med-protein', ids('soybean tofu tempeh edamame')),
  foodGoal('added-crunch', 'Add crunch without fried toppings', 'crunchy toppings instead of sev', 'Try plain nuts, edible seeds or crisp washed vegetables instead of a salty fried topping.', PLATE, any(nuts, seeds, ids('carrot cucumber capsicum radish cabbage'))),
  foodGoal('pulse-grain-pair', 'Combine grains and pulses over the day', 'grain and dal pairing', 'Vary plant protein sources across meals. Complementary proteins do not have to be eaten at the same sitting.', 'med-amino-acids', any(pulses, whole)),
  foodGoal('starchy-side', 'Use a starchy vegetable as the staple', 'alternatives to a grain side', 'A cooked starchy vegetable can occupy the staple part of the plate rather than displacing non-starchy vegetables.', PLATE, starch),
  foodGoal('lighter-cooking', 'Steam or bake instead of deep-frying', 'foods to steam or bake', 'Prepare a plain vegetable, fish or poultry ingredient using steam or oven heat instead of a deep fryer.', WHO, any(veg, fish, ids('chicken'))),
  foodGoal('soup-from-scratch', 'Build a vegetable and pulse soup', 'ingredients for homemade soup', 'Combine cooked vegetables and pulses with herbs or spices. Season to taste rather than relying on salty stock cubes.', WHO, any(veg, pulses, categories('herbs'))),
  foodGoal('dress-a-salad', 'Make a simple unsaturated-oil dressing', 'homemade salad dressing', 'Combine a little plant oil with citrus and herbs rather than relying on a packaged dressing.', PLATE, any(oils, categories('herbs'), ids('lemon lime'))),
  foodGoal('fruit-breakfast', 'Top plain breakfast with fruit', 'fruit topping instead of syrup', 'Choose fresh fruit or a little unsweetened dried fruit for plain oats or curd instead of syrup.', WHO, any(fruit, categories('dry-fruits'))),
  foodGoal('plant-fat-swap', 'Use whole-food sources of unsaturated fat', 'whole foods instead of solid fats', 'Use plain nuts, seeds or avocado in place of a solid-fat topping. This is different from choosing a cooking oil.', WHO, any(nuts, seeds, ids('avocado'))),

  composition('oxygen-transport', 'Support normal oxygen transport', 'nutrients for haemoglobin formation', 'Iron is part of oxygen-carrying proteins; B6 participates in making haemoglobin.', 'med-iron med-b6', 'iron vitamin-b6'),
  composition('red-cell-production', 'Support red blood cell formation', 'nutrients for making red blood cells', 'Folate, B12, riboflavin and copper have roles in normal red blood cell formation.', `${VIT} med-copper`, 'folate vitamin-b12 riboflavin copper'),
  composition('tissue-renewal', 'Supply building blocks for tissue repair', 'nutrition for normal tissue repair', 'Protein supplies amino acids for tissue maintenance; zinc and vitamin C also participate in normal repair.', 'med-protein med-zinc med-vitamin-c', 'protein zinc vitamin-c'),
  composition('collagen-formation', 'Support normal collagen formation', 'foods for collagen synthesis', 'Vitamin C is needed to form collagen. A food that supplies it is not itself a collagen supplement.', 'med-vitamin-c', 'vitamin-c'),
  composition('mucosal-tissues', 'Maintain mucous membranes', 'nutrition for mucous membranes', 'Vitamin A is involved in maintaining the tissues that line the body.', VIT, 'vitamin-a'),
  composition('nerve-signalling', 'Support normal nerve signalling', 'nutrition for nerve signalling', 'Thiamin, B12, calcium and magnesium have roles in normal nerve function.', `${VIT} med-calcium med-magnesium`, 'thiamin vitamin-b12 calcium magnesium'),
  composition('muscle-contraction', 'Support normal muscle contraction', 'nutrients for muscle function', 'Potassium, magnesium and calcium participate in the ordinary contraction and relaxation of muscles.', 'med-potassium med-magnesium med-calcium', 'potassium magnesium calcium'),
  composition('blood-clotting', 'Learn about normal blood clotting', 'foods for normal clotting', 'Vitamin K and calcium take part in normal clotting. If you take warfarin, ask your clinician about a consistent vitamin K intake rather than changing it here.', `${VIT} med-calcium`, 'vitamin-k calcium'),
  composition('teeth-minerals', 'Include minerals for tooth structure', 'minerals for my teeth', 'Calcium and phosphorus contribute to the mineral structure of teeth.', 'med-calcium med-phosphorus', 'calcium phosphorus'),
  composition('calcium-uptake', 'Support calcium absorption', 'help my body absorb calcium', 'Vitamin D helps the body absorb calcium. Food content varies with species, fortification and preparation.', VIT, 'vitamin-d'),
  composition('cell-division', 'Support normal cell division', 'nutrients for DNA and cell division', 'Folate participates in making DNA, and zinc is involved in cell division.', `${VIT} med-zinc`, 'folate zinc'),
  composition('iron-pairing', 'Pair plant iron with vitamin C', 'what to pair with my dal for iron absorption', 'Eat a vitamin C-containing fruit or vegetable alongside beans or grains. It is an absorption partner, not necessarily a source of iron.', 'med-iron', 'vitamin-c', produce),
  composition('antioxidant-enzymes', 'Supply minerals for antioxidant enzymes', 'selenium for antioxidant enzymes', 'Selenium is incorporated into proteins that help protect cells. This is a normal nutrient role, not a cancer-prevention claim.', 'med-selenium', 'selenium'),
  composition('antioxidant-vitamins', 'Vary antioxidant vitamins in meals', 'foods with antioxidant vitamins', 'Vitamins C and E participate in antioxidant systems; foods are not interchangeable with high-dose supplements.', VIT, 'vitamin-c vitamin-e'),
  composition('carbohydrate-use', 'Support carbohydrate metabolism', 'how food helps use carbohydrates', 'Thiamin participates in converting carbohydrate to energy; phosphorus and manganese also help in nutrient metabolism.', 'med-thiamin med-phosphorus harvard-manganese', 'thiamin phosphorus manganese'),
  composition('protein-metabolism', 'Support protein metabolism', 'nutrients for using protein', 'B6 is involved in breaking down proteins, and magnesium participates in making protein.', 'med-b6 med-magnesium', 'vitamin-b6 magnesium'),
  composition('taste-and-smell', 'Maintain normal taste and smell', 'zinc for normal taste', 'Zinc contributes to the normal senses of taste and smell. A sudden change in either is not diagnosed by this list.', 'med-zinc', 'zinc'),
  composition('skin-maintenance', 'Maintain normal skin tissue', 'nutrition for skin maintenance', 'Vitamin A and niacin are involved in maintaining normal skin tissue or function.', `${VIT} med-niacin`, 'vitamin-a niacin'),
  composition('nerve-messengers', 'Supply a building block for nerve messengers', 'foods for acetylcholine', 'The body uses choline to make acetylcholine, a messenger used by nerves and muscles.', 'harvard-choline', 'choline'),
  composition('cellular-energy', 'Supply minerals for cellular energy', 'nutrients for making ATP', 'Phosphorus is part of ATP, and magnesium takes part in energy production.', 'med-phosphorus med-magnesium', 'phosphorus magnesium'),
  composition('fat-metabolism', 'Support normal fat metabolism', 'nutrients for processing fats', 'Riboflavin participates in fat breakdown; pantothenic acid is needed to make fatty acids.', 'harvard-b2 med-b5', 'riboflavin pantothenic-acid'),
  composition('iron-utilisation', 'Support normal iron utilisation', 'copper and iron utilisation', 'Copper works with iron in red blood cell formation and helps the body use dietary iron.', 'med-copper', 'copper'),
  composition('normal-heartbeat', 'Support normal heartbeat', 'minerals for a normal heartbeat', 'Magnesium and calcium participate in normal heart function. Palpitations or chest discomfort warrant medical assessment, not food treatment.', 'med-magnesium med-calcium', 'magnesium calcium'),
  composition('connective-tissue', 'Maintain connective tissue', 'nutrients for connective tissue maintenance', 'Vitamin C is involved in collagen in tendons and vessels; copper contributes to healthy blood vessels.', 'med-vitamin-c med-copper', 'vitamin-c copper'),
  composition('amino-acid-supply', 'Meet essential amino acid needs from food', 'essential amino acid sources', 'Essential amino acids come from dietary protein. Vary protein sources over the day; one ingredient need not cover every need.', 'med-amino-acids', 'protein'),
  composition('immune-proteins', 'Supply nutrients used by immune cells', 'nutrients for making antibodies', 'B6 participates in antibody formation, and zinc and copper contribute to normal immune function. This does not mean eating a food prevents infection.', 'med-b6 med-zinc med-copper', 'vitamin-b6 zinc copper'),
  composition('coenzyme-variety', 'Include B vitamins used as coenzymes', 'B vitamin coenzymes from food', 'Thiamin, riboflavin and niacin participate in the reactions that turn food into usable energy.', `${VIT} harvard-b2 med-niacin`, 'thiamin riboflavin niacin'),
  composition('lipid-transport', 'Support normal fat transport', 'choline for lipid transport', 'Choline is used to make phosphatidylcholine for fat transport. Here the focus is on plant ingredients for a meal.', 'harvard-choline', 'choline', plant),
  composition('cell-membranes', 'Include fats used in cell membranes', 'dietary fats for cell membranes', 'Omega-3 fats are components of cell membranes. Plant ALA and marine EPA/DHA are different forms.', OMEGA, 'ala epa-dha'),
  composition('plant-iron', 'Get iron from plant foods', 'non haem iron options', 'Plant foods supply non-haem iron, which is generally less readily absorbed than haem iron. A vitamin C partner can help.', 'med-iron', 'iron', plant),
  composition('vegetarian-b12', 'Find B12 without meat or eggs', 'vegetarian B12 without eggs', 'Dairy and specifically fortified products can contribute B12. Do not rely on ordinary unfortified plant foods; check the label.', 'med-b12', 'vitamin-b12', f => f.diet === 'veg' && (dairy(f) || /fortified/i.test(f.name))),
  composition('nondairy-calcium', 'Get calcium without dairy ingredients', 'plant calcium alternatives', 'Look for a measured calcium contribution in plant foods. Absorption differs by food; this is not an allergy guarantee.', 'med-calcium', 'calcium', plant),
  composition('fish-vitamin-d', 'Find naturally occurring vitamin D in fish', 'fish sources of vitamin D', 'Some fish contain vitamin D without fortification. The species and preparation affect the amount.', VIT, 'vitamin-d', fish),
  composition('plant-omega', 'Choose plant omega-3 sources', 'plant ALA instead of fish oil', 'Plant omega-3 is principally ALA. Conversion to EPA and DHA is limited; these forms are not equivalent.', OMEGA, 'ala', plant),
  composition('marine-omega', 'Choose marine omega-3 sources', 'fish with EPA or DHA', 'Fish and shellfish can supply marine omega-3 fats; species differ. Follow local mercury advice when choosing fish.', OMEGA, 'epa-dha', seafood),
  composition('plant-zinc', 'Plan zinc on a plant-based plate', 'plant sources of zinc', 'Beans, whole grains, nuts and seeds can contribute zinc; absorption varies, especially in high-phytate meals.', 'med-zinc', 'zinc', plant),
  composition('folate-vegetables', 'Add a folate-containing vegetable', 'vegetable sources of folate', 'Choose a vegetable with a measured folate contribution. Food folate does not replace prescribed folic acid.', VIT, 'folate', veg),
  composition('pulse-minerals', 'Add mineral-rich legumes', 'mineral sources among beans', 'Alongside protein, legumes can contribute iron or phosphorus. Measurements refer to the specific raw or cooked record.', PULSES, 'iron phosphorus', pulses),
  composition('fruit-fibre', 'Get fibre from whole fruit', 'high fibre fruits for snacking', 'Whole fruits can contribute dietary fibre; juice is not an equivalent fibre source.', FIBRE, 'fiber', fruit),
  composition('veg-potassium', 'Include potassium from produce', 'fruit and vegetable potassium sources', 'Potassium is present in some fruits and vegetables. A kidney-care team may advise an individual limit.', 'med-potassium', 'potassium', produce),
  composition('plant-magnesium', 'Plan magnesium from plant staples', 'plant sources of magnesium', 'Legumes, whole grains, nuts, seeds and greens are options for including magnesium without meat.', 'med-magnesium', 'magnesium', plant),
  composition('vegetarian-choline', 'Find choline on a vegetarian plate', 'vegetarian choline sources', 'Some plant and dairy foods can contribute choline; this list excludes eggs and meat.', 'harvard-choline', 'choline', f => f.diet === 'veg'),
  composition('nut-seed-vitamin-e', 'Choose vitamin E in nuts and seeds', 'nuts and seeds with vitamin E', 'Some nuts and seeds contain vitamin E; the measured composition determines inclusion, not the group name alone.', VIT, 'vitamin-e', any(nuts, seeds)),
  composition('grains-for-b-vitamins', 'Choose grain staples with B vitamins', 'B vitamins in my grain staple', 'Grains can contribute thiamin, riboflavin or niacin. Milling and enrichment affect the values.', VIT, 'thiamin riboflavin niacin', categories('grains')),
  composition('dairy-protein', 'Choose a dairy protein ingredient', 'protein from milk products', 'Plain dairy foods can contribute protein. Fat-only dairy ingredients do not count as protein sources.', 'med-protein', 'protein', dairy),
  composition('fish-b12', 'Find seafood that provides B12', 'seafood sources of B12', 'Some fish and shellfish provide B12. Choose by species rather than assuming all seafood contains the same amount.', 'med-b12', 'vitamin-b12', seafood),
  composition('plant-selenium', 'Find selenium in plant foods', 'meat free selenium sources', 'Some plant foods contribute selenium. Values vary with growing conditions and should not be used to calculate supplement doses.', 'med-selenium', 'selenium', plant),
  composition('mineral-snack', 'Choose a snack with magnesium or copper', 'nuts and seeds with magnesium or copper', 'Plain nuts or seeds can provide these minerals. Use ordinary snack portions, not the laboratory reference weight.', 'med-magnesium med-copper', 'magnesium copper', any(nuts, seeds)),
  composition('vitamin-k-greens', 'Plan leafy greens with vitamin K', 'leafy sources of vitamin K', 'Leafy vegetables can supply vitamin K. People on warfarin should discuss consistency with their clinician.', VIT, 'vitamin-k', leafy),
  composition('dietary-fibre-variety', 'Diversify fibre sources across food groups', 'different sources of fibre', 'Rotate measured sources of fibre rather than relying on one food or supplement. Increase intake gradually.', FIBRE, 'fiber'),
  composition('vegetarian-protein-fibre', 'Build a fibre-containing meatless snack', 'fibre in meatless snack foods', 'Look for fibre-containing nuts, seeds or pulses to include in a prepared snack; choose unsalted ingredients.', FIBRE, 'fiber', any(nuts, seeds, pulses)),
  composition('potassium-without-fruit', 'Find potassium beyond fruit', 'non fruit sources of potassium', 'Beans, milk, nuts, fish and vegetables can contribute potassium. This is not a potassium target for kidney disease.', 'med-potassium', 'potassium', f => !fruit(f) && !f.categories.includes('dry-fruits')),
  composition('meat-free-iron-partners', 'Add iron to a grain-based breakfast', 'iron in cereal grain nuts or seeds', 'A grain, nut or seed with measured iron can form part of a breakfast. Choose a vitamin C-containing accompaniment.', 'med-iron', 'iron', any(categories('grains'), nuts, seeds)),
  composition('meat-b12', 'Include B12 from a meat or poultry main', 'B12 in meat and poultry', 'Meat and poultry can supply B12. Preparation matters; this is a composition comparison, not advice to increase red meat.', 'med-b12', 'vitamin-b12', categories('meat')),
  composition('leafy-bone-minerals', 'Include bone-related minerals from vegetables', 'bone minerals from vegetables', 'Some vegetables contribute calcium or magnesium. They are part of a varied diet, not substitutes for treatment.', 'med-calcium med-magnesium', 'calcium magnesium', veg),
  composition('meatless-b6', 'Find B6 in meatless meals', 'meat free vitamin B6', 'Select a measured source of B6 without fish or meat. Legumes and other plants can contribute.', 'med-b6', 'vitamin-b6', plant),
  composition('produce-for-skin', 'Include provitamin A or vitamin C from produce', 'fruit and vegetables for normal skin tissue', 'Vitamin A supports normal skin and vitamin C contributes to collagen. The two vitamins have different functions.', `${VIT} med-vitamin-c`, 'vitamin-a vitamin-c', produce),
  composition('mixed-plant-protein', 'Rotate protein beyond beans', 'plant protein without beans or lentils', 'Some nuts, seeds and grains also contribute protein. Choose a measured source to vary the plant part of a meal.', 'med-protein', 'protein', all(plant, any(nuts, seeds, categories('grains')))),
];

