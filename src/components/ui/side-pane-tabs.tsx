import React from "react";
import { cn } from "@/lib/utils";

export interface SidePaneTabItem<T extends string> {
  id: T;
  label: string;
  icon: React.ReactNode;
  badge?: number | null;
}

interface SidePaneTabBarProps<T extends string> {
  tabs: SidePaneTabItem<T>[];
  activeTab: T;
  onTabChange: (id: T) => void;
  actions?: React.ReactNode;
  fullWidth?: boolean;
  className?: string;
}

/**
 * Reusable underline tab bar for floating right-side panes and module switchers,
 * with a dedicated right-aligned actions slot that never crowds the tabs.
 */
export function SidePaneTabBar<T extends string>({
  tabs,
  activeTab,
  onTabChange,
  actions,
  fullWidth = false,
  className,
}: SidePaneTabBarProps<T>) {
  return (
    <div
      className={cn(
        "h-11 px-3 border-b border-border/60 flex items-center justify-between gap-2 shrink-0",
        className
      )}
    >
      <div
        role="tablist"
        className={cn("flex items-center gap-1 h-full min-w-0", fullWidth && "flex-1")}
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onTabChange(tab.id)}
              className={cn(
                "relative h-full px-2.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-colors",
                fullWidth && "flex-1",
                isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.icon}
              <span className="truncate">{tab.label}</span>
              {tab.badge != null && (
                <span className="inline-flex items-center justify-center min-w-[18px] h-4 rounded-full bg-foreground/[0.08] px-1.5 text-[10px] font-medium text-muted-foreground tabular-nums shrink-0">
                  {tab.badge}
                </span>
              )}
              {isActive && (
                <span className="pointer-events-none absolute inset-x-1 bottom-0 h-[2.5px] rounded-full bg-primary" />
              )}
            </button>
          );
        })}
      </div>
      {actions && <div className="flex items-center gap-1 shrink-0">{actions}</div>}
    </div>
  );
}
