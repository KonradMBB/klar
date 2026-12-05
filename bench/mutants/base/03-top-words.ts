// A word is a maximal run of ASCII letters; everything else separates words.
const WORD_PATTERN = /[A-Za-z]+/g;

type WordCount = { word: string; count: number };

function compareWordCounts(a: WordCount, b: WordCount): number {
  if (a.count !== b.count) {
    return b.count - a.count;
  }
  if (a.word < b.word) {
    return -1;
  }
  return a.word > b.word ? 1 : 0;
}

/** Returns the n most frequent lowercase words, by count descending, then alphabetically. */
export function topWords(text: string, n: number): WordCount[] {
  if (n <= 0) {
    return [];
  }
  const words = text.match(WORD_PATTERN) ?? [];
  const counts = new Map<string, number>();
  for (const word of words) {
    const lower = word.toLowerCase();
    counts.set(lower, (counts.get(lower) ?? 0) + 1);
  }
  const entries: WordCount[] = [];
  for (const [word, count] of counts) {
    entries.push({ word, count });
  }
  entries.sort(compareWordCounts);
  return entries.slice(0, n);
}
