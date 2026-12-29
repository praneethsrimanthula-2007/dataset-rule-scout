import type { ParsedCsv } from "./csv";
import type { Column, Dataset, Row } from "./quality";

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function makeColumn(name: string, required = false): Column {
  return { id: newId(), name, required, dedupe: true };
}

export function makeDataset(name: string, columns: Column[], rows: Row[]): Dataset {
  const now = Date.now();
  return { id: newId(), name, columns, rows, textMissing: true, createdAt: now, updatedAt: now };
}

export function rowsFromValues(columns: Column[], values: string[][]): Row[] {
  return values.map((line) => {
    const cells: Record<string, string> = {};
    columns.forEach((column, i) => {
      cells[column.id] = line[i] ?? "";
    });
    return { id: newId(), cells };
  });
}

export function datasetFromCsv(name: string, data: ParsedCsv): Dataset {
  const columns = data.headers.map((h) => makeColumn(h));
  return makeDataset(name, columns, rowsFromValues(columns, data.rows));
}

export const SAMPLE_ROWS: string[][] = [
  ["Asha", "asha@x.com", "Nellore"],
  ["Ravi", "ravi@x.com", ""],
  ["Asha", "asha@x.com", "Nellore"],
  ["Meena", "", "Guntur"],
  ["RAVI", "RAVI@X.COM", ""],
  ["Kiran", "kiran@x.com", "Tirupati"],
];

export function sampleDataset(): Dataset {
  const columns = [makeColumn("Name", true), makeColumn("Email", true), makeColumn("City")];
  return makeDataset("Sample data", columns, rowsFromValues(columns, SAMPLE_ROWS));
}

export type Template = {
  key: string;
  label: string;
  datasetName: string;
  columns: { name: string; required: boolean }[];
};

export const TEMPLATES: Template[] = [
  {
    key: "customer",
    label: "Customer",
    datasetName: "Customers",
    columns: [
      { name: "Name", required: true },
      { name: "Email", required: true },
      { name: "Phone", required: false },
      { name: "City", required: false },
    ],
  },
  {
    key: "student",
    label: "Student",
    datasetName: "Students",
    columns: [
      { name: "Student ID", required: true },
      { name: "Name", required: true },
      { name: "Class", required: false },
      { name: "Email", required: false },
    ],
  },
  {
    key: "employee",
    label: "Employee",
    datasetName: "Employees",
    columns: [
      { name: "Employee ID", required: true },
      { name: "Name", required: true },
      { name: "Department", required: false },
      { name: "Email", required: true },
    ],
  },
  {
    key: "inventory",
    label: "Inventory",
    datasetName: "Inventory",
    columns: [
      { name: "SKU", required: true },
      { name: "Item name", required: true },
      { name: "Category", required: false },
      { name: "Quantity", required: false },
      { name: "Unit price", required: false },
    ],
  },
];
