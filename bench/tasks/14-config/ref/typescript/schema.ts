type Rule = { type: "int" | "bool" | "str" | "list"; required?: boolean; default?: unknown; min?: number; max?: number };
type Schema = Record<string, Record<string, Rule>>;
type Value = number | boolean | string | string[] | unknown;

function convert(raw: string, rule: Rule): { value: Value } | { error: string } {
  if (rule.type === "int") {
    if (!/^-?(0|[1-9][0-9]*)$/.test(raw) || raw === "-0") return { error: "NOT_INT" };
    const n = Number(raw);
    if (rule.min !== undefined && n < rule.min) return { error: "TOO_SMALL" };
    if (rule.max !== undefined && n > rule.max) return { error: "TOO_LARGE" };
    return { value: n };
  }
  if (rule.type === "bool") {
    const low = raw.toLowerCase();
    if (["true", "yes", "on"].includes(low)) return { value: true };
    if (["false", "no", "off"].includes(low)) return { value: false };
    return { error: "NOT_BOOL" };
  }
  if (rule.type === "list") return { value: raw.split(",").map((p) => p.replace(/^[ \t]+|[ \t]+$/g, "")).filter((p) => p !== "") };
  return { value: raw };
}

export function applySchema(data: Record<string, Record<string, string>>, schema: Schema) {
  const config: Record<string, Record<string, Value>> = {};
  const errors: { path: string; error: string }[] = [];
  for (const [section, rules] of Object.entries(schema)) {
    const out: Record<string, Value> = {};
    const raw = Object.hasOwn(data, section) ? data[section]! : {};
    for (const [key, rule] of Object.entries(rules)) {
      const path = `${section}.${key}`;
      if (Object.hasOwn(raw, key)) {
        const r = convert(raw[key]!, rule);
        if ("error" in r) errors.push({ path, error: r.error });
        else out[key] = r.value;
      } else if (rule.required === true) errors.push({ path, error: "MISSING" });
      else if ("default" in rule) out[key] = rule.default;
    }
    for (const key of Object.keys(raw)) if (!Object.hasOwn(rules, key)) errors.push({ path: `${section}.${key}`, error: "UNKNOWN_KEY" });
    config[section] = out;
  }
  for (const section of Object.keys(data)) if (!Object.hasOwn(schema, section)) errors.push({ path: section, error: "UNKNOWN_SECTION" });
  const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  errors.sort((a, b) => cmp(a.path, b.path) || cmp(a.error, b.error));
  return { config, errors };
}
