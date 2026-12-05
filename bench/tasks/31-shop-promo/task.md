Add a new promotion type to the shop: "every N-th unit of a category, the cheapest one is free".

`{ "type": "cheapest_free", "category": string, "every": integer }` (`every` is at least 2):
- Take all units of the order's SKUs in that category, leaving out the units that are already free through the bulk promotion of their SKU (a SKU has full groups × `free` free units).
- Sort the remaining units by price, cheapest first. The first `floor(count / every)` of them are free. The discount is their total price.
- As with the other types, only the first `cheapest_free` promotion for a category counts, and a discount of 0 is left out.

Promotions are now applied in this order: bulk, then cheapest_free, then category. The category percent is taken from the category's total after its bulk **and** cheapest_free discounts. In the list of discounts, cheapest_free discounts (target = the category) come after the bulk discounts and before the category discounts, sorted by category.

Everything else stays as it is. The documentation does not need to be updated.
