export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
export type Transfer = { date: string; from: string; to: string; amount_cents: number };
export type ParseError = "BAD_FIELD_COUNT" | "BAD_DATE" | "BAD_ACCOUNT" | "BAD_AMOUNT";

function validDate(s: string): boolean {
  const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(s);
  if (m === null) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= (days[mo - 1] ?? 0);
}

export function parseLine(line: string): Result<Transfer, ParseError> {
  const f = line.split(";");
  if (f.length !== 4) return { ok: false, error: "BAD_FIELD_COUNT" };
  const [date, from, to, amount] = f as [string, string, string, string];
  if (!validDate(date)) return { ok: false, error: "BAD_DATE" };
  if (!/^[A-Z0-9]{1,12}$/.test(from) || !/^[A-Z0-9]{1,12}$/.test(to)) return { ok: false, error: "BAD_ACCOUNT" };
  const a = /^(0|[1-9][0-9]*)\.([0-9]{2})$/.exec(amount);
  if (a === null) return { ok: false, error: "BAD_AMOUNT" };
  const cents = Number(a[1]) * 100 + Number(a[2]);
  if (cents <= 0) return { ok: false, error: "BAD_AMOUNT" };
  return { ok: true, value: { date, from, to, amount_cents: cents } };
}
