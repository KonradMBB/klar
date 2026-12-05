import fc from "fast-check";

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type DurationError = "INVALID_FORMAT" | "OUT_OF_RANGE";

// Absent components are null; present components are non-negative integers.
type Parts = {
  hours: number | null;
  minutes: number | null;
  seconds: number | null;
};

// Units appear in h, m, s order, each at most once. "0" is allowed, "05" is not.
// Every group is optional, so the empty string also matches: callers reject it first.
const DURATION_PATTERN = /^(?:(0|[1-9][0-9]*)h)?(?:(0|[1-9][0-9]*)m)?(?:(0|[1-9][0-9]*)s)?$/;

const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_MINUTE = 60;

function toNumberOrNull(digits: string | undefined): number | null {
  if (digits === undefined) {
    return null;
  }
  return Number(digits);
}

function splitParts(text: string): Parts | null {
  if (text === "") {
    return null;
  }
  const match = DURATION_PATTERN.exec(text);
  if (match === null) {
    return null;
  }
  return {
    hours: toNumberOrNull(match[1]),
    minutes: toNumberOrNull(match[2]),
    seconds: toNumberOrNull(match[3]),
  };
}

// Minutes and seconds are capped at 59 only when a larger unit is present.
function isOutOfRange(parts: Parts): boolean {
  const hasHours = parts.hours !== null;
  const hasMinutes = parts.minutes !== null;
  if (hasHours && (parts.minutes ?? 0) > 59) {
    return true;
  }
  return (hasHours || hasMinutes) && (parts.seconds ?? 0) > 59;
}

function totalSeconds(parts: Parts): number {
  const hours = parts.hours ?? 0;
  const minutes = parts.minutes ?? 0;
  const seconds = parts.seconds ?? 0;
  return hours * SECONDS_PER_HOUR + minutes * SECONDS_PER_MINUTE + seconds;
}

/** Returns the total seconds of a duration such as "1h30m15s", or an error code. */
export function parseDuration(text: string): Result<number, DurationError> {
  const parts = splitParts(text);
  if (parts === null) {
    return { ok: false, error: "INVALID_FORMAT" };
  }
  if (isOutOfRange(parts)) {
    return { ok: false, error: "OUT_OF_RANGE" };
  }
  return { ok: true, value: totalSeconds(parts) };
}

function partsArbitrary(): fc.Arbitrary<Parts> {
  const component = fc.option(fc.integer({ min: 0, max: 99 }), { nil: null });
  return fc.record({ hours: component, minutes: component, seconds: component });
}

function renderParts(parts: Parts): string {
  const hours = parts.hours === null ? "" : `${parts.hours}h`;
  const minutes = parts.minutes === null ? "" : `${parts.minutes}m`;
  const seconds = parts.seconds === null ? "" : `${parts.seconds}s`;
  return `${hours}${minutes}${seconds}`;
}

/** A rendered duration with at least one part and no out-of-range part parses back to its total. */
export function prop_renderedPartsParseBack(): void {
  fc.assert(
    fc.property(partsArbitrary(), (parts) => {
      fc.pre(parts.hours !== null || parts.minutes !== null || parts.seconds !== null);
      fc.pre(!isOutOfRange(parts));
      const result = parseDuration(renderParts(parts));
      return result.ok && result.value === totalSeconds(parts);
    }),
  );
}

/** Units written out of h, m, s order are always INVALID_FORMAT. */
export function prop_unitsOutOfOrderAreInvalid(): void {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 99 }), fc.integer({ min: 0, max: 99 }), (n, m) => {
      const result = parseDuration(`${n}s${m}m`);
      return !result.ok && result.error === "INVALID_FORMAT";
    }),
  );
}

/** A number with a leading zero is never accepted, even when the unit is valid. */
export function prop_leadingZeroIsInvalid(): void {
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 999 }), (n) => {
      const result = parseDuration(`0${n}s`);
      return !result.ok && result.error === "INVALID_FORMAT";
    }),
  );
}

/** Minutes of 60 or more next to an hours part are OUT_OF_RANGE. */
export function prop_minutesOver59WithHoursIsOutOfRange(): void {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 99 }), fc.integer({ min: 60, max: 999 }), (h, m) => {
      const result = parseDuration(`${h}h${m}m`);
      return !result.ok && result.error === "OUT_OF_RANGE";
    }),
  );
}

/** Seconds on their own have no upper limit. */
export function prop_secondsAloneHaveNoLimit(): void {
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 1_000_000 }), (s) => {
      const result = parseDuration(`${s}s`);
      return result.ok && result.value === s;
    }),
  );
}

/** Any accepted value is a non-negative integer, whatever the input text. */
export function prop_acceptedValuesAreNonNegativeIntegers(): void {
  const alphabet = fc.constantFrom("0", "1", "5", "9", "h", "m", "s", " ", "+");
  fc.assert(
    fc.property(fc.array(alphabet, { maxLength: 10 }), (chars) => {
      const result = parseDuration(chars.join(""));
      return !result.ok || (Number.isInteger(result.value) && result.value >= 0);
    }),
  );
}
