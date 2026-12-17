import * as React from "react";
import { cn } from "@/lib/utils";
import { formatShortcutKeys } from "@/stores/useShortcutsStore";

const Kbd = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(
  ({ className, ...props }, ref) => (
    <kbd
      ref={ref}
      data-slot="kbd"
      className={cn(
        "pointer-events-none inline-flex h-5 min-w-5 select-none items-center justify-center gap-0.5 rounded border border-border bg-muted/90 px-1.5 font-mono text-[10px] font-semibold leading-none text-muted-foreground shadow-[0_1px_0_hsl(var(--border))]",
        className
      )}
      {...props}
    />
  )
);
Kbd.displayName = "Kbd";

const KbdGroup = React.forwardRef<HTMLSpanElement, React.HTMLAttributes<HTMLSpanElement>>(
  ({ className, ...props }, ref) => (
    <span
      ref={ref}
      data-slot="kbd-group"
      className={cn("inline-flex items-center gap-0.5", className)}
      {...props}
    />
  )
);
KbdGroup.displayName = "KbdGroup";

const ShortcutKbd: React.FC<{ combo?: string; className?: string }> = ({ combo, className }) => {
  if (!combo) return null;
  const keys = formatShortcutKeys(combo);
  if (keys.length === 0) return null;
  return (
    <KbdGroup className={className}>
      {keys.map((k, idx) => (
        <Kbd key={`${k}-${idx}`}>{k}</Kbd>
      ))}
    </KbdGroup>
  );
};

export { Kbd, KbdGroup, ShortcutKbd };
