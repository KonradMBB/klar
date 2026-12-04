import { formatMoney } from "./columns.js";

type Column = { name: string; type: "text" | "int" | "money"; max_width?: number };
type Cell = string | number | null;

const fit = (t: string, w: number): string => (t.length <= w ? t : t.slice(0, w - 1) + "~");

export function renderTable(columns: readonly Column[], rows: readonly (readonly Cell[])[]): string {
  const text = (v: Cell, c: Column): string => (v === null ? "" : c.type === "money" ? formatMoney(Number(v)) : String(v));
  const cells = rows.map((r) => columns.map((c, i) => text(r[i] ?? null, c)));
  const widths = columns.map((c, i) => {
    const w = Math.max(c.name.length, ...cells.map((r) => r[i]!.length));
    return c.max_width === undefined ? w : Math.min(w, c.max_width);
  });
  const line = (ts: string[]): string =>
    columns
      .map((c, i) => {
        const t = fit(ts[i]!, widths[i]!);
        return c.type === "text" ? t.padEnd(widths[i]!) : t.padStart(widths[i]!);
      })
      .join(" | ")
      .replace(/ +$/, "");
  return [line(columns.map((c) => c.name)), widths.map((w) => "-".repeat(w)).join("-+-"), ...cells.map(line)].join("\n");
}
