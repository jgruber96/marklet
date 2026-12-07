/*
 * A Markdown (GFM) table as rows of cells, for editing it in place in the
 * Rich view. Cells hold raw Markdown; a literal pipe in a cell stays escaped
 * as `\|`.
 *
 * Writing back changes as little of the source as it can. A table whose columns
 * are already lined up stays lined up (so a wider cell re-pads its column); a
 * table laid out any other way keeps its layout, and only the edited cell changes.
 * Adding or removing a row or column lines the whole table up.
 */

export type Align = "left" | "center" | "right" | null;

export interface TableModel {
  /** Row 0 is the header. Every row has one cell per column. */
  rows: string[][];
  aligns: Align[];
  /**
   * Cells a row has beyond the header's columns, by row. The preview does not show
   * them, but they are the author's text and are written back as they were.
   */
  extra?: string[][];
}

/** Where each cell of one table line starts and ends (between its unescaped pipes; the outer pipes are optional). */
function cellSpans(line: string): [number, number][] {
  const spans: [number, number][] = [];
  let start = 0;
  for (let i = 0; i <= line.length; i++) {
    if (i < line.length && !(line[i] === "|" && line[i - 1] !== "\\")) continue;
    spans.push([start, i]);
    start = i + 1;
  }
  const blank = ([from, to]: [number, number]) => line.slice(from, to).trim() === "";
  if (spans.length > 1 && blank(spans[0])) spans.shift();
  if (spans.length > 1 && blank(spans[spans.length - 1])) spans.pop();
  return spans;
}

const splitRow = (line: string) => cellSpans(line).map(([from, to]) => line.slice(from, to).trim());

/** Reads a table; null if the text is not a well-formed one (it then stays as it is). */
export function parseTable(source: string): TableModel | null {
  const lines = source.split("\n");
  if (lines.length < 2 || !lines[0].includes("|")) return null;
  const header = splitRow(lines[0]);
  const marks = splitRow(lines[1]);
  if (marks.length !== header.length || !marks.every((m) => /^:?-+:?$/.test(m))) return null;
  const aligns = marks.map<Align>((m) => (m.startsWith(":") && m.endsWith(":") ? "center" : m.endsWith(":") ? "right" : m.startsWith(":") ? "left" : null));
  const rows = [header];
  const extra: string[][] = [[]];
  for (const line of lines.slice(2)) {
    if (line.trim() === "") return null;
    const cells = splitRow(line);
    // Short rows are padded, as the preview renders them; cells past the last column are kept aside.
    rows.push(header.map((_, i) => cells[i] ?? ""));
    extra.push(cells.slice(header.length));
  }
  return extra.some((cells) => cells.length) ? { rows, aligns, extra } : { rows, aligns };
}

/** What was typed into a cell, as it can be stored: one line, pipes escaped. */
export const cleanCell = (text: string) => text.replace(/\s*\n\s*/g, " ").trim().replace(/(?<!\\)\|/g, "\\|");

/** Writes the table back as Markdown, with the columns padded to line up. */
export function serializeTable({ rows, aligns, extra }: TableModel): string {
  const widths = aligns.map((_, c) => Math.max(3, ...rows.map((r) => r[c].length)));
  const pad = (text: string, c: number) => {
    const space = widths[c] - text.length;
    if (aligns[c] === "right") return " ".repeat(space) + text;
    if (aligns[c] === "center") return " ".repeat(Math.floor(space / 2)) + text + " ".repeat(Math.ceil(space / 2));
    return text + " ".repeat(space);
  };
  const line = (cells: string[], r: number) => `| ${[...cells.map(pad), ...(extra?.[r] ?? [])].join(" | ")} |`;
  const rule = aligns.map((a, c) => {
    const dashes = "-".repeat(widths[c] - (a === "center" ? 2 : a ? 1 : 0));
    return a === "center" ? `:${dashes}:` : a === "right" ? `${dashes}:` : a === "left" ? `:${dashes}` : dashes;
  });
  return [line(rows[0], 0), `| ${rule.join(" | ")} |`, ...rows.slice(1).map((cells, i) => line(cells, i + 1))].join("\n");
}

/** True when the table's source is already laid out the way `serializeTable` writes it. */
export function isAligned(source: string): boolean {
  const model = parseTable(source);
  return model !== null && serializeTable(model) === source;
}

/**
 * The table's source with one cell's text replaced and nothing else touched: the
 * spacing around the cell, the other cells and the other lines stay as written.
 * Null when the row's line has no such cell (a short row), so there is nothing to replace.
 */
export function replaceCell(source: string, row: number, column: number, text: string): string | null {
  const lines = source.split("\n");
  const at = row === 0 ? 0 : row + 1; // line 1 is the rule under the header
  const line = lines[at];
  const span = line === undefined ? undefined : cellSpans(line)[column];
  if (!span) return null;
  const [from, to] = span;
  const old = line.slice(from, to);
  let lead = /^\s*/.exec(old)![0];
  let trail = /\s*$/.exec(old)![0];
  if (old.trim() === "") {
    // An empty cell is all spacing: keep one space on each side that borders a pipe.
    lead = from > 0 ? " " : "";
    trail = to < line.length ? " " : "";
  }
  lines[at] = line.slice(0, from) + lead + text + trail + line.slice(to);
  return lines.join("\n");
}

/**
 * The table's source after its model changed in one cell: re-aligned if the source was
 * aligned, else with only that cell replaced.
 */
export function writeCell(source: string, model: TableModel, row: number, column: number): string {
  if (!isAligned(source)) {
    const text = replaceCell(source, row, column, model.rows[row][column]);
    // Guard: the result must read back as the model, or the document and the table on screen would part ways.
    if (text !== null && JSON.stringify(parseTable(text)) === JSON.stringify(model)) return text;
  }
  return serializeTable(model);
}

/** The part of `next` that differs from `prev`, as one replacement: [from, to) in `prev` and the text to put there. */
export function smallestChange(prev: string, next: string): { from: number; to: number; insert: string } {
  let start = 0;
  const max = Math.min(prev.length, next.length);
  while (start < max && prev[start] === next[start]) start++;
  let end = 0;
  while (end < max - start && prev[prev.length - 1 - end] === next[next.length - 1 - end]) end++;
  return { from: start, to: prev.length - end, insert: next.slice(start, next.length - end) };
}

export function addRow(model: TableModel, after: number): void {
  model.rows.splice(after + 1, 0, model.aligns.map(() => ""));
  model.extra?.splice(after + 1, 0, []);
}

export function addColumn(model: TableModel, after: number): void {
  model.rows.forEach((row) => row.splice(after + 1, 0, ""));
  model.aligns.splice(after + 1, 0, null);
}

/** Removes a body row; the header row and the last body row stay. */
export function removeRow(model: TableModel, row: number): boolean {
  if (row < 1 || model.rows.length <= 2) return false;
  model.rows.splice(row, 1);
  model.extra?.splice(row, 1);
  return true;
}

/** Removes a column; the last one stays. */
export function removeColumn(model: TableModel, column: number): boolean {
  if (model.aligns.length <= 1) return false;
  model.rows.forEach((row) => row.splice(column, 1));
  model.aligns.splice(column, 1);
  return true;
}
