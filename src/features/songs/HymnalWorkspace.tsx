import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckSquare,
  Copy,
  Download,
  Eye,
  FileDown,
  FileEdit,
  FileText,
  GitBranch,
  GitCompareArrows,
  Globe,
  Heart,
  History,
  Info,
  Layers,
  Link2,
  LocateFixed,
  MoreVertical,
  Music,
  Pencil,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  SquarePen,
  Trash2,
  Upload,
  X,
  Youtube,
} from "lucide-react";
import { open as openFileDialog, save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { api } from "@/lib/tauriApi";
import {
  formatSongAsChordPro,
  formatSongAsPlainText,
  formatSongsBundle,
  sanitizeSongFileName,
} from "@/lib/songExporter";
import { hasChordTokens, parseChordProLine, stripChords, transposeChord } from "@/lib/chordpro";
import { applySlideLineFormatting, buildSongSlideSequence } from "@/lib/slides";
import { resolveModuleStyle } from "@/lib/visorStyles";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore, useLiveProjectionPayload } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { LocalVisorStage } from "@/features/projector/LocalVisorStage";
import { ProjectionStyleControls } from "@/features/projector/ProjectionStyleControls";
import { SongMediaBar } from "@/features/songs/SongMediaBar";
import { SongEditorWorkspace } from "@/features/songs/SongEditorWorkspace";
import { SongBatchImportDialog } from "@/features/songs/SongBatchImportDialog";
import { DuplicateSongsDialog } from "@/features/songs/DuplicateSongsDialog";
import { SongVersionHistoryDialog } from "@/features/songs/SongVersionHistoryDialog";
import { SongPropertiesDialog } from "@/features/songs/SongPropertiesDialog";
import {
  WebLyricsSearchDialog,
  type WebLyricsImportPayload,
} from "@/features/songs/WebLyricsSearchDialog";
import { SongAvatar } from "@/components/songs/SongAvatar";
import { Button, RoundIconButton } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge, Input, Textarea } from "@/components/ui/primitives";
import { Label } from "@/components/ui/label";
import { openContextMenu, type ContextMenuEntry } from "@/components/ui/context-menu";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { InputGroupAddon } from "@/components/ui/input-group";
import { ShortcutKbd } from "@/components/ui/kbd";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { TablePagination } from "@/components/ui/table-pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatLocalDateTimeEs, formatRelativeTimeEs } from "@/lib/utils";
import type {
  Language,
  MusicGenre,
  Song,
  SongSource,
  SongSummary,
  SongType,
  Tag,
  Tone,
} from "@/types/models";

function extractCodeLetter(code?: string | null): string | null {
  if (!code) return null;
  const trimmed = code.trim();
  if (trimmed.startsWith("#")) return "#";
  const normalized = trimmed.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const match = normalized.match(/[A-Za-z]/);
  return match ? match[0].toUpperCase() : null;
}

type HymnalQuickFilter = "all" | "favorites" | "drafts" | `code:${string}`;

let lastAutoProjectedSongSeq = 0;

