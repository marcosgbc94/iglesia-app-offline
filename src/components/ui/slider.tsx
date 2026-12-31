import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

const THUMB_WIDTH_PX = 32; // matches w-8 on SliderPrimitive.Thumb

const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>
>(({ className, min = 0, max = 100, value, defaultValue, onValueChange, ...props }, ref) => {
  const isControlled = value !== undefined;
  const [uncontrolledVal, setUncontrolledVal] = React.useState<number>(
    () => defaultValue?.[0] ?? min
  );
  const currentVal = isControlled ? (value?.[0] ?? min) : uncontrolledVal;
  const span = max - min;
  const pct = span > 0 ? Math.min(1, Math.max(0, (currentVal - min) / span)) : 0;

  return (
    <SliderPrimitive.Root
      ref={ref}
      min={min}
      max={max}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(vals) => {
        if (!isControlled && vals[0] !== undefined) {
          setUncontrolledVal(vals[0]);
        }
        onValueChange?.(vals);
      }}
      className={cn(
        "relative flex h-8 w-full touch-none select-none items-center cursor-pointer",
        className
      )}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-6 w-full grow overflow-hidden rounded-full bg-foreground/[0.14] ring-1 ring-inset ring-foreground/[0.08] dark:bg-background/75 dark:ring-white/[0.10] shadow-inner">
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-0 rounded-full bg-primary"
          style={{
            width: `calc(${pct * 100}% + ${(1 - pct) * THUMB_WIDTH_PX}px)`,
          }}
        />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb className="group flex h-6 w-8 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50">
        <span className="block h-[18px] w-[26px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.28)] transition-transform group-hover:scale-[1.03] group-active:scale-[0.95]" />
      </SliderPrimitive.Thumb>
    </SliderPrimitive.Root>
  );
});
Slider.displayName = SliderPrimitive.Root.displayName;

export { Slider };
