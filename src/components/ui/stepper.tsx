import * as React from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n";

export interface StepperStep {
  id: number;
  title: string;
  description?: string;
}

interface StepperProps {
  steps: StepperStep[];
  currentStep: number;
  className?: string;
  onStepClick?: (stepId: number) => void;
}

export const Stepper: React.FC<StepperProps> = ({
  steps,
  currentStep,
  className,
  onStepClick,
}) => {
  const { t } = useT();
  return (
    <nav aria-label={t("ui.stepperProgress")} className={cn("w-full", className)}>
      <ol className="flex items-start justify-between">
        {steps.map((step, index) => {
          const isCompleted = currentStep > step.id;
          const isCurrent = currentStep === step.id;
          const isClickable = Boolean(onStepClick && isCompleted);
          const isLast = index === steps.length - 1;

          return (
            <li
              key={step.id}
              className={cn("flex items-start", !isLast ? "flex-1" : "shrink-0")}
            >
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  disabled={!isClickable}
                  onClick={() => isClickable && onStepClick?.(step.id)}
                  aria-current={isCurrent ? "step" : undefined}
                  className={cn(
                    "h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-all duration-200 shrink-0",
                    isCompleted
                      ? "bg-primary border-primary text-primary-foreground shadow-sm"
                      : isCurrent
                        ? "bg-primary/15 border-primary text-primary ring-4 ring-primary/20"
                        : "bg-muted/50 border-border text-muted-foreground",
                    isClickable
                      ? "cursor-pointer hover:brightness-110"
                      : "cursor-default"
                  )}
                >
                  {isCompleted ? <Check className="h-4 w-4 stroke-[2.5]" /> : step.id}
                </button>
                <div className="text-center">
                  <div
                    className={cn(
                      "text-[11px] font-semibold leading-tight whitespace-nowrap",
                      isCurrent
                        ? "text-foreground"
                        : isCompleted
                          ? "text-primary"
                          : "text-muted-foreground"
                    )}
                  >
                    {step.title}
                  </div>
                  {step.description && (
                    <div className="text-[10px] text-muted-foreground hidden sm:block mt-0.5 whitespace-nowrap">
                      {step.description}
                    </div>
                  )}
                </div>
              </div>

              {!isLast && (
                <div className="flex-1 px-3 pt-4">
                  <div className="h-[2px] w-full rounded-full bg-border overflow-hidden">
                    <div
                      className={cn(
                        "h-full bg-primary transition-all duration-300 ease-out",
                        isCompleted ? "w-full" : "w-0"
                      )}
                    />
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
