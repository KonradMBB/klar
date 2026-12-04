def merge_items(items, catalog):
    qty = {}
    for it in items:
        if it["sku"] not in catalog:
            return None, "UNKNOWN_SKU"
        if it["qty"] < 1:
            return None, "INVALID_QTY"
        qty[it["sku"]] = qty.get(it["sku"], 0) + it["qty"]
    return qty, None


def subtotal(qty, catalog):
    return sum(catalog[s]["price_cents"] * q for s, q in qty.items())
