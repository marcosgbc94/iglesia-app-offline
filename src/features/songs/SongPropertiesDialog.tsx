import React, { useEffect, useState } from "react";
import {
  BookMarked,
  Clock,
  Disc3,
  Eye,
  Film,
  GitBranch,
  Globe,
  Hash,
  Info,
  Layers,
  Mic2,
  Music,
  ShieldCheck,
  Tags,
  User as UserIcon,
  Youtube,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { showErrorDialog } from "@/stores/useNotificationStore";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/primitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Song } from "@/types/models";

interface SongPropertiesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  songUuid: string | null;
  isAdmin: boolean;
  onOpenSongUuid?: (uuid: string) => void;
}

function formatDateTimeEs(iso?: string | null): string {
  if (!iso) return "—";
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

export const SongPropertiesDialog: React.FC<SongPropertiesDialogProps> = ({
  open,
  onOpenChange,
  songUuid,
  isAdmin,
  onOpenSongUuid,
}) => {
  const [song, setSong] = useState<Song | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !songUuid) {
      setSong(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void api
      .getSong(songUuid)
      .then((res) => {
        if (!cancelled) setSong(res);
      })
      .catch((err) => {
        if (!cancelled) showErrorDialog("No se pudieron cargar las propiedades", err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, songUuid]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Info className="h-4 w-4 text-primary" />
            Propiedades de la canción
          </DialogTitle>
          <DialogDescription>
            {song ? song.title : "Información detallada de la canción seleccionada."}
          </DialogDescription>
        </DialogHeader>

        {loading || !song ? (
          <div className="py-10 text-center text-xs text-muted-foreground">
            {loading ? "Cargando propiedades..." : "Sin información disponible."}
          </div>
        ) : (
          <div
            data-no-scroll-fade
            className="max-h-[60vh] overflow-y-auto space-y-4 px-0.5 pt-0.5 pb-2 pr-1.5 text-xs"
          >
            {/* General Information */}
            <div className="rounded-xl border border-border/80 bg-card p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Music className="h-4 w-4 text-primary shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-sm truncate">{song.title}</span>
                      {song.versionLabel && (
                        <Badge variant="outline" className="text-[10px] shrink-0">
                          {song.versionLabel}
                        </Badge>
                      )}
                    </div>
                    {song.altTitle && (
                      <div className="text-[11px] text-muted-foreground truncate">
                        También conocida como: {song.altTitle}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {song.isMix && <Badge className="text-[10px]">MIX</Badge>}
                  {song.isDraft && (
                    <Badge variant="secondary" className="text-[10px]">
                      Borrador
                    </Badge>
                  )}
                  {!song.active && (
                    <Badge variant="destructive" className="text-[10px]">
                      En papelera
                    </Badge>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-1 text-[11.5px]">
                <div>
                  <span className="text-muted-foreground block text-[10.5px]">Tipo</span>
                  <span className="font-medium">{song.songTypeName || "Sin tipo"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10.5px]">Estilo / Género</span>
                  <span className="font-medium inline-flex items-center gap-1">
                    <Disc3 className="h-3 w-3 text-muted-foreground" />
                    {song.musicGenreName || "Sin género"}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10.5px]">Idioma</span>
                  <span className="font-medium inline-flex items-center gap-1">
                    <Globe className="h-3 w-3 text-muted-foreground" />
                    {song.languageName || "No especificado"}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10.5px]">Tono</span>
                  <span className="font-mono font-semibold">{song.toneName || "—"}</span>
                </div>
                {(song.year || song.album) && (
                  <>
                    <div>
                      <span className="text-muted-foreground block text-[10.5px]">Año</span>
                      <span className="font-medium tabular-nums">{song.year ?? "—"}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[10.5px]">Álbum</span>
                      <span className="font-medium truncate block">{song.album || "—"}</span>
                    </div>
                  </>
                )}
                <div>
                  <span className="text-muted-foreground block text-[10.5px]">Diapositivas</span>
                  <span className="font-medium inline-flex items-center gap-1 tabular-nums">
                    <Layers className="h-3 w-3 text-muted-foreground" />
                    {song.slides.length}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10.5px]">Proyecciones</span>
                  <span className="font-medium inline-flex items-center gap-1 tabular-nums">
                    <Eye className="h-3 w-3 text-muted-foreground" />
                    {song.views}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10.5px]">Licencia</span>
                  <span className="font-medium">
                    {song.publicDomain
                      ? "Dominio Público"
                      : song.copyright || (song.ccliSong ? `CCLI #${song.ccliSong}` : "Sin especificar")}
                  </span>
                </div>
              </div>

              {/* Linked Versions */}
              {song.relatedVersions && song.relatedVersions.length > 0 && (
                <div className="pt-2 border-t border-border/60 space-y-1.5">
                  <span className="text-muted-foreground text-[10.5px] flex items-center gap-1">
                    <GitBranch className="h-3 w-3" /> Otras versiones vinculadas ({song.relatedVersions.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {song.relatedVersions.map((ver) => (
                      <button
                        key={ver.uuid}
                        type="button"
                        onClick={() => onOpenSongUuid?.(ver.uuid)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 hover:bg-primary/10 hover:border-primary/40 px-2.5 py-0.5 text-[11px] font-medium transition-colors"
                      >
                        <span>{ver.versionLabel || ver.title}</span>
                        {ver.toneName && (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {ver.toneName}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Authors */}
              <div className="pt-2 border-t border-border/60 space-y-1">
                <span className="text-[10.5px] text-muted-foreground flex items-center gap-1">
                  <Mic2 className="h-3 w-3" /> Autores / Intérpretes
                </span>
                <div className="font-medium">
                  {song.authors.length > 0
                    ? song.authors.map((a) => a.name).join(", ")
                    : "Sin autores registrados"}
                </div>
              </div>

              {/* Tags */}
              {song.tags.length > 0 && (
                <div className="pt-2 border-t border-border/60 space-y-1.5">
                  <span className="text-[10.5px] text-muted-foreground flex items-center gap-1">
                    <Tags className="h-3 w-3" /> Etiquetas
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {song.tags.map((tag) => (
                      <span
                        key={tag.uuid}
                        className="inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold border"
                        style={{
                          backgroundColor: `${tag.color || "#3b82f6"}20`,
                          borderColor: `${tag.color || "#3b82f6"}55`,
                          color: tag.color || "#3b82f6",
                        }}
                      >
                        #{tag.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Sources */}
              {song.sources && song.sources.length > 0 && (
                <div className="pt-2 border-t border-border/60 space-y-1.5">
                  <span className="text-[10.5px] text-muted-foreground flex items-center gap-1">
                    <BookMarked className="h-3 w-3" /> Fuentes vinculadas
                  </span>
                  <div className="space-y-1">
                    {song.sources.map((src) => (
                      <div
                        key={src.sourceUuid}
                        className="rounded-md bg-muted/40 px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2"
                      >
                        <span className="font-semibold truncate">{src.sourceName}</span>
                        <span className="text-muted-foreground truncate">
                          {Object.values(src.values)
                            .filter((v) => v.trim())
                            .join(" • ") || "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Multimedia */}
              {(song.localMedia.length > 0 || song.videoUrl) && (
                <div className="pt-2 border-t border-border/60 space-y-1">
                  <span className="text-[10.5px] text-muted-foreground flex items-center gap-1">
                    <Film className="h-3 w-3" /> Multimedia vinculada
                  </span>
                  <div className="space-y-1 text-[11px]">
                    {song.localMedia.map((m) => (
                      <div key={m.id} className="truncate text-foreground">
                        {m.mediaType === "video" ? "Video local" : "Audio local"}:{" "}
                        <span className="font-mono">{m.originalFilename}</span>
                      </div>
                    ))}
                    {song.videoUrl && (
                      <div className="flex items-center gap-1 text-red-500 truncate">
                        <Youtube className="h-3 w-3 shrink-0" />
                        <span className="truncate">{song.videoUrl}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Notes */}
              {song.notes && song.notes.trim() && (
                <div className="pt-2 border-t border-border/60 space-y-1">
                  <span className="text-[10.5px] text-muted-foreground">Observaciones</span>
                  <p className="text-[11.5px] whitespace-pre-wrap text-foreground/90">
                    {song.notes}
                  </p>
                </div>
              )}
            </div>

            {/* ADMIN-ONLY AUDIT SECTION */}
            {isAdmin && (
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Auditoría y control (Solo Administrador)</span>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px]">
                  <div>
                    <span className="text-muted-foreground block text-[10px]">Código interno</span>
                    <span className="font-mono font-semibold inline-flex items-center gap-1">
                      <Hash className="h-3 w-3 text-muted-foreground" />
                      {song.code || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[10px]">Versión</span>
                    <span className="font-mono font-semibold">v{song.version}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[10px]">Creada por</span>
                    <span className="font-medium inline-flex items-center gap-1">
                      <UserIcon className="h-3 w-3 text-muted-foreground" />
                      {song.createdByName || "Sistema / Migración"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[10px]">Fecha de creación</span>
                    <span className="tabular-nums inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-muted-foreground" />
                      {formatDateTimeEs(song.createdAt)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[10px]">
                      Última modificación por
                    </span>
                    <span className="font-medium inline-flex items-center gap-1">
                      <UserIcon className="h-3 w-3 text-muted-foreground" />
                      {song.modifiedByName || song.createdByName || "Sistema"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[10px]">
                      Fecha de modificación
                    </span>
                    <span className="tabular-nums inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-muted-foreground" />
                      {formatDateTimeEs(song.modifiedAt)}
                    </span>
                  </div>
                  {!song.active && (
                    <>
                      <div>
                        <span className="text-destructive block text-[10px]">Eliminada por</span>
                        <span className="font-medium text-destructive">
                          {song.deletedByName || "No registrado"}
                        </span>
                      </div>
                      <div>
                        <span className="text-destructive block text-[10px]">
                          Fecha de eliminación
                        </span>
                        <span className="tabular-nums text-destructive">
                          {formatDateTimeEs(song.deletedAt)}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                <div className="pt-2 border-t border-primary/20 text-[10px] text-muted-foreground flex items-center justify-between gap-2">
                  <span className="font-mono truncate" title={song.uuid}>
                    UUID: {song.uuid}
                  </span>
                  <span className="shrink-0">Sync: {song.syncStatus}</span>
                </div>
              </div>
            )}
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
