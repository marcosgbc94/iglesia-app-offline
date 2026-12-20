import React, { createContext, useContext, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface AccordionContextValue {
  openValues: string[];
  toggleValue: (value: string) => void;
}

const AccordionContext = createContext<AccordionContextValue | null>(null);
const AccordionItemContext = createContext<string>("");

interface AccordionProps {
  type?: "multiple" | "single";
  defaultValue?: string[];
  value?: string[];
  onValueChange?: (values: string[]) => void;
  className?: string;
  children: React.ReactNode;
}

export const Accordion: React.FC<AccordionProps> = ({
  type = "multiple",
  defaultValue = [],
  value,
  onValueChange,
  className,
  children,
}) => {
  const [internalValues, setInternalValues] = useState<string[]>(defaultValue);
  const openValues = value ?? internalValues;

  const toggleValue = (itemValue: string) => {
    const isOpen = openValues.includes(itemValue);
    let next: string[];
    if (type === "single") {
      next = isOpen ? [] : [itemValue];
    } else {
      next = isOpen ? openValues.filter((v) => v !== itemValue) : [...openValues, itemValue];
    }
    if (value === undefined) {
      setInternalValues(next);
    }
    onValueChange?.(next);
  };

  return (
    <AccordionContext.Provider value={{ openValues, toggleValue }}>
      <div className={cn("space-y-2.5", className)}>{children}</div>
    </AccordionContext.Provider>
  );
};

interface AccordionItemProps {
  value: string;
  className?: string;
  children: React.ReactNode;
}

export const AccordionItem: React.FC<AccordionItemProps> = ({ value, className, children }) => {
  const ctx = useContext(AccordionContext);
  const isOpen = ctx?.openValues.includes(value) ?? false;

  return (
    <AccordionItemContext.Provider value={value}>
      <div
        data-state={isOpen ? "open" : "closed"}
        className={cn(
          "rounded-xl border border-border/80 bg-muted/20 overflow-hidden transition-colors",
          className
        )}
      >
        {children}
      </div>
    </AccordionItemContext.Provider>
  );
};

interface AccordionTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  className?: string;
  children: React.ReactNode;
}

export const AccordionTrigger: React.FC<AccordionTriggerProps> = ({
  className,
  children,
  onClick,
  ...props
}) => {
  const ctx = useContext(AccordionContext);
  const itemValue = useContext(AccordionItemContext);
  const isOpen = ctx?.openValues.includes(itemValue) ?? false;

  return (
    <button
      type="button"
      aria-expanded={isOpen}
      data-state={isOpen ? "open" : "closed"}
      onClick={(e) => {
        ctx?.toggleValue(itemValue);
        onClick?.(e);
      }}
      className={cn(
        "flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors select-none",
        isOpen && "text-foreground border-b border-border/50 bg-background/40",
        className
      )}
      {...props}
    >
      <span className="flex items-center gap-2 min-w-0">{children}</span>
      <ChevronDown
        className={cn(
          "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200",
          isOpen && "rotate-180 text-primary"
        )}
      />
    </button>
  );
};

interface AccordionContentProps {
  className?: string;
  children: React.ReactNode;
}

export const AccordionContent: React.FC<AccordionContentProps> = ({ className, children }) => {
  const ctx = useContext(AccordionContext);
  const itemValue = useContext(AccordionItemContext);
  const isOpen = ctx?.openValues.includes(itemValue) ?? false;

  if (!isOpen) return null;

  return <div className={cn("p-3 space-y-3", className)}>{children}</div>;
};
