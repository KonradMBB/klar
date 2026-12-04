import { topoOrder, type TaskSpec } from "./graph.js";

const better = (finish: Map<string, number>) => (a: string, b: string): string =>
  finish.get(a)! > finish.get(b)! || (finish.get(a) === finish.get(b) && a < b) ? a : b;

export function plan(tasks: readonly TaskSpec[]) {
  const ids = tasks.map((t) => t.id);
  if (new Set(ids).size !== ids.length) return { ok: false, error: "DUPLICATE_TASK" };
  if (tasks.some((t) => t.duration < 0)) return { ok: false, error: "INVALID_DURATION" };
  if (tasks.some((t) => t.deps.some((d) => !ids.includes(d)))) return { ok: false, error: "UNKNOWN_DEPENDENCY" };
  const order = topoOrder(tasks);
  if (order === null) return { ok: false, error: "CYCLE" };
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const start: Record<string, number> = {};
  const finish = new Map<string, number>();
  for (const i of order) {
    const t = byId.get(i)!;
    start[i] = Math.max(0, ...t.deps.map((d) => finish.get(d)!));
    finish.set(i, start[i]! + t.duration);
  }
  const path: string[] = [];
  if (order.length > 0) {
    let cur = order.reduce(better(finish));
    for (;;) {
      path.push(cur);
      const deps = byId.get(cur)!.deps;
      if (deps.length === 0) break;
      cur = deps.reduce(better(finish));
    }
    path.reverse();
  }
  return { ok: true, value: { order, start, total: Math.max(0, ...finish.values()), critical_path: path } };
}
