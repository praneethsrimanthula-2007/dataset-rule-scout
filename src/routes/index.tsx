import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, FlaskConical, Plus, Upload, X } from "lucide-react";
import { useRef, useState } from "react";

import { DatasetList } from "@/components/dataset-list";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { readCsvFile } from "@/lib/csv";
import { datasetFromCsv, sampleDataset } from "@/lib/datasets";
import { useDatasets } from "@/store/datasets";

const description =
  "Open a table, see missing and duplicate values highlighted, and get accurate counts for any dataset.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "DataCheck — Data Quality Checker" },
      { name: "description", content: description },
      { property: "og:title", content: "DataCheck — Data Quality Checker" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

function Home() {
  const { ready, datasets, add } = useDatasets();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const open = (id: string) => navigate({ to: "/datasets/$id", params: { id } });

  const trySample = () => {
    const dataset = sampleDataset();
    add(dataset);
    void open(dataset.id);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const result = await readCsvFile(file);
    if (!result.ok) {
      setFileError(result.error);
      return;
    }
    setFileError(null);
    const dataset = datasetFromCsv(result.name, result.data);
    add(dataset);
    void open(dataset.id);
  };

  const recent = datasets.slice(0, 5);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8 px-4 py-8 sm:px-6">
      <section className="rounded-xl border bg-card p-6 sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Check the quality of any dataset
        </h1>
        <p className="mt-2 max-w-xl text-muted-foreground">
          See your data as a table with missing and duplicate values highlighted, and counts you can
          trust.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button size="lg" onClick={trySample}>
            <FlaskConical className="size-4" aria-hidden="true" />
            Try sample data
          </Button>
          <Button size="lg" variant="outline" onClick={() => fileInput.current?.click()}>
            <Upload className="size-4" aria-hidden="true" />
            Upload CSV
          </Button>
          <Button size="lg" variant="outline" asChild>
            <Link to="/datasets/new">
              <Plus className="size-4" aria-hidden="true" />
              Create dataset
            </Link>
          </Button>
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
        </div>
        {fileError && (
          <div
            role="alert"
            className="mt-4 grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4" aria-hidden="true" />
            <span>{fileError}</span>
            <button
              type="button"
              aria-label="Dismiss"
              className="rounded-sm outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => setFileError(null)}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </section>

      <section aria-labelledby="recent-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 id="recent-heading" className="text-lg font-semibold">
            Recent datasets
          </h2>
          {datasets.length > recent.length && (
            <Button variant="link" className="h-auto p-0" asChild>
              <Link to="/datasets">View all {datasets.length}</Link>
            </Button>
          )}
        </div>
        {!ready ? (
          <Skeleton className="h-20 w-full" />
        ) : recent.length === 0 ? (
          <div className="rounded-lg border border-dashed bg-card px-6 py-10 text-center">
            <p className="font-medium">No datasets yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Try the sample data to see how checks work, or bring your own CSV.
            </p>
          </div>
        ) : (
          <DatasetList datasets={recent} />
        )}
      </section>
    </div>
  );
}
