import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90",
        outlinePrimary:
          "border border-primary text-primary bg-transparent hover:bg-primary/10",
        destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
      },
      size: {
        default: "h-8 px-3 py-1.5",
        sm: "h-7 rounded-md px-2.5 text-xs",
        lg: "h-10 rounded-md px-5 text-sm",
        icon: "h-8 w-8 rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp ref={ref} className={cn(buttonVariants({ variant, size, className }))} {...props} />
    );
  }
);
Button.displayName = "Button";

export interface RoundIconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  size?: "sm" | "md";
  active?: boolean;
  tone?: "default" | "primary" | "amber" | "sky" | "destructive";
}

const ROUND_ICON_TONE_ACTIVE: Record<NonNullable<RoundIconButtonProps["tone"]>, string> = {
  default: "bg-primary/15 text-primary hover:bg-primary/25",
  primary: "bg-primary/15 text-primary hover:bg-primary/25",
  amber: "bg-amber-500/20 text-amber-500 hover:bg-amber-500/30",
  sky: "bg-sky-500/20 text-sky-500 hover:bg-sky-500/30",
  destructive: "bg-destructive/15 text-destructive hover:bg-destructive/25",
};

const RoundIconButton = React.forwardRef<HTMLButtonElement, RoundIconButtonProps>(
  ({ className, size = "md", active = false, tone = "default", type = "button", ...props }, ref) => {
    const resolvedAriaLabel = props["aria-label"] ?? props.title;
    return (
      <button
        ref={ref}
        type={type}
        aria-label={resolvedAriaLabel}
        className={cn(
          "relative rounded-full inline-flex items-center justify-center shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-30 disabled:pointer-events-none",
          size === "sm" ? "h-7 w-7" : "h-8 w-8",
          active
            ? ROUND_ICON_TONE_ACTIVE[tone]
            : "bg-transparent text-foreground/80 hover:text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12]",
          className
        )}
        {...props}
      />
    );
  }
);
RoundIconButton.displayName = "RoundIconButton";

export { Button, RoundIconButton, buttonVariants };
