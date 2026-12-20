import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookMarked,
  BookOpen,
  Eye,
  FileEdit,
  FileText,
  Film,
  Globe,
  Hash,
  Heart,
  History,
  Layers,
  Link2,
  LocateFixed,
  Mic2,
  MoreVertical,
  Music,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shield,
  Square,
  SquarePen,
  Star,
  StickyNote,
  Timer,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
import { api } from "@/lib/tauriApi";
import { parseChordProLine, transposeChord } from "@/lib/chordpro";
import { applySlideLineFormatting, buildSongSlideSequence } from "@/lib/slides";
import { resolveModuleStyle } from "@/lib/visorStyles";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore, useLiveProjectionPayload } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { LocalVisorStage } from "@/features/projector/LocalVisorStage";
import { ProjectionStyleControls } from "@/features/projector/ProjectionStyleControls";
import { Button } from "@/components/ui/button";
import { AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge, Input, Textarea } from "@/components/ui/primitives";
import { Card, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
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
  Song,
  SongSlideInput,
  SongSource,
  SongSourceLinkInput,
  SongSummary,
  SongType,
  Tag,
  Tone,
} from "@/types/models";

function extractCodeLetter(code?: string | null): string | null {
  if (!code) return null;
  const normalized = code.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const match = normalized.match(/[A-Za-z]/);
  return match ? match[0].toUpperCase() : null;
}

type HymnalQuickFilter = "all" | "favorites" | "notes" | "drafts" | `code:${string}`;

