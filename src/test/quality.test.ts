import { describe, expect, it } from "vitest";

import { parseCsv, toCsv } from "@/lib/csv";
import { analyze, isMissing, type Column, type Row } from "@/lib/quality";

const col = (id: string, required = false, dedupe = true): Column => ({
  id,
  name: id,
  required,
  dedupe,
});

function build(columns: Column[], values: string[][], textMissing = true) {
  const rows: Row[] = values.map((line, i) => ({
    id: `r${i + 1}`,
    cells: Object.fromEntries(columns.map((c, j) => [c.id, line[j] ?? ""])),
  }));
  return { columns, rows, textMissing };
}

const SAMPLE = [
  ["Asha", "asha@x.com", "Nellore"],
  ["Ravi", "ravi@x.com", ""],
  ["Asha", "asha@x.com", "Nellore"],
  ["Meena", "", "Guntur"],
  ["RAVI", "RAVI@X.COM", ""],
  ["Kiran", "kiran@x.com", "Tirupati"],
];
const sampleColumns = [col("Name", true), col("Email", true), col("City")];

describe("missing values", () => {
  it("treats empty and whitespace-only values as missing", () => {
    expect(isMissing("", true)).toBe(true);
    expect(isMissing("   ", false)).toBe(true);
  });

  it('treats "N/A", "null" and "-" as missing only while the toggle is on', () => {
    for (const value of ["N/A", "n/a", "null", " - "]) {
      expect(isMissing(value, true)).toBe(true);
      expect(isMissing(value, false)).toBe(false);
    }
  });

  it("keeps 0 and false as valid values", () => {
    expect(isMissing("0", true)).toBe(false);
    expect(isMissing("false", true)).toBe(false);
  });

  it("counts missing required cells separately", () => {
    const a = analyze(build(sampleColumns, SAMPLE));
    expect(a.missingCells).toBe(3);
    expect(a.missingRequiredCells).toBe(1);
  });
});

describe("sample data", () => {
  it("gives 6 records, 3 missing cells, 2 duplicates and 33% clean rows", () => {
    const a = analyze(build(sampleColumns, SAMPLE));
    expect(a.records).toBe(6);
    expect(a.missingCells).toBe(3);
    expect(a.duplicates).toBe(2);
    expect(a.cleanPercent).toBe(33);
  });
});

describe("duplicates", () => {
  it("ignores case and extra spaces, and keeps the first occurrence as the original", () => {
    const a = analyze(
      build(
        [col("a"), col("b")],
        [
          ["Asha  Rao", "X"],
          ["  asha rao ", "x"],
        ],
      ),
    );
    expect(a.rows.get("r1")?.duplicateOf).toBeNull();
    expect(a.rows.get("r2")?.duplicateOf).toBe("r1");
  });

  it("counts only the extra copies", () => {
    const a = analyze(build([col("a")], [["x"], ["x"], ["x"], ["y"]]));
    expect(a.duplicates).toBe(2);
  });

  it("never matches rows whose compared columns are all blank", () => {
    const a = analyze(
      build(
        [col("a"), col("b")],
        [
          ["", ""],
          ["", " "],
          ["N/A", "-"],
        ],
      ),
    );
    expect(a.duplicates).toBe(0);
  });

  it("compares only the selected columns", () => {
    const columns = [col("name", false, false), col("email", false, true)];
    const a = analyze(
      build(columns, [
        ["Asha", "a@x.com"],
        ["Someone else", "A@X.COM"],
      ]),
    );
    expect(a.duplicates).toBe(1);
  });

  it("compares all columns when none is selected", () => {
    const columns = [col("name", false, false), col("email", false, false)];
    const a = analyze(
      build(columns, [
        ["Asha", "a@x.com"],
        ["Other", "a@x.com"],
        ["asha", "A@x.com"],
      ]),
    );
    expect(a.duplicates).toBe(1);
  });

  it('skips rows marked "Not a duplicate"', () => {
    const data = build([col("a")], [["x"], ["x"]]);
    const second = data.rows[1];
    if (second) second.notDuplicate = true;
    expect(analyze(data).duplicates).toBe(0);
  });
});

describe("clean rows", () => {
  it("excludes rows with missing cells and extra copies", () => {
    const a = analyze(
      build(
        [col("a"), col("b")],
        [
          ["1", "2"],
          ["1", "2"],
          ["3", ""],
          ["4", "5"],
        ],
      ),
    );
    expect(a.cleanRows).toBe(2);
    expect(a.cleanPercent).toBe(50);
  });

  it("has no percentage when there are no records", () => {
    expect(analyze(build([col("a")], [])).cleanPercent).toBeNull();
  });
});

describe("csv", () => {
  it("reads quoted fields and round-trips them", () => {
    const parsed = parseCsv('Name,Note\r\n"Rao, Asha","said ""hi"""\r\n\r\nRavi,\r\n');
    expect(parsed).toEqual({
      ok: true,
      data: {
        headers: ["Name", "Note"],
        rows: [
          ["Rao, Asha", 'said "hi"'],
          ["Ravi", ""],
        ],
      },
    });
    if (parsed.ok) {
      expect(parseCsv(toCsv(parsed.data.headers, parsed.data.rows))).toEqual(parsed);
    }
  });

  it("rejects empty files", () => {
    expect(parseCsv("  \n ").ok).toBe(false);
  });
});
