import React, { useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, FileText, Upload } from "lucide-react";
import { api } from "@/lib/tauriApi";
import {
  normalizeSongTitleKey,
  parseSongFile,
  type ParsedImportedSong,
} from "@/lib/songImporter";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/primitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Language, SongSummary, Tone } from "@/types/models";

interface SongBatchImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingSongs: SongSummary[];
  languages: Language[];
  tones: Tone[];
  onImported: () => Promise<void>;
}

export const SongBatchImportDialog: React.FC<SongBatchImportDialogProps> = ({
  open,
  onOpenChange,
  existingSongs,
  languages,
  tones,
  onImported,
}) => {
  const maxCharsPerLine = useProjectionStore((s) => s.maxCharsPerLine);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [parsed, setParsed] = useState<ParsedImportedSong[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState(false);

  const existingTitleSet = useMemo(
    () => new Set(existingSongs.map((s) => normalizeSongTitleKey(s.title))),
    [existingSongs]
  );

  const defaultSpanishUuid = useMemo(() => {
    const es = languages.find((l) => {
      const n = l.name
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      return n === "espanol" || n === "spanish";
    });
    return es?.uuid ?? languages[0]?.uuid ?? null;
  }, [languages]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const next: ParsedImportedSong[] = [];
    for (const file of Array.from(files)) {
      try {
        const text = await file.text();
        const song = parseSongFile(file.name, text, maxCharsPerLine);
        if (song.slides.length > 0) {
          next.push(song);
        }
      } catch {
        // skip unreadable file
      }
    }
    setParsed(next);
    setSelectedIds(
      new Set(
        next
          .filter((s) => !existingTitleSet.has(normalizeSongTitleKey(s.title)))
          .map((s) => s.id)
      )
    );
  };

  const handleImport = async () => {
    const toImport = parsed.filter((s) => selectedIds.has(s.id));
    if (toImport.length === 0) return;
    setImporting(true);
    let okCount = 0;
    try {
      for (const item of toImport) {
        const matchedTone = item.toneName
          ? tones.find((t) => t.name.toLowerCase() === item.toneName!.toLowerCase())
          : undefined;
        await api.saveSong({
          title: item.title,
          languageUuid: defaultSpanishUuid,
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
      }
      await onImported();
      notifySuccess(
        "Importación completada",
        `Se importaron ${okCount} canción${okCount === 1 ? "" : "es"} al himnario.`
      );
      setParsed([]);
      setSelectedIds(new Set());
      onOpenChange(false);
    } catch (err) {
      showErrorDialog("Error al importar canciones", err);
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v && !importing) {
          setParsed([]);
          setSelectedIds(new Set());
        }
        onOpenChange(v);
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-primary" />
            Importar canciones en lote
          </DialogTitle>
          <DialogDescription>
            Selecciona uno o varios archivos <strong>.txt</strong>,{" "}
            <strong>.cho / .chordpro</strong> o <strong>OpenLyrics .xml</strong>. Las canciones
            duplicadas se desmarcan automáticamente.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".txt,.cho,.chordpro,.chopro,.pro,.xml"
            className="hidden"
            onChange={(e) => void handleFilesSelected(e.target.files)}
          />
          <Button
            type="button"
            variant="outlinePrimary"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            Elegir archivos (.txt, .cho, .xml)
          </Button>

          {parsed.length > 0 && (
            <div className="rounded-xl border border-border/80 divide-y divide-border/60 max-h-[320px] overflow-y-auto">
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
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold truncate">{item.title}</span>
                        <Badge variant="secondary" className="text-[9.5px] uppercase">
                          {item.format}
                        </Badge>
                        {isDup && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0 text-[10px] font-semibold text-amber-500">
                            <AlertTriangle className="h-2.5 w-2.5" /> Posible duplicado
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {item.slides.length} slides
                        {item.authors.length > 0 ? ` • ${item.authors.join(", ")}` : ""}
                        {item.toneName ? ` • Tono ${item.toneName}` : ""}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={importing || selectedIds.size === 0}
            onClick={() => void handleImport()}
          >
            <Check className="h-4 w-4" />
            {importing
              ? "Importando..."
              : `Importar (${selectedIds.size})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
