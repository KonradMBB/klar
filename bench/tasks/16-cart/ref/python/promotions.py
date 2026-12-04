def half_up(numerator, denominator):
    return (2 * numerator + denominator) // (2 * denominator)


def promotion_discounts(qty, catalog, promotions):
    bulk = {}
    for p in promotions:
        if p["type"] == "bulk" and p["sku"] not in bulk:
            bulk[p["sku"]] = p
    category = {}
    for p in promotions:
        if p["type"] == "category" and p["category"] not in category:
            category[p["category"]] = p
    out = []
    after = {}
    for sku in sorted(qty):
        price = catalog[sku]["price_cents"]
        amount = 0
        if sku in bulk:
            p = bulk[sku]
            amount = qty[sku] // (p["buy"] + p["free"]) * p["free"] * price
            if amount:
                out.append({"type": "bulk", "target": sku, "amount": amount})
        cat = catalog[sku]["category"]
        after[cat] = after.get(cat, 0) + qty[sku] * price - amount
    for cat in sorted(after):
        if cat in category:
            amount = half_up(after[cat] * category[cat]["percent"], 100)
            if amount:
                out.append({"type": "category", "target": cat, "amount": amount})
    return out
