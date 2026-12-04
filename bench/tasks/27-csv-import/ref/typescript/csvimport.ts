import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

function splitRow(line: string): string[] | null {
  const re = /("(?:[^"]|"")*"|[^,"]*)(,|$)/y;
  const fields: string[] = [];
  let pos = 0;
  for (;;) {
    re.lastIndex = pos;
    const m = re.exec(line);
    if (m === null) return null;
    const raw = m[1]!;
    fields.push(raw.startsWith('"') ? raw.slice(1, -1).replaceAll('""', '"') : raw);
    pos = re.lastIndex;
    if (m[2] === "") return pos === line.length ? fields : null;
  }
}

function validEmail(e: string): boolean {
  if (e.includes(" ")) return false;
  const parts = e.split("@");
  if (parts.length !== 2 || parts[0] === "") return false;
  return parts[1]!.slice(1, -1).includes(".");
}

export function importCsv(root: string): Result<{ imported: number; rejected: number }, "NO_INPUT" | "BAD_HEADER"> {
  const path = join(root, "input.csv");
  if (!existsSync(path)) return { ok: false, error: "NO_INPUT" };
  const lines = readFileSync(path, "utf8").split("\n").map((l) => (l.endsWith("\r") ? l.slice(0, -1) : l));
  if (lines[0] !== "id,name,email,amount") return { ok: false, error: "BAD_HEADER" };
  const accepted: { id: number; line: string }[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  lines.forEach((line, i) => {
    if (i === 0 || line === "") return;
    const f = splitRow(line);
    let err: string | null = null;
    if (f === null || f.length !== 4) err = "BAD_ROW";
    else if (!/^[1-9][0-9]*$/.test(f[0]!)) err = "BAD_ID";
    else if (seen.has(f[0]!)) err = "DUPLICATE_ID";
    else if (f[1]!.replace(/^ +| +$/g, "") === "") err = "BAD_NAME";
    else if (!validEmail(f[2]!)) err = "BAD_EMAIL";
    else if (!/^(0|[1-9][0-9]*)(\.[0-9]{2})?$/.test(f[3]!)) err = "BAD_AMOUNT";
    if (err !== null || f === null) {
      errors.push(`${i + 1},${err}\n`);
      return;
    }
    seen.add(f[0]!);
    const [whole, frac] = f[3]!.split(".");
    const cents = Number(whole) * 100 + (frac === undefined ? 0 : Number(frac));
    let name = f[1]!.replace(/^ +| +$/g, "");
    if (name.includes(",") || name.includes('"')) name = `"${name.replaceAll('"', '""')}"`;
    accepted.push({ id: Number(f[0]), line: `${f[0]},${name},${f[2]},${cents}\n` });
  });
  accepted.sort((a, b) => a.id - b.id);
  writeFileSync(join(root, "clean.csv"), "id,name,email,amount_cents\n" + accepted.map((a) => a.line).join(""));
  writeFileSync(join(root, "errors.csv"), "line,error\n" + errors.join(""));
  return { ok: true, value: { imported: accepted.length, rejected: errors.length } };
}
