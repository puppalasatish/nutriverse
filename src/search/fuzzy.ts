/** Damerau–Levenshtein (optimal string alignment) with an early-exit bound. */
export function editDistance(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2 = new Array<number>(b.length + 1).fill(0);
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array<number>(b.length + 1);
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2]! + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev2[j] = prev[j]!;
    prev = cur;
  }
  return prev[b.length]!;
}

/** Typos allowed for a token of this length: none for very short words. */
export function allowedTypos(length: number): number {
  if (length < 4) return 0;
  if (length < 8) return 1;
  return 2;
}

export interface TokenCorrection {
  from: string;
  to: string;
  distance: number;
}

/** Two adjacent letters swapped ("iorn" → "iron") — the one safe edit for 4-letter words. */
export function isTransposition(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const diff: number[] = [];
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff.push(i);
  return diff.length === 2 && diff[1] === diff[0]! + 1 && a[diff[0]!] === b[diff[1]!] && a[diff[1]!] === b[diff[0]!];
}

/**
 * Closest vocabulary word within the typo budget. Almost every 4-letter English word
 * is one edit from another real word ("fear"/"pear", "wife"/"wine"), so short tokens
 * only accept transpositions, and tokens under 8 letters must keep their first letter
 * (people rarely mistype it; "price" is not a typo for "rice").
 */
export function closestToken(token: string, vocabulary: Iterable<string>, typedLength = token.length): TokenCorrection | null {
  const budget = allowedTypos(token.length);
  if (budget === 0) return null;
  let best: TokenCorrection | null = null;
  for (const word of vocabulary) {
    if (word === token) return { from: token, to: word, distance: 0 };
    if (word.length < 4 || Math.abs(word.length - token.length) > budget) continue;
    const swapped = isTransposition(token, word);
    if (typedLength <= 4 && !swapped) continue;
    if (typedLength < 8 && word[0] !== token[0] && !swapped) continue;
    const d = editDistance(token, word, budget);
    if (d > budget) continue;
    const better =
      !best || d < best.distance || (d === best.distance && word[0] === token[0] && best.to[0] !== token[0]);
    if (better) best = { from: token, to: word, distance: d };
  }
  return best;
}
