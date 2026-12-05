import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
type Session = { id: string; user: string; last_seen_ms: number };

function isSessions(v: unknown): v is Session[] {
  return Array.isArray(v) && v.every((s) =>
    typeof s === "object" && s !== null && !Array.isArray(s) &&
    Object.keys(s).length === 3 && typeof s.id === "string" && typeof s.user === "string" && Number.isInteger(s.last_seen_ms));
}

export function expireSessions(root: string, max_idle_ms: number, clock: () => number): Result<{ active: number; expired: number }, "NO_FILE" | "BAD_FILE"> {
  const path = join(root, "sessions.json");
  if (!existsSync(path)) return { ok: false, error: "NO_FILE" };
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return { ok: false, error: "BAD_FILE" };
  }
  if (!isSessions(data)) return { ok: false, error: "BAD_FILE" };
  const now = clock();
  const active = data.filter((s) => now - s.last_seen_ms <= max_idle_ms).map((s) => ({ id: s.id, user: s.user, last_seen_ms: s.last_seen_ms }));
  const expired = data.filter((s) => now - s.last_seen_ms > max_idle_ms);
  writeFileSync(path, JSON.stringify(active, null, 2) + "\n");
  if (expired.length > 0) appendFileSync(join(root, "expired.log"), expired.map((s) => `${s.id} ${s.user}\n`).join(""));
  return { ok: true, value: { active: active.length, expired: expired.length } };
}
