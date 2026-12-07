import { describe, expect, it } from "vitest";
import { dirOf, intoDocuments, isInside, isMarkdownPath, joinPath, reroot, samePath, withMarkdownExt } from "../src/lib/paths";
import { findHeadings } from "../src/lib/sidebar/headings";
import { countWords } from "../src/lib/stores/document";

describe("paths", () => {
  it("joins and resolves on Windows and macOS paths", () => {
    expect(joinPath("C:\\notes\\work", "..\\assets\\a.png")).toBe("C:\\notes\\assets\\a.png");
    expect(joinPath("/Users/me/notes", "./sub/b.md")).toBe("/Users/me/notes/sub/b.md");
  });
  it("finds the folder of a file", () => {
    expect(dirOf("C:\\notes\\a.md")).toBe("C:\\notes");
    expect(dirOf(null)).toBeNull();
  });
  it("compares paths without case or slash direction", () => {
    expect(samePath("C:\\Notes\\A.md", "c:/notes/a.md")).toBe(true);
    expect(isInside("C:\\notes\\sub\\a.md", "c:/notes")).toBe(true);
    expect(isInside("C:\\notes-old\\a.md", "C:\\notes")).toBe(false);
  });
  it("moves a path under a renamed folder", () => {
    expect(reroot("C:\\a\\old\\x.md", "C:\\a\\old", "C:\\a\\new")).toBe("C:\\a\\new\\x.md");
  });
  it("recognizes and completes Markdown names", () => {
    expect(isMarkdownPath("Read Me.MARKDOWN")).toBe(true);
    expect(isMarkdownPath("a.txt")).toBe(false);
    expect(withMarkdownExt("ideas")).toBe("ideas.md");
    expect(withMarkdownExt("ideas.txt")).toBe("ideas.txt");
  });
});

describe("iOS paths after the app's folder moves", () => {
  const now = "/private/var/mobile/Containers/Data/Application/NEW/Documents";
  it("moves a note from an earlier Documents folder into today's", () => {
    expect(intoDocuments("/private/var/mobile/Containers/Data/Application/OLD/Documents/Notes/a.md", now)).toBe(`${now}/Notes/a.md`);
  });
  it("reads a note from the Files app by Marklet's own spelling of the path", () => {
    expect(intoDocuments("/var/mobile/Containers/Data/Application/NEW/Documents/d.md", now)).toBe(`${now}/d.md`);
    expect(isInside("/var/mobile/Containers/Data/Application/NEW/Documents/d.md", now)).toBe(true);
  });
  it("leaves a folder that is merely called Documents alone", () => {
    const other = "/private/var/mobile/Containers/Shared/AppGroup/X/File Provider Storage/Documents/f.md";
    expect(intoDocuments(other, now)).toBe(other);
  });
  it("leaves iCloud Drive paths alone", () => {
    const cloud = "/private/var/mobile/Library/Mobile Documents/com~apple~CloudDocs/e.md";
    expect(intoDocuments(cloud, now)).toBe(cloud);
  });
  it("leaves paths already in today's folder, and anything else, alone", () => {
    expect(intoDocuments(`${now}/b.md`, now)).toBe(`${now}/b.md`);
    expect(intoDocuments("C:\\Notes\\c.md", now)).toBe("C:\\Notes\\c.md");
  });
});

describe("outline headings", () => {
  it("reads ATX and setext headings and skips code fences", () => {
    const source = ["# One", "", "```", "# not a heading", "```", "Two", "---", "### **Three** `x`"].join("\n");
    expect(findHeadings(source)).toEqual([
      { level: 1, text: "One", line: 0 },
      { level: 2, text: "Two", line: 5 },
      { level: 3, text: "Three x", line: 7 },
    ]);
  });
});

describe("word count", () => {
  it("counts words, not symbols", () => {
    expect(countWords("Hello, world! It's 2 words-ish — ok?")).toBe(6);
    expect(countWords("")).toBe(0);
  });
});

