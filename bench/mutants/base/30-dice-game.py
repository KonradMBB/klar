def play(players, target, rng, out):
    if len(players) < 2 or len(set(players)) != len(players):
        return {"ok": False, "error": "INVALID_PLAYERS"}
    if target < 1:
        return {"ok": False, "error": "INVALID_TARGET"}
    totals = {p: 0 for p in players}
    turn = 0
    while True:
        name = players[turn % len(players)]
        while True:
            roll = rng(1, 6)
            new = totals[name] + roll
            if new > target:
                new = max(0, target - (new - target))
                out(f"{name} rolls {roll}, bounces to {new}")
            else:
                out(f"{name} rolls {roll}, total {new}")
            totals[name] = new
            if new == target:
                out(f"{name} wins")
                return {"ok": True, "value": name}
            if roll != 6:
                break
        turn += 1
