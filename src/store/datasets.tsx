import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import type { Dataset } from "@/lib/quality";

const STORAGE_KEY = "datacheck.datasets.v1";
const MAX_UNDO = 100;

type UndoEntry = { snapshot: Dataset; key: string | null };

type DatasetStore = {
  /** False until saved datasets have been loaded in the browser. */
  ready: boolean;
  datasets: Dataset[];
  get: (id: string) => Dataset | undefined;
  add: (dataset: Dataset) => void;
  remove: (id: string) => void;
  /**
   * Change a dataset. Each call is one Undo step, except consecutive calls
   * with the same key (typing in one field), which share a step.
   */
  mutate: (id: string, change: (dataset: Dataset) => Dataset, key?: string) => void;
  undo: (id: string) => boolean;
  undoCount: (id: string) => number;
};

const Context = createContext<DatasetStore | null>(null);

function loadSaved(): Dataset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (d): d is Dataset =>
        typeof d === "object" &&
        d !== null &&
        typeof (d as Dataset).id === "string" &&
        typeof (d as Dataset).name === "string" &&
        Array.isArray((d as Dataset).columns) &&
        Array.isArray((d as Dataset).rows),
    );
  } catch {
    return [];
  }
}

export function DatasetProvider({ children }: { children: ReactNode }) {
  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [ready, setReady] = useState(false);
  const [undoCounts, setUndoCounts] = useState<Record<string, number>>({});
  const current = useRef<Dataset[]>([]);
  const stacks = useRef<Record<string, UndoEntry[]>>({});
  const warned = useRef(false);

  const commit = useCallback((next: Dataset[]) => {
    current.current = next;
    setDatasets(next);
  }, []);

  useEffect(() => {
    commit(loadSaved());
    setReady(true);
  }, [commit]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(datasets));
      warned.current = false;
    } catch {
      if (!warned.current) {
        warned.current = true;
        toast.error("Couldn't save your changes in this browser. Export a CSV to keep them.");
      }
    }
  }, [datasets, ready]);

  const syncCount = useCallback((id: string) => {
    const length = stacks.current[id]?.length ?? 0;
    setUndoCounts((counts) => ({ ...counts, [id]: length }));
  }, []);

  const store = useMemo<DatasetStore>(
    () => ({
      ready,
      datasets,
      get: (id) => datasets.find((d) => d.id === id),
      add: (dataset) => commit([dataset, ...current.current.filter((d) => d.id !== dataset.id)]),
      remove: (id) => {
        commit(current.current.filter((d) => d.id !== id));
        delete stacks.current[id];
        syncCount(id);
      },
      mutate: (id, change, key) => {
        const before = current.current.find((d) => d.id === id);
        if (!before) return;
        const after = { ...change(before), updatedAt: Date.now() };
        const stack = stacks.current[id] ?? [];
        const top = stack[stack.length - 1];
        if (!(key !== undefined && top && top.key === key)) {
          stack.push({ snapshot: before, key: key ?? null });
          if (stack.length > MAX_UNDO) stack.shift();
        }
        stacks.current[id] = stack;
        commit(current.current.map((d) => (d.id === id ? after : d)));
        syncCount(id);
      },
      undo: (id) => {
        const entry = stacks.current[id]?.pop();
        if (!entry) return false;
        commit(
          current.current.map((d) =>
            d.id === id ? { ...entry.snapshot, updatedAt: Date.now() } : d,
          ),
        );
        syncCount(id);
        return true;
      },
      undoCount: (id) => undoCounts[id] ?? 0,
    }),
    [ready, datasets, undoCounts, commit, syncCount],
  );

  return <Context.Provider value={store}>{children}</Context.Provider>;
}

export function useDatasets(): DatasetStore {
  const store = useContext(Context);
  if (!store) throw new Error("useDatasets must be used inside DatasetProvider");
  return store;
}
