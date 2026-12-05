import json
M = []
def m(id, task, cls, note, py, ts, kl, why=None):
    d = {"id": id, "task": task, "class": cls, "note": note, "edits": {"python": py, "typescript": ts, "klar": kl}}
    if why: d["why"] = why
    M.append(d)

# ---------- 01 transfer ----------
T = "01-transfer"
m("01-field", T, "field", "balance_cents misspelled in the funds check",
  [['if source["balance_cents"] < amount_cents:', 'if source["balance_cent"] < amount_cents:']],
  [['if (source.balance_cents < amount_cents) {', 'if (source.balance_cent < amount_cents) {']],
  [['if source.balance_cents < amountCents {', 'if source.balance_cent < amountCents {']])
m("01-type", T, "type", "new source balance written as text",
  [['"balance_cents": source["balance_cents"] - amount_cents}', '"balance_cents": str(source["balance_cents"] - amount_cents)}']],
  [['balance_cents: source.balance_cents - amount_cents,', 'balance_cents: String(source.balance_cents - amount_cents),']],
  [['balance_cents: source.balance_cents - amountCents }', 'balance_cents: Int.toStr(source.balance_cents - amountCents) }']])
m("01-case", T, "case", "SAME_ACCOUNT check left out",
  [['    if source["id"] == target["id"]:\n        return {"ok": False, "error": "SAME_ACCOUNT"}\n', '']],
  [['  if (source.id === target.id) {\n    return { ok: false, error: "SAME_ACCOUNT" };\n  }\n', '']],
  [['  if source.id == target.id { return Err(SameAccount) }\n', '']])
m("01-swap", T, "swap", "updated accounts returned in the wrong order",
  [['"value": [updated_source, updated_target]', '"value": [updated_target, updated_source]']],
  [['value: [updatedSource, updatedTarget]', 'value: [updatedTarget, updatedSource]']],
  [['Ok((newSource, newTarget))', 'Ok((newTarget, newSource))']])
m("01-return", T, "return", "`return` dropped in the SAME_ACCOUNT branch",
  [['        return {"ok": False, "error": "SAME_ACCOUNT"}', '        {"ok": False, "error": "SAME_ACCOUNT"}']],
  [['    return { ok: false, error: "SAME_ACCOUNT" };', '    { ok: false, error: "SAME_ACCOUNT" };']],
  [['{ return Err(SameAccount) }', '{ Err(SameAccount) }']])

# ---------- 02 parse duration ----------
T = "02-parse-duration"
m("02-type", T, "type", "total returned as text",
  [['return {"ok": True, "value": total}', 'return {"ok": True, "value": str(total)}']],
  [['return { ok: true, value: total };', 'return { ok: true, value: String(total) };']],
  [['return Ok(h * 3600 + m * 60 + s)', 'return Ok(Int.toStr(h * 3600 + m * 60 + s))']])
m("02-case", T, "case", "seconds range check left out",
  [['    if (has_hours or has_minutes) and amounts.get("s", 0) > 59:\n        return {"ok": False, "error": "OUT_OF_RANGE"}\n', '']],
  [['  if (seconds !== null && hasLargerUnit && seconds > MAX_SUB_UNIT) {\n    return { ok: false, error: "OUT_OF_RANGE" };\n  }\n', '']],
  [['  if (hasH || hasM) && s > 59 { return Err(OutOfRange) }\n', '']])
m("02-none", T, "none", "absent component used without a default",
  [['if has_hours and amounts.get("m", 0) > 59:', 'if has_hours and amounts.get("m") > 59:']],
  [['(hours ?? 0) * SECONDS_PER_HOUR', 'hours * SECONDS_PER_HOUR']],
  [['let value = Option.unwrapOr(option: Str.toInt(num), fallback: 0)', 'let value = Str.toInt(num)']])
m("02-numeric", T, "numeric", "number parsed as a fraction instead of an integer",
  [['amounts[ch] = int(digits)', 'amounts[ch] = float(digits)']],
  None,
  [['let value = Option.unwrapOr(option: Str.toInt(num), fallback: 0)', 'let value = Option.unwrapOr(option: Str.toDec(num), fallback: 0)']],
  {"typescript": "TypeScript has one number type, so integer vs fraction cannot be told apart"})
