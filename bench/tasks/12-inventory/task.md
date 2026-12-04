Simulate a warehouse that receives orders, restocks and cancellations. Split the code into two modules: `stock` (stock levels) and `orders` (event processing; contains the public function).

`process_events(stock, events)`: `stock` maps SKU names to quantities on hand (integers ≥ 0). Only these SKUs exist. Process `events` in order; event indexes start at 0. An event with an error is ignored completely (no change at all) and recorded as `{ "index": integer, "error": string }`.

Event types:
- `{ "type": "order", "id": string, "lines": [{ "sku": string, "qty": integer }] }`. Errors, checked in this order: `DUPLICATE_ORDER` (an accepted order with this id already exists, cancelled or not), `EMPTY_ORDER` (no lines), `INVALID_QTY` (any line with qty < 1), `UNKNOWN_SKU` (any line with an unknown SKU). When accepted, go through its lines in order and allocate to each line as much as possible: `min(qty, stock on hand)`; allocated units leave the stock. The same SKU may appear in several lines; they are separate lines.
- `{ "type": "restock", "sku": string, "qty": integer }`. Errors in order: `UNKNOWN_SKU`, `INVALID_QTY` (qty < 1). Adds qty to the stock, then fills backorders (below).
- `{ "type": "cancel", "id": string }`. Errors in order: `UNKNOWN_ORDER` (no accepted order with this id), `ALREADY_CANCELLED`. Returns every allocated unit of the order to the stock, sets its lines' allocated quantities to 0 and marks it cancelled. Then fills backorders.

Filling backorders: walk all orders that are not cancelled in the order they were accepted, and each order's lines in order; give each line as much as it is still missing (`ordered - allocated`), limited by the stock on hand of its SKU.

Order status at the end: `cancelled`; otherwise `complete` if every line is fully allocated, `waiting` if nothing is allocated, else `partial`.

Return `{ "stock": [...], "orders": [...], "errors": [...] }`: `stock` as `{ "sku": string, "qty": integer }` sorted by SKU; `orders` in acceptance order as `{ "id": string, "status": string, "lines": [{ "sku": string, "ordered": integer, "allocated": integer }] }`; `errors` in event order.
