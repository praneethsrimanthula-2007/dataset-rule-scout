import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Pencil,
  Plus,
  Rows3,
  Search,
  Settings2,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { RecordPanel } from "@/components/record-panel";
import { CleanBadge, DuplicateBadge, MissingBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { downloadCsv, toCsv } from "@/lib/csv";
import { newId } from "@/lib/datasets";
import { analyze, type Column, type Dataset } from "@/lib/quality";
import { cn } from "@/lib/utils";
import { useDatasets } from "@/store/datasets";

type Filter = "all" | "missing" | "duplicates" | "clean";
type WorkspaceSearch = { filter?: Exclude<Filter, "all">; q?: string };

export const Route = createFileRoute("/datasets/$id")({
  validateSearch: (search: Record<string, unknown>): WorkspaceSearch => {
    const filter = search["filter"];
    const raw = search["q"];
    const q = typeof raw === "string" ? raw : typeof raw === "number" ? String(raw) : "";
    return {
      ...(filter === "missing" || filter === "duplicates" || filter === "clean" ? { filter } : {}),
      ...(q !== "" ? { q } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Workspace — DataCheck" },
      {
        name: "description",
        content: "Review a dataset: missing cells, duplicate records and clean rows.",
      },
      { property: "og:title", content: "Workspace — DataCheck" },
      {
        property: "og:description",
        content: "Review a dataset: missing cells, duplicate records and clean rows.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: WorkspacePage,
});

function WorkspacePage() {
  const { id } = Route.useParams();
  const { ready, get } = useDatasets();
  const dataset = get(id);

  if (!ready) {
    return (
      <div className="space-y-4 px-4 py-6 sm:px-6">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (!dataset) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-xl font-semibold">Dataset not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          It may have been deleted, or it was created in a different browser.
        </p>
        <Button className="mt-5" asChild>
          <Link to="/datasets">Back to datasets</Link>
        </Button>
      </div>
    );
  }
  return <Workspace key={dataset.id} dataset={dataset} />;
}

function Workspace({ dataset }: { dataset: Dataset }) {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { mutate, undo, undoCount } = useDatasets();
  const [openRowId, setOpenRowId] = useState<string | null>(null);

  const filter: Filter = search.filter ?? "all";
  const q = search.q ?? "";
  const id = dataset.id;
  const analysis = useMemo(() => analyze(dataset), [dataset]);
  const canUndo = undoCount(id) > 0;

  const setView = (nextFilter: Filter, nextQ: string) =>
    void navigate({
      to: ".",
      search: {
        ...(nextFilter !== "all" ? { filter: nextFilter } : {}),
        ...(nextQ !== "" ? { q: nextQ } : {}),
      },
      replace: true,
    });

  const doUndo = useCallback(() => {
    if (undo(id)) toast("Last change undone");
  }, [undo, id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== "z") return;
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      e.preventDefault();
      doUndo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doUndo]);

  const undoAction = { label: "Undo", onClick: () => void undo(id) };

  const changeCell = (rowId: string, columnId: string, value: string, editKey: string) =>
    mutate(
      id,
      (d) => ({
        ...d,
        rows: d.rows.map((r) =>
          r.id === rowId ? { ...r, cells: { ...r.cells, [columnId]: value } } : r,
        ),
      }),
      editKey,
    );

  const deleteRow = (rowId: string) => {
    const position = analysis.rows.get(rowId)?.position;
    mutate(id, (d) => ({ ...d, rows: d.rows.filter((r) => r.id !== rowId) }));
    if (openRowId === rowId) setOpenRowId(null);
    toast(`Record #${position ?? ""} deleted`, { action: undoAction });
  };

  const addRow = () => {
    const rowId = newId();
    mutate(id, (d) => ({
      ...d,
      rows: [...d.rows, { id: rowId, cells: Object.fromEntries(d.columns.map((c) => [c.id, ""])) }],
    }));
    setOpenRowId(rowId);
  };

  const markNotDuplicate = (rowId: string) => {
    mutate(id, (d) => ({
      ...d,
      rows: d.rows.map((r) => (r.id === rowId ? { ...r, notDuplicate: true } : r)),
    }));
    toast("Marked as not a duplicate", { action: undoAction });
  };

  const clearMark = (rowId: string) =>
    mutate(id, (d) => ({
      ...d,
      rows: d.rows.map((r) => (r.id === rowId ? { id: r.id, cells: r.cells } : r)),
    }));

  const updateColumn = (columnId: string, patch: Partial<Pick<Column, "required" | "dedupe">>) =>
    mutate(id, (d) => ({
      ...d,
      columns: d.columns.map((c) => (c.id === columnId ? { ...c, ...patch } : c)),
    }));

  const exportCsv = () => {
    const csv = toCsv(
      dataset.columns.map((c) => c.name),
      dataset.rows.map((r) => dataset.columns.map((c) => r.cells[c.id] ?? "")),
    );
    const safeName = dataset.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "dataset";
    downloadCsv(`${safeName}.csv`, csv);
  };

  const needle = q.trim().toLowerCase();
  const visibleRows = dataset.rows.filter((row) => {
    const info = analysis.rows.get(row.id);
    if (!info) return false;
    if (filter === "missing" && info.missing.length === 0) return false;
    if (filter === "duplicates" && info.duplicateOf === null) return false;
    if (filter === "clean" && !info.clean) return false;
    if (needle === "") return true;
    return dataset.columns.some((c) => (row.cells[c.id] ?? "").toLowerCase().includes(needle));
  });

  const allClean = analysis.records > 0 && analysis.missingCells === 0 && analysis.duplicates === 0;

  const tabs: { key: Filter; label: string; count: number }[] = [
    { key: "all", label: "All", count: analysis.records },
    { key: "missing", label: "Missing", count: analysis.rowsWithMissing },
    { key: "duplicates", label: "Duplicates", count: analysis.duplicates },
  ];

  return (
    <div className="space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Workspace
          </p>
          <h1 className="truncate text-2xl font-semibold tracking-tight">{dataset.name}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={doUndo} disabled={!canUndo}>
            <Undo2 className="size-4" aria-hidden="true" />
            Undo
          </Button>
          <RulesPopover
            dataset={dataset}
            onToggleText={(value) => mutate(id, (d) => ({ ...d, textMissing: value }))}
            onUpdateColumn={updateColumn}
          />
          <Button variant="outline" onClick={exportCsv}>
            <Download className="size-4" aria-hidden="true" />
            Export CSV
          </Button>
          <Button onClick={addRow} disabled={dataset.columns.length === 0}>
            <Plus className="size-4" aria-hidden="true" />
            Add record
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <CountCard
          label="Records"
          value={String(analysis.records)}
          hint="Show all records"
          icon={<Rows3 className="size-4" aria-hidden="true" />}
          tone="neutral"
          active={filter === "all"}
          onClick={() => setView("all", q)}
        />
        <CountCard
          label="Missing cells"
          value={String(analysis.missingCells)}
          hint={
            analysis.missingRequiredCells > 0
              ? `${analysis.missingRequiredCells} in required columns`
              : `In ${analysis.rowsWithMissing} ${analysis.rowsWithMissing === 1 ? "record" : "records"}`
          }
          icon={<AlertTriangle className="size-4" aria-hidden="true" />}
          tone="missing"
          active={filter === "missing"}
          onClick={() => setView("missing", q)}
        />
        <CountCard
          label="Duplicate records"
          value={String(analysis.duplicates)}
          hint="Extra copies only"
          icon={<Copy className="size-4" aria-hidden="true" />}
          tone="duplicate"
          active={filter === "duplicates"}
          onClick={() => setView("duplicates", q)}
        />
        <CountCard
          label="Clean rows"
          value={analysis.cleanPercent === null ? "—" : `${analysis.cleanPercent}%`}
          hint={`${analysis.cleanRows} of ${analysis.records} records`}
          icon={<CheckCircle2 className="size-4" aria-hidden="true" />}
          tone="clean"
          active={filter === "clean"}
          onClick={() => setView("clean", q)}
        />
      </div>

      {allClean && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-clean-border bg-clean px-4 py-3 text-sm font-medium text-clean-foreground"
        >
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          All clean — no missing values and no duplicates in this dataset.
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Filter records"
            className="inline-flex rounded-lg border bg-card p-1"
          >
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                aria-pressed={filter === tab.key}
                onClick={() => setView(tab.key, q)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  filter === tab.key
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {tab.label}
                <span className="ml-1.5 tabular-nums opacity-80">{tab.count}</span>
              </button>
            ))}
          </div>
          {filter === "clean" && (
            <CleanBadge className="py-1">
              Clean rows only
              <button
                type="button"
                aria-label="Clear clean rows filter"
                className="ml-0.5 rounded-sm outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => setView("all", q)}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </CleanBadge>
          )}
        </div>
        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={q}
            aria-label="Search records"
            placeholder="Search records"
            className="bg-card pl-8"
            onChange={(e) => setView(filter, e.target.value)}
          />
        </div>
      </div>

      {dataset.rows.length === 0 ? (
        <EmptyState
          title="No records yet"
          text={
            dataset.columns.length === 0
              ? "This dataset has no columns, so records can't be added."
              : "Add your first record to start checking this dataset."
          }
        >
          {dataset.columns.length > 0 && (
            <Button onClick={addRow}>
              <Plus className="size-4" aria-hidden="true" />
              Add record
            </Button>
          )}
        </EmptyState>
      ) : visibleRows.length === 0 ? (
        <EmptyState
          tone={needle === "" && filter !== "clean" && filter !== "all" ? "clean" : "neutral"}
          title={
            needle !== ""
              ? `No records match "${q.trim()}"`
              : filter === "missing"
                ? "No missing values"
                : filter === "duplicates"
                  ? "No duplicates"
                  : "No clean rows yet"
          }
          text={
            needle !== ""
              ? "Try a different search, or clear it to see every record."
              : filter === "missing"
                ? "Every cell in this dataset has a value."
                : filter === "duplicates"
                  ? "Every record in this dataset is unique."
                  : "Every record has a missing value or is a duplicate."
          }
        >
          <Button variant="outline" onClick={() => setView("all", "")}>
            Show all records
          </Button>
        </EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <caption className="sr-only">
                {dataset.name}: {visibleRows.length} of {analysis.records} records shown
              </caption>
              <thead className="border-b bg-muted text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="w-12 px-3 py-2.5 font-medium">
                    #
                  </th>
                  {dataset.columns.map((column) => (
                    <th
                      key={column.id}
                      scope="col"
                      className="px-3 py-2.5 font-medium whitespace-nowrap"
                    >
                      {column.name}
                      {column.required && (
                        <span className="ml-1.5 rounded-sm bg-card px-1 py-0.5 text-[10px] font-semibold tracking-wide text-foreground uppercase">
                          Required
                        </span>
                      )}
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Status
                  </th>
                  <th scope="col" className="w-24 px-3 py-2.5 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visibleRows.map((row) => {
                  const info = analysis.rows.get(row.id);
                  if (!info) return null;
                  const originalPosition = info.duplicateOf
                    ? analysis.rows.get(info.duplicateOf)?.position
                    : undefined;
                  const isDuplicate = info.duplicateOf !== null;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => setOpenRowId(row.id)}
                      className={cn(
                        "cursor-pointer transition-colors hover:bg-muted/60",
                        isDuplicate && "bg-duplicate-row hover:bg-duplicate",
                      )}
                    >
                      <td
                        className={cn(
                          "px-3 py-2.5 text-muted-foreground tabular-nums",
                          isDuplicate && "border-l-4 border-l-duplicate-border",
                        )}
                      >
                        {info.position}
                      </td>
                      {dataset.columns.map((column) => {
                        const value = row.cells[column.id] ?? "";
                        if (!info.missing.includes(column.id)) {
                          return (
                            <td key={column.id} className="max-w-[18rem] truncate px-3 py-2.5">
                              {value}
                            </td>
                          );
                        }
                        const text = value.trim();
                        return (
                          <td key={column.id} className="px-3 py-2.5">
                            <MissingBadge strong={column.required}>
                              {column.required ? "Missing · required" : "Missing"}
                              {text !== "" && <span className="font-normal">({text})</span>}
                            </MissingBadge>
                          </td>
                        );
                      })}
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {isDuplicate && (
                            <DuplicateBadge>Duplicate of #{originalPosition}</DuplicateBadge>
                          )}
                          {info.missing.length > 0 && (
                            <MissingBadge strong={info.missingRequired.length > 0}>
                              {info.missing.length} missing
                            </MissingBadge>
                          )}
                          {info.clean && <CleanBadge />}
                        </div>
                      </td>
                      <td className="px-3 py-1.5 text-right whitespace-nowrap">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={
                            isDuplicate
                              ? `Compare record ${info.position} with its original`
                              : `Edit record ${info.position}`
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenRowId(row.id);
                          }}
                        >
                          {isDuplicate ? (
                            <Copy className="size-4" aria-hidden="true" />
                          ) : (
                            <Pencil className="size-4" aria-hidden="true" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 text-muted-foreground hover:text-destructive"
                          aria-label={`Delete record ${info.position}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteRow(row.id);
                          }}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            Showing {visibleRows.length} of {analysis.records}{" "}
            {analysis.records === 1 ? "record" : "records"}
          </p>
        </>
      )}

      <RecordPanel
        dataset={dataset}
        analysis={analysis}
        rowId={openRowId}
        onClose={() => setOpenRowId(null)}
        onChangeCell={changeCell}
        onDelete={deleteRow}
        onNotDuplicate={markNotDuplicate}
        onClearMark={clearMark}
      />
    </div>
  );
}

const toneStyles = {
  neutral: { icon: "bg-accent text-accent-foreground", ring: "border-primary ring-primary" },
  missing: {
    icon: "bg-missing text-missing-foreground",
    ring: "border-missing-border ring-missing-border",
  },
  duplicate: {
    icon: "bg-duplicate text-duplicate-foreground",
    ring: "border-duplicate-border ring-duplicate-border",
  },
  clean: { icon: "bg-clean text-clean-foreground", ring: "border-clean-border ring-clean-border" },
} as const;

function CountCard({
  label,
  value,
  hint,
  icon,
  tone,
  active,
  onClick,
}: {
  label: string;
  value: string;
  hint: string;
  icon: ReactNode;
  tone: keyof typeof toneStyles;
  active: boolean;
  onClick: () => void;
}) {
  const styles = toneStyles[tone];
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-xl border bg-card p-4 text-left outline-hidden transition-shadow hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring",
        active && cn("ring-1", styles.ring),
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        <span className={cn("flex size-7 items-center justify-center rounded-md", styles.icon)}>
          {icon}
        </span>
      </span>
      <span className="mt-1 block text-3xl font-semibold tracking-tight tabular-nums">{value}</span>
      <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>
    </button>
  );
}

function EmptyState({
  title,
  text,
  tone = "neutral",
  children,
}: {
  title: string;
  text: string;
  tone?: "neutral" | "clean";
  children?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed bg-card px-6 py-12 text-center">
      {tone === "clean" && (
        <span className="mx-auto mb-3 flex size-10 items-center justify-center rounded-full bg-clean text-clean-foreground">
          <CheckCircle2 className="size-5" aria-hidden="true" />
        </span>
      )}
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
      {children && <div className="mt-4 flex justify-center">{children}</div>}
    </div>
  );
}

function RulesPopover({
  dataset,
  onToggleText,
  onUpdateColumn,
}: {
  dataset: Dataset;
  onToggleText: (value: boolean) => void;
  onUpdateColumn: (columnId: string, patch: Partial<Pick<Column, "required" | "dedupe">>) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline">
          <Settings2 className="size-4" aria-hidden="true" />
          Rules
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <label htmlFor="text-missing" className="text-sm">
            <span className="font-medium">Count "N/A", "null" and "-" as missing</span>
            <span className="block text-xs text-muted-foreground">
              Empty cells are always missing. 0 and false are valid.
            </span>
          </label>
          <Switch id="text-missing" checked={dataset.textMissing} onCheckedChange={onToggleText} />
        </div>
        <div>
          <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] gap-2 border-b pb-1.5 text-xs font-medium text-muted-foreground">
            <span>Column</span>
            <span className="text-center">Required</span>
            <span className="text-center">Duplicates</span>
          </div>
          <ul className="max-h-56 divide-y overflow-y-auto">
            {dataset.columns.map((column) => (
              <li
                key={column.id}
                className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-center gap-2 py-1.5 text-sm"
              >
                <span className="truncate">{column.name}</span>
                <span className="flex justify-center">
                  <Checkbox
                    aria-label={`${column.name} is required`}
                    checked={column.required}
                    onCheckedChange={(v) => onUpdateColumn(column.id, { required: v === true })}
                  />
                </span>
                <span className="flex justify-center">
                  <Checkbox
                    aria-label={`Use ${column.name} for duplicates`}
                    checked={column.dedupe}
                    onCheckedChange={(v) => onUpdateColumn(column.id, { dedupe: v === true })}
                  />
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            If no column is ticked for duplicates, all columns are compared.
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
