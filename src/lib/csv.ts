export type ParsedCsv = { headers: string[]; rows: string[][] };
export type CsvResult = { ok: true; data: ParsedCsv } | { ok: false; error: string };

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  let best = ",";
  let bestCount = 0;
  for (const candidate of [",", ";", "\t"]) {
    const count = firstLine.split(candidate).length - 1;
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

export function parseCsv(input: string): CsvResult {
  const text = input.replace(/^\uFEFF/, "");
  if (text.trim() === "") return { ok: false, error: "This file is empty." };
  if (text.includes("\u0000")) {
    return { ok: false, error: "This doesn't look like a CSV file. Please choose a .csv file." };
  }

  const delimiter = detectDelimiter(text);
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field === "") {
      inQuotes = true;
    } else if (ch === delimiter) {
      record.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      record.push(field);
      records.push(record);
      record = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (inQuotes) {
    return { ok: false, error: "This CSV has an unclosed quote, so it can't be read." };
  }
  if (field !== "" || record.length > 0) {
    record.push(field);
    records.push(record);
  }

  // Drop completely empty lines.
  const lines = records.filter((r) => r.some((v) => v.trim() !== ""));
  const headerLine = lines[0];
  if (!headerLine) return { ok: false, error: "This file is empty." };

  const width = lines.reduce((max, r) => Math.max(max, r.length), 0);
  const used = new Set<string>();
  const headers: string[] = [];
  for (let i = 0; i < width; i++) {
    const base = (headerLine[i] ?? "").trim() || `Column ${i + 1}`;
    let name = base;
    let n = 2;
    while (used.has(name.toLowerCase())) name = `${base} ${n++}`;
    used.add(name.toLowerCase());
    headers.push(name);
  }

  const rows = lines.slice(1).map((r) => headers.map((_, i) => r[i] ?? ""));
  return { ok: true, data: { headers, rows } };
}

function escapeField(value: string): string {
  return /[",\n\r]/.test(value) || value !== value.trim()
    ? `"${value.replace(/"/g, '""')}"`
    : value;
}

export function toCsv(headers: string[], rows: string[][]): string {
  return [headers, ...rows].map((r) => r.map(escapeField).join(",")).join("\r\n") + "\r\n";
}

const MAX_BYTES = 4 * 1024 * 1024;

export type CsvFileResult =
  { ok: true; name: string; data: ParsedCsv } | { ok: false; error: string };

export async function readCsvFile(file: File): Promise<CsvFileResult> {
  const lower = file.name.toLowerCase();
  const looksLikeCsv = lower.endsWith(".csv") || lower.endsWith(".tsv") || file.type === "text/csv";
  if (!looksLikeCsv) {
    return { ok: false, error: `"${file.name}" isn't a CSV file. Please choose a .csv file.` };
  }
  if (file.size > MAX_BYTES) {
    return { ok: false, error: `"${file.name}" is too large. Files up to 4 MB are supported.` };
  }
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { ok: false, error: `"${file.name}" couldn't be read. Please try again.` };
  }
  const parsed = parseCsv(text);
  if (!parsed.ok) return parsed;
  const name = file.name.replace(/\.[^.]+$/, "").trim() || "Imported dataset";
  return { ok: true, name, data: parsed.data };
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