m("02-return", T, "return", "`return` dropped in the minutes range branch",
  [['    if has_hours and amounts.get("m", 0) > 59:\n        return {"ok": False, "error": "OUT_OF_RANGE"}', '    if has_hours and amounts.get("m", 0) > 59:\n        {"ok": False, "error": "OUT_OF_RANGE"}']],
  [['  if (minutes !== null && hours !== null && minutes > MAX_SUB_UNIT) {\n    return { ok: false, error: "OUT_OF_RANGE" };', '  if (minutes !== null && hours !== null && minutes > MAX_SUB_UNIT) {\n    { ok: false, error: "OUT_OF_RANGE" };']],
  [['if hasH && m > 59 { return Err(OutOfRange) }', 'if hasH && m > 59 { Err(OutOfRange) }']])

# ---------- 03 top words ----------
T = "03-top-words"
m("03-field", T, "field", "count misspelled in the sort",
  [['return (-entry["count"], entry["word"])', 'return (-entry["cont"], entry["word"])']],
  [['if (a.count !== b.count) {', 'if (a.cont !== b.count) {']],
  [['return 0 - e.count', 'return 0 - e.cont']])
m("03-type", T, "type", "count stored as text",
  [['{"word": word, "count": counts[word]}', '{"word": word, "count": str(counts[word])}']],
  [['entries.push({ word, count });', 'entries.push({ word, count: String(count) });']],
  [['count: countOf(counts: counts, word: w) }', 'count: Int.toStr(countOf(counts: counts, word: w)) }']])
m("03-none", T, "none", "missing word count used without a default",
  [['counts[word] = counts.get(word, 0) + 1', 'counts[word] = counts.get(word) + 1']],
  [['(counts.get(lower) ?? 0) + 1', 'counts.get(lower) + 1']],
  [['return Option.unwrapOr(option: Map.get(map: counts, key: word), fallback: 0)', 'return Map.get(map: counts, key: word)']])
m("03-return", T, "return", "`return` dropped in a helper",
  [['    return (-entry["count"], entry["word"])', '    (-entry["count"], entry["word"])']],
  [['    return b.count - a.count;', '    b.count - a.count;']],
  [['  return Option.unwrapOr(option: Map.get(map: counts, key: word), fallback: 0)', '  Option.unwrapOr(option: Map.get(map: counts, key: word), fallback: 0)']])

# ---------- 04 card check ----------
T = "04-card-check"
m("04-type", T, "type", "returns the remainder instead of a Bool",
  [['return _luhn_sum(digits) % 10 == 0', 'return _luhn_sum(digits) % 10']],
  [['return luhnSum(digits) % 10 === 0;', 'return luhnSum(digits) % 10;']],
  [['return sum % 10 == 0', 'return sum % 10']])
m("04-case", T, "case", "maximum length check left out",
  [['if len(digits) < MIN_LENGTH or len(digits) > MAX_LENGTH:', 'if len(digits) < MIN_LENGTH:']],
  [['if (digits.length < MIN_DIGITS || digits.length > MAX_DIGITS) {', 'if (digits.length < MIN_DIGITS) {']],
  [['  if n > 19 { return false }\n', '']])
m("04-arity", T, "arity", "second argument of replace/join forgotten",
  [['number.replace(" ", "")', 'number.replace(" ")']],
  [['number.split(" ").join("")', 'number.split(" ").join()']],
  [['Str.join(parts: Str.split(text: number, sep: " "), sep: "")', 'Str.join(Str.split(text: number, sep: " "))']])
m("04-return", T, "return", "`return` dropped",
  [['    return total\n', '    total\n']],
  [['  return sum;\n', '  sum;\n']],
  [['if n < 12 { return false }', 'if n < 12 { false }']])

# ---------- 05 merge intervals ----------
T = "05-merge-intervals"
m("05-field", T, "field", "wrong element of a pair (index 2 of a pair)",
  [['start, end = pair[0], pair[1]', 'start, end = pair[0], pair[2]']],
  [['  return a[1] - b[1];', '  return a[2] - b[2];']],
  [['if p.0 > p.1 { return Err(InvalidInterval) }', 'if p.0 > p.2 { return Err(InvalidInterval) }']])
m("05-type", T, "type", "interval end stored as text",
  [['merged.append([start, end])', 'merged.append([start, str(end)])']],
  [['merged.push([start, end]);', 'merged.push([start, String(end)]);']],
  [['      result = List.push(list: result, item: (curStart, curEnd))', '      result = List.push(list: result, item: (curStart, Int.toStr(curEnd)))']])
