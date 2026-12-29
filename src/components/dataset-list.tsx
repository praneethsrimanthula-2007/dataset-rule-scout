import { Link } from "@tanstack/react-router";
import { Table2, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { toast } from "sonner";

import { CleanBadge, DuplicateBadge, MissingBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { analyze, type Dataset } from "@/lib/quality";
import { useDatasets } from "@/store/datasets";

export function DatasetList({ datasets }: { datasets: Dataset[] }) {
  const { add, remove } = useDatasets();
  const items = useMemo(
    () => datasets.map((dataset) => ({ dataset, stats: analyze(dataset) })),
    [datasets],
  );

  return (
    <ul className="divide-y rounded-lg border bg-card">
      {items.map(({ dataset, stats }) => (
        <li
          key={dataset.id}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3"
        >
          <Link
            to="/datasets/$id"
            params={{ id: dataset.id }}
            className="group flex min-w-0 items-center gap-3 rounded-md outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
              <Table2 className="size-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-medium text-foreground group-hover:text-primary">
                {dataset.name}
              </span>
              <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span>
                  {stats.records} {stats.records === 1 ? "record" : "records"}
                </span>
                {stats.missingCells > 0 && (
                  <MissingBadge>{stats.missingCells} missing</MissingBadge>
                )}
                {stats.duplicates > 0 && (
                  <DuplicateBadge>
                    {stats.duplicates} {stats.duplicates === 1 ? "duplicate" : "duplicates"}
                  </DuplicateBadge>
                )}
                {stats.records > 0 && stats.missingCells === 0 && stats.duplicates === 0 && (
                  <CleanBadge>All clean</CleanBadge>
                )}
              </span>
            </span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 text-muted-foreground hover:text-destructive"
            aria-label={`Delete dataset ${dataset.name}`}
            onClick={() => {
              remove(dataset.id);
              toast(`Deleted "${dataset.name}"`, {
                action: { label: "Undo", onClick: () => add(dataset) },
              });
            }}
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </Button>
        </li>
      ))}
    </ul>
  );
}
