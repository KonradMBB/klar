import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, unlinkSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";

type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
type Action = { action: "copy" | "update" | "delete"; path: string };

function files(base: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of readdirSync(base, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const p = join(e.parentPath, e.name);
    out.set(relative(base, p).split(sep).join("/"), p);
  }
  return out;
}

function removeEmptyDirs(dir: string, isRoot: boolean): void {
  for (const e of readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) removeEmptyDirs(join(dir, e.name), false);
  if (!isRoot && readdirSync(dir).length === 0) rmdirSync(dir);
}

export function syncDirs(root: string): Result<Action[], "NO_SOURCE"> {
  const src = join(root, "src");
  const dst = join(root, "dst");
  if (!existsSync(src) || !statSync(src).isDirectory()) return { ok: false, error: "NO_SOURCE" };
  mkdirSync(dst, { recursive: true });
  const s = files(src);
  const d = files(dst);
  const actions: Action[] = [];
  for (const [rel, p] of d) {
    if (!s.has(rel)) {
      unlinkSync(p);
      actions.push({ action: "delete", path: rel });
    }
  }
  for (const [rel, p] of s) {
    const target = join(dst, ...rel.split("/"));
    if (d.has(rel) && readFileSync(p, "utf8").replaceAll("\r\n", "\n") === readFileSync(target, "utf8").replaceAll("\r\n", "\n")) continue;
    if (existsSync(target) && statSync(target).isDirectory()) rmSync(target, { recursive: true });
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(p, target);
    actions.push({ action: d.has(rel) ? "update" : "copy", path: rel });
  }
  removeEmptyDirs(dst, true);
  return { ok: true, value: actions.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)) };
}
