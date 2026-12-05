from catalog import line_total
from promotions import promotion_discounts


def price_order(qty, catalog, promotions):
    """Subtotal, discounts and total for merged quantities."""
    subtotal = sum(line_total(sku, q, catalog) for sku, q in qty.items())
    discounts = promotion_discounts(qty, catalog, promotions)
    total = subtotal - sum(d["amount"] for d in discounts)
    return {"subtotal": subtotal, "discounts": discounts, "total": total}
