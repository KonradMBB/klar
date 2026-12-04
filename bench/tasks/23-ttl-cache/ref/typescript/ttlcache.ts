type Op = { op: "put"; key: string; value: unknown } | { op: "get"; key: string } | { op: "size" };

export function runCache(ops: readonly Op[], ttl_ms: number, max_size: number, clock: () => number): unknown[] {
  // Map keeps insertion order: delete + set moves a key to the "most recently used" end.
  const store = new Map<string, { value: unknown; stored: number }>();
  return ops.map((op) => {
    const now = clock();
    for (const [k, e] of [...store]) if (now - e.stored >= ttl_ms) store.delete(k);
    if (op.op === "put") {
      if (!store.has(op.key) && store.size >= max_size) store.delete(store.keys().next().value!);
      store.delete(op.key);
      store.set(op.key, { value: op.value, stored: now });
      return null;
    }
    if (op.op === "get") {
      const e = store.get(op.key);
      if (e === undefined) return null;
      store.delete(op.key);
      store.set(op.key, e);
      return e.value;
    }
    return store.size;
  });
}
