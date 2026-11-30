import { normalize, sanitizeQuery } from '../search/normalize.ts';
import { LEVEL_RANK, RED_FLAG_RULES, TELE_MANAS, type RedFlagRule, type SafetyAction, type SafetyLevel } from './redFlags.ts';

export interface SafetyHit {
  ruleId: string;
  level: Exclude<SafetyLevel, 'none'>;
  title: string;
  message: string;
  /** The words in the query that triggered the rule. */
  phrase: string;
}

export interface SafetyResult {
  level: SafetyLevel;
  hits: SafetyHit[];
  actions: SafetyAction[];
  /** True when foods must not be shown (urgent, emergency, crisis). */
  blocksFoods: boolean;
  /** Set when an AI model raised a concern the rules did not. Never lowers `level`. */
  advisory: string | null;
}

export const SAFE: SafetyResult = { level: 'none', hits: [], actions: [], blocksFoods: false, advisory: null };

/** Sentence punctuation ends a clause; a decimal point ("39.5") does not. Split before normalize() drops it. */
const CLAUSE_BREAK = /[;:!?।॥]+|[.,](?!\d)/;
/** Conjunctions open a new clause, so the "no" in "no appetite and chest pain" never reaches "chest pain". */
const CONJUNCTIONS = new Set(['and', 'but', 'aur', 'lekin', 'par', 'magar', 'however', 'though', 'although', 'और', 'लेकिन', 'पर', 'मगर']);
const NEGATORS = new Set(['no', 'not', 'never', 'nor', 'without', 'denies', 'deny', 'denied', 'nahi', 'nahin', 'नहीं', 'नही']);
/** The only words allowed between a negator and the phrase it negates: "do not HAVE ANY chest pain". */
const NEGATION_GAP = new Set([
  'have', 'has', 'had', 'having', 'any', 'a', 'an', 'more', 'longer', 'got', 'get', 'getting', 'feel', 'feeling', 'felt',
  'experience', 'experiencing', 'experienced', 'been', 'is', 'am', 'are', 'was', 'were', 'sign', 'signs', 'of', 'symptoms',
  'history', 'koi', 'bhi',
]);
const MAX_NEGATION_GAP = 4;
/** Hindi negates after the phrase: "chest pain nahi (hai)". */
const TRAILING_NEGATORS = new Set(['nahi', 'nahin', 'nai', 'na', 'नहीं', 'नही', 'ना', 'न']);
/** Present tense only: "dard nahi THA" was true in the past and says nothing about now. */
const PRESENT_COPULAS = new Set(['hai', 'he', 'h', 'hain', 'ho', 'raha', 'rahi', 'rahe', 'है', 'हैं', 'हो', 'रहा', 'रही', 'रहे']);
/** "I never had chest pain LIKE THIS / BEFORE / THIS BAD" describes a symptom happening now, so the negation is void. */
const PRESENT_CONTRAST = /^(?:like (?:this|that|now|today)|before|until|till|(?:this|so) (?:bad|severe|strong|intense|much)|in my (?:life|whole life)|ever)\b/;
/** A negation limited in time ("pehle", "subah tak", "yesterday") does not cover the present… */
const TIME_LIMITED = new Set(['pehle', 'pahle', 'tak', 'kal', 'yesterday', 'earlier', 'before', 'until', 'till', 'previously', 'ago', 'पहले', 'तक', 'कल']);
/** …and a later clause reporting onset ("ab ho raha hai", "today it started", "now i do") makes the symptom current. */
const LATER_ONSET = new Set(['ab', 'abhi', 'aaj', 'now', 'today', 'started', 'starting', 'start', 'starts', 'began', 'begun', 'again', 'अब', 'अभी', 'आज']);

interface Screened {
  /** normalize() output of the whole query; patterns may span clauses ("fell and hit my head"). */
  text: string;
  words: string[];
  /** Clause number of each word, used only to scope negation. */
  clause: number[];
  /** Offset of each word in `text`. */
  starts: number[];
}

function screen(raw: string): Screened {
  const words: string[] = [];
  const clause: number[] = [];
  let current = -1;
  for (const segment of sanitizeQuery(raw).split(CLAUSE_BREAK)) {
    normalize(segment)
      .split(' ')
      .filter(Boolean)
      .forEach((word, i) => {
        if (i === 0 || CONJUNCTIONS.has(word)) current++;
        words.push(word);
        clause.push(current);
      });
  }
  const starts: number[] = [];
  let offset = 0;
  for (const word of words) {
    starts.push(offset);
    offset += word.length + 1;
  }
  return { text: words.join(' '), words, clause, starts };
}

