import React, { useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, FileText, FolderOpen, Upload } from "lucide-react";
import { api } from "@/lib/tauriApi";
import { useT } from "@/i18n";
import {
  normalizeSongTitleKey,
  parseSongFilesContent,
  type ParsedImportedSong,
} from "@/lib/songImporter";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/primitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Language, SongSummary, SongType, Tone } from "@/types/models";

interface SongBatchImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingSongs: SongSummary[];
  languages: Language[];
  tones: Tone[];
  songTypes?: SongType[];
  onImported: () => Promise<void>;
}

const SUPPORTED_EXT_RE = /\.(txt|cho|chordpro|chopro|pro|xml|json)$/i;

export const SongBatchImportDialog: React.FC<SongBatchImportDialogProps> = ({
  open,
  onOpenChange,
  existingSongs,
  languages,
  tones,
  songTypes = [],
  onImported,
}) => {
  const { t } = useT();
  const maxCharsPerLine = useProjectionStore((s) => s.maxCharsPerLine);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [parsed, setParsed] = useState<ParsedImportedSong[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);

  const defaultSpanishUuid = useMemo(() => {
    const es = languages.find((l) => {
      const n = l.name
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      return n === "espanol" || n === "spanish";
    });
    return es?.uuid ?? languages[0]?.uuid ?? "";
  }, [languages]);

  const [selectedLanguageUuid, setSelectedLanguageUuid] = useState<string>("");
  const [selectedSongTypeUuid, setSelectedSongTypeUuid] = useState<string>("__none__");

  const effectiveLanguageUuid = selectedLanguageUuid || defaultSpanishUuid || null;

  const existingTitleSet = useMemo(
    () => new Set(existingSongs.map((s) => normalizeSongTitleKey(s.title))),
    [existingSongs]
  );

  const ingestFileList = async (files: File[]) => {
    if (files.length === 0) return;
    const validFiles = files.filter((f) => SUPPORTED_EXT_RE.test(f.name));
    if (validFiles.length === 0) {
      showErrorDialog(
        t("songImport.noCompatibleTitle"),
        t("songImport.noCompatibleDesc")
      );
      return;
    }

    const next: ParsedImportedSong[] = [];
    for (const file of validFiles) {
      try {
        const text = await file.text();
        const songsFromFile = parseSongFilesContent(file.name, text, maxCharsPerLine);
        for (const s of songsFromFile) {
          if (s.slides.length > 0) next.push(s);
        }
      } catch {
        // skip unreadable file
      }
    }

    setParsed((prev) => [...prev, ...next]);
    setSelectedIds((prev) => {
      const merged = new Set(prev);
      for (const s of next) {
        if (!existingTitleSet.has(normalizeSongTitleKey(s.title))) {
          merged.add(s.id);
        }
      }
      return merged;
    });
  };

  const handleImport = async () => {
    const toImport = parsed.filter((s) => selectedIds.has(s.id));
    if (toImport.length === 0) return;
    setImporting(true);
    setProgress({ current: 0, total: toImport.length });
    let okCount = 0;
    try {
      for (const item of toImport) {
        const matchedTone = item.toneName
          ? tones.find((t) => t.name.toLowerCase() === item.toneName!.toLowerCase())
          : undefined;
        await api.saveSong({
          title: item.title,
          songTypeUuid: selectedSongTypeUuid === "__none__" ? null : selectedSongTypeUuid,
          languageUuid: effectiveLanguageUuid,
          toneId: matchedTone?.id ?? null,
          isMix: false,
          isNote: false,
          isDraft: false,
          visible: true,
          editable: true,
          deletable: true,
          publicDomain: false,
          copyright: item.copyright,
          ccliSong: item.ccliSong,
          authorNames: item.authors,
          tagUuids: [],
          slides: item.slides,
          sources: [],
        });
        okCount += 1;
        setProgress({ current: okCount, total: toImport.length });
      }
      await onImported();
      notifySuccess(
        t("songImport.successTitle"),
        okCount === 1
          ? t("songImport.successDescOne")
          : t("songImport.successDescMany", { count: okCount })
      );
      setParsed([]);
      setSelectedIds(new Set());
      setProgress(null);
      onOpenChange(false);
    } catch (err) {
      showErrorDialog(t("songImport.importError"), err);
    } finally {
      setImporting(false);
      setProgress(null);
    }
  };

  const allSelected = parsed.length > 0 && selectedIds.size === parsed.length;

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v && !importing) {
          setParsed([]);
          setSelectedIds(new Set());
          setProgress(null);
        }
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-primary" />
            {t("songImport.title")}
          </DialogTitle>
          <DialogDescription>
            {t("songImport.descBefore")}
            <strong>OpenLP / OpenLyrics (.xml)</strong>
            {t("songImport.descFilesMid1")}
            <strong>Holyrics (.json)</strong>
            {t("songImport.descFilesMid2")}
            <strong>ChordPro (.cho / .pro)</strong>
            {t("songImport.descFilesOr")}
            <strong>.txt</strong>
            {t("songImport.descAfter")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5 text-xs">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".txt,.cho,.chordpro,.chopro,.pro,.xml,.json"
            className="hidden"
            onChange={(e) => {
              void ingestFileList(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            {...({ webkitdirectory: "", directory: "" } as React.InputHTMLAttributes<HTMLInputElement>)}
            className="hidden"
            onChange={(e) => {
              void ingestFileList(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />

          {/* Drag & drop zone + quick pickers */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void ingestFileList(Array.from(e.dataTransfer.files ?? []));
            }}
            className={`rounded-xl border-2 border-dashed p-4 text-center transition-colors space-y-2.5 ${
              dragging
                ? "border-primary bg-primary/10"
                : "border-border/80 bg-muted/20 hover:border-primary/40"
            }`}
          >
            <p className="text-xs text-muted-foreground">
              {t("songImport.dropzoneHint")}
            </p>
            <div className="flex items-center justify-center gap-2 flex-wrap">
              <Button
                type="button"
                variant="outlinePrimary"
                size="sm"
                disabled={importing}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                {t("songImport.chooseFiles")}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={importing}
                onClick={() => folderInputRef.current?.click()}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                {t("songImport.chooseFolder")}
              </Button>
            </div>
          </div>

          {/* Optional batch defaults */}
          {parsed.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-border/70 bg-muted/20 p-3">
              <div className="space-y-1">
                <Label className="text-[11px]">{t("songImport.defaultLanguage")}</Label>
                <Select
                  value={effectiveLanguageUuid ?? "__none__"}
                  onValueChange={(v) => setSelectedLanguageUuid(v === "__none__" ? "" : v)}
                >
                  <SelectTrigger className="h-8 text-xs bg-background">
                    <SelectValue placeholder={t("songImport.selectLanguage")} />
                  </SelectTrigger>
                  <SelectContent>
                    {languages.map((l) => (
                      <SelectItem key={l.uuid} value={l.uuid}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {songTypes.length > 0 && (
                <div className="space-y-1">
                  <Label className="text-[11px]">{t("songImport.songTypeOptional")}</Label>
                  <Select value={selectedSongTypeUuid} onValueChange={setSelectedSongTypeUuid}>
                    <SelectTrigger className="h-8 text-xs bg-background">
                      <SelectValue placeholder={t("songImport.noTypeAssigned")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">{t("songImport.noTypeAssigned")}</SelectItem>
                      {songTypes
                        .filter((t) => t.active)
                        .map((t) => (
                          <SelectItem key={t.uuid} value={t.uuid}>
                            {t.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}

          {/* Parsed preview list */}
          {parsed.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground px-1">
                <span>
                  {parsed.length === 1
                    ? t("songImport.detectedOne", { count: parsed.length })
                    : t("songImport.detectedMany", { count: parsed.length })}{" "}
                  •{" "}
                  {selectedIds.size === 1
                    ? t("songImport.selectedOne", { count: selectedIds.size })
                    : t("songImport.selectedMany", { count: selectedIds.size })}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className="text-primary hover:underline font-medium"
                    onClick={() =>
                      setSelectedIds(
                        allSelected ? new Set() : new Set(parsed.map((p) => p.id))
                      )
                    }
                  >
                    {allSelected ? t("songImport.deselectAll") : t("songImport.selectAll")}
                  </button>
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => {
                      setParsed([]);
                      setSelectedIds(new Set());
                    }}
                  >
                    {t("songImport.clearList")}
                  </button>
                </div>
              </div>
              <div
                data-no-scroll-fade
                className="rounded-xl border border-border/80 divide-y divide-border/60 max-h-[260px] overflow-y-auto"
              >
                {parsed.map((item) => {
                  const isDup = existingTitleSet.has(normalizeSongTitleKey(item.title));
                  const checked = selectedIds.has(item.id);
                  return (
                    <label
                      key={item.id}
                      className="flex items-center gap-3 px-3 py-2.5 text-xs hover:bg-accent/40 cursor-pointer"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(v) => {
                          setSelectedIds((prev) => {
                            const next = new Set(prev);
                            if (v === true) next.add(item.id);
                            else next.delete(item.id);
                            return next;
                          });
                        }}
                      />
                      <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold truncate">{item.title}</span>
                          <Badge variant="secondary" className="text-[9.5px] uppercase">
                            {item.format}
                          </Badge>
                          {isDup && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                              <AlertTriangle className="h-2.5 w-2.5" />{" "}
                              {t("songImport.possibleDuplicate")}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {t("songImport.slidesCount", { count: item.slides.length })}
                          {item.authors.length > 0 ? ` • ${item.authors.join(", ")}` : ""}
                          {item.toneName
                            ? ` • ${t("songImport.toneLabel", { tone: item.toneName })}`
                            : ""}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Real-time progress bar during batch import */}
          {progress && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{t("songImport.importingProgress")}</span>
                <span className="font-mono tabular-nums">
                  {progress.current} / {progress.total}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-150"
                  style={{
                    width: `${Math.round((progress.current / Math.max(1, progress.total)) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" disabled={importing} onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            disabled={importing || selectedIds.size === 0}
            onClick={() => void handleImport()}
          >
            <Check className="h-4 w-4" />
            {importing
              ? t("songImport.importingBtn", {
                  current: progress?.current ?? 0,
                  total: progress?.total ?? selectedIds.size,
                })
              : t("songImport.importBtn", { count: selectedIds.size })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
