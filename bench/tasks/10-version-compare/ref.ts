type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

function parse(v: string): number[] | null {
  if (!/^(0|[1-9][0-9]*)(\.(0|[1-9][0-9]*))*$/.test(v)) return null;
  return v.split(".").map(Number);
}

export function compareVersions(a: string, b: string): Result<-1 | 0 | 1, "INVALID_VERSION"> {
  const pa = parse(a);
  const pb = parse(b);
  if (pa === null || pb === null) return { ok: false, error: "INVALID_VERSION" };
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return { ok: true, value: x < y ? -1 : 1 };
  }
  return { ok: true, value: 0 };
}
