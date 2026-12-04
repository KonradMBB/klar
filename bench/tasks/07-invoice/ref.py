def invoice_totals(lines):
    if not lines:
        return {"ok": False, "error": "EMPTY_INVOICE"}
    net = vat = 0
    for line in lines:
        if line["quantity"] < 1:
            return {"ok": False, "error": "INVALID_QUANTITY"}
        if line["unit_price_cents"] < 0:
            return {"ok": False, "error": "INVALID_PRICE"}
        if line["vat_percent"] not in (0, 5, 8, 23):
            return {"ok": False, "error": "INVALID_VAT"}
        line_net = line["unit_price_cents"] * line["quantity"]
        net += line_net
        vat += (line_net * line["vat_percent"] * 2 + 100) // 200
    return {"ok": True, "value": {"net_cents": net, "vat_cents": vat, "gross_cents": net + vat}}
