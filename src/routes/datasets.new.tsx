import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  FileSpreadsheet,
  LayoutTemplate,
  Plus,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { readCsvFile } from "@/lib/csv";
import { makeColumn, makeDataset, rowsFromValues, TEMPLATES } from "@/lib/datasets";
import type { Column, Row } from "@/lib/quality";
import { cn } from "@/lib/utils";
import { useDatasets } from "@/store/datasets";

export const Route = createFileRoute("/datasets/new")({
  head: () => ({
    meta: [
      { title: "New dataset — DataCheck" },
      {
        name: "description",
        content: "Start a dataset from a CSV file, a template or a blank table.",
      },
      { property: "og:title", content: "New dataset — DataCheck" },
      {
        property: "og:description",
        content: "Start a dataset from a CSV file, a template or a blank table.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewDataset,
});

type Mode = "csv" | "template" | "blank";

const MODES: { key: Mode; label: string; hint: string; icon: typeof Upload }[] = [
  { key: "csv", label: "CSV file", hint: "Bring your own data", icon: FileSpreadsheet },
  { key: "template", label: "Template", hint: "Ready-made columns", icon: LayoutTemplate },
  { key: "blank", label: "Blank", hint: "Add columns yourself", icon: Square },
];

function NewDataset() {
  const { add } = useDatasets();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [mode, setMode] = useState<Mode>("blank");
  const [templateKey, setTemplateKey] = useState<string | null>(null);
  const [columns, setColumns] = useState<Column[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [fileInfo, setFileInfo] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  const reset = () => {
    setColumns([]);
    setRows([]);
    setTemplateKey(null);
    setFileInfo(null);
    setFileError(null);
    setErrors([]);
  };

  const chooseMode = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    reset();
  };

  const chooseTemplate = (key: string) => {
    const template = TEMPLATES.find((t) => t.key === key);
    if (!template) return;
    setTemplateKey(key);
    setColumns(template.columns.map((c) => makeColumn(c.name, c.required)));
    setRows([]);
    setErrors([]);
    if (name.trim() === "" || TEMPLATES.some((t) => t.datasetName === name)) {
      setName(template.datasetName);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const result = await readCsvFile(file);
    if (!result.ok) {
      setFileError(result.error);
      return;
    }
    const next = result.data.headers.map((h) => makeColumn(h));
    setColumns(next);
    setRows(rowsFromValues(next, result.data.rows));
    setFileError(null);
    setErrors([]);
    setFileInfo(
      `${file.name} — ${result.data.rows.length} ${result.data.rows.length === 1 ? "record" : "records"}, ${next.length} ${next.length === 1 ? "column" : "columns"}`,
    );
    if (name.trim() === "") setName(result.name);
  };

  const updateColumn = (id: string, patch: Partial<Column>) =>
    setColumns((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  const create = () => {
    const problems: string[] = [];
    if (name.trim() === "") problems.push("Give the dataset a name.");
    if (columns.length === 0) problems.push("Add at least one column.");
    if (columns.some((c) => c.name.trim() === "")) problems.push("Every column needs a name.");
    const names = columns.map((c) => c.name.trim().toLowerCase()).filter((n) => n !== "");
    if (new Set(names).size !== names.length) problems.push("Column names must be different.");
    setErrors(problems);
    if (problems.length > 0) return;

    const finalColumns = columns.map((c) => ({ ...c, name: c.name.trim() }));
    const finalRows = rows.map((row) => ({
      id: row.id,
      cells: Object.fromEntries(finalColumns.map((c) => [c.id, row.cells[c.id] ?? ""])),
    }));
    const dataset = makeDataset(name.trim(), finalColumns, finalRows);
    add(dataset);
    void navigate({ to: "/datasets/$id", params: { id: dataset.id } });
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">New dataset</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose a starting point, then set up the columns to check.
        </p>
      </div>

      <section className="space-y-5 rounded-xl border bg-card p-5 sm:p-6">
        <div className="space-y-1.5">
          <Label htmlFor="dataset-name">Dataset name</Label>
          <Input
            id="dataset-name"
            value={name}
            placeholder="e.g. Customer list"
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <fieldset>
          <legend className="text-sm font-medium">Start from</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {MODES.map((m) => (
              <button
                key={m.key}
                type="button"
                aria-pressed={mode === m.key}
                onClick={() => chooseMode(m.key)}
                className={cn(
                  "flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  mode === m.key
                    ? "border-primary bg-accent text-accent-foreground"
                    : "bg-card hover:bg-muted",
                )}
              >
                <m.icon className="size-5 shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{m.label}</span>
                  <span className="block text-xs text-muted-foreground">{m.hint}</span>
                </span>
              </button>
            ))}
          </div>
        </fieldset>

        {mode === "csv" && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" onClick={() => fileInput.current?.click()}>
                <Upload className="size-4" aria-hidden="true" />
                {fileInfo ? "Choose another file" : "Choose CSV file"}
              </Button>
              {fileInfo && <span className="text-sm text-muted-foreground">{fileInfo}</span>}
            </div>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              tabIndex={-1}
              aria-label="CSV file"
              onChange={(e) => {
                void onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {fileError && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {fileError}
              </p>
            )}
          </div>
        )}

        {mode === "template" && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Template">
            {TEMPLATES.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-pressed={templateKey === t.key}
                onClick={() => chooseTemplate(t.key)}
                className={cn(
                  "rounded-lg border px-3 py-2.5 text-left outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  templateKey === t.key
                    ? "border-primary bg-accent text-accent-foreground"
                    : "bg-card hover:bg-muted",
                )}
              >
                <span className="block text-sm font-medium">{t.label}</span>
                <span className="block text-xs text-muted-foreground">
                  {t.columns.length} columns
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="columns-heading" className="rounded-xl border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="columns-heading" className="text-base font-semibold">
              Columns
            </h2>
            <p className="text-sm text-muted-foreground">
              Required columns are flagged more strongly when empty. Duplicates are found by
              comparing the ticked columns.
            </p>
          </div>
        </div>

        {columns.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
            {mode === "csv"
              ? "Choose a CSV file to load its columns, or add columns yourself."
              : mode === "template"
                ? "Pick a template above, or add columns yourself."
                : "No columns yet. Add your first column."}
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {columns.map((column, index) => (
              <li
                key={column.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]"
              >
                <Input
                  value={column.name}
                  aria-label={`Column ${index + 1} name`}
                  placeholder={`Column ${index + 1}`}
                  onChange={(e) => updateColumn(column.id, { name: e.target.value })}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-destructive sm:order-last"
                  aria-label={`Remove column ${column.name || index + 1}`}
                  onClick={() => setColumns((list) => list.filter((c) => c.id !== column.id))}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={column.required}
                    onCheckedChange={(v) => updateColumn(column.id, { required: v === true })}
                  />
                  Required
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={column.dedupe}
                    onCheckedChange={(v) => updateColumn(column.id, { dedupe: v === true })}
                  />
                  Use for duplicates
                </label>
              </li>
            ))}
          </ul>
        )}

        <Button
          variant="outline"
          className="mt-3"
          onClick={() => setColumns((list) => [...list, makeColumn("")])}
        >
          <Plus className="size-4" aria-hidden="true" />
          Add column
        </Button>
      </section>

      {errors.length > 0 && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive"
        >
          <ul className="list-inside list-disc space-y-0.5">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" asChild>
          <Link to="/datasets">Cancel</Link>
        </Button>
        <Button onClick={create}>Create dataset</Button>
      </div>
    </div>
  );
}
