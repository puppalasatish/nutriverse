import { closestToken, type TokenCorrection } from './fuzzy.ts';
import { compactKey, KIND_PRIORITY, phraseKey, type LexEntry, type Lexicon } from './lexicon.ts';
import { contentTokens, normalize, sanitizeQuery, stem, STOPWORDS, tokenize } from './normalize.ts';
import type { EntityKind, EntityMatch, MatchVia, ParsedQuery, ResolvedIntent } from './types.ts';

/** Everyday words that sit one typo away from a lexicon word ("week" → "weak"); never auto-correct them. */
const NEVER_CORRECT = new Set([
  'week', 'weeks', 'days', 'month', 'months', 'year', 'years', 'night', 'nights', 'morning', 'evening', 'after',
  'before', 'during', 'while', 'always', 'often', 'sometimes', 'keep', 'keeps', 'lots', 'every', 'time', 'times',
  'last', 'past', 'work', 'home', 'office', 'still', 'even', 'just', 'feels', 'body', 'kind', 'sort', 'type',
  'yesterday', 'tonight', 'daily', 'since', 'with', 'without', 'hour', 'hours', 'minute', 'meal', 'meals', 'diet',
  'healthy', 'health', 'natural', 'naturally', 'home', 'remedy', 'remedies', 'quick', 'quickly', 'fast', 'faster',
  'best', 'good', 'food', 'foods', 'drink', 'drinks', 'take', 'taking', 'bad', 'feel', 'like', 'want', 'make',
  // Real words one edit from a vocabulary word ("close"/"clove", "short"/"sport").
  'need', 'needs', 'close', 'short', 'change', 'changing', 'cook', 'cooking', 'calm', 'calming',
]);

/** "do not have X", "without X" — the words right before a phrase that cancel it. */
const NEGATION_BEFORE = /(?:^|\s)(?:do not have|does not have|did not have|not having|no longer have|without)(?:\s(?:a|an|any|much|the))?$/;

const NUTRIENT_FOCUS = [
  /\b(?:food|foods|sources?|rich|high|full|loaded|packed|best)\s(?:for|in|of|with)\b/,
  /\b(?:what|which)\s(?:food|foods|fruit|fruits|veg|vegetables?)\s(?:have|has|contain|give)\b/,
  /\b(?:rich|high)\s(?:food|foods)\b/,
  /\bfoods?$/,
  /\bsources?$/,
  /\bdeficien(?:cy|t)\b/,
  /\bkami\b/,
];

interface Candidate {
  start: number;
  end: number; // exclusive
  entry: LexEntry;
  via: MatchVia;
  score: number;
}

function findCandidates(tokens: string[], lexicon: Lexicon): Candidate[] {
  const out: Candidate[] = [];
  for (let start = 0; start < tokens.length; start++) {
    for (let len = 1; len <= Math.min(lexicon.maxTokens, tokens.length - start); len++) {
      const span = tokens.slice(start, start + len);
      // A phrase may not start or end on a filler word: "for sleep" should be "sleep".
      if (len > 1 && (STOPWORDS.has(span[0]!) || STOPWORDS.has(span[len - 1]!))) {
        const exactOnly = lexicon.exact.get(phraseKey(span));
        if (exactOnly) for (const entry of exactOnly) out.push({ start, end: start + len, entry, via: 'exact', score: entry.weight });
        continue;
      }
      const exact = lexicon.exact.get(phraseKey(span));
      if (exact) for (const entry of exact) out.push({ start, end: start + len, entry, via: 'exact', score: entry.weight });
      if (len <= 3) {
        const joined = lexicon.compact.get(compactKey(span));
        if (joined) {
          for (const entry of joined) {
            if (exact?.includes(entry)) continue;
            out.push({ start, end: start + len, entry, via: 'joined', score: entry.weight * 0.96 });
          }
        }
      }
    }
  }
  return out;
}

function select(candidates: Candidate[], tokens: string[]): Candidate[] {
  const sorted = [...candidates].sort(
    (a, b) =>
      b.end - b.start - (a.end - a.start) ||
      KIND_PRIORITY[b.entry.kind] - KIND_PRIORITY[a.entry.kind] ||
      b.score - a.score,
  );
  const taken = new Array<boolean>(tokens.length).fill(false);
  const chosen: Candidate[] = [];
  for (const c of sorted) {
    let free = true;
    for (let i = c.start; i < c.end; i++) if (taken[i]) free = false;
    if (!free) continue;
    // A one-word stopword phrase ("can", "do") is never a match on its own.
    if (c.end - c.start === 1 && STOPWORDS.has(tokens[c.start]!)) continue;
    for (let i = c.start; i < c.end; i++) taken[i] = true;
    chosen.push(c);
  }
  return chosen.sort((a, b) => a.start - b.start);
}

function isNegated(tokens: string[], start: number): boolean {
  const before = tokens.slice(Math.max(0, start - 4), start).join(' ');
  return before.length > 0 && NEGATION_BEFORE.test(before);
}

