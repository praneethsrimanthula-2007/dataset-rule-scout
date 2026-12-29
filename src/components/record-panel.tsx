import { Trash2 } from "lucide-react";
import { useRef } from "react";

import { DuplicateBadge, MissingBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { normalizeValue, type Analysis, type Dataset } from "@/lib/quality";
import { cn } from "@/lib/utils";

type Props = {
  dataset: Dataset;
  analysis: Analysis;
  rowId: string | null;
  onClose: () => void;
  onChangeCell: (rowId: string, columnId: string, value: string, editKey: string) => void;
  onDelete: (rowId: string) => void;
  onNotDuplicate: (rowId: string) => void;
  onClearMark: (rowId: string) => void;
};

function Value({ value }: { value: string }) {
  return value.trim() === "" ? (
    <span className="text-muted-foreground italic">blank</span>
  ) : (
    <span className="break-words">{value}</span>
  );
}

export function RecordPanel({
  dataset,
  analysis,
  rowId,
  onClose,
  onChangeCell,
  onDelete,
  onNotDuplicate,
  onClearMark,
}: Props) {
  const focusCount = useRef(0);
  const row = rowId ? dataset.rows.find((r) => r.id === rowId) : undefined;
  const info = row ? analysis.rows.get(row.id) : undefined;
  const original = info?.duplicateOf
    ? dataset.rows.find((r) => r.id === info.duplicateOf)
    : undefined;
  const originalInfo = original ? analysis.rows.get(original.id) : undefined;

  return (
    <Sheet open={Boolean(row && info)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-md">
        {row && info && (
          <>
            <SheetHeader className="border-b px-5 py-4 text-left">
              <SheetTitle>
                {original ? "Compare duplicate" : "Edit record"} · #{info.position}
              </SheetTitle>
              <SheetDescription>
                {original
                  ? `This record matches record #${originalInfo?.position ?? "?"}, which appears first.`
                  : "Changes are saved as you type and update the counts straight away."}
              </SheetDescription>
            </SheetHeader>

            {original && (
              <section aria-label="Comparison with the original" className="border-b px-5 py-4">
                <div className="overflow-hidden rounded-md border">
                  <table className="w-full table-fixed text-sm">
                    <thead className="bg-muted text-left text-xs text-muted-foreground">
                      <tr>
                        <th scope="col" className="w-[28%] px-3 py-2 font-medium">
                          Column
                        </th>
                        <th scope="col" className="px-3 py-2 font-medium">
                          Original #{originalInfo?.position}
                        </th>
                        <th
                          scope="col"
                          className="bg-duplicate px-3 py-2 font-medium text-duplicate-foreground"
                        >
                          Duplicate #{info.position}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {dataset.columns.map((column) => {
                        const a = original.cells[column.id] ?? "";
                        const b = row.cells[column.id] ?? "";
                        const compared = analysis.dedupeColumnIds.includes(column.id);
                        const differs =
                          normalizeValue(a, dataset.textMissing) !==
                          normalizeValue(b, dataset.textMissing);
                        return (
                          <tr key={column.id}>
                            <th scope="row" className="px-3 py-2 text-left align-top font-medium">
                              <span className="break-words">{column.name}</span>
                              {!compared && (
                                <span className="block text-xs font-normal text-muted-foreground">
                                  not compared
                                </span>
                              )}
                            </th>
                            <td className="px-3 py-2 align-top">
                              <Value value={a} />
                            </td>
                            <td className={cn("px-3 py-2 align-top", differs && "bg-missing")}>
                              <Value value={b} />
                              {differs && (
                                <span className="block text-xs text-missing-foreground">
                                  Different
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="destructive" size="sm" onClick={() => onDelete(row.id)}>
                    <Trash2 className="size-4" aria-hidden="true" />
                    Delete duplicate
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => onNotDuplicate(row.id)}>
                    Not a duplicate
                  </Button>
                </div>
              </section>
            )}

            <section aria-label="Record fields" className="flex-1 space-y-4 px-5 py-4">
              {original && <h3 className="text-sm font-semibold">Edit this record</h3>}
              {row.notDuplicate && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted px-3 py-2 text-sm">
                  <span>Marked as not a duplicate.</span>
                  <Button
                    variant="link"
                    size="sm"
                    className="h-auto p-0"
                    onClick={() => onClearMark(row.id)}
                  >
                    Check again
                  </Button>
                </div>
              )}
              {dataset.columns.length === 0 && (
                <p className="text-sm text-muted-foreground">This dataset has no columns.</p>
              )}
              {dataset.columns.map((column) => {
                const missing = info.missing.includes(column.id);
                const inputId = `field-${column.id}`;
                return (
                  <div key={column.id} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label htmlFor={inputId}>
                        {column.name}
                        {column.required && (
                          <span className="ml-1 text-xs font-normal text-muted-foreground">
                            (required)
                          </span>
                        )}
                      </Label>
                      {missing && (
                        <MissingBadge strong={column.required}>
                          {column.required ? "Missing · required" : "Missing"}
                        </MissingBadge>
                      )}
                    </div>
                    <Input
                      id={inputId}
                      value={row.cells[column.id] ?? ""}
                      aria-invalid={missing && column.required ? true : undefined}
                      className={cn(missing && "border-missing-border")}
                      onFocus={() => {
                        focusCount.current += 1;
                      }}
                      onChange={(e) =>
                        onChangeCell(
                          row.id,
                          column.id,
                          e.target.value,
                          `cell:${row.id}:${column.id}:${focusCount.current}`,
                        )
                      }
                    />
                  </div>
                );
              })}
            </section>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t px-5 py-3">
              {original ? (
                <DuplicateBadge>Duplicate of #{originalInfo?.position}</DuplicateBadge>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => onDelete(row.id)}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Delete record
                </Button>
              )}
              <Button size="sm" onClick={onClose}>
                Done
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
