import React, { useEffect, useState } from "react";
import { Copy, Lock, Smartphone, X } from "lucide-react";
import { api } from "@/lib/tauriApi";
import { buildQrSvgDataUrl } from "@/lib/qrSvg";
import { useT } from "@/i18n";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface RemoteControlPopoverContentProps {
  onClose: () => void;
  onStatusChange?: (running: boolean) => void;
}

export const RemoteControlPopoverContent: React.FC<RemoteControlPopoverContentProps> = ({
  onClose,
  onStatusChange,
}) => {
  const { t } = useT();
  const [status, setStatus] = useState<{
    running: boolean;
    port: number;
    url?: string | null;
    stageUrl?: string | null;
    pinEnabled?: boolean;
  }>({ running: false, port: 8765, url: null, stageUrl: null, pinEnabled: false });
  const [pin, setPin] = useState("");
  const [pinRequired, setPinRequired] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadPinPolicy = () => {
    void api
      .listSystemParameters()
      .then((params) => {
        const param = params.find((p) => p.key === "control_remoto_pin_obligatorio");
        setPinRequired(param?.value.trim().toLowerCase() === "true");
      })
      .catch(() => {});
  };

  useEffect(() => {
    void api
      .getRemoteServerStatus()
      .then((next) => {
        setStatus(next);
        onStatusChange?.(next.running);
      })
      .catch(() => {});
    loadPinPolicy();
    window.addEventListener("himnario:system-params-updated", loadPinPolicy);
    return () => {
      window.removeEventListener("himnario:system-params-updated", loadPinPolicy);
    };
  }, []);

  const handleToggleServer = async () => {
    if (!status.running && pinRequired && pin.trim().length === 0) {
      showErrorDialog(
        t("settingsBackups.remoteError"),
        t("settingsBackups.pinRequiredError")
      );
      return;
    }
    setBusy(true);
    try {
      const next = status.running
        ? await api.stopRemoteServer()
        : await api.startRemoteServer(8765, pin.trim() || null);
      setStatus(next);
      onStatusChange?.(next.running);
      if (next.running) {
        useProjectionStore.getState().broadcastNow();
      }
      notifySuccess(
        next.running
          ? t("settingsBackups.remoteStartedTitle")
          : t("settingsBackups.remoteStoppedTitle"),
        next.url
          ? t("settingsBackups.remoteAvailableAt", { url: next.url })
          : t("settingsBackups.remoteStoppedDesc")
      );
    } catch (err) {
      showErrorDialog(t("settingsBackups.remoteError"), err);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyUrl = async (url: string, isStage: boolean) => {
    try {
      await navigator.clipboard.writeText(url);
      notifySuccess(
        isStage
          ? t("settingsBackups.stageLinkCopiedTitle")
          : t("settingsBackups.linkCopiedTitle"),
        url
      );
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
            <Smartphone className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="truncate">{t("header.remoteControl")}</span>
            {status.running && (
              <span className="rounded-full bg-emerald-500/15 text-emerald-500 px-1.5 py-0.5 text-[10px] font-semibold shrink-0">
                {t("header.remoteActiveBadge")}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
            {t("settingsBackups.remoteDescPrefix")}{" "}
            <code className="font-mono">/stage</code>{" "}
            {t("settingsBackups.remoteDescSuffix")}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close")}
          className="h-6 w-6 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent shrink-0 transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Controls: PIN + Start/Stop */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          {!status.running && (
            <Input
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder={
                pinRequired
                  ? t("settingsBackups.pinRequiredPlaceholder")
                  : t("settingsBackups.pinPlaceholder")
              }
              className="w-32 h-8 text-xs font-mono text-center"
              title={t("settingsBackups.pinTitle")}
            />
          )}
          <Button
            type="button"
            size="sm"
            variant={status.running ? "destructive" : "default"}
            disabled={busy || (!status.running && pinRequired && pin.trim().length === 0)}
            className="flex-1 h-8 text-xs"
            onClick={() => void handleToggleServer()}
          >
            {status.running
              ? t("settingsBackups.stopServerBtn")
              : t("settingsBackups.startServerBtn")}
          </Button>
        </div>

        {!status.running && pinRequired && (
          <div className="flex items-center gap-1.5 text-[10.5px] text-amber-600 dark:text-amber-400">
            <Lock className="h-3 w-3 shrink-0" />
            <span>{t("settingsBackups.pinRequiredHint")}</span>
          </div>
        )}
      </div>

      {/* Active QR Codes & Links */}
      {status.running && status.url && (
        <div className="space-y-2 pt-1 border-t border-border/60">
          {/* Operator Control QR */}
          <div className="rounded-xl border border-primary/30 bg-muted/30 p-2.5 flex items-center gap-2.5">
            <img
              src={buildQrSvgDataUrl(status.url)}
              alt={t("settingsBackups.qrOperatorAlt")}
              className="h-20 w-20 rounded-lg border border-border bg-white p-1 shrink-0"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-[11px] font-bold text-primary">
                {t("settingsBackups.qrOperatorTitle")}{" "}
                {status.pinEnabled ? t("settingsBackups.pinActiveSuffix") : ""}
              </div>
              <div className="font-mono text-[10.5px] text-foreground truncate">
                {status.url}
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[10.5px]"
                onClick={() => void handleCopyUrl(status.url!, false)}
              >
                <Copy className="h-3 w-3" />
                {t("settingsBackups.copyUrlBtn")}
              </Button>
            </div>
          </div>

          {/* Musicians Read-Only Stage QR */}
          {status.stageUrl && (
            <div className="rounded-xl border border-amber-500/30 bg-muted/30 p-2.5 flex items-center gap-2.5">
              <img
                src={buildQrSvgDataUrl(status.stageUrl)}
                alt={t("settingsBackups.qrStageAlt")}
                className="h-20 w-20 rounded-lg border border-border bg-white p-1 shrink-0"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-[11px] font-bold text-amber-500">
                  {t("settingsBackups.qrStageTitle")}
                </div>
                <div className="font-mono text-[10.5px] text-foreground truncate">
                  {status.stageUrl}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[10.5px]"
                  onClick={() => void handleCopyUrl(status.stageUrl!, true)}
                >
                  <Copy className="h-3 w-3" />
                  {t("settingsBackups.copyUrlBtn")}
                </Button>
              </div>
            </div>
          )}

          <p className="text-[10px] text-muted-foreground leading-snug">
            {t("settingsBackups.httpNotePrefix")}{" "}
            <code className="font-mono">http://</code>{" "}
            {t("settingsBackups.httpNoteMid")}{" "}
            <code className="font-mono">https://</code>
            {t("settingsBackups.httpNoteSuffix")}
          </p>
        </div>
      )}
    </div>
  );
};
