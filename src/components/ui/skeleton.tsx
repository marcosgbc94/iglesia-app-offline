import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n";

export const Skeleton: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => (
  <div
    aria-hidden="true"
    className={cn("animate-pulse rounded-md bg-muted/80", className)}
    {...props}
  />
);

/**
 * Delays showing a skeleton by `delayMs` (default 150ms) so ultra-fast local SQLite
 * queries never flash a gray placeholder, while slower operations show a smooth skeleton.
 */
export function useDelayedLoading(isLoading: boolean, delayMs = 150): boolean {
  const [visible, setVisible] = useState(delayMs === 0 ? isLoading : false);

  useEffect(() => {
    if (!isLoading) {
      setVisible(false);
      return;
    }
    if (delayMs <= 0) {
      setVisible(true);
      return;
    }
    const timer = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [isLoading, delayMs]);

  return visible;
}

export const ListSkeleton: React.FC<{ rows?: number; className?: string }> = ({
  rows = 4,
  className,
}) => {
  const { t } = useT();
  return (
    <div role="status" aria-label={t("ui.skeletonLoading")} className={cn("space-y-2.5", className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl border border-border/60 bg-card/60 p-3 flex items-center gap-3"
        >
          <Skeleton className="h-9 w-9 rounded-lg shrink-0" />
          <div className="flex-1 space-y-2 min-w-0">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-3/4 opacity-75" />
          </div>
          <Skeleton className="h-7 w-16 rounded-md shrink-0" />
        </div>
      ))}
    </div>
  );
};

export const TableSkeleton: React.FC<{ rows?: number; cols?: number; className?: string }> = ({
  rows = 5,
  cols = 4,
  className,
}) => {
  const { t } = useT();
  return (
    <div
      role="status"
      aria-label={t("ui.skeletonLoadingTable")}
      className={cn("rounded-xl border border-border/70 bg-card/60 overflow-hidden", className)}
    >
      <div className="grid gap-3 px-4 py-2.5 border-b border-border/60 bg-muted/40" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {Array.from({ length: cols }).map((_, c) => (
          <Skeleton key={c} className="h-3 w-20" />
        ))}
      </div>
      <div className="divide-y divide-border/50">
        {Array.from({ length: rows }).map((_, r) => (
          <div
            key={r}
            className="grid gap-3 px-4 py-3 items-center"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: cols }).map((_, c) => (
              <Skeleton
                key={c}
                className={cn("h-3.5", c === 0 ? "w-4/5" : c === cols - 1 ? "w-14 ml-auto" : "w-3/5")}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

export const StatsSkeleton: React.FC = () => {
  const { t } = useT();
  return (
    <div role="status" aria-label={t("ui.skeletonLoadingStats")} className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-border/70 bg-card/70 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-7 w-7 rounded-lg" />
            </div>
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-2.5 w-32 opacity-70" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border/70 bg-card/70 p-4 space-y-3">
          <Skeleton className="h-4 w-40" />
          <div className="space-y-2.5 pt-1">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="space-y-1.5">
                <div className="flex justify-between">
                  <Skeleton className="h-3 w-36" />
                  <Skeleton className="h-3 w-10" />
                </div>
                <Skeleton className="h-2 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-border/70 bg-card/70 p-4 space-y-3">
          <Skeleton className="h-4 w-44" />
          <div className="grid grid-cols-7 gap-2 pt-3 items-end h-40">
            {[45, 70, 55, 90, 60, 80, 40].map((pct, i) => (
              <Skeleton key={i} className="w-full rounded-t-md" style={{ height: `${pct}%` }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