export const HymnalWorkspace: React.FC = () => {
  const { activeUser, activeTab, church, selectedSongUuid, setSelectedSongUuid } = useAppStore();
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
    scrollRatio,
    projectSlides,
    setTransposeSemitones,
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
  const [songPage, setSongPage] = useState(1);
  const songPageSize = 20;
  const [songTypes, setSongTypes] = useState<SongType[]>([]);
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

  // Editor state
  const [editUuid, setEditUuid] = useState<string | undefined>(undefined);
  const [editCode, setEditCode] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editNumber, setEditNumber] = useState("");
  const [editPage, setEditPage] = useState("");
  const [editTypeUuid, setEditTypeUuid] = useState("");
  const [editLanguageUuid, setEditLanguageUuid] = useState("");
  const [editToneId, setEditToneId] = useState<string>("");
  const [editAuthors, setEditAuthors] = useState("");
  const [editTagUuids, setEditTagUuids] = useState<string[]>([]);
  const [editSources, setEditSources] = useState<SongSourceLinkInput[]>([]);
  const [sourceToAddUuid, setSourceToAddUuid] = useState<string>("");
  const [editIsMix, setEditIsMix] = useState(false);
  const [editIsNote, setEditIsNote] = useState(false);
  const [editIsDraft, setEditIsDraft] = useState(false);
  const [editPublicDomain, setEditPublicDomain] = useState(false);
  const [editCopyright, setEditCopyright] = useState("");
  const [editCcli, setEditCcli] = useState("");
  const [editRawLyrics, setEditRawLyrics] = useState("");
  const [editorMessage, setEditorMessage] = useState<string | null>(null);

  const refreshCatalogs = async () => {
    const [t, l, tn, tg, src] = await Promise.all([
      api.listSongTypes(),
      api.listLanguages(),
      api.listTones(),
      api.listTags(),
      api.listSongSources(false, false),
    ]);
    setSongTypes(t);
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

  const notesCount = useMemo(
    () => publishedSongs.filter((s) => s.isNote).length,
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
    if (quickFilter === "notes") return publishedSongs.filter((s) => s.isNote);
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

  useEffect(() => {
    if (!selectedSongUuid) {
      setActiveSong(null);
      return;
    }
    void api.getSong(selectedSongUuid).then((song) => {
      setActiveSong(song);
    });
  }, [selectedSongUuid]);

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

  const isThisSongLive =
    livePayload.source === "song" &&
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
      projectSlides("song", songSlides, Math.min(liveIndex, songSlides.length - 1), {
        songTitle: activeSong.title,
        songTone: activeSong.toneName,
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
    if (!isThisSongLive || viewMode !== "presentation") return;
    scrollToActiveHymnalSlide("nearest");
  }, [isThisSongLive, liveIndex, activeSong?.uuid, viewMode]);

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
    projectSlides("song", songSlides, index, {
      songTitle: activeSong.title,
      songTone: activeSong.toneName,
      transposeSemitones,
    });
  };

  const openEditorForNew = () => {
    setEditUuid(undefined);
    setEditCode("");
    setEditTitle("");
    setEditNumber("");
    setEditPage("");
    setEditTypeUuid(songTypes[0]?.uuid ?? "");
    setEditLanguageUuid(languages[0]?.uuid ?? "");
    setEditToneId("");
    setEditAuthors("");
    setEditTagUuids([]);
    setEditSources(
      availableSources.length > 0
        ? [{ sourceUuid: availableSources[0].uuid, isPrimary: true, values: {} }]
        : []
    );
    setSourceToAddUuid("");
    setEditIsMix(false);
    setEditIsNote(false);
    setEditIsDraft(false);
    setEditPublicDomain(false);
    setEditCopyright("");
    setEditCcli("");
    setEditRawLyrics("Estrofa 1:\n[G]Escribe aquí la letra\n\nCoro:\n[C]Coro de la canción");
    setEditorMessage(null);
    setViewMode("editor");
  };

  const populateEditorFromSong = (song: Song) => {
    setEditUuid(song.uuid);
    setEditCode(song.code ?? "");
    setEditTitle(song.title);
    setEditNumber(song.number ?? "");
    setEditPage(song.page ?? "");
    setEditTypeUuid(song.songTypeUuid ?? "");
    setEditLanguageUuid(song.languageUuid ?? "");
    setEditToneId(song.toneId ? String(song.toneId) : "");
    setEditAuthors(song.authors.map((a) => a.name).join(", "));
    setEditTagUuids(song.tags.map((t) => t.uuid));
    setEditSources(
      (song.sources ?? []).map((s) => ({
        sourceUuid: s.sourceUuid,
        isPrimary: s.isPrimary,
        values: { ...s.values },
      }))
    );
    setSourceToAddUuid("");
    setEditIsMix(song.isMix);
    setEditIsNote(song.isNote);
    setEditIsDraft(song.isDraft);
    setEditPublicDomain(song.publicDomain);
    setEditCopyright(song.copyright ?? "");
    setEditCcli(song.ccliSong ?? "");
    setEditRawLyrics(
      song.slides
        .map((s) => `${s.section}:\n${s.chordText || s.text}`)
        .join("\n\n")
    );
    setEditorMessage(null);
    setViewMode("editor");
  };

  const openEditorForActive = () => {
    if (!activeSong) return;
    populateEditorFromSong(activeSong);
  };

  const openEditorForSongUuid = async (songUuid: string) => {
    try {
      const full = await api.getSong(songUuid);
      setActiveSong(full);
      setSelectedSongUuid(full.uuid);
      populateEditorFromSong(full);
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

  const handleSaveSong = async () => {
    if (!editTitle.trim()) {
      setEditorMessage("El título es obligatorio.");
      return;
    }
    const ok = await confirmAction({
      title: editUuid ? "¿Guardar cambios de la canción?" : "¿Crear nueva canción?",
      description: editUuid
        ? `Se actualizará "${editTitle.trim()}" en la base de datos local.`
        : `Se agregará "${editTitle.trim()}" al himnario local.`,
      confirmLabel: editUuid ? "Guardar cambios" : "Crear canción",
    });
    if (!ok) return;
    try {
      const parsedSlides: SongSlideInput[] = await api.parseRawLyrics(editRawLyrics);
      // Keep legacy page/number synced if a source has Página/Número fields
      let syncedPage = editPage.trim() || null;
      let syncedNumber = editNumber.trim() || null;
      for (const link of editSources) {
        const srcMeta = availableSources.find((s) => s.uuid === link.sourceUuid);
        if (!srcMeta) continue;
        for (const f of srcMeta.fields) {
          const val = (link.values[f.uuid] ?? "").trim();
          if (!val) continue;
          const lower = f.name.toLowerCase();
          if (lower === "página" || lower === "pagina") syncedPage = val;
          if (lower === "número" || lower === "numero") syncedNumber = val;
        }
      }
      const saved = await api.saveSong({
        uuid: editUuid,
        code: editCode.trim() ? editCode.trim().toUpperCase() : null,
        title: editTitle.trim(),
        number: syncedNumber,
        page: syncedPage,
        songTypeUuid: editTypeUuid || null,
        languageUuid: editLanguageUuid || null,
        toneId: editToneId ? Number(editToneId) : null,
        isMix: editIsMix,
        isNote: editIsNote,
        isDraft: editIsDraft,
        visible: true,
        editable: true,
        deletable: true,
        publicDomain: editPublicDomain,
        copyright: editCopyright.trim() || null,
        ccliSong: editCcli.trim() || null,
        authorNames: editAuthors
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        tagUuids: editTagUuids,
        slides: parsedSlides,
        sources: editSources,
      });
      setActiveSong(saved);
      setSelectedSongUuid(saved.uuid);
      setViewMode("presentation");
      notifySuccess(
        editUuid ? "Canción actualizada" : "Canción creada",
        `"${saved.title}" se guardó en el himnario.`
      );
      await refreshSongs();
    } catch (err) {
      setEditorMessage(String(err));
      showErrorDialog("Error al guardar canción", err);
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

  const handleAttachMedia = async (mediaType: "audio" | "video") => {
    if (!activeSong) return;
    const selected = await openFileDialog({
      multiple: false,
      filters:
        mediaType === "audio"
          ? [{ name: "Audio (MP3/AAC)", extensions: ["mp3", "aac", "m4a", "wav", "ogg"] }]
          : [{ name: "Video (MP4 H.264)", extensions: ["mp4", "webm", "mov"] }],
    });
    if (typeof selected === "string") {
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

  return (
    <div className="page-shell">
      <div className="flex-1 min-h-0 grid grid-cols-[clamp(360px,24vw,460px)_minmax(0,1fr)] gap-5 overflow-hidden">
      {/* LEFT ISLAND: Instant FTS5 Search + Song List */}
      <Card className="h-full flex flex-col">
        <CardHeader>
          <div className="flex items-center gap-2 min-w-0">
            <Music className="h-4 w-4 text-primary shrink-0" />
            <CardTitle className="truncate">Himnario</CardTitle>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {filteredSongs.length}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setIncludeDeleted((v) => !v)}
                title={includeDeleted ? "Volver a canciones vigentes" : "Ver canciones eliminadas"}
                aria-label={includeDeleted ? "Volver a canciones vigentes" : "Ver canciones eliminadas"}
                className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 transition-all duration-150 ${
                  includeDeleted
                    ? "bg-destructive/15 text-destructive hover:bg-destructive/25"
                    : "bg-transparent text-muted-foreground hover:text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12]"
                }`}
              >
                <History className="h-3.5 w-3.5" />
              </button>
            )}
            {canEdit && (
              <Button size="sm" variant="outlinePrimary" title="Nueva canción" onClick={openEditorForNew}>
                <Plus className="h-3.5 w-3.5" /> Nueva canción
              </Button>
            )}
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

            <button
              type="button"
              title="Notas"
              onClick={() => setQuickFilter(quickFilter === "notes" ? "all" : "notes")}
              className={`h-6 px-2 rounded-full text-[11px] font-medium inline-flex items-center gap-1 border transition-colors ${
                quickFilter === "notes"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background border-border text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              <StickyNote className="h-3 w-3" />
              <span className="tabular-nums">{notesCount}</span>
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
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/50">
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
                    if (viewMode === "editor") setViewMode("presentation");
                  }}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedSongUuid(song.uuid);
                      if (viewMode === "editor") setViewMode("presentation");
                    } else if (e.key === "ArrowDown") {
                      e.preventDefault();
                      (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      (e.currentTarget.previousElementSibling as HTMLElement | null)?.focus();
                    }
                  }}
                  className={`px-3.5 py-2.5 cursor-pointer transition-colors flex items-start gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                    selected ? "bg-primary/15 dark:bg-primary/20" : "hover:bg-accent/50"
                  }`}
                >
                  <div
                    className="pt-0.5 shrink-0"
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

                  <div className="flex-1 min-w-0">
                    {/* Title */}
                    <div className="text-xs font-semibold truncate leading-snug">{song.title}</div>

                    {/* Subtitle: Page & Number */}
                    {subtitleParts.length > 0 && (
                      <div className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                        {subtitleParts.join(" • ")}
                      </div>
                    )}

                    {/* Song Type + Colored Tags + Status Badges */}
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap text-[11px] text-muted-foreground">
                      {song.songTypeName && (
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                          {song.songTypeName}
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
                      <DropdownMenuContent align="end" className="w-44">
                        <DropdownMenuItem
                          onSelect={() => void openPreviewDrawerForSong(song.uuid)}
                        >
                          <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Vista previa</span>
                        </DropdownMenuItem>
                        {canEdit && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onSelect={() => void openEditorForSongUuid(song.uuid)}
                            >
                              <SquarePen className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>Editar</span>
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

      {/* RIGHT AREA: Editor / Empty State / (Center Visor Local + Right Slides) */}
      {viewMode === "editor" ? (
      <Card className="h-full flex flex-col">
            <CardHeader>
              <div className="flex items-center gap-2 min-w-0">
                <SquarePen className="h-4 w-4 text-primary shrink-0" />
                <CardTitle className="truncate">
                  {editUuid ? "Editar Canción" : "Nueva Canción"}
                </CardTitle>
              </div>
              <Button variant="outlinePrimary" size="sm" onClick={() => setViewMode("presentation")}>
                Volver al visor
              </Button>
            </CardHeader>
            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3.5">
              {editorMessage && (
                <div className="rounded-lg bg-destructive/15 text-destructive px-3 py-2 text-xs">
                  {editorMessage}
                </div>
              )}
              <div className="grid grid-cols-4 gap-2.5">
                <div className="col-span-3">
                  <label className="text-[11px] font-medium">Título *</label>
                  <Input leftIcon={<Music />} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
                </div>
                <div>
                  <label className="text-[11px] font-medium">Código</label>
                  <Input
                    leftIcon={<Hash />}
                    value={editCode}
                    onChange={(e) => setEditCode(e.target.value.toUpperCase())}
                    placeholder="Auto"
                  />
                </div>
              </div>

              {/* Dynamic Song Sources */}
              <div className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <BookMarked className="h-3.5 w-3.5 text-primary" />
                    <span className="text-xs font-semibold">Fuentes de la canción</span>
                  </div>
                  {availableSources.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <select
                        className="h-7 rounded-md border border-input bg-background px-2 text-[11px]"
                        value={sourceToAddUuid}
                        onChange={(e) => setSourceToAddUuid(e.target.value)}
                      >
                        <option value="">Seleccionar fuente...</option>
                        {availableSources
                          .filter((s) => !editSources.some((es) => es.sourceUuid === s.uuid))
                          .map((s) => (
                            <option key={s.uuid} value={s.uuid}>
                              {s.name} ({s.kind === "virtual" ? "Virtual" : "Física"})
                            </option>
                          ))}
                      </select>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        disabled={!sourceToAddUuid}
                        onClick={() => {
                          if (!sourceToAddUuid) return;
                          setEditSources((prev) => [
                            ...prev,
                            {
                              sourceUuid: sourceToAddUuid,
                              isPrimary: prev.length === 0,
                              values: {},
                            },
                          ]);
                          setSourceToAddUuid("");
                        }}
                      >
                        <Plus className="h-3 w-3" />
                        Agregar
                      </Button>
                    </div>
                  )}
                </div>

                {editSources.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">
                    Sin fuentes vinculadas. Agrega una fuente para registrar página, número, URL u otros campos.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {editSources.map((link) => {
                      const srcMeta = availableSources.find((s) => s.uuid === link.sourceUuid);
                      if (!srcMeta) return null;
                      return (
                        <div
                          key={link.sourceUuid}
                          className="rounded-md border border-border/70 bg-background p-2.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {srcMeta.kind === "virtual" ? (
                                <Globe className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                              ) : (
                                <BookOpen className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                              )}
                              <span className="text-xs font-medium truncate">{srcMeta.name}</span>
                              {link.isPrimary && (
                                <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0.5 text-[10px] font-medium">
                                  Principal
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {!link.isPrimary && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-6 px-1.5 text-[10px]"
                                  onClick={() =>
                                    setEditSources((prev) =>
                                      prev.map((item) => ({
                                        ...item,
                                        isPrimary: item.sourceUuid === link.sourceUuid,
                                      }))
                                    )
                                  }
                                >
                                  <Star className="h-3 w-3" />
                                  Hacer principal
                                </Button>
                              )}
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-6 w-6 text-destructive hover:text-destructive"
                                title="Quitar fuente"
                                onClick={() =>
                                  setEditSources((prev) => {
                                    const remaining = prev.filter(
                                      (item) => item.sourceUuid !== link.sourceUuid
                                    );
                                    if (
                                      remaining.length > 0 &&
                                      !remaining.some((item) => item.isPrimary)
                                    ) {
                                      remaining[0] = { ...remaining[0], isPrimary: true };
                                    }
                                    return remaining;
                                  })
                                }
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>

                          {srcMeta.fields.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {srcMeta.fields.map((field) => (
                                <div key={field.uuid}>
                                  <label className="text-[10px] font-medium text-muted-foreground flex items-center gap-1">
                                    <span>{field.name}</span>
                                    {field.searchable && (
                                      <span className="text-primary" title="Buscable">
                                        • buscable
                                      </span>
                                    )}
                                  </label>
                                  <Input
                                    type={field.dataType === "url" ? "url" : "text"}
                                    leftIcon={
                                      field.dataType === "url" ? (
                                        <Link2 className="h-3.5 w-3.5" />
                                      ) : field.dataType === "number" ? (
                                        <Hash className="h-3.5 w-3.5" />
                                      ) : (
                                        <FileText className="h-3.5 w-3.5" />
                                      )
                                    }
                                    value={link.values[field.uuid] ?? ""}
                                    onChange={(e) => {
                                      const nextVal = e.target.value;
                                      setEditSources((prev) =>
                                        prev.map((item) =>
                                          item.sourceUuid === link.sourceUuid
                                            ? {
                                                ...item,
                                                values: {
                                                  ...item.values,
                                                  [field.uuid]: nextVal,
                                                },
                                              }
                                            : item
                                        )
                                      );
                                    }}
                                    placeholder={
                                      field.dataType === "url"
                                        ? "https://..."
                                        : field.dataType === "number"
                                          ? "Ej. 42"
                                          : `Valor de ${field.name}`
                                    }
                                  />
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium">Tipo</label>
                  <select
                    className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    value={editTypeUuid}
                    onChange={(e) => setEditTypeUuid(e.target.value)}
                  >
                    <option value="">Sin tipo</option>
                    {songTypes.map((t) => (
                      <option key={t.uuid} value={t.uuid}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-medium">Idioma</label>
                  <select
                    className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    value={editLanguageUuid}
                    onChange={(e) => setEditLanguageUuid(e.target.value)}
                  >
                    <option value="">Sin idioma</option>
                    {languages.map((l) => (
                      <option key={l.uuid} value={l.uuid}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-medium">Tono</label>
                  <select
                    className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                    value={editToneId}
                    onChange={(e) => setEditToneId(e.target.value)}
                  >
                    <option value="">Sin tono</option>
                    {tones.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-medium">Autores (separados por coma)</label>
                  <Input leftIcon={<Mic2 />} value={editAuthors} onChange={(e) => setEditAuthors(e.target.value)} placeholder="Marcos Witt, ..." />
                </div>
                <div>
                  <label className="text-[11px] font-medium">CCLI Canción / Copyright</label>
                  <div className="flex gap-1.5">
                    <Input leftIcon={<Hash />} value={editCcli} onChange={(e) => setEditCcli(e.target.value)} placeholder="CCLI #" />
                    <Input leftIcon={<Shield />} value={editCopyright} onChange={(e) => setEditCopyright(e.target.value)} placeholder="Copyright" />
                  </div>
                </div>
              </div>
              {availableTags.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium block">Etiquetas</label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {availableTags.map((tag) => {
                      const active = editTagUuids.includes(tag.uuid);
                      const color = tag.color || "#3b82f6";
                      return (
                        <button
                          key={tag.uuid}
                          type="button"
                          onClick={() =>
                            setEditTagUuids((prev) =>
                              prev.includes(tag.uuid)
                                ? prev.filter((id) => id !== tag.uuid)
                                : [...prev, tag.uuid]
                            )
                          }
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition-all ${
                            active ? "ring-2 ring-offset-1" : "opacity-60 hover:opacity-100"
                          }`}
                          style={{
                            backgroundColor: active ? `${color}30` : `${color}12`,
                            borderColor: `${color}66`,
                            color,
                          }}
                        >
                          #{tag.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="flex items-center gap-4 text-xs flex-wrap">
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={editIsMix} onChange={(e) => setEditIsMix(e.target.checked)} /> Mix
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={editIsNote} onChange={(e) => setEditIsNote(e.target.checked)} /> Nota (sin portada/FIN)
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={editIsDraft} onChange={(e) => setEditIsDraft(e.target.checked)} /> Borrador
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={editPublicDomain} onChange={(e) => setEditPublicDomain(e.target.checked)} /> Dominio Público
                </label>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium">
                  Letra y Acordes ChordPro (separa diapositivas con una línea en blanco)
                </label>
                <Textarea
                  value={editRawLyrics}
                  onChange={(e) => setEditRawLyrics(e.target.value)}
                  className="min-h-[260px] font-mono text-xs"
                />
              </div>
            </div>
            <CardFooter>
              <Button variant="outline" size="sm" onClick={() => setViewMode("presentation")}>
                Cancelar
              </Button>
              <Button size="sm" onClick={handleSaveSong}>
                <Save className="h-3.5 w-3.5" /> Guardar canción
              </Button>
            </CardFooter>
      </Card>
      ) : !activeSong ? (
        <div className="h-full flex items-center justify-center">
          <EmptyState
            icon={<Music className="h-6 w-6" />}
            title="Ninguna canción seleccionada"
            description="Selecciona una canción en el buscador de la izquierda para abrir el visor local y su listado de diapositivas."
          />
        </div>
      ) : (
        <Card className="h-full min-h-0 min-w-0 flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2.5 min-w-0">
              <Music className="h-4 w-4 text-primary shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <CardTitle className="truncate leading-tight" title={activeSong.title}>
                    {activeSong.title}
                  </CardTitle>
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
              {canEdit && (
                <>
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
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                title="Cerrar canción"
                onClick={() => setSelectedSongUuid(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>

          <div className="flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)_clamp(290px,18vw,350px)] divide-x divide-border/70 overflow-hidden">
            {/* LEFT PANE: Local Live Projection Preview */}
            <div className="min-h-0 overflow-y-auto text-xs">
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
                onToggleAutoplay={handleToggleAutoplay}
                recordingTimings={recordingTimings}
                canRecordTimings={canEdit}
                onToggleRecordTimings={() => void handleToggleRecordTimings()}
              />

              <div className="p-3.5">
                <ProjectionStyleControls
                  context="hymnal"
                  extraItems={
                    activeSong && activeSong.localMedia.length > 0 ? (
                      <AccordionItem value="local_media">
                        <AccordionTrigger>
                          <Film className="h-3.5 w-3.5 text-primary" />
                          <span>Medios Locales Asociados</span>
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                            {activeSong.localMedia.length}
                          </span>
                        </AccordionTrigger>
                        <AccordionContent className="space-y-1.5">
                          {activeSong.localMedia.map((m) => (
                            <div
                              key={m.id}
                              className="flex items-center justify-between text-[11px]"
                            >
                              <span className="truncate">
                                [{m.mediaType.toUpperCase()}] {m.originalFilename}
                              </span>
                              {canEdit && (
                                <button
                                  type="button"
                                  className="text-destructive hover:underline ml-2 shrink-0"
                                  onClick={async () => {
                                    const ok = await confirmAction({
                                      title: "¿Quitar archivo multimedia?",
                                      description: `Se desvinculará "${m.originalFilename}" de esta canción.`,
                                      confirmLabel: "Quitar",
                                      variant: "destructive",
                                    });
                                    if (!ok) return;
                                    await api.removeSongMedia(activeSong.uuid, m.mediaType);
                                    const updated = await api.getSong(activeSong.uuid);
                                    setActiveSong(updated);
                                  }}
                                >
                                  Quitar
                                </button>
                              )}
                            </div>
                          ))}
                        </AccordionContent>
                      </AccordionItem>
                    ) : undefined
                  }
                />
              </div>
            </div>

            {/* RIGHT PANE: Active Song Slides / Simple ChordPro View */}
            <div className="min-h-0 flex flex-col overflow-hidden bg-muted/15">
              <div className="px-3.5 py-2 border-b bg-muted/30 flex items-center justify-between gap-2 shrink-0">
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
            {/* Song Meta + Transposition + Media Strip */}
            <div className="px-3.5 py-2 border-b bg-muted/25 space-y-2 text-xs shrink-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground truncate">
                  {activeSong.authors.map((a) => a.name).join(", ") || "Autor desconocido"}
                </span>
                {activeSong.toneName && (
                  <Badge>{transposeChord(activeSong.toneName, transposeSemitones)}</Badge>
                )}
              </div>

              <div className="flex items-center justify-between gap-1.5 flex-wrap">
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-1.5 text-[11px]"
                    onClick={() => setTransposeSemitones(transposeSemitones - 1)}
                  >
                    -1
                  </Button>
                  <span className="w-7 text-center font-mono text-[11px]">
                    {transposeSemitones > 0 ? `+${transposeSemitones}` : transposeSemitones}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-1.5 text-[11px]"
                    onClick={() => setTransposeSemitones(transposeSemitones + 1)}
                  >
                    +1
                  </Button>
                  {transposeSemitones !== 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-1"
                      onClick={() => setTransposeSemitones(0)}
                    >
                      <RotateCcw className="h-3 w-3" />
                    </Button>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant={autoplayActive ? "default" : "outline"}
                    className="h-6 px-2 text-[11px]"
                    onClick={() => setAutoplayActive(!autoplayActive)}
                  >
                    {autoplayActive ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    Auto
                  </Button>
                  {canEdit && (
                    <>
                      <Button
                        size="icon"
                        variant={recordingTimings ? "destructive" : "outline"}
                        className="h-6 w-6"
                        title={recordingTimings ? "Guardar tiempos" : "Grabar tiempos"}
                        onClick={handleToggleRecordTimings}
                      >
                        <Timer className="h-3 w-3" />
                      </Button>
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-6 w-6"
                        title="Adjuntar audio local"
                        onClick={() => void handleAttachMedia("audio")}
                      >
                        <Upload className="h-3 w-3" />
                      </Button>
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-6 w-6"
                        title="Adjuntar video local"
                        onClick={() => void handleAttachMedia("video")}
                      >
                        <Film className="h-3 w-3" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Scrollable Slides List / Simple ChordPro View */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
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
                    liveSource === "song" && liveSlides[liveIndex]?.id === slide.id;
                  return (
                    <button
                      key={slide.id}
                      data-hymnal-slide-index={idx}
                      type="button"
                      onClick={() => handleProjectSlide(idx)}
                      className={`w-full text-left rounded-xl border p-3 transition-all ${
                        isLive
                          ? "border-primary bg-primary/10 ring-2 ring-primary/35 shadow-sm"
                          : "border-border/80 bg-background/60 hover:border-primary/50 hover:bg-accent/40"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <Badge variant={isLive ? "default" : "secondary"}>
                          {idx + 1}. {slide.kind === "cover" ? "Portada" : slide.section || "Letra"}
                        </Badge>
                        {slide.durationSeconds && (
                          <span className="text-[10px] text-muted-foreground font-mono">
                            {slide.durationSeconds}s
                          </span>
                        )}
                      </div>
                      <div className="text-xs whitespace-pre-line line-clamp-4 leading-relaxed">
                        {slide.text}
                      </div>
                    </button>
                  );
                })
              )}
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
    </div>
  );
};
