import { AlertTriangle, CheckCircle2, Copy } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const base =
  "inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-xs font-medium";

export function MissingBadge({
  strong = false,
  children = "Missing",
  className,
}: {
  strong?: boolean;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        base,
        "text-missing-foreground",
        strong
          ? "border-missing-border bg-missing-strong font-semibold"
          : "border-transparent bg-missing",
        className,
      )}
    >
      <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}

export function DuplicateBadge({
  children = "Duplicate",
  className,
}: {
  children?: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(base, "border-transparent bg-duplicate text-duplicate-foreground", className)}
    >
      <Copy className="size-3.5 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}

export function CleanBadge({
  children = "Clean",
  className,
}: {
  children?: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn(base, "border-transparent bg-clean text-clean-foreground", className)}>
      <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}
