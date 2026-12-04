type WordCount = { word: string; count: number };

export function topWords(text: string, n: number): WordCount[] {
  const counts = new Map<string, number>();
  for (const w of text.match(/[A-Za-z]+/g) ?? []) {
    const k = w.toLowerCase();
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(0, n)
    .map(([word, count]) => ({ word, count }));
}
