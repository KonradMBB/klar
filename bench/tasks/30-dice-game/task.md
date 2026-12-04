Simulate a dice race, printing every roll, using a random number source and an output function.

`play(players, target, rng, out)`: `players` is a list of names; `rng(lo, hi)` returns a random integer from `lo` to `hi` inclusive; `out(text)` prints one line.

Errors, checked in this order, returned without calling `rng` or `out`: `INVALID_PLAYERS` (fewer than 2 players, or two players with the same name), `INVALID_TARGET` (`target < 1`).

Rules: every player starts at 0. Players take turns in list order, starting again from the first after the last. In a turn:
1. Roll the die with `rng(1, 6)`; `new = total + roll`.
2. If `new` is greater than `target`, the player bounces back: `new = target - (new - target)`, but never below 0; print `NAME rolls ROLL, bounces to NEW`. Otherwise print `NAME rolls ROLL, total NEW`.
3. The player's total becomes `new`. If it equals `target`, print `NAME wins` and return the player's name.
4. If the roll was 6, the same player rolls again (back to step 1) in the same turn. Otherwise the turn passes to the next player.

Call `rng` exactly once per roll and `out` exactly once per printed line.
