import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n";

interface TablePaginationProps {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  compact?: boolean;
}

export const TablePagination: React.FC<TablePaginationProps> = ({
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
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
              value={pageSize}
              onChange={(e) => {
                onPageSizeChange(Number(e.target.value));
                onPageChange(1);
              }}
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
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
