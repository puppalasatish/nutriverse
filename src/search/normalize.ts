/**
 * Text normalisation shared by the lexicon (aliases) and incoming queries, so
 * both sides are always compared in the same form.
 */

const CONTRACTIONS: [RegExp, string][] = [
  [/\bcan'?t\b/g, 'cannot'],
  [/\bcan not\b/g, 'cannot'],
  [/\bunable to\b/g, 'cannot'],
  [/\bwon'?t\b/g, 'will not'],
  [/\bdon'?t\b/g, 'do not'],
  [/\bdoesn'?t\b/g, 'does not'],
  [/\bdidn'?t\b/g, 'did not'],
  [/\bisn'?t\b/g, 'is not'],
  [/\baren'?t\b/g, 'are not'],
  [/\bhaven'?t\b/g, 'have not'],
  [/\bcouldn'?t\b/g, 'could not'],
  [/\bi'm\b/g, 'i am'],
  [/\bim\b/g, 'i am'],
  [/\bi've\b/g, 'i have'],
  [/\bit's\b/g, 'it is'],
  [/\bwhat's\b/g, 'what is'],
  [/\bthat's\b/g, 'that is'],
];

/** Lowercase, unify quotes, expand contractions, drop punctuation; keeps Indic scripts. */
export function normalize(input: string): string {
  // Zero-width (non-)joiners (U+200C/U+200D) only shape Indic conjuncts; drop them so the word stays whole.
  let text = input.normalize('NFKC').replace(/[\u200c\u200d]/g, '').toLowerCase().replace(/[’‘`´]/g, "'");
  for (const [re, to] of CONTRACTIONS) text = text.replace(re, to);
  return text
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Minimal suffix stripper (Latin script only). Applied identically to aliases
 * and queries, so odd stems like "tir" (tired) are harmless — only equality
 * matters. Doubled consonants are undone: running → run.
 */
export function stem(token: string): string {
  if (token.length <= 3 || !/^[a-z]+$/.test(token)) return token;
  let t = token;
  if (t.endsWith('ies') && t.length > 4) return `${t.slice(0, -3)}y`;
  if (t.endsWith('ing') && t.length > 5) t = t.slice(0, -3);
  else if (t.endsWith('ed') && t.length > 4) t = t.slice(0, -2);
  else if (/(sh|ch|x|ss|z)es$/.test(t)) return t.slice(0, -2);
  else if (t.endsWith('s') && !/(ss|us|is|as|os)$/.test(t)) return t.slice(0, -1);
  if (t !== token && /([b-df-hj-kmnp-rtv-z])\1$/.test(t)) t = t.slice(0, -1);
  return t;
}

export const tokenize = (normalized: string): string[] => (normalized ? normalized.split(' ') : []);

/** Filler words ignored when judging coverage and for fuzzy correction. Never includes negations. */
export const STOPWORDS = new Set([
  'i', 'me', 'my', 'am', 'is', 'are', 'was', 'a', 'an', 'the', 'have', 'has', 'had', 'having', 'feel', 'feeling',
  'felt', 'getting', 'get', 'got', 'some', 'very', 'really', 'so', 'too', 'what', 'which', 'should', 'could', 'would',
  'eat', 'eating', 'food', 'foods', 'for', 'to', 'of', 'in', 'on', 'at', 'with', 'and', 'or', 'help', 'helps', 'good',
  'best', 'please', 'want', 'need', 'do', 'does', 'did', 'can', 'any', 'from', 'about', 'lately', 'since', 'today',
  'these', 'this', 'that', 'it', 'be', 'been', 'will', 'how', 'why', 'when', 'there', 'rich', 'high', 'source',
  'sources', 'contain', 'contains', 'containing', 'which', 'list', 'show', 'tell', 'suggest', 'recommend', 'better',
  'more', 'much', 'bit', 'little', 'little', 'also', 'plus', 'like', 'mujhe', 'mera', 'meri', 'mere', 'hai', 'hain',
  'ho', 'raha', 'rahi', 'rahe', 'kya', 'khaye', 'khayen', 'khana', 'ke', 'liye', 'se', 'ki', 'ka', 'ko', 'aur', 'bahut',
]);

export const contentTokens = (tokens: string[]) => tokens.filter((t) => !STOPWORDS.has(t));

/** Splits a natural sentence into clauses for per-clause semantic matching. */
export function splitClauses(normalized: string): string[] {
  return normalized
    .split(/\b(?:and|but|also|plus|or|aur|then|as well as|along with)\b/)
    .map((c) => c.trim())
    .filter((c) => contentTokens(tokenize(c)).length > 0);
}

/** Maximum accepted query length — longer input is truncated, never executed. */
export const MAX_QUERY_LENGTH = 200;

export function sanitizeQuery(input: string): string {
  // eslint-disable-next-line no-control-regex
  return input.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, MAX_QUERY_LENGTH);
}