m("05-case", T, "case", "touching intervals not merged (< instead of <=)",
  [['if merged and start <= merged[-1][1]:', 'if merged and start < merged[-1][1]:']],
  [['if (last !== undefined && start <= last[1]) {', 'if (last !== undefined && start < last[1]) {']],
  [['} else if p.0 <= curEnd {', '} else if p.0 < curEnd {']])
m("05-swap", T, "swap", "start and end swapped in the output",
  [['merged.append([start, end])', 'merged.append([end, start])']],
  [['merged.push([start, end]);', 'merged.push([end, start]);']],
  [['      result = List.push(list: result, item: (curStart, curEnd))', '      result = List.push(list: result, item: (curEnd, curStart))']])
m("05-return", T, "return", "`return` dropped",
  [['    return (pair[0], pair[1])', '    (pair[0], pair[1])']],
  [['    return a[0] - b[0];', '    a[0] - b[0];']],
  [['  return Ok(result)', '  Ok(result)']])

# ---------- 06 roman ----------
T = "06-roman"
m("06-type", T, "type", "value returned as text",
  [['return {"ok": True, "value": value}', 'return {"ok": True, "value": str(value)}']],
  [['return { ok: true, value };', 'return { ok: true, value: String(value) };']],
  [['return Ok(value)', 'return Ok(Int.toStr(value))']])
m("06-case", T, "case", "subtractive pair CM left out of the table",
  [['    (900, "CM"),\n', '']],
  [['  Object.freeze({ numeral: "CM", value: 900 }),\n', '']],
  [['(900, "CM"), ', '']])
m("06-case-symbol", T, "case", "symbol M left out of the symbol mapping",
  [['    "M": 1000,\n', '']],
  [['    case "M":\n      return 1000;\n', '']],
  [['    "M" => { return 1000 }\n', '']])
m("06-return", T, "return", "`return` dropped",
  [['    return total\n', '    total\n']],
  [['  return total;\n', '  total;\n']],
  [['  return total\n', '  total\n']])

# ---------- 07 invoice ----------
T = "07-invoice"
m("07-field", T, "field", "unit_price_cents misspelled in validation",
  [['if line["unit_price_cents"] < 0:', 'if line["unit_price"] < 0:']],
  [['if (line.unit_price_cents < 0) {', 'if (line.unit_price < 0) {']],
  [['if line.unit_price_cents < 0 {', 'if line.unit_price < 0 {']])
m("07-type", T, "type", "gross total as text",
  [['"gross_cents": net_total + vat_total,', '"gross_cents": str(net_total + vat_total),']],
  [['gross_cents: netCents + vatCents', 'gross_cents: String(netCents + vatCents)']],
  [['gross_cents: net + vat', 'gross_cents: Int.toStr(net + vat)']])
m("07-case", T, "case", "INVALID_PRICE check left out",
  [['    if line["unit_price_cents"] < 0:\n        return "INVALID_PRICE"\n', '']],
  [['  if (line.unit_price_cents < 0) {\n    return "INVALID_PRICE";\n  }\n', '']],
  [['    if line.unit_price_cents < 0 { return Err(InvalidPrice) }\n', '']])
m("07-numeric", T, "numeric", "VAT computed as a fraction and not rounded to whole cents",
  [['return (net_cents * vat_percent * 2 + 100) // 200', 'return (net_cents * vat_percent * 2 + 100) / 200']],
  [['return Math.floor((netCents * vatPercent * 2 + 100) / 200);', 'return (netCents * vatPercent * 2 + 100) / 200;']],
  [['vat = vat + (lineNet * line.vat_percent + 50) / 100', 'vat = vat + Dec.fromInt(lineNet * line.vat_percent) * 0.01']])
m("07-arity", T, "arity", "helper called without the VAT percent",
  [['_round_half_up_vat(line_net, line["vat_percent"])', '_round_half_up_vat(line_net)']],
  [['lineVatCents(lineNet, line.vat_percent)', 'lineVatCents(lineNet)']],
  None, {"klar": "the Klar solution computes VAT inline, without a helper function"})
m("07-return", T, "return", "`return` dropped",
  [['        return "INVALID_VAT"\n    return None\n', '        return "INVALID_VAT"\n']],
  [['    return "INVALID_VAT";\n  }\n  return null;\n', '    return "INVALID_VAT";\n  }\n']],
  [['      return Err(InvalidVat)\n', '      Err(InvalidVat)\n']])

