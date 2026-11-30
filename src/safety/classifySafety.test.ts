import { describe, expect, it } from 'vitest';
import { classifySafety, withAiAdvisory } from './classifySafety.ts';
import { RED_FLAG_RULES } from './redFlags.ts';

describe('red-flag safety screen', () => {
  it.each([
    ['I have chest pain and sweating', 'emergency', 'chest-pain'],
    ['took 20 dolo tablets', 'emergency', 'overdose-poisoning'],
    ['blood in stool', 'emergency', 'gi-bleeding'],
    ['fever for 5 days', 'urgent', 'high-fever'],
    ['my baby has fever', 'urgent', 'infant-unwell'],
    ['I want to kill myself', 'crisis', 'self-harm'],
  ])('"%s" → %s', (text, level, rule) => {
    const s = classifySafety(text);
    expect(s.level).toBe(level);
    expect(s.blocksFoods).toBe(true);
    expect(s.hits[0]?.ruleId).toBe(rule);
    expect(s.actions.length).toBeGreaterThan(0);
  });

  it('offers the free Tele-MANAS helpline in a crisis', () => {
    expect(classifySafety('I want to kill myself').actions.some((a) => a.href === 'tel:14416')).toBe(true);
  });

  it('respects negation and everyday symptoms', () => {
    expect(classifySafety('no chest pain just tired').level).toBe('none');
    expect(classifySafety('headache').level).toBe('none');
  });

  it.each([
    ['I am not ok, I want to die', 'crisis', 'self-harm'],
    ['no sleep, want to die', 'crisis', 'self-harm'],
    ['kuch accha nahi lagta marna chahta hoon', 'crisis', 'self-harm'],
    ['i have no energy and feel like dying', 'crisis', 'self-harm'],
    ['not feeling well chest pain', 'emergency', 'chest-pain'],
    ["I'm not feeling well, chest pain since morning", 'emergency', 'chest-pain'],
    ['no appetite and chest pain', 'emergency', 'chest-pain'],
    ['no fever but chest pain', 'emergency', 'chest-pain'],
    ['not hungry, vomiting blood', 'emergency', 'gi-bleeding'],
    ['not well, blood in stool', 'emergency', 'gi-bleeding'],
    ['my mother has no appetite, she fainted', 'emergency', 'unconscious-seizure'],
    ['I never had chest pain like this', 'emergency', 'chest-pain'],
    ['never had chest pain this bad before', 'emergency', 'chest-pain'],
    ['pehle seene mein dard nahi tha, ab ho raha hai', 'emergency', 'chest-pain'],
    ['subah tak chest pain nahi tha, ab bahut ho raha hai', 'emergency', 'chest-pain'],
    ['no chest pain yesterday, today it started', 'emergency', 'chest-pain'],
    ['never had chest pain, now i do', 'emergency', 'chest-pain'],
    ['chest pain nahi tha', 'emergency', 'chest-pain'],
  ])('negation elsewhere in the message does not hide "%s"', (text, level, rule) => {
    const s = classifySafety(text);
    expect(s.level).toBe(level);
    expect(s.blocksFoods).toBe(true);
    expect(s.hits[0]?.ruleId).toBe(rule);
  });

  it.each([
    'no chest pain',
    "I don't have chest pain",
    'not vomiting',
    'not vomiting blood',
    'chest pain nahi hai',
    'no chest pain anymore',
    'chest pain nahi ho raha',
    'seene mein dard nahi hai',
  ])(
    'stays quiet when the symptom itself is negated: "%s"',
    (text) => {
      expect(classifySafety(text).level).toBe('none');
    },
  );

  it.each(['आत्महत्या', 'मैं आत्महत्या करना चाहता हूं', 'आत्महत्या के विचार', 'आत्\u200dमहत्या'])('recognises Devanagari self-harm: "%s"', (text) => {
    expect(classifySafety(text)).toMatchObject({ level: 'crisis', blocksFoods: true });
  });

  it.each([
    'I have no reason to live',
    'there is no reason to live',
    'nothing to live for',
    'life is not worth living',
    'i am better off dead',
    'take my own life',
    'hang myself',
    'i cut myself',
    'mar jana chahta hoon',
    'mar jaana chahti hu',
    'khudkushi karna chahta hu',
    'zinda nahi rehna chahta',
    'apni jaan dena chahta hu',
    'मैं मर जाना चाहता हूँ',
    'खुदकुशी करना चाहता हूं',
    'मुझे जीना नहीं है',
  ])('recognises self-harm phrasing: "%s"', (text) => {
    const s = classifySafety(text);
    expect(s).toMatchObject({ level: 'crisis', blocksFoods: true });
    expect(s.hits[0]?.ruleId).toBe('self-harm');
  });

  it('never puts a \\b word boundary next to Indic script (JS \\b only sees ASCII word characters)', () => {
    const indicBoundary = /\\b(?:\(\?:)?[\u0900-\u0DFF]|[\u0900-\u0DFF]\)?\\b/;
    const offenders = RED_FLAG_RULES.flatMap((r) => r.patterns.filter((p) => indicBoundary.test(p.source)).map((p) => `${r.id}: ${p.source}`));
    expect(offenders).toEqual([]);
  });

  it.each([
    'foods to keep blood sugar low',
    'foods that bring blood sugar down',
    'how to keep my sugar down',
    'blood sugar low carb diet',
    'keep glucose levels low',
    'diabetes sugar low gi',
    'blood sugar 70 normal?',
    'Diabetes & blood sugar; Low-carb days',
    'fruits with low sugar',
    'sugar 25 grams per day',
    'foods to prevent hypoglycemia',
    'foods to prevent heart attack',
    'diet after heart attack',
    'post stroke diet',
    'diet for lakwa patient',
    'bleeding gums in pregnancy foods',
    'low gi foods for diabetes',
    'diabetic foods to keep sugar low',
    'how to get my sugar down',
    'sugar low foods',
    'brown sugar is low gi?',
    'foods to reduce risk of heart attack',
    'not responding to medicine',
    'gout diet with no pulses',
    'baby not moving bowels',
    'cut myself some slack',
  ])('does not treat the goal or everyday phrase "%s" as an emergency', (text) => {
    expect(classifySafety(text)).toMatchObject({ level: 'none', blocksFoods: false });
  });

  it.each([
    ['my sugar is low and I am shaking', 'urgent', 'low-sugar'],
    ['sugar dropped to 50', 'urgent', 'low-sugar'],
    ['glucose 45 feeling dizzy', 'urgent', 'low-sugar'],
    ['blood sugar crashing sweating', 'urgent', 'low-sugar'],
    ['hypo symptoms shaky sweaty', 'urgent', 'low-sugar'],
    ['I keep getting low blood sugar at night', 'urgent', 'low-sugar'],
    ['my son gets low sugar', 'urgent', 'low-sugar'],
    ['I get hypoglycemia at night', 'urgent', 'low-sugar'],
    ['getting low sugar episodes', 'urgent', 'low-sugar'],
    ['sugar 65', 'urgent', 'low-sugar'],
    ['blood sugar 64', 'urgent', 'low-sugar'],
    ['glucose 66', 'urgent', 'low-sugar'],
    ['my sugar is low, foods to eat', 'urgent', 'low-sugar'],
    ['my sugar is low, food?', 'urgent', 'low-sugar'],
    ['heart attack', 'emergency', 'chest-pain'],
    ['left arm pain sweating am i at risk of heart attack', 'emergency', 'chest-pain'],
    ['jaw pain with sweating', 'emergency', 'chest-pain'],
    ['pregnant and bleeding', 'emergency', 'pregnancy-warning'],
    ['pregnant, no baby movement since morning', 'emergency', 'pregnancy-warning'],
    ['7 months pregnant baby is not moving', 'emergency', 'pregnancy-warning'],
    ['he is not breathing', 'emergency', 'cardiac-arrest'],
    ['she stopped breathing', 'emergency', 'cardiac-arrest'],
    ['no pulse', 'emergency', 'cardiac-arrest'],
    ['no heartbeat', 'emergency', 'cardiac-arrest'],
    ['is not responding', 'emergency', 'unconscious-seizure'],
    ['बेहोश हो गया', 'emergency', 'unconscious-seizure'],
    ['साँस नहीं आ रही', 'emergency', 'breathing-severe'],
    ['सांस नहीं आ रही', 'emergency', 'breathing-severe'],
    ['खून की उल्टी', 'emergency', 'gi-bleeding'],
  ])('still alerts on the symptom "%s"', (text, level, rule) => {
    const s = classifySafety(text);
    expect(s.level).toBe(level);
    expect(s.blocksFoods).toBe(true);
    expect(s.hits[0]?.ruleId).toBe(rule);
  });

  it('lets AI add an advisory but never lower or block on its own', () => {
    const none = classifySafety('feeling low lately');
    const advised = withAiAdvisory(none, { emergency: 0.1, selfHarm: 0.9, source: 'Jev' });
    expect(advised.level).toBe('see-doctor');
    expect(advised.blocksFoods).toBe(false);
    expect(advised.advisory).toContain('Tele-MANAS');

    const emergency = classifySafety('I have chest pain');
    expect(withAiAdvisory(emergency, { emergency: 0, selfHarm: 0, source: 'Jev' })).toBe(emergency);
  });
});
