export type Column = {
  id: string;
  name: string;
  required: boolean;
  /** Use this column when looking for duplicates. If no column is selected, all are used. */
  dedupe: boolean;
};

export type Row = {
  id: string;
  cells: Record<string, string>;
  /** The user reviewed this row and said it is not a duplicate. */
  notDuplicate?: boolean;
};

export type Dataset = {
  id: string;
  name: string;
  columns: Column[];
  rows: Row[];
  /** Treat the text values "N/A", "null" and "-" as missing. */
  textMissing: boolean;
  createdAt: number;
  updatedAt: number;
};

export const TEXT_MISSING_VALUES = ["N/A", "null", "-"] as const;
const TEXT_MISSING = new Set(TEXT_MISSING_VALUES.map((v) => v.toLowerCase()));

/** Empty and whitespace-only values are always missing. 0 and false are valid. */
export function isMissing(value: string | null | undefined, textMissing: boolean): boolean {
  if (value === null || value === undefined) return true;
  const trimmed = String(value).trim();
  if (trimmed === "") return true;
  return textMissing && TEXT_MISSING.has(trimmed.toLowerCase());
}

/** Value used for duplicate comparison: case and extra spaces are ignored, missing is blank. */
export function normalizeValue(value: string | null | undefined, textMissing: boolean): string {
  if (isMissing(value, textMissing)) return "";
  return String(value).trim().replace(/\s+/g, " ").toLowerCase();
}

export type RowAnalysis = {
  /** 1-based position of the row in the dataset. */
  position: number;
  /** Ids of the columns whose cell is missing. */
  missing: string[];
  missingRequired: string[];
  /** Id of the first matching row when this row is an extra copy. */
  duplicateOf: string | null;
  clean: boolean;
};

export type Analysis = {
  records: number;
  missingCells: number;
  missingRequiredCells: number;
  rowsWithMissing: number;
  duplicates: number;
  cleanRows: number;
  /** Whole percent of clean rows, or null when there are no records. */
  cleanPercent: number | null;
  rows: Map<string, RowAnalysis>;
  /** Ids of the columns compared for duplicates. */
  dedupeColumnIds: string[];
};

export function analyze(dataset: Pick<Dataset, "columns" | "rows" | "textMissing">): Analysis {
  const { columns, rows, textMissing } = dataset;
  const selected = columns.filter((c) => c.dedupe);
  const dedupeColumns = selected.length > 0 ? selected : columns;

  const firstSeen = new Map<string, string>();
  const result = new Map<string, RowAnalysis>();
  let missingCells = 0;
  let missingRequiredCells = 0;
  let rowsWithMissing = 0;
  let duplicates = 0;
  let cleanRows = 0;

  rows.forEach((row, index) => {
    const missing: string[] = [];
    const missingRequired: string[] = [];
    for (const column of columns) {
      if (isMissing(row.cells[column.id], textMissing)) {
        missing.push(column.id);
        if (column.required) missingRequired.push(column.id);
      }
    }

    let duplicateOf: string | null = null;
    if (!row.notDuplicate && dedupeColumns.length > 0) {
      const values = dedupeColumns.map((c) => normalizeValue(row.cells[c.id], textMissing));
      // A row whose compared columns are all blank never matches anything.
      if (values.some((v) => v !== "")) {
        const key = JSON.stringify(values);
        const original = firstSeen.get(key);
        if (original === undefined) firstSeen.set(key, row.id);
        else duplicateOf = original;
      }
    }

    const clean = missing.length === 0 && duplicateOf === null;
    missingCells += missing.length;
    missingRequiredCells += missingRequired.length;
    if (missing.length > 0) rowsWithMissing += 1;
    if (duplicateOf !== null) duplicates += 1;
    if (clean) cleanRows += 1;

    result.set(row.id, { position: index + 1, missing, missingRequired, duplicateOf, clean });
  });

  return {
    records: rows.length,
    missingCells,
    missingRequiredCells,
    rowsWithMissing,
    duplicates,
    cleanRows,
    cleanPercent: rows.length === 0 ? null : Math.round((cleanRows / rows.length) * 100),
    rows: result,
    dedupeColumnIds: dedupeColumns.map((c) => c.id),
  };
}