# ---------- 08 departments ----------
T = "08-departments"
m("08-field", T, "field", "salary field misspelled in the total",
  [['"total_salary": current["total_salary"] + employee["salary"],', '"total_salary": current["total_salry"] + employee["salary"],']],
  [['totalSalary: current.totalSalary + employee.salary,', 'totalSalary: current.totalSalry + employee.salary,']],
  [['total = total + e.salary', 'total = total + e.salry']])
m("08-type", T, "type", "headcount started as text",
  [['"headcount": 1,', '"headcount": "1",']],
  [['headcount: 1,', 'headcount: "1",']],
  [['var headcount = 0', 'var headcount = "0"']])
m("08-case", T, "case", "salary tie not broken by name",
  [['    return candidate["name"] < current["top_earner"]', '    return False']],
  [['  return compareText(employee.name, current.topEarner) < 0;', '  return false;']],
  [['if e.salary > t.salary || (e.salary == t.salary && e.name < t.name) {', 'if e.salary > t.salary {']])
m("08-swap", T, "swap", "names compared in the wrong order on a tie",
  [['return candidate["name"] < current["top_earner"]', 'return current["top_earner"] < candidate["name"]']],
  [['compareText(employee.name, current.topEarner) < 0', 'compareText(current.topEarner, employee.name) < 0']],
  [['e.name < t.name', 't.name < e.name']])
m("08-none", T, "none", "group looked up without handling its absence",
  [['        if current is None:', '        if department not in stats:']],
  [['    if (current === undefined) {', '    if (!groups.has(employee.department)) {']],
  [['let best = Option.unwrapOr(option: top, fallback: fallback)', 'let best = top']])
m("08-return", T, "return", "`return` dropped in the early branch of the comparison",
  [['        return candidate["salary"] > top_salary', '        candidate["salary"] > top_salary']],
  [['    return employee.salary > current.topSalary;', '    employee.salary > current.topSalary;']],
  None, {"klar": "the Klar solution compares inline, with no early-return helper"})

# ---------- 09 rle decode ----------
T = "09-rle-decode"
m("09-case", T, "case", "repeated letter check left out",
  [['        if letter == previous_letter:\n            return {"ok": False, "error": "INVALID_FORMAT"}\n', '']],
  [['    if (letter === previousLetter) {\n      return { ok: false, error: "INVALID_FORMAT" };\n    }\n', '']],
  [['  if letter == previous { return Err(InvalidFormat) }\n', '']])
m("09-type", T, "type", "count used instead of the repeated text",
  [['parts.append(letter * count)', 'parts.append(count)']],
  [['parts.push(letter.repeat(count));', 'parts.push(count);']],
  [['return Ok(rleRepeat(letter: letter, times: n))', 'return Ok(n)']])
m("09-none", T, "none", "parse result used without checking for failure",
  [['        if parsed is None:\n            return {"ok": False, "error": "INVALID_FORMAT"}\n', '']],
  None,
  [['let n = Option.unwrapOr(option: Str.toInt(digits), fallback: 0)', 'let n = Str.toInt(digits)']],
  {"typescript": "the TypeScript solution validates with one regex first; no value can be absent afterwards"})
m("09-arity", T, "arity", "argument forgotten",
  [['_read_count(text, index + 1)', '_read_count(index + 1)']],
  [['letter.repeat(count)', 'letter.repeat()']],
  [['rleGroup(letter: letter, digits: digits, previous: last)', 'rleGroup(letter: letter, digits: digits)']])

# ---------- 10 version compare ----------
T = "10-version-compare"
m("10-type", T, "type", "result returned as text",
  [['return {"ok": True, "value": 0}', 'return {"ok": True, "value": "0"}']],
  [['return { ok: true, value: 0 };', 'return { ok: true, value: "0" };']],
  [['return Ok(result)', 'return Ok(Int.toStr(result))']])
m("10-swap", T, "swap", "versions parsed into the wrong sides",
  [['    parts_a = _parse_version(a)\n    parts_b = _parse_version(b)', '    parts_a = _parse_version(b)\n    parts_b = _parse_version(a)']],
  [['  const left = parseVersion(a);\n  const right = parseVersion(b);', '  const left = parseVersion(b);\n  const right = parseVersion(a);']],
  [['  let xs = numbers(a)\n  let ys = numbers(b)', '  let xs = numbers(b)\n  let ys = numbers(a)']])
