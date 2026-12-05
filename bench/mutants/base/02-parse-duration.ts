// Each component is optional, units in the order h, m, s; numbers have no leading zeros.
const DURATION_PATTERN = /^(?:(0|[1-9][0-9]*)h)?(?:(0|[1-9][0-9]*)m)?(?:(0|[1-9][0-9]*)s)?$/;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const MAX_SUB_UNIT = 59;

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type DurationError = "INVALID_FORMAT" | "OUT_OF_RANGE";

// A missing regex group means the component is absent.
function readGroup(group: string | undefined): number | null {
  if (group === undefined) {
    return null;
  }
  return Number(group);
}

/** Returns the total number of seconds for a strict duration such as "1h30m15s". */
export function parseDuration(text: string): Result<number, DurationError> {
  if (text === "") {
    return { ok: false, error: "INVALID_FORMAT" };
  }
  const match = DURATION_PATTERN.exec(text);
  if (match === null) {
    return { ok: false, error: "INVALID_FORMAT" };
  }
  const hours = readGroup(match[1]);
  const minutes = readGroup(match[2]);
  const seconds = readGroup(match[3]);
  // A sub-unit is bounded only when a larger unit is present.
  if (minutes !== null && hours !== null && minutes > MAX_SUB_UNIT) {
    return { ok: false, error: "OUT_OF_RANGE" };
  }
  const hasLargerUnit = hours !== null || minutes !== null;
  if (seconds !== null && hasLargerUnit && seconds > MAX_SUB_UNIT) {
    return { ok: false, error: "OUT_OF_RANGE" };
  }
  const total =
    (hours ?? 0) * SECONDS_PER_HOUR + (minutes ?? 0) * SECONDS_PER_MINUTE + (seconds ?? 0);
  return { ok: true, value: total };
}
