export type TaskSpec = { id: string; duration: number; deps: string[] };

export function topoOrder(tasks: readonly TaskSpec[]): string[] | null {
  const waiting = new Map<string, number>();
  const users = new Map<string, string[]>();
  for (const t of tasks) users.set(t.id, []);
  for (const t of tasks) {
    const uniq = [...new Set(t.deps)];
    waiting.set(t.id, uniq.length);
    for (const d of uniq) users.get(d)!.push(t.id);
  }
  const ready = [...waiting.entries()].filter(([, n]) => n === 0).map(([i]) => i);
  const order: string[] = [];
  while (ready.length > 0) {
    ready.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const i = ready.shift()!;
    order.push(i);
    for (const u of users.get(i)!) {
      const n = waiting.get(u)! - 1;
      waiting.set(u, n);
      if (n === 0) ready.push(u);
    }
  }
  return order.length === tasks.length ? order : null;
}
