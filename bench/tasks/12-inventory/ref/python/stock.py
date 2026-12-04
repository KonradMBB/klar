def take(stock, sku, wanted):
    given = min(wanted, stock[sku])
    stock[sku] -= given
    return given
