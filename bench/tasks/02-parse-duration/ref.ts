type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export function parseDuration(text: string): Result<number, "INVALID_FORMAT" | "OUT_OF_RANGE"> {
  const m = /^(?:(0|[1-9][0-9]*)h)?(?:(0|[1-9][0-9]*)m)?(?:(0|[1-9][0-9]*)s)?$/.exec(text);
  if (text === "" || m === null) return { ok: false, error: "INVALID_FORMAT" };
  const h = m[1] === undefined ? null : Number(m[1]);
  const mi = m[2] === undefined ? null : Number(m[2]);
  const s = m[3] === undefined ? null : Number(m[3]);
  if (h !== null && mi !== null && mi > 59) return { ok: false, error: "OUT_OF_RANGE" };
  if ((h !== null || mi !== null) && s !== null && s > 59) return { ok: false, error: "OUT_OF_RANGE" };
  return { ok: true, value: (h ?? 0) * 3600 + (mi ?? 0) * 60 + (s ?? 0) };
}
