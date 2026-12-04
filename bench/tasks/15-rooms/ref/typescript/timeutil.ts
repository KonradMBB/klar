export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export type Request = { id: string; room: string; day: string; start: string; end: string; week: number; weekly: boolean };

export function minutes(text: string, allow24: boolean): number | null {
  const m = /^([0-9]{2}):([0-9]{2})$/.exec(text);
  if (m === null) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (allow24 && h === 24 && mi === 0) return 1440;
  if (h > 23 || mi > 59 || mi % 15 !== 0) return null;
  return h * 60 + mi;
}

export function check(r: Request): string | null {
  if (!DAYS.includes(r.day)) return "INVALID_DAY";
  const s = minutes(r.start, false);
  const e = minutes(r.end, true);
  if (s === null || e === null || s >= e) return "INVALID_TIME";
  if (!Number.isInteger(r.week) || r.week < 1 || r.week > 52) return "INVALID_WEEK";
  return null;
}
