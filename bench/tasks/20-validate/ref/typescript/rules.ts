export type Schema =
  | { type: "int"; min?: number; max?: number }
  | { type: "str"; min_length?: number; max_length?: number; enum?: string[] }
  | { type: "bool" }
  | { type: "list"; items: Schema; min_items?: number; max_items?: number }
  | { type: "object"; fields: Record<string, Schema>; required?: string[] };

export function typeOk(v: unknown, kind: Schema["type"]): boolean {
  if (kind === "int") return typeof v === "number" && Number.isInteger(v);
  if (kind === "str") return typeof v === "string";
  if (kind === "bool") return typeof v === "boolean";
  if (kind === "list") return Array.isArray(v);
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
