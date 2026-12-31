import React from "react";
import { AlertOctagon, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { useNotificationStore } from "@/stores/useNotificationStore";
import { useT } from "@/i18n";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";

export const GlobalNotifications: React.FC = () => {
  const { t } = useT();
  const { toasts, errorDialog, dismissToast, closeErrorDialog } = useNotificationStore();

  return (
    <>
      {/* Floating Toast Stack (bottom-right, above live control bar) */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-20 right-4 z-[90] flex flex-col gap-2 w-80 pointer-events-none"
          aria-live="polite"
        >
          {toasts.map((toast) => {
            const icon =
              toast.variant === "success" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : toast.variant === "warning" ? (
                <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
              ) : (
                <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              );

            return (
              <div
                key={toast.id}
                className="pointer-events-auto rounded-xl border bg-popover/95 backdrop-blur-sm px-3.5 py-2.5 shadow-lg flex items-start gap-2.5 transition-all"
              >
                {icon}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold leading-snug">{toast.title}</div>
                  {toast.description && (
                    <div className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                      {toast.description}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  className="text-muted-foreground hover:text-foreground p-0.5 shrink-0"
                  aria-label={t("common.closeNotification")}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Critical Error Modal Dialog (shadcn/ui Dialog) */}
      <Dialog open={Boolean(errorDialog)} onOpenChange={(next) => !next && closeErrorDialog()}>
        <DialogContent hideClose className="z-[110] border-destructive/40">
          {errorDialog && (
            <>
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-full bg-destructive/15 text-destructive flex items-center justify-center shrink-0">
                  <AlertOctagon className="h-4 w-4" />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <DialogTitle className="text-destructive leading-snug">
                    {errorDialog.title}
                  </DialogTitle>
                  <DialogDescription className="text-xs leading-relaxed break-words">
                    {errorDialog.description}
                  </DialogDescription>
                </div>
              </div>

              <DialogFooter className="sm:justify-between items-center gap-2">
                {errorDialog.code ? (
                  <span className="text-[10.5px] font-mono text-muted-foreground select-all">
                    {t("errors.codeLabel", { code: errorDialog.code })}
                  </span>
                ) : (
                  <span />
                )}
                <Button type="button" variant="destructive" size="sm" autoFocus onClick={closeErrorDialog}>
                  {t("common.understood")}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};
