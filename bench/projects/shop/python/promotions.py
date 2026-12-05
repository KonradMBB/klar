from catalog import line_total


def half_up(numerator, denominator):
    """numerator / denominator rounded to an integer, halves up (both non-negative)."""
    return (2 * numerator + denominator) // (2 * denominator)


def first_by(promotions, kind, key):
    """The first promotion of the given type for each target (SKU or category)."""
    out = {}
    for p in promotions:
        if p["type"] == kind and p[key] not in out:
            out[p[key]] = p
    return out


def bulk_discount(qty, price, promo):
    group = promo["buy"] + promo["free"]
    return qty // group * promo["free"] * price


def promotion_discounts(qty, catalog, promotions):
    """Discounts for one order, in the order they are listed in the result."""
    bulk = first_by(promotions, "bulk", "sku")
    category = first_by(promotions, "category", "category")
    out = []
    after = {}  # category -> its total after bulk discounts
    for sku in sorted(qty):
        amount = 0
        if sku in bulk:
            amount = bulk_discount(qty[sku], catalog[sku]["price_cents"], bulk[sku])
            if amount > 0:
                out.append({"type": "bulk", "target": sku, "amount": amount})
        cat = catalog[sku]["category"]
        after[cat] = after.get(cat, 0) + line_total(sku, qty[sku], catalog) - amount
    for cat in sorted(after):
        if cat in category:
            amount = half_up(after[cat] * category[cat]["percent"], 100)
            if amount > 0:
                out.append({"type": "category", "target": cat, "amount": amount})
    return out