export const HymnalWorkspace: React.FC = () => {
  const {
    activeUser,
    activeTab,
    church,
    selectedSongUuid,
    songOpenSeq,
    setSelectedSongUuid,
    setViewProgress,
    setBreadcrumbSubLabel,
  } = useAppStore();
  const focusSearchShortcut = useShortcutsStore((s) => s.shortcuts.focus_search);
  const {
    slides: liveSlides,
    slideIndex: liveIndex,
    source: liveSource,
    preferences,
    projectorOpen,
    maxCharsPerLine,
    maxLinesPerSlide,
    transposeSemitones,
    autoplayActive,
    autoplayRemainingSeconds,
    scrollRatio,
    projectSlides,
    setAutoplayActive,
    setScrollRatio,
    addToQuickQueue,
  } = useProjectionStore();
  const livePayload = useLiveProjectionPayload();

  const canEdit = activeUser?.role === "Administrator" || activeUser?.role === "Editor";
  const isAdmin = activeUser?.role === "Administrator";

  // Left panel filters
  const [query, setQuery] = useState("");
  const [quickFilter, setQuickFilter] = useState<HymnalQuickFilter>("all");
  const [includeDeleted, setIncludeDeleted] = useState(false);

  const [songs, setSongs] = useState<SongSummary[]>([]);
  const [checkedUuids, setCheckedUuids] = useState<Set<string>>(() => new Set());
  const [selectionMode, setSelectionMode] = useState(false);
  const [songPage, setSongPage] = useState(1);
  const songPageSize = 20;
  const [songTypes, setSongTypes] = useState<SongType[]>([]);
  const [musicGenres, setMusicGenres] = useState<MusicGenre[]>([]);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [tones, setTones] = useState<Tone[]>([]);
  const [availableTags, setAvailableTags] = useState<Tag[]>([]);
  const [availableSources, setAvailableSources] = useState<SongSource[]>([]);
  const [activeSong, setActiveSong] = useState<Song | null>(null);

  // Left-side Vista Previa drawer state
  const [previewDrawerOpen, setPreviewDrawerOpen] = useState(false);
  const [previewSong, setPreviewSong] = useState<Song | null>(null);
  const [previewTranspose, setPreviewTranspose] = useState(0);
  const [previewFontSize, setPreviewFontSize] = useState(15);

  // Center mode: presentation vs simple view (chords) vs editor
  const [viewMode, setViewMode] = useState<"presentation" | "simple" | "editor">("presentation");
  const [simpleFontSize, setSimpleFontSize] = useState(16);

  // Timing recorder
  const [recordingTimings, setRecordingTimings] = useState(false);
  const recordedTimingsRef = useRef<Map<string, number>>(new Map());
  const lastSlideTimestampRef = useRef<number>(Date.now());

  // YouTube URL modal
  const [youtubeModalOpen, setYoutubeModalOpen] = useState(false);
  const [batchImportOpen, setBatchImportOpen] = useState(false);
  const [duplicatesOpen, setDuplicatesOpen] = useState(false);
  const [licenseDeleteSongTarget, setLicenseDeleteSongTarget] = useState<SongSummary | null>(null);
  const [licenseDeletePassword, setLicenseDeletePassword] = useState("");
  const [licenseDeleteReason, setLicenseDeleteReason] = useState("");
  const [licenseDeletingSong, setLicenseDeletingSong] = useState(false);
  const [versionHistoryTarget, setVersionHistoryTarget] = useState<{
    uuid: string;
    title: string;
  } | null>(null);
  const [propertiesSongUuid, setPropertiesSongUuid] = useState<string | null>(null);
  const [youtubeUrlDraft, setYoutubeUrlDraft] = useState("");
  const [savingYoutube, setSavingYoutube] = useState(false);

  // Express single-slide edit modal
  const [expressEditSlide, setExpressEditSlide] = useState<{
    slideUuid: string;
    slideNumber: number;
    section: string;
    text: string;
  } | null>(null);
  const [savingExpressSlide, setSavingExpressSlide] = useState(false);
  const [maxPdfSongs, setMaxPdfSongs] = useState(10);
  const [webLyricsEnabled, setWebLyricsEnabled] = useState(true);
  const [webLyricsOpen, setWebLyricsOpen] = useState(false);
  const [editorWebDraft, setEditorWebDraft] = useState<WebLyricsImportPayload | null>(null);
  const [printSongs, setPrintSongs] = useState<Song[]>([]);

  // Editor target song (null = new song)
  const [editorTargetSong, setEditorTargetSong] = useState<Song | null>(null);
  const [editorVersionSource, setEditorVersionSource] = useState<Song | null>(null);

  const openExpressSlideEdit = (slideUuid: string, slideNumber: number) => {
    if (!activeSong || !canEdit || activeSong.deletedAt) return;
    const sourceSlide = activeSong.slides.find((s) => s.uuid === slideUuid);
    if (!sourceSlide) return;
    setExpressEditSlide({
      slideUuid: sourceSlide.uuid,
      slideNumber,
      section: sourceSlide.section || "",
      text: sourceSlide.chordText || sourceSlide.text,
    });
  };

  const handleSaveExpressSlide = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeSong || !expressEditSlide || savingExpressSlide) return;
    const rawText = expressEditSlide.text.replace(/\r\n/g, "\n").trim();
    if (!rawText) {
      showErrorDialog("Diapositiva vacía", "Escribe el texto de la diapositiva antes de guardar.");
      return;
    }
    setSavingExpressSlide(true);
    try {
      const updatedSlides = activeSong.slides.map((s, index) => {
        if (s.uuid !== expressEditSlide.slideUuid) {
          return {
            uuid: s.uuid,
            sortOrder: index + 1,
            section: s.section,
            text: s.text,
            chordText: s.chordText ?? null,
            durationSeconds: s.durationSeconds ?? null,
            mixTitle: s.mixTitle ?? null,
            tone: s.tone ?? null,
          };
        }
        return {
          uuid: s.uuid,
          sortOrder: index + 1,
          section: expressEditSlide.section.trim() || s.section || "Letra",
          text: stripChords(rawText),
          chordText: hasChordTokens(rawText) ? rawText : null,
          durationSeconds: s.durationSeconds ?? null,
          mixTitle: s.mixTitle ?? null,
          tone: s.tone ?? null,
        };
      });

      const saved = await api.saveSong({
        uuid: activeSong.uuid,
        code: activeSong.code ?? null,
        title: activeSong.title,
        songTypeUuid: activeSong.songTypeUuid ?? null,
        languageUuid: activeSong.languageUuid ?? null,
        toneId: activeSong.toneId ?? null,
        number: activeSong.number ?? null,
        page: activeSong.page ?? null,
        notes: activeSong.notes ?? null,
        isMix: activeSong.isMix,
        isNote: activeSong.isNote,
        isDraft: activeSong.isDraft,
        visible: activeSong.visible,
        editable: activeSong.editable,
        deletable: activeSong.deletable,
        publicDomain: activeSong.publicDomain,
        copyright: activeSong.copyright ?? null,
        ccliSong: activeSong.ccliSong ?? null,
        videoUrl: activeSong.videoUrl ?? null,
        authorNames: activeSong.authors.map((a) => a.name),
        tagUuids: activeSong.tags.map((t) => t.uuid),
        slides: updatedSlides,
        sources: (activeSong.sources ?? []).map((src) => ({
          sourceUuid: src.sourceUuid,
          isPrimary: src.isPrimary,
          values: src.values,
        })),
      });

      setActiveSong(saved);
      if (isThisSongLive) {
        const rebuilt = applySlideLineFormatting(
          buildSongSlideSequence(saved, church?.ccliNumber),
          {
            enforceMaxCharsPerLine: enforceMaxChars,
            maxCharsPerLine,
            splitLongSlides,
            maxLinesPerSlide,
          }
        );
        const safeIdx = Math.min(liveIndex, Math.max(0, rebuilt.length - 1));
        projectSlides("song", rebuilt, safeIdx, {
          songTitle: saved.title,
          songTone: saved.toneName ?? null,
        });
      }
      setExpressEditSlide(null);
      notifySuccess("Diapositiva actualizada", `Cambios guardados en "${saved.title}".`);
      void refreshSongs();
    } catch (err) {
      showErrorDialog("Error al guardar diapositiva", err);
    } finally {
      setSavingExpressSlide(false);
    }
  };

  useEffect(() => {
    const loadSystemParams = () => {
      void api
        .listSystemParameters()
        .then((params) => {
          const p = params.find((item) => item.key === "max_canciones_exportar_pdf");
          const parsed = Number(p?.value);
          if (Number.isFinite(parsed) && parsed >= 1) {
            setMaxPdfSongs(Math.min(100, Math.floor(parsed)));
          }
          const webParam = params.find((item) => item.key === "busqueda_letras_web_habilitada");
          if (webParam) {
            setWebLyricsEnabled(webParam.value.trim().toLowerCase() === "true");
          }
        })
        .catch(() => {});
    };
    loadSystemParams();
    window.addEventListener("himnario:system-params-updated", loadSystemParams);
    return () => window.removeEventListener("himnario:system-params-updated", loadSystemParams);
  }, []);

  useEffect(() => {
    const onAfterPrint = () => setPrintSongs([]);
    window.addEventListener("afterprint", onAfterPrint);
    return () => window.removeEventListener("afterprint", onAfterPrint);
  }, []);

  useEffect(() => {
    if (activeTab !== "hymnal" && printSongs.length > 0) {
      setPrintSongs([]);
    }
  }, [activeTab, printSongs.length]);

  const handleExportSongsPdf = async (uuids: string[]) => {
    if (uuids.length === 0) return;
    if (uuids.length > maxPdfSongs) {
      showErrorDialog(
        "Límite de exportación excedido",
        `Solo puedes exportar hasta ${maxPdfSongs} canciones a la vez (seleccionaste ${uuids.length}). Puedes cambiar este límite en Configuración → Parámetros.`
      );
      return;
    }
    try {
      const defaultName =
        uuids.length === 1
          ? `${sanitizeSongFileName(
              songs.find((s) => s.uuid === uuids[0])?.title ||
                activeSong?.title ||
                "cancion"
            )}.pdf`
          : `himnario_${uuids.length}_canciones.pdf`;
      const targetPath = await saveFileDialog({
        defaultPath: defaultName,
        filters: [{ name: "Documento PDF", extensions: ["pdf"] }],
      });
      if (!targetPath) return;
      await api.exportSongsPdf(uuids, targetPath);
      notifySuccess(
        "PDF exportado",
        uuids.length === 1
          ? `Canción exportada en ${targetPath}`
          : `${uuids.length} canciones exportadas en ${targetPath}`
      );
    } catch (err) {
      showErrorDialog("No se pudo exportar a PDF", err);
    }
  };

  const handlePrintSongs = async (uuids: string[]) => {
    if (uuids.length === 0) return;
    if (uuids.length > maxPdfSongs) {
      showErrorDialog(
        "Límite de impresión excedido",
        `Solo puedes imprimir hasta ${maxPdfSongs} canciones a la vez (seleccionaste ${uuids.length}). Puedes cambiar este límite en Configuración → Parámetros.`
      );
      return;
    }
    try {
      const loaded = await Promise.all(
        uuids.map((u) =>
          activeSong && activeSong.uuid === u ? Promise.resolve(activeSong) : api.getSong(u)
        )
      );
      setPrintSongs(loaded);
      window.requestAnimationFrame(() => {
        window.setTimeout(async () => {
          try {
            await api.printCurrentWindow();
          } catch {
            window.print();
          }
        }, 120);
      });
    } catch (err) {
      setPrintSongs([]);
      showErrorDialog("No se pudo preparar la impresión", err);
    }
  };

  const refreshCatalogs = async () => {
    const [t, g, l, tn, tg, src] = await Promise.all([
      api.listSongTypes(),
      api.listMusicGenres(),
      api.listLanguages(),
      api.listTones(),
      api.listTags(),
      api.listSongSources(false, false),
    ]);
    setSongTypes(t);
    setMusicGenres(g);
    setLanguages(l);
    setTones(tn);
    setAvailableTags(tg);
    setAvailableSources(src);
  };

  const prevTabRef = useRef(activeTab);

  // Initial load on mount; only re-fetch catalogs/songs when returning from management/settings tabs
  useEffect(() => {
    void refreshCatalogs();
  }, []);

  useEffect(() => {
    const prev = prevTabRef.current;
    prevTabRef.current = activeTab;
    if (activeTab === "hymnal" && prev !== "hymnal" && prev !== "bible") {
      void refreshCatalogs();
      void refreshSongs();
      if (selectedSongUuid) {
        void api.getSong(selectedSongUuid).then(setActiveSong).catch(() => {});
      }
    }
  }, [activeTab]);

  const refreshSongs = async () => {
    const list = await api.searchSongs({
      query: query.trim() || undefined,
      includeDrafts: canEdit,
      includeDeleted,
    });
    setSongs(list);
  };

  useEffect(() => {
    setSongPage(1);
    const timer = window.setTimeout(() => {
      void refreshSongs();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [query, includeDeleted, canEdit]);

  useEffect(() => {
    setSongPage(1);
  }, [quickFilter]);

  const publishedSongs = useMemo(
    () => (includeDeleted ? songs : songs.filter((s) => !s.isDraft)),
    [songs, includeDeleted]
  );

  const favoritesCount = useMemo(
    () => publishedSongs.filter((s) => s.isFavorite).length,
    [publishedSongs]
  );

  const draftsCount = useMemo(
    () => songs.filter((s) => s.isDraft).length,
    [songs]
  );

  const codeLetters = useMemo(() => {
    const set = new Set<string>();
    for (const s of publishedSongs) {
      const letter = extractCodeLetter(s.code);
      if (letter) set.add(letter);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [publishedSongs]);

  const filteredSongs = useMemo(() => {
    if (quickFilter === "all") return publishedSongs;
    if (quickFilter === "favorites") return publishedSongs.filter((s) => s.isFavorite);
    if (quickFilter === "drafts") return songs.filter((s) => s.isDraft);
    if (quickFilter.startsWith("code:")) {
      const letter = quickFilter.slice(5);
      return publishedSongs.filter((s) => extractCodeLetter(s.code) === letter);
    }
    return publishedSongs;
  }, [publishedSongs, songs, quickFilter]);

  const paginatedSongs = useMemo(() => {
    const start = (songPage - 1) * songPageSize;
    return filteredSongs.slice(start, start + songPageSize);
  }, [filteredSongs, songPage]);

  const skipNextSelectionLoadRef = useRef<string | null>(null);

  const hymnalInternalStyle = useMemo(
    () => resolveModuleStyle(preferences, "hymnal", "internal"),
    [preferences]
  );
  const hymnalProjectorStyle = useMemo(
    () => resolveModuleStyle(preferences, "hymnal", "projector"),
    [preferences]
  );
  const enforceMaxChars =
    hymnalInternalStyle.enforceMaxCharsPerLine ||
    (projectorOpen && hymnalProjectorStyle.enforceMaxCharsPerLine);
  const splitLongSlides =
    hymnalInternalStyle.splitLongSlides ||
    (projectorOpen && hymnalProjectorStyle.splitLongSlides);

  const autoProjectCfgRef = useRef({
    ccliNumber: church?.ccliNumber,
    enforceMaxChars,
    maxCharsPerLine,
    splitLongSlides,
    maxLinesPerSlide,
    transposeSemitones,
    viewMode,
  });
  autoProjectCfgRef.current = {
    ccliNumber: church?.ccliNumber,
    enforceMaxChars,
    maxCharsPerLine,
    splitLongSlides,
    maxLinesPerSlide,
    transposeSemitones,
    viewMode,
  };

  useEffect(() => {
    if (!selectedSongUuid) {
      setActiveSong(null);
      return;
    }
    if (skipNextSelectionLoadRef.current === selectedSongUuid) {
      skipNextSelectionLoadRef.current = null;
      return;
    }
    const shouldAutoProject = songOpenSeq > lastAutoProjectedSongSeq;
    if (shouldAutoProject) {
      lastAutoProjectedSongSeq = songOpenSeq;
    }
    let cancelled = false;
    void api.getSong(selectedSongUuid).then((song) => {
      if (cancelled) return;
      setActiveSong(song);
      setViewMode((prev) => (prev === "editor" ? "editor" : "presentation"));
      void api.recordUserActivity("song", song.uuid, song.title);

      const cfg = autoProjectCfgRef.current;
      if (shouldAutoProject && cfg.viewMode !== "editor") {
        const formatted = applySlideLineFormatting(
          buildSongSlideSequence(song, cfg.ccliNumber),
          {
            enforceMaxCharsPerLine: cfg.enforceMaxChars,
            maxCharsPerLine: cfg.maxCharsPerLine,
            splitLongSlides: cfg.splitLongSlides,
            maxLinesPerSlide: cfg.maxLinesPerSlide,
          }
        );
        if (formatted.length > 0) {
          const proj = useProjectionStore.getState();
          const alreadyLiveThisSong =
            proj.source === "song" &&
            proj.panicMode !== "screensaver" &&
            proj.slides[0]?.id === formatted[0]?.id;
          if (!alreadyLiveThisSong) {
            const matchedColor =
              song.songTypeColor ??
              songTypes.find((t) => t.uuid === song.songTypeUuid)?.color ??
              null;
            proj.projectSlides("song", formatted, 0, {
              songTitle: song.title,
              songTone: song.toneName,
              songTypeColor: matchedColor,
              songIsMix: song.isMix,
              transposeSemitones: cfg.transposeSemitones,
            });
            void api.recordSongView(song.uuid).catch(() => {});
          }
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedSongUuid, songOpenSeq]);

  const songSlides = useMemo(() => {
    if (!activeSong) return [];
    const base = buildSongSlideSequence(activeSong, church?.ccliNumber);
    return applySlideLineFormatting(base, {
      enforceMaxCharsPerLine: enforceMaxChars,
      maxCharsPerLine,
      splitLongSlides,
      maxLinesPerSlide,
    });
  }, [
    activeSong,
    church?.ccliNumber,
    enforceMaxChars,
    maxCharsPerLine,
    splitLongSlides,
    maxLinesPerSlide,
  ]);

  const sectionJumpTargets = useMemo(() => {
    const seen = new Set<string>();
    const targets: { label: string; slideIndex: number }[] = [];
    songSlides.forEach((slide, idx) => {
      if (slide.kind === "cover" || slide.kind === "end") return;
      const raw = (slide.section || "").trim();
      if (!raw) return;
      const key = raw.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      targets.push({ label: raw, slideIndex: idx });
    });
    return targets;
  }, [songSlides]);

  const isThisSongLive =
    livePayload.source === "song" &&
    livePayload.panicMode !== "screensaver" &&
    songSlides.length > 0 &&
    liveSlides[0]?.id === songSlides[0]?.id;

  // Keep live projection slides in sync when line-limit / split toggles change mid-song
  const lastLiveFormatSigRef = useRef<string>("");
  useEffect(() => {
    if (!isThisSongLive || !activeSong || songSlides.length === 0) return;
    const sig = `${activeSong.uuid}:${enforceMaxChars}:${maxCharsPerLine}:${splitLongSlides}:${maxLinesPerSlide}:${songSlides.length}`;
    if (lastLiveFormatSigRef.current === sig) return;
    lastLiveFormatSigRef.current = sig;
    // Only re-project if slide list actually differs from what's currently live
    const differs =
      liveSlides.length !== songSlides.length ||
      liveSlides.some((s, i) => s.id !== songSlides[i]?.id || s.text !== songSlides[i]?.text);
    if (differs) {
      const matchedColor =
        activeSong.songTypeColor ??
        songTypes.find((t) => t.uuid === activeSong.songTypeUuid)?.color ??
        null;
      projectSlides("song", songSlides, Math.min(liveIndex, songSlides.length - 1), {
        songTitle: activeSong.title,
        songTone: activeSong.toneName,
        songTypeColor: matchedColor,
        songIsMix: activeSong.isMix,
        transposeSemitones,
      });
    }
  }, [
    isThisSongLive,
    activeSong,
    songSlides,
    enforceMaxChars,
    maxCharsPerLine,
    splitLongSlides,
    maxLinesPerSlide,
  ]);

  const requestCloseActiveSong = async () => {
    if (!activeSong) return;
    const projState = useProjectionStore.getState();
    const isProjected =
      isThisSongLive || projState.mediaOverlay?.songUuid === activeSong.uuid;
    const ok = await confirmAction({
      title: "¿Cerrar canción?",
      description: `Se cerrará "${activeSong.title}"${
        isProjected ? " y se quitará del visor externo." : "."
      }`,
      confirmLabel: "Cerrar canción",
      cancelLabel: "Seguir viendo",
      variant: "destructive",
    });
    if (!ok) return;
    const latestProjState = useProjectionStore.getState();
    if (isThisSongLive || latestProjState.mediaOverlay?.songUuid === activeSong.uuid) {
      latestProjState.clearScreen();
    }
    setSelectedSongUuid(null);
  };

  useEffect(() => {
    const onCloseActiveItem = (e: Event) => {
      const tab = (e as CustomEvent<string>).detail;
      if (tab !== "hymnal" || viewMode === "editor" || !activeSong) return;
      void requestCloseActiveSong();
    };
    window.addEventListener("himnario:close-active-item", onCloseActiveItem);
    return () => window.removeEventListener("himnario:close-active-item", onCloseActiveItem);
  }, [activeSong, isThisSongLive, setSelectedSongUuid, viewMode]);

  useEffect(() => {
    const onToggleAutoplay = () => {
      handleToggleAutoplay();
    };
    window.addEventListener("himnario:toggle-autoplay", onToggleAutoplay);
    return () => window.removeEventListener("himnario:toggle-autoplay", onToggleAutoplay);
  }, [activeSong, songSlides, isThisSongLive, autoplayActive]);

  const scrollToActiveHymnalSlide = (block: ScrollLogicalPosition = "nearest") => {
    const targetIdx = isThisSongLive ? liveIndex : 0;
    window.requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(
        `[data-hymnal-slide-index="${targetIdx}"]`
      );
      el?.scrollIntoView({ block, behavior: "smooth" });
    });
  };

  useEffect(() => {
    if (viewMode !== "presentation" || !activeSong) return;
    scrollToActiveHymnalSlide("nearest");
  }, [isThisSongLive, liveIndex, activeSong?.uuid, viewMode]);

  useEffect(() => {
    if (activeTab !== "hymnal") return;
    if (viewMode === "editor") {
      setBreadcrumbSubLabel({
        tab: "hymnal",
        label: editorTargetSong ? `Editar: ${editorTargetSong.title}` : "Nueva canción",
      });
    } else if (activeSong) {
      setBreadcrumbSubLabel({ tab: "hymnal", label: activeSong.title });
    } else {
      setBreadcrumbSubLabel(null);
    }
  }, [activeTab, viewMode, activeSong?.uuid, activeSong?.title, editorTargetSong?.uuid, editorTargetSong?.title, setBreadcrumbSubLabel]);

  useEffect(() => {
    if (activeTab !== "hymnal") return;
    if (viewMode === "presentation" && activeSong && songSlides.length > 0) {
      const current = (isThisSongLive ? Math.min(liveIndex, songSlides.length - 1) : 0) + 1;
      setViewProgress({ tab: "hymnal", current, total: songSlides.length });
    } else {
      setViewProgress(null);
    }
  }, [activeTab, viewMode, activeSong?.uuid, songSlides.length, isThisSongLive, liveIndex, setViewProgress]);

  const hymnalPreviewPayload = useMemo(() => {
    if (isThisSongLive) return livePayload;
    return {
      ...livePayload,
      source: "song" as const,
      panicMode: "normal" as const,
      slideIndex: 0,
      totalSlides: songSlides.length,
      currentSlide: songSlides[0] ?? null,
      nextSlide: songSlides[1] ?? null,
      songTitle: activeSong?.title ?? null,
      songTone: activeSong?.toneName ?? null,
      transposeSemitones,
    };
  }, [isThisSongLive, livePayload, songSlides, activeSong, transposeSemitones]);

  const handleProjectSlide = (index: number) => {
    if (!activeSong) return;
    if (recordingTimings && songSlides[liveIndex]) {
      const elapsed = (Date.now() - lastSlideTimestampRef.current) / 1000;
      const prevSlide = songSlides[liveIndex];
      if (prevSlide.kind === "lyric" || prevSlide.kind === "note") {
        recordedTimingsRef.current.set(prevSlide.id, Math.max(1, Number(elapsed.toFixed(1))));
      }
      lastSlideTimestampRef.current = Date.now();
    }

    if (liveSource !== "song" || liveSlides[0]?.id !== songSlides[0]?.id) {
      void api.recordSongView(activeSong.uuid).catch(() => {});
    }
    const matchedColor =
      activeSong.songTypeColor ??
      songTypes.find((t) => t.uuid === activeSong.songTypeUuid)?.color ??
      null;
    projectSlides("song", songSlides, index, {
      songTitle: activeSong.title,
      songTone: activeSong.toneName,
      songTypeColor: matchedColor,
      songIsMix: activeSong.isMix,
      transposeSemitones,
    });
  };

  const handleProjectSlideRef = useRef(handleProjectSlide);
  handleProjectSlideRef.current = handleProjectSlide;

  // Quick number keys 1..9 jump directly to the corresponding song section during live worship
  useEffect(() => {
    if (!activeSong || viewMode !== "presentation" || sectionJumpTargets.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (useAppStore.getState().activeTab !== "hymnal") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
      if (/^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        const jump = sectionJumpTargets[idx];
        if (jump) {
          e.preventDefault();
          handleProjectSlideRef.current(jump.slideIndex);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSong, viewMode, sectionJumpTargets]);

  const handleExportSongs = async (uuids: string[], format: "cho" | "txt") => {
    if (uuids.length === 0) return;
    try {
      const loaded = await Promise.all(uuids.map((id) => api.getSong(id)));
      const defaultName =
        loaded.length === 1
          ? `${sanitizeSongFileName(loaded[0].title)}.${format}`
          : `himnario-${loaded.length}-canciones.${format}`;
      const outPath = await saveFileDialog({
        defaultPath: defaultName,
        filters: [
          {
            name: format === "cho" ? "ChordPro (.cho)" : "Texto plano (.txt)",
            extensions: [format],
          },
        ],
      });
      if (typeof outPath !== "string" || !outPath) return;
      const content =
        loaded.length === 1
          ? format === "cho"
            ? formatSongAsChordPro(loaded[0])
            : formatSongAsPlainText(loaded[0])
          : formatSongsBundle(loaded, format);
      await writeTextFile(outPath, content);
      notifySuccess(
        "Exportación completada",
        `${loaded.length} canción${loaded.length === 1 ? "" : "es"} guardada${loaded.length === 1 ? "" : "s"} en .${format}.`
      );
    } catch (err) {
      showErrorDialog("Error al exportar canciones", err);
    }
  };

  const openEditorForNew = () => {
    setEditorTargetSong(null);
    setEditorVersionSource(null);
    setEditorWebDraft(null);
    setViewMode("editor");
  };

  const openEditorForActive = () => {
    if (!activeSong) return;
    setEditorTargetSong(activeSong);
    setEditorVersionSource(null);
    setEditorWebDraft(null);
    setViewMode("editor");
  };

  const openNewVersionForSongUuid = async (songUuid: string) => {
    try {
      const full = await api.getSong(songUuid);
      setEditorTargetSong(null);
      setEditorWebDraft(null);
      setEditorVersionSource(full);
      setViewMode("editor");
    } catch (err) {
      showErrorDialog("No se pudo crear la versión", err);
    }
  };

  const openEditorForSongUuid = async (songUuid: string) => {
    try {
      const full = await api.getSong(songUuid);
      skipNextSelectionLoadRef.current = full.uuid;
      setActiveSong(full);
      setSelectedSongUuid(full.uuid, { autoProject: false });
      setEditorTargetSong(full);
      setViewMode("editor");
    } catch (err) {
      showErrorDialog("No se pudo abrir la canción", err);
    }
  };

  const openPreviewDrawerForSong = async (songUuid: string) => {
    setPreviewTranspose(0);
    setPreviewDrawerOpen(true);
    try {
      const full = await api.getSong(songUuid);
      setPreviewSong(full);
    } catch (err) {
      setPreviewDrawerOpen(false);
      showErrorDialog("No se pudo cargar la vista previa", err);
    }
  };

  const handleDeleteSongItem = async (song: SongSummary) => {
    const ok = await confirmAction({
      title: `¿Eliminar "${song.title}"?`,
      description:
        "La canción se moverá a la papelera (vigencia = 0) y podrá restaurarse luego por un Administrador.",
      confirmLabel: "Eliminar",
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteSong(song.uuid);
      if (selectedSongUuid === song.uuid) setSelectedSongUuid(null);
      if (previewSong?.uuid === song.uuid) setPreviewDrawerOpen(false);
      notifySuccess("Canción eliminada", `"${song.title}" se movió a la papelera.`);
      await refreshSongs();
    } catch (err) {
      showErrorDialog("Error al eliminar la canción", err);
    }
  };

  const handleToggleFavorite = async (songUuid: string) => {
    await api.toggleSongFavorite(songUuid);
    await refreshSongs();
    if (activeSong?.uuid === songUuid) {
      const updated = await api.getSong(songUuid);
      setActiveSong(updated);
    }
  };

  const handleAttachMedia = async () => {
    if (!activeSong) return;
    const selected = await openFileDialog({
      multiple: false,
      filters: [
        {
          name: "Audio o Video",
          extensions: ["mp3", "aac", "m4a", "wav", "ogg", "mp4", "webm", "mov"],
        },
        { name: "Audio (MP3/AAC/WAV)", extensions: ["mp3", "aac", "m4a", "wav", "ogg"] },
        { name: "Video (MP4/WebM/MOV)", extensions: ["mp4", "webm", "mov"] },
      ],
    });
    if (typeof selected === "string") {
      const ext = selected.split(".").pop()?.toLowerCase() ?? "";
      const mediaType: "audio" | "video" = ["mp4", "webm", "mov"].includes(ext)
        ? "video"
        : "audio";
      try {
        await api.attachSongMedia(activeSong.uuid, mediaType, selected, false);
        const updated = await api.getSong(activeSong.uuid);
        setActiveSong(updated);
        notifySuccess(
          mediaType === "audio" ? "Audio vinculado" : "Video vinculado",
          "El archivo se copió a la biblioteca local de la iglesia."
        );
      } catch (err) {
        showErrorDialog("Error al adjuntar archivo multimedia", err);
      }
    }
  };

  const handleToggleAutoplay = () => {
    if (!activeSong || songSlides.length === 0) return;
    if (!isThisSongLive) {
      handleProjectSlide(0);
      setAutoplayActive(true);
      return;
    }
    setAutoplayActive(!autoplayActive);
  };

  // Spacebar toggles Play/Pause Autoplay in Hymnal even before the first slide is manually projected
  useEffect(() => {
    if (activeTab !== "hymnal" || !activeSong || viewMode === "editor") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        tag === "BUTTON" ||
        target?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      handleToggleAutoplay();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [activeTab, activeSong, viewMode, isThisSongLive, autoplayActive, songSlides]);

  const handleToggleRecordTimings = async () => {
    if (!activeSong) return;
    if (!recordingTimings) {
      setAutoplayActive(false);
      recordedTimingsRef.current.clear();
      if (!isThisSongLive && songSlides.length > 0) {
        handleProjectSlide(0);
      }
      lastSlideTimestampRef.current = Date.now();
      setRecordingTimings(true);
      notifySuccess(
        "Modo grabación iniciado",
        "Avanza las diapositivas al ritmo de la canción y vuelve a pulsar para guardar."
      );
    } else {
      // Capture elapsed time for the final slide before stopping
      if (songSlides[liveIndex]) {
        const elapsed = (Date.now() - lastSlideTimestampRef.current) / 1000;
        const currentSlide = songSlides[liveIndex];
        if (currentSlide.kind === "lyric" || currentSlide.kind === "note") {
          recordedTimingsRef.current.set(currentSlide.id, Math.max(1, Number(elapsed.toFixed(1))));
        }
      }
      setRecordingTimings(false);
      const entries = Array.from(recordedTimingsRef.current.entries());
      if (entries.length > 0) {
        try {
          await api.saveSlideTimings(activeSong.uuid, entries);
          const updated = await api.getSong(activeSong.uuid);
          setActiveSong(updated);
          notifySuccess(
            "Tiempos guardados",
            `Se guardaron los tiempos de ${entries.length} diapositiva(s).`
          );
        } catch (err) {
          showErrorDialog("Error al guardar los tiempos", err);
        }
      }
    }
  };

  if (viewMode === "editor") {
    return (
      <div className="page-shell">
        <PageContainer className="flex-1 min-h-0 flex flex-col gap-5 overflow-hidden">
          <SongEditorWorkspace
            key={
              editorTargetSong?.uuid ??
              (editorVersionSource
                ? `ver-${editorVersionSource.uuid}`
                : editorWebDraft
                  ? `web-${editorWebDraft.title}`
                  : "new-song")
            }
            initialSong={editorTargetSong}
            initialVersionOf={editorVersionSource}
            initialWebImport={editorWebDraft}
            webLyricsSearchEnabled={webLyricsEnabled}
            songTypes={songTypes}
            musicGenres={musicGenres}
            languages={languages}
            tones={tones}
            availableTags={availableTags}
            availableSources={availableSources}
            allSongs={songs}
            onCatalogsChanged={refreshCatalogs}
            onSaved={(saved) => {
              setEditorWebDraft(null);
              setEditorVersionSource(null);
              setActiveSong(saved);
              setSelectedSongUuid(saved.uuid, { autoProject: false });
              setViewMode("presentation");
              void refreshSongs();
            }}
            onCancel={() => {
              setEditorWebDraft(null);
              setEditorVersionSource(null);
              setViewMode("presentation");
            }}
          />
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <PageContainer className="flex-1 min-h-0 flex flex-col gap-5 overflow-hidden">
      <div className="flex-1 min-h-0 grid grid-cols-[clamp(360px,24vw,460px)_minmax(0,1fr)] gap-5 overflow-hidden">
      {/* LEFT ISLAND: Instant FTS5 Search + Song List */}
      <Card className="h-full flex flex-col">
        <CardHeader className="h-[56px] py-0">
          <div className="flex items-center gap-2 min-w-0">
            <Music className="h-4 w-4 text-primary shrink-0" />
            <CardTitle className="truncate">Himnario</CardTitle>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {filteredSongs.length}
            </span>
          </div>
          {/* Expanded inline round buttons on wide screens */}
          <div className="hidden 2xl:flex items-center gap-1 shrink-0">
            <RoundIconButton
              size="sm"
              active={selectionMode}
              tone="primary"
              onClick={() => {
                setSelectionMode((prev) => {
                  if (prev) setCheckedUuids(new Set());
                  return !prev;
                });
              }}
              title={selectionMode ? "Salir de selección múltiple" : "Seleccionar canciones"}
              aria-label={selectionMode ? "Salir de selección múltiple" : "Seleccionar canciones"}
            >
              <CheckSquare className="h-3.5 w-3.5" />
            </RoundIconButton>
            {isAdmin && (
              <>
                <RoundIconButton
                  size="sm"
                  active={includeDeleted}
                  tone="destructive"
                  onClick={() => setIncludeDeleted((v) => !v)}
                  title={includeDeleted ? "Volver a canciones vigentes" : "Ver canciones eliminadas"}
                  aria-label={includeDeleted ? "Volver a canciones vigentes" : "Ver canciones eliminadas"}
                >
                  <History className="h-3.5 w-3.5" />
                </RoundIconButton>
                {webLyricsEnabled && (
                  <RoundIconButton
                    size="sm"
                    onClick={() => setWebLyricsOpen(true)}
                    title="Buscar letra en la web (APIs)"
                    aria-label="Buscar letra en la web"
                  >
                    <Globe className="h-3.5 w-3.5" />
                  </RoundIconButton>
                )}
                <RoundIconButton
                  size="sm"
                  onClick={() => setDuplicatesOpen(true)}
                  title="Buscar canciones duplicadas"
                  aria-label="Buscar canciones duplicadas"
                >
                  <GitCompareArrows className="h-3.5 w-3.5" />
                </RoundIconButton>
                <RoundIconButton
                  size="sm"
                  onClick={() => setBatchImportOpen(true)}
                  title="Importar canciones en lote (.txt, .cho, .xml, Holyrics .json)"
                  aria-label="Importar canciones en lote"
                >
                  <Upload className="h-3.5 w-3.5" />
                </RoundIconButton>
              </>
            )}
            {canEdit && (
              <RoundIconButton
                size="sm"
                active
                tone="primary"
                onClick={openEditorForNew}
                title="Nueva canción"
                aria-label="Nueva canción"
              >
                <Plus className="h-3.5 w-3.5" />
              </RoundIconButton>
            )}
          </div>

          {/* Compact three-dot menu on smaller screens */}
          <div className="flex 2xl:hidden items-center shrink-0">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <RoundIconButton
                  size="sm"
                  active={selectionMode || includeDeleted}
                  tone={includeDeleted ? "destructive" : "primary"}
                  title="Acciones del Himnario"
                  aria-label="Acciones del Himnario"
                >
                  <MoreVertical className="h-3.5 w-3.5" />
                </RoundIconButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {canEdit && (
                  <>
                    <DropdownMenuItem onSelect={openEditorForNew}>
                      <Plus className="h-4 w-4 text-primary" />
                      <span>Nueva canción</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem
                  onSelect={() => {
                    setSelectionMode((prev) => {
                      if (prev) setCheckedUuids(new Set());
                      return !prev;
                    });
                  }}
                >
                  <CheckSquare className="h-4 w-4 text-muted-foreground" />
                  <span>
                    {selectionMode ? "Salir de selección múltiple" : "Seleccionar canciones"}
                  </span>
                </DropdownMenuItem>
                {isAdmin && (
                  <>
                    <DropdownMenuSeparator />
                    {webLyricsEnabled && (
                      <DropdownMenuItem onSelect={() => setWebLyricsOpen(true)}>
                        <Globe className="h-4 w-4 text-muted-foreground" />
                        <span>Buscar letra en la web</span>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onSelect={() => setBatchImportOpen(true)}>
                      <Upload className="h-4 w-4 text-muted-foreground" />
                      <span>Importar canciones en lote</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setDuplicatesOpen(true)}>
                      <GitCompareArrows className="h-4 w-4 text-muted-foreground" />
                      <span>Buscar canciones duplicadas</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() => setIncludeDeleted((v) => !v)}
                      className={includeDeleted ? "text-destructive focus:text-destructive" : undefined}
                    >
                      <History className="h-4 w-4" />
                      <span>
                        {includeDeleted ? "Volver a canciones vigentes" : "Ver canciones eliminadas"}
                      </span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>

        <div className="px-3.5 py-2.5 space-y-2 shrink-0">
          <Input
            data-global-search="true"
            leftIcon={<Search />}
            rightAddon={
              <InputGroupAddon align="inline-end">
                <ShortcutKbd combo={focusSearchShortcut} />
              </InputGroupAddon>
            }
            groupClassName="w-full rounded-full"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar título, letra, autor, #..."
          />

          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => setQuickFilter("all")}
              className={`h-6 px-2 rounded-full text-[11px] font-medium inline-flex items-center gap-1 border transition-colors ${
                quickFilter === "all"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background border-border text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              <span>Todos</span>
              <span className="tabular-nums opacity-80">{publishedSongs.length}</span>
            </button>

            <button
              type="button"
              title="Favoritos"
              onClick={() => setQuickFilter(quickFilter === "favorites" ? "all" : "favorites")}
              className={`h-6 px-2 rounded-full text-[11px] font-medium inline-flex items-center gap-1 border transition-colors ${
                quickFilter === "favorites"
                  ? "bg-rose-500 text-white border-rose-500"
                  : "bg-background border-border text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              <Heart
                className={`h-3 w-3 ${
                  quickFilter === "favorites" ? "fill-white" : "text-rose-500"
                }`}
              />
              <span className="tabular-nums">{favoritesCount}</span>
            </button>

            {canEdit && (
              <button
                type="button"
                title="Borradores"
                onClick={() => setQuickFilter(quickFilter === "drafts" ? "all" : "drafts")}
                className={`h-6 px-2 rounded-full text-[11px] font-medium inline-flex items-center gap-1 border transition-colors ${
                  quickFilter === "drafts"
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <FileEdit className="h-3 w-3" />
                <span className="tabular-nums">{draftsCount}</span>
              </button>
            )}

            {codeLetters.length > 0 && (
              <>
                <span className="h-4 w-px bg-border mx-0.5" />
                <Select
                  value={quickFilter.startsWith("code:") ? quickFilter.slice(5) : "__all__"}
                  onValueChange={(val) =>
                    setQuickFilter(val === "__all__" ? "all" : `code:${val}`)
                  }
                >
                  <SelectTrigger
                    aria-label="Filtrar por inicial de código"
                    className="h-6 w-[68px] rounded-full px-2 text-[11px] font-mono font-semibold"
                  >
                    <SelectValue placeholder="A–Z" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">A–Z</SelectItem>
                    {codeLetters.map((letter) => (
                      <SelectItem key={letter} value={letter}>
                        {letter}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            )}
          </div>

          {checkedUuids.size > 0 && (
            <div className="flex items-center justify-between gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1.5 text-[11px] flex-wrap">
              <span
                className={`font-semibold tabular-nums ${
                  checkedUuids.size > maxPdfSongs ? "text-destructive" : "text-primary"
                }`}
              >
                {checkedUuids.size}/{maxPdfSongs} sel.
              </span>
              <div className="flex items-center gap-1 flex-wrap">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[10.5px]"
                  title="Exportar selección a PDF"
                  onClick={() => void handleExportSongsPdf(Array.from(checkedUuids))}
                >
                  <FileDown className="h-3 w-3" /> PDF
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[10.5px]"
                  title="Imprimir selección"
                  onClick={() => void handlePrintSongs(Array.from(checkedUuids))}
                >
                  <Printer className="h-3 w-3" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[10.5px]"
                  onClick={() => void handleExportSongs(Array.from(checkedUuids), "cho")}
                >
                  <Download className="h-3 w-3" /> .cho
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[10.5px]"
                  onClick={() => void handleExportSongs(Array.from(checkedUuids), "txt")}
                >
                  <Download className="h-3 w-3" /> .txt
                </Button>
                <button
                  type="button"
                  onClick={() => setCheckedUuids(new Set())}
                  title="Limpiar selección"
                  className="p-1 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
          {filteredSongs.length === 0 ? (
            <EmptyState
              compact
              icon={<Music className="h-5 w-5" />}
              title="Sin canciones"
              description={
                canEdit
                  ? "Haz clic en Nueva para agregar la primera canción al himnario."
                  : "No se encontraron canciones con estos filtros."
              }
            />
          ) : (
            paginatedSongs.map((song) => {
              const selected = selectedSongUuid === song.uuid;
              const isChecked = checkedUuids.has(song.uuid);
              const subtitleParts: string[] = [];
              if (song.sourceSubtitle !== undefined && song.sourceSubtitle !== null) {
                if (song.sourceSubtitle.trim()) subtitleParts.push(song.sourceSubtitle);
              } else {
                if (song.page) subtitleParts.push(`Pág. ${song.page}`);
                if (song.number) subtitleParts.push(`N° ${song.number}`);
              }

              return (
                <div
                  key={song.uuid}
                  role="button"
                  tabIndex={0}
                  aria-selected={selected}
                  onClick={() => {
                    setSelectedSongUuid(song.uuid);
                  }}
                  onContextMenu={(e) => {
                    const items: ContextMenuEntry[] = [
                      {
                        label: "Abrir en visor",
                        icon: <Music />,
                        onSelect: () => setSelectedSongUuid(song.uuid),
                      },
                      {
                        label: "Vista previa rápida",
                        icon: <Eye />,
                        onSelect: () => void openPreviewDrawerForSong(song.uuid),
                      },
                      {
                        label: "Historial de cambios",
                        icon: <History />,
                        onSelect: () =>
                          setVersionHistoryTarget({ uuid: song.uuid, title: song.title }),
                      },
                      ...(canEdit && song.active
                        ? [
                            {
                              label: "Crear nueva versión",
                              icon: <GitBranch />,
                              onSelect: () => void openNewVersionForSongUuid(song.uuid),
                            },
                          ]
                        : []),
                      {
                        label: "Propiedades",
                        icon: <Info />,
                        onSelect: () => setPropertiesSongUuid(song.uuid),
                      },
                      {
                        label: song.isFavorite ? "Quitar de favoritos" : "Agregar a favoritos",
                        icon: <Heart className={song.isFavorite ? "fill-rose-500 text-rose-500" : ""} />,
                        onSelect: async () => {
                          try {
                            const fav = await api.toggleSongFavorite(song.uuid);
                            setSongs((prev) =>
                              prev.map((s) =>
                                s.uuid === song.uuid ? { ...s, isFavorite: fav } : s
                              )
                            );
                          } catch (err) {
                            showErrorDialog("Error al actualizar favorito", err);
                          }
                        },
                      },
                      { type: "separator" },
                      {
                        label: "Exportar ChordPro (.cho)",
                        icon: <Download />,
                        onSelect: () => void handleExportSongs([song.uuid], "cho"),
                      },
                      {
                        label: "Exportar texto (.txt)",
                        icon: <FileText />,
                        onSelect: () => void handleExportSongs([song.uuid], "txt"),
                      },
                      {
                        label: "Exportar a PDF",
                        icon: <FileDown />,
                        onSelect: () => void handleExportSongsPdf([song.uuid]),
                      },
                      {
                        label: "Imprimir canción",
                        icon: <Printer />,
                        onSelect: () => void handlePrintSongs([song.uuid]),
                      },
                    ];
                    if (canEdit) {
                      items.push(
                        { type: "separator" },
                        {
                          label: "Editar canción",
                          icon: <SquarePen />,
                          onSelect: () => void openEditorForSongUuid(song.uuid),
                        }
                      );
                      if (song.active) {
                        items.push({
                          label: "Eliminar canción",
                          icon: <Trash2 />,
                          destructive: true,
                          onSelect: () => void handleDeleteSongItem(song),
                        });
                      } else if (isAdmin) {
                        items.push({
                          label: "Restaurar canción",
                          icon: <RotateCcw />,
                          onSelect: async () => {
                            const ok = await confirmAction({
                              title: `¿Restaurar "${song.title}"?`,
                              description: "La canción volverá a estar vigente en el himnario.",
                              confirmLabel: "Restaurar",
                            });
                            if (!ok) return;
                            try {
                              await api.restoreSong(song.uuid);
                              notifySuccess("Canción restaurada", `"${song.title}" vuelve a estar vigente.`);
                              await refreshSongs();
                            } catch (err) {
                              showErrorDialog("Error al restaurar la canción", err);
                            }
                          },
                        });
                      }
                      if (isAdmin) {
                        items.push({
                          label: "Eliminar definitivamente por licencia...",
                          icon: <Trash2 />,
                          destructive: true,
                          onSelect: () => {
                            setLicenseDeleteSongTarget(song);
                            setLicenseDeletePassword("");
                            setLicenseDeleteReason("");
                          },
                        });
                      }
                    }
                    openContextMenu(e, items, song.title);
                  }}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedSongUuid(song.uuid);
                    } else if (e.key === "ArrowDown") {
                      e.preventDefault();
                      (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      (e.currentTarget.previousElementSibling as HTMLElement | null)?.focus();
                    }
                  }}
                  className={`rounded-xl px-3 py-2.5 cursor-pointer transition-all flex items-start gap-2.5 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    selected
                      ? "bg-primary/15 border-primary/35 shadow-sm"
                      : "border-transparent hover:bg-accent/50"
                  }`}
                >
                  {selectionMode && (
                    <div
                      className="pt-1.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Checkbox
                        checked={isChecked}
                        aria-label={`Seleccionar ${song.title}`}
                        onCheckedChange={(checked) => {
                          setCheckedUuids((prev) => {
                            const next = new Set(prev);
                            if (checked === true) {
                              next.add(song.uuid);
                            } else {
                              next.delete(song.uuid);
                            }
                            return next;
                          });
                        }}
                      />
                    </div>
                  )}

                  <SongAvatar
                    title={song.title}
                    number={song.number}
                    isMix={song.isMix}
                    color={song.songTypeColor}
                    typeName={song.songTypeName}
                    size="sm"
                    className="mt-0.5"
                  />

                  <div className="flex-1 min-w-0">
                    {/* Title + optional Version badge */}
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-semibold truncate leading-snug">
                        {song.title}
                      </span>
                      {song.versionLabel && (
                        <span className="shrink-0 rounded-full border border-primary/35 bg-primary/10 px-1.5 py-0 text-[9.5px] font-medium text-primary leading-4">
                          {song.versionLabel}
                        </span>
                      )}
                    </div>

                    {/* Optional secondary title */}
                    {song.altTitle && (
                      <div className="text-[10.5px] text-muted-foreground/85 italic truncate leading-tight mt-0.5">
                        {song.altTitle}
                      </div>
                    )}

                    {/* Subtitle: Page & Number */}
                    {subtitleParts.length > 0 && (
                      <div className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                        {subtitleParts.join(" • ")}
                      </div>
                    )}

                    {/* Song Type + Genre + Colored Tags + Status Badges */}
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap text-[11px] text-muted-foreground">
                      {song.songTypeName && (
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                          {song.songTypeName}
                        </Badge>
                      )}
                      {song.musicGenreName && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                          {song.musicGenreName}
                        </Badge>
                      )}
                      {song.tags.map((tag) => {
                        const color = tag.color || "#3b82f6";
                        return (
                          <span
                            key={tag.uuid}
                            className="inline-flex items-center rounded-full px-1.5 py-0 text-[10px] font-semibold border leading-4"
                            style={{
                              backgroundColor: `${color}20`,
                              borderColor: `${color}55`,
                              color,
                            }}
                          >
                            #{tag.name}
                          </span>
                        );
                      })}
                      {song.isDraft && <Badge variant="destructive">Borrador</Badge>}
                      {!song.active && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium border bg-destructive/10 text-destructive border-destructive/30 cursor-help">
                              Dado de baja
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="right" className="space-y-1 max-w-[240px]">
                            <div className="font-semibold text-destructive">
                              Eliminada {formatRelativeTimeEs(song.deletedAt)}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              Fecha: <span className="text-foreground">{formatLocalDateTimeEs(song.deletedAt)}</span>
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              Por:{" "}
                              <span className="text-foreground font-medium">
                                {song.deletedByName || "Usuario no registrado"}
                              </span>
                            </div>
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-0.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => void handleToggleFavorite(song.uuid)}
                      className="h-7 w-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-rose-500 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
                      title="Favorito"
                    >
                      <Heart
                        className={`h-3.5 w-3.5 ${
                          song.isFavorite ? "fill-rose-500 text-rose-500" : ""
                        }`}
                      />
                    </button>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={`Opciones de ${song.title}`}
                          title="Opciones"
                          className="h-7 w-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        <DropdownMenuItem
                          onSelect={() => void openPreviewDrawerForSong(song.uuid)}
                        >
                          <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Vista previa</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => {
                            addToQuickQueue({ uuid: song.uuid, title: song.title });
                            notifySuccess("Cola rápida", `"${song.title}" añadida a la cola.`);
                          }}
                        >
                          <Plus className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Agregar a cola rápida</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() =>
                            setVersionHistoryTarget({ uuid: song.uuid, title: song.title })
                          }
                        >
                          <History className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Historial de cambios</span>
                        </DropdownMenuItem>
                        {canEdit && song.active && (
                          <DropdownMenuItem
                            onSelect={() => void openNewVersionForSongUuid(song.uuid)}
                          >
                            <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                            <span>Crear nueva versión</span>
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onSelect={() => setPropertiesSongUuid(song.uuid)}>
                          <Info className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Propiedades</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() => void handleExportSongsPdf([song.uuid])}
                        >
                          <FileDown className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Exportar a PDF</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => void handlePrintSongs([song.uuid])}
                        >
                          <Printer className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Imprimir canción</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => void handleExportSongs([song.uuid], "cho")}
                        >
                          <Download className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Exportar ChordPro (.cho)</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => void handleExportSongs([song.uuid], "txt")}
                        >
                          <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Exportar texto (.txt)</span>
                        </DropdownMenuItem>
                        {canEdit && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onSelect={() => void openEditorForSongUuid(song.uuid)}
                            >
                              <SquarePen className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>Editar canción</span>
                            </DropdownMenuItem>
                            {song.active ? (
                              <DropdownMenuItem
                                onSelect={() => void handleDeleteSongItem(song)}
                                className="text-destructive focus:text-destructive focus:bg-destructive/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Eliminar</span>
                              </DropdownMenuItem>
                            ) : (
                              isAdmin && (
                                <DropdownMenuItem
                                  onSelect={async () => {
                                    const ok = await confirmAction({
                                      title: `¿Restaurar "${song.title}"?`,
                                      description: "La canción volverá a estar vigente en el himnario.",
                                      confirmLabel: "Restaurar",
                                    });
                                    if (!ok) return;
                                    try {
                                      await api.restoreSong(song.uuid);
                                      notifySuccess("Canción restaurada", `"${song.title}" vuelve a estar vigente.`);
                                      await refreshSongs();
                                    } catch (err) {
                                      showErrorDialog("Error al restaurar la canción", err);
                                    }
                                  }}
                                >
                                  <RotateCcw className="h-3.5 w-3.5 text-primary" />
                                  <span>Restaurar</span>
                                </DropdownMenuItem>
                              )
                            )}
                            {isAdmin && (
                              <DropdownMenuItem
                                onSelect={() => {
                                  setLicenseDeletePassword("");
                                  setLicenseDeleteReason("");
                                  setLicenseDeleteSongTarget(song);
                                }}
                                className="text-destructive focus:text-destructive focus:bg-destructive/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Eliminar por licencia...</span>
                              </DropdownMenuItem>
                            )}
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Contextual Bulk Action Bar when songs are checked */}
        {checkedUuids.size > 0 && (
          <div className="px-3.5 py-2 border-t bg-primary/10 flex items-center justify-between gap-2 text-xs shrink-0">
            <span className="font-semibold text-primary tabular-nums">
              {checkedUuids.size} seleccionada{checkedUuids.size === 1 ? "" : "s"}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outlinePrimary"
                className="h-6 px-2 text-[11px]"
                onClick={() => {
                  const selectedList = songs.filter((s) => checkedUuids.has(s.uuid));
                  for (const s of selectedList) {
                    addToQuickQueue({ uuid: s.uuid, title: s.title });
                  }
                  notifySuccess(
                    "Agregadas a cola rápida",
                    `${selectedList.length} canción${selectedList.length === 1 ? "" : "es"} añadidas.`
                  );
                  setCheckedUuids(new Set());
                }}
              >
                <Plus className="h-3 w-3" /> Cola
              </Button>
              {canEdit && !includeDeleted && (
                <Button
                  size="sm"
                  variant="destructive"
                  className="h-6 px-2 text-[11px]"
                  onClick={async () => {
                    const count = checkedUuids.size;
                    const ok = await confirmAction({
                      title: `¿Dar de baja ${count} canción${count === 1 ? "" : "es"}?`,
                      description: "Se moverán a la papelera (vigencia = 0) y podrán restaurarse luego.",
                      confirmLabel: "Dar de baja",
                      variant: "destructive",
                    });
                    if (!ok) return;
                    try {
                      for (const uuid of checkedUuids) {
                        await api.deleteSong(uuid);
                      }
                      if (selectedSongUuid && checkedUuids.has(selectedSongUuid)) {
                        setSelectedSongUuid(null);
                      }
                      setCheckedUuids(new Set());
                      notifySuccess("Canciones dadas de baja", `${count} registros movidos a la papelera.`);
                      await refreshSongs();
                    } catch (err) {
                      showErrorDialog("Error al dar de baja canciones", err);
                    }
                  }}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-1.5 text-[11px]"
                onClick={() => setCheckedUuids(new Set())}
              >
                Limpiar
              </Button>
            </div>
          </div>
        )}

        <TablePagination
          totalItems={filteredSongs.length}
          page={songPage}
          pageSize={songPageSize}
          onPageChange={setSongPage}
          compact
        />
      </Card>

      {/* RIGHT AREA: Empty State / (Center Visor Local + Right Slides) */}
      {!activeSong ? (
        <div className="h-full flex items-center justify-center">
          <EmptyState
            icon={<Music className="h-6 w-6" />}
            title="Ninguna canción seleccionada"
            description="Selecciona una canción en el buscador de la izquierda para abrir el visor local y su listado de diapositivas."
          />
        </div>
      ) : (
        <Card className="h-full min-h-0 min-w-0 grid grid-cols-[minmax(0,1fr)_clamp(290px,22vw,440px)] overflow-hidden">
          <div className="min-w-0 min-h-0 flex flex-col overflow-hidden">
          <CardHeader className="h-[56px] py-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <Music className="h-4 w-4 text-primary shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <CardTitle className="truncate leading-tight" title={activeSong.title}>
                    {activeSong.title}
                  </CardTitle>
                  {activeSong.versionLabel && (
                    <Badge variant="outline" className="shrink-0 text-[10px]">
                      {activeSong.versionLabel}
                    </Badge>
                  )}
                  {activeSong.relatedVersions && activeSong.relatedVersions.length > 0 && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 hover:bg-accent px-2 py-0.5 text-[10.5px] font-medium shrink-0 transition-colors"
                          title="Cambiar entre versiones de esta canción"
                        >
                          <GitBranch className="h-3 w-3 text-primary" />
                          <span>{activeSong.relatedVersions.length + 1} vers.</span>
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-56">
                        <DropdownMenuItem disabled className="font-semibold opacity-100">
                          <Music className="h-3.5 w-3.5 text-primary" />
                          <span className="truncate">
                            {activeSong.versionLabel || "Versión actual"} (actual)
                          </span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {activeSong.relatedVersions.map((ver) => (
                          <DropdownMenuItem
                            key={ver.uuid}
                            onSelect={() => setSelectedSongUuid(ver.uuid)}
                          >
                            <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                            <span className="truncate flex-1">
                              {ver.versionLabel || ver.title}
                            </span>
                            {ver.toneName && (
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {ver.toneName}
                              </span>
                            )}
                          </DropdownMenuItem>
                        ))}
                        {canEdit && activeSong.active && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onSelect={() => void openNewVersionForSongUuid(activeSong.uuid)}
                            >
                              <Plus className="h-3.5 w-3.5 text-primary" />
                              <span>Crear nueva versión</span>
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                  <Badge
                    className="shrink-0"
                    variant={
                      !isThisSongLive
                        ? "secondary"
                        : livePayload.panicMode === "normal"
                          ? "default"
                          : "destructive"
                    }
                  >
                    {!isThisSongLive
                      ? "VISTA PREVIA"
                      : livePayload.panicMode === "normal"
                        ? "AL AIRE"
                        : livePayload.panicMode === "blackout"
                          ? "NEGRO"
                          : livePayload.panicMode === "clear_text"
                            ? "SOLO FONDO"
                            : "SALVAPANTALLAS"}
                  </Badge>
                </div>
                {(() => {
                  const headerSub =
                    activeSong.sourceSubtitle !== undefined && activeSong.sourceSubtitle !== null
                      ? activeSong.sourceSubtitle.trim()
                      : [
                          activeSong.page ? `Pág. ${activeSong.page}` : null,
                          activeSong.number ? `N° ${activeSong.number}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ");
                  return headerSub ? (
                    <p className="text-[11px] text-muted-foreground truncate leading-tight mt-0.5">
                      {headerSub}
                    </p>
                  ) : null;
                })()}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {/* Wide screens: categorized round icon buttons */}
              <div className="hidden min-[1560px]:flex items-center gap-1">
                <Button
                  size="icon"
                  variant={viewMode === "simple" ? "default" : "ghost"}
                  className="h-7 w-7"
                  title={viewMode === "simple" ? "Volver a Diapositivas" : "Vista Simple con Acordes"}
                  onClick={() =>
                    setViewMode(viewMode === "simple" ? "presentation" : "simple")
                  }
                >
                  <FileText className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  title="Agregar a cola rápida"
                  onClick={() => {
                    addToQuickQueue({ uuid: activeSong.uuid, title: activeSong.title });
                    notifySuccess("Cola rápida", `"${activeSong.title}" añadida a la cola.`);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
                <div className="h-4 w-px bg-border/80 mx-0.5 shrink-0" />
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  title="Exportar a PDF"
                  onClick={() => void handleExportSongsPdf([activeSong.uuid])}
                >
                  <FileDown className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  title="Imprimir canción"
                  onClick={() => void handlePrintSongs([activeSong.uuid])}
                >
                  <Printer className="h-3.5 w-3.5" />
                </Button>
                {canEdit && (
                  <>
                    <div className="h-4 w-px bg-border/80 mx-0.5 shrink-0" />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          title="Adjuntar audio, video o enlace de YouTube"
                        >
                          <Upload className="h-3.5 w-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => void handleAttachMedia()}>
                          <Upload className="h-3.5 w-3.5 mr-2" />
                          Subir audio o video local
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => {
                            setYoutubeUrlDraft(activeSong.videoUrl ?? "");
                            setYoutubeModalOpen(true);
                          }}
                        >
                          <Youtube className="h-3.5 w-3.5 mr-2 text-red-500" />
                          Vincular URL de YouTube
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      title="Editar canción"
                      onClick={openEditorForActive}
                    >
                      <SquarePen className="h-3.5 w-3.5" />
                    </Button>
                    {activeSong.active ? (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        title="Mover a papelera"
                        onClick={async () => {
                          const ok = await confirmAction({
                            title: `¿Dar de baja "${activeSong.title}"?`,
                            description:
                              "La canción se moverá a la papelera (vigencia = 0) y podrá restaurarse luego por un Administrador.",
                            confirmLabel: "Mover a papelera",
                            variant: "destructive",
                          });
                          if (!ok) return;
                          try {
                            await api.deleteSong(activeSong.uuid);
                            setSelectedSongUuid(null);
                            notifySuccess("Canción dada de baja", `"${activeSong.title}" se movió a la papelera.`);
                            await refreshSongs();
                          } catch (err) {
                            showErrorDialog("Error al dar de baja la canción", err);
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ) : (
                      isAdmin && (
                        <Button
                          size="sm"
                          variant="outlinePrimary"
                          onClick={async () => {
                            const ok = await confirmAction({
                              title: `¿Restaurar "${activeSong.title}"?`,
                              description: "La canción volverá a estar vigente en el himnario.",
                              confirmLabel: "Restaurar",
                            });
                            if (!ok) return;
                            try {
                              await api.restoreSong(activeSong.uuid);
                              notifySuccess("Canción restaurada", `"${activeSong.title}" vuelve a estar vigente.`);
                              await refreshSongs();
                            } catch (err) {
                              showErrorDialog("Error al restaurar la canción", err);
                            }
                          }}
                        >
                          Restaurar
                        </Button>
                      )
                    )}
                  </>
                )}
              </div>

              {/* Compact screens: collapse all song actions into 3-dots menu (except Close X) */}
              <div className="min-[1560px]:hidden">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      title="Opciones de la canción"
                      aria-label="Opciones de la canción"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem
                      onSelect={() =>
                        setViewMode(viewMode === "simple" ? "presentation" : "simple")
                      }
                    >
                      <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>
                        {viewMode === "simple" ? "Volver a Diapositivas" : "Vista Simple con Acordes"}
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => {
                        addToQuickQueue({ uuid: activeSong.uuid, title: activeSong.title });
                        notifySuccess("Cola rápida", `"${activeSong.title}" añadida a la cola.`);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Agregar a cola rápida</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() => void handleExportSongsPdf([activeSong.uuid])}
                    >
                      <FileDown className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Exportar a PDF</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => void handlePrintSongs([activeSong.uuid])}
                    >
                      <Printer className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Imprimir canción</span>
                    </DropdownMenuItem>
                    {canEdit && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => void handleAttachMedia()}>
                          <Upload className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Subir audio o video local</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => {
                            setYoutubeUrlDraft(activeSong.videoUrl ?? "");
                            setYoutubeModalOpen(true);
                          }}
                        >
                          <Youtube className="h-3.5 w-3.5 text-red-500" />
                          <span>Vincular URL de YouTube</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={openEditorForActive}>
                          <SquarePen className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Editar canción</span>
                        </DropdownMenuItem>
                        {activeSong.active ? (
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive focus:bg-destructive/10"
                            onSelect={async () => {
                              const ok = await confirmAction({
                                title: `¿Dar de baja "${activeSong.title}"?`,
                                description:
                                  "La canción se moverá a la papelera (vigencia = 0) y podrá restaurarse luego por un Administrador.",
                                confirmLabel: "Mover a papelera",
                                variant: "destructive",
                              });
                              if (!ok) return;
                              try {
                                await api.deleteSong(activeSong.uuid);
                                setSelectedSongUuid(null);
                                notifySuccess("Canción dada de baja", `"${activeSong.title}" se movió a la papelera.`);
                                await refreshSongs();
                              } catch (err) {
                                showErrorDialog("Error al dar de baja la canción", err);
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Mover a papelera</span>
                          </DropdownMenuItem>
                        ) : (
                          isAdmin && (
                            <DropdownMenuItem
                              onSelect={async () => {
                                const ok = await confirmAction({
                                  title: `¿Restaurar "${activeSong.title}"?`,
                                  description: "La canción volverá a estar vigente en el himnario.",
                                  confirmLabel: "Restaurar",
                                });
                                if (!ok) return;
                                try {
                                  await api.restoreSong(activeSong.uuid);
                                  notifySuccess("Canción restaurada", `"${activeSong.title}" vuelve a estar vigente.`);
                                  await refreshSongs();
                                } catch (err) {
                                  showErrorDialog("Error al restaurar la canción", err);
                                }
                              }}
                            >
                              <RotateCcw className="h-3.5 w-3.5 text-primary" />
                              <span>Restaurar canción</span>
                            </DropdownMenuItem>
                          )
                        )}
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <div className="h-4 w-px bg-border/80 mx-0.5 shrink-0" />
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                title="Cerrar canción"
                onClick={() => void requestCloseActiveSong()}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>

            {/* LEFT PANE: Local Live Projection Preview */}
            <div className="flex-1 min-h-0 overflow-y-auto text-xs">
              <LocalVisorStage
                mode="hymnal"
                payload={hymnalPreviewPayload}
                scrollRatio={isThisSongLive ? scrollRatio : 0}
                onScrollRatioChange={isThisSongLive ? setScrollRatio : undefined}
                interactiveScroll={isThisSongLive}
                canPrev={songSlides.length > 0 && (isThisSongLive ? liveIndex > 0 : false)}
                canRestart={songSlides.length > 0}
                canNext={
                  songSlides.length > 0 &&
                  (isThisSongLive ? liveIndex < songSlides.length - 1 : songSlides.length > 1)
                }
                onPrev={() => handleProjectSlide(Math.max(0, (isThisSongLive ? liveIndex : 0) - 1))}
                onRestart={() => handleProjectSlide(0)}
                onNext={() =>
                  handleProjectSlide(
                    Math.min(songSlides.length - 1, (isThisSongLive ? liveIndex : 0) + 1)
                  )
                }
                isFavorite={activeSong.isFavorite}
                onToggleFavorite={async () => {
                  try {
                    const isFav = await api.toggleSongFavorite(activeSong.uuid);
                    setActiveSong((prev) => (prev ? { ...prev, isFavorite: isFav } : prev));
                    notifySuccess(
                      isFav ? "Añadida a favoritos" : "Quitada de favoritos",
                      activeSong.title
                    );
                    await refreshSongs();
                  } catch (err) {
                    showErrorDialog("Error al actualizar favorito", err);
                  }
                }}
                counterLabel={
                  songSlides.length > 0
                    ? `${(isThisSongLive ? liveIndex : 0) + 1}/${songSlides.length}`
                    : undefined
                }
                autoplayActive={autoplayActive && isThisSongLive}
                autoplayRemainingSeconds={
                  autoplayActive && isThisSongLive ? autoplayRemainingSeconds : null
                }
                onToggleAutoplay={handleToggleAutoplay}
                recordingTimings={recordingTimings}
                canRecordTimings={canEdit}
                onToggleRecordTimings={() => void handleToggleRecordTimings()}
              />

              <SongMediaBar
                song={activeSong}
                canEdit={canEdit}
                onSongUpdated={setActiveSong}
              />

              <div className="p-3.5">
                <ProjectionStyleControls context="hymnal" />
              </div>
            </div>
          </div>

          {/* RIGHT PANE: Full-height contrasting side pane */}
          <div className="h-full min-h-0 flex flex-col overflow-hidden surface-side-pane">
              <div className="h-[56px] px-3.5 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Layers className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="text-xs font-semibold truncate">
                    {viewMode === "simple" ? "Vista simple" : "Diapositivas"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {viewMode === "presentation" && songSlides.length > 0 && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6 text-muted-foreground hover:text-primary"
                      title="Ir a la diapositiva actual"
                      aria-label="Ir a la diapositiva actual"
                      onClick={() => scrollToActiveHymnalSlide("center")}
                    >
                      <LocateFixed className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums shrink-0">
                    {songSlides.length}
                  </span>
                </div>
              </div>

        {!activeSong ? (
          <div className="flex-1 flex items-center justify-center p-4">
            <EmptyState
              compact
              icon={<Layers className="h-5 w-5" />}
              title="Sin canción abierta"
              description="Selecciona una canción en el panel izquierdo para ver y proyectar sus diapositivas."
            />
          </div>
        ) : (
          <>
            {/* Quick Section Jump Pills (click or keys 1..9) */}
            {viewMode === "presentation" && sectionJumpTargets.length > 1 && (
              <div className="px-3.5 pt-2.5 pb-1 flex items-center gap-1 flex-wrap shrink-0">
                {sectionJumpTargets.map((sec, sIdx) => {
                  const activeSlideObj = songSlides[isThisSongLive ? liveIndex : 0];
                  const isCurrentSection =
                    activeSlideObj?.section?.trim().toLowerCase() === sec.label.toLowerCase();
                  return (
                    <button
                      key={`${sec.label}-${sec.slideIndex}`}
                      type="button"
                      onClick={() => handleProjectSlide(sec.slideIndex)}
                      title={`Saltar a ${sec.label}${sIdx < 9 ? ` (tecla ${sIdx + 1})` : ""}`}
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                        isCurrentSection
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "bg-muted/70 text-muted-foreground hover:bg-accent hover:text-foreground"
                      }`}
                    >
                      {sIdx < 9 && (
                        <span className="text-[9.5px] font-mono opacity-75">{sIdx + 1}</span>
                      )}
                      <span className="truncate max-w-[90px]">{sec.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Scrollable Slides List / Simple ChordPro View */}
            <div
              className={`flex-1 min-h-0 overflow-y-auto px-3.5 pb-3 space-y-2 ${
                viewMode === "presentation" && sectionJumpTargets.length > 1 ? "pt-1.5" : "pt-2.5"
              }`}
            >
              {viewMode === "simple" ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="text-[11px] text-muted-foreground">Tamaño:</span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => setSimpleFontSize((s) => Math.max(12, s - 2))}
                    >
                      A-
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[11px]"
                      onClick={() => setSimpleFontSize((s) => Math.min(32, s + 2))}
                    >
                      A+
                    </Button>
                  </div>
                  {activeSong.slides.map((slide) => (
                    <div key={slide.uuid} className="rounded-xl border p-3 bg-muted/20 space-y-1.5">
                      <div className="text-[11px] font-semibold text-primary uppercase tracking-wide">
                        {slide.section}
                        {slide.mixTitle ? ` — ${slide.mixTitle}` : ""}
                      </div>
                      <div className="space-y-1">
                        {(slide.chordText || slide.text).split("\n").map((line, lIdx) => {
                          const segs = parseChordProLine(line, transposeSemitones);
                          return (
                            <div key={lIdx} className="flex flex-wrap items-end">
                              {segs.map((seg, sIdx) => (
                                <span key={sIdx} className="inline-flex flex-col mr-0.5">
                                  {seg.chord && (
                                    <span className="text-[11px] font-bold text-amber-500 pr-1">
                                      {seg.chord}
                                    </span>
                                  )}
                                  <span style={{ fontSize: `${simpleFontSize}px` }} className="whitespace-pre">
                                    {seg.lyric || " "}
                                  </span>
                                </span>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                songSlides.map((slide, idx) => {
                  const isLive =
                    isThisSongLive && liveSlides[liveIndex]?.id === slide.id;
                  const baseSlideUuid = slide.id.split("::")[0];
                  const canExpressEdit =
                    canEdit &&
                    !activeSong.deletedAt &&
                    (slide.kind === "lyric" || slide.kind === "note") &&
                    activeSong.slides.some((s) => s.uuid === baseSlideUuid);
                  const defaultAutoSecs =
                    preferences.autoplaySeconds > 0 ? preferences.autoplaySeconds : 8;
                  const hasCustomDuration =
                    slide.durationSeconds != null && slide.durationSeconds > 0;
                  const effectiveSecs = hasCustomDuration
                    ? Math.round(slide.durationSeconds!)
                    : defaultAutoSecs;
                  const showCountdown =
                    isLive && autoplayActive && autoplayRemainingSeconds != null;
                  return (
                    <div
                      key={slide.id}
                      data-hymnal-slide-index={idx}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleProjectSlide(idx)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleProjectSlide(idx);
                        }
                      }}
                      onContextMenu={(e) =>
                        openContextMenu(
                          e,
                          [
                            {
                              label: "Proyectar esta diapositiva",
                              icon: <Play />,
                              onSelect: () => handleProjectSlide(idx),
                            },
                            ...(canExpressEdit
                              ? [
                                  {
                                    label: "Edición exprés de esta diapositiva",
                                    icon: <Pencil />,
                                    onSelect: () => openExpressSlideEdit(baseSlideUuid, idx + 1),
                                  } as ContextMenuEntry,
                                ]
                              : []),
                            {
                              label: "Ir a la primera diapositiva",
                              icon: <RotateCcw />,
                              disabled: idx === 0,
                              onSelect: () => handleProjectSlide(0),
                            },
                            { type: "separator" },
                            {
                              label: "Copiar texto de la diapositiva",
                              icon: <Copy />,
                              onSelect: async () => {
                                try {
                                  await navigator.clipboard.writeText(slide.text);
                                  notifySuccess("Texto copiado", "Letra de la diapositiva copiada.");
                                } catch {
                                  // ignore
                                }
                              },
                            },
                          ],
                          `${idx + 1}. ${slide.kind === "cover" ? "Portada" : slide.section || "Letra"}`
                        )
                      }
                      className={`w-full text-left rounded-xl border p-3 transition-all cursor-pointer select-none ${
                        isLive
                          ? "border-primary bg-primary/10 ring-2 ring-primary/35 shadow-sm"
                          : "border-border/80 bg-background/60 hover:border-primary/50 hover:bg-accent/40"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5 gap-2">
                        <Badge variant={isLive ? "default" : "secondary"}>
                          {idx + 1}. {slide.kind === "cover" ? "Portada" : slide.section || "Letra"}
                        </Badge>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {canExpressEdit && (
                            <button
                              type="button"
                              title="Edición exprés de esta diapositiva"
                              aria-label={`Editar diapositiva ${idx + 1}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                openExpressSlideEdit(baseSlideUuid, idx + 1);
                              }}
                              className="h-5 w-5 rounded-full inline-flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/15 transition-colors"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          )}
                          <span
                            title={
                              showCountdown
                                ? "Tiempo restante en modo automático"
                                : hasCustomDuration
                                  ? "Tiempo grabado para esta diapositiva"
                                  : "Tiempo por defecto del modo automático"
                            }
                            className={`text-[10px] font-mono tabular-nums ${
                              showCountdown
                                ? "font-bold text-primary"
                                : hasCustomDuration
                                  ? "text-foreground/80 font-medium"
                                  : "text-muted-foreground/75"
                            }`}
                          >
                            {showCountdown
                              ? `${autoplayRemainingSeconds}s / ${effectiveSecs}s`
                              : `${effectiveSecs}s`}
                          </span>
                        </div>
                      </div>
                      <div className="text-xs whitespace-pre-line line-clamp-4 leading-relaxed">
                        {slide.text.replace(/\[([^\]]+)\]/g, "$1")}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
          </div>
        </Card>
      )}
      </div>

      {/* LEFT-SIDE DRAWER: Vista Previa Simple de la Canción */}
      <Sheet open={previewDrawerOpen} onOpenChange={setPreviewDrawerOpen}>
        <SheetContent side="left" className="sm:max-w-lg">
          {previewSong ? (
            <>
              <SheetHeader>
                <div className="flex items-center gap-2 min-w-0">
                  <div className="h-8 w-8 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                    <Eye className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <SheetTitle className="truncate">{previewSong.title}</SheetTitle>
                    <SheetDescription className="mt-1 truncate">
                      {previewSong.authors.map((a) => a.name).join(", ") || "Autor desconocido"}
                      {previewSong.sourceSubtitle !== undefined && previewSong.sourceSubtitle !== null
                        ? previewSong.sourceSubtitle.trim()
                          ? ` • ${previewSong.sourceSubtitle}`
                          : ""
                        : `${previewSong.page ? ` • Pág. ${previewSong.page}` : ""}${previewSong.number ? ` • N° ${previewSong.number}` : ""}`}
                    </SheetDescription>
                    {previewSong.tags.length > 0 && (
                      <div className="flex items-center gap-1 flex-wrap mt-1.5">
                        {previewSong.tags.map((tag) => {
                          const color = tag.color || "#3b82f6";
                          return (
                            <span
                              key={tag.uuid}
                              className="inline-flex items-center rounded-full px-1.5 py-0 text-[10px] font-semibold border leading-4"
                              style={{
                                backgroundColor: `${color}20`,
                                borderColor: `${color}55`,
                                color,
                              }}
                            >
                              #{tag.name}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </SheetHeader>

              <div className="px-5 py-2.5 border-b bg-muted/25 flex items-center justify-between gap-2 text-xs shrink-0 flex-wrap">
                <div className="flex items-center gap-1.5">
                  {previewSong.toneName && (
                    <Badge>{transposeChord(previewSong.toneName, previewTranspose)}</Badge>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-1.5 text-[11px]"
                    onClick={() => setPreviewTranspose((t) => t - 1)}
                  >
                    -1
                  </Button>
                  <span className="w-6 text-center font-mono text-[11px]">
                    {previewTranspose > 0 ? `+${previewTranspose}` : previewTranspose}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-1.5 text-[11px]"
                    onClick={() => setPreviewTranspose((t) => t + 1)}
                  >
                    +1
                  </Button>
                  {previewTranspose !== 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1"
                      onClick={() => setPreviewTranspose(0)}
                    >
                      <RotateCcw className="h-3 w-3" />
                    </Button>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => setPreviewFontSize((s) => Math.max(12, s - 2))}
                  >
                    A-
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => setPreviewFontSize((s) => Math.min(28, s + 2))}
                  >
                    A+
                  </Button>
                </div>
              </div>

              <SheetBody className="space-y-3">
                {previewSong.slides.length === 0 ? (
                  <EmptyState
                    compact
                    icon={<Music className="h-5 w-5" />}
                    title="Sin letra cargada"
                    description="Esta canción aún no tiene diapositivas registradas."
                  />
                ) : (
                  previewSong.slides.map((slide) => (
                    <div key={slide.uuid} className="rounded-xl border p-3.5 bg-muted/20 space-y-1.5">
                      <div className="text-[11px] font-semibold text-primary uppercase tracking-wide">
                        {slide.section}
                        {slide.mixTitle ? ` — ${slide.mixTitle}` : ""}
                      </div>
                      <div className="space-y-1">
                        {(slide.chordText || slide.text).split("\n").map((line, lIdx) => {
                          const segs = parseChordProLine(line, previewTranspose);
                          return (
                            <div key={lIdx} className="flex flex-wrap items-end">
                              {segs.map((seg, sIdx) => (
                                <span key={sIdx} className="inline-flex flex-col mr-0.5">
                                  {seg.chord && (
                                    <span className="text-[11px] font-bold text-amber-500 pr-1">
                                      {seg.chord}
                                    </span>
                                  )}
                                  <span style={{ fontSize: `${previewFontSize}px` }} className="whitespace-pre">
                                    {seg.lyric || " "}
                                  </span>
                                </span>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </SheetBody>

              <SheetFooter>
                <Button variant="outline" size="sm" onClick={() => setPreviewDrawerOpen(false)}>
                  Cerrar
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setSelectedSongUuid(previewSong.uuid);
                    setPreviewDrawerOpen(false);
                  }}
                >
                  Abrir en visor
                </Button>
              </SheetFooter>
            </>
          ) : (
            <SheetBody className="flex items-center justify-center text-xs text-muted-foreground">
              Cargando vista previa...
            </SheetBody>
          )}
        </SheetContent>
      </Sheet>

      {/* YouTube / Web Video URL Modal */}
      <Dialog open={youtubeModalOpen} onOpenChange={setYoutubeModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Youtube className="h-4 w-4 text-red-500" />
              Vincular URL de YouTube
            </DialogTitle>
            <DialogDescription>
              Pega el enlace de YouTube para reproducirlo en los visores desde esta canción.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!activeSong) return;
              setSavingYoutube(true);
              try {
                const updated = await api.setSongVideoUrl(
                  activeSong.uuid,
                  youtubeUrlDraft.trim() || null
                );
                setActiveSong(updated);
                setYoutubeModalOpen(false);
                notifySuccess(
                  youtubeUrlDraft.trim() ? "YouTube vinculado" : "Enlace eliminado",
                  activeSong.title
                );
              } catch (err) {
                showErrorDialog("No se pudo guardar la URL", err);
              } finally {
                setSavingYoutube(false);
              }
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label className="text-xs font-medium block">URL del video</label>
              <Input
                leftIcon={<Link2 />}
                type="url"
                value={youtubeUrlDraft}
                onChange={(e) => setYoutubeUrlDraft(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setYoutubeModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={savingYoutube}>
                <Save className="h-4 w-4" />
                {savingYoutube ? "Guardando..." : "Guardar enlace"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(expressEditSlide)}
        onOpenChange={(open) => {
          if (!open && !savingExpressSlide) setExpressEditSlide(null);
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-4 w-4 text-primary" />
              Edición exprés — Diapositiva #{expressEditSlide?.slideNumber}
            </DialogTitle>
            <DialogDescription>
              {activeSong?.title} · Usa [CORO] para títulos, /texto/ para énfasis o [G] para acordes.
            </DialogDescription>
          </DialogHeader>
          {expressEditSlide && (
            <form onSubmit={(e) => void handleSaveExpressSlide(e)} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="express-slide-section" className="text-xs">
                  Sección
                </Label>
                <Input
                  id="express-slide-section"
                  value={expressEditSlide.section}
                  onChange={(e) =>
                    setExpressEditSlide((prev) =>
                      prev ? { ...prev, section: e.target.value } : prev
                    )
                  }
                  placeholder="Ej. Estrofa 1, Coro, Puente..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="express-slide-text" className="text-xs">
                  Contenido de la diapositiva
                </Label>
                <Textarea
                  id="express-slide-text"
                  autoFocus
                  rows={8}
                  value={expressEditSlide.text}
                  onChange={(e) =>
                    setExpressEditSlide((prev) =>
                      prev ? { ...prev, text: e.target.value } : prev
                    )
                  }
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault();
                      void handleSaveExpressSlide();
                    }
                  }}
                  placeholder="Escribe o corrige la letra de esta diapositiva..."
                  className="font-mono text-xs leading-relaxed resize-y"
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingExpressSlide}
                  onClick={() => setExpressEditSlide(null)}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={savingExpressSlide || !expressEditSlide.text.trim()}
                >
                  <Save className="h-4 w-4" />
                  {savingExpressSlide ? "Guardando..." : "Guardar cambios"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <SongBatchImportDialog
        open={isAdmin && batchImportOpen}
        onOpenChange={setBatchImportOpen}
        existingSongs={songs}
        languages={languages}
        tones={tones}
        songTypes={songTypes}
        onImported={async () => {
          await refreshSongs();
          await refreshCatalogs();
        }}
      />

      <DuplicateSongsDialog
        open={isAdmin && duplicatesOpen}
        onOpenChange={setDuplicatesOpen}
        songs={songs}
        onOpenSong={(uuid) => {
          setSelectedSongUuid(uuid);
          setViewMode("presentation");
        }}
        onChanged={async () => {
          await refreshSongs();
          await refreshCatalogs();
        }}
      />

      <SongVersionHistoryDialog
        open={Boolean(versionHistoryTarget)}
        onOpenChange={(open) => {
          if (!open) setVersionHistoryTarget(null);
        }}
        songUuid={versionHistoryTarget?.uuid ?? null}
        songTitle={versionHistoryTarget?.title ?? ""}
        canRestore={canEdit}
        onRestored={async (restored) => {
          if (selectedSongUuid === restored.uuid) {
            setActiveSong(restored);
          }
          await refreshSongs();
        }}
      />

      <SongPropertiesDialog
        open={Boolean(propertiesSongUuid)}
        onOpenChange={(open) => {
          if (!open) setPropertiesSongUuid(null);
        }}
        songUuid={propertiesSongUuid}
        isAdmin={isAdmin}
        onOpenSongUuid={(uuid) => {
          setPropertiesSongUuid(null);
          setSelectedSongUuid(uuid);
        }}
      />

      {/* MODAL: Admin Password-Protected License Hard Delete for Song */}
      <Dialog
        open={Boolean(licenseDeleteSongTarget)}
        onOpenChange={(open) => {
          if (!open && !licenseDeletingSong) {
            setLicenseDeleteSongTarget(null);
            setLicenseDeletePassword("");
            setLicenseDeleteReason("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-destructive">
              Eliminación definitiva por licencia
            </DialogTitle>
            <DialogDescription>
              Esta acción eliminará permanentemente{" "}
              <strong>{licenseDeleteSongTarget?.title}</strong>, sus diapositivas, historial de
              versiones, favoritos y medios locales del disco. Quedará registrado en la auditoría.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!licenseDeleteSongTarget) return;
              setLicenseDeletingSong(true);
              try {
                const target = licenseDeleteSongTarget;
                await api.hardDeleteSongForLicense(
                  target.uuid,
                  licenseDeletePassword,
                  licenseDeleteReason
                );
                if (selectedSongUuid === target.uuid) {
                  setSelectedSongUuid(null);
                }
                setLicenseDeleteSongTarget(null);
                setLicenseDeletePassword("");
                setLicenseDeleteReason("");
                notifySuccess(
                  "Canción eliminada definitivamente",
                  `"${target.title}" fue purgada por cumplimiento de licencia.`
                );
                await refreshSongs();
              } catch (err) {
                showErrorDialog("No se pudo eliminar definitivamente", err);
              } finally {
                setLicenseDeletingSong(false);
              }
            }}
            className="space-y-3"
          >
            <div className="space-y-1.5">
              <label className="block text-xs font-medium">Motivo de licencia *</label>
              <Input
                autoFocus
                value={licenseDeleteReason}
                onChange={(e) => setLicenseDeleteReason(e.target.value)}
                placeholder="Ej. Sin licencia CCLI vigente / Solicitud de derechos"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium">Contraseña de Administrador *</label>
              <Input
                type="password"
                value={licenseDeletePassword}
                onChange={(e) => setLicenseDeletePassword(e.target.value)}
                placeholder="Ingresa tu contraseña de administrador"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setLicenseDeleteSongTarget(null)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={
                  licenseDeletingSong ||
                  !licenseDeleteReason.trim() ||
                  !licenseDeletePassword.trim()
                }
              >
                {licenseDeletingSong ? "Eliminando..." : "Eliminar definitivamente"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dedicated clean print sheet portaled to body for multi-page printing */}
      {printSongs.length > 0 &&
        createPortal(
          <div id="hymnal-print-sheet" className="hidden">
            {printSongs.map((pSong, sIdx) => (
              <article
                key={pSong.uuid}
                className={sIdx < printSongs.length - 1 ? "print-page-break" : ""}
              >
                {church?.name && (
                  <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500 mb-1">
                    {church.name}
                  </div>
                )}
                <h1 className="text-2xl font-bold text-neutral-900 leading-tight">
                  {pSong.title}
                </h1>
                <div className="text-xs text-neutral-600 mt-1 pb-3 mb-4 border-b border-neutral-300 flex flex-wrap gap-3">
                  {pSong.toneName && <span>Tono: {pSong.toneName}</span>}
                  {(pSong.sourceSubtitle || pSong.number) && (
                    <span>{pSong.sourceSubtitle || `#${pSong.number}`}</span>
                  )}
                  {pSong.authors.length > 0 && (
                    <span>{pSong.authors.map((a) => a.name).join(", ")}</span>
                  )}
                </div>
                <div className="space-y-4">
                  {pSong.slides.map((sl) => (
                    <section key={sl.uuid} className="break-inside-avoid">
                      {sl.section && (
                        <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                          {sl.section}
                        </div>
                      )}
                      <div className="text-sm leading-relaxed whitespace-pre-line text-neutral-900">
                        {stripChords(sl.chordText || sl.text).replace(/\[([^\]]+)\]/g, "$1")}
                      </div>
                    </section>
                  ))}
                </div>
                {(pSong.copyright || pSong.publicDomain || pSong.ccliSong) && (
                  <footer className="mt-6 pt-2 border-t border-neutral-200 text-[10px] text-neutral-500">
                    {[
                      pSong.copyright,
                      pSong.publicDomain ? "Dominio Público" : null,
                      pSong.ccliSong ? `CCLI #${pSong.ccliSong}` : null,
                    ]
                      .filter(Boolean)
                      .join("  •  ")}
                  </footer>
                )}
              </article>
            ))}
          </div>,
          document.body
        )}
      {isAdmin && webLyricsEnabled && (
        <WebLyricsSearchDialog
          open={webLyricsOpen}
          onOpenChange={setWebLyricsOpen}
          initialQuery={query.trim()}
          maxLinesPerSlide={maxLinesPerSlide}
          maxCharsPerLine={maxCharsPerLine}
          onImport={(payload) => {
            setEditorTargetSong(null);
            setEditorWebDraft(payload);
            setViewMode("editor");
            notifySuccess(
              "Letra lista en el editor",
              `Revisa "${payload.title}" (${payload.slides.length} diapositivas${
                payload.appliedTimings ? " con tiempos LRC" : ""
              }) y presiona Guardar.`
            );
          }}
        />
      )}

      </PageContainer>
    </div>
  );
};