function toMatches(chosen: Candidate[], tokens: string[], fuzzyTokens: Map<number, TokenCorrection>): EntityMatch[] {
  const best = new Map<string, EntityMatch>();
  for (const c of chosen) {
    if (isNegated(tokens, c.start)) continue;
    let via = c.via;
    let score = c.score;
    for (let i = c.start; i < c.end; i++) {
      const fix = fuzzyTokens.get(i);
      if (fix) {
        via = 'fuzzy';
        score = Math.min(score, 0.9 - 0.06 * fix.distance);
      }
    }
    const key = `${c.entry.kind}:${c.entry.id}`;
    const prev = best.get(key);
    if (!prev || prev.score < score) {
      best.set(key, { kind: c.entry.kind, id: c.entry.id, score, phrase: tokens.slice(c.start, c.end).join(' '), via });
    }
  }
  return [...best.values()];
}

/** Deterministic, offline query understanding: aliases, joined words, typos. */
export function parseQuery(raw: string, lexicon: Lexicon): ParsedQuery {
  const clean = sanitizeQuery(raw);
  const normalized = normalize(clean);
  const tokens = tokenize(normalized);
  const empty: ParsedQuery = { raw: clean, normalized, matches: [], corrections: [], coverage: 0, nutrientFocus: false };
  if (!tokens.length) return empty;

  let chosen = select(findCandidates(tokens, lexicon), tokens);
  const covered = (list: Candidate[]) => {
    const set = new Set<number>();
    for (const c of list) for (let i = c.start; i < c.end; i++) set.add(i);
    return set;
  };

  // Typo pass: correct uncovered meaningful words, keep a correction only if it produces a match.
  const fuzzyTokens = new Map<number, TokenCorrection>();
  let working = tokens;
  const coveredNow = covered(chosen);
  const fixed = tokens.map((t, i) => {
    if (coveredNow.has(i) || STOPWORDS.has(t) || NEVER_CORRECT.has(t) || !/^[a-z]+$/.test(t)) return t;
    const fix = closestToken(stem(t), lexicon.vocab, t.length);
    if (!fix || fix.distance === 0) return t;
    fuzzyTokens.set(i, { from: t, to: fix.to, distance: fix.distance });
    return fix.to;
  });
  if (fuzzyTokens.size) {
    const retry = select(findCandidates(fixed, lexicon), fixed);
    const retryCovered = covered(retry);
    for (const i of [...fuzzyTokens.keys()]) if (!retryCovered.has(i)) fuzzyTokens.delete(i);
    if (fuzzyTokens.size) {
      chosen = retry;
      working = fixed;
    }
  }

  const matches = toMatches(chosen, working, fuzzyTokens);
  const meaningful = tokens.map((t, i) => (STOPWORDS.has(t) ? -1 : i)).filter((i) => i >= 0);
  const finalCovered = covered(chosen);
  const coverage = meaningful.length
    ? meaningful.filter((i) => finalCovered.has(i)).length / meaningful.length
    : matches.length
      ? 1
      : 0;
  const corrections = [...fuzzyTokens.values()].map((c) => ({ ...c, to: displayWord(c.to, lexicon) }));
  return {
    raw: clean,
    normalized,
    matches,
    corrections,
    coverage,
    nutrientFocus: NUTRIENT_FOCUS.some((re) => re.test(normalized)),
  };
}

/** Turns a stemmed vocabulary word back into a readable one for "Showing results for…". */
function displayWord(stemmed: string, lexicon: Lexicon): string {
  for (const e of lexicon.entries) {
    for (const t of tokenize(e.phrase)) if (stem(t) === stemmed) return t;
  }
  return stemmed;
}

/** The corrected query text, e.g. "imunity" → "immunity". */
export function correctedText(parsed: ParsedQuery): string | null {
  if (!parsed.corrections.length) return null;
  let text = parsed.normalized;
  for (const c of parsed.corrections) text = text.replace(new RegExp(`\\b${c.from}\\b`), c.to);
  return text;
}

const ids = (matches: EntityMatch[], kind: EntityKind, max: number) =>
  matches
    .filter((m) => m.kind === kind)
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((m) => m.id);

/** Decides what the universe should show for a set of matches. */
export function resolveIntent(matches: EntityMatch[], nutrientFocus: boolean): ResolvedIntent {
  const concernIds = ids(matches, 'concern', 3);
  const nutrientIds = ids(matches, 'nutrient', 3);
  const foodIds = ids(matches, 'food', 3);
  const signalIds = ids(matches, 'signal', 2);
  const limitIds = ids(matches, 'limit', 3);
  const confidence = matches.length ? Math.max(...matches.map((m) => m.score)) : 0;
  const base = { concernIds, nutrientIds, foodIds, signalIds, limitIds, confidence };

  if (nutrientIds.length && (nutrientFocus || (!concernIds.length && !foodIds.length && !signalIds.length))) {
    return { ...base, mode: 'nutrient' };
  }
  if (concernIds.length) return { ...base, mode: 'concern', requireNutrientMatch: matches.some(m => m.kind === 'nutrient' && m.via === 'selected') };
  if (signalIds.length) return { ...base, mode: 'signal' };
  if (foodIds.length) return { ...base, mode: 'food' };
  if (limitIds.length) return { ...base, mode: 'limit' };
  return { ...base, mode: 'none' };
}

export const hasMeaningfulWords = (text: string) => contentTokens(tokenize(normalize(text))).length > 0;
