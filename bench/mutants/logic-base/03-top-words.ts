import fc from "fast-check";

type WordCount = { word: string; count: number };

function compareText(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  return a > b ? 1 : 0;
}

// Higher count first; equal counts fall back to alphabetical order.
function compareWordCounts(a: WordCount, b: WordCount): number {
  if (a.count !== b.count) {
    return b.count - a.count;
  }
  return compareText(a.word, b.word);
}

function lowercaseWords(text: string): string[] {
  const matches = text.match(/[A-Za-z]+/g);
  if (matches === null) {
    return [];
  }
  return matches.map((word) => word.toLowerCase());
}

function countWords(words: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const word of words) {
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return counts;
}

function isStrictlySorted(items: readonly WordCount[]): boolean {
  let previous: WordCount | null = null;
  for (const item of items) {
    if (previous !== null && compareWordCounts(previous, item) >= 0) {
      return false;
    }
    previous = item;
  }
  return true;
}

function sameJson(a: readonly WordCount[], b: readonly WordCount[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Returns up to n words with the highest counts, ties sorted alphabetically. */
export function topWords(text: string, n: number): WordCount[] {
  const counts = countWords(lowercaseWords(text));
  const entries: WordCount[] = Array.from(counts, ([word, count]) => ({ word, count }));
  entries.sort(compareWordCounts);
  return entries.slice(0, n);
}

export function prop_lengthAtMostN(): void {
  fc.assert(
    fc.property(fc.string(), fc.integer({ min: 0, max: 20 }), (text, n) => {
      return topWords(text, n).length <= n;
    }),
  );
}

export function prop_isSortedByCountThenWord(): void {
  fc.assert(
    fc.property(fc.string(), fc.integer({ min: 0, max: 20 }), (text, n) => {
      return isStrictlySorted(topWords(text, n));
    }),
  );
}

export function prop_wordsAreLowercaseWithPositiveCounts(): void {
  fc.assert(
    fc.property(fc.string(), fc.integer({ min: 0, max: 20 }), (text, n) => {
      return topWords(text, n).every((entry) => /^[a-z]+$/.test(entry.word) && entry.count >= 1);
    }),
  );
}

export function prop_countsMatchSlowCount(): void {
  fc.assert(
    fc.property(fc.string(), fc.integer({ min: 0, max: 20 }), (text, n) => {
      const words = (text.match(/[A-Za-z]+/g) ?? []).map((word) => word.toLowerCase());
      return topWords(text, n).every(
        (entry) => entry.count === words.filter((word) => word === entry.word).length,
      );
    }),
  );
}

export function prop_allWordsCountedWhenNIsLarge(): void {
  fc.assert(
    fc.property(fc.string(), (text) => {
      const total = (text.match(/[A-Za-z]+/g) ?? []).length;
      const sum = topWords(text, 1000).reduce((acc, entry) => acc + entry.count, 0);
      return sum === total;
    }),
  );
}

export function prop_caseInsensitive(): void {
  const chars = fc.constantFrom("a", "B", "c", "D", " ", "-", "1", "'", ".");
  fc.assert(
    fc.property(
      fc.array(chars).map((parts) => parts.join("")),
      fc.integer({ min: 0, max: 20 }),
      (text, n) => sameJson(topWords(text.toUpperCase(), n), topWords(text.toLowerCase(), n)),
    ),
  );
}
