import React from "react";
import { useT } from "@/i18n";

export interface ChartBucket {
  label: string;
  count: number;
}

const CHART_COLORS = [
  "hsl(var(--primary))",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
  "#f97316",
  "#64748b",
];

interface DonutChartProps {
  data: ChartBucket[];
  centerLabel?: string;
}

export const DonutChart: React.FC<DonutChartProps> = ({ data, centerLabel }) => {
  const { t } = useT();
  const resolvedCenterLabel = centerLabel ?? t("common.total");
  const total = data.reduce((acc, d) => acc + d.count, 0);
  const radius = 56;
  const strokeWidth = 16;
  const circumference = 2 * Math.PI * radius;

  let cumulativePct = 0;

  return (
    <div className="flex items-center gap-6">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 144 144" className="h-full w-full -rotate-90">
          <circle
            cx="72"
            cy="72"
            r={radius}
            fill="transparent"
            stroke="hsl(var(--muted))"
            strokeWidth={strokeWidth}
          />
          {total > 0 &&
            data.map((bucket, idx) => {
              const pct = bucket.count / total;
              const dashLength = pct * circumference;
              const dashOffset = -cumulativePct * circumference;
              cumulativePct += pct;
              return (
                <circle
                  key={bucket.label}
                  cx="72"
                  cy="72"
                  r={radius}
                  fill="transparent"
                  stroke={CHART_COLORS[idx % CHART_COLORS.length]}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="butt"
                  className="transition-all duration-500"
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-xl font-bold tabular-nums leading-none">{total}</span>
          <span className="text-[10px] text-muted-foreground mt-1">{resolvedCenterLabel}</span>
        </div>
      </div>

      <div className="flex-1 min-w-0 space-y-2">
        {data.map((bucket, idx) => {
          const pct = total > 0 ? Math.round((bucket.count / total) * 100) : 0;
          return (
            <div key={bucket.label} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                />
                <span className="truncate font-medium">{bucket.label}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 tabular-nums">
                <span className="text-muted-foreground text-[11px]">{pct}%</span>
                <span className="inline-flex items-center justify-center min-w-[24px] rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold">
                  {bucket.count}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface HorizontalBarChartProps {
  data: ChartBucket[];
}

export const HorizontalBarChart: React.FC<HorizontalBarChartProps> = ({ data }) => {
  const max = Math.max(1, ...data.map((d) => d.count));

  return (
    <div className="space-y-2.5">
      {data.map((bucket, idx) => {
        const widthPct = Math.max(6, Math.round((bucket.count / max) * 100));
        const color = CHART_COLORS[idx % CHART_COLORS.length];
        return (
          <div key={bucket.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium truncate">{bucket.label}</span>
              <span className="text-[11px] font-semibold tabular-nums text-muted-foreground">
                {bucket.count}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${widthPct}%`, backgroundColor: color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
