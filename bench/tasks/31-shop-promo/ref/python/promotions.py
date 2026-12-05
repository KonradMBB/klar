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


def bulk_free_units(qty, promo):
    group = promo["buy"] + promo["free"]
    return qty // group * promo["free"]


def cheapest_free_discount(unit_prices, promo):
    """Total price of the floor(count / every) cheapest units."""
    free = len(unit_prices) // promo["every"]
    return sum(sorted(unit_prices)[:free])


def promotion_discounts(qty, catalog, promotions):
    """Discounts for one order, in the order they are listed in the result."""
    bulk = first_by(promotions, "bulk", "sku")
    cheapest = first_by(promotions, "cheapest_free", "category")
    category = first_by(promotions, "category", "category")
    out = []
    after = {}  # category -> its total after bulk and cheapest_free discounts
    units = {}  # category -> prices of its units that are not free through bulk
    for sku in sorted(qty):
        price = catalog[sku]["price_cents"]
        free = bulk_free_units(qty[sku], bulk[sku]) if sku in bulk else 0
        amount = free * price
        if amount > 0:
            out.append({"type": "bulk", "target": sku, "amount": amount})
        cat = catalog[sku]["category"]
        after[cat] = after.get(cat, 0) + line_total(sku, qty[sku], catalog) - amount
        units.setdefault(cat, []).extend([price] * (qty[sku] - free))
    for cat in sorted(after):
        if cat in cheapest:
            amount = cheapest_free_discount(units[cat], cheapest[cat])
            if amount > 0:
                out.append({"type": "cheapest_free", "target": cat, "amount": amount})
                after[cat] -= amount
    for cat in sorted(after):
        if cat in category:
            amount = half_up(after[cat] * category[cat]["percent"], 100)
            if amount > 0:
                out.append({"type": "category", "target": cat, "amount": amount})
    return out
