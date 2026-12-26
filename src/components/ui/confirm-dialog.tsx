import React, { useEffect } from "react";
import { AlertTriangle, HelpCircle } from "lucide-react";
import { useConfirmStore } from "@/stores/useConfirmStore";
import { useT } from "@/i18n";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";

export const GlobalConfirmDialog: React.FC = () => {
  const { t } = useT();
  const { open, options, resolveConfirm } = useConfirmStore();
  const isDestructive = options?.variant === "destructive";

  // WKWebView/Radix safety net: ensure body pointer-events is always restored after close animation
  useEffect(() => {
    if (open) return;
    const timer = window.setTimeout(() => {
      if (!document.querySelector("[role='dialog']")) {
        document.body.style.pointerEvents = "";
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [open]);

  return (
    <Dialog open={open && Boolean(options)} onOpenChange={(next) => !next && resolveConfirm(false)}>
      <DialogContent hideClose className="z-[100]">
        {options && (
          <>
            <div className="flex items-start gap-3">
              <div
                className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${
                  isDestructive
                    ? "bg-destructive/15 text-destructive"
                    : "bg-primary/15 text-primary"
                }`}
              >
                {isDestructive ? (
                  <AlertTriangle className="h-4 w-4" />
                ) : (
                  <HelpCircle className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0 space-y-1.5">
                <DialogTitle className="leading-snug">{options.title}</DialogTitle>
                <DialogDescription className="text-xs leading-relaxed">
                  {options.description}
                </DialogDescription>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => resolveConfirm(false)}
              >
                {options.cancelLabel ?? t("common.cancel")}
              </Button>
              <Button
                type="button"
                variant={isDestructive ? "destructive" : "default"}
                size="sm"
                autoFocus
                onClick={() => resolveConfirm(true)}
              >
                {options.confirmLabel ?? t("common.confirm")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
