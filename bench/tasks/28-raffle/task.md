Draw raffle winners, weighted by tickets, using a random number source.

`draw_winners(entries, k, rng)`: `entries` is a list of `{ "name": string, "tickets": integer }`; `rng(lo, hi)` returns a random integer from `lo` to `hi` inclusive.

Errors, checked in this order, returned without calling `rng`: `INVALID_TICKETS` (any entry with fewer than 1 ticket), `DUPLICATE_NAME` (two entries with the same name), `INVALID_K` (`k < 0` or `k` greater than the number of entries).

Draw `k` winners one after another; a winner leaves the raffle. For each draw: let `total` be the sum of tickets of the remaining entries; `r = rng(1, total)`; walk the remaining entries in their original order, adding up tickets; the first entry at which the running sum is at least `r` wins. Call `rng` exactly once per draw.

Return the names of the winners in the order they were drawn.
