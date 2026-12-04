type LineError = { line: number; error: string };
const NAME = /^[a-z][a-z0-9_]*$/;

export function parseIni(text: string): { data: Record<string, Record<string, string>>; errors: LineError[] } {
  const data = new Map<string, Map<string, string>>();
  const errors: LineError[] = [];
  let current: string | null = null;
  text.split("\n").forEach((raw, i) => {
    const line = (raw.endsWith("\r") ? raw.slice(0, -1) : raw).replace(/^[ \t]+|[ \t]+$/g, "");
    let err: string | null = null;
    if (line === "" || line.startsWith(";") || line.startsWith("#")) return;
    if (line.startsWith("[")) {
      const name = line.slice(1, -1);
      if (line.endsWith("]") && line.length >= 2 && NAME.test(name)) {
        if (data.has(name)) err = "DUPLICATE_SECTION";
        else data.set(name, new Map());
        current = name;
      } else err = "BAD_SECTION";
    } else if (line.includes("=")) {
      const at = line.indexOf("=");
      const key = line.slice(0, at).replace(/^[ \t]+|[ \t]+$/g, "");
      const section: Map<string, string> | undefined = current === null ? undefined : data.get(current);
      if (!NAME.test(key)) err = "BAD_KEY";
      else if (section === undefined) err = "NO_SECTION";
      else if (section.has(key)) err = "DUPLICATE_KEY";
      else section.set(key, line.slice(at + 1).replace(/^[ \t]+|[ \t]+$/g, ""));
    } else err = "BAD_LINE";
    if (err !== null) errors.push({ line: i + 1, error: err });
  });
  const out: Record<string, Record<string, string>> = {};
  for (const [s, m] of data) out[s] = Object.fromEntries(m);
  return { data: out, errors };
}