import { addColumn, addRow, cleanCell, isAligned, parseTable, removeColumn, removeRow, replaceCell, serializeTable, smallestChange, writeCell } from "../src/lib/editor/tableModel";

describe("tables edited in the Rich view", () => {
  const source = ["| Name | Qty |", "| :-- | --: |", "| **Tea** | 2 |", "| a \\| b | 10"].join("\n");

  it("reads rows, alignment and escaped pipes", () => {
    expect(parseTable(source)).toEqual({ rows: [["Name", "Qty"], ["**Tea**", "2"], ["a \\| b", "10"]], aligns: ["left", "right"] });
  });
  it("rejects text that is not a table", () => {
    expect(parseTable("| a | b |\n| nope |")).toBeNull();
    expect(parseTable("just text")).toBeNull();
  });
  it("writes aligned Markdown that reads back the same", () => {
    const model = parseTable(source)!;
    const text = serializeTable(model);
    expect(text).toBe(["| Name    | Qty |", "| :------ | --: |", "| **Tea** |   2 |", "| a \\| b  |  10 |"].join("\n"));
    expect(parseTable(text)).toEqual(model);
  });
  it("keeps cells beyond the last column instead of dropping them", () => {
    const wide = "| a | b |\n| - | - |\n| 1 | 2 | three | four |\n| 5 | 6 |";
    const model = parseTable(wide)!;
    expect(model.rows).toEqual([["a", "b"], ["1", "2"], ["5", "6"]]);
    expect(model.extra).toEqual([[], ["three", "four"], []]);
    expect(serializeTable(model)).toBe("| a   | b   |\n| --- | --- |\n| 1   | 2   | three | four |\n| 5   | 6   |");
    addRow(model, 0);
    removeRow(model, 3);
    addColumn(model, 0);
    expect(serializeTable(model)).toBe("| a   |     | b   |\n| --- | --- | --- |\n|     |     |     |\n| 1   |     | 2   | three | four |");
    // Typing in a cell of such a table changes that cell alone.
    const typed = parseTable(wide)!;
    typed.rows[1][1] = "22";
    expect(writeCell(wide, typed, 1, 1)).toBe("| a | b |\n| - | - |\n| 1 | 22 | three | four |\n| 5 | 6 |");
  });
  it("changes only the edited cell of a table laid out by hand", () => {
    const hand = "Name|Qty\n:--|--:\n**Tea**   |2\n  a \\| b |  10  |";
    expect(isAligned(hand)).toBe(false);
    expect(replaceCell(hand, 1, 0, "Coffee")).toBe("Name|Qty\n:--|--:\nCoffee   |2\n  a \\| b |  10  |");
    expect(replaceCell(hand, 2, 1, "7")).toBe("Name|Qty\n:--|--:\n**Tea**   |2\n  a \\| b |  7  |");
    expect(replaceCell(hand, 0, 1, "Count")).toBe("Name|Count\n:--|--:\n**Tea**   |2\n  a \\| b |  10  |");
    // An emptied cell and a filled empty cell.
    expect(replaceCell("| a | b |\n|---|---|\n| 1 | 2 |", 1, 0, "")).toBe("| a | b |\n|---|---|\n|  | 2 |");
    expect(replaceCell("| a | b |\n|---|---|\n|| 2 |", 1, 0, "x")).toBe("| a | b |\n|---|---|\n| x | 2 |");
    // A short row has no such cell: the table is lined up instead, and nothing is lost.
    const short = "| a | b |\n|---|---|\n| 1 |";
    expect(replaceCell(short, 1, 1, "x")).toBeNull();
    const model = parseTable(short)!;
    model.rows[1][1] = "x";
    expect(writeCell(short, model, 1, 1)).toBe("| a   | b   |\n| --- | --- |\n| 1   | x   |");
  });
  it("keeps a lined-up table lined up, touching only what moved", () => {
    const aligned = "| a   | b   |\n| --- | --- |\n| one | 2   |\n| x   | y   |";
    expect(isAligned(aligned)).toBe(true);
    const model = parseTable(aligned)!;
    model.rows[1][1] = "20";
    const next = writeCell(aligned, model, 1, 1);
    expect(next).toBe("| a   | b   |\n| --- | --- |\n| one | 20  |\n| x   | y   |");
    const change = smallestChange(aligned, next);
    expect(aligned.slice(0, change.from) + change.insert + aligned.slice(change.to)).toBe(next);
    expect(change.to - change.from + change.insert.length).toBeLessThanOrEqual(3);
    expect(smallestChange("abc", "abc")).toEqual({ from: 3, to: 3, insert: "" });
    expect(smallestChange("aa", "aaa")).toEqual({ from: 2, to: 2, insert: "a" });
    expect(smallestChange("aaa", "aa")).toEqual({ from: 2, to: 3, insert: "" });
  });
  it("reads back whatever a cell edit writes", () => {
    const sources = ["Name|Qty\n:--|--:\n**Tea**   |2\n  a \\| b |  10  |", "| a | b |\n|---|:-:|\n| 1 | 2 | 3 |\n|  |  |", "a | b\n- | -\n1 | 2"];
    for (const src of sources) {
      parseTable(src)!.rows.forEach((cells, r) =>
        cells.forEach((_, c) => {
          for (const text of ["", "x", "long \\| text here"]) {
            const model = parseTable(src)!;
            model.rows[r][c] = text;
            expect(parseTable(writeCell(src, model, r, c))).toEqual(model);
          }
        }),
      );
    }
  });
  it("adds and removes rows and columns, keeping the header and one of each", () => {
    const model = parseTable("| a |\n| - |\n| 1 |")!;
    addRow(model, 1);
    addColumn(model, 0);
    expect(serializeTable(model)).toBe("| a   |     |\n| --- | --- |\n| 1   |     |\n|     |     |");
    expect(removeRow(model, 0)).toBe(false);
    expect(removeRow(model, 2)).toBe(true);
    expect(removeRow(model, 1)).toBe(false);
    expect(removeColumn(model, 1)).toBe(true);
    expect(removeColumn(model, 0)).toBe(false);
  });
  it("keeps a typed cell on one line with its pipes escaped", () => {
    expect(cleanCell("  a | b\n c \\| d ")).toBe("a \\| b c \\| d");
  });
});

