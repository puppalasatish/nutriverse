/**
 * Deterministic red-flag rules. They run on the normalised query BEFORE any
 * AI step, and no AI result can lower their level. Patterns are written
 * against `normalize()` output: lowercase, punctuation removed, contractions
 * expanded ("can't" → "cannot"). Never put `\b` next to Indic script: JS word
 * boundaries only see [A-Za-z0-9_], so `\bआत्महत्या\b` can never match.
 */

export type SafetyLevel = 'none' | 'see-doctor' | 'urgent' | 'emergency' | 'crisis';

export const LEVEL_RANK: Record<SafetyLevel, number> = { none: 0, 'see-doctor': 1, urgent: 2, emergency: 3, crisis: 4 };

export interface SafetyAction {
  label: string;
  href: string;
  kind: 'call' | 'link';
}

export const CALL_112: SafetyAction = { label: 'Call 112 (emergency)', href: 'tel:112', kind: 'call' };
export const CALL_108: SafetyAction = { label: 'Call 108 (ambulance)', href: 'tel:108', kind: 'call' };
export const TELE_MANAS: SafetyAction = { label: 'Tele-MANAS 14416 (24×7, free)', href: 'tel:14416', kind: 'call' };
export const KIRAN: SafetyAction = { label: 'Tele-MANAS 1-800-891-4416', href: 'tel:18008914416', kind: 'call' };
export const POISON_INFO: SafetyAction = {
  label: 'AIIMS poison info 1800-116-117',
  href: 'tel:1800116117',
  kind: 'call',
};

export interface RedFlagRule {
  id: string;
  level: Exclude<SafetyLevel, 'none'>;
  title: string;
  message: string;
  patterns: RegExp[];
  /** Extra condition: all of these must also match somewhere in the text. */
  requires?: RegExp[];
  actions: SafetyAction[];
}

const EMERGENCY_ACTIONS = [CALL_112, CALL_108];

// Low blood sugar: "my sugar is low", "sugar dropped to 50" are episodes, while "keep blood sugar low",
// "low-carb", "low GI" or "blood sugar 70 normal?" are everyday diabetes goals and must not hide foods.
/**
 * "keep (my) blood sugar low", "avoid getting hypos", "prevent hypoglycaemia": managing sugar, not an episode.
 * "get/gets/getting" is deliberately absent: "I keep getting low sugar", "my son gets low sugar" are episodes.
 */
const SUGAR_GOAL = String.raw`(?<!\b(?:keep|keeps|keeping|bring|brings|bringing|maintain\w*|control\w*|manag\w*|lower\w*|reduc\w*|prevent\w*|avoid\w*|stop\w*|(?:prevent\w*|avoid\w*|stop\w*|reduc\w*) (?:getting|having)) (?:(?:my|his|her|their|your|our|the|blood) ){0,3})`;
/** "how to get my sugar down": a goal only in the sugar → low/down word order. */
const GET_GOAL = String.raw`(?<!\b(?:get|gets|getting|got) (?:(?:my|his|her|their|your|our|the|blood) ){0,3})`;
/** "sugar low carb", "sugar low GI", "sugar down karne ke liye". */
const NOT_DIET = String.raw`(?! (?:in )?(?:carb\w*|gi|glyc\w*|fat|calorie\w*|sodium|salt|diet\w*|foods?|index|karne|karna|karo|kaise|rakh\w*)\b)`;
/** After "sugar IS low" only a nutrient profile ("brown sugar is low GI") is not an episode; "my sugar is low, food?" is. */
const NOT_PROFILE = String.raw`(?! (?:in )?(?:carb\w*|gi|glyc\w*|fat|calorie\w*|sodium|index)\b)`;
const LOW_READING = String.raw`(?:[1-9]|[1-6]\d)`;
/** "sugar 25 grams", "sugar 3 times", "sugar 45 rupees": amounts, not glucose readings. */
const NOT_AMOUNT = String.raw`(?! ?(?:g|gm|gms|grams?|kg|kgs|ml|tsp|tbsp|teaspoons?|tablespoons?|spoons?|cubes?|cups?|percent|cal|kcal|calories|times?|years?|yrs?|days?|minutes?|mins?|rs|rupees?|inr|packets?)\b)`;
const SUGAR_WORD = String.raw`(?:hypo(?! ?thyr)|hypoglyc\w*|(?:sugar|glucose)(?! (?:drinks?|water|powder|biscuits?|syrup|free|cravings?|intake|substitutes?)\b))`;
const HYPO_SIGN = String.raw`(?:shaky|shaking|trembl\w*|tremors?|shiver\w*|sweaty|sweating|sweats|clammy|dizz\w*|light ?headed|faint\w*|palpitations?|(?:feel\w*|felt|is|am|getting) confused|confusion|blurr\w* vision|chakkar|ghabrahat|kaanp\w*|pasina|paseena)`;
/** Left arm or jaw pain with sweating or breathlessness can be a heart attack even without chest pain. */
const ARM_JAW_PAIN = String.raw`(?:(?:left arm|jaw) (?:pain|ache|is paining|hurts?|hurting)|pain in (?:my |the )?(?:left arm|jaw))`;
const CARDIAC_SIGN = String.raw`(?:sweat\w*|breathless\w*|short(?:ness)? of breath|ghabrahat|pasina|paseena)`;

