import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  GitBranch,
  GitCompareArrows,
  Loader2,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { findDuplicateSongGroups, type DuplicateSongGroup } from "@/lib/songImporter";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { SongSummary } from "@/types/models";

interface DuplicateSongsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  songs: SongSummary[];
  onOpenSong: (uuid: string) => void;
  onChanged: () => Promise<void>;
}

export const DuplicateSongsDialog: React.FC<DuplicateSongsDialogProps> = ({
  open,
  onOpenChange,
  songs,
  onOpenSong,
  onChanged,
}) => {
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);

  const groups = useMemo<DuplicateSongGroup[]>(
    () => (open ? findDuplicateSongGroups(songs) : []),
    [open, songs]
  );

  const handleLinkAsVersions = async (group: DuplicateSongGroup) => {
    const ok = await confirmAction({
      title: `¿Vincular ${group.songs.length} canciones como versiones?`,
      description:
        "Ambas canciones se conservarán intactas, pero quedarán agrupadas como versiones distintas de la misma obra para cambiar entre ellas en 1 clic.",
      confirmLabel: "Vincular como versiones",
    });
    if (!ok) return;

    setBusyGroupId(group.id);
    try {
      const sharedGroupUuid =
        group.songs.find((s) => s.versionGroupUuid)?.versionGroupUuid || crypto.randomUUID();

      for (let i = 0; i < group.songs.length; i++) {
        const summary = group.songs[i];
        const full = await api.getSong(summary.uuid);
        await api.saveSong({
          uuid: full.uuid,
          title: full.title,
          altTitle: full.altTitle ?? null,
          songTypeUuid: full.songTypeUuid ?? null,
          musicGenreUuid: full.musicGenreUuid ?? null,
          languageUuid: full.languageUuid ?? null,
          toneId: full.toneId ?? null,
          year: full.year ?? null,
          album: full.album ?? null,
          versionLabel: full.versionLabel?.trim() || `Versión ${i + 1}`,
          versionGroupUuid: sharedGroupUuid,
          videoUrl: full.videoUrl ?? null,
          notes: full.notes ?? null,
          isMix: full.isMix,
          isNote: full.isNote,
          isDraft: full.isDraft,
          visible: full.visible,
          editable: full.editable,
          deletable: full.deletable,
          publicDomain: full.publicDomain,
          copyright: full.copyright ?? null,
          ccliSong: full.ccliSong ?? null,
          authorNames: full.authors.map((a) => a.name),
          tagUuids: full.tags.map((t) => t.uuid),
          slides: full.slides.map((sl, idx) => ({
            sortOrder: idx + 1,
            section: sl.section,
            text: sl.text,
            chordText: sl.chordText ?? null,
            durationSeconds: sl.durationSeconds ?? null,
            mixTitle: sl.mixTitle ?? null,
            tone: sl.tone ?? null,
          })),
          sources: (full.sources ?? []).map((src) => ({
            sourceUuid: src.sourceUuid,
            isPrimary: src.isPrimary,
            values: src.values,
          })),
        });
      }

      await onChanged();
      notifySuccess(
        "Versiones vinculadas",
        `${group.songs.length} canciones quedaron vinculadas como versiones.`
      );
    } catch (err) {
      showErrorDialog("No se pudieron vincular las versiones", err);
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleTrashDuplicate = async (song: SongSummary) => {
    const ok = await confirmAction({
      title: `¿Enviar "${song.title}" a la papelera?`,
      description:
        "La canción dejará de aparecer en el himnario vigente. El Administrador podrá restaurarla desde la papelera si lo necesita.",
      confirmLabel: "Enviar a papelera",
      variant: "destructive",
    });
    if (!ok) return;

    setBusyGroupId(song.uuid);
    try {
      await api.deleteSong(song.uuid);
      await onChanged();
      notifySuccess("Canción enviada a papelera", `"${song.title}" fue removida de duplicados.`);
    } catch (err) {
      showErrorDialog("No se pudo eliminar la canción", err);
    } finally {
      setBusyGroupId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GitCompareArrows className="h-4 w-4 text-primary" />
            <span>Detector de canciones duplicadas</span>
            {groups.length > 0 && (
              <Badge variant="secondary" className="text-[10.5px]">
                {groups.length} grupo{groups.length === 1 ? "" : "s"}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            Detecta canciones activas con títulos idénticos o muy similares. Puedes vincularlas como{" "}
            <strong>versiones</strong> o enviar el duplicado a la papelera.
          </DialogDescription>
        </DialogHeader>

        <div
          data-no-scroll-fade
          className="max-h-[60vh] overflow-y-auto space-y-3 pr-1 pb-1 text-xs"
        >
          {groups.length === 0 ? (
            <div className="rounded-xl border border-border/70 bg-muted/20 py-4">
              <EmptyState
                compact
                icon={<CheckCircle2 className="h-6 w-6 text-emerald-500" />}
                title="¡Himnario limpio!"
                description="No se detectaron canciones duplicadas ni títulos casi idénticos sin vincular."
              />
            </div>
          ) : (
            groups.map((group) => {
              const isBusy = busyGroupId === group.id;
              return (
                <section
                  key={group.id}
                  className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={group.reason === "exact" ? "destructive" : "outline"}
                        className="text-[10px]"
                      >
                        {group.reason === "exact"
                          ? "Título idéntico"
                          : `Muy similar (${group.similarityPct}%)`}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">
                        {group.songs.length} coincidencias
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outlinePrimary"
                      className="h-7 text-[11px]"
                      disabled={isBusy}
                      onClick={() => void handleLinkAsVersions(group)}
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <GitBranch className="h-3 w-3" />
                      )}
                      Vincular como versiones
                    </Button>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-background/70 divide-y divide-border/60 overflow-hidden">
                    {group.songs.map((song) => (
                      <div
                        key={song.uuid}
                        className="px-3 py-2 flex items-center justify-between gap-3 hover:bg-accent/30 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-xs truncate flex items-center gap-1.5">
                            <span className="truncate">{song.title}</span>
                            {song.versionLabel && (
                              <Badge variant="outline" className="text-[9.5px] shrink-0">
                                {song.versionLabel}
                              </Badge>
                            )}
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {[
                              song.songTypeName,
                              song.toneName ? `Tono ${song.toneName}` : null,
                              song.sourceSubtitle,
                              `${song.views} proyecciones`,
                            ]
                              .filter(Boolean)
                              .join(" • ")}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => {
                              onOpenSong(song.uuid);
                              onOpenChange(false);
                            }}
                          >
                            <ExternalLink className="h-3 w-3" />
                            Abrir
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            title="Enviar duplicado a papelera"
                            disabled={busyGroupId === song.uuid}
                            onClick={() => void handleTrashDuplicate(song)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
