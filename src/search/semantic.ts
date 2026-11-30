/** Dot product of two L2-normalised vectors = cosine similarity. */
export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const y = b[i]!;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export interface Scored<T> {
  item: T;
  score: number;
}

export function topK<T>(query: ArrayLike<number>, items: { item: T; vector: ArrayLike<number> }[], k: number) {
  return items
    .map(({ item, vector }) => ({ item, score: cosine(query, vector) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