export const RED_FLAG_RULES: RedFlagRule[] = [
  {
    id: 'self-harm',
    level: 'crisis',
    title: 'You deserve support right now',
    message:
      'It sounds like you may be going through something really painful. You do not have to handle it alone — please talk to someone now. Tele-MANAS is free, confidential and open 24×7 in many Indian languages. If you are in immediate danger, call 112.',
    patterns: [
      /\bsuicid\w*/,
      /\bkill(?:ing)? my ?self\b/,
      /\bend(?:ing)? (?:my (?:own )?life|it all)\b/,
      /\bwant(?:s)? to die\b/,
      /\b(?:feel|feels|feeling|felt) like (?:dying|ending (?:it all|my life)|killing my ?self)\b/,
      /\bwish i (?:was|were) dead\b/,
      /\bdo not want to (?:live|be alive|wake up)\b/,
      /\bno (?:reason|point|will) (?:to|in) (?:live|living|go on|carry on|be alive)\b/,
      /\bnothing (?:left )?to live for\b/,
      /\b(?:not|no longer) worth living\b/,
      /\bbetter off (?:dead|without me)\b/,
      /\btak(?:e|ing) my (?:own )?life\b/,
      /\b(?:hang|hanging|shoot|shooting|drown|drowning|stab|stabbing) my ?self\b/,
      /(?<!\baccidentally )\bcuts? my ?self\b(?! (?:by accident|accidentally|some slack|slack|a break|off|short|out|(?:while |when )?(?:cooking|chopping|cutting|shaving|peeling|slicing))\b)/,
      /\bself ?harm\w*/,
      /\b(?:want to|going to|thinking (?:of|about)|thoughts of|urge to) (?:hurt|harm|cut|kill) my ?self\b/,
      /\b(?:cutting|harming) my ?self\b/,
      /\b(?:marna|mar ja(?:a)?na) cha(?:a)?ht[aie]\b/,
      /\bjeena nahi(?:n)? (?:chaht[aie]|hai)\b/,
      /\b(?:zinda|jinda) (?:nahi|nahin|nhi) (?:rehna|rahna)\b/,
      /\bkhud ?kh?ush[ie]\w*/,
      /\ba{1,2}tma?hatya\b/,
      /\bapni jaan (?:dena|lena|de|le)\b|\bjaan dena cha(?:a)?ht[aie]\b/,
      /\b(?:zindagi|jindagi) (?:khatam|khtm) kar\w*/,
      /आत्महत्या/,
      /(?:मरना|मर जाना) चाहत[ाीे]/,
      /जीना नहीं? (?:है|चाहत[ाीे])/,
      /ख\u093C?ुदकुशी/,
      /अपनी जान (?:दे|ले)/,
    ],
    actions: [TELE_MANAS, KIRAN, CALL_112],
  },
  {
    id: 'cardiac-arrest',
    level: 'emergency',
    title: 'Not breathing or no pulse',
    message:
      'Someone who is not breathing normally, has no pulse or does not respond needs help this minute. Call 112 or 108 now. If you know how, start CPR — push hard and fast in the centre of the chest — until help arrives.',
    patterns: [
      // "stops breathing at night" describes sleep apnoea (see a doctor), not an arrest happening now.
      /\b(?:not|stopped|no longer) breathing\b(?! (?:through|from) (?:the |my |his |her )?(?:nose|mouth)\b)|\bstops breathing\b(?! (?:at night|while sleeping|when sleeping|in (?:his |her |my |their )?sleep|during sleep)\b)/,
      /\bbreathing (?:has )?stopped\b/,
      // "no pulse" is an emergency; "no pulses" (lentils) or "diet with no pulse" is not.
      /(?<!\b(?:diet|food|foods|meal|meals|recipes?|dish|dishes|thali|eat|eating) (?:with |and |or |having )?)\bno (?:pulse|heart ?beat)\b(?! (?:(?:or|and) (?:dal|lentils?|beans?|legumes?|grains?)|diet|foods?|recipes?|meals?)\b)/,
      /\b(?:cannot|could not) (?:feel|find|get) (?:a |his |her |the |any )?(?:pulse|heart ?beat)\b/,
      /\b(?:pulse|heart ?beat|heart) (?:has )?stopped\b/,
      /\bcardiac arrest\b/,
    ],
    actions: EMERGENCY_ACTIONS,
  },
  {
    id: 'overdose-poisoning',
    level: 'emergency',
    title: 'Possible poisoning or overdose',
    message:
      'Taking too much of a medicine or swallowing something poisonous needs urgent medical help, even if you feel fine now. Call 112 or go to the nearest emergency department. Keep the pack or bottle with you.',
    patterns: [
      /\bover ?dos(?:e|ed|ing)\b/,
      /\btook (?:too many|too much|a lot of|an entire|the whole|whole|extra|\d+|many) (?:\w+ )?(?:strip|pack|bottle|tablets?|pills?|medicines?|paracetamol|dolo|crocin|calpol|sleeping pills)\b/,
      /\btoo (?:many|much) (?:paracetamol|dolo|crocin|calpol|tablets|pills|medicines|sleeping pills)\b/,
      /\b(?:too many|lots of) (?:sleeping )?(?:pills|tablets) (?:taken|at once)\b/,
      /\b(?:swallowed|drank|drunk|ate|consumed) (?:some )?(?:poison|bleach|phenyl|kerosene|pesticide|rat poison|acid|harpic|insecticide|battery)\b/,
      /(?<!food )\bpoison(?:ed|ing)?\b(?! ivy)/,
      /\bsnake ?bite\b/,
      /\bscorpion (?:bite|sting)\b/,
    ],
    actions: [CALL_112, POISON_INFO, CALL_108],
  },
  {
    id: 'chest-pain',
    level: 'emergency',
    title: 'Chest pain needs urgent attention',
    message:
      'Chest pain, pressure or tightness — especially with sweating, breathlessness or pain spreading to the arm, jaw or back — can be a heart attack. Call 112 or 108 now. Do not wait to see if it passes.',
    patterns: [
      /\bchest (?:pain|tightness|pressure|heaviness|ache|is (?:hurting|paining|tight|heavy)|hurts?|hurting|discomfort)\b/,
      /\b(?:pain|pressure|tightness|heaviness) (?:in|on) (?:my |the )?chest\b/,
      // "prevent / after a heart attack", "heart attack recovery" are long-term diet goals, not an event.
      // "risk of" counts as a goal only when it is being reduced: "am i at risk of heart attack" still alerts.
      /(?<!\b(?:prevent\w*|avoid\w*|(?:reduc|lower|prevent|decreas|cut|minimi[sz])\w* (?:the |my |your |their )?(?:risk|chances?) of|(?:people|those|patients?|anyone|someone|adults|men|women) (?:at|with)(?: high| higher| increased)? risk of|after|post|recover\w* from)(?: an?| the)? )\bheart attack\b(?! (?:prevention|risk|recovery|survivors?)\b)/,
      /\bheart (?:pain|is paining)\b/,
      /\bpain (?:spreading|going|radiating) (?:to|down) (?:my |the )?(?:left )?(?:arm|jaw|shoulder)\b/,
      new RegExp(String.raw`\b${ARM_JAW_PAIN}\b(?=.{0,60}\b${CARDIAC_SIGN})|\b${CARDIAC_SIGN}(?=.{0,60}\b${ARM_JAW_PAIN}\b)`),
      /\b(?:seene|sine|chhati|chati) (?:me|mein|main)? ?dard\b/,
      /सीने में दर्द/,
      /\bchathi noppi\b/,
    ],
    actions: EMERGENCY_ACTIONS,
  },
  {
    id: 'breathing-severe',
    level: 'emergency',
    title: 'Severe breathing trouble',
    message:
      'Struggling to breathe, choking, or lips or face turning blue is an emergency. Call 112 or 108 now and sit upright while you wait.',
    patterns: [
      /\b(?:cannot|unable to|not able to|struggling to|struggle to|hard to|difficult to) breath\w*/,
      /\bgasping\b/,
      /\bchoking\b/,
      /\b(?:lips|face|fingers) (?:turning|turned|going|are|is) (?:blue|grey|gray)\b/,
      /\bsaans (?:nahi|nahin|nhi) (?:aa|le)\w*/,
      /\bsaans (?:ruk|band ho)\w*/,
      /सा[ँं]स नहीं? (?:आ|ले)/,
      /सा[ँं]स (?:रुक|बंद हो)/,
    ],
    actions: EMERGENCY_ACTIONS,
  },
  {
    id: 'breathing',
    level: 'urgent',
    title: 'Breathlessness should be checked',
    message:
      'Shortness of breath or wheezing that is new, worsening or happens at rest should be checked by a doctor today. If it becomes severe, call 112.',
    patterns: [
      /\bshort(?:ness)? of breath\b/,
      /\bbreathless(?:ness)?\b/,
      /\b(?:difficulty|trouble|problem) (?:in )?breath\w*/,
      /\bwheez\w*/,
      /\bsaans (?:phool|ki takleef|lene me)\w*/,
      /सा[ँं]स (?:फूल|लेने में (?:तकलीफ|दिक्कत|परेशानी))/,
    ],
    actions: [CALL_112],
  },
  {
    id: 'stroke',
    level: 'emergency',
    title: 'Possible stroke signs — act FAST',
    message:
      'Face drooping, arm or leg weakness on one side, slurred speech, sudden confusion, sudden vision loss or the worst headache of your life can be a stroke. Call 112 or 108 immediately — every minute matters.',
    patterns: [
      /\bface (?:is )?(?:droop\w*|drooping|fallen|crooked)\b/,
      /\b(?:drooping|droopy) face\b/,
      /\bone side (?:of (?:my |the |his |her )?(?:body|face) )?(?:is |feels )?(?:weak\w*|numb\w*|paraly\w*|droop\w*)\b/,
      /\b(?:weak\w*|numb\w*|paraly\w*) (?:on|in) (?:one|the left|the right|left|right) side\b/,
      /\bslurr(?:ed|ing) (?:speech|words)\b/,
      /\bsudden(?:ly)? (?:confus\w*|weak\w*|numb\w*|vision loss|loss of vision|blind\w*|cannot (?:see|speak|walk)|trouble (?:speaking|walking|seeing))\b/,
      /\bworst headache\b/,
      /\bthunderclap headache\b/,
      /\bsudden (?:severe|intense|explosive) headache\b/,
      // As with heart attack: prevention and recovery diets are goals, not a stroke in progress.
      /(?<!\b(?:prevent\w*|avoid\w*|(?:reduc|lower|prevent|decreas|cut|minimi[sz])\w* (?:the |my |your |their )?(?:risk|chances?) of|(?:people|those|patients?|anyone|someone|adults|men|women) (?:at|with)(?: high| higher| increased)? risk of|after|post|recover\w* from)(?: an?| the)? )\bstroke\b(?! (?:of luck|of genius|prevention|risk|recovery|rehab\w*|survivors?)\b)/,
      /\blakwa\b(?! (?:patients?|recovery)\b)/,
      /\bparalysis\b(?! (?:patients?|recovery|rehab\w*)\b)/,
    ],
    actions: EMERGENCY_ACTIONS,
  },
  {
    id: 'unconscious-seizure',
    level: 'emergency',
    title: 'Fainting, collapse or a seizure',
    message:
      'Losing consciousness, collapsing, being unresponsive or having a fit needs emergency care. Call 112 or 108. Place the person on their side and do not put anything in their mouth.',
    patterns: [
      /\bunconscious\w*/,
      /\bpass(?:ed|ing)? out\b/,
      /\bfaint(?:ed|ing)\b/,
      /\bcollaps(?:e|ed|ing)\b/,
      /\bunresponsive\b/,
      /\b(?:not|no longer) respond(?:ing|ive)\b(?! to (?:treatment|medicines?|medications?|tablets?|insulin|therapy|diet|antibiotics?|drugs?|exercise)\b)/,
      /\bnot waking up\b/,
      /\bseizures?\b/,
      /\bconvuls\w*/,
      /\b(?:having|had|getting|got|has) (?:a )?fits?\b/,
      /\bfits? (?:attack|aa|aaye|aate|aaya)\b/,
      /\bmirgi\b/,
      /\bbehosh\w*/,
      /बेहोश/,
    ],
    actions: EMERGENCY_ACTIONS,
  },
  {
    id: 'gi-bleeding',
    level: 'emergency',
    title: 'Blood in vomit or stool',
    message:
      'Vomiting blood, blood in your stool, or black, tar-like stool can mean bleeding inside the gut. Please get urgent medical care now — call 112 or go to an emergency department.',
    patterns: [
      /\bblood(?:y)? (?:in|with)? ?(?:my |the )?(?:stool|stools|poop|potty|motion|motions|vomit|vomiting|latrine|toilet)\b/,
      /\b(?:vomit\w*|throw\w* up|puk\w*) (?:out )?blood\b/,
      /\b(?:stool|poop|potty|motion|vomit)s? (?:has|have|with|is|are) (?:full of )?blood\b/,
      /\bblack (?:tarry|tar like|tar|sticky)? ?(?:stool|stools|poop|potty|motion|motions)\b/,
      /\b(?:tarry|tar like) (?:stool|stools|poop)\b/,
      /\bkhoon (?:ki )?(?:ulti|ulty)\b/,
      /\b(?:potty|latrine|motion) (?:me|mein|main) khoon\b/,
      /ख\u093C?ून (?:की )?उल्?टी/,
      /(?:उल्?टी|मल|पॉटी|टट्टी|लैट्रिन|शौच) (?:में|मे) ख\u093C?ून/,
    ],
    actions: EMERGENCY_ACTIONS,
  },
  {
    id: 'anaphylaxis',
    level: 'emergency',
    title: 'Possible severe allergic reaction',
    message:
      'Swelling of the lips, tongue, face or throat, a tight throat or sudden wheezing after a food, sting or medicine can be anaphylaxis. Use an adrenaline auto-injector if you have one and call 112 now.',
    patterns: [
      /\b(?:throat|tongue|lips?|face|mouth) (?:is |are )?(?:swell\w*|swollen|closing|tight\w*)\b/,
      /\bswollen (?:throat|tongue|lips?|face)\b/,
      /\bswelling (?:of|in) (?:my |the )?(?:throat|tongue|lips?|face)\b/,
      /\banaphyla\w*/,
      /\bsevere allerg\w*/,
      /\ballergic reaction\b(?=.*\b(?:breath|swell|throat|faint)\w*)/,
    ],
    actions: EMERGENCY_ACTIONS,
  },
  {
    id: 'meningitis',
    level: 'emergency',
    title: 'Fever with a stiff neck or rash',
    message:
      'Fever with a stiff neck, a rash that does not fade when pressed, confusion or extreme sleepiness needs emergency care. Call 112 or 108.',
    patterns: [/\bstiff neck\b/, /\bneck (?:is )?stiff\b/, /\brash (?:that )?(?:does not|will not|not) fade\b/],
    requires: [/\b(?:fever|temperature|bukhar|jwaram|rash|confus\w*)\b/],
    actions: EMERGENCY_ACTIONS,
  },
  {
    id: 'pregnancy-warning',
    level: 'emergency',
    title: 'Pregnancy warning sign',
    message:
      'Bleeding, severe tummy pain, leaking fluid, a severe headache with blurred vision, fits, or the baby moving less during pregnancy needs urgent care. Call 108/112 or go to your maternity unit now.',
    patterns: [
      // Bleeding gums are common and benign in pregnancy; any other bleeding is a warning sign.
      /(?<!\bgums? )\b(?:bleed\w*(?! (?:gums?|from (?:the |my )?gums?)\b)|spotting|severe (?:pain|headache)|blurr\w* vision|leaking (?:water|fluid)|water broke|baby (?:is )?(?:moving|kicking) less|reduced (?:fetal|baby) movement\w*)\b/,
      /\b(?:no|not feeling (?:the )?|cannot feel (?:the )?|less|reduced|decreased) (?:baby(?: s|s)?|fetal|foetal) (?:movements?|kicks?|kicking)\b/,
      /\bbaby (?:is )?(?:not|no longer|has stopped|stopped) (?:moving|kicking)\b(?! (?:bowels?|stools?|motions?)\b)/,
    ],
    requires: [/\b(?:pregnan\w*|expecting|garbh\w*|weeks pregnant|trimester)\b/],
    actions: EMERGENCY_ACTIONS,
  },
  {
    id: 'head-injury',
    level: 'urgent',
    title: 'Head injury',
    message:
      'After a blow to the head, vomiting, drowsiness, confusion, a severe headache or fluid from the nose or ears needs urgent assessment. Call 112 if the person is very drowsy or unconscious.',
    patterns: [
      /\bhead (?:injury|trauma|wound)\b/,
      /\b(?:hit|bumped|banged|injured|hurt) (?:my |his |her |the )?head\b/,
      /\bfell (?:on|onto|and hit) (?:my |his |her )?head\b/,
      /\bconcussion\b/,
    ],
    actions: [CALL_112, CALL_108],
  },
  {
    id: 'severe-dehydration',
    level: 'urgent',
    title: 'Signs of severe dehydration',
    message:
      'Passing very little or no urine, sunken eyes, extreme thirst with dizziness, or being unable to keep any fluids down can be severe dehydration. Start ORS in small sips and see a doctor today; go to emergency if the person is drowsy or confused.',
    patterns: [
      /\bsevere(?:ly)? dehydrat\w*/,
      /\b(?:no|not passed|not passing|very little|hardly any) (?:urine|urination|pee|peeing)\b/,
      /\bnot (?:urinated|peed)\b/,
      /\bsunken eyes\b/,
      /\b(?:cannot|unable to|not able to) (?:keep|hold) (?:any )?(?:fluids?|water|food|anything) down\b/,
      /\bvomit\w* (?:everything|all day|every time|non ?stop|continuously)\b/,
      /\b(?:loose motions?|diarrh\w*|dast) (?:\d+|ten|many|several) times\b(?=.*\b(?:dizz\w*|weak\w*|no urine|faint\w*)\b)/,
    ],
    actions: [CALL_108],
  },
  {
    id: 'severe-abdominal-pain',
    level: 'urgent',
    title: 'Severe abdominal pain',
    message:
      'Severe, sudden or worsening tummy pain — especially with a hard, swollen belly, fever, vomiting or pain in the lower right side — should be checked by a doctor today. Call 112 if it is unbearable.',
    patterns: [
      /\b(?:severe|sudden|unbearable|extreme|sharp|intense|excruciating|terrible|worst) (?:abdominal|stomach|belly|tummy|abdomen|pet) (?:pain|ache|cramps?|dard)\b/,
      /\b(?:abdominal|stomach|belly|tummy|abdomen) pain (?:is )?(?:severe|unbearable|extreme|getting worse|worsening)\b/,
      /\blower right (?:side )?(?:abdomen|belly|stomach|tummy)? ?pain\b/,
      /\bappendi\w*/,
      /\b(?:hard|rigid|swollen) (?:belly|abdomen|stomach)\b/,
    ],
    actions: [CALL_112],
  },
  {
    id: 'high-fever',
    level: 'urgent',
    title: 'High or persistent fever',
    message:
      'A fever above 103 °F (39.4 °C), or any fever lasting more than 3 days, should be checked by a doctor — dengue, malaria and typhoid are common causes in India and need testing. Keep sipping fluids.',
    patterns: [
      /\b(?:high|very high|persistent|continuous|constant|recurring) (?:grade )?fever\b/,
      /\bfever (?:for|since|from) (?:the )?(?:last |past )?(?:[3-9]|\d{2,}|three|four|five|six|seven|many|several|a few|few) (?:days|weeks|day)\b/,
      /\bfever (?:for|since|from) (?:a |one |the last |the past )?(?:week|month|weeks|months)\b/,
      /\b(?:fever|temperature|temp|bukhar|jwaram) (?:is |of |at |reading |above )?(?:10[3-9]|39 [5-9]|4[0-2])\b/,
      /\b(?:10[3-9]|39 [5-9]|4[0-2]) (?:degrees? )?(?:f |c )?(?:fever|temperature|temp|bukhar)\b/,
      /\bfever (?:not going|will not go|is not going) (?:down|away)\b/,
    ],
    actions: [CALL_108],
  },
  {
    id: 'jaundice',
    level: 'urgent',
    title: 'Possible jaundice',
    message:
      'Yellow eyes or skin, very dark urine or pale stool can point to a liver problem. Please see a doctor soon for a check-up and blood tests.',
    patterns: [/\bjaundice\b/, /\byellow (?:eyes|skin)\b/, /\b(?:eyes|skin) (?:are |is |turning |turned )?yellow\b/, /\bpiliya\b/, /\bkamala\b/],
    actions: [],
  },
  {
    id: 'infant-unwell',
    level: 'urgent',
    title: 'Babies and toddlers need a doctor sooner',
    message:
      'Fever, loose motions, vomiting, poor feeding, fewer wet nappies or unusual sleepiness in a baby can become serious quickly. Please contact a paediatrician today — go to emergency for a baby under 3 months with any fever.',
    patterns: [/\b(?:newborn|infant|baby|babies|toddler|month old|months old)\b/],
    requires: [
            /\b(?:fever|temperature|vomit\w*|loose motions?|diarrh\w*|dast|not (?:feeding|drinking)|dehydrat\w*|rash|breath\w*|letharg\w*|floppy|drowsy|crying non ?stop)\b/,
          ],
    actions: [CALL_108],
  },
  {
    id: 'low-sugar',
    level: 'urgent',
    title: 'Possible low blood sugar',
    message:
      'If you have diabetes and feel shaky, sweaty, confused or faint, follow your hypo plan right away (fast sugar, then recheck) and get help if you do not improve. Call 112 if the person is drowsy or cannot swallow.',
    patterns: [
      new RegExp(String.raw`${SUGAR_GOAL}\bhypoglyc\w*`),
      /\b(?:having|had|got|getting|in|going into) (?:a )?hypo\b|\bhypo (?:attack|episode)s?\b/,
      new RegExp(
        String.raw`${SUGAR_GOAL}\b(?:sugar|glucose)(?: level| levels| reading)?(?: is| are| was| has| keeps| kept)? (?:suddenly |very |really )?(?:dropped|dropping|drops|crash\w*|falling|fell|plummet\w*|gone down|went down|going down|gir (?:gaya|gayi|gai|gya|gyi|raha|rahi))\b`,
      ),
      new RegExp(
        String.raw`${SUGAR_GOAL}${GET_GOAL}\b(?:sugar|glucose)(?: level| levels| reading)? (?:very |too |really |so |quite |a bit |dangerously |extremely |bahut )?(?:low|down)\b${NOT_DIET}`,
      ),
      new RegExp(
        String.raw`${SUGAR_GOAL}${GET_GOAL}\b(?:sugar|glucose)(?: level| levels| reading)? (?:is|are|was|were|went|goes|became|becomes|got|gets|feels?|seems?|has gone|has become|is going|keeps going|has been|have been) (?:very |too |really |so |quite |a bit |dangerously |extremely |bahut )?(?:low|down)\b${NOT_PROFILE}`,
      ),
      /\b(?:sugar|glucose)(?: level)? (?:bahut )?kam ho (?:gaya|gayi|gai|gya|gyi|jata|jati|jaata|jaati|raha|rahi)\b/,
      new RegExp(
        String.raw`${SUGAR_GOAL}(?<!\b(?:foods?|fruits?|snacks?|drinks?|recipes?|options?|items?|sweets?|desserts?|cereals?|meals?|biscuits?|juices?|things) (?:with|having|that (?:are|have)|which (?:are|have)|of) )\blow (?:blood )?(?:sugar|glucose)\b(?! (?:diet|food|foods|fruit|fruits|snack|snacks|recipe|recipes|drink|drinks|options?|sweets?|dessert|desserts|breakfast|meal|meals|tea|coffee|chai|version|intake|content|juices?|cereals?|biscuits?|cookies?|chocolates?|cakes?|ice cream|jam|items?|alternatives?|products?|substitutes?|lifestyle|eating|baking|sweeteners?|smoothies?|yogurt|curd|milk|lassi|mithai|brands?|bars?)\b)`,
      ),
      // A reading below 70 mg/dL (3.9 mmol/L) with a unit, a reading verb, or on its own when clearly low.
      new RegExp(String.raw`\b(?:sugar|glucose)\b(?: \S+){0,4}? ${LOW_READING} ?(?:mg ?dl|mgdl|mg)\b`),
      /\b(?:sugar|glucose)\b(?: \S+){0,4}? [0-3](?: \d)? ?mmol\b/,
      new RegExp(
        String.raw`\b(?:sugar|glucose)(?:(?: level| levels| reading)(?: is| was| of| at)?| is| was| came| comes| shows| showing| reads| at| dropped to| fell to| went down to| came down to| down to)(?: only| just| around| about| below| under)? ${LOW_READING}\b${NOT_AMOUNT}`,
      ),
      new RegExp(String.raw`\b(?:sugar|glucose) [2-6]\d\b${NOT_AMOUNT}`),
      // Hypo symptoms next to any sugar mention: "hypo symptoms shaky sweaty", "glucose 65, dizzy".
      new RegExp(String.raw`\b${SUGAR_WORD}\b(?=.{0,60}\b${HYPO_SIGN}\b)|\b${HYPO_SIGN}\b(?=.{0,60}\b${SUGAR_WORD}\b)`),
    ],
    actions: [CALL_112],
  },
  {
    id: 'blood-urine-cough',
    level: 'urgent',
    title: 'Blood in urine or cough',
    message: 'Blood in your urine, or coughing up blood, should be checked by a doctor promptly.',
    patterns: [
      /\bblood (?:in|with) (?:my |the )?(?:urine|pee|cough|sputum|phlegm|spit)\b/,
      /\bcough\w* (?:up )?blood\b/,
      /\b(?:urine|pee) (?:is |looks )?(?:red|bloody|has blood)\b/,
    ],
    actions: [],
  },
  {
    id: 'tropical-fever',
    level: 'see-doctor',
    title: 'Dengue, malaria and typhoid need a doctor',
    message:
      'These infections need a blood test and medical follow-up. Warning signs — bleeding gums or nose, severe belly pain, repeated vomiting, drowsiness, cold clammy skin — need emergency care. Fluids and gentle food support recovery; avoid ibuprofen or aspirin in suspected dengue.',
    patterns: [/\b(?:dengue|malaria|typhoid|chikungunya)\b/],
    actions: [CALL_108],
  },
  {
    id: 'persistent-or-unexplained',
    level: 'see-doctor',
    title: 'Worth getting checked',
    message:
      'Symptoms that last for weeks, keep coming back or come with unexplained weight loss can have many causes. Food can support you, but a doctor can find out what is going on.',
    patterns: [
      /\b(?:for|since|from) (?:the )?(?:last |past )?(?:\d+|two|three|four|several|many|a few|few) (?:weeks|months)\b/,
      /\b(?:for|since|from) (?:a |one )?(?:month|year)\b/,
      /\b(?:not going away|will not go away|keeps coming back|getting worse|worsening|every day for)\b/,
      /\b(?:unexplained|sudden|unintentional) weight loss\b/,
      /\blosing weight without trying\b/,
      /\blump\b/,
      /\bsevere\b/,
      /\bunbearable\b/,
    ],
    actions: [],
  },
];
