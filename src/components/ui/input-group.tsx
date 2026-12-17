import * as React from "react";
import { cn } from "@/lib/utils";

const InputGroup = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      data-slot="input-group"
      className={cn(
        "group/input-group relative flex h-8 w-full items-center overflow-hidden rounded-md border border-input bg-background shadow-sm transition-colors focus-within:outline-none focus-within:ring-1 focus-within:ring-ring has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50",
        className
      )}
      {...props}
    />
  )
);
InputGroup.displayName = "InputGroup";

interface InputGroupAddonProps extends React.HTMLAttributes<HTMLDivElement> {
  align?: "inline-start" | "inline-end";
}

const InputGroupAddon = React.forwardRef<HTMLDivElement, InputGroupAddonProps>(
  ({ className, align = "inline-start", ...props }, ref) => (
    <div
      ref={ref}
      data-slot="input-group-addon"
      data-align={align}
      className={cn(
        "flex h-full shrink-0 items-center justify-center text-muted-foreground select-none [&_svg]:pointer-events-none [&_svg]:h-3.5 [&_svg]:w-3.5",
        align === "inline-start" ? "pl-2.5 pr-1.5" : "pl-1.5 pr-2.5",
        className
      )}
      {...props}
    />
  )
);
InputGroupAddon.displayName = "InputGroupAddon";

const InputGroupInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    data-slot="input-group-control"
    className={cn(
      "flex h-full w-full min-w-0 flex-1 bg-transparent px-2 py-1 text-xs placeholder:text-muted-foreground focus-visible:outline-none disabled:cursor-not-allowed",
      className
    )}
    {...props}
  />
));
InputGroupInput.displayName = "InputGroupInput";

export { InputGroup, InputGroupAddon, InputGroupInput };
