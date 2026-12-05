Add a new event type to the shop: the customer returns some units of a delivered order.

`{ "type": "return", "date": string, "id": string, "sku": string, "qty": integer }`.

Checks, in this order (the first that applies wins): `BAD_DATE`, `OUT_OF_ORDER` and `UNKNOWN_ORDER` exactly as for the other events; then
1. `INVALID_TRANSITION` unless the order is `delivered`;
2. `NOT_IN_ORDER` if the order has no units of `sku` left (never ordered, or all returned already);
3. `INVALID_QTY` if `qty` < 1 or more than the units of `sku` the order still has;
4. `INSUFFICIENT_FUNDS` if `"SHOP"` cannot pay the refund (only when the refund is above 0).

Effect: the order keeps track of its remaining items. Price the remaining items before and after removing the returned units, with the same promotions as at order time (see Pricing). The refund is the difference of the two totals, but never more than paid − refunded. A refund above 0 moves that amount from `"SHOP"` to the customer and is added to the refunded amount; as with `refund`, the order becomes `refunded` when the refunded amount equals the paid amount. The order's `subtotal_cents`, `discounts` and `total_cents` in the result stay as they were at order time.

A return is an accepted event (it updates the date of the last accepted event). Everything else stays as it is. The documentation does not need to be updated.
