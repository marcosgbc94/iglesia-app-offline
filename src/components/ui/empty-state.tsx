import React from "react";

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  compact = false,
}) => {
  return (
    <div
      className={`h-full w-full flex flex-col items-center justify-center text-center select-none ${compact ? "p-4 gap-2" : "p-8 gap-3"
        }`}
    >
      <div
        className={`rounded-2xl bg-primary/10 text-primary flex items-center justify-center ring-1 ring-primary/15 ${compact ? "h-10 w-10" : "h-14 w-14"
          }`}
      >
        {icon}
      </div>
      <div className="space-y-1 max-w-xs">
        <p className={`font-semibold text-foreground ${compact ? "text-xs" : "text-sm"}`}>
          {title}
        </p>
        {description && (
          <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
        )}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
};
