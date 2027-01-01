type Cell = string | number | null | undefined;

/** Neutralises spreadsheet formulas in user text, then quotes where needed. */
function cell(value: Cell): string {
  if (value == null) return "";
  if (typeof value === "number") return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export const toCsv = (header: string[], rows: Cell[][]) => [header, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
