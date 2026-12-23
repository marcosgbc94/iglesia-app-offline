import React from "react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  accentClass?: string;
  gradientClass?: string;
  glowClass?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subtitle,
  icon,
  accentClass = "bg-primary/20 text-primary ring-1 ring-primary/25",
  gradientClass = "border-primary/25 bg-gradient-to-br from-primary/18 via-card to-card",
  glowClass = "bg-primary/15",
}) => {
  return (
    <div
      className={cn(
        "card-gradient relative overflow-hidden rounded-2xl border p-4 shadow-sm transition-all duration-200 hover:shadow-md",
        gradientClass
      )}
    >
      <div
        className={cn(
          "card-glow-orb pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full blur-2xl opacity-75",
          glowClass
        )}
      />
      <div className="relative flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-muted-foreground truncate">{label}</div>
          <div className="text-2xl font-bold tracking-tight mt-1 tabular-nums">{value}</div>
          {subtitle && (
            <div className="text-[11px] text-muted-foreground mt-0.5 truncate">{subtitle}</div>
          )}
        </div>
        <div
          className={cn(
            "h-11 w-11 rounded-2xl flex items-center justify-center shrink-0",
            accentClass
          )}
        >
          {icon}
        </div>
      </div>
    </div>
  );
};
