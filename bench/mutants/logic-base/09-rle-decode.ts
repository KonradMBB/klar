import fc from "fast-check";

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

type Group = { letter: string; count: number };

const LETTERS = "abcdefghijklmnopqrstuvwxyz";

function isDigit(char: string): boolean {
  return char >= "0" && char <= "9";
}

/** Splits text that already passed the format pattern; a missing count means 1. */
function parseGroups(text: string): Group[] {
  const groups: Group[] = [];
  let index = 0;
  while (index < text.length) {
    const letter = text.charAt(index);
    index += 1;
    let countText = "";
    while (index < text.length && isDigit(text.charAt(index))) {
      countText += text.charAt(index);
      index += 1;
    }
    const count = countText === "" ? 1 : Number(countText);
    groups.push({ letter, count });
  }
  return groups;
}

/** True when two neighbouring groups use the same letter, which the format forbids. */
function hasRepeatedNeighbour(groups: readonly Group[]): boolean {
  let previousLetter: string | null = null;
  for (const group of groups) {
    if (group.letter === previousLetter) {
      return true;
    }
    previousLetter = group.letter;
  }
  return false;
}

function expandGroup(group: Group): string {
  return group.letter.repeat(group.count);
}

function expandGroups(groups: readonly Group[]): string {
  return groups.map(expandGroup).join("");
}

function encodeGroup(group: Group): string {
  return group.count === 1 ? group.letter : group.letter + String(group.count);
}

function encodeGroups(groups: readonly Group[]): string {
  return groups.map(encodeGroup).join("");
}

function groupsArb(): fc.Arbitrary<Group[]> {
  return fc
    .array(
      fc.record({
        letter: fc.constantFrom(...LETTERS.split("")),
        count: fc.integer({ min: 1, max: 12 }),
      }),
      { maxLength: 12 },
    )
    .filter((groups) => !hasRepeatedNeighbour(groups));
}

/** Returns the decoded text, or INVALID_FORMAT when the encoding breaks a format rule. */
export function rleDecode(text: string): Result<string, "INVALID_FORMAT"> {
  // A letter, then an optional count: 2 to 9, or a first digit 1 to 9 followed by more digits.
  // This rejects a lone "1", leading zeros, uppercase, and any other character.
  if (!/^(?:[a-z](?:[2-9]|[1-9][0-9]+)?)*$/.test(text)) {
    return { ok: false, error: "INVALID_FORMAT" };
  }
  const groups = parseGroups(text);
  if (hasRepeatedNeighbour(groups)) {
    return { ok: false, error: "INVALID_FORMAT" };
  }
  return { ok: true, value: expandGroups(groups) };
}

export function prop_decodeInvertsEncode(): void {
  fc.assert(
    fc.property(groupsArb(), (groups) => {
      const result = rleDecode(encodeGroups(groups));
      return result.ok && result.value === expandGroups(groups);
    }),
  );
}

export function prop_repeatedNeighbourIsRejected(): void {
  fc.assert(
    fc.property(
      fc.constantFrom(...LETTERS.split("")),
      fc.integer({ min: 2, max: 99 }),
      (letter, count) => rleDecode(`${letter}${count}${letter}`).ok === false,
    ),
  );
}

export function prop_countOfOneOrLeadingZeroIsRejected(): void {
  fc.assert(
    fc.property(
      fc.constantFrom(...LETTERS.split("")),
      fc.integer({ min: 0, max: 9 }),
      (letter, digit) => {
        const single = rleDecode(`${letter}1`);
        const leadingZero = rleDecode(`${letter}0${digit}`);
        return !single.ok && !leadingZero.ok;
      },
    ),
  );
}

export function prop_foreignCharacterIsRejected(): void {
  fc.assert(
    fc.property(
      groupsArb(),
      fc.constantFrom("A", " ", "-", "!"),
      (groups, extra) => rleDecode(`${encodeGroups(groups)}${extra}`).ok === false,
    ),
  );
}