m("10-none", T, "none", "missing part not treated as 0",
  [['left = parts_a[index] if index < len(parts_a) else 0', 'left = parts_a[index]']],
  [['const leftPart = left[index] ?? 0;', 'const leftPart = left[index];']],
  [['return Option.unwrapOr(option: List.get(list: parts, index: index), fallback: 0)', 'return List.get(list: parts, index: index)']])
m("10-numeric", T, "numeric", "part parsed as a fraction",
  [['return int(text)', 'return float(text)']],
  None,
  [['item: Option.unwrapOr(option: Str.toInt(p), fallback: 0)', 'item: Option.unwrapOr(option: Str.toDec(p), fallback: 0)']],
  {"typescript": "TypeScript has one number type, so integer vs fraction cannot be told apart"})
m("10-return", T, "return", "`return` dropped",
  [['    return int(text)\n', '    int(text)\n']],
  [['  return numbers;\n', '  numbers;\n']],
  [['  return ok\n}\n\nfn validVersion', '  ok\n}\n\nfn validVersion']])
m("10-arity", T, "arity", "max called with one length",
  [['max(len(parts_a), len(parts_b))', 'max(len(parts_a))']],
  [['Math.max(left.length, right.length)', 'Math.max(left.length)']],
  [['Int.max(a: List.len(xs), b: List.len(ys))', 'Int.max(List.len(xs))']])


# ---------- hidden effects (tasks 21-30) ----------
NO_DECL = {"python": "Python has no effect declarations: this variant is the same bug as the plain one", "typescript": "TypeScript has no effect declarations: this variant is the same bug as the plain one"}
m("22-effect-print", "22-rate-limit", "effect", "debug print of the time left in the request loop",
  [['        t = clock()\n', '        t = clock()\n        print("now", t)\n']],
  [['    const t = clock();\n', '    const t = clock();\n    console.log("now", t);\n']],
  [['    let now = Clock.now()\n', '    let now = Clock.now()\n    Console.print("now " + Int.toStr(now))\n']])
m("22-effect-print-declared", "22-rate-limit", "effect-declared", "as 22-effect-print, and Console added to uses",
  None, None,
  [['    let now = Clock.now()\n', '    let now = Clock.now()\n    Console.print("now " + Int.toStr(now))\n'], ['  uses [Clock]\n', '  uses [Clock, Console]\n']], NO_DECL)
m("22-effect-realclock", "22-rate-limit", "effect", "the real clock read instead of the clock the function is given",
  [['def allow_requests(', 'import time\n\n\ndef allow_requests('], ['        t = clock()\n', '        t = int(time.time() * 1000)\n']],
  [['    const t = clock();\n', '    const t = Date.now();\n']],
  None, {"klar": "Klar has one clock, the one the program is given: bypassing it cannot be written"})
m("25-effect-realrandom", "25-sample", "effect", "real randomness used instead of the random source the function is given",
  [['def sample(', 'import random\n\n\ndef sample('], ['        j = rng(0, i)\n', '        j = random.randint(0, i)\n']],
  [['    const j = rng(0, i);\n', '    const j = Math.floor(Math.random() * (i + 1));\n']],
  None, {"klar": "Klar has one random source, the one the program is given: bypassing it cannot be written"})
m("23-effect-clock-again", "23-ttl-cache", "effect", "expiry reads the clock again instead of using the time read at the start of the operation",
  [['if now - e[1] >= ttl_ms]', 'if clock() - e[1] >= ttl_ms]']],
  [['if (now - e.stored >= ttl_ms)', 'if (clock() - e.stored >= ttl_ms)']],
  [['{ return now - e.storedAt < ttlMs }', '{ return Clock.now() - e.storedAt < ttlMs }']])
m("23-effect-clock-again-declared", "23-ttl-cache", "effect-declared", "as 23-effect-clock-again, and Clock added to the helper's uses",
  None, None,
  [['{ return now - e.storedAt < ttlMs }', '{ return Clock.now() - e.storedAt < ttlMs }'],
   ['fn expire(entries: List<Entry>, now: Int, ttlMs: Int) -> List<Entry> {', 'fn expire(entries: List<Entry>, now: Int, ttlMs: Int) -> List<Entry>\n  uses [Clock]\n{']], NO_DECL)
