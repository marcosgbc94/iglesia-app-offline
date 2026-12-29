import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n";

export interface UseAutoPageSizeOptions {
  rowHeight?: number;
  minRows?: number;
  maxRows?: number;
  fallback?: number;
  paddingY?: number;
  /** Change this value when the container conditionally remounts or becomes visible (e.g. tab/mode switch). */
  reattachKey?: unknown;
}

/**
 * Dynamically computes how many list/table rows fit vertically inside a
 * flex-1 scrollable container so taller windows display more items per page
 * instead of leaving empty vertical space.
 */
export function useAutoPageSize(
  containerRef: React.RefObject<HTMLElement | null>,
  {
    rowHeight = 48,
    minRows = 5,
    maxRows = 100,
    fallback = 10,
    paddingY = 0,
    reattachKey,
  }: UseAutoPageSizeOptions = {}
) {
  const [autoPageSize, setAutoPageSize] = useState<number>(fallback);
  const [manualPageSize, setManualPageSize] = useState<number | null>(null);

  useEffect(() => {
    const compute = () => {
      const el = containerRef.current;
      if (!el) return;
      const h = el.getBoundingClientRect().height;
      if (h <= 0) return;
      const fit = Math.floor(Math.max(0, h - paddingY) / rowHeight);
      const clamped = Math.max(minRows, Math.min(maxRows, fit));
      setAutoPageSize((prev) => (prev === clamped ? prev : clamped));
    };

    compute();
    const rafId = window.requestAnimationFrame(compute);
    window.addEventListener("resize", compute);

    const el = containerRef.current;
    let ro: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(compute);
      ro.observe(el);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", compute);
      ro?.disconnect();
    };
  }, [containerRef, rowHeight, minRows, maxRows, paddingY, reattachKey]);

  return {
    autoPageSize,
    manualPageSize,
    isAutoPageSize: manualPageSize === null,
    pageSize: manualPageSize ?? autoPageSize,
    setManualPageSize,
  };
}

interface TablePaginationProps {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  autoPageSize?: number;
  isAutoPageSize?: boolean;
  onResetAutoPageSize?: () => void;
  pageSizeOptions?: number[];
  compact?: boolean;
}

export const TablePagination: React.FC<TablePaginationProps> = ({
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  autoPageSize,
  isAutoPageSize = false,
  onResetAutoPageSize,
  pageSizeOptions = [10, 20, 50],
  compact = false,
}) => {
  const { t } = useT();
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  return (
    <div
      className={`flex items-center justify-between gap-2 text-xs text-muted-foreground shrink-0 ${
        compact ? "px-2.5 py-1.5" : "px-4 py-2.5"
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="tabular-nums truncate">
          {totalItems === 0
            ? t("ui.paginationZero")
            : t("ui.paginationShowing", { start, end, total: totalItems })}
        </span>
        {onPageSizeChange && !compact && (
          <label className="inline-flex items-center gap-1.5">
            <span>{t("ui.paginationPerPage")}</span>
            <select
              className="h-7 rounded-md border border-input bg-background px-2 text-xs text-foreground"
              value={isAutoPageSize && autoPageSize != null ? "auto" : String(pageSize)}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "auto") {
                  onResetAutoPageSize?.();
                } else {
                  onPageSizeChange(Number(raw));
                }
                onPageChange(1);
              }}
            >
              {autoPageSize != null && onResetAutoPageSize && (
                <option value="auto">Auto ({autoPageSize})</option>
              )}
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={String(opt)}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          title={t("ui.paginationPrev")}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </Button>
        <span className="px-1.5 text-[11px] tabular-nums">
          {safePage} / {totalPages}
        </span>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          title={t("ui.paginationNext")}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
};
