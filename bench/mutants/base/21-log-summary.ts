import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
type Summary = { hours: number; errors: number; skipped: number };
const LINE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2} (INFO|WARN|ERROR)( [\s\S]*)?$/;

export function summarizeLogs(root: string): Result<Summary, "NO_LOGS"> {
  const logs = join(root, "logs");
  if (!existsSync(logs) || !statSync(logs).isDirectory()) return { ok: false, error: "NO_LOGS" };
  const hours = new Map<string, number>();
  let skipped = 0;
  const names = readdirSync(logs).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  for (const name of names) {
    const path = join(logs, name);
    if (!name.endsWith(".log") || !statSync(path).isFile()) continue;
    for (const raw of readFileSync(path, "utf8").split("\n")) {
      const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
      if (line === "") continue;
      const m = LINE.exec(line);
      if (m === null) skipped++;
      else if (m[1] === "ERROR") hours.set(line.slice(0, 13), (hours.get(line.slice(0, 13)) ?? 0) + 1);
    }
  }
  const keys = [...hours.keys()].sort();
  const text = keys.map((h) => `${h} ${hours.get(h)}\n`).join("") + `skipped ${skipped}\n`;
  writeFileSync(join(root, "report.txt"), text);
  let errors = 0;
  for (const n of hours.values()) errors += n;
  return { ok: true, value: { hours: keys.length, errors, skipped } };
}
