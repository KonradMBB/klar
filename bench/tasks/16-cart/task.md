Compute a shopping cart total with promotions and a coupon. Split the code into three modules: `pricing` (items and subtotal), `promotions` (promotion discounts) and `cart` (the public function).

`checkout(items, catalog, promotions, coupons, coupon_code)`:
- `catalog` maps SKUs to `{ "price_cents": integer, "category": string }`.
- `items` is a list of `{ "sku": string, "qty": integer }`. Check the items in order; for each item first `UNKNOWN_SKU` (not in the catalog), then `INVALID_QTY` (qty < 1). Return the first error. Items with the same SKU are added together.
- `subtotal` = sum of price × quantity.

Promotions (`promotions` is a list), applied in this order:
1. `{ "type": "bulk", "sku": string, "buy": integer, "free": integer }`: for every full group of `buy + free` units of that SKU, `free` units cost nothing. Discount = number of full groups × `free` × price.
2. `{ "type": "category", "category": string, "percent": integer }`: discount = `percent`% of the category's total after the bulk discounts of its SKUs, rounded to whole cents with halves rounded up.
If several promotions of the same type target the same SKU (or the same category), only the first one in the list counts. Promotions for SKUs or categories not in the cart give no discount.

Coupon (applied last): `coupon_code` is null or a code. `coupons` maps codes to `{ "type": "percent" | "amount", "value": integer, "min_subtotal": integer }`. An unknown code is error `UNKNOWN_COUPON`; a subtotal (before any discount) smaller than `min_subtotal` is error `COUPON_MIN_NOT_MET`. Item errors come before coupon errors. The coupon works on the amount left after promotions: `percent` takes `value`% of it (halves rounded up), `amount` takes `value` cents but never more than what is left.

Return `{ "subtotal": integer, "discounts": [...], "total": integer }`, where `discounts` lists `{ "type": "bulk" | "category" | "coupon", "target": string, "amount": integer }`: bulk discounts sorted by SKU, then category discounts sorted by category, then the coupon (target = its code). Leave out discounts of 0. `total` = subtotal − all discounts.
