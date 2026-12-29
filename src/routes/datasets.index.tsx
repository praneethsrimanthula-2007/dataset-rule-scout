import { createFileRoute, Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";

import { DatasetList } from "@/components/dataset-list";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDatasets } from "@/store/datasets";

export const Route = createFileRoute("/datasets/")({
  head: () => ({
    meta: [
      { title: "Datasets — DataCheck" },
      {
        name: "description",
        content: "All your datasets with record, missing and duplicate counts.",
      },
      { property: "og:title", content: "Datasets — DataCheck" },
      {
        property: "og:description",
        content: "All your datasets with record, missing and duplicate counts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Datasets,
});

function Datasets() {
  const { ready, datasets } = useDatasets();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Datasets</h1>
        <Button asChild>
          <Link to="/datasets/new">
            <Plus className="size-4" aria-hidden="true" />
            New dataset
          </Link>
        </Button>
      </div>
      {!ready ? (
        <Skeleton className="h-20 w-full" />
      ) : datasets.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-card px-6 py-12 text-center">
          <p className="font-medium">No datasets yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Create one from a CSV, a template or a blank table.
          </p>
          <Button className="mt-4" asChild>
            <Link to="/datasets/new">Create dataset</Link>
          </Button>
        </div>
      ) : (
        <DatasetList datasets={datasets} />
      )}
    </div>
  );
}
