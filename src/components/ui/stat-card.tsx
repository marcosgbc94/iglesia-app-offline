import React from "react";

interface StatCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  accentClass?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subtitle,
  icon,
  accentClass = "bg-primary/12 text-primary",
}) => {
  return (
    <div className="surface-card p-4 flex items-center justify-between gap-3 transition-shadow hover:shadow-md">
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-muted-foreground truncate">{label}</div>
        <div className="text-2xl font-bold tracking-tight mt-1 tabular-nums">{value}</div>
        {subtitle && (
          <div className="text-[11px] text-muted-foreground mt-0.5 truncate">{subtitle}</div>
        )}
      </div>
      <div
        className={`h-11 w-11 rounded-2xl flex items-center justify-center shrink-0 ${accentClass}`}
      >
        {icon}
      </div>
    </div>
  );
};
