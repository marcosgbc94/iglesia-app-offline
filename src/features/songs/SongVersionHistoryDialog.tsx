import React, { useEffect, useState } from "react";
import { Clock, Eye, History, Layers, Mic2, Music, RotateCcw, User as UserIcon } from "lucide-react";
import { api } from "@/lib/tauriApi";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ListSkeleton, Skeleton, useDelayedLoading } from "@/components/ui/skeleton";
import type { Song } from "@/types/models";

interface SongVersionItem {
  uuid: string;
  songUuid: string;
  version: number;
  title: string;
  code?: string | null;
  summary?: string | null;
  userUuid?: string | null;
  userDisplayName: string;
  createdAt: string;
}

interface SongVersionHistoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  songUuid: string | null;
  songTitle: string;
  canRestore: boolean;
  onRestored: (restoredSong: Song) => void | Promise<void>;
}

function formatDateTimeEs(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 16).replace("T", " ");
    return d.toLocaleString("es-CL", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export const SongVersionHistoryDialog: React.FC<SongVersionHistoryDialogProps> = ({
  open,
  onOpenChange,
  songUuid,
  songTitle,
  canRestore,
  onRestored,
}) => {
  const [versions, setVersions] = useState<SongVersionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const showLoading = useDelayedLoading(loading, 120);
  const [selectedVersionUuid, setSelectedVersionUuid] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<Song | null>(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);
  const [restoringUuid, setRestoringUuid] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !songUuid) {
      setSelectedVersionUuid(null);
      setSnapshot(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void api
      .listSongVersions(songUuid)
      .then((list) => {
        if (cancelled) return;
        setVersions(list);
        setSelectedVersionUuid(list[0]?.uuid ?? null);
      })
      .catch((err) => {
        if (!cancelled) showErrorDialog("No se pudo cargar el historial", err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, songUuid]);

  useEffect(() => {
    if (!open || !songUuid || !selectedVersionUuid) {
      setSnapshot(null);
      return;
    }
    let cancelled = false;
    setLoadingSnapshot(true);
    void api
      .getSongVersionSnapshot(songUuid, selectedVersionUuid)
      .then((data) => {
        if (!cancelled) setSnapshot(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setSnapshot(null);
          showErrorDialog("No se pudo cargar la vista previa de esta versión", err);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSnapshot(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, songUuid, selectedVersionUuid]);

  const selectedVersion = versions.find((v) => v.uuid === selectedVersionUuid) ?? null;
  const isSelectedLatest = selectedVersion !== null && versions[0]?.uuid === selectedVersion.uuid;

  const handleRestore = async (ver: SongVersionItem) => {
    if (!songUuid) return;
    const ok = await confirmAction({
      title: `¿Restaurar a versión v${ver.version}?`,
      description: `La canción "${songTitle}" volverá al contenido exacto guardado el ${formatDateTimeEs(ver.createdAt)} por ${ver.userDisplayName}. Se creará una nueva versión en el historial para que nunca pierdas el estado actual.`,
      confirmLabel: "Restaurar versión",
    });
    if (!ok) return;
    setRestoringUuid(ver.uuid);
    try {
      const restored = await api.restoreSongVersion(songUuid, ver.uuid);
      notifySuccess(
        "Versión restaurada",
        `"${restored.title}" restaurada desde v${ver.version} (ahora v${restored.version}).`
      );
      await onRestored(restored);
      onOpenChange(false);
    } catch (err) {
      showErrorDialog("No se pudo restaurar la versión", err);
    } finally {
      setRestoringUuid(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            Historial de cambios
          </DialogTitle>
          <DialogDescription>
            Selecciona cualquier versión de <strong>{songTitle}</strong> para ver exactamente cómo
            era antes y restaurarla si lo necesitas.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          showLoading ? (
            <ListSkeleton rows={4} className="py-2" />
          ) : (
            <div className="h-40" />
          )
        ) : versions.length === 0 ? (
          <EmptyState
            compact
            icon={<History className="h-5 w-5" />}
            title="Sin versiones registradas aún"
            description="Las versiones se guardan automáticamente cada vez que creas o editas la canción."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-[280px_minmax(0,1fr)] gap-4 h-[60vh] min-h-[340px] max-h-[65vh] overflow-hidden">
            {/* LEFT: Version Timeline */}
            <div className="h-full min-h-0 overflow-y-auto pr-1.5">
              <div className="relative pl-5 space-y-2.5 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-border">
                {versions.map((ver, idx) => {
                  const isLatest = idx === 0;
                  const isSelected = ver.uuid === selectedVersionUuid;
                  return (
                    <button
                      key={ver.uuid}
                      type="button"
                      onClick={() => setSelectedVersionUuid(ver.uuid)}
                      className={`relative w-full text-left rounded-xl border p-2.5 transition-colors ${
                        isSelected
                          ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                          : "border-border/80 bg-card hover:bg-accent/40"
                      }`}
                    >
                      <span
                        className={`absolute -left-[18px] top-3.5 h-2.5 w-2.5 rounded-full ring-2 ring-background ${
                          isSelected
                            ? "bg-primary"
                            : isLatest
                              ? "bg-primary/60"
                              : "bg-muted-foreground/50"
                        }`}
                      />
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge
                          variant={isLatest ? "default" : "secondary"}
                          className="text-[10px] font-mono"
                        >
                          v{ver.version}
                        </Badge>
                        {isLatest && (
                          <span className="text-[10px] font-semibold text-primary">Actual</span>
                        )}
                      </div>
                      <div className="text-xs font-semibold truncate mt-1">{ver.title}</div>
                      {ver.summary && (
                        <div className="text-[10.5px] text-muted-foreground truncate mt-0.5">
                          {ver.summary}
                        </div>
                      )}
                      <div className="flex items-center gap-2.5 text-[10px] text-muted-foreground mt-1.5">
                        <span className="inline-flex items-center gap-1 truncate">
                          <UserIcon className="h-2.5 w-2.5 shrink-0" />
                          <span className="truncate">{ver.userDisplayName}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums shrink-0">
                          <Clock className="h-2.5 w-2.5" />
                          {formatDateTimeEs(ver.createdAt)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* RIGHT: Historical Snapshot Preview */}
            <div className="h-full min-h-0 rounded-xl border border-border/80 bg-muted/15 flex flex-col overflow-hidden">
              <div className="px-3.5 py-2.5 border-b bg-muted/35 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Eye className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="text-xs font-semibold truncate">
                    {selectedVersion
                      ? `Vista previa — v${selectedVersion.version}`
                      : "Vista previa"}
                  </span>
                </div>
                {canRestore && selectedVersion && !isSelectedLatest && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outlinePrimary"
                    className="h-7 px-2.5 text-[11px] shrink-0"
                    disabled={restoringUuid !== null}
                    onClick={() => void handleRestore(selectedVersion)}
                  >
                    <RotateCcw className="h-3 w-3" />
                    {restoringUuid === selectedVersion.uuid
                      ? "Restaurando..."
                      : `Restaurar v${selectedVersion.version}`}
                  </Button>
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
                {loadingSnapshot ? (
                  <div className="space-y-3 py-2">
                    <div className="rounded-lg border border-border/70 bg-card p-3 space-y-2">
                      <Skeleton className="h-4 w-48" />
                      <div className="flex gap-2">
                        <Skeleton className="h-4 w-16 rounded-full" />
                        <Skeleton className="h-4 w-20 rounded-full" />
                      </div>
                    </div>
                    <div className="space-y-2 px-1">
                      <Skeleton className="h-3.5 w-3/4" />
                      <Skeleton className="h-3.5 w-5/6" />
                      <Skeleton className="h-3.5 w-2/3" />
                      <Skeleton className="h-3.5 w-4/5" />
                    </div>
                  </div>
                ) : snapshot ? (
                  <>
                    {/* Metadata summary */}
                    <div className="rounded-lg border border-border/70 bg-card p-3 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Music className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span className="text-sm font-bold">{snapshot.title}</span>
                        {snapshot.isMix && <Badge className="text-[9.5px]">MIX</Badge>}
                        {snapshot.toneName && (
                          <Badge variant="secondary" className="text-[10px] font-mono">
                            Tono: {snapshot.toneName}
                          </Badge>
                        )}
                        {snapshot.songTypeName && (
                          <Badge variant="secondary" className="text-[10px]">
                            {snapshot.songTypeName}
                          </Badge>
                        )}
                      </div>
                      {snapshot.authors.length > 0 && (
                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                          <Mic2 className="h-3 w-3 shrink-0" />
                          <span>{snapshot.authors.map((a) => a.name).join(", ")}</span>
                        </div>
                      )}
                      {snapshot.tags.length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap pt-0.5">
                          {snapshot.tags.map((t) => (
                            <span
                              key={t.uuid}
                              className="inline-flex items-center rounded-full px-1.5 py-0 text-[10px] font-semibold border"
                              style={{
                                backgroundColor: `${t.color || "#3b82f6"}20`,
                                borderColor: `${t.color || "#3b82f6"}55`,
                                color: t.color || "#3b82f6",
                              }}
                            >
                              #{t.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Slides in this version */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                        <Layers className="h-3 w-3" />
                        <span>Diapositivas ({snapshot.slides.length})</span>
                      </div>
                      {snapshot.slides.map((sl, sIdx) => (
                        <div
                          key={sl.uuid || sIdx}
                          className="rounded-lg border border-border/70 bg-card p-2.5 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10.5px]">
                            <span className="font-semibold text-primary">
                              {sIdx + 1}. {sl.section || "Estrofa"}
                              {sl.mixTitle ? ` — ${sl.mixTitle}` : ""}
                            </span>
                            {sl.tone && (
                              <span className="font-mono text-muted-foreground">{sl.tone}</span>
                            )}
                          </div>
                          <pre className="font-sans text-xs whitespace-pre-wrap leading-relaxed text-foreground">
                            {sl.chordText || sl.text}
                          </pre>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="py-10 text-center text-xs text-muted-foreground">
                    Selecciona una versión en la columna izquierda para inspeccionar su contenido.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
