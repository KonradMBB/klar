import { check, DAYS, minutes, type Request } from "./timeutil.js";

type Span = { r: Request; s: number; e: number; w1: number; w2: number };

function run(requests: readonly Request[]) {
  const booked: Span[] = [];
  const results = requests.map((r) => {
    let reason = check(r);
    let other: Span | undefined;
    if (reason === null) {
      const me: Span = { r, s: minutes(r.start, false)!, e: minutes(r.end, true)!, w1: r.week, w2: r.weekly ? 52 : r.week };
      other = booked.find((b) => b.r.room === r.room && b.r.day === r.day && me.s < b.e && b.s < me.e && me.w1 <= b.w2 && b.w1 <= me.w2);
      if (other !== undefined) reason = "CONFLICT";
      else booked.push(me);
    }
    return { id: r.id, status: reason === null ? "booked" : "rejected", reason, conflict_with: other?.r.id ?? null };
  });
  return { results, booked };
}

export function bookAll(requests: readonly Request[]) {
  return run(requests).results;
}

export function roomSchedule(requests: readonly Request[], room: string, week: number) {
  return run(requests)
    .booked.filter((b) => b.r.room === room && b.w1 <= week && week <= b.w2)
    .sort((a, b) => DAYS.indexOf(a.r.day) - DAYS.indexOf(b.r.day) || a.s - b.s)
    .map((b) => ({ day: b.r.day, start: b.r.start, end: b.r.end, id: b.r.id }));
}
