import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckSquare,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileDown,
  FileEdit,
  FileText,
  Film,
  GitBranch,
  GitCompareArrows,
  Globe,
  Heart,
  History,
  Info,
  Layers,
  Link2,
  List,
  ListMusic,
  LocateFixed,
  MoreVertical,
  Music,
  Palette,
  Pencil,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Send,
  SlidersHorizontal,
  SquarePen,
  Trash2,
  Upload,
  X,
  Youtube,
} from "lucide-react";
import { open as openFileDialog, save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { api } from "@/lib/tauriApi";
import { openExternalProjectorIfClosed } from "@/lib/setlistPlayback";
import { scrollSlideIntoViewWithLookahead } from "@/lib/scrollFade";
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
import { toIntlLocale, useT } from "@/i18n";
import { useProjectionStore, useLiveProjectionPayload } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifyInfo, notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { formatSongTitle } from "@/lib/utils";
import { LocalVisorStage } from "@/features/projector/LocalVisorStage";
import { ProjectionStyleControls, StyleTabActions } from "@/features/projector/ProjectionStyleControls";
import { SidePaneTabBar } from "@/components/ui/side-pane-tabs";
import type { VisorTarget } from "@/lib/visorStyles";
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
import { ShortcutKbd } from "@/components/ui/kbd";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { TablePagination, useAutoPageSize } from "@/components/ui/table-pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatLocalDateTime, formatRelativeTime } from "@/lib/utils";
import type {
  Language,
  MusicGenre,
  Song,
  SongSearchField,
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

type HymnalQuickFilter =
  | "all"
  | "favorites"
  | "drafts"
  | "audio"
  | "video"
  | "youtube"
  | `code:${string}`;

let lastAutoProjectedSongSeq = 0;

export const HymnalWorkspace: React.FC = () => {
  const { t, locale } = useT();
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
    songUuid: liveSongUuid,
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

  const handleAddSongToQuickQueue = (song: { uuid: string; title: string }) => {
    const alreadyQueued = useProjectionStore
      .getState()
      .quickQueue.some((item) => item.uuid === song.uuid);
    if (alreadyQueued) {
      notifyInfo(
        t("hymnalExtra.queueToastTitle"),
        t("hymnalExtra.queueToastAlready", { title: song.title })
      );
      return;
    }
    addToQuickQueue({ uuid: song.uuid, title: song.title, itemType: "song" });
    notifySuccess(
      t("hymnalExtra.queueToastTitle"),
      t("hymnalExtra.queueToastOne", { title: song.title })
    );
  };

  const canEdit = activeUser?.role === "Administrator" || activeUser?.role === "Editor";
  const isAdmin = activeUser?.role === "Administrator";

  // Left panel filters
  const [query, setQuery] = useState("");
  const [searchField, setSearchField] = useState<SongSearchField>("general");
  const hymnalSearchInputRef = useRef<HTMLInputElement | null>(null);
  const hymnalSongListRef = useRef<HTMLDivElement | null>(null);
  const [quickFilter, setQuickFilter] = useState<HymnalQuickFilter>("all");
  const [includeDeleted, setIncludeDeleted] = useState(false);

  const [songs, setSongs] = useState<SongSummary[]>([]);
  const [checkedUuids, setCheckedUuids] = useState<Set<string>>(() => new Set());
  const [selectionMode, setSelectionMode] = useState(false);
  const [songPage, setSongPage] = useState(1);
  const [viewMode, setViewMode] = useState<"presentation" | "simple" | "editor">("presentation");
  const { pageSize: songPageSize } = useAutoPageSize(hymnalSongListRef, {
    rowHeight: 72,
    paddingY: 12,
    minRows: 5,
    fallback: 12,
    reattachKey: `${activeTab}:${viewMode}`,
  });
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
  const [rightPaneTab, setRightPaneTab] = useState<"slides" | "styles">("slides");
  const [styleTarget, setStyleTarget] = useState<VisorTarget>("internal");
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

  // Local audio/video upload modal (with custom display name + replace notice)
  const [localMediaModalOpen, setLocalMediaModalOpen] = useState(false);
  const [localMediaPreferredType, setLocalMediaPreferredType] = useState<"audio" | "video" | null>(null);
  const [localMediaFilePath, setLocalMediaFilePath] = useState<string | null>(null);
  const [localMediaType, setLocalMediaType] = useState<"audio" | "video" | null>(null);
  const [localMediaNameDraft, setLocalMediaNameDraft] = useState("");
  const [savingLocalMedia, setSavingLocalMedia] = useState(false);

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
      showErrorDialog(
        t("hymnalExtra.emptySlideTitle"),
        t("hymnalExtra.emptySlideDesc")
      );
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
        const matchedColor =
          saved.songTypeColor ??
          songTypes.find((t) => t.uuid === saved.songTypeUuid)?.color ??
          null;
        projectSlides("song", rebuilt, safeIdx, {
          songUuid: saved.uuid,
          songTitle: saved.title,
          songTone: saved.toneName ?? null,
          songTypeColor: matchedColor,
          songIsMix: saved.isMix,
        });
      }
      setExpressEditSlide(null);
      notifySuccess(
        t("hymnalExtra.slideUpdatedTitle"),
        t("hymnalExtra.slideUpdatedDesc", { title: saved.title })
      );
      void refreshSongs();
    } catch (err) {
      showErrorDialog(t("hymnalExtra.saveSlideError"), err);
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
        t("hymnalExtra.exportLimitTitle"),
        t("hymnalExtra.exportLimitDesc", { max: maxPdfSongs, count: uuids.length })
      );
      return;
    }
    try {
      const defaultName =
        uuids.length === 1
          ? `${sanitizeSongFileName(
              songs.find((s) => s.uuid === uuids[0])?.title ||
                activeSong?.title ||
                t("hymnalExtra.defaultSongExportBasename")
            )}.pdf`
          : t("hymnalExtra.defaultPdfFilename", { count: uuids.length });
      const targetPath = await saveFileDialog({
        defaultPath: defaultName,
        filters: [{ name: t("hymnalExtra.pdfFilterName"), extensions: ["pdf"] }],
      });
      if (!targetPath) return;
      await api.exportSongsPdf(uuids, targetPath);
      notifySuccess(
        t("hymnalExtra.pdfExportedTitle"),
        uuids.length === 1
          ? t("hymnalExtra.pdfExportedOne", { path: targetPath })
          : t("hymnalExtra.pdfExportedMany", { count: uuids.length, path: targetPath })
      );
    } catch (err) {
      showErrorDialog(t("hymnalExtra.pdfExportError"), err);
    }
  };

  const handlePrintSongs = async (uuids: string[]) => {
    if (uuids.length === 0) return;
    if (uuids.length > maxPdfSongs) {
      showErrorDialog(
        t("hymnalExtra.printLimitTitle"),
        t("hymnalExtra.printLimitDesc", { max: maxPdfSongs, count: uuids.length })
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
      showErrorDialog(t("hymnalExtra.printError"), err);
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
      searchField,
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
  }, [query, searchField, includeDeleted, canEdit]);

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

  const audioCount = useMemo(
    () => publishedSongs.filter((s) => s.hasAudio).length,
    [publishedSongs]
  );

  const videoCount = useMemo(
    () => publishedSongs.filter((s) => s.hasVideo).length,
    [publishedSongs]
  );

  const youtubeCount = useMemo(
    () => publishedSongs.filter((s) => s.hasYoutube).length,
    [publishedSongs]
  );

  useEffect(() => {
    if (
      (quickFilter === "audio" && audioCount === 0) ||
      (quickFilter === "video" && videoCount === 0) ||
      (quickFilter === "youtube" && youtubeCount === 0)
    ) {
      setQuickFilter("all");
    }
  }, [quickFilter, audioCount, videoCount, youtubeCount]);

  const codeLetters = useMemo(() => {
    const set = new Set<string>();
    for (const s of publishedSongs) {
      const letter = extractCodeLetter(s.code);
      if (letter) set.add(letter);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, toIntlLocale(locale)));
  }, [publishedSongs, locale]);

  const filteredSongs = useMemo(() => {
    if (quickFilter === "all") return publishedSongs;
    if (quickFilter === "favorites") return publishedSongs.filter((s) => s.isFavorite);
    if (quickFilter === "drafts") return songs.filter((s) => s.isDraft);
    if (quickFilter === "audio") return publishedSongs.filter((s) => s.hasAudio);
    if (quickFilter === "video") return publishedSongs.filter((s) => s.hasVideo);
    if (quickFilter === "youtube") return publishedSongs.filter((s) => s.hasYoutube);
    if (quickFilter.startsWith("code:")) {
      const letter = quickFilter.slice(5);
      return publishedSongs.filter((s) => extractCodeLetter(s.code) === letter);
    }
    return publishedSongs;
  }, [publishedSongs, songs, quickFilter]);

  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(filteredSongs.length / songPageSize));
    if (songPage > totalPages) {
      setSongPage(totalPages);
    }
  }, [filteredSongs.length, songPage, songPageSize]);

  const paginatedSongs = useMemo(() => {
    const start = (songPage - 1) * songPageSize;
    return filteredSongs.slice(start, start + songPageSize);
  }, [filteredSongs, songPage, songPageSize]);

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
            (proj.songUuid
              ? proj.songUuid === song.uuid
              : proj.slides[0]?.id === formatted[0]?.id);
          if (!alreadyLiveThisSong) {
            const matchedColor =
              song.songTypeColor ??
              songTypes.find((t) => t.uuid === song.songTypeUuid)?.color ??
              null;
            proj.projectSlides("song", formatted, 0, {
              songUuid: song.uuid,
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
    (liveSongUuid
      ? liveSongUuid === activeSong?.uuid
      : liveSlides[0]?.id === songSlides[0]?.id);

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
        songUuid: activeSong.uuid,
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
      title: t("hymnalExtra.closeSongTitle"),
      description: isProjected
        ? t("hymnalExtra.closeSongDescLive", { title: activeSong.title })
        : t("hymnalExtra.closeSongDesc", { title: activeSong.title }),
      confirmLabel: t("hymnalExtra.closeSongConfirm"),
      cancelLabel: t("hymnalExtra.keepViewing"),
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
      scrollSlideIntoViewWithLookahead("data-hymnal-slide-index", targetIdx, block);
    });
  };

  useEffect(() => {
    if (viewMode !== "presentation" || !activeSong) return;
    scrollToActiveHymnalSlide("nearest");
  }, [isThisSongLive, liveIndex, activeSong?.uuid, viewMode]);

  useEffect(() => {
    if (activeTab !== "hymnal") return;
    const runWithGuard = (action: () => void) => {
      const guard = useAppStore.getState().navigationGuard;
      if (guard) {
        guard(() => {
          useAppStore.getState().setNavigationGuard(null);
          action();
        });
        return;
      }
      action();
    };
    const exitEditorToSong = () => {
      runWithGuard(() => {
        setEditorWebDraft(null);
        setEditorVersionSource(null);
        setViewMode("presentation");
      });
    };
    const exitToHymnalList = () => {
      runWithGuard(() => {
        setEditorWebDraft(null);
        setEditorVersionSource(null);
        setViewMode("presentation");
        setSelectedSongUuid(null);
      });
    };

    if (viewMode === "editor") {
      if (editorTargetSong) {
        setBreadcrumbSubLabel({
          tab: "hymnal",
          label: t("common.edit"),
          parent: {
            label: formatSongTitle(editorTargetSong.title),
            onClick: exitEditorToSong,
          },
          onTabClick: exitToHymnalList,
        });
      } else {
        setBreadcrumbSubLabel({
          tab: "hymnal",
          label: t("hymnal.newSong"),
          onTabClick: exitEditorToSong,
        });
      }
    } else if (activeSong) {
      setBreadcrumbSubLabel({
        tab: "hymnal",
        label: formatSongTitle(activeSong.title),
        onTabClick: () => setSelectedSongUuid(null),
      });
    } else {
      setBreadcrumbSubLabel(null);
    }
  }, [activeTab, viewMode, activeSong?.uuid, activeSong?.title, editorTargetSong?.uuid, editorTargetSong?.title, setBreadcrumbSubLabel, setSelectedSongUuid, t]);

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
      mediaOverlay: null,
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

    if (
      liveSource !== "song" ||
      (liveSongUuid ? liveSongUuid !== activeSong.uuid : liveSlides[0]?.id !== songSlides[0]?.id)
    ) {
      void api.recordSongView(activeSong.uuid).catch(() => {});
    }
    const matchedColor =
      activeSong.songTypeColor ??
      songTypes.find((t) => t.uuid === activeSong.songTypeUuid)?.color ??
      null;
    projectSlides("song", songSlides, index, {
      songUuid: activeSong.uuid,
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
          : t("hymnalExtra.defaultMultiExportFilename", {
              count: loaded.length,
              format,
            });
      const outPath = await saveFileDialog({
        defaultPath: defaultName,
        filters: [
          {
            name:
              format === "cho"
                ? t("hymnalExtra.chordProFilter")
                : t("hymnalExtra.plainTextFilter"),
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
        t("hymnalExtra.exportCompletedTitle"),
        loaded.length === 1
          ? t("hymnalExtra.exportCompletedOne", { format })
          : t("hymnalExtra.exportCompletedMany", { count: loaded.length, format })
      );
    } catch (err) {
      showErrorDialog(t("hymnalExtra.exportError"), err);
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
      showErrorDialog(t("hymnalExtra.createVersionError"), err);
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
      showErrorDialog(t("hymnalExtra.openSongError"), err);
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
      showErrorDialog(t("hymnalExtra.loadPreviewError"), err);
    }
  };

  const cleanupDeletedSongs = (uuids: string[]) => {
    const deletedSet = new Set(uuids.filter(Boolean));
    if (deletedSet.size === 0) return;

    useProjectionStore.getState().clearDeletedSongs(uuids);

    const currentSelectedUuid = useAppStore.getState().selectedSongUuid;
    if (currentSelectedUuid && deletedSet.has(currentSelectedUuid)) {
      setSelectedSongUuid(null);
    }
    if (previewSong && deletedSet.has(previewSong.uuid)) {
      setPreviewDrawerOpen(false);
      setPreviewSong(null);
    }
    if (propertiesSongUuid && deletedSet.has(propertiesSongUuid)) {
      setPropertiesSongUuid(null);
    }
    if (versionHistoryTarget && deletedSet.has(versionHistoryTarget.uuid)) {
      setVersionHistoryTarget(null);
    }
    setCheckedUuids((prev) => {
      let changed = false;
      for (const uuid of deletedSet) {
        if (prev.has(uuid)) {
          changed = true;
          break;
        }
      }
      if (!changed) return prev;
      const next = new Set(prev);
      for (const uuid of deletedSet) {
        next.delete(uuid);
      }
      return next;
    });
  };

  const handleDeleteSongItem = async (song: SongSummary) => {
    const ok = await confirmAction({
      title: t("hymnalExtra.deleteConfirmTitle", { title: song.title }),
      description: t("hymnalExtra.deleteConfirmDesc"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteSong(song.uuid);
      cleanupDeletedSongs([song.uuid]);
      notifySuccess(
        t("hymnalExtra.deleteSuccessTitle"),
        t("hymnalExtra.deleteSuccessDesc", { title: song.title })
      );
      await refreshSongs();
    } catch (err) {
      showErrorDialog(t("hymnalExtra.deleteError"), err);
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

  const handleAttachMedia = (preferredType?: "audio" | "video") => {
    if (!activeSong) return;
    setLocalMediaPreferredType(preferredType ?? null);
    setLocalMediaFilePath(null);
    setLocalMediaType(null);
    setLocalMediaNameDraft("");
    setLocalMediaModalOpen(true);
  };

  const handlePickLocalMediaFile = async () => {
    const audioFilter = {
      name: t("hymnalExtra.mediaFilterAudio"),
      extensions: ["mp3", "aac", "m4a", "wav", "ogg"],
    };
    const videoFilter = {
      name: t("hymnalExtra.mediaFilterVideo"),
      extensions: ["mp4", "webm", "mov"],
    };
    const allFilter = {
      name: t("hymnalExtra.mediaFilterAll"),
      extensions: ["mp3", "aac", "m4a", "wav", "ogg", "mp4", "webm", "mov"],
    };
    const filters =
      localMediaPreferredType === "audio"
        ? [audioFilter, allFilter, videoFilter]
        : localMediaPreferredType === "video"
          ? [videoFilter, allFilter, audioFilter]
          : [allFilter, audioFilter, videoFilter];
    const selected = await openFileDialog({
      multiple: false,
      filters,
    });
    if (typeof selected === "string") {
      const ext = selected.split(".").pop()?.toLowerCase() ?? "";
      const detectedType: "audio" | "video" = ["mp4", "webm", "mov"].includes(ext)
        ? "video"
        : "audio";
      const baseName = selected.split(/[\\/]/).pop() ?? "";
      const suggestedName = baseName.replace(/\.[^.]+$/, "");
      setLocalMediaFilePath(selected);
      setLocalMediaType(detectedType);
      setLocalMediaNameDraft((prev) => (prev.trim() ? prev : suggestedName));
    }
  };

  const handleConfirmAttachLocalMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSong || !localMediaFilePath || !localMediaType) return;
    setSavingLocalMedia(true);
    try {
      await api.attachSongMedia(
        activeSong.uuid,
        localMediaType,
        localMediaFilePath,
        localMediaNameDraft.trim() || null,
        false
      );
      const updated = await api.getSong(activeSong.uuid);
      setActiveSong(updated);
      void refreshSongs();
      setLocalMediaModalOpen(false);
      notifySuccess(
        localMediaType === "audio"
          ? t("hymnalExtra.audioAttachedTitle")
          : t("hymnalExtra.videoAttachedTitle"),
        t("hymnalExtra.mediaAttachedDesc")
      );
    } catch (err) {
      showErrorDialog(t("hymnalExtra.attachMediaError"), err);
    } finally {
      setSavingLocalMedia(false);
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

  // ArrowUp / ArrowDown navigates the song list when no song is open
  useEffect(() => {
    if (activeTab !== "hymnal" || activeSong || viewMode === "editor") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]')) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
          target.isContentEditable ||
          target.getAttribute("data-hymnal-song-item") === "true")
      ) {
        return;
      }
      const items = hymnalSongListRef.current?.querySelectorAll<HTMLElement>(
        '[data-hymnal-song-item="true"]'
      );
      if (!items || items.length === 0) return;
      e.preventDefault();
      const targetEl = e.key === "ArrowDown" ? items[0] : items[items.length - 1];
      targetEl.focus();
      targetEl.scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTab, activeSong, viewMode]);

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
        t("hymnalExtra.recordingStartedTitle"),
        t("hymnalExtra.recordingStartedDesc")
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
            t("hymnalExtra.timingsSavedTitle"),
            t("hymnalExtra.timingsSavedDesc", { count: entries.length })
          );
        } catch (err) {
          showErrorDialog(t("hymnalExtra.saveTimingsError"), err);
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
            <CardTitle className="truncate">{t("hymnal.title")}</CardTitle>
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
              title={selectionMode ? t("hymnalExtra.exitSelection") : t("hymnalExtra.selectSongs")}
              aria-label={selectionMode ? t("hymnalExtra.exitSelection") : t("hymnalExtra.selectSongs")}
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
                  title={includeDeleted ? t("hymnalExtra.backToActive") : t("hymnalExtra.viewDeleted")}
                  aria-label={includeDeleted ? t("hymnalExtra.backToActive") : t("hymnalExtra.viewDeleted")}
                >
                  <History className="h-3.5 w-3.5" />
                </RoundIconButton>
                {webLyricsEnabled && (
                  <RoundIconButton
                    size="sm"
                    onClick={() => setWebLyricsOpen(true)}
                    title={t("hymnalExtra.webSearchTooltip")}
                    aria-label={t("hymnalExtra.webSearchAria")}
                  >
                    <Globe className="h-3.5 w-3.5" />
                  </RoundIconButton>
                )}
                <RoundIconButton
                  size="sm"
                  onClick={() => setDuplicatesOpen(true)}
                  title={t("hymnalExtra.findDuplicatesTooltip")}
                  aria-label={t("hymnalExtra.findDuplicatesTooltip")}
                >
                  <GitCompareArrows className="h-3.5 w-3.5" />
                </RoundIconButton>
                <RoundIconButton
                  size="sm"
                  onClick={() => setBatchImportOpen(true)}
                  title={t("hymnalExtra.batchImportTooltip")}
                  aria-label={t("hymnalExtra.batchImportAria")}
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
                title={t("hymnal.newSong")}
                aria-label={t("hymnal.newSong")}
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
                  title={t("hymnalExtra.hymnalActions")}
                  aria-label={t("hymnalExtra.hymnalActions")}
                >
                  <MoreVertical className="h-3.5 w-3.5" />
                </RoundIconButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {canEdit && (
                  <>
                    <DropdownMenuItem onSelect={openEditorForNew}>
                      <Plus className="h-4 w-4 text-primary" />
                      <span>{t("hymnal.newSong")}</span>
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
                    {selectionMode ? t("hymnalExtra.exitSelection") : t("hymnalExtra.selectSongs")}
                  </span>
                </DropdownMenuItem>
                {isAdmin && (
                  <>
                    <DropdownMenuSeparator />
                    {webLyricsEnabled && (
                      <DropdownMenuItem onSelect={() => setWebLyricsOpen(true)}>
                        <Globe className="h-4 w-4 text-muted-foreground" />
                        <span>{t("hymnalExtra.webSearchAria")}</span>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onSelect={() => setBatchImportOpen(true)}>
                      <Upload className="h-4 w-4 text-muted-foreground" />
                      <span>{t("hymnalExtra.batchImportAria")}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setDuplicatesOpen(true)}>
                      <GitCompareArrows className="h-4 w-4 text-muted-foreground" />
                      <span>{t("hymnalExtra.findDuplicatesTooltip")}</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() => setIncludeDeleted((v) => !v)}
                      className={includeDeleted ? "text-destructive focus:text-destructive" : undefined}
                    >
                      <History className="h-4 w-4" />
                      <span>
                        {includeDeleted ? t("hymnalExtra.backToActive") : t("hymnalExtra.viewDeleted")}
                      </span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>

        <div className="px-3.5 py-2.5 space-y-2 shrink-0">
          <div className="flex items-center rounded-full border border-input bg-background/80 focus-within:ring-2 focus-within:ring-ring/40 focus-within:border-primary/50 transition-all overflow-hidden">
            <div className="relative flex-1 min-w-0 flex items-center">
              <Search className="h-3.5 w-3.5 text-muted-foreground ml-3 shrink-0 pointer-events-none" />
              <input
                ref={hymnalSearchInputRef}
                data-global-search="true"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (activeSong) return;
                  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
                  const items = hymnalSongListRef.current?.querySelectorAll<HTMLElement>(
                    '[data-hymnal-song-item="true"]'
                  );
                  if (!items || items.length === 0) return;
                  e.preventDefault();
                  const targetEl = e.key === "ArrowDown" ? items[0] : items[items.length - 1];
                  targetEl.focus();
                  targetEl.scrollIntoView({ block: "nearest" });
                }}
                placeholder={
                  searchField === "title"
                    ? t("hymnalExtra.searchPlaceholderTitle")
                    : searchField === "content"
                      ? t("hymnalExtra.searchPlaceholderContent")
                      : searchField === "type"
                        ? t("hymnalExtra.searchPlaceholderType")
                        : searchField === "author"
                          ? t("hymnalExtra.searchPlaceholderAuthor")
                          : searchField === "reference"
                            ? t("hymnalExtra.searchPlaceholderReference")
                            : searchField === "tag"
                              ? t("hymnalExtra.searchPlaceholderTag")
                              : t("hymnalExtra.searchPlaceholder")
                }
                className="h-8 w-full min-w-0 bg-transparent pl-2 pr-1.5 text-xs text-foreground placeholder:text-muted-foreground outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label={t("hymnalExtra.clearBtn")}
                  className="mr-1 h-5 w-5 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent shrink-0"
                >
                  <X className="h-3 w-3" />
                </button>
              ) : (
                <div className="pr-1.5 shrink-0 hidden sm:flex items-center">
                  <ShortcutKbd combo={focusSearchShortcut} />
                </div>
              )}
            </div>
            <span className="h-4 w-px bg-border/80 shrink-0" aria-hidden="true" />
            <Select
              value={searchField}
              onValueChange={(val) => setSearchField(val as SongSearchField)}
            >
              <SelectTrigger
                aria-label={t("hymnalExtra.searchFieldAria")}
                className="h-8 w-auto min-w-[92px] max-w-[128px] shrink-0 rounded-none border-0 bg-transparent shadow-none focus:ring-0 focus:ring-offset-0 px-2.5 text-[11px] font-medium text-muted-foreground hover:text-foreground gap-1.5"
              >
                <SlidersHorizontal className="h-3 w-3 shrink-0 opacity-75" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="general">{t("hymnalExtra.searchFieldGeneral")}</SelectItem>
                <SelectItem value="title">{t("hymnalExtra.searchFieldTitle")}</SelectItem>
                <SelectItem value="content">{t("hymnalExtra.searchFieldContent")}</SelectItem>
                <SelectItem value="type">{t("hymnalExtra.searchFieldType")}</SelectItem>
                <SelectItem value="author">{t("hymnalExtra.searchFieldAuthor")}</SelectItem>
                <SelectItem value="reference">{t("hymnalExtra.searchFieldReference")}</SelectItem>
                <SelectItem value="tag">{t("hymnalExtra.searchFieldTag")}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              title={t("common.all")}
              aria-label={t("common.all")}
              onClick={() => setQuickFilter("all")}
              className={`h-6 px-1.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 border transition-colors ${
                quickFilter === "all"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background border-border text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              <List className="h-3 w-3 shrink-0" />
              <span className="tabular-nums">{publishedSongs.length}</span>
            </button>

            <button
              type="button"
              title={t("hymnal.favorites")}
              onClick={() => setQuickFilter(quickFilter === "favorites" ? "all" : "favorites")}
              className={`h-6 px-1.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 border transition-colors ${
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
                title={t("hymnalExtra.drafts")}
                onClick={() => setQuickFilter(quickFilter === "drafts" ? "all" : "drafts")}
                className={`h-6 px-1.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 border transition-colors ${
                  quickFilter === "drafts"
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <FileEdit className="h-3 w-3" />
                <span className="tabular-nums">{draftsCount}</span>
              </button>
            )}

            {audioCount > 0 && (
              <button
                type="button"
                title={t("hymnalExtra.filterOnlyAudio")}
                onClick={() => setQuickFilter(quickFilter === "audio" ? "all" : "audio")}
                className={`h-6 px-1.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 border transition-colors ${
                  quickFilter === "audio"
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-background border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <Music
                  className={`h-3 w-3 ${
                    quickFilter === "audio" ? "text-white" : "text-emerald-500"
                  }`}
                />
                <span className="tabular-nums">{audioCount}</span>
              </button>
            )}

            {videoCount > 0 && (
              <button
                type="button"
                title={t("hymnalExtra.filterOnlyVideo")}
                onClick={() => setQuickFilter(quickFilter === "video" ? "all" : "video")}
                className={`h-6 px-1.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 border transition-colors ${
                  quickFilter === "video"
                    ? "bg-sky-600 text-white border-sky-600"
                    : "bg-background border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <Film
                  className={`h-3 w-3 ${
                    quickFilter === "video" ? "text-white" : "text-sky-500"
                  }`}
                />
                <span className="tabular-nums">{videoCount}</span>
              </button>
            )}

            {youtubeCount > 0 && (
              <button
                type="button"
                title={t("hymnalExtra.filterOnlyYoutube")}
                onClick={() => setQuickFilter(quickFilter === "youtube" ? "all" : "youtube")}
                className={`h-6 px-1.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 border transition-colors ${
                  quickFilter === "youtube"
                    ? "bg-red-600 text-white border-red-600"
                    : "bg-background border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <Youtube
                  className={`h-3 w-3 ${
                    quickFilter === "youtube" ? "text-white" : "text-red-500"
                  }`}
                />
                <span className="tabular-nums">{youtubeCount}</span>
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
                    aria-label={t("hymnalExtra.filterByCodeLetter")}
                    className="h-6 w-[56px] rounded-full px-1.5 text-[11px] font-mono font-semibold"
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
        </div>

        <div ref={hymnalSongListRef} className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
          {filteredSongs.length === 0 ? (() => {
            const hasActiveFilters =
              Boolean(query.trim()) || quickFilter !== "all" || searchField !== "general";
            const showNewSongBtn = !hasActiveFilters && !includeDeleted && songs.length === 0 && canEdit;
            return (
              <div className="h-full flex items-center justify-center p-3">
                <EmptyState
                  compact
                  icon={<Music className="h-5 w-5" />}
                  title={t("hymnalExtra.noSongsTitle")}
                  description={
                    hasActiveFilters
                      ? t("hymnalExtra.noSongsDescFilter")
                      : canEdit
                        ? t("hymnalExtra.noSongsDescEdit")
                        : t("hymnalExtra.noSongsDescFilter")
                  }
                  action={
                    hasActiveFilters ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outlinePrimary"
                        className="h-7 text-[11px]"
                        onClick={() => {
                          setQuery("");
                          setSearchField("general");
                          setQuickFilter("all");
                          hymnalSearchInputRef.current?.focus();
                        }}
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> {t("hymnalExtra.clearFiltersBtn")}
                      </Button>
                    ) : showNewSongBtn ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outlinePrimary"
                        className="h-7 text-[11px]"
                        onClick={openEditorForNew}
                      >
                        <Plus className="h-3.5 w-3.5" /> {t("hymnal.newSong")}
                      </Button>
                    ) : undefined
                  }
                />
              </div>
            );
          })() : (
            paginatedSongs.map((song) => {
              const selected = selectedSongUuid === song.uuid;
              const isChecked = checkedUuids.has(song.uuid);
              const hasBadges = Boolean(
                song.songTypeName ||
                  song.musicGenreName ||
                  song.tags.length > 0 ||
                  song.hasAudio ||
                  song.hasVideo ||
                  song.hasYoutube ||
                  song.isDraft ||
                  !song.visible ||
                  !song.active
              );
              const subtitleParts: string[] = [];
              if (song.sourceSubtitle !== undefined && song.sourceSubtitle !== null) {
                if (song.sourceSubtitle.trim()) subtitleParts.push(song.sourceSubtitle);
              } else {
                if (song.page) subtitleParts.push(t("hymnalExtra.pageShort", { page: song.page }));
                if (song.number) subtitleParts.push(t("hymnalExtra.numberShort", { number: song.number }));
              }

              return (
                <div
                  key={song.uuid}
                  data-hymnal-song-item="true"
                  role="button"
                  tabIndex={0}
                  aria-selected={selected}
                  onClick={() => {
                    setSelectedSongUuid(song.uuid, { autoProject: false });
                  }}
                  onContextMenu={(e) => {
                    const items: ContextMenuEntry[] = [
                      {
                        label: t("hymnalExtra.openInVisor"),
                        icon: <Music />,
                        onSelect: () => setSelectedSongUuid(song.uuid, { autoProject: false }),
                      },
                      {
                        label: t("hymnalExtra.quickPreview"),
                        icon: <Eye />,
                        onSelect: () => void openPreviewDrawerForSong(song.uuid),
                      },
                      ...(song.active
                        ? [
                            {
                              label: t("hymnalExtra.addToQueue"),
                              icon: <Plus />,
                              onSelect: () => handleAddSongToQuickQueue(song),
                            },
                          ]
                        : []),
                      {
                        label: t("hymnalExtra.versionHistory"),
                        icon: <History />,
                        onSelect: () =>
                          setVersionHistoryTarget({ uuid: song.uuid, title: song.title }),
                      },
                      ...(canEdit && song.active
                        ? [
                            {
                              label: t("hymnalExtra.createNewVersion"),
                              icon: <GitBranch />,
                              onSelect: () => void openNewVersionForSongUuid(song.uuid),
                            },
                          ]
                        : []),
                      {
                        label: t("hymnalExtra.properties"),
                        icon: <Info />,
                        onSelect: () => setPropertiesSongUuid(song.uuid),
                      },
                      {
                        label: song.isFavorite
                          ? t("hymnalExtra.removeFavorite")
                          : t("hymnalExtra.addFavorite"),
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
                            showErrorDialog(t("hymnalExtra.favoriteError"), err);
                          }
                        },
                      },
                      { type: "separator" },
                      {
                        label: t("hymnalExtra.exportCho"),
                        icon: <Download />,
                        onSelect: () => void handleExportSongs([song.uuid], "cho"),
                      },
                      {
                        label: t("hymnalExtra.exportTxt"),
                        icon: <FileText />,
                        onSelect: () => void handleExportSongs([song.uuid], "txt"),
                      },
                      {
                        label: t("hymnalExtra.exportPdf"),
                        icon: <FileDown />,
                        onSelect: () => void handleExportSongsPdf([song.uuid]),
                      },
                      {
                        label: t("hymnalExtra.printSong"),
                        icon: <Printer />,
                        onSelect: () => void handlePrintSongs([song.uuid]),
                      },
                    ];
                    if (canEdit) {
                      items.push(
                        { type: "separator" },
                        {
                          label: t("hymnalExtra.editSong"),
                          icon: <SquarePen />,
                          onSelect: () => void openEditorForSongUuid(song.uuid),
                        }
                      );
                      if (song.active) {
                        items.push({
                          label: t("hymnalExtra.deleteSong"),
                          icon: <Trash2 />,
                          destructive: true,
                          onSelect: () => void handleDeleteSongItem(song),
                        });
                      } else if (isAdmin) {
                        items.push({
                          label: t("hymnalExtra.restoreSong"),
                          icon: <RotateCcw />,
                          onSelect: async () => {
                            const ok = await confirmAction({
                              title: t("hymnalExtra.restoreConfirmTitle", { title: song.title }),
                              description: t("hymnalExtra.restoreConfirmDesc"),
                              confirmLabel: t("hymnalExtra.restoreBtn"),
                            });
                            if (!ok) return;
                            try {
                              await api.restoreSong(song.uuid);
                              notifySuccess(
                                t("hymnalExtra.restoreSuccessTitle"),
                                t("hymnalExtra.restoreSuccessDesc", { title: song.title })
                              );
                              await refreshSongs();
                            } catch (err) {
                              showErrorDialog(t("hymnalExtra.restoreError"), err);
                            }
                          },
                        });
                      }
                      if (isAdmin) {
                        items.push({
                          label: t("hymnalExtra.hardDeleteLicenseMenu"),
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
                      setSelectedSongUuid(song.uuid, { autoProject: false });
                    } else if (!activeSong && e.key === "ArrowDown") {
                      e.preventDefault();
                      const next = e.currentTarget.nextElementSibling as HTMLElement | null;
                      if (next) {
                        next.focus();
                        next.scrollIntoView({ block: "nearest" });
                      }
                    } else if (!activeSong && e.key === "ArrowUp") {
                      e.preventDefault();
                      const prev = e.currentTarget.previousElementSibling as HTMLElement | null;
                      if (prev) {
                        prev.focus();
                        prev.scrollIntoView({ block: "nearest" });
                      } else {
                        hymnalSearchInputRef.current?.focus();
                      }
                    }
                  }}
                  className={`rounded-xl px-3 py-2.5 cursor-pointer transition-all flex ${
                    hasBadges ? "items-start" : "items-center"
                  } gap-2.5 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    selected
                      ? "bg-primary/15 border-primary/35 shadow-sm"
                      : "border-transparent hover:bg-accent/50"
                  }`}
                >
                  {selectionMode && (
                    <div
                      className={hasBadges ? "pt-1.5 shrink-0" : "shrink-0"}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Checkbox
                        checked={isChecked}
                        aria-label={t("hymnalExtra.selectSongAria", { title: song.title })}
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
                    className={hasBadges ? "mt-0.5" : undefined}
                  />

                  <div className="flex-1 min-w-0">
                    {/* Title + optional Version badge */}
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-semibold truncate leading-snug">
                        {formatSongTitle(song.title)}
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
                    {hasBadges && (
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
                      {song.hasAudio && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span
                              className="inline-flex items-center justify-center h-[18px] w-[18px] rounded-full border border-emerald-500/35 bg-emerald-500/12 text-emerald-500 shrink-0"
                              aria-label={t("songMedia.hasAudioTooltip")}
                            >
                              <Music className="h-2.5 w-2.5" />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="top">
                            {t("songMedia.hasAudioTooltip")}
                          </TooltipContent>
                        </Tooltip>
                      )}
                      {song.hasVideo && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span
                              className="inline-flex items-center justify-center h-[18px] w-[18px] rounded-full border border-sky-500/35 bg-sky-500/12 text-sky-500 shrink-0"
                              aria-label={t("songMedia.hasVideoTooltip")}
                            >
                              <Film className="h-2.5 w-2.5" />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="top">
                            {t("songMedia.hasVideoTooltip")}
                          </TooltipContent>
                        </Tooltip>
                      )}
                      {song.hasYoutube && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span
                              className="inline-flex items-center justify-center h-[18px] w-[18px] rounded-full border border-red-500/35 bg-red-500/12 text-red-500 shrink-0"
                              aria-label={t("songMedia.hasYoutubeTooltip")}
                            >
                              <Youtube className="h-2.5 w-2.5" />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="top">
                            {t("songMedia.hasYoutubeTooltip")}
                          </TooltipContent>
                        </Tooltip>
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
                      {song.isDraft && (
                        <Badge variant="destructive">{t("hymnalExtra.draftBadge")}</Badge>
                      )}
                      {!song.visible && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium border bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30 cursor-help">
                              <EyeOff className="h-2.5 w-2.5 shrink-0" />
                              {t("hymnalExtra.hiddenBadge")}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="right" className="max-w-[240px] text-[11px]">
                            {t("hymnalExtra.hiddenTooltip")}
                          </TooltipContent>
                        </Tooltip>
                      )}
                      {!song.active && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium border bg-destructive/10 text-destructive border-destructive/30 cursor-help">
                              {t("hymnalExtra.deletedBadge")}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="right" className="space-y-1 max-w-[240px]">
                            <div className="font-semibold text-destructive">
                              {t("hymnalExtra.deletedRelative", {
                                time: formatRelativeTime(song.deletedAt),
                              })}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {t("hymnalExtra.deletedDateLabel")}{" "}
                              <span className="text-foreground">
                                {formatLocalDateTime(song.deletedAt)}
                              </span>
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {t("hymnalExtra.deletedByLabel")}{" "}
                              <span className="text-foreground font-medium">
                                {song.deletedByName || t("hymnalExtra.unknownUser")}
                              </span>
                            </div>
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                    )}
                  </div>

                  <div
                    className="flex items-center gap-0.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => void handleToggleFavorite(song.uuid)}
                      className="h-7 w-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-rose-500 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
                      title={t("hymnalExtra.favoriteBtnTitle")}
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
                          aria-label={t("hymnalExtra.songOptionsAria", { title: song.title })}
                          title={t("hymnalExtra.optionsTitle")}
                          className="h-7 w-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        className="w-52"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <DropdownMenuItem
                          onSelect={() => void openPreviewDrawerForSong(song.uuid)}
                        >
                          <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{t("hymnalExtra.preview")}</span>
                        </DropdownMenuItem>
                        {song.active && (
                          <DropdownMenuItem
                            onSelect={() => handleAddSongToQuickQueue(song)}
                          >
                            <Plus className="h-3.5 w-3.5 text-muted-foreground" />
                            <span>{t("hymnalExtra.addToQueue")}</span>
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onSelect={() =>
                            setVersionHistoryTarget({ uuid: song.uuid, title: song.title })
                          }
                        >
                          <History className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{t("hymnalExtra.versionHistory")}</span>
                        </DropdownMenuItem>
                        {canEdit && song.active && (
                          <DropdownMenuItem
                            onSelect={() => void openNewVersionForSongUuid(song.uuid)}
                          >
                            <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                            <span>{t("hymnalExtra.createNewVersion")}</span>
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onSelect={() => setPropertiesSongUuid(song.uuid)}>
                          <Info className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{t("hymnalExtra.properties")}</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() => void handleExportSongsPdf([song.uuid])}
                        >
                          <FileDown className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{t("hymnalExtra.exportPdf")}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => void handlePrintSongs([song.uuid])}
                        >
                          <Printer className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{t("hymnalExtra.printSong")}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => void handleExportSongs([song.uuid], "cho")}
                        >
                          <Download className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{t("hymnalExtra.exportCho")}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onSelect={() => void handleExportSongs([song.uuid], "txt")}
                        >
                          <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{t("hymnalExtra.exportTxt")}</span>
                        </DropdownMenuItem>
                        {canEdit && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onSelect={() => void openEditorForSongUuid(song.uuid)}
                            >
                              <SquarePen className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>{t("hymnalExtra.editSong")}</span>
                            </DropdownMenuItem>
                            {song.active ? (
                              <DropdownMenuItem
                                onSelect={() => void handleDeleteSongItem(song)}
                                className="text-destructive focus:text-destructive focus:bg-destructive/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>{t("common.delete")}</span>
                              </DropdownMenuItem>
                            ) : (
                              isAdmin && (
                                <DropdownMenuItem
                                  onSelect={async () => {
                                    const ok = await confirmAction({
                                      title: t("hymnalExtra.restoreConfirmTitle", {
                                        title: song.title,
                                      }),
                                      description: t("hymnalExtra.restoreConfirmDesc"),
                                      confirmLabel: t("hymnalExtra.restoreBtn"),
                                    });
                                    if (!ok) return;
                                    try {
                                      await api.restoreSong(song.uuid);
                                      notifySuccess(
                                        t("hymnalExtra.restoreSuccessTitle"),
                                        t("hymnalExtra.restoreSuccessDesc", { title: song.title })
                                      );
                                      await refreshSongs();
                                    } catch (err) {
                                      showErrorDialog(t("hymnalExtra.restoreError"), err);
                                    }
                                  }}
                                >
                                  <RotateCcw className="h-3.5 w-3.5 text-primary" />
                                  <span>{t("hymnalExtra.restoreBtn")}</span>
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
                                <span>{t("hymnalExtra.deleteByLicenseMenu")}</span>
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
          <div className="px-3 py-2 border-t border-primary/20 bg-primary/10 flex items-center justify-between gap-2 text-xs shrink-0">
            <span className="font-semibold text-primary tabular-nums truncate min-w-0">
              {checkedUuids.size === 1
                ? t("hymnalExtra.bulkSelectedOne")
                : t("hymnalExtra.bulkSelectedMany", { count: checkedUuids.size })}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <Button
                type="button"
                size="sm"
                variant="outlinePrimary"
                className="h-7 px-2 text-xs"
                title={t("hymnalExtra.addToQueue")}
                onClick={() => {
                  const selectedList = songs.filter((s) => checkedUuids.has(s.uuid));
                  for (const s of selectedList) {
                    addToQuickQueue({ uuid: s.uuid, title: s.title, itemType: "song" });
                  }
                  notifySuccess(
                    t("hymnalExtra.queueToastManyTitle"),
                    selectedList.length === 1
                      ? t("hymnalExtra.queueToastManyOne")
                      : t("hymnalExtra.queueToastManyCount", { count: selectedList.length })
                  );
                  setCheckedUuids(new Set());
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t("hymnalExtra.queueBtn")}</span>
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <RoundIconButton
                    size="sm"
                    title={t("common.export")}
                    aria-label={t("common.export")}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </RoundIconButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" side="top" className="w-56">
                  <DropdownMenuItem
                    onSelect={() => void handleExportSongsPdf(Array.from(checkedUuids))}
                  >
                    <FileDown className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="flex-1">{t("hymnalExtra.exportSelectedPdf")}</span>
                    <span
                      className={`text-[10px] tabular-nums ${
                        checkedUuids.size > maxPdfSongs
                          ? "text-destructive font-semibold"
                          : "text-muted-foreground"
                      }`}
                    >
                      {checkedUuids.size}/{maxPdfSongs}
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => void handlePrintSongs(Array.from(checkedUuids))}
                  >
                    <Printer className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="flex-1">{t("hymnalExtra.printSelected")}</span>
                    <span
                      className={`text-[10px] tabular-nums ${
                        checkedUuids.size > maxPdfSongs
                          ? "text-destructive font-semibold"
                          : "text-muted-foreground"
                      }`}
                    >
                      {checkedUuids.size}/{maxPdfSongs}
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => void handleExportSongs(Array.from(checkedUuids), "cho")}
                  >
                    <Download className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{t("hymnalExtra.exportCho")}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => void handleExportSongs(Array.from(checkedUuids), "txt")}
                  >
                    <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{t("hymnalExtra.exportTxt")}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              {canEdit && !includeDeleted && (
                <RoundIconButton
                  size="sm"
                  active
                  tone="destructive"
                  title={t("hymnalExtra.bulkDeleteBtn")}
                  aria-label={t("hymnalExtra.bulkDeleteBtn")}
                  onClick={async () => {
                    const count = checkedUuids.size;
                    const ok = await confirmAction({
                      title:
                        count === 1
                          ? t("hymnalExtra.bulkDeleteTitleOne")
                          : t("hymnalExtra.bulkDeleteTitleMany", { count }),
                      description: t("hymnalExtra.bulkDeleteDesc"),
                      confirmLabel: t("hymnalExtra.bulkDeleteBtn"),
                      variant: "destructive",
                    });
                    if (!ok) return;
                    const deletedUuids: string[] = [];
                    try {
                      for (const uuid of checkedUuids) {
                        await api.deleteSong(uuid);
                        deletedUuids.push(uuid);
                      }
                      cleanupDeletedSongs(deletedUuids);
                      setCheckedUuids(new Set());
                      notifySuccess(
                        t("hymnalExtra.bulkDeleteSuccessTitle"),
                        t("hymnalExtra.bulkDeleteSuccessDesc", { count })
                      );
                      await refreshSongs();
                    } catch (err) {
                      if (deletedUuids.length > 0) {
                        cleanupDeletedSongs(deletedUuids);
                        await refreshSongs();
                      }
                      showErrorDialog(t("hymnalExtra.bulkDeleteError"), err);
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </RoundIconButton>
              )}

              <RoundIconButton
                size="sm"
                title={t("hymnalExtra.clearSelection")}
                aria-label={t("hymnalExtra.clearSelection")}
                onClick={() => setCheckedUuids(new Set())}
              >
                <X className="h-3.5 w-3.5" />
              </RoundIconButton>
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
            title={t("hymnalExtra.emptyRightTitle")}
            description={t("hymnalExtra.emptyRightDesc")}
            action={
              <Button
                type="button"
                size="sm"
                variant="outlinePrimary"
                onClick={() => {
                  hymnalSearchInputRef.current?.focus();
                  hymnalSearchInputRef.current?.select();
                }}
              >
                <Search className="h-4 w-4" /> {t("hymnalExtra.searchSongBtn")}
              </Button>
            }
          />
        </div>
      ) : (
        <Card className="h-full min-h-0 min-w-0 flex flex-col overflow-hidden">
          <CardHeader className="relative z-10 h-[56px] py-0 px-4 flex items-center justify-between gap-3 shrink-0">
            {/* Left: Song Title, Versions & Status Badge */}
            <div className="flex items-center gap-2.5 min-w-0">
              <Music className="h-4 w-4 text-primary shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <CardTitle
                    className="truncate leading-tight"
                    title={formatSongTitle(activeSong.title)}
                  >
                    {formatSongTitle(activeSong.title)}
                  </CardTitle>
                  {activeSong.versionLabel && (
                    <Badge variant="outline" className="shrink-0 text-[10px]">
                      {activeSong.versionLabel}
                    </Badge>
                  )}
                  {!activeSong.visible && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium border bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30 shrink-0 cursor-help">
                          <EyeOff className="h-2.5 w-2.5 shrink-0" />
                          {t("hymnalExtra.hiddenBadge")}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent className="max-w-[240px] text-[11px]">
                        {t("hymnalExtra.hiddenTooltip")}
                      </TooltipContent>
                    </Tooltip>
                  )}
                  {activeSong.relatedVersions && activeSong.relatedVersions.length > 0 && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 hover:bg-accent px-2 py-0.5 text-[10.5px] font-medium shrink-0 transition-colors"
                          title={t("hymnalExtra.switchVersionsTitle")}
                        >
                          <GitBranch className="h-3 w-3 text-primary" />
                          <span>
                            {t("hymnalExtra.versionsCount", {
                              count: activeSong.relatedVersions.length + 1,
                            })}
                          </span>
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-56">
                        <DropdownMenuItem disabled className="font-semibold opacity-100">
                          <Music className="h-3.5 w-3.5 text-primary" />
                          <span className="truncate">
                            {t("hymnalExtra.currentVersionTag", {
                              label:
                                activeSong.versionLabel ||
                                t("hymnalExtra.currentVersionFallback"),
                            })}
                          </span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {activeSong.relatedVersions.map((ver) => (
                          <DropdownMenuItem
                            key={ver.uuid}
                            onSelect={() => setSelectedSongUuid(ver.uuid, { autoProject: false })}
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
                              <span>{t("hymnalExtra.createNewVersion")}</span>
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
                      ? t("hymnalExtra.badgePreview")
                      : livePayload.panicMode === "normal"
                        ? t("hymnalExtra.badgeLive")
                        : livePayload.panicMode === "blackout"
                          ? t("hymnalExtra.badgeBlackout")
                          : livePayload.panicMode === "clear_text"
                            ? t("hymnalExtra.badgeClearText")
                            : t("hymnalExtra.badgeScreensaver")}
                  </Badge>
                </div>
                {(() => {
                  const headerSub =
                    activeSong.sourceSubtitle !== undefined && activeSong.sourceSubtitle !== null
                      ? activeSong.sourceSubtitle.trim()
                      : [
                          activeSong.page
                            ? t("hymnalExtra.pageShort", { page: activeSong.page })
                            : null,
                          activeSong.number
                            ? t("hymnalExtra.numberShort", { number: activeSong.number })
                            : null,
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

            {/* Far Right: All Song Actions + Close X */}
            <div className="flex items-center justify-end gap-1 shrink-0">
              {/* Wide screens: categorized round icon buttons */}
              <div className="hidden min-[1120px]:flex items-center gap-1">
                <Button
                  size="icon"
                  variant={viewMode === "simple" ? "default" : "ghost"}
                  className="h-7 w-7"
                  title={
                    viewMode === "simple"
                      ? t("hymnalExtra.backToSlides")
                      : t("hymnalExtra.simpleChordsView")
                  }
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
                  title={t("hymnalExtra.addToQueue")}
                  onClick={() => handleAddSongToQuickQueue(activeSong)}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
                <div className="h-4 w-px bg-border/80 mx-0.5 shrink-0" />
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  title={t("hymnalExtra.exportPdf")}
                  onClick={() => void handleExportSongsPdf([activeSong.uuid])}
                >
                  <FileDown className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  title={t("hymnalExtra.printSong")}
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
                          title={t("hymnalExtra.attachMediaTitle")}
                        >
                          <Upload className="h-3.5 w-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() => handleAttachMedia()}
                        >
                          <Upload className="h-3.5 w-3.5 mr-2" />
                          {t("hymnalExtra.uploadLocalMedia")}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={Boolean(activeSong.videoUrl?.trim())}
                          onClick={() => {
                            if (activeSong.videoUrl?.trim()) return;
                            setYoutubeUrlDraft("");
                            setYoutubeModalOpen(true);
                          }}
                        >
                          <Youtube className="h-3.5 w-3.5 mr-2 text-red-500" />
                          {t("hymnalExtra.linkYoutubeUrl")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      title={t("hymnalExtra.editSong")}
                      onClick={openEditorForActive}
                    >
                      <SquarePen className="h-3.5 w-3.5" />
                    </Button>
                    {activeSong.active ? (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        title={t("hymnalExtra.moveToTrash")}
                        onClick={async () => {
                          const ok = await confirmAction({
                            title: t("hymnalExtra.trashSongConfirmTitle", {
                              title: activeSong.title,
                            }),
                            description: t("hymnalExtra.deleteConfirmDesc"),
                            confirmLabel: t("hymnalExtra.moveToTrash"),
                            variant: "destructive",
                          });
                          if (!ok) return;
                          try {
                            await api.deleteSong(activeSong.uuid);
                            cleanupDeletedSongs([activeSong.uuid]);
                            notifySuccess(
                              t("hymnalExtra.trashSongSuccessTitle"),
                              t("hymnalExtra.deleteSuccessDesc", { title: activeSong.title })
                            );
                            await refreshSongs();
                          } catch (err) {
                            showErrorDialog(t("hymnalExtra.trashSongError"), err);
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
                              title: t("hymnalExtra.restoreConfirmTitle", {
                                title: activeSong.title,
                              }),
                              description: t("hymnalExtra.restoreConfirmDesc"),
                              confirmLabel: t("hymnalExtra.restoreBtn"),
                            });
                            if (!ok) return;
                            try {
                              await api.restoreSong(activeSong.uuid);
                              notifySuccess(
                                t("hymnalExtra.restoreSuccessTitle"),
                                t("hymnalExtra.restoreSuccessDesc", { title: activeSong.title })
                              );
                              await refreshSongs();
                            } catch (err) {
                              showErrorDialog(t("hymnalExtra.restoreError"), err);
                            }
                          }}
                        >
                          {t("hymnalExtra.restoreBtn")}
                        </Button>
                      )
                    )}
                  </>
                )}
              </div>

              {/* Compact screens: collapse all song actions into 3-dots menu (except Close X) */}
              <div className="min-[1120px]:hidden">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      title={t("hymnalExtra.songMenuTitle")}
                      aria-label={t("hymnalExtra.songMenuTitle")}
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
                        {viewMode === "simple"
                          ? t("hymnalExtra.backToSlides")
                          : t("hymnalExtra.simpleChordsView")}
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => handleAddSongToQuickQueue(activeSong)}
                    >
                      <Plus className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>{t("hymnalExtra.addToQueue")}</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() => void handleExportSongsPdf([activeSong.uuid])}
                    >
                      <FileDown className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>{t("hymnalExtra.exportPdf")}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => void handlePrintSongs([activeSong.uuid])}
                    >
                      <Printer className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>{t("hymnalExtra.printSong")}</span>
                    </DropdownMenuItem>
                    {canEdit && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() => handleAttachMedia()}
                        >
                          <Upload className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{t("hymnalExtra.uploadLocalMedia")}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={Boolean(activeSong.videoUrl?.trim())}
                          onSelect={() => {
                            if (activeSong.videoUrl?.trim()) return;
                            setYoutubeUrlDraft("");
                            setYoutubeModalOpen(true);
                          }}
                        >
                          <Youtube className="h-3.5 w-3.5 text-red-500" />
                          <span>{t("hymnalExtra.linkYoutubeUrl")}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={openEditorForActive}>
                          <SquarePen className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{t("hymnalExtra.editSong")}</span>
                        </DropdownMenuItem>
                        {activeSong.active ? (
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive focus:bg-destructive/10"
                            onSelect={async () => {
                              const ok = await confirmAction({
                                title: t("hymnalExtra.trashSongConfirmTitle", {
                                  title: activeSong.title,
                                }),
                                description: t("hymnalExtra.deleteConfirmDesc"),
                                confirmLabel: t("hymnalExtra.moveToTrash"),
                                variant: "destructive",
                              });
                              if (!ok) return;
                              try {
                                await api.deleteSong(activeSong.uuid);
                                cleanupDeletedSongs([activeSong.uuid]);
                                notifySuccess(
                                  t("hymnalExtra.trashSongSuccessTitle"),
                                  t("hymnalExtra.deleteSuccessDesc", { title: activeSong.title })
                                );
                                await refreshSongs();
                              } catch (err) {
                                showErrorDialog(t("hymnalExtra.trashSongError"), err);
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{t("hymnalExtra.moveToTrash")}</span>
                          </DropdownMenuItem>
                        ) : (
                          isAdmin && (
                            <DropdownMenuItem
                              onSelect={async () => {
                                const ok = await confirmAction({
                                  title: t("hymnalExtra.restoreConfirmTitle", {
                                    title: activeSong.title,
                                  }),
                                  description: t("hymnalExtra.restoreConfirmDesc"),
                                  confirmLabel: t("hymnalExtra.restoreBtn"),
                                });
                                if (!ok) return;
                                try {
                                  await api.restoreSong(activeSong.uuid);
                                  notifySuccess(
                                    t("hymnalExtra.restoreSuccessTitle"),
                                    t("hymnalExtra.restoreSuccessDesc", {
                                      title: activeSong.title,
                                    })
                                  );
                                  await refreshSongs();
                                } catch (err) {
                                  showErrorDialog(t("hymnalExtra.restoreError"), err);
                                }
                              }}
                            >
                              <RotateCcw className="h-3.5 w-3.5 text-primary" />
                              <span>{t("hymnalExtra.restoreSong")}</span>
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
                title={t("hymnalExtra.closeSongConfirm")}
                onClick={() => void requestCloseActiveSong()}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>

          {/* 2-Column Split Body: Left Local Visor + Right Slides/Styles Tabs */}
          <div className="flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)_clamp(290px,22vw,440px)] gap-2.5">
            {/* LEFT PANE: Clean Local Live Projection Preview + Slide Neighbors + Media Bar */}
            <div className="min-w-0 min-h-0 flex flex-col overflow-y-auto overflow-x-hidden text-xs">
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
                      isFav
                        ? t("hymnalExtra.addedToFavorites")
                        : t("hymnalExtra.removedFromFavorites"),
                      activeSong.title
                    );
                    await refreshSongs();
                  } catch (err) {
                    showErrorDialog(t("hymnalExtra.favoriteError"), err);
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
                onSongUpdated={(updated) => {
                  setActiveSong(updated);
                  void refreshSongs();
                }}
                onRequestAttachLocalMedia={(preferredType) => handleAttachMedia(preferredType)}
                onRequestLinkYoutube={() => {
                  setYoutubeUrlDraft(activeSong.videoUrl?.trim() ?? "");
                  setYoutubeModalOpen(true);
                }}
                onMediaStartLive={() => {
                  if (!isThisSongLive && songSlides.length > 0) {
                    handleProjectSlide(0);
                  }
                }}
              />
            </div>

          {/* RIGHT PANE: Floating flat rounded container with Slides | Styles tabs */}
          <div className="relative z-10 min-h-0 m-2.5 ml-0 rounded-2xl flex flex-col overflow-hidden surface-side-pane">
            <SidePaneTabBar
              tabs={[
                {
                  id: "slides",
                  label:
                    viewMode === "simple"
                      ? t("hymnalExtra.simpleViewTitle")
                      : t("hymnalExtra.slidesTitle"),
                  icon: <Layers className="h-3.5 w-3.5 shrink-0" />,
                  badge: songSlides.length,
                },
                {
                  id: "styles",
                  label: t("nav.styles"),
                  icon: <Palette className="h-3.5 w-3.5 shrink-0" />,
                },
              ]}
              activeTab={rightPaneTab}
              onTabChange={setRightPaneTab}
              actions={
                rightPaneTab === "styles" ? (
                  <StyleTabActions context="hymnal" target={styleTarget} />
                ) : viewMode === "presentation" &&
                  (sectionJumpTargets.length > 0 || songSlides.length > 0) ? (
                  <>
                    {/* Wide screens: show section jump + locate inline */}
                    <div className="hidden min-[1600px]:flex items-center gap-1">
                      {sectionJumpTargets.length > 0 && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <RoundIconButton
                              size="sm"
                              title={t("hymnalExtra.jumpToSectionMenuAria")}
                              aria-label={t("hymnalExtra.jumpToSectionMenuAria")}
                            >
                              <ListMusic className="h-3.5 w-3.5" />
                            </RoundIconButton>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-64">
                            <div className="max-h-72 overflow-y-auto overflow-x-hidden">
                            <div className="px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground">
                              {t("hymnalExtra.jumpToSectionMenuTitle")}
                            </div>
                            <DropdownMenuSeparator />
                            {sectionJumpTargets.map((sec, sIdx) => {
                              const activeSlideObj = songSlides[isThisSongLive ? liveIndex : 0];
                              const isCurrentSection =
                                activeSlideObj?.section?.trim().toLowerCase() ===
                                sec.label.toLowerCase();
                              return (
                                <DropdownMenuItem
                                  key={`${sec.label}-${sec.slideIndex}`}
                                  onSelect={() => {
                                    handleProjectSlide(sec.slideIndex);
                                    window.requestAnimationFrame(() => {
                                      scrollSlideIntoViewWithLookahead(
                                        "data-hymnal-slide-index",
                                        sec.slideIndex,
                                        "center"
                                      );
                                    });
                                  }}
                                  className={`flex items-center gap-2 text-xs cursor-pointer ${
                                    isCurrentSection ? "bg-primary/10 text-primary font-semibold" : ""
                                  }`}
                                >
                                  <span className="inline-flex items-center justify-center min-w-[22px] h-5 rounded-full bg-primary/15 text-primary px-1.5 text-[10px] font-mono font-semibold tabular-nums shrink-0">
                                    {sIdx < 9 ? sIdx + 1 : `#${sec.slideIndex + 1}`}
                                  </span>
                                  <span className="truncate">{sec.label}</span>
                                </DropdownMenuItem>
                              );
                            })}
                            </div>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                      {songSlides.length > 0 && (
                        <RoundIconButton
                          size="sm"
                          title={t("hymnalExtra.locateSlideTitle")}
                          aria-label={t("hymnalExtra.locateSlideTitle")}
                          onClick={() => scrollToActiveHymnalSlide("center")}
                        >
                          <LocateFixed className="h-3.5 w-3.5" />
                        </RoundIconButton>
                      )}
                    </div>

                    {/* Compact right pane: collapse into single 3-dots menu */}
                    <div className="min-[1600px]:hidden">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <RoundIconButton
                            size="sm"
                            title={t("hymnalExtra.jumpToSectionMenuAria")}
                            aria-label={t("hymnalExtra.jumpToSectionMenuAria")}
                          >
                            <MoreVertical className="h-3.5 w-3.5" />
                          </RoundIconButton>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-60">
                          <div className="max-h-72 overflow-y-auto overflow-x-hidden">
                          {songSlides.length > 0 && (
                            <DropdownMenuItem onSelect={() => scrollToActiveHymnalSlide("center")}>
                              <LocateFixed className="h-3.5 w-3.5 text-primary" />
                              <span>{t("hymnalExtra.locateSlideTitle")}</span>
                            </DropdownMenuItem>
                          )}
                          {sectionJumpTargets.length > 0 && (
                            <>
                              {songSlides.length > 0 && <DropdownMenuSeparator />}
                              <div className="px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                                {t("hymnalExtra.jumpToSectionMenuTitle")}
                              </div>
                              {sectionJumpTargets.map((sec, sIdx) => {
                                const activeSlideObj = songSlides[isThisSongLive ? liveIndex : 0];
                                const isCurrentSection =
                                  activeSlideObj?.section?.trim().toLowerCase() ===
                                  sec.label.toLowerCase();
                                return (
                                  <DropdownMenuItem
                                    key={`compact-${sec.label}-${sec.slideIndex}`}
                                    onSelect={() => {
                                      handleProjectSlide(sec.slideIndex);
                                      window.requestAnimationFrame(() => {
                                        scrollSlideIntoViewWithLookahead(
                                          "data-hymnal-slide-index",
                                          sec.slideIndex,
                                          "center"
                                        );
                                      });
                                    }}
                                    className={`flex items-center gap-2 text-xs cursor-pointer ${
                                      isCurrentSection ? "bg-primary/10 text-primary font-semibold" : ""
                                    }`}
                                  >
                                    <span className="inline-flex items-center justify-center min-w-[22px] h-5 rounded-full bg-primary/15 text-primary px-1.5 text-[10px] font-mono font-semibold tabular-nums shrink-0">
                                      {sIdx < 9 ? sIdx + 1 : `#${sec.slideIndex + 1}`}
                                    </span>
                                    <span className="truncate">{sec.label}</span>
                                  </DropdownMenuItem>
                                );
                              })}
                            </>
                          )}
                          </div>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </>
                ) : viewMode === "simple" ? (
                  <>
                    {/* Wide screens: show A- / A+ inline */}
                    <div className="hidden min-[1600px]:flex items-center gap-1">
                      <RoundIconButton
                        size="sm"
                        title={`${t("hymnalExtra.fontSizeLabel")} (-)`}
                        aria-label={`${t("hymnalExtra.fontSizeLabel")} (-)`}
                        disabled={simpleFontSize <= 12}
                        onClick={() => setSimpleFontSize((s) => Math.max(12, s - 2))}
                        className="text-[10.5px] font-bold"
                      >
                        A-
                      </RoundIconButton>
                      <RoundIconButton
                        size="sm"
                        title={`${t("hymnalExtra.fontSizeLabel")} (+)`}
                        aria-label={`${t("hymnalExtra.fontSizeLabel")} (+)`}
                        disabled={simpleFontSize >= 32}
                        onClick={() => setSimpleFontSize((s) => Math.min(32, s + 2))}
                        className="text-[10.5px] font-bold"
                      >
                        A+
                      </RoundIconButton>
                    </div>

                    {/* Compact right pane: collapse into single 3-dots menu */}
                    <div className="min-[1600px]:hidden">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <RoundIconButton
                            size="sm"
                            title={t("hymnalExtra.fontSizeLabel")}
                            aria-label={t("hymnalExtra.fontSizeLabel")}
                          >
                            <MoreVertical className="h-3.5 w-3.5" />
                          </RoundIconButton>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                            <span>{t("hymnalExtra.fontSizeLabel")}</span>
                            <span className="font-mono text-primary tabular-nums">
                              {simpleFontSize}px
                            </span>
                          </div>
                          <DropdownMenuSeparator />
                          <div className="p-1.5 grid grid-cols-2 gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs font-semibold"
                              disabled={simpleFontSize <= 12}
                              onClick={() => setSimpleFontSize((s) => Math.max(12, s - 2))}
                            >
                              A-
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs font-semibold"
                              disabled={simpleFontSize >= 32}
                              onClick={() => setSimpleFontSize((s) => Math.min(32, s + 2))}
                            >
                              A+
                            </Button>
                          </div>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </>
                ) : null
              }
            />

        {rightPaneTab === "styles" ? (
          <ProjectionStyleControls
            context="hymnal"
            target={styleTarget}
            onTargetChange={setStyleTarget}
          />
        ) : !activeSong ? (
          <div className="flex-1 flex items-center justify-center p-4">
            <EmptyState
              compact
              icon={<Layers className="h-5 w-5" />}
              title={t("hymnalExtra.noOpenSongTitle")}
              description={t("hymnalExtra.noOpenSongDesc")}
            />
          </div>
        ) : (
          <>
            {/* Scrollable Slides List / Simple ChordPro View */}
            <div className="flex-1 min-h-0 overflow-y-auto px-3.5 pt-2.5 pb-3 space-y-2">
              {viewMode === "simple" ? (
                <div className="space-y-3">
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
                              label: t("hymnalExtra.projectThisSlide"),
                              icon: <Play />,
                              onSelect: () => handleProjectSlide(idx),
                            },
                            ...(canExpressEdit
                              ? [
                                  {
                                    label: t("hymnalExtra.expressEditSlide"),
                                    icon: <Pencil />,
                                    onSelect: () => openExpressSlideEdit(baseSlideUuid, idx + 1),
                                  } as ContextMenuEntry,
                                ]
                              : []),
                            {
                              label: t("hymnalExtra.goToFirstSlide"),
                              icon: <RotateCcw />,
                              disabled: idx === 0,
                              onSelect: () => handleProjectSlide(0),
                            },
                            { type: "separator" },
                            {
                              label: t("hymnalExtra.copySlideText"),
                              icon: <Copy />,
                              onSelect: async () => {
                                try {
                                  await navigator.clipboard.writeText(slide.text);
                                  notifySuccess(
                                    t("hymnalExtra.slideCopiedTitle"),
                                    t("hymnalExtra.slideCopiedDesc")
                                  );
                                } catch {
                                  // ignore
                                }
                              },
                            },
                          ],
                          `${idx + 1}. ${
                            slide.kind === "cover"
                              ? t("hymnalExtra.coverBadge")
                              : slide.section || t("hymnalExtra.lyricBadge")
                          }`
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
                          {idx + 1}.{" "}
                          {slide.kind === "cover"
                            ? t("hymnalExtra.coverBadge")
                            : slide.section || t("hymnalExtra.lyricBadge")}
                        </Badge>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {canExpressEdit && (
                            <button
                              type="button"
                              title={t("hymnalExtra.expressEditSlide")}
                              aria-label={t("hymnalExtra.editSlideAria", { num: idx + 1 })}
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
                                ? t("hymnalExtra.autoplayRemainingTitle")
                                : hasCustomDuration
                                  ? t("hymnalExtra.customDurationTitle")
                                  : t("hymnalExtra.defaultDurationTitle")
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

            {/* Slides Footer: Project to External Display / Stop Projecting */}
            <div className="p-3 pt-2 shrink-0">
              {(() => {
                const isProjectingExternal = projectorOpen && isThisSongLive;
                return (
                  <Button
                    type="button"
                    size="sm"
                    variant={isProjectingExternal ? "outline" : "default"}
                    className={`w-full h-8 text-xs ${
                      isProjectingExternal
                        ? "border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                        : ""
                    }`}
                    disabled={!isProjectingExternal && songSlides.length === 0}
                    onClick={() => {
                      if (isProjectingExternal) {
                        useProjectionStore.getState().clearScreen();
                      } else {
                        handleProjectSlide(isThisSongLive ? liveIndex : 0);
                        void openExternalProjectorIfClosed();
                      }
                    }}
                  >
                    {isProjectingExternal ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" /> {t("common.stopProjecting")}
                      </>
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" /> {t("common.project")}
                      </>
                    )}
                  </Button>
                );
              })()}
            </div>
          </>
        )}
          </div>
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
                    <SheetTitle className="truncate">
                      {formatSongTitle(previewSong.title)}
                    </SheetTitle>
                    <SheetDescription className="mt-1 truncate">
                      {previewSong.authors.map((a) => a.name).join(", ") ||
                        t("hymnalExtra.unknownAuthor")}
                      {previewSong.sourceSubtitle !== undefined && previewSong.sourceSubtitle !== null
                        ? previewSong.sourceSubtitle.trim()
                          ? ` • ${previewSong.sourceSubtitle}`
                          : ""
                        : `${previewSong.page ? ` • ${t("hymnalExtra.pageShort", { page: previewSong.page })}` : ""}${previewSong.number ? ` • ${t("hymnalExtra.numberShort", { number: previewSong.number })}` : ""}`}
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
                    title={t("hymnalExtra.noLyricsTitle")}
                    description={t("hymnalExtra.noLyricsDesc")}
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
                  {t("common.close")}
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setSelectedSongUuid(previewSong.uuid);
                    setPreviewDrawerOpen(false);
                  }}
                >
                  {t("hymnalExtra.openInVisor")}
                </Button>
              </SheetFooter>
            </>
          ) : (
            <SheetBody className="flex items-center justify-center text-xs text-muted-foreground">
              {t("hymnalExtra.loadingPreview")}
            </SheetBody>
          )}
        </SheetContent>
      </Sheet>

      {/* YouTube / Web Video URL Modal */}
      <Dialog
        open={localMediaModalOpen}
        onOpenChange={(open) => {
          if (!open && !savingLocalMedia) setLocalMediaModalOpen(false);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Upload className="h-4 w-4 text-primary" />
              {t("hymnalExtra.localMediaModalTitle")}
            </DialogTitle>
            <DialogDescription>
              {t("hymnalExtra.localMediaModalDesc")}
            </DialogDescription>
          </DialogHeader>

          {(() => {
            const existingSameType =
              activeSong && localMediaType
                ? activeSong.localMedia.find((m) => m.mediaType === localMediaType) ?? null
                : null;
            const selectedFilename = localMediaFilePath
              ? localMediaFilePath.split(/[\\/]/).pop() ?? localMediaFilePath
              : null;

            return (
              <form onSubmit={(e) => void handleConfirmAttachLocalMedia(e)} className="space-y-4">
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.08] p-3 flex items-start gap-2.5 text-xs">
                  <Info className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0">
                    <div className="font-semibold text-amber-800 dark:text-amber-200">
                      {t("hymnalExtra.localMediaReplaceNoticeTitle")}
                    </div>
                    <p className="text-[11px] text-amber-900/80 dark:text-amber-200/80 leading-relaxed">
                      {t("hymnalExtra.localMediaReplaceNoticeDesc")}
                    </p>
                    {existingSameType && (
                      <p className="text-[11px] font-medium text-amber-900 dark:text-amber-100 pt-0.5 truncate">
                        {localMediaType === "audio"
                          ? t("hymnalExtra.localMediaWillReplaceAudio", {
                              name:
                                existingSameType.displayName?.trim() ||
                                existingSameType.originalFilename,
                            })
                          : t("hymnalExtra.localMediaWillReplaceVideo", {
                              name:
                                existingSameType.displayName?.trim() ||
                                existingSameType.originalFilename,
                            })}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium block">
                    {t("hymnalExtra.localMediaFileLabel")}
                  </label>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0"
                      onClick={() => void handlePickLocalMediaFile()}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {selectedFilename
                        ? t("hymnalExtra.localMediaChangeFile")
                        : t("hymnalExtra.localMediaChooseFile")}
                    </Button>
                    <div className="min-w-0 flex-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                      {localMediaType && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 text-primary px-2 py-0.5 text-[10px] font-semibold shrink-0">
                          {localMediaType === "audio" ? (
                            <Music className="h-2.5 w-2.5" />
                          ) : (
                            <Film className="h-2.5 w-2.5" />
                          )}
                          {localMediaType === "audio"
                            ? t("hymnalExtra.localMediaTypeAudio")
                            : t("hymnalExtra.localMediaTypeVideo")}
                        </span>
                      )}
                      <span className="truncate">
                        {selectedFilename || t("hymnalExtra.localMediaNoFileSelected")}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium block">
                    {t("hymnalExtra.localMediaNameLabel")}
                  </label>
                  <Input
                    type="text"
                    maxLength={120}
                    value={localMediaNameDraft}
                    onChange={(e) => setLocalMediaNameDraft(e.target.value)}
                    placeholder={t("hymnalExtra.localMediaNamePlaceholder")}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    {t("hymnalExtra.localMediaNameHint")}
                  </p>
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={savingLocalMedia}
                    onClick={() => setLocalMediaModalOpen(false)}
                  >
                    {t("common.cancel")}
                  </Button>
                  <Button
                    type="submit"
                    disabled={savingLocalMedia || !localMediaFilePath || !localMediaType}
                  >
                    <Save className="h-4 w-4" />
                    {savingLocalMedia
                      ? t("common.saving")
                      : existingSameType
                        ? t("hymnalExtra.localMediaReplaceBtn")
                        : t("hymnalExtra.localMediaSaveBtn")}
                  </Button>
                </DialogFooter>
              </form>
            );
          })()}
        </DialogContent>
      </Dialog>

      <Dialog open={youtubeModalOpen} onOpenChange={setYoutubeModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Youtube className="h-4 w-4 text-red-500" />
              {t("hymnalExtra.linkYoutubeUrl")}
            </DialogTitle>
            <DialogDescription>
              {t("hymnalExtra.youtubeModalDesc")}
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
                void refreshSongs();
                setYoutubeModalOpen(false);
                notifySuccess(
                  youtubeUrlDraft.trim()
                    ? t("hymnalExtra.youtubeLinked")
                    : t("hymnalExtra.youtubeRemoved"),
                  activeSong.title
                );
              } catch (err) {
                showErrorDialog(t("hymnalExtra.youtubeSaveError"), err);
              } finally {
                setSavingYoutube(false);
              }
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label className="text-xs font-medium block">{t("hymnalExtra.youtubeUrlLabel")}</label>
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
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={savingYoutube}>
                <Save className="h-4 w-4" />
                {savingYoutube ? t("common.saving") : t("hymnalExtra.saveLink")}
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
              {t("hymnalExtra.expressEditTitle", { num: expressEditSlide?.slideNumber ?? 0 })}
            </DialogTitle>
            <DialogDescription>
              {t("hymnalExtra.expressEditDesc", { title: activeSong?.title ?? "" })}
            </DialogDescription>
          </DialogHeader>
          {expressEditSlide && (
            <form onSubmit={(e) => void handleSaveExpressSlide(e)} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="express-slide-section" className="text-xs">
                  {t("hymnalExtra.sectionLabel")}
                </Label>
                <Input
                  id="express-slide-section"
                  value={expressEditSlide.section}
                  onChange={(e) =>
                    setExpressEditSlide((prev) =>
                      prev ? { ...prev, section: e.target.value } : prev
                    )
                  }
                  placeholder={t("hymnalExtra.sectionPlaceholder")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="express-slide-text" className="text-xs">
                  {t("hymnalExtra.slideContentLabel")}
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
                  placeholder={t("hymnalExtra.slideContentPlaceholder")}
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
                  {t("common.cancel")}
                </Button>
                <Button
                  type="submit"
                  disabled={savingExpressSlide || !expressEditSlide.text.trim()}
                >
                  <Save className="h-4 w-4" />
                  {savingExpressSlide ? t("common.saving") : t("hymnalExtra.saveChanges")}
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
        onSongsDeleted={cleanupDeletedSongs}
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
              {t("hymnalExtra.hardDeleteTitle")}
            </DialogTitle>
            <DialogDescription>
              {t("hymnalExtra.hardDeleteDescBefore")}
              <strong>{licenseDeleteSongTarget?.title}</strong>
              {t("hymnalExtra.hardDeleteDescAfter")}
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
                cleanupDeletedSongs([target.uuid]);
                setLicenseDeleteSongTarget(null);
                setLicenseDeletePassword("");
                setLicenseDeleteReason("");
                notifySuccess(
                  t("hymnalExtra.hardDeleteSuccessTitle"),
                  t("hymnalExtra.hardDeleteSuccessDesc", { title: target.title })
                );
                await refreshSongs();
              } catch (err) {
                showErrorDialog(t("hymnalExtra.hardDeleteError"), err);
              } finally {
                setLicenseDeletingSong(false);
              }
            }}
            className="space-y-3"
          >
            <div className="space-y-1.5">
              <label className="block text-xs font-medium">
                {t("hymnalExtra.licenseReasonLabel")}
              </label>
              <Input
                autoFocus
                value={licenseDeleteReason}
                onChange={(e) => setLicenseDeleteReason(e.target.value)}
                placeholder={t("hymnalExtra.licenseReasonPlaceholder")}
                required
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium">
                {t("hymnalExtra.adminPasswordLabel")}
              </label>
              <Input
                type="password"
                value={licenseDeletePassword}
                onChange={(e) => setLicenseDeletePassword(e.target.value)}
                placeholder={t("hymnalExtra.adminPasswordPlaceholder")}
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setLicenseDeleteSongTarget(null)}
              >
                {t("common.cancel")}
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
                {licenseDeletingSong
                  ? t("hymnalExtra.deleting")
                  : t("hymnalExtra.deletePermanently")}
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
                  {formatSongTitle(pSong.title)}
                </h1>
                <div className="text-xs text-neutral-600 mt-1 pb-3 mb-4 border-b border-neutral-300 flex flex-wrap gap-3">
                  {pSong.toneName && (
                    <span>{t("common.keyPrefix", { tone: pSong.toneName })}</span>
                  )}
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
                      pSong.publicDomain ? t("common.publicDomain") : null,
                      pSong.ccliSong
                        ? t("hymnalExtra.printCcli", { ccli: pSong.ccliSong })
                        : null,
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
              t("hymnalExtra.webDraftReadyTitle"),
              payload.appliedTimings
                ? t("hymnalExtra.webDraftReadyLrcDesc", {
                    title: payload.title,
                    count: payload.slides.length,
                  })
                : t("hymnalExtra.webDraftReadyDesc", {
                    title: payload.title,
                    count: payload.slides.length,
                  })
            );
          }}
        />
      )}

      </PageContainer>
    </div>
  );
};
