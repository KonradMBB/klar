from pricing import merge_items, subtotal
from promotions import half_up, promotion_discounts


def checkout(items, catalog, promotions, coupons, coupon_code):
    qty, err = merge_items(items, catalog)
    if err:
        return {"ok": False, "error": err}
    sub = subtotal(qty, catalog)
    if coupon_code is not None:
        if coupon_code not in coupons:
            return {"ok": False, "error": "UNKNOWN_COUPON"}
        if sub < coupons[coupon_code]["min_subtotal"]:
            return {"ok": False, "error": "COUPON_MIN_NOT_MET"}
    discounts = promotion_discounts(qty, catalog, promotions)
    left = sub - sum(d["amount"] for d in discounts)
    if coupon_code is not None:
        c = coupons[coupon_code]
        amount = half_up(left * c["value"], 100) if c["type"] == "percent" else min(c["value"], left)
        if amount:
            discounts.append({"type": "coupon", "target": coupon_code, "amount": amount})
        left -= amount
    return {"ok": True, "value": {"subtotal": sub, "discounts": discounts, "total": left}}
