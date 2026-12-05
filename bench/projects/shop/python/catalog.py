def merge_items(items, catalog):
    """Check the items in order and add up quantities per SKU.

    Returns (quantities by SKU, None) or (None, error code).
    """
    if len(items) == 0:
        return None, "EMPTY_ORDER"
    qty = {}
    for item in items:
        if item["sku"] not in catalog:
            return None, "UNKNOWN_SKU"
        if item["qty"] < 1:
            return None, "INVALID_QTY"
        qty[item["sku"]] = qty.get(item["sku"], 0) + item["qty"]
    return qty, None


def line_total(sku, qty, catalog):
    return catalog[sku]["price_cents"] * qty
