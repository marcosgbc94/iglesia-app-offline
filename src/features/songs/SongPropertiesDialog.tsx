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
import { useT } from "@/i18n";
import { formatLocalDateTime, formatSongTitle } from "@/lib/utils";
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

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  return formatLocalDateTime(iso);
}

export const SongPropertiesDialog: React.FC<SongPropertiesDialogProps> = ({
  open,
  onOpenChange,
  songUuid,
  isAdmin,
  onOpenSongUuid,
}) => {
  const { t } = useT();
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
        if (!cancelled) showErrorDialog(t("songProperties.loadError"), err);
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
            {t("songProperties.title")}
          </DialogTitle>
          <DialogDescription>
            {song ? formatSongTitle(song.title) : t("songProperties.defaultDesc")}
          </DialogDescription>
        </DialogHeader>

        {loading || !song ? (
          <div className="py-10 text-center text-xs text-muted-foreground">
            {loading ? t("songProperties.loading") : t("songProperties.noInfo")}
          </div>
        ) : (
          <div className="max-h-[60vh] overflow-y-auto space-y-4 px-0.5 pt-0.5 pb-2 pr-1.5 text-xs">
            {/* General Information */}
            <div className="rounded-xl border border-border/80 bg-card p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Music className="h-4 w-4 text-primary shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-sm truncate">
                        {formatSongTitle(song.title)}
                      </span>
                      {song.versionLabel && (
                        <Badge variant="outline" className="text-[10px] shrink-0">
                          {song.versionLabel}
                        </Badge>
                      )}
                    </div>
                    {song.altTitle && (
                      <div className="text-[11px] text-muted-foreground truncate">
                        {t("songProperties.alsoKnownAs", { altTitle: song.altTitle })}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {song.isMix && <Badge className="text-[10px]">MIX</Badge>}
                  {song.isDraft && (
                    <Badge variant="secondary" className="text-[10px]">
                      {t("songProperties.draftBadge")}
                    </Badge>
                  )}
                  {!song.active && (
                    <Badge variant="destructive" className="text-[10px]">
                      {t("songProperties.inTrashBadge")}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-1 text-[11.5px]">
                <div>
                  <span className="text-muted-foreground block text-[10.5px]">
                    {t("songProperties.typeLabel")}
                  </span>
                  <span className="font-medium">
                    {song.songTypeName || t("songProperties.noType")}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10.5px]">
                    {t("songProperties.genreLabel")}
                  </span>
                  <span className="font-medium inline-flex items-center gap-1">
                    <Disc3 className="h-3 w-3 text-muted-foreground" />
                    {song.musicGenreName || t("songProperties.noGenre")}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10.5px]">
                    {t("songProperties.languageLabel")}
                  </span>
                  <span className="font-medium inline-flex items-center gap-1">
                    <Globe className="h-3 w-3 text-muted-foreground" />
                    {song.languageName || t("songProperties.notSpecified")}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10.5px]">
                    {t("songProperties.toneLabel")}
                  </span>
                  <span className="font-mono font-semibold">{song.toneName || "—"}</span>
                </div>
                {(song.year || song.album) && (
                  <>
                    <div>
                      <span className="text-muted-foreground block text-[10.5px]">
                        {t("songProperties.yearLabel")}
                      </span>
                      <span className="font-medium tabular-nums">{song.year ?? "—"}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block text-[10.5px]">
                        {t("songProperties.albumLabel")}
                      </span>
                      <span className="font-medium truncate block">{song.album || "—"}</span>
                    </div>
                  </>
                )}
                <div>
                  <span className="text-muted-foreground block text-[10.5px]">
                    {t("songProperties.slidesLabel")}
                  </span>
                  <span className="font-medium inline-flex items-center gap-1 tabular-nums">
                    <Layers className="h-3 w-3 text-muted-foreground" />
                    {song.slides.length}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10.5px]">
                    {t("songProperties.viewsLabel")}
                  </span>
                  <span className="font-medium inline-flex items-center gap-1 tabular-nums">
                    <Eye className="h-3 w-3 text-muted-foreground" />
                    {song.views}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10.5px]">
                    {t("songProperties.licenseLabel")}
                  </span>
                  <span className="font-medium">
                    {song.publicDomain
                      ? t("common.publicDomain")
                      : song.copyright ||
                        (song.ccliSong
                          ? t("songProperties.ccliNumber", { ccli: song.ccliSong })
                          : t("songProperties.unspecifiedLicense"))}
                  </span>
                </div>
              </div>

              {/* Linked Versions */}
              {song.relatedVersions && song.relatedVersions.length > 0 && (
                <div className="pt-2 border-t border-border/60 space-y-1.5">
                  <span className="text-muted-foreground text-[10.5px] flex items-center gap-1">
                    <GitBranch className="h-3 w-3" />{" "}
                    {t("songProperties.relatedVersions", {
                      count: song.relatedVersions.length,
                    })}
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
                  <Mic2 className="h-3 w-3" /> {t("songProperties.authorsLabel")}
                </span>
                <div className="font-medium">
                  {song.authors.length > 0
                    ? song.authors.map((a) => a.name).join(", ")
                    : t("songProperties.noAuthors")}
                </div>
              </div>

              {/* Tags */}
              {song.tags.length > 0 && (
                <div className="pt-2 border-t border-border/60 space-y-1.5">
                  <span className="text-[10.5px] text-muted-foreground flex items-center gap-1">
                    <Tags className="h-3 w-3" /> {t("songProperties.tagsLabel")}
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
                    <BookMarked className="h-3 w-3" /> {t("songProperties.sourcesLabel")}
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
                    <Film className="h-3 w-3" /> {t("songProperties.mediaLabel")}
                  </span>
                  <div className="space-y-1 text-[11px]">
                    {song.localMedia.map((m) => (
                      <div key={m.id} className="truncate text-foreground">
                        {m.mediaType === "video"
                          ? t("songProperties.localVideo")
                          : t("songProperties.localAudio")}
                        : <span className="font-mono">{m.originalFilename}</span>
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
                  <span className="text-[10.5px] text-muted-foreground">
                    {t("songProperties.notesLabel")}
                  </span>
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
                  <span>{t("songProperties.auditTitle")}</span>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px]">
                  <div>
                    <span className="text-muted-foreground block text-[10px]">
                      {t("songProperties.internalCode")}
                    </span>
                    <span className="font-mono font-semibold inline-flex items-center gap-1">
                      <Hash className="h-3 w-3 text-muted-foreground" />
                      {song.code || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[10px]">
                      {t("songProperties.versionLabel")}
                    </span>
                    <span className="font-mono font-semibold">v{song.version}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[10px]">
                      {t("songProperties.createdBy")}
                    </span>
                    <span className="font-medium inline-flex items-center gap-1">
                      <UserIcon className="h-3 w-3 text-muted-foreground" />
                      {song.createdByName || t("songProperties.systemMigration")}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[10px]">
                      {t("songProperties.createdAt")}
                    </span>
                    <span className="tabular-nums inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-muted-foreground" />
                      {formatDateTime(song.createdAt)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[10px]">
                      {t("songProperties.modifiedBy")}
                    </span>
                    <span className="font-medium inline-flex items-center gap-1">
                      <UserIcon className="h-3 w-3 text-muted-foreground" />
                      {song.modifiedByName || song.createdByName || t("songProperties.systemUser")}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[10px]">
                      {t("songProperties.modifiedAt")}
                    </span>
                    <span className="tabular-nums inline-flex items-center gap-1">
                      <Clock className="h-3 w-3 text-muted-foreground" />
                      {formatDateTime(song.modifiedAt)}
                    </span>
                  </div>
                  {!song.active && (
                    <>
                      <div>
                        <span className="text-destructive block text-[10px]">
                          {t("songProperties.deletedBy")}
                        </span>
                        <span className="font-medium text-destructive">
                          {song.deletedByName || t("songProperties.notRecorded")}
                        </span>
                      </div>
                      <div>
                        <span className="text-destructive block text-[10px]">
                          {t("songProperties.deletedAt")}
                        </span>
                        <span className="tabular-nums text-destructive">
                          {formatDateTime(song.deletedAt)}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                <div className="pt-2 border-t border-primary/20 text-[10px] text-muted-foreground flex items-center justify-between gap-2">
                  <span className="font-mono truncate" title={song.uuid}>
                    UUID: {song.uuid}
                  </span>
                  <span className="shrink-0">
                    {t("songProperties.syncStatus", { status: song.syncStatus })}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t("common.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
