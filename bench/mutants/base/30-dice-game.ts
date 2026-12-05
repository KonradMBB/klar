type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export function play(players: readonly string[], target: number, rng: (lo: number, hi: number) => number, out: (text: string) => void): Result<string, "INVALID_PLAYERS" | "INVALID_TARGET"> {
  if (players.length < 2 || new Set(players).size !== players.length) return { ok: false, error: "INVALID_PLAYERS" };
  if (target < 1) return { ok: false, error: "INVALID_TARGET" };
  const totals = new Map(players.map((p) => [p, 0]));
  for (let turn = 0; ; turn++) {
    const name = players[turn % players.length]!;
    let roll: number;
    do {
      roll = rng(1, 6);
      let next = totals.get(name)! + roll;
      if (next > target) {
        next = Math.max(0, target - (next - target));
        out(`${name} rolls ${roll}, bounces to ${next}`);
      } else out(`${name} rolls ${roll}, total ${next}`);
      totals.set(name, next);
      if (next === target) {
        out(`${name} wins`);
        return { ok: true, value: name };
      }
    } while (roll === 6);
  }
}
