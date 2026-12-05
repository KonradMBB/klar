type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export function sample(items: readonly string[], k: number, rng: (lo: number, hi: number) => number): Result<string[], "INVALID_K"> {
  const n = items.length;
  if (k < 0 || k > n) return { ok: false, error: "INVALID_K" };
  const a = [...items];
  const chosen: string[] = [];
  for (let i = n - 1; i >= n - k; i--) {
    const j = rng(0, i - 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
    chosen.push(a[i]!);
  }
  return { ok: true, value: chosen };
}
