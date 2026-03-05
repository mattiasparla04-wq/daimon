/**
 * Clamp a value to the given range.
 */
export function clamp(value, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Cosine similarity between two numeric arrays.
 */
export function cosineSimilarity(a, b) {
  let dot = 0;
  let magA = 0;
  let magB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }

  const magnitude = Math.sqrt(magA) * Math.sqrt(magB);
  if (magnitude === 0) return 0;

  return dot / magnitude;
}

/**
 * Add random jitter to a base value.
 * Returns base * (1 + (Math.random() - 0.5) * 2 * factor).
 * Useful for cycle interval variation.
 */
export function randomJitter(base, factor = 0.2) {
  return base * (1 + (Math.random() - 0.5) * 2 * factor);
}