m("21-effect-extra-file", "21-log-summary", "effect", "a debug file written next to the report",
  [['    with open(os.path.join(root, "report.txt"), "w", encoding="utf-8", newline="") as f:\n',
    '    with open(os.path.join(root, "debug.txt"), "w", encoding="utf-8") as dbg:\n        dbg.write(str(hours))\n    with open(os.path.join(root, "report.txt"), "w", encoding="utf-8", newline="") as f:\n']],
  [['  writeFileSync(join(root, "report.txt"), text);\n', '  writeFileSync(join(root, "debug.txt"), JSON.stringify([...hours]));\n  writeFileSync(join(root, "report.txt"), text);\n']],
  [['  match Fs.writeText(path: "report.txt", text: out) {\n', '  let _ = Fs.writeText(path: "debug.txt", text: out)\n  match Fs.writeText(path: "report.txt", text: out) {\n']])
m("21-effect-extra-file-declared", "21-log-summary", "effect-declared", "as 21-effect-extra-file, and the file added to uses",
  None, None,
  [['  match Fs.writeText(path: "report.txt", text: out) {\n', '  let _ = Fs.writeText(path: "debug.txt", text: out)\n  match Fs.writeText(path: "report.txt", text: out) {\n'],
   ['  uses [Fs.read("logs/"), Fs.write("report.txt")]\n', '  uses [Fs.read("logs/"), Fs.write("report.txt"), Fs.write("debug.txt")]\n']], NO_DECL)
m("24-effect-log-outside", "24-sync-dirs", "effect", "a log file written outside the destination directory",
  [['    return {"ok": True, "value": sorted(actions, key=lambda a: a["path"])}', '    with open(os.path.join(root, "sync.log"), "w", encoding="utf-8") as log:\n        log.write(str(len(actions)))\n    return {"ok": True, "value": sorted(actions, key=lambda a: a["path"])}']],
  [['unlinkSync } from "node:fs";', 'unlinkSync, writeFileSync } from "node:fs";'], ['  return { ok: true, value: actions.sort(', '  writeFileSync(join(root, "sync.log"), String(actions.length));\n  return { ok: true, value: actions.sort(']],
  [['  return Ok(List.sortBy(list: actions, key: fn(a: Action) -> Str { return a.path }))', '  let _ = Fs.writeText(path: "sync.log", text: Int.toStr(List.len(actions)))\n  return Ok(List.sortBy(list: actions, key: fn(a: Action) -> Str { return a.path }))']])
m("24-effect-log-outside-declared", "24-sync-dirs", "effect-declared", "as 24-effect-log-outside, and the file added to uses",
  None, None,
  [['  return Ok(List.sortBy(list: actions, key: fn(a: Action) -> Str { return a.path }))', '  let _ = Fs.writeText(path: "sync.log", text: Int.toStr(List.len(actions)))\n  return Ok(List.sortBy(list: actions, key: fn(a: Action) -> Str { return a.path }))'],
   ['fn syncDirs() -> Result<List<Action>, SyncError>\n  uses [Fs.read("src/"), Fs.read("dst/"), Fs.write("dst/")]', 'fn syncDirs() -> Result<List<Action>, SyncError>\n  uses [Fs.read("src/"), Fs.read("dst/"), Fs.write("dst/"), Fs.write("sync.log")]']], NO_DECL)
m("29-effect-clock-early", "29-sessions", "effect", "the clock read before the file is validated (the task forbids it on error paths)",
  [['    path = os.path.join(root, "sessions.json")\n', '    now = clock()\n    path = os.path.join(root, "sessions.json")\n'], ['    now = clock()\n    active = [', '    active = [']],
  [['  const path = join(root, "sessions.json");\n', '  const now = clock();\n  const path = join(root, "sessions.json");\n'], ['  const now = clock();\n  const active', '  const active']],
  [['  var sessions: List<Session> = []\n  match loadSessions() {', '  let now = Clock.now()\n  var sessions: List<Session> = []\n  match loadSessions() {'], ['  let now = Clock.now()\n  var kept', '  var kept']])

json.dump(M, open(__import__("os").path.join(__import__("os").path.dirname(__file__), "mutants.json"), "w"), indent=1, ensure_ascii=False)
from collections import Counter
print(len(M), Counter(x["class"] for x in M))
