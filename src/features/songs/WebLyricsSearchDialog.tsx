import React, { useEffect, useMemo, useState } from "react";
import {
  Clock,
  Download,
  Globe,
  Layers,
  Loader2,
  Music,
  Search,
  ShieldAlert,
  Wifi,
  WifiOff,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { useOnlineStatus } from "@/lib/useOnlineStatus";
import { buildSlidesFromWebLyrics, formatTrackDuration } from "@/lib/lrcParser";
import type { EditableSlide } from "@/lib/slideEditorParser";
import { showErrorDialog } from "@/stores/useNotificationStore";
import { Badge } from "@/components/ui/badge";
import { ListSkeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/ui/empty-state";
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
import type { LyricsApiSource, WebLyricsResult } from "@/types/models";

export interface WebLyricsImportPayload {
  title: string;
  artist: string;
  slides: EditableSlide[];
  appliedTimings: boolean;
  sourceName: string;
}

interface WebLyricsSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialQuery?: string;
  initialArtist?: string;
  maxLinesPerSlide?: number;
  maxCharsPerLine?: number;
  onImport: (payload: WebLyricsImportPayload) => void;
}

export const WebLyricsSearchDialog: React.FC<WebLyricsSearchDialogProps> = ({
  open,
  onOpenChange,
  initialQuery = "",
  initialArtist = "",
  maxLinesPerSlide = 4,
  maxCharsPerLine = 30,
  onImport,
}) => {
  const isOnline = useOnlineStatus();
  const [sources, setSources] = useState<LyricsApiSource[]>([]);
  const [selectedSourceUuid, setSelectedSourceUuid] = useState<string>("all");
  const [query, setQuery] = useState(initialQuery);
  const [artist, setArtist] = useState(initialArtist);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState<WebLyricsResult[]>([]);
  const [selectedResultKey, setSelectedResultKey] = useState<string | null>(null);
  const [applyTimings, setApplyTimings] = useState(true);
  const [previewTab, setPreviewTab] = useState<"slides" | "raw">("slides");

  useEffect(() => {
    if (!open) return;
    setQuery(initialQuery);
    setArtist(initialArtist);
    void api
      .listLyricsApiSources()
      .then((list) => {
        const activeList = list.filter((s) => s.active);
        setSources(activeList);
        if (
          selectedSourceUuid !== "all" &&
          !activeList.some((s) => s.uuid === selectedSourceUuid)
        ) {
          setSelectedSourceUuid("all");
        }
      })
      .catch(() => {
        setSources([]);
      });
  }, [open]);

  const selectedResult = useMemo(() => {
    if (!selectedResultKey) return results[0] ?? null;
    return (
      results.find((r) => `${r.sourceUuid}:${r.externalId}` === selectedResultKey) ??
      results[0] ??
      null
    );
  }, [results, selectedResultKey]);

  const previewSlides = useMemo(() => {
    if (!selectedResult) return [];
    return buildSlidesFromWebLyrics({
      plainLyrics: selectedResult.plainLyrics,
      syncedLyrics: selectedResult.syncedLyrics,
      trackDurationSeconds: selectedResult.durationSeconds,
      applyTimings: applyTimings && selectedResult.hasSyncedTimings,
      maxLinesPerSlide,
      maxCharsPerLine,
    });
  }, [selectedResult, applyTimings, maxLinesPerSlide, maxCharsPerLine]);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (query.trim().length < 2) {
      showErrorDialog(
        "Búsqueda demasiado corta",
        "Escribe al menos 2 caracteres del título o frase de la canción."
      );
      return;
    }
    setSearching(true);
    setHasSearched(true);
    try {
      const list = await api.searchWebLyrics({
        query: query.trim(),
        artist: artist.trim() || null,
        sourceUuid: selectedSourceUuid === "all" ? null : selectedSourceUuid,
      });
      setResults(list);
      setSelectedResultKey(list[0] ? `${list[0].sourceUuid}:${list[0].externalId}` : null);
    } catch (err) {
      setResults([]);
      setSelectedResultKey(null);
      showErrorDialog("Error al buscar letras en la web", err);
    } finally {
      setSearching(false);
    }
  };

  const handleImportSelected = () => {
    if (!selectedResult || previewSlides.length === 0) return;
    onImport({
      title: selectedResult.title,
      artist: selectedResult.artist,
      slides: previewSlides,
      appliedTimings: applyTimings && selectedResult.hasSyncedTimings,
      sourceName: selectedResult.sourceName,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl h-[82vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 flex-wrap">
            <Globe className="h-4 w-4 text-primary" />
            Buscar letras en la web
            <Badge variant="outline" className="text-[10px]">
              Solo Administrador
            </Badge>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                isOnline
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              }`}
            >
              {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {isOnline ? "Con internet" : "Sin internet"}
            </span>
          </DialogTitle>
          <DialogDescription>
            Consulta tus fuentes API configuradas (como LRCLIB) para importar letra dividida en diapositivas y tiempos sincronizados (LRC).
          </DialogDescription>
        </DialogHeader>

        {!isOnline && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2 flex items-center gap-2.5 text-[11px] text-destructive">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              <strong>Sin conexión a internet.</strong> Conéctate a la red para buscar letras en tus fuentes API.
            </span>
          </div>
        )}

        {/* Search Bar */}
        <form
          onSubmit={(e) => void handleSearch(e)}
          className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_180px_auto] gap-2.5 items-end"
        >
          <div className="space-y-1">
            <Label className="text-[11px]">Título o frase</Label>
            <Input
              leftIcon={<Search />}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ej. Renuévame, Cuán grande es Él…"
              autoFocus
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Artista / Autor (opcional)</Label>
            <Input
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              placeholder="Ej. Marcos Witt"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px]">Fuente API</Label>
            <Select value={selectedSourceUuid} onValueChange={setSelectedSourceUuid}>
              <SelectTrigger>
                <SelectValue placeholder="Todas las activas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las activas ({sources.length})</SelectItem>
                {sources.map((src) => (
                  <SelectItem key={src.uuid} value={src.uuid}>
                    {src.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            type="submit"
            disabled={searching || sources.length === 0 || !isOnline}
            title={!isOnline ? "Sin conexión a internet" : undefined}
          >
            {searching ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            Buscar
          </Button>
        </form>

        {/* Body: Results list + Preview */}
        <div className="flex-1 min-h-0 grid grid-cols-[minmax(250px,0.9fr)_minmax(0,1.3fr)] gap-4 overflow-hidden mt-1">
          {/* Left: Results */}
          <div className="rounded-xl border border-border/80 bg-muted/20 flex flex-col min-h-0 overflow-hidden">
            <div className="px-3 py-2 border-b border-border/60 flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
              <span>Resultados</span>
              <span className="tabular-nums">{results.length}</span>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5">
              {searching ? (
                <div className="space-y-2 p-1">
                  <div className="flex items-center gap-2 text-[11px] text-muted-foreground px-1">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                    <span>Consultando fuentes API…</span>
                  </div>
                  <ListSkeleton rows={5} />
                </div>
              ) : results.length === 0 ? (
                <div className="py-10 px-3 text-center text-xs text-muted-foreground">
                  {sources.length === 0
                    ? "No hay fuentes API activas. Configura una en Configuración → APIs de Letras Web."
                    : hasSearched
                      ? "No se encontraron letras para esa búsqueda. Prueba simplificando el título o el artista."
                      : "Escribe el título de una canción y presiona Buscar."}
                </div>
              ) : (
                results.map((item) => {
                  const key = `${item.sourceUuid}:${item.externalId}`;
                  const active = selectedResult && `${selectedResult.sourceUuid}:${selectedResult.externalId}` === key;
                  const durStr = formatTrackDuration(item.durationSeconds);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedResultKey(key)}
                      className={`w-full text-left rounded-xl p-2.5 border transition-colors ${
                        active
                          ? "border-primary bg-primary/10"
                          : "border-transparent bg-card/70 hover:bg-accent/60"
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{item.title}</div>
                      <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                        {item.artist}
                        {item.album ? ` · ${item.album}` : ""}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                        <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                          {item.sourceName}
                        </Badge>
                        {item.hasSyncedTimings && (
                          <Badge
                            variant="outline"
                            className="text-[9px] px-1.5 py-0 border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                          >
                            <Clock className="h-2.5 w-2.5 mr-0.5" /> Tiempos LRC
                          </Badge>
                        )}
                        {durStr && (
                          <span className="text-[10px] text-muted-foreground tabular-nums ml-auto">
                            {durStr}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Preview */}
          <div className="rounded-xl border border-border/80 bg-card/60 flex flex-col min-h-0 overflow-hidden">
            {selectedResult ? (
              <>
                <div className="px-3.5 py-2.5 border-b border-border/60 flex items-center justify-between gap-2 flex-wrap">
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate flex items-center gap-1.5">
                      <Music className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{selectedResult.title}</span>
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {selectedResult.artist}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 rounded-lg bg-muted/60 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPreviewTab("slides")}
                      className={`px-2 py-1 rounded-md font-medium transition-colors ${
                        previewTab === "slides"
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Diapositivas ({previewSlides.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab("raw")}
                      className={`px-2 py-1 rounded-md font-medium transition-colors ${
                        previewTab === "raw"
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Texto / LRC
                    </button>
                  </div>
                </div>

                {selectedResult.hasSyncedTimings && (
                  <div className="px-3.5 py-2 border-b border-border/60 bg-emerald-500/5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-[11px]">
                      <Clock className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      <span>
                        Aplicar tiempos sincronizados (LRC) como duración automática de cada diapositiva
                      </span>
                    </div>
                    <Switch checked={applyTimings} onCheckedChange={setApplyTimings} />
                  </div>
                )}

                <div className="flex-1 min-h-0 overflow-y-auto p-3.5">
                  {previewTab === "slides" ? (
                    <div className="space-y-2.5">
                      {previewSlides.map((slide, idx) => (
                        <div
                          key={slide.tempId}
                          className="rounded-xl border border-border/70 bg-background/70 p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                              <Layers className="h-3 w-3 text-primary" />
                              {idx + 1}. {slide.section}
                            </span>
                            {slide.durationSeconds != null && (
                              <Badge
                                variant="outline"
                                className="text-[10px] tabular-nums border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                              >
                                <Clock className="h-2.5 w-2.5 mr-1" />
                                {slide.durationSeconds}s
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs whitespace-pre-wrap leading-relaxed">
                            {slide.text}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <pre className="text-xs font-mono whitespace-pre-wrap leading-relaxed text-muted-foreground">
                      {applyTimings && selectedResult.syncedLyrics
                        ? selectedResult.syncedLyrics
                        : selectedResult.plainLyrics}
                    </pre>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center p-6">
                <EmptyState
                  icon={<Globe className="h-6 w-6" />}
                  title="Vista previa de letra"
                  description="Selecciona un resultado de la izquierda para previsualizar las diapositivas y sus tiempos LRC antes de importar."
                />
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-border/60">
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            <span>
              El uso y proyección de letras protegidas es responsabilidad de la iglesia/usuario (ej. licencia CCLI).
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleImportSelected}
              disabled={!selectedResult || previewSlides.length === 0}
            >
              <Download className="h-3.5 w-3.5" />
              Importar al editor
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
