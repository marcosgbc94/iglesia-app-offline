import React, { useEffect, useId, useRef, useState } from "react";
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

export interface ActivityAreaPoint {
  key: string;
  label: string;
  tooltipDate?: string;
  songs: number;
  verses: number;
}

interface ActivityAreaChartProps {
  data: ActivityAreaPoint[];
  songsLabel: string;
  versesLabel: string;
  height?: number;
  selectedKey?: string | null;
  onSelectDay?: (point: ActivityAreaPoint) => void;
}

/**
 * Builds a smooth monotone cubic spline SVG path (Fritsch-Carlson) so curves
 * never dip below the baseline when values drop to zero.
 */
function buildMonotonePath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  const n = points.length;
  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];

  for (let i = 0; i < n - 1; i++) {
    const deltaX = points[i + 1].x - points[i].x;
    const deltaY = points[i + 1].y - points[i].y;
    dx.push(deltaX);
    dy.push(deltaY);
    slopes.push(deltaX === 0 ? 0 : deltaY / deltaX);
  }

  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i++) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (slopes[i - 1] + slopes[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (slopes[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / slopes[i];
      const b = tangents[i + 1] / slopes[i];
      const mag = a * a + b * b;
      if (mag > 9) {
        const t = 3 / Math.sqrt(mag);
        tangents[i] = t * a * slopes[i];
        tangents[i + 1] = t * b * slopes[i];
      }
    }
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const step = dx[i] / 3;
    const cp1x = points[i].x + step;
    const cp1y = points[i].y + tangents[i] * step;
    const cp2x = points[i + 1].x - step;
    const cp2y = points[i + 1].y - tangents[i + 1] * step;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${points[i + 1].x.toFixed(2)} ${points[i + 1].y.toFixed(2)}`;
  }
  return d;
}

export const ActivityAreaChart: React.FC<ActivityAreaChartProps> = ({
  data,
  songsLabel,
  versesLabel,
  height = 148,
  selectedKey = null,
  onSelectDay,
}) => {
  const uid = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(560);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 120) setContainerWidth(next);
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (data.length === 0) return null;

  const width = containerWidth;
  const padLeft = 34;
  const padRight = 18;
  const padTop = 14;
  const padBottom = 26;
  const plotW = Math.max(80, width - padLeft - padRight);
  const plotH = height - padTop - padBottom;
  const baselineY = padTop + plotH;

  // Avoid overlapping X-axis labels when showing 14 or 30 days
  const labelStride = Math.max(1, Math.ceil((data.length * 46) / plotW));

  const rawMax = Math.max(0, ...data.map((d) => Math.max(d.songs, d.verses)));
  const maxVal = rawMax <= 1 ? 2 : Math.ceil(rawMax / 2) * 2;
  const midVal = Math.round(maxVal / 2);

  const stepX = data.length > 1 ? plotW / (data.length - 1) : 0;
  const getX = (idx: number) =>
    data.length > 1 ? padLeft + idx * stepX : padLeft + plotW / 2;
  const getY = (val: number) => baselineY - (Math.max(0, val) / maxVal) * plotH;

  const songPoints = data.map((d, i) => ({ x: getX(i), y: getY(d.songs) }));
  const versePoints = data.map((d, i) => ({ x: getX(i), y: getY(d.verses) }));

  const songLine = buildMonotonePath(songPoints);
  const verseLine = buildMonotonePath(versePoints);

  const buildArea = (line: string, pts: { x: number; y: number }[]) =>
    pts.length > 1
      ? `${line} L ${pts[pts.length - 1].x.toFixed(2)} ${baselineY.toFixed(2)} L ${pts[0].x.toFixed(2)} ${baselineY.toFixed(2)} Z`
      : "";

  const songArea = buildArea(songLine, songPoints);
  const verseArea = buildArea(verseLine, versePoints);

  const formatLabel = (raw: string) =>
    raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : raw;

  const hoveredPoint = hoveredIdx !== null ? data[hoveredIdx] : null;
  const hoveredX = hoveredIdx !== null ? getX(hoveredIdx) : 0;
  const hoveredPct = (hoveredX / width) * 100;

  return (
    <div
      ref={containerRef}
      className="relative w-full select-none"
      onMouseLeave={() => setHoveredIdx(null)}
    >
      {/* Floating interactive tooltip */}
      {hoveredPoint && hoveredIdx !== null && (
        <div
          className="pointer-events-none absolute -top-1 z-20 rounded-xl border border-border/80 bg-popover/95 px-2.5 py-1.5 shadow-lg backdrop-blur-sm text-[11px] whitespace-nowrap transition-[left] duration-100"
          style={{
            left: `${Math.min(84, Math.max(16, hoveredPct))}%`,
            transform: "translateX(-50%)",
          }}
        >
          <div className="font-semibold text-foreground mb-0.5">
            {formatLabel(hoveredPoint.label)}
            {hoveredPoint.tooltipDate ? (
              <span className="ml-1.5 font-normal text-[10px] text-muted-foreground">
                {hoveredPoint.tooltipDate}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-3 tabular-nums">
            <span className="inline-flex items-center gap-1 text-foreground">
              <span className="h-2 w-2 rounded-full bg-primary" />
              <span className="font-bold">{hoveredPoint.songs}</span>
              <span className="text-muted-foreground">{songsLabel}</span>
            </span>
            <span className="inline-flex items-center gap-1 text-foreground">
              <span className="h-2 w-2 rounded-full bg-sky-600 dark:bg-sky-500" />
              <span className="font-bold">{hoveredPoint.verses}</span>
              <span className="text-muted-foreground">{versesLabel}</span>
            </span>
          </div>
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={height}
        className="block w-full overflow-visible"
        role="img"
        aria-label={`${songsLabel} / ${versesLabel}`}
      >
        <defs>
          <linearGradient id={`songs-grad-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.36" />
            <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id={`verses-grad-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0284c7" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#0284c7" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal dashed reference gridlines & Y labels */}
        {[
          { val: maxVal, y: padTop },
          { val: midVal, y: padTop + plotH / 2 },
          { val: 0, y: baselineY },
        ].map((tick) => (
          <g key={tick.val}>
            <line
              x1={padLeft}
              y1={tick.y}
              x2={width - padRight}
              y2={tick.y}
              stroke="currentColor"
              strokeOpacity={tick.val === 0 ? 0.22 : 0.13}
              strokeDasharray={tick.val === 0 ? undefined : "3 4"}
              strokeWidth="1"
            />
            <text
              x={padLeft - 8}
              y={tick.y + 3.5}
              textAnchor="end"
              className="fill-muted-foreground/85 text-[10px] tabular-nums"
            >
              {tick.val}
            </text>
          </g>
        ))}

        {/* Area fills */}
        {verseArea && <path d={verseArea} fill={`url(#verses-grad-${uid})`} />}
        {songArea && <path d={songArea} fill={`url(#songs-grad-${uid})`} />}

        {/* Vertical hover guide line */}
        {hoveredIdx !== null && (
          <line
            x1={hoveredX}
            y1={padTop}
            x2={hoveredX}
            y2={baselineY}
            stroke="currentColor"
            strokeOpacity="0.24"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
        )}

        {/* Smooth curves */}
        <path
          d={verseLine}
          fill="none"
          stroke="#0284c7"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d={songLine}
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Data points & aligned X-axis day labels */}
        {data.map((d, i) => {
          const isHovered = hoveredIdx === i;
          const isSelected = selectedKey !== null && d.key === selectedKey;
          const isHighlighted = isHovered || isSelected;
          const sp = songPoints[i];
          const vp = versePoints[i];
          const x = getX(i);
          const showLabel =
            labelStride === 1 ||
            i === 0 ||
            i === data.length - 1 ||
            i % labelStride === 0 ||
            isHighlighted;
          return (
            <g key={d.key}>
              {isSelected && !isHovered && (
                <line
                  x1={x}
                  y1={padTop}
                  x2={x}
                  y2={baselineY}
                  stroke="hsl(var(--primary))"
                  strokeOpacity="0.4"
                  strokeDasharray="3 3"
                  strokeWidth="1.2"
                />
              )}
              {(d.verses > 0 || isHighlighted) && (
                <circle
                  cx={vp.x}
                  cy={vp.y}
                  r={isHighlighted ? 4.5 : 3}
                  fill="#0284c7"
                  stroke="hsl(var(--card))"
                  strokeWidth={isHighlighted ? 2 : 1.5}
                  className="transition-all duration-150"
                />
              )}
              {(d.songs > 0 || isHighlighted) && (
                <circle
                  cx={sp.x}
                  cy={sp.y}
                  r={isHighlighted ? 4.7 : 3.2}
                  fill="hsl(var(--primary))"
                  stroke="hsl(var(--card))"
                  strokeWidth={isHighlighted ? 2 : 1.5}
                  className="transition-all duration-150"
                />
              )}
              {showLabel && (
                <text
                  x={x}
                  y={height - 6}
                  textAnchor="middle"
                  className={`text-[10.5px] tabular-nums transition-colors ${
                    isSelected
                      ? "fill-primary font-bold"
                      : isHovered
                        ? "fill-foreground font-semibold"
                        : "fill-muted-foreground font-medium"
                  }`}
                >
                  {formatLabel(d.label)}
                </text>
              )}
            </g>
          );
        })}

        {/* Invisible interactive columns for smooth hover & click */}
        {data.map((d, i) => {
          const x = getX(i);
          const colW = data.length > 1 ? stepX : plotW;
          return (
            <rect
              key={`hit-${d.key}`}
              x={Math.max(padLeft - 10, x - colW / 2)}
              y={0}
              width={colW}
              height={height}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(i)}
              onClick={() => onSelectDay?.(d)}
            />
          );
        })}
      </svg>
    </div>
  );
};
