import React, { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { useLoadingStore } from "@/stores/useLoadingStore";

export const GlobalLoadingDialog: React.FC = () => {
  const { open, title, description } = useLoadingStore();

  useEffect(() => {
    if (open) return;
    // Safety net for WKWebView/Radix: never leave body pointer-events locked when dialogs close
    const raf = window.requestAnimationFrame(() => {
      if (!document.querySelector("[role='dialog']")) {
        document.body.style.pointerEvents = "";
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  if (!open) return null;

  return (
    <div
      role="status"
      aria-live="assertive"
      aria-busy="true"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-xs rounded-2xl border border-border/80 bg-popover text-popover-foreground shadow-2xl p-5 flex flex-col items-center text-center gap-3">
        <div className="h-11 w-11 rounded-full bg-primary/15 text-primary flex items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
        <div className="space-y-1">
          <div className="text-sm font-semibold text-foreground">{title}</div>
          {description && (
            <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
          )}
        </div>
      </div>
    </div>
  );
};