import { fuzzyFilter, fuzzyMatch } from "../src/lib/fuzzy";

describe("fuzzy matching for the command palette", () => {
  it("matches letters in order, ignoring case and spaces", () => {
    expect(fuzzyMatch("rdm", "Roadmap.md")?.positions).toEqual([0, 3, 4]);
    expect(fuzzyMatch("zoom in", "View: Zoom In")).not.toBeNull();
    expect(fuzzyMatch("xyz", "Roadmap.md")).toBeNull();
    expect(fuzzyMatch("", "anything")).toEqual({ score: 0, positions: [] });
  });
  it("marks a plain substring as one run", () => {
    expect(fuzzyMatch("dark", "Theme: Dark")?.positions).toEqual([7, 8, 9, 10]);
  });
  it("ranks whole-word and early matches first, and keeps order on ties", () => {
    const names = ["Meeting notes.md", "Notes.md", "Keynote outline.md", "Ideas.md"];
    expect(fuzzyFilter("notes", names, (n) => n).map((r) => r.item)).toEqual(["Notes.md", "Meeting notes.md"]);
    expect(fuzzyFilter("note", names, (n) => n).map((r) => r.item)).toEqual(["Notes.md", "Meeting notes.md", "Keynote outline.md"]);
    expect(fuzzyFilter("", names, (n) => n).map((r) => r.item)).toEqual(names);
  });
});