function wordAt(s: Screened, index: number): number {
  let i = 0;
  while (i + 1 < s.starts.length && s.starts[i + 1]! <= index) i++;
  return i;
}

/** True only when a negator in the same clause directly governs the match: "no chest pain", "chest pain nahi hai". */
function isNegated(s: Screened, index: number, length: number): boolean {
  const first = wordAt(s, index);
  const last = wordAt(s, index + Math.max(length - 1, 0));
  const clause = s.clause[first]!;
  const after: string[] = [];
  for (let i = last + 1; i < s.words.length && s.clause[i] === clause; i++) after.push(s.words[i]!);
  if (PRESENT_CONTRAST.test(after.join(' '))) return false;
  const timeShifted = s.words.some((w, i) => (s.clause[i] === clause && TIME_LIMITED.has(w)) || (s.clause[i]! > clause && LATER_ONSET.has(w)));
  if (timeShifted) return false;
  for (let i = first - 1, gap = 0; i >= 0 && s.clause[i] === clause; i--) {
    const word = s.words[i]!;
    if (NEGATORS.has(word)) return true;
    if (!NEGATION_GAP.has(word) || ++gap > MAX_NEGATION_GAP) break;
  }
  return after.length > 0 && TRAILING_NEGATORS.has(after[0]!) && after.slice(1).every((w) => PRESENT_COPULAS.has(w));
}

function firstHit(rule: RedFlagRule, s: Screened): string | null {
  if (rule.requires && !rule.requires.every((re) => re.test(s.text))) return null;
  // Self-harm language is never discounted: "I am not ok, I want to die".
  const negatable = rule.level !== 'crisis';
  for (const pattern of rule.patterns) {
    const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
    for (const m of s.text.matchAll(re)) {
      if (m.index !== undefined && (!negatable || !isNegated(s, m.index, m[0].length))) return m[0];
    }
  }
  return null;
}

/**
 * Deterministic red-flag screen. Runs before — and independently of — every AI
 * engine, so a slow or failed model can never delay or suppress a warning.
 */
export function classifySafety(raw: string): SafetyResult {
  const screened = screen(raw);
  if (!screened.text) return SAFE;
  const hits: SafetyHit[] = [];
  const actions: SafetyAction[] = [];
  for (const rule of RED_FLAG_RULES) {
    const phrase = firstHit(rule, screened);
    if (!phrase) continue;
    hits.push({ ruleId: rule.id, level: rule.level, title: rule.title, message: rule.message, phrase });
    for (const a of rule.actions) if (!actions.some((x) => x.href === a.href)) actions.push(a);
  }
  if (!hits.length) return SAFE;
  hits.sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level]);
  const level = hits[0]!.level;
  return { level, hits, actions, blocksFoods: LEVEL_RANK[level] >= LEVEL_RANK.urgent, advisory: null };
}

export interface AiSafetySignal {
  /** 0–1 probability the text describes a medical emergency. */
  emergency: number;
  /** 0–1 probability the text mentions self-harm. */
  selfHarm: number;
  source: string;
}

const ADVISORY_THRESHOLD = 0.7;

/**
 * Lets an AI model ADD a gentle advisory when the rules saw nothing. The model
 * can never lower a rule-based level, and alone it never blocks foods.
 */
export function withAiAdvisory(result: SafetyResult, signal: AiSafetySignal | null): SafetyResult {
  if (!signal || result.level !== 'none') return result;
  if (signal.selfHarm >= ADVISORY_THRESHOLD) {
    return {
      ...result,
      level: 'see-doctor',
      actions: [TELE_MANAS],
      advisory: `If you are going through a hard time, Tele-MANAS (14416) offers free, confidential support 24×7. (Flagged by ${signal.source}.)`,
    };
  }
  if (signal.emergency >= ADVISORY_THRESHOLD) {
    return {
      ...result,
      level: 'see-doctor',
      advisory: `Some of what you described may need a doctor's attention. If symptoms are severe or sudden, call 112. (Flagged by ${signal.source}.)`,
    };
  }
  return result;
}
