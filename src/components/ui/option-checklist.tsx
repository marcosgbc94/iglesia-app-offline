import React from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

export interface OptionChecklistProps {
  children: React.ReactNode;
  className?: string;
}

export const OptionChecklist: React.FC<OptionChecklistProps> = ({
  children,
  className,
}) => (
  <div className={cn("divide-y divide-border/60", className)}>
    {children}
  </div>
);

export interface OptionChecklistItemProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  indented?: boolean;
  disabled?: boolean;
  className?: string;
}

export const OptionChecklistItem: React.FC<OptionChecklistItemProps> = ({
  checked,
  onCheckedChange,
  title,
  description,
  icon,
  indented = false,
  disabled = false,
  className,
}) => (
  <label
    className={cn(
      "flex items-center gap-3 px-2 py-2.5 cursor-pointer transition-colors select-none",
      "hover:bg-accent/40",
      indented && "pl-7",
      disabled && "opacity-50 pointer-events-none",
      className
    )}
  >
    <Checkbox
      checked={checked}
      disabled={disabled}
      onCheckedChange={(val) => onCheckedChange(Boolean(val))}
      className="h-[18px] w-[18px] rounded-[6px] border-muted-foreground/35 bg-transparent shadow-none data-[state=checked]:border-primary data-[state=checked]:bg-primary"
    />
    {icon && (
      <span
        className={cn(
          "shrink-0 transition-colors [&>svg]:h-4 [&>svg]:w-4",
          checked ? "text-primary" : "text-muted-foreground"
        )}
      >
        {icon}
      </span>
    )}
    <div className="min-w-0 flex-1">
      <div className="text-xs font-semibold text-foreground leading-tight">
        {title}
      </div>
      {description && (
        <div className="text-[11px] text-muted-foreground leading-snug mt-0.5">
          {description}
        </div>
      )}
    </div>
  </label>
);
