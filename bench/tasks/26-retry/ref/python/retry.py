def fetch_with_retry(outcomes, max_attempts, base_ms, max_ms, budget_ms, sleep):
    if max_attempts < 1 or base_ms < 0 or max_ms < base_ms or budget_ms < 0:
        return {"ok": False, "error": "INVALID_CONFIG"}
    slept = 0
    n = 1
    while True:
        outcome = outcomes[n - 1] if n <= len(outcomes) else "timeout"
        if outcome == "ok":
            return {"ok": True, "value": n}
        if outcome == "error":
            return {"ok": False, "error": "FATAL"}
        if n == max_attempts:
            return {"ok": False, "error": "GAVE_UP"}
        delay = min(max_ms, base_ms * 2 ** (n - 1))
        if slept + delay > budget_ms:
            return {"ok": False, "error": "GAVE_UP"}
        sleep(delay)
        slept += delay
        n += 1
