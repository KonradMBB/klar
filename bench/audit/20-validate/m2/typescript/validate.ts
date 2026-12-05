import { typeOk, type Schema } from "./rules.js";

type ValidationError = { path: string; error: string };

function walk(v: unknown, s: Schema, path: string, out: ValidationError[]): void {
  if (!typeOk(v, s.type)) {
    out.push({ path, error: "TYPE" });
    return;
  }
  const add = (error: string, p: string = path): void => {
    out.push({ path: p, error });
  };
  if (s.type === "int") {
    const n = v as number;
    if (s.min !== undefined && n < s.min) add("TOO_SMALL");
    if (s.max !== undefined && n > s.max) add("TOO_LARGE");
  } else if (s.type === "str") {
    const t = v as string;
    if (s.min_length !== undefined && t.length < s.min_length) add("TOO_SHORT");
    else if (s.max_length !== undefined && t.length > s.max_length) add("TOO_LONG");
    else if (s.enum !== undefined && !s.enum.includes(t)) add("NOT_IN_ENUM");
  } else if (s.type === "list") {
    const a = v as unknown[];
    if (s.min_items !== undefined && a.length < s.min_items) add("TOO_SHORT");
    if (s.max_items !== undefined && a.length > s.max_items) add("TOO_LONG");
    a.forEach((item, i) => walk(item, s.items, `${path}[${i}]`, out));
  } else if (s.type === "object") {
    const o = v as Record<string, unknown>;
    for (const name of s.required ?? []) if (!Object.hasOwn(o, name)) add("REQUIRED", `${path}.${name}`);
    for (const [name, item] of Object.entries(o)) {
      if (Object.hasOwn(s.fields, name)) walk(item, s.fields[name]!, `${path}.${name}`, out);
      else add("UNKNOWN_FIELD", `${path}.${name}`);
    }
  }
}

export function validate(value: unknown, schema: Schema): ValidationError[] {
  const out: ValidationError[] = [];
  walk(value, schema, "$", out);
  const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  return out.sort((a, b) => cmp(a.path, b.path) || cmp(a.error, b.error));
}
