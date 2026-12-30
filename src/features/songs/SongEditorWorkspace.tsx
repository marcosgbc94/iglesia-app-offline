import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookMarked,
  BookOpen,
  CaseLower,
  CaseUpper,
  Check,
  Clock,
  Copy,
  Disc3,
  Eye,
  EyeOff,
  FileText,
  GitBranch,
  Globe,
  GripVertical,
  Hash,
  Heading,
  History,
  Layers,
  Link2,
  Mic2,
  Music,
  Plus,
  Redo2,
  RemoveFormatting,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Tags,
  Trash2,
  Undo2,
  WrapText,
  X,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { toIntlLocale, useT } from "@/i18n";
import { formatSongTitle } from "@/lib/utils";
import {
  detectDoubleNewlineSplit,
  enforceMaxCharsOnEdit,
  getMaxLineLength,
  splitTextIntoSlides,
  wrapTextToMaxCharsLive,
  type EditableSlide,
} from "@/lib/slideEditorParser";
import { hasChordTokens, stripChords } from "@/lib/chordpro";
import { buildBackgroundCss, resolveModuleStyle } from "@/lib/visorStyles";
import { ProjectionCanvas, renderAccentedText } from "@/features/projector/ProjectionCanvas";
import { SongVersionHistoryDialog } from "@/features/songs/SongVersionHistoryDialog";
import {
  WebLyricsSearchDialog,
  type WebLyricsImportPayload,
} from "@/features/songs/WebLyricsSearchDialog";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Button, RoundIconButton } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { openContextMenu } from "@/components/ui/context-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  Author,
  Language,
  LiveProjectionPayload,
  MusicGenre,
  Song,
  SongSlideInput,
  SongSource,
  SongSourceLinkInput,
  SongSummary,
  SongType,
  Tag,
  Tone,
} from "@/types/models";

interface SongEditorWorkspaceProps {
  initialSong: Song | null;
  initialVersionOf?: Song | null;
  initialWebImport?: WebLyricsImportPayload | null;
  webLyricsSearchEnabled?: boolean;
  songTypes: SongType[];
  musicGenres: MusicGenre[];
  languages: Language[];
  tones: Tone[];
  availableTags: Tag[];
  availableSources: SongSource[];
  allSongs?: SongSummary[];
  onCatalogsChanged: () => Promise<void>;
  onSaved: (song: Song) => void;
  onCancel: () => void;
}

const SECTION_PRESETS = [
  "Estrofa 1",
  "Estrofa 2",
  "Estrofa 3",
  "Estrofa 4",
  "Coro",
  "Pre-Coro",
  "Puente",
  "Intro",
  "Outro",
  "Instrumental",
  "Final",
];

const QUICK_TAG_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
  "#64748b",
];

function buildInitialSlides(song: Song | null): EditableSlide[] {
  if (!song || song.slides.length === 0) {
    return [
      {
        tempId: crypto.randomUUID(),
        section: "Estrofa 1",
        text: "",
        durationSeconds: null,
        mixTitle: null,
        tone: null,
      },
    ];
  }
  return song.slides.map((s) => ({
    tempId: s.uuid || crypto.randomUUID(),
    uuid: s.uuid,
    section: s.section || "Estrofa",
    text: s.chordText || s.text,
    durationSeconds: s.durationSeconds ?? null,
    mixTitle: s.mixTitle ?? null,
    tone: s.tone ?? null,
  }));
}

export const SongEditorWorkspace: React.FC<SongEditorWorkspaceProps> = ({
  initialSong,
  initialVersionOf = null,
  initialWebImport = null,
  webLyricsSearchEnabled = false,
  songTypes,
  musicGenres,
  languages,
  tones,
  availableTags,
  availableSources,
  allSongs = [],
  onCatalogsChanged,
  onSaved,
  onCancel,
}) => {
  const { t, locale } = useT();
  const activeUser = useAppStore((s) => s.activeUser);

  const formatPresetLabel = (preset: string): string => {
    switch (preset) {
      case "Estrofa 1":
        return t("songEditor.preset_verse1");
      case "Estrofa 2":
        return t("songEditor.preset_verse2");
      case "Estrofa 3":
        return t("songEditor.preset_verse3");
      case "Estrofa 4":
        return t("songEditor.preset_verse4");
      case "Coro":
        return t("songEditor.preset_chorus");
      case "Pre-Coro":
        return t("songEditor.preset_preChorus");
      case "Puente":
        return t("songEditor.preset_bridge");
      case "Intro":
        return t("songEditor.preset_intro");
      case "Outro":
        return t("songEditor.preset_outro");
      case "Instrumental":
        return t("songEditor.preset_instrumental");
      case "Final":
        return t("songEditor.preset_final");
      default:
        return preset;
    }
  };
  const isAdmin = activeUser?.role === "Administrator";
  const [webSearchOpen, setWebSearchOpen] = useState(false);
  const preferences = useProjectionStore((s) => s.preferences);
  const baseSeed = initialSong ?? initialVersionOf;
  const maxCharsPerLine = useProjectionStore((s) => s.maxCharsPerLine);
  const maxLinesPerSlide = useProjectionStore((s) => s.maxLinesPerSlide);
  const hymnalStyle = useMemo(
    () => resolveModuleStyle(preferences, "hymnal", "internal"),
    [preferences]
  );

  // Metadata state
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

  const [title, setTitle] = useState(
    initialSong?.title ?? initialVersionOf?.title ?? initialWebImport?.title ?? ""
  );
  const [altTitle, setAltTitle] = useState(
    initialSong?.altTitle ?? initialVersionOf?.altTitle ?? ""
  );
  const [songTypeUuid, setSongTypeUuid] = useState(baseSeed?.songTypeUuid ?? "");
  const [musicGenreUuid, setMusicGenreUuid] = useState(baseSeed?.musicGenreUuid ?? "");
  const [languageUuid, setLanguageUuid] = useState(
    baseSeed?.languageUuid ?? defaultSpanishUuid
  );
  const [year, setYear] = useState(
    baseSeed?.year != null ? String(baseSeed.year) : ""
  );
  const [album, setAlbum] = useState(baseSeed?.album ?? "");
  const [versionLabel, setVersionLabel] = useState(
    initialSong?.versionLabel ?? ""
  );
  const [versionGroupUuid, setVersionGroupUuid] = useState<string | null>(
    initialSong?.versionGroupUuid ?? initialVersionOf?.versionGroupUuid ?? null
  );
  const [linkedVersionSongUuid, setLinkedVersionSongUuid] = useState<string>(
    !initialSong && initialVersionOf ? initialVersionOf.uuid : ""
  );

  useEffect(() => {
    if (!baseSeed && !languageUuid && defaultSpanishUuid) {
      setLanguageUuid(defaultSpanishUuid);
    }
  }, [baseSeed, languageUuid, defaultSpanishUuid]);
  const [toneId, setToneId] = useState(baseSeed?.toneId ? String(baseSeed.toneId) : "");
  const isMix = useMemo(() => {
    const selectedType = songTypes.find((t) => t.uuid === songTypeUuid);
    const norm = (selectedType?.name ?? "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    return (
      norm === "mix" ||
      norm.startsWith("mix ") ||
      norm.includes("popurri") ||
      norm.includes("medley")
    );
  }, [songTypes, songTypeUuid]);

  // If editing a legacy Mix song that had no songTypeUuid assigned, auto-select the "Mix" type
  useEffect(() => {
    if (baseSeed?.isMix && !songTypeUuid && songTypes.length > 0) {
      const mixType = songTypes.find((t) => {
        const norm = t.name
          .trim()
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        return norm === "mix" || norm.startsWith("mix ") || norm.includes("popurri");
      });
      if (mixType) setSongTypeUuid(mixType.uuid);
    }
  }, [baseSeed?.isMix, songTypeUuid, songTypes]);
  const [isDraft, setIsDraft] = useState(initialSong?.isDraft ?? false);
  const [publicDomain, setPublicDomain] = useState(baseSeed?.publicDomain ?? false);
  const [copyright, setCopyright] = useState(baseSeed?.copyright ?? "");
  const [ccliSong, setCcliSong] = useState(baseSeed?.ccliSong ?? "");
  const [notes, setNotes] = useState(initialSong?.notes ?? "");

  // Authors state (link existing + create new on the fly)
  const [allAuthors, setAllAuthors] = useState<Author[]>([]);
  const [selectedAuthors, setSelectedAuthors] = useState<string[]>(
    baseSeed
      ? baseSeed.authors.map((a) => a.name)
      : initialWebImport?.artist && initialWebImport.artist !== "Desconocido"
        ? [initialWebImport.artist]
        : []
  );
  const [authorQuery, setAuthorQuery] = useState("");
  const [authorDropdownOpen, setAuthorDropdownOpen] = useState(false);

  // Tags state (link existing + create new via modal)
  const [selectedTagUuids, setSelectedTagUuids] = useState<string[]>(
    baseSeed ? baseSeed.tags.map((t) => t.uuid) : []
  );
  const [tagQuery, setTagQuery] = useState("");

  // Quick-create Author & Tag modals
  const [authorModalOpen, setAuthorModalOpen] = useState(false);
  const [newAuthorName, setNewAuthorName] = useState("");
  const [creatingAuthor, setCreatingAuthor] = useState(false);

  const [tagModalOpen, setTagModalOpen] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState("#3b82f6");
  const [creatingTag, setCreatingTag] = useState(false);

  // Sources state
  const [sources, setSources] = useState<SongSourceLinkInput[]>(() => {
    if (initialSong) {
      return (initialSong.sources ?? []).map((s) => ({
        sourceUuid: s.sourceUuid,
        isPrimary: s.isPrimary,
        values: { ...s.values },
      }));
    }
    return availableSources.length > 0
      ? [{ sourceUuid: availableSources[0].uuid, isPrimary: true, values: {} }]
      : [];
  });
  const [sourceToAddUuid, setSourceToAddUuid] = useState("");

  // Slides state (PowerPoint-style) + Undo/Redo history
  const [slides, setSlidesRaw] = useState<EditableSlide[]>(() =>
    initialWebImport && !initialSong && !initialVersionOf && initialWebImport.slides.length > 0
      ? initialWebImport.slides
      : initialVersionOf && !initialSong
        ? buildInitialSlides(initialVersionOf).map((s) => ({
            ...s,
            uuid: undefined,
            tempId: crypto.randomUUID(),
          }))
        : buildInitialSlides(initialSong)
  );
  const undoStackRef = useRef<EditableSlide[][]>([]);
  const redoStackRef = useRef<EditableSlide[][]>([]);
  const [historyVersion, setHistoryVersion] = useState(0);

  const setSlides = (
    updater: EditableSlide[] | ((prev: EditableSlide[]) => EditableSlide[])
  ) => {
    setSlidesRaw((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      if (next !== prev) {
        undoStackRef.current = [...undoStackRef.current.slice(-39), prev];
        redoStackRef.current = [];
        setHistoryVersion((v) => v + 1);
      }
      return next;
    });
  };

  const canUndo = historyVersion >= 0 && undoStackRef.current.length > 0;
  const canRedo = historyVersion >= 0 && redoStackRef.current.length > 0;

  const handleUndoSlides = () => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const previous = stack[stack.length - 1];
    undoStackRef.current = stack.slice(0, -1);
    setSlidesRaw((curr) => {
      redoStackRef.current = [...redoStackRef.current.slice(-39), curr];
      return previous;
    });
    setHistoryVersion((v) => v + 1);
  };

  const handleRedoSlides = () => {
    const stack = redoStackRef.current;
    if (stack.length === 0) return;
    const next = stack[stack.length - 1];
    redoStackRef.current = stack.slice(0, -1);
    setSlidesRaw((curr) => {
      undoStackRef.current = [...undoStackRef.current.slice(-39), curr];
      return next;
    });
    setHistoryVersion((v) => v + 1);
  };

  // Duplicate title detection & localStorage draft recovery
  const draftStorageKey = `himnario.songEditor.draft.${initialSong?.uuid ?? "new"}`;
  const [recoverableDraft, setRecoverableDraft] = useState<{
    title: string;
    slides: EditableSlide[];
    savedAt: string;
  } | null>(() => {
    try {
      const raw = window.localStorage.getItem(draftStorageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        title?: string;
        slides?: EditableSlide[];
        savedAt?: string;
      };
      if (Array.isArray(parsed.slides) && parsed.slides.length > 0) {
        return {
          title: parsed.title ?? "",
          slides: parsed.slides,
          savedAt: parsed.savedAt ?? "",
        };
      }
    } catch {
      // ignore malformed draft
    }
    return null;
  });
  const [duplicateMatch, setDuplicateMatch] = useState<SongSummary | null>(null);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [showLivePreview, setShowLivePreview] = useState(true);
  const [previewHeight, setPreviewHeight] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem("himnario.editor.previewHeight"));
      if (Number.isFinite(saved) && saved >= 150 && saved <= 380) return saved;
    } catch {
      // ignore storage errors
    }
    return 248;
  });
  const [resizingPreview, setResizingPreview] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<"general" | "sources">("general");
  const [saving, setSaving] = useState(false);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const pendingLeaveActionRef = useRef<(() => void) | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Drag & drop reorder for slide filmstrip (pointer events)
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dropInsertIdx, setDropInsertIdx] = useState<number | null>(null);
  const dragIdxRef = useRef<number | null>(null);
  const dropInsertIdxRef = useRef<number | null>(null);

  // Mix Modals: Import Existing Song into Mix & Add New Song Block into Mix
  const [mixImportOpen, setMixImportOpen] = useState(false);
  const [mixSearchQuery, setMixSearchQuery] = useState("");
  const [mixSearchResults, setMixSearchResults] = useState<SongSummary[]>([]);
  const [importingMixSong, setImportingMixSong] = useState(false);

  const [mixNewSongOpen, setMixNewSongOpen] = useState(false);
  const [mixNewSongTitle, setMixNewSongTitle] = useState("");
  const [mixNewSongTone, setMixNewSongTone] = useState("");
  const [mixNewSongLyrics, setMixNewSongLyrics] = useState("");

  // Load existing authors for autocomplete
  useEffect(() => {
    void api
      .listAuthors(false, false)
      .then(setAllAuthors)
      .catch(() => {});
  }, []);

  // Load songs when Mix import modal opens or search query changes
  useEffect(() => {
    if (!mixImportOpen) return;
    const timer = window.setTimeout(() => {
      void api
        .searchSongs({
          query: mixSearchQuery.trim() || undefined,
          includeDrafts: true,
        })
        .then((list) =>
          setMixSearchResults(list.filter((s) => s.uuid !== initialSong?.uuid))
        )
        .catch(() => {});
    }, 100);
    return () => window.clearTimeout(timer);
  }, [mixImportOpen, mixSearchQuery, initialSong?.uuid]);

  // Pointer-based Drag & Drop listeners for slide filmstrip
  useEffect(() => {
    if (dragIdx === null) return;
    const onMove = (e: PointerEvent) => {
      let insertAt = slides.length;
      for (let i = 0; i < slides.length; i++) {
        const el = slideRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (e.clientY < rect.top + rect.height / 2) {
          insertAt = i;
          break;
        }
      }
      dropInsertIdxRef.current = insertAt;
      setDropInsertIdx(insertAt);
    };
    const onUp = () => {
      const from = dragIdxRef.current;
      const insertAt = dropInsertIdxRef.current;
      dragIdxRef.current = null;
      dropInsertIdxRef.current = null;
      setDragIdx(null);
      setDropInsertIdx(null);
      if (from !== null && insertAt !== null) {
        const target = insertAt > from ? insertAt - 1 : insertAt;
        if (target !== from) {
          setSlides((prev) => {
            const copy = [...prev];
            const [moved] = copy.splice(from, 1);
            copy.splice(target, 0, moved);
            return copy;
          });
          setActiveSlideIdx(target);
        }
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [dragIdx, slides.length]);

  const safeActiveIdx = Math.max(0, Math.min(activeSlideIdx, Math.max(0, slides.length - 1)));
  const activeSlide = slides[safeActiveIdx] ?? null;

  // Live preview payload for the active slide
  const previewPayload = useMemo<LiveProjectionPayload>(() => {
    const cleanText = activeSlide ? stripChords(activeSlide.text) : "";
    const selectedToneName = tones.find((t) => String(t.id) === toneId)?.name ?? null;
    return {
      source: "song",
      panicMode: "normal",
      currentSlide: activeSlide
        ? {
            id: activeSlide.tempId,
            kind: "lyric",
            section: activeSlide.section,
            title: isMix
              ? activeSlide.mixTitle || title || t("songEditor.mixFallback")
              : title || t("hymnal.newSong"),
            text: cleanText || t("songEditor.previewEmptySlideText"),
            chordText: activeSlide.text,
            tone: activeSlide.tone || selectedToneName,
            durationSeconds: activeSlide.durationSeconds,
          }
        : null,
      nextSlide: null,
      slideIndex: safeActiveIdx,
      totalSlides: slides.length,
      transposeSemitones: 0,
      songTitle: title || t("hymnal.newSong"),
      songTone: selectedToneName,
      preferences,
      maxCharsPerLine,
      maxLinesPerSlide,
    };
  }, [
    activeSlide,
    safeActiveIdx,
    slides.length,
    title,
    toneId,
    tones,
    isMix,
    preferences,
    maxCharsPerLine,
    maxLinesPerSlide,
    t,
  ]);

  // --- Slide operations ---
  const updateActiveSlide = (patch: Partial<EditableSlide>) => {
    setSlides((prev) =>
      prev.map((s, i) => (i === safeActiveIdx ? { ...s, ...patch } : s))
    );
  };

  const applySlideTextTransform = (
    nextText: string,
    nextSelStart: number,
    nextSelEnd: number
  ) => {
    updateActiveSlide({ text: nextText });
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(nextSelStart, nextSelEnd);
    });
  };

  const handleAddSlash = () => {
    if (!activeSlide) return;
    const el = textareaRef.current;
    const text = activeSlide.text;
    const start = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;

    if (start === end) {
      const next = `${text.slice(0, start)}/${text.slice(end)}`;
      applySlideTextTransform(next, start + 1, start + 1);
    } else {
      const selected = text.slice(start, end);
      const wrapped = `/${selected}/`;
      const next = `${text.slice(0, start)}${wrapped}${text.slice(end)}`;
      // Keep selection around the newly wrapped text so clicking again wraps another pair
      applySlideTextTransform(next, start, start + wrapped.length);
    }
  };

  const handleRemoveSlash = () => {
    if (!activeSlide) return;
    const el = textareaRef.current;
    const text = activeSlide.text;
    const start = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;

    if (start === end) {
      if (start > 0 && text[start - 1] === "/") {
        const next = `${text.slice(0, start - 1)}${text.slice(start)}`;
        applySlideTextTransform(next, start - 1, start - 1);
      } else if (start < text.length && text[start] === "/") {
        const next = `${text.slice(0, start)}${text.slice(start + 1)}`;
        applySlideTextTransform(next, start, start);
      }
      return;
    }

    const selected = text.slice(start, end);
    // Case 1: selection itself starts and/or ends with '/'
    if (selected.startsWith("/") || selected.endsWith("/")) {
      const strippedStart = selected.startsWith("/") ? selected.slice(1) : selected;
      const strippedBoth = strippedStart.endsWith("/")
        ? strippedStart.slice(0, -1)
        : strippedStart;
      const next = `${text.slice(0, start)}${strippedBoth}${text.slice(end)}`;
      applySlideTextTransform(next, start, start + strippedBoth.length);
      return;
    }
    // Case 2: slashes are immediately outside the current selection
    const hasLeft = start > 0 && text[start - 1] === "/";
    const hasRight = end < text.length && text[end] === "/";
    if (hasLeft || hasRight) {
      const newStart = hasLeft ? start - 1 : start;
      const newEnd = hasRight ? end + 1 : end;
      const next = `${text.slice(0, newStart)}${selected}${text.slice(newEnd)}`;
      applySlideTextTransform(next, newStart, newStart + selected.length);
    }
  };

  const handleAddTitleBrackets = () => {
    if (!activeSlide) return;
    const el = textareaRef.current;
    const text = activeSlide.text;
    const start = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;

    if (start === end) {
      const insert = "[CORO]\n";
      const next = `${text.slice(0, start)}${insert}${text.slice(end)}`;
      applySlideTextTransform(next, start + insert.length, start + insert.length);
    } else {
      const selected = text.slice(start, end);
      const alreadyWrapped = selected.startsWith("[") && selected.endsWith("]");
      const wrapped = alreadyWrapped ? selected : `[${selected}]`;
      const next = `${text.slice(0, start)}${wrapped}${text.slice(end)}`;
      applySlideTextTransform(next, start, start + wrapped.length);
    }
  };

  const handleRemoveTitleBrackets = () => {
    if (!activeSlide) return;
    const el = textareaRef.current;
    const text = activeSlide.text;
    const start = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;

    if (start !== end) {
      const selected = text.slice(start, end);
      const cleaned = selected.replace(/^\[(.*)\]$/s, "$1").replace(/\[([^\]]+)\]/g, "$1");
      const next = `${text.slice(0, start)}${cleaned}${text.slice(end)}`;
      applySlideTextTransform(next, start, start + cleaned.length);
    } else {
      // Remove brackets on the current line where the cursor sits
      const lineStart = text.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
      const lineEndRaw = text.indexOf("\n", start);
      const lineEnd = lineEndRaw === -1 ? text.length : lineEndRaw;
      const line = text.slice(lineStart, lineEnd);
      const cleanedLine = line.replace(/\[([^\]]+)\]/g, "$1");
      if (cleanedLine !== line) {
        const next = `${text.slice(0, lineStart)}${cleanedLine}${text.slice(lineEnd)}`;
        const nextCursor = Math.min(start, lineStart + cleanedLine.length);
        applySlideTextTransform(next, nextCursor, nextCursor);
      }
    }
  };

  const handleTransformCase = (mode: "lower" | "upper") => {
    if (!activeSlide) return;
    const el = textareaRef.current;
    const text = activeSlide.text;
    const start = el ? el.selectionStart : 0;
    const end = el ? el.selectionEnd : 0;

    if (start !== end) {
      const selected = text.slice(start, end);
      const transformed = mode === "lower" ? selected.toLowerCase() : selected.toUpperCase();
      const next = `${text.slice(0, start)}${transformed}${text.slice(end)}`;
      applySlideTextTransform(next, start, start + transformed.length);
    } else {
      const transformed = mode === "lower" ? text.toLowerCase() : text.toUpperCase();
      applySlideTextTransform(transformed, start, end);
    }
  };

  const handleWrapActiveSlide = () => {
    if (!activeSlide) return;
    const wrapped = wrapTextToMaxCharsLive(activeSlide.text, maxCharsPerLine);
    if (wrapped !== activeSlide.text) {
      updateActiveSlide({ text: wrapped });
    }
  };

  const handleSlideTextChange = (nextValue: string) => {
    if (!activeSlide) return;
    const el = textareaRef.current;
    const cursorStart = el ? el.selectionStart : nextValue.length;
    const cursorEnd = el ? el.selectionEnd : nextValue.length;

    const split = detectDoubleNewlineSplit(nextValue, {
      nextVerseNumber: slides.length + 1,
      mixTitle: isMix ? activeSlide.mixTitle ?? null : null,
      tone: isMix ? activeSlide.tone ?? null : null,
      maxCharsPerLine,
    });
    if (!split) {
      const prevText = activeSlide.text;
      const enforced = enforceMaxCharsOnEdit(prevText, nextValue, maxCharsPerLine);
      if (enforced.blocked) {
        // Prevent typing past maxCharsPerLine on a single line without spaces
        const fallbackCursor = Math.max(0, Math.min(cursorStart - 1, prevText.length));
        window.requestAnimationFrame(() => {
          const target = textareaRef.current;
          if (!target) return;
          target.setSelectionRange(fallbackCursor, fallbackCursor);
        });
        return;
      }
      updateActiveSlide({ text: enforced.text });
      if (enforced.text !== nextValue) {
        window.requestAnimationFrame(() => {
          const target = textareaRef.current;
          if (!target) return;
          target.setSelectionRange(
            Math.min(cursorStart, enforced.text.length),
            Math.min(cursorEnd, enforced.text.length)
          );
        });
      }
      return;
    }

    setSlides((prev) => {
      const updated = prev.map((s, i) =>
        i === safeActiveIdx ? { ...s, text: split.before } : s
      );
      updated.splice(safeActiveIdx + 1, 0, ...split.afterSlides);
      return updated;
    });

    const newActiveIdx = safeActiveIdx + split.afterSlides.length;
    setActiveSlideIdx(newActiveIdx);
    if (split.afterSlides.length > 1) {
      notifySuccess(
        t("songEditor.autoSplitTitle"),
        t("songEditor.autoSplitDesc", { count: split.afterSlides.length })
      );
    }
    window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const handleAddBlankSlide = (afterIdx?: number) => {
    const insertPos = afterIdx !== undefined ? afterIdx + 1 : slides.length;
    const refSlide = slides[afterIdx ?? safeActiveIdx];
    const newSlide: EditableSlide = {
      tempId: crypto.randomUUID(),
      section: `Estrofa ${slides.length + 1}`,
      text: "",
      durationSeconds: null,
      mixTitle: isMix ? refSlide?.mixTitle ?? null : null,
      tone: isMix ? refSlide?.tone ?? null : null,
    };
    setSlides((prev) => {
      const copy = [...prev];
      copy.splice(insertPos, 0, newSlide);
      return copy;
    });
    setActiveSlideIdx(insertPos);
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleDuplicateSlide = (idx: number) => {
    const source = slides[idx];
    if (!source) return;
    const dup: EditableSlide = {
      ...source,
      tempId: crypto.randomUUID(),
      uuid: undefined,
    };
    setSlides((prev) => {
      const copy = [...prev];
      copy.splice(idx + 1, 0, dup);
      return copy;
    });
    setActiveSlideIdx(idx + 1);
  };

  const handleRemoveSlide = (idx: number) => {
    if (slides.length <= 1) {
      updateActiveSlide({ text: "" });
      return;
    }
    setSlides((prev) => prev.filter((_, i) => i !== idx));
    setActiveSlideIdx((curr) => Math.max(0, curr >= idx ? curr - 1 : curr));
  };

  // --- Mix Operations ---
  const handleImportSongIntoMix = async (songSummary: SongSummary) => {
    setImportingMixSong(true);
    try {
      const fullSong = await api.getSong(songSummary.uuid);
      if (fullSong.slides.length === 0) {
        showErrorDialog(
          t("songEditor.mixNoSlidesTitle"),
          t("songEditor.mixNoSlidesDesc", { title: fullSong.title })
        );
        return;
      }
      // Clone slides as independent copies with no original UUID so edits NEVER touch the source song
      const cloned: EditableSlide[] = fullSong.slides.map((s) => ({
        tempId: crypto.randomUUID(),
        uuid: undefined,
        section: s.section || "Estrofa",
        text: s.chordText || s.text,
        durationSeconds: s.durationSeconds ?? null,
        mixTitle: fullSong.title,
        tone: s.tone || fullSong.toneName || null,
      }));
      setSlides((prev) => {
        const onlyEmptyFirst = prev.length === 1 && !prev[0].text.trim();
        return onlyEmptyFirst ? cloned : [...prev, ...cloned];
      });
      setActiveSlideIdx((prevIdx) => {
        const onlyEmptyFirst = slides.length === 1 && !slides[0].text.trim();
        return onlyEmptyFirst ? 0 : Math.max(prevIdx, slides.length);
      });
      // Merge authors from imported song if not already listed
      if (fullSong.authors.length > 0) {
        setSelectedAuthors((prev) => {
          const existingLower = new Set(prev.map((a) => a.toLowerCase()));
          const additions = fullSong.authors
            .map((a) => a.name)
            .filter((name) => !existingLower.has(name.toLowerCase()));
          return [...prev, ...additions];
        });
      }
      setMixImportOpen(false);
      notifySuccess(
        t("songEditor.mixAddedTitle"),
        t("songEditor.mixAddedDesc", { title: fullSong.title, count: cloned.length })
      );
    } catch (err) {
      showErrorDialog(t("songEditor.mixImportError"), String(err));
    } finally {
      setImportingMixSong(false);
    }
  };

  const handleAddNewSongBlockToMix = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = mixNewSongTitle.trim();
    if (!cleanTitle) return;
    const parsed = mixNewSongLyrics.trim()
      ? splitTextIntoSlides(mixNewSongLyrics, {
          startingVerseNumber: 1,
          mixTitle: cleanTitle,
          tone: mixNewSongTone.trim() || null,
          maxCharsPerLine,
        })
      : [
          {
            tempId: crypto.randomUUID(),
            section: "Estrofa 1",
            text: "",
            durationSeconds: null,
            mixTitle: cleanTitle,
            tone: mixNewSongTone.trim() || null,
          },
        ];

    setSlides((prev) => {
      const onlyEmptyFirst = prev.length === 1 && !prev[0].text.trim();
      const next = onlyEmptyFirst ? parsed : [...prev, ...parsed];
      setActiveSlideIdx(onlyEmptyFirst ? 0 : prev.length);
      return next;
    });
    setMixNewSongTitle("");
    setMixNewSongTone("");
    setMixNewSongLyrics("");
    setMixNewSongOpen(false);
    notifySuccess(
      t("songEditor.mixBlockAddedTitle"),
      parsed.length === 1
        ? t("songEditor.mixBlockAddedOne", { title: cleanTitle })
        : t("songEditor.mixBlockAddedMany", { title: cleanTitle, count: parsed.length })
    );
  };

  // --- Authors Helpers ---
  const filteredAuthorSuggestions = useMemo(() => {
    const q = authorQuery.trim().toLowerCase();
    const chosen = new Set(selectedAuthors.map((a) => a.toLowerCase()));
    return allAuthors
      .filter((a) => !chosen.has(a.name.toLowerCase()))
      .filter((a) => !q || a.name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [allAuthors, authorQuery, selectedAuthors]);

  const handleAddAuthor = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    if (!selectedAuthors.some((a) => a.toLowerCase() === clean.toLowerCase())) {
      setSelectedAuthors((prev) => [...prev, clean]);
    }
    setAuthorQuery("");
    setAuthorDropdownOpen(false);
  };

  const handleCreateAuthorModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newAuthorName.trim();
    if (!clean) return;
    setCreatingAuthor(true);
    try {
      const created = await api.saveAuthor(null, clean, true);
      const updatedAuthors = await api.listAuthors(false, false);
      setAllAuthors(updatedAuthors);
      handleAddAuthor(created.name);
      setNewAuthorName("");
      setAuthorModalOpen(false);
      notifySuccess(
        t("songEditor.authorCreatedTitle"),
        t("songEditor.authorCreatedDesc", { name: created.name })
      );
    } catch (err) {
      showErrorDialog(t("songEditor.authorCreateError"), String(err));
    } finally {
      setCreatingAuthor(false);
    }
  };

  // --- Tags Helpers ---
  const filteredTags = useMemo(() => {
    const q = tagQuery.trim().toLowerCase();
    return availableTags.filter((t) => !q || t.name.toLowerCase().includes(q));
  }, [availableTags, tagQuery]);

  const handleCreateTagModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTagName.trim();
    if (!clean) return;
    setCreatingTag(true);
    try {
      const created = await api.saveTag(null, clean, newTagColor, true);
      await onCatalogsChanged();
      setSelectedTagUuids((prev) =>
        prev.includes(created.uuid) ? prev : [...prev, created.uuid]
      );
      setNewTagName("");
      setTagQuery("");
      setTagModalOpen(false);
      notifySuccess(
        t("songEditor.tagCreatedTitle"),
        t("songEditor.tagCreatedDesc", { name: created.name })
      );
    } catch (err) {
      showErrorDialog(t("songEditor.tagCreateError"), String(err));
    } finally {
      setCreatingTag(false);
    }
  };

  // --- Dirty state & Navigation Guard ---
  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        title: title.trim(),
        songTypeUuid,
        languageUuid,
        toneId,
        isMix,
        isDraft,
        publicDomain,
        copyright: copyright.trim(),
        ccliSong: ccliSong.trim(),
        notes: notes.trim(),
        selectedAuthors,
        selectedTagUuids,
        sources,
        slides: slides.map((s) => ({
          section: s.section,
          text: s.text,
          durationSeconds: s.durationSeconds ?? null,
          mixTitle: s.mixTitle ?? null,
          tone: s.tone ?? null,
        })),
      }),
    [
      title,
      songTypeUuid,
      languageUuid,
      toneId,
      isMix,
      isDraft,
      publicDomain,
      copyright,
      ccliSong,
      notes,
      selectedAuthors,
      selectedTagUuids,
      sources,
      slides,
    ]
  );

  const initialSnapshotRef = useRef<string | null>(null);
  if (initialSnapshotRef.current === null) {
    initialSnapshotRef.current = currentSnapshot;
  }
  const isDirty = initialSnapshotRef.current !== currentSnapshot;

  const requestLeave = (proceed: () => void) => {
    pendingLeaveActionRef.current = proceed;
    setLeaveDialogOpen(true);
  };

  const requestLeaveRef = useRef(requestLeave);
  requestLeaveRef.current = requestLeave;

  useEffect(() => {
    useAppStore.getState().setNavigationGuard((proceed) => {
      requestLeaveRef.current(() => {
        onCancelRef.current();
        proceed();
      });
    });
    return () => {
      useAppStore.getState().setNavigationGuard(null);
    };
  }, []);

  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  const clearSavedDraft = () => {
    try {
      window.localStorage.removeItem(draftStorageKey);
    } catch {
      // ignore
    }
    setRecoverableDraft(null);
  };

  // Debounced autosave draft while editing
  useEffect(() => {
    if (!isDirty) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          draftStorageKey,
          JSON.stringify({
            title,
            slides,
            savedAt: new Date().toLocaleTimeString(toIntlLocale(locale), {
              hour: "2-digit",
              minute: "2-digit",
            }),
          })
        );
      } catch {
        // ignore quota errors
      }
    }, 800);
    return () => window.clearTimeout(timer);
  }, [isDirty, draftStorageKey, title, slides, locale]);

  // Duplicate song title detection
  useEffect(() => {
    const clean = title.trim();
    if (clean.length < 3) {
      setDuplicateMatch(null);
      return;
    }
    const normalizeTitle = (v: string) =>
      v
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s]/g, "")
        .replace(/\s+/g, " ");
    const targetNorm = normalizeTitle(clean);
    const timer = window.setTimeout(() => {
      void api
        .searchSongs({ query: clean, includeDrafts: true })
        .then((res) => {
          const found = res.find(
            (s) => s.uuid !== initialSong?.uuid && normalizeTitle(s.title) === targetNorm
          );
          setDuplicateMatch(found ?? null);
        })
        .catch(() => setDuplicateMatch(null));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [title, initialSong?.uuid]);

  // Pressing Escape while in the song editor behaves identically to clicking the X close button
  // Also supports Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z for slide Undo/Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (useAppStore.getState().activeTab !== "hymnal") return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        const target = e.target as HTMLElement | null;
        if (target && target.tagName === "INPUT") return;
        e.preventDefault();
        if (e.shiftKey) {
          handleRedoSlides();
        } else {
          handleUndoSlides();
        }
        return;
      }
      if (e.key !== "Escape") return;
      const hasOverlay = Boolean(
        document.querySelector(
          '[role="dialog"], [role="alertdialog"], [role="menu"], [data-visor-expanded="true"]'
        )
      );
      if (hasOverlay) return;
      e.preventDefault();
      e.stopPropagation();
      requestLeaveRef.current(() => onCancelRef.current());
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  // --- Save Song ---
  const handleSave = async (options?: { skipConfirm?: boolean; afterSave?: () => void }) => {
    if (!title.trim()) {
      showErrorDialog(
        t("songEditor.titleRequiredTitle"),
        t("songEditor.titleRequiredDesc")
      );
      return false;
    }
    const nonEmptySlides = slides.filter((s) => s.text.trim().length > 0);
    if (nonEmptySlides.length === 0) {
      showErrorDialog(
        t("songEditor.lyricsRequiredTitle"),
        t("songEditor.lyricsRequiredDesc")
      );
      return false;
    }

    if (!options?.skipConfirm) {
      const ok = await confirmAction({
        title: initialSong
          ? t("songEditor.confirmUpdateTitle")
          : t("songEditor.confirmCreateTitle"),
        description: initialSong
          ? t("songEditor.confirmUpdateDesc", {
              title: title.trim(),
              count: nonEmptySlides.length,
            })
          : t("songEditor.confirmCreateDesc", {
              title: title.trim(),
              count: nonEmptySlides.length,
            }),
        confirmLabel: initialSong
          ? t("songEditor.saveChangesBtn")
          : t("songEditor.createSongBtn"),
      });
      if (!ok) return false;
    }

    setSaving(true);
    try {
      // Sync legacy page/number if a source has Página/Número fields
      let syncedPage: string | null = initialSong?.page ?? null;
      let syncedNumber: string | null = initialSong?.number ?? null;
      for (const link of sources) {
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

      const slideInputs: SongSlideInput[] = nonEmptySlides.map((s, idx) => ({
        uuid: s.uuid,
        sortOrder: idx + 1,
        section: s.section.trim() || `Estrofa ${idx + 1}`,
        text: s.text.trim(),
        chordText: hasChordTokens(s.text) ? s.text.trim() : null,
        durationSeconds:
          s.durationSeconds != null && s.durationSeconds > 0 ? s.durationSeconds : null,
        mixTitle: isMix ? s.mixTitle?.trim() || null : null,
        tone: isMix ? s.tone?.trim() || null : null,
      }));

      const parsedYear = year.trim() ? Number(year.trim()) : null;
      if (parsedYear !== null && (!Number.isInteger(parsedYear) || parsedYear < 1000 || parsedYear > 2100)) {
        showErrorDialog(t("songEditor.invalidYearTitle"), t("songEditor.invalidYearDesc"));
        setSaving(false);
        return false;
      }

      const saved = await api.saveSong({
        uuid: initialSong?.uuid,
        code: initialSong?.code ?? null,
        title: title.trim(),
        altTitle: altTitle.trim() || null,
        songTypeUuid: songTypeUuid || null,
        musicGenreUuid: musicGenreUuid || null,
        languageUuid: languageUuid || null,
        toneId: toneId ? Number(toneId) : null,
        year: parsedYear,
        album: album.trim() || null,
        versionLabel: versionLabel.trim() || null,
        versionGroupUuid: versionGroupUuid || null,
        linkedVersionSongUuid: linkedVersionSongUuid || null,
        number: syncedNumber,
        page: syncedPage,
        notes: notes.trim() || null,
        isMix,
        isNote: false,
        isDraft,
        visible: true,
        editable: true,
        deletable: true,
        publicDomain,
        copyright: copyright.trim() || null,
        ccliSong: ccliSong.trim() || null,
        videoUrl: initialSong?.videoUrl ?? null,
        authorNames: selectedAuthors,
        tagUuids: selectedTagUuids,
        slides: slideInputs,
        sources,
      });

      await onCatalogsChanged();
      clearSavedDraft();
      notifySuccess(
        initialSong ? t("songEditor.songUpdatedTitle") : t("songEditor.songCreatedTitle"),
        t("songEditor.songSavedDesc", {
          title: saved.title,
          count: saved.slides.length,
        })
      );
      onSaved(saved);
      options?.afterSave?.();
      return true;
    } catch (err) {
      showErrorDialog(t("songEditor.saveError"), String(err));
      return false;
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-4 overflow-hidden">
      {/* STANDARD PAGE HEADER */}
      <PageHeader
        icon={isMix ? <Layers className="h-5 w-5" /> : <Music className="h-5 w-5" />}
        title={initialSong ? t("songEditor.editSongTitle") : t("songEditor.newSongTitle")}
        subtitle={`${title.trim() ? formatSongTitle(title.trim()) : t("songEditor.untitled")} • ${slides.length} ${
          slides.length === 1 ? t("songEditor.slideSingular") : t("songEditor.slidePlural")
        }${isMix ? ` • ${t("songEditor.mixFallback")}` : ""}`}
        action={
          <div className="flex items-center gap-1.5 shrink-0">
            {isAdmin && webLyricsSearchEnabled && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <RoundIconButton
                    aria-label={t("hymnal.webSearch")}
                    onClick={() => setWebSearchOpen(true)}
                  >
                    <Globe className="h-4 w-4" />
                  </RoundIconButton>
                </TooltipTrigger>
                <TooltipContent>{t("hymnal.webSearch")}</TooltipContent>
              </Tooltip>
            )}
            {initialSong && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <RoundIconButton
                    aria-label={t("songEditor.versionHistoryAria")}
                    onClick={() => setHistoryOpen(true)}
                  >
                    <History className="h-4 w-4" />
                  </RoundIconButton>
                </TooltipTrigger>
                <TooltipContent>{t("songEditor.versionHistoryTooltip")}</TooltipContent>
              </Tooltip>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <RoundIconButton
                  active={showLivePreview}
                  tone="primary"
                  aria-label={
                    showLivePreview
                      ? t("songEditor.hidePreview")
                      : t("songEditor.showPreview")
                  }
                  onClick={() => setShowLivePreview((v) => !v)}
                >
                  {showLivePreview ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </RoundIconButton>
              </TooltipTrigger>
              <TooltipContent>
                {showLivePreview ? t("songEditor.hidePreview") : t("songEditor.showPreview")}
              </TooltipContent>
            </Tooltip>
            <div className="h-5 w-px bg-border/80 mx-0.5 shrink-0" />
            <Button
              type="button"
              size="sm"
              className="h-8 text-xs"
              disabled={saving}
              onClick={() => void handleSave()}
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? t("common.saving") : t("songEditor.saveSongBtn")}
            </Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <RoundIconButton
                  aria-label={t("songEditor.backToVisor")}
                  onClick={() => requestLeave(onCancel)}
                >
                  <X className="h-4 w-4" />
                </RoundIconButton>
              </TooltipTrigger>
              <TooltipContent>{t("songEditor.backToVisor")}</TooltipContent>
            </Tooltip>
          </div>
        }
      />

      {/* STANDARD 2-CARD WORKSPACE (Left: Metadata Card, Right: Unified Main Card [Preview+Editor | Floating Slides]) */}
      <div className="flex-1 min-h-0 grid grid-cols-[clamp(300px,22vw,420px)_minmax(0,1fr)] gap-4 overflow-hidden">
        {/* RIGHT UNIFIED MAIN CARD: Preview + Editor + Floating Slides Side Pane */}
        <Card className="order-2 h-full min-h-0 min-w-0 grid grid-cols-[minmax(0,1fr)_clamp(230px,20vw,350px)] gap-2 overflow-hidden">
          {/* RIGHT FLOATING SIDE PANE: PowerPoint Slide Filmstrip */}
          <div className="order-2 relative z-10 min-h-0 m-2.5 ml-0 rounded-2xl flex flex-col overflow-hidden surface-side-pane">
            <div className="flex flex-col items-stretch gap-2 px-3.5 py-2.5 border-b border-border/60 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <CardTitle className="text-xs truncate">{t("songEditor.slidesTitle")}</CardTitle>
                <span className="rounded-full bg-background/80 border border-border/70 px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground tabular-nums shrink-0">
                  {slides.length}
                </span>
              </div>
              <RoundIconButton
                size="sm"
                active
                tone="primary"
                title={t("songEditor.addSlideBtn")}
                aria-label={t("songEditor.addSlideBtn")}
                onClick={() => handleAddBlankSlide(safeActiveIdx)}
              >
                <Plus className="h-3.5 w-3.5" />
              </RoundIconButton>
            </div>

            {isMix && (
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-1.5 text-[10.5px]"
                  onClick={() => {
                    setMixSearchQuery("");
                    setMixImportOpen(true);
                  }}
                >
                  <Search className="h-3 w-3 shrink-0" />
                  <span className="truncate">{t("songEditor.mixAddExisting")}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-1.5 text-[10.5px]"
                  onClick={() => setMixNewSongOpen(true)}
                >
                  <Sparkles className="h-3 w-3 shrink-0" />
                  <span className="truncate">{t("songEditor.mixAddNew")}</span>
                </Button>
              </div>
            )}
            </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2 select-none">
            {slides.map((slide, idx) => {
              const isSelected = idx === safeActiveIdx;
              const isDragging = dragIdx === idx;
              const showDividerBefore =
                dragIdx !== null &&
                dropInsertIdx === idx &&
                dropInsertIdx !== dragIdx &&
                dropInsertIdx !== dragIdx + 1;

              return (
                <React.Fragment key={slide.tempId}>
                  {showDividerBefore && (
                    <div className="flex items-center py-0.5 pointer-events-none">
                      <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                      <div className="h-0.5 flex-1 bg-primary rounded-full" />
                      <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                    </div>
                  )}
                  <div
                    ref={(el) => {
                      slideRefs.current[idx] = el;
                    }}
                    onClick={() => setActiveSlideIdx(idx)}
                    onContextMenu={(e) =>
                      openContextMenu(
                        e,
                        [
                          {
                            label: t("songEditor.duplicateSlide"),
                            icon: <Copy />,
                            onSelect: () => handleDuplicateSlide(idx),
                          },
                          {
                            label: t("songEditor.addSlideBelow"),
                            icon: <Plus />,
                            onSelect: () => handleAddBlankSlide(idx),
                          },
                          {
                            label: t("songEditor.wrapLinesMenu", { max: maxCharsPerLine }),
                            icon: <WrapText />,
                            onSelect: () => {
                              const wrapped = wrapTextToMaxCharsLive(slide.text, maxCharsPerLine);
                              setSlides((prev) =>
                                prev.map((s, i) => (i === idx ? { ...s, text: wrapped } : s))
                              );
                            },
                          },
                          { type: "separator" },
                          {
                            label: t("songEditor.moveUp"),
                            icon: <ArrowUp />,
                            disabled: idx === 0,
                            onSelect: () => {
                              if (idx === 0) return;
                              setSlides((prev) => {
                                const copy = [...prev];
                                [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                                return copy;
                              });
                              setActiveSlideIdx(idx - 1);
                            },
                          },
                          {
                            label: t("songEditor.moveDown"),
                            icon: <ArrowDown />,
                            disabled: idx === slides.length - 1,
                            onSelect: () => {
                              if (idx >= slides.length - 1) return;
                              setSlides((prev) => {
                                const copy = [...prev];
                                [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
                                return copy;
                              });
                              setActiveSlideIdx(idx + 1);
                            },
                          },
                          { type: "separator" },
                          {
                            label: t("songEditor.deleteSlide"),
                            icon: <Trash2 />,
                            destructive: true,
                            onSelect: () => handleRemoveSlide(idx),
                          },
                        ],
                        `${idx + 1}. ${slide.section || t("songEditor.defaultSection")}`
                      )
                    }
                    className={`group rounded-xl border p-2 cursor-pointer transition-all ${
                      isDragging
                        ? "opacity-40 scale-[0.98] border-primary/50"
                        : isSelected
                          ? "border-primary bg-primary/10 ring-2 ring-primary/30 shadow-sm"
                          : "border-border/80 bg-card hover:border-primary/40"
                    }`}
                  >
                    {isMix && slide.mixTitle && (
                      <div className="mb-1 flex items-center justify-between gap-1 rounded bg-primary/10 px-1.5 py-0.5 text-[9.5px] font-semibold text-primary truncate">
                        <span className="truncate">{slide.mixTitle}</span>
                        {slide.tone && <span className="font-mono shrink-0">{slide.tone}</span>}
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <div className="flex items-center gap-1 min-w-0">
                        <button
                          type="button"
                          onPointerDown={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            dragIdxRef.current = idx;
                            dropInsertIdxRef.current = idx;
                            setDragIdx(idx);
                            setDropInsertIdx(idx);
                          }}
                          className="text-muted-foreground/60 hover:text-foreground cursor-grab active:cursor-grabbing touch-none shrink-0"
                          title={t("songEditor.dragToReorder")}
                        >
                          <GripVertical className="h-3.5 w-3.5" />
                        </button>
                        <span className="text-[10.5px] font-bold text-muted-foreground tabular-nums">
                          {idx + 1}.
                        </span>
                        <span className="text-[10.5px] font-semibold truncate">
                          {slide.section || t("songEditor.defaultSection")}
                        </span>
                      </div>
                      <div
                        className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleDuplicateSlide(idx)}
                          className="p-0.5 rounded hover:bg-accent text-muted-foreground hover:text-foreground"
                          title={t("songEditor.duplicateSlide")}
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveSlide(idx)}
                          className="p-0.5 rounded hover:bg-destructive/15 text-muted-foreground hover:text-destructive"
                          title={t("songEditor.deleteSlide")}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <div
                      className="rounded-md px-2 py-2 text-[10px] leading-snug text-center line-clamp-3 min-h-[44px] flex items-center justify-center whitespace-pre-line border border-border/40"
                      style={{
                        ...buildBackgroundCss(hymnalStyle),
                        color: hymnalStyle.textColor,
                      }}
                    >
                      {stripChords(slide.text).trim() ? (
                        <span>{renderAccentedText(slide.text, hymnalStyle.accentColor)}</span>
                      ) : (
                        <span className="opacity-45 italic">
                          {t("songEditor.emptySlideBadge")}
                        </span>
                      )}
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
            {dragIdx !== null &&
              dropInsertIdx === slides.length &&
              dropInsertIdx !== dragIdx + 1 && (
                <div className="flex items-center py-0.5 pointer-events-none">
                  <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                  <div className="h-0.5 flex-1 bg-primary rounded-full" />
                  <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                </div>
              )}
          </div>
          </div>

          {/* LEFT/CENTER PANE: Active Slide Live Preview + Slide Editor */}
          <div className="order-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {recoverableDraft && (
            <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/30 flex items-center justify-between gap-2 text-xs shrink-0">
              <span className="text-amber-600 dark:text-amber-400 font-medium truncate">
                {t("songEditor.autosavedDraft")}
                {recoverableDraft.savedAt ? ` (${recoverableDraft.savedAt})` : ""}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => {
                    if (recoverableDraft.title) setTitle(recoverableDraft.title);
                    setSlides(recoverableDraft.slides);
                    setActiveSlideIdx(0);
                    setRecoverableDraft(null);
                    notifySuccess(
                      t("songEditor.draftRestoredTitle"),
                      t("songEditor.draftRestoredDesc")
                    );
                  }}
                >
                  {t("songEditor.restoreDraftBtn")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-[11px] text-muted-foreground"
                  onClick={clearSavedDraft}
                >
                  {t("songEditor.discardDraftBtn")}
                </Button>
              </div>
            </div>
          )}
          {showLivePreview && (
            <div className="shrink-0 flex flex-col">
              <div className="px-3.5 pt-2.5 pb-2 flex justify-center">
                <div
                  className="aspect-video max-w-full rounded-2xl overflow-hidden border border-border/70 shadow-sm bg-black"
                  style={{ height: `${previewHeight}px` }}
                >
                  <ProjectionCanvas payload={previewPayload} visorTarget="internal" />
                </div>
              </div>
              <div
                role="separator"
                aria-orientation="horizontal"
                aria-label={t("songEditor.resizePreviewAria")}
                title={t("songEditor.resizePreviewTitle")}
                onDoubleClick={() => {
                  setPreviewHeight(248);
                  try {
                    window.localStorage.setItem("himnario.editor.previewHeight", "248");
                  } catch {
                    // ignore
                  }
                }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  const startY = e.clientY;
                  const startHeight = previewHeight;
                  setResizingPreview(true);
                  const onMove = (ev: PointerEvent) => {
                    const next = Math.max(150, Math.min(380, Math.round(startHeight + (ev.clientY - startY))));
                    setPreviewHeight(next);
                  };
                  const onUp = (ev: PointerEvent) => {
                    const finalH = Math.max(150, Math.min(380, Math.round(startHeight + (ev.clientY - startY))));
                    setPreviewHeight(finalH);
                    setResizingPreview(false);
                    try {
                      window.localStorage.setItem("himnario.editor.previewHeight", String(finalH));
                    } catch {
                      // ignore
                    }
                    window.removeEventListener("pointermove", onMove);
                    window.removeEventListener("pointerup", onUp);
                    window.removeEventListener("pointercancel", onUp);
                  };
                  window.addEventListener("pointermove", onMove);
                  window.addEventListener("pointerup", onUp);
                  window.addEventListener("pointercancel", onUp);
                }}
                className={`group h-3 flex items-center justify-center cursor-row-resize border-b border-border/60 select-none touch-none transition-colors ${
                  resizingPreview ? "bg-primary/10" : "hover:bg-muted/60"
                }`}
              >
                <span
                  className={`h-1 w-10 rounded-full transition-colors ${
                    resizingPreview
                      ? "bg-primary"
                      : "bg-border group-hover:bg-primary/70"
                  }`}
                />
              </div>
            </div>
          )}

          {activeSlide && (
            <div className="flex-1 min-h-0 flex flex-col px-3.5 py-2.5 gap-2.5 overflow-y-auto">
              {/* Slide Metadata Bar */}
              <div className="flex flex-wrap items-end gap-2.5">
                <div className="w-40 space-y-1">
                  <Label className="block text-[11px]">{t("songEditor.sectionLabel")}</Label>
                  <div className="flex gap-1">
                    <Input
                      value={activeSlide.section}
                      onChange={(e) => updateActiveSlide({ section: e.target.value })}
                      placeholder={t("songEditor.preset_verse1")}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="block text-[11px]">
                    {t("songEditor.sectionPresetsLabel")}
                  </Label>
                  <select
                    className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                    value={SECTION_PRESETS.includes(activeSlide.section) ? activeSlide.section : ""}
                    onChange={(e) => {
                      if (e.target.value) updateActiveSlide({ section: e.target.value });
                    }}
                  >
                    <option value="">{t("songEditor.customPreset")}</option>
                    {SECTION_PRESETS.map((p) => (
                      <option key={p} value={p}>
                        {formatPresetLabel(p)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="w-24 space-y-1">
                  <Label className="block text-[11px]">{t("songEditor.secondsLabel")}</Label>
                  <Input
                    type="number"
                    min={0}
                    step={0.5}
                    leftIcon={<Clock className="h-3.5 w-3.5" />}
                    value={activeSlide.durationSeconds ?? ""}
                    onChange={(e) =>
                      updateActiveSlide({
                        durationSeconds: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    placeholder={t("songEditor.secondsPlaceholder")}
                  />
                </div>

                {isMix && (
                  <>
                    <div className="flex-1 min-w-[140px] space-y-1">
                      <Label className="block text-[11px]">{t("songEditor.mixSongLabel")}</Label>
                      <Input
                        leftIcon={<Music className="h-3.5 w-3.5" />}
                        value={activeSlide.mixTitle ?? ""}
                        onChange={(e) => updateActiveSlide({ mixTitle: e.target.value })}
                        placeholder={t("songEditor.mixSongPlaceholder")}
                      />
                    </div>
                    <div className="w-24 space-y-1">
                      <Label className="block text-[11px]">{t("songEditor.mixToneLabel")}</Label>
                      <select
                        className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                        value={activeSlide.tone ?? ""}
                        onChange={(e) => updateActiveSlide({ tone: e.target.value || null })}
                      >
                        <option value="">{t("songEditor.mixToneBase")}</option>
                        {tones.map((t) => (
                          <option key={t.id} value={t.name}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div className="ml-auto flex items-center gap-1">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <RoundIconButton
                        aria-label={t("songEditor.duplicateSlide")}
                        onClick={() => handleDuplicateSlide(safeActiveIdx)}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </RoundIconButton>
                    </TooltipTrigger>
                    <TooltipContent>{t("songEditor.duplicateSlide")}</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <RoundIconButton
                        tone="destructive"
                        aria-label={t("songEditor.deleteSlide")}
                        className="text-destructive hover:text-destructive hover:bg-destructive/15"
                        onClick={() => handleRemoveSlide(safeActiveIdx)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </RoundIconButton>
                    </TooltipTrigger>
                    <TooltipContent>{t("songEditor.deleteSlide")}</TooltipContent>
                  </Tooltip>
                </div>
              </div>

              {/* Slide Text Editor (auto-splits on double newline!) */}
              <div className="flex-1 min-h-[100px] flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1 rounded-lg border border-border/70 bg-muted/30 p-0.5">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 font-mono text-xs font-bold"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={handleAddSlash}
                          aria-label={t("songEditor.addSlashAria")}
                        >
                          <span className="leading-none">+&#47;</span>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("songEditor.addSlashTooltip")}</TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 font-mono text-xs font-bold"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={handleRemoveSlash}
                          aria-label={t("songEditor.removeSlashAria")}
                        >
                          <span className="leading-none">-&#47;</span>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("songEditor.removeSlashTooltip")}</TooltipContent>
                    </Tooltip>

                    <span className="h-4 w-px bg-border mx-0.5" />

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={handleAddTitleBrackets}
                          aria-label={t("songEditor.addBracketsAria")}
                        >
                          <Heading className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("songEditor.addBracketsTooltip")}</TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={handleRemoveTitleBrackets}
                          aria-label={t("songEditor.removeBracketsAria")}
                        >
                          <RemoveFormatting className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("songEditor.removeBracketsTooltip")}</TooltipContent>
                    </Tooltip>

                    <span className="h-4 w-px bg-border mx-0.5" />

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleTransformCase("lower")}
                          aria-label={t("songEditor.lowercaseAria")}
                        >
                          <CaseLower className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("songEditor.lowercaseTooltip")}</TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleTransformCase("upper")}
                          aria-label={t("songEditor.uppercaseAria")}
                        >
                          <CaseUpper className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("songEditor.uppercaseTooltip")}</TooltipContent>
                    </Tooltip>

                    <span className="h-4 w-px bg-border mx-0.5" />

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={handleWrapActiveSlide}
                          aria-label={t("songEditor.wrapAria")}
                        >
                          <WrapText className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        {t("songEditor.wrapTooltip", { max: maxCharsPerLine })}
                      </TooltipContent>
                    </Tooltip>

                    <span className="h-4 w-px bg-border mx-0.5" />

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          disabled={!canUndo}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={handleUndoSlides}
                          aria-label={t("songEditor.undoAria")}
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("songEditor.undoTooltip")}</TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          disabled={!canRedo}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={handleRedoSlides}
                          aria-label={t("songEditor.redoAria")}
                        >
                          <Redo2 className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("songEditor.redoTooltip")}</TooltipContent>
                    </Tooltip>
                  </div>

                  {(() => {
                    const maxLen = getMaxLineLength(activeSlide.text);
                    const exceeds = maxLen > maxCharsPerLine;
                    const lineCount = activeSlide.text.split("\n").filter((l) => l.trim()).length;
                    return (
                      <span className="text-[11px] text-muted-foreground tabular-nums flex items-center gap-1.5">
                        <span>
                          {t("songEditor.slideLineStats", {
                            num: safeActiveIdx + 1,
                            lines: lineCount,
                          })}
                        </span>
                        <span
                          className={
                            exceeds
                              ? "rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-500"
                              : "rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                          }
                          title={t("songEditor.maxCharsSystemTitle", { max: maxCharsPerLine })}
                        >
                          {t("songEditor.maxCharsBadge", { len: maxLen, max: maxCharsPerLine })}
                        </span>
                      </span>
                    );
                  })()}
                </div>
                <Textarea
                  ref={textareaRef}
                  value={activeSlide.text}
                  onChange={(e) => handleSlideTextChange(e.target.value)}
                  placeholder={t("songEditor.textareaPlaceholder")}
                  className="flex-1 min-h-[96px] font-mono text-sm leading-relaxed resize-none"
                />
                <p className="text-[11px] text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {t("songEditor.doubleNewlineBold")}
                  </span>{" "}
                  {t("songEditor.doubleNewlinePart1")}
                  <code className="font-mono text-[10px]">Estrofa 1:</code>
                  {t("songEditor.doubleNewlinePart2")}
                  <code className="font-mono text-[10px]">Coro:</code>
                  {t("songEditor.doubleNewlinePart3")}
                </p>
              </div>
            </div>
          )}
          </div>
        </Card>

        {/* LEFT ISLAND: Metadata, Authors, Tags, Sources & License */}
        <Card className="order-1 h-full min-h-0 flex flex-col overflow-hidden">
          <CardHeader className="py-2.5 shrink-0">
            <div className="w-full grid grid-cols-2 gap-1 rounded-lg bg-muted p-0.5 border border-border/60">
              <button
                type="button"
                onClick={() => setInspectorTab("general")}
                className={`h-7 rounded-md text-xs font-semibold transition-colors ${
                  inspectorTab === "general"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t("songEditor.tabGeneral")}
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab("sources")}
                className={`h-7 rounded-md text-xs font-semibold transition-colors ${
                  inspectorTab === "sources"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t("songEditor.tabSourcesLicense")}
              </button>
            </div>
          </CardHeader>

          <div className="flex-1 min-h-0 overflow-y-auto p-3">
            {inspectorTab === "general" ? (
              <Accordion
                key="inspector-general"
                type="multiple"
                defaultValue={initialVersionOf ? ["basic", "version"] : ["basic"]}
                className="space-y-2"
              >
                {/* 1. REQUIRED / CORE FIELDS (open by default) */}
                <AccordionItem value="basic">
                  <AccordionTrigger>
                    <span className="flex items-center gap-2">
                      <Music className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span>{t("songEditor.secBasic")}</span>
                      <span className="text-[10px] font-normal text-primary">*</span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="space-y-3">
                    {/* Title (code is auto-generated silently by the backend) */}
                    <div className="space-y-1">
                      <Label className="block text-[11px]">{t("songEditor.titleLabel")}</Label>
                      <Input
                        leftIcon={<Music />}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder={t("songEditor.titlePlaceholder")}
                      />
                      {duplicateMatch && (
                        <div className="flex items-center justify-between gap-1.5 rounded-md bg-amber-500/10 border border-amber-500/30 px-2 py-1 text-[10.5px] text-amber-600 dark:text-amber-400">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            <span className="truncate">
                              {t("songEditor.duplicateWarning", {
                                title: duplicateMatch.title,
                              })}
                            </span>
                          </div>
                          {linkedVersionSongUuid !== duplicateMatch.uuid &&
                            (!versionGroupUuid ||
                              versionGroupUuid !== duplicateMatch.versionGroupUuid) && (
                              <button
                                type="button"
                                onClick={() => setLinkedVersionSongUuid(duplicateMatch.uuid)}
                                className="shrink-0 underline font-semibold hover:text-amber-500"
                              >
                                {t("songEditor.linkVersionBtn")}
                              </button>
                            )}
                        </div>
                      )}
                    </div>

                    {/* Type, Language, Tone */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <Label className="block text-[11px]">{t("songEditor.typeLabel")}</Label>
                        <select
                          className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                          value={songTypeUuid}
                          onChange={(e) => setSongTypeUuid(e.target.value)}
                        >
                          <option value="">{t("songEditor.noType")}</option>
                          {songTypes.map((t) => (
                            <option key={t.uuid} value={t.uuid}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label className="block text-[11px]">
                          {t("songEditor.languageLabel")}
                        </Label>
                        <select
                          className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                          value={languageUuid}
                          onChange={(e) => setLanguageUuid(e.target.value)}
                        >
                          <option value="">{t("songEditor.noLanguage")}</option>
                          {languages.map((l) => (
                            <option key={l.uuid} value={l.uuid}>
                              {l.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label className="block text-[11px]">{t("songEditor.toneLabel")}</Label>
                        <select
                          className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                          value={toneId}
                          onChange={(e) => setToneId(e.target.value)}
                        >
                          <option value="">{t("songEditor.noTone")}</option>
                          {tones.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                {/* 2. OPTIONAL MUSICAL DETAILS (collapsed by default) */}
                <AccordionItem value="details">
                  <AccordionTrigger>
                    <span className="flex items-center gap-2 min-w-0">
                      <Disc3 className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{t("songEditor.secDetails")}</span>
                      {(() => {
                        const count =
                          (altTitle.trim() ? 1 : 0) +
                          (musicGenreUuid ? 1 : 0) +
                          (year.trim() ? 1 : 0) +
                          (album.trim() ? 1 : 0);
                        return count > 0 ? (
                          <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0 text-[10px] font-medium tabular-nums">
                            {count}
                          </span>
                        ) : null;
                      })()}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="space-y-3">
                    <div className="space-y-1">
                      <Label className="block text-[11px]">
                        {t("songEditor.altTitleLabel")}{" "}
                        <span className="text-muted-foreground font-normal">
                          {t("songEditor.searchableHint")}
                        </span>
                      </Label>
                      <Input
                        value={altTitle}
                        onChange={(e) => setAltTitle(e.target.value)}
                        placeholder={t("songEditor.altTitlePlaceholder")}
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="block text-[11px]">{t("songEditor.genreLabel")}</Label>
                      <select
                        className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                        value={musicGenreUuid}
                        onChange={(e) => setMusicGenreUuid(e.target.value)}
                      >
                        <option value="">{t("songEditor.noGenre")}</option>
                        {musicGenres.map((g) => (
                          <option key={g.uuid} value={g.uuid}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-[100px_minmax(0,1fr)] gap-2">
                      <div className="space-y-1">
                        <Label className="block text-[11px]">{t("songEditor.yearLabel")}</Label>
                        <Input
                          type="number"
                          min={1000}
                          max={2100}
                          value={year}
                          onChange={(e) => setYear(e.target.value)}
                          placeholder={t("songEditor.yearPlaceholder")}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="block text-[11px]">{t("songEditor.albumLabel")}</Label>
                        <Input
                          value={album}
                          onChange={(e) => setAlbum(e.target.value)}
                          placeholder={t("songEditor.albumPlaceholder")}
                        />
                      </div>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                {/* 3. VERSIONS / VARIANTS (collapsed by default unless creating a new version) */}
                <AccordionItem value="version">
                  <AccordionTrigger>
                    <span className="flex items-center gap-2 min-w-0">
                      <GitBranch className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{t("songEditor.secVersion")}</span>
                      {(versionLabel.trim() || versionGroupUuid || linkedVersionSongUuid) && (
                        <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0 text-[10px] font-medium truncate max-w-[110px]">
                          {versionLabel.trim() || t("songEditor.linkedBadge")}
                        </span>
                      )}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="space-y-2.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="block text-[11px]">
                          {t("songEditor.versionNameLabel")}
                        </Label>
                        {versionGroupUuid && (
                          <button
                            type="button"
                            onClick={() => {
                              setVersionGroupUuid(null);
                              setLinkedVersionSongUuid("");
                            }}
                            className="text-[10px] text-destructive hover:underline"
                          >
                            {t("songEditor.unlinkGroup")}
                          </button>
                        )}
                      </div>
                      <Input
                        value={versionLabel}
                        onChange={(e) => setVersionLabel(e.target.value)}
                        placeholder={t("songEditor.versionNamePlaceholder")}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="block text-[11px]">
                        {t("songEditor.linkOtherSongLabel")}
                      </Label>
                      <select
                        className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                        value={linkedVersionSongUuid}
                        onChange={(e) => setLinkedVersionSongUuid(e.target.value)}
                      >
                        <option value="">
                          {versionGroupUuid
                            ? t("songEditor.alreadyLinkedGroup")
                            : t("songEditor.unlinkedOption")}
                        </option>
                        {allSongs
                          .filter((s) => s.uuid !== initialSong?.uuid)
                          .map((s) => (
                            <option key={s.uuid} value={s.uuid}>
                              {s.title}
                              {s.versionLabel ? ` (${s.versionLabel})` : ""}
                              {s.toneName ? ` · ${s.toneName}` : ""}
                            </option>
                          ))}
                      </select>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                {/* 4. AUTHORS & TAGS (collapsed by default) */}
                <AccordionItem value="classification">
                  <AccordionTrigger>
                    <span className="flex items-center gap-2 min-w-0">
                      <Mic2 className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{t("songEditor.secClassification")}</span>
                      {(selectedAuthors.length > 0 || selectedTagUuids.length > 0) && (
                        <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0 text-[10px] font-medium tabular-nums">
                          {selectedAuthors.length + selectedTagUuids.length}
                        </span>
                      )}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="space-y-4">
                    {/* AUTHORS: Link existing + Create via modal */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="flex items-center gap-1.5 text-[11px]">
                          <Mic2 className="h-3 w-3 text-primary" />
                          {t("songEditor.authorsLabel")}
                        </Label>
                        <Button
                          type="button"
                          size="sm"
                          variant="outlinePrimary"
                          className="h-6 px-2 text-[10.5px]"
                          onClick={() => {
                            setNewAuthorName(authorQuery.trim());
                            setAuthorModalOpen(true);
                          }}
                        >
                          <Plus className="h-3 w-3" />
                          {t("songEditor.newAuthorBtn")}
                        </Button>
                      </div>

                      {selectedAuthors.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {selectedAuthors.map((name) => (
                            <span
                              key={name}
                              className="inline-flex items-center gap-1 rounded-full bg-primary/15 text-primary border border-primary/30 px-2.5 py-0.5 text-[11px] font-medium"
                            >
                              {name}
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedAuthors((prev) => prev.filter((a) => a !== name))
                                }
                                className="hover:text-destructive"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="relative">
                        <Input
                          leftIcon={<Search className="h-3.5 w-3.5" />}
                          value={authorQuery}
                          onFocus={() => setAuthorDropdownOpen(true)}
                          onBlur={() => window.setTimeout(() => setAuthorDropdownOpen(false), 180)}
                          onChange={(e) => {
                            setAuthorQuery(e.target.value);
                            setAuthorDropdownOpen(true);
                          }}
                          placeholder={t("songEditor.searchAuthorPlaceholder")}
                        />
                        {authorDropdownOpen &&
                          (filteredAuthorSuggestions.length > 0 || authorQuery.trim().length > 0) && (
                            <div className="absolute z-30 mt-1 w-full rounded-lg border bg-popover shadow-md py-1 max-h-44 overflow-y-auto">
                              {filteredAuthorSuggestions.map((a) => (
                                <button
                                  key={a.uuid}
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => handleAddAuthor(a.name)}
                                  className="w-full px-3 py-1.5 text-left text-xs hover:bg-accent flex items-center justify-between"
                                >
                                  <span>{a.name}</span>
                                  <span className="text-[10px] text-muted-foreground">
                                    {t("songEditor.existingAuthorBadge")}
                                  </span>
                                </button>
                              ))}
                              {authorQuery.trim() &&
                                !allAuthors.some(
                                  (a) => a.name.toLowerCase() === authorQuery.trim().toLowerCase()
                                ) && (
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                      setNewAuthorName(authorQuery.trim());
                                      setAuthorDropdownOpen(false);
                                      setAuthorModalOpen(true);
                                    }}
                                    className="w-full px-3 py-1.5 text-left text-xs text-primary font-semibold hover:bg-primary/10 flex items-center gap-1.5 border-t border-border/50"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    {t("songEditor.createAuthorOption", {
                                      name: authorQuery.trim(),
                                    })}
                                  </button>
                                )}
                            </div>
                          )}
                      </div>
                    </div>

                    {/* TAGS: Link existing + Create via modal */}
                    <div className="space-y-2 pt-2 border-t border-border/50">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="flex items-center gap-1.5 text-[11px]">
                          <Tags className="h-3 w-3 text-primary" />
                          {t("songEditor.tagsLabel")}
                        </Label>
                        <Button
                          type="button"
                          size="sm"
                          variant="outlinePrimary"
                          className="h-6 px-2 text-[10.5px]"
                          onClick={() => {
                            setNewTagName(tagQuery.trim());
                            setNewTagColor("#3b82f6");
                            setTagModalOpen(true);
                          }}
                        >
                          <Plus className="h-3 w-3" />
                          {t("songEditor.newTagBtn")}
                        </Button>
                      </div>

                      <Input
                        leftIcon={<Search className="h-3.5 w-3.5" />}
                        value={tagQuery}
                        onChange={(e) => setTagQuery(e.target.value)}
                        placeholder={t("songEditor.filterTagsPlaceholder")}
                      />

                      <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto py-0.5">
                        {filteredTags.map((tag) => {
                          const active = selectedTagUuids.includes(tag.uuid);
                          const color = tag.color || "#3b82f6";
                          return (
                            <button
                              key={tag.uuid}
                              type="button"
                              onClick={() =>
                                setSelectedTagUuids((prev) =>
                                  active
                                    ? prev.filter((id) => id !== tag.uuid)
                                    : [...prev, tag.uuid]
                                )
                              }
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border transition-all ${
                                active ? "ring-1 ring-offset-1" : "opacity-65 hover:opacity-100"
                              }`}
                              style={{
                                backgroundColor: active ? `${color}28` : `${color}12`,
                                borderColor: active ? color : `${color}45`,
                                color,
                              }}
                            >
                              {active && <Check className="h-2.5 w-2.5" />}#{tag.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                {/* 5. ADVANCED OPTIONS (Draft — collapsed by default; Mix is driven by Tipo = Mix) */}
                <AccordionItem value="options">
                  <AccordionTrigger>
                    <span className="flex items-center gap-2 min-w-0">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{t("songEditor.secStatus")}</span>
                      {isDraft && (
                        <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0 text-[10px] font-medium">
                          {t("songEditor.draftBadge")}
                        </span>
                      )}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="space-y-2.5">
                    <label className="flex items-center justify-between w-full text-xs cursor-pointer">
                      <div>
                        <div className="font-medium">{t("songEditor.saveAsDraft")}</div>
                        <div className="text-[10.5px] text-muted-foreground">
                          {t("songEditor.saveAsDraftDesc")}
                        </div>
                      </div>
                      <Switch checked={isDraft} onCheckedChange={setIsDraft} />
                    </label>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            ) : (
              <Accordion key="inspector-sources" type="multiple" defaultValue={[]} className="space-y-2">
                {/* 1. DYNAMIC SOURCES (collapsed by default) */}
                <AccordionItem value="song_sources">
                  <AccordionTrigger>
                    <span className="flex items-center gap-2 min-w-0">
                      <BookMarked className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{t("songEditor.secSources")}</span>
                      {sources.length > 0 && (
                        <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0 text-[10px] font-medium tabular-nums">
                          {sources.length}
                        </span>
                      )}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="space-y-2.5">
                    {availableSources.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <select
                          className="h-8 flex-1 rounded-md border border-input bg-background px-2 text-xs"
                          value={sourceToAddUuid}
                          onChange={(e) => setSourceToAddUuid(e.target.value)}
                        >
                          <option value="">{t("songEditor.addSourcePlaceholder")}</option>
                          {availableSources
                            .filter((s) => !sources.some((es) => es.sourceUuid === s.uuid))
                            .map((s) => (
                              <option key={s.uuid} value={s.uuid}>
                                {s.name} (
                                {s.kind === "virtual"
                                  ? t("songEditor.sourceKindVirtual")
                                  : t("songEditor.sourceKindPhysical")}
                                )
                              </option>
                            ))}
                        </select>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 px-2.5 text-xs"
                          disabled={!sourceToAddUuid}
                          onClick={() => {
                            if (!sourceToAddUuid) return;
                            setSources((prev) => [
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
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}

                    {sources.length === 0 ? (
                      <p className="text-[11px] text-muted-foreground">
                        {t("songEditor.noSources")}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {sources.map((link) => {
                          const srcMeta = availableSources.find((s) => s.uuid === link.sourceUuid);
                          if (!srcMeta) return null;
                          return (
                            <div
                              key={link.sourceUuid}
                              className="rounded-lg border border-border/70 bg-card p-2.5 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {srcMeta.kind === "virtual" ? (
                                    <Globe className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                                  ) : (
                                    <BookOpen className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                  )}
                                  <span className="text-xs font-semibold truncate">
                                    {srcMeta.name}
                                  </span>
                                  {link.isPrimary && (
                                    <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0 text-[9.5px] font-semibold">
                                      {t("songEditor.primaryBadge")}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  {!link.isPrimary && (
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      className="h-6 w-6"
                                      title={t("songEditor.makePrimaryTitle")}
                                      onClick={() =>
                                        setSources((prev) =>
                                          prev.map((item) => ({
                                            ...item,
                                            isPrimary: item.sourceUuid === link.sourceUuid,
                                          }))
                                        )
                                      }
                                    >
                                      <Star className="h-3 w-3" />
                                    </Button>
                                  )}
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="h-6 w-6 text-destructive hover:text-destructive"
                                    title={t("songEditor.removeSourceTitle")}
                                    onClick={() =>
                                      setSources((prev) => {
                                        const rem = prev.filter(
                                          (item) => item.sourceUuid !== link.sourceUuid
                                        );
                                        if (rem.length > 0 && !rem.some((i) => i.isPrimary)) {
                                          rem[0] = { ...rem[0], isPrimary: true };
                                        }
                                        return rem;
                                      })
                                    }
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                </div>
                              </div>

                              {srcMeta.fields.map((field) => (
                                <div key={field.uuid} className="space-y-0.5">
                                  <label className="text-[10px] font-medium text-muted-foreground">
                                    {field.name}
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
                                      const val = e.target.value;
                                      setSources((prev) =>
                                        prev.map((item) =>
                                          item.sourceUuid === link.sourceUuid
                                            ? {
                                                ...item,
                                                values: { ...item.values, [field.uuid]: val },
                                              }
                                            : item
                                        )
                                      );
                                    }}
                                    placeholder={
                                      field.dataType === "url"
                                        ? "https://..."
                                        : t("songEditor.sourceFieldPlaceholder", {
                                            field: field.name,
                                          })
                                    }
                                  />
                                </div>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </AccordionContent>
                </AccordionItem>

                {/* 2. LICENSE & CCLI (collapsed by default) */}
                <AccordionItem value="license">
                  <AccordionTrigger>
                    <span className="flex items-center gap-2 min-w-0">
                      <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{t("songEditor.secLicense")}</span>
                      {(publicDomain || copyright.trim() || ccliSong.trim()) && (
                        <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0 text-[10px] font-medium truncate max-w-[110px]">
                          {publicDomain
                            ? t("common.publicDomain")
                            : ccliSong.trim()
                              ? `CCLI #${ccliSong.trim()}`
                              : t("songEditor.copyrightBadge")}
                        </span>
                      )}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="space-y-2.5">
                    <label className="flex items-center justify-between text-xs cursor-pointer">
                      <span className="font-medium">{t("common.publicDomain")}</span>
                      <Switch checked={publicDomain} onCheckedChange={setPublicDomain} />
                    </label>
                    <div className="space-y-1">
                      <Label className="block text-[11px]">
                        {t("songEditor.copyrightLabel")}
                      </Label>
                      <Input
                        value={copyright}
                        onChange={(e) => setCopyright(e.target.value)}
                        placeholder={t("songEditor.copyrightPlaceholder")}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="block text-[11px]">
                        {t("songEditor.ccliSongLabel")}
                      </Label>
                      <Input
                        leftIcon={<Hash />}
                        value={ccliSong}
                        onChange={(e) => setCcliSong(e.target.value)}
                        placeholder={t("songEditor.ccliSongPlaceholder")}
                      />
                    </div>
                  </AccordionContent>
                </AccordionItem>

                {/* 3. NOTES (collapsed by default) */}
                <AccordionItem value="notes">
                  <AccordionTrigger>
                    <span className="flex items-center gap-2 min-w-0">
                      <FileText className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="truncate">{t("songEditor.secNotes")}</span>
                      {notes.trim() && (
                        <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0 text-[10px] font-medium">
                          {t("songEditor.hasNotesBadge")}
                        </span>
                      )}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent>
                    <Textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={t("songEditor.notesPlaceholder")}
                      className="min-h-[84px] text-xs"
                    />
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            )}
          </div>
        </Card>
      </div>

      {/* MODAL: Create New Author */}
      <Dialog open={authorModalOpen} onOpenChange={setAuthorModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mic2 className="h-4 w-4 text-primary" />
              {t("songEditor.authorModalTitle")}
            </DialogTitle>
            <DialogDescription>{t("songEditor.authorModalDesc")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateAuthorModal} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="block">{t("songEditor.nameRequiredLabel")}</Label>
              <Input
                leftIcon={<Mic2 />}
                value={newAuthorName}
                onChange={(e) => setNewAuthorName(e.target.value)}
                placeholder={t("songEditor.authorNamePlaceholder")}
                required
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAuthorModalOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={creatingAuthor || !newAuthorName.trim()}>
                <Plus className="h-4 w-4" />
                {creatingAuthor ? t("common.saving") : t("songEditor.createAndLink")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: Create New Tag */}
      <Dialog open={tagModalOpen} onOpenChange={setTagModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Tags className="h-4 w-4 text-primary" />
              {t("songEditor.tagModalTitle")}
            </DialogTitle>
            <DialogDescription>{t("songEditor.tagModalDesc")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTagModal} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="block">{t("songEditor.nameRequiredLabel")}</Label>
              <Input
                leftIcon={<Tags />}
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                placeholder={t("songEditor.tagNamePlaceholder")}
                required
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label className="block">{t("songEditor.colorLabel")}</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={newTagColor}
                  onChange={(e) => setNewTagColor(e.target.value)}
                  className="h-8 w-8 rounded-full border border-input cursor-pointer bg-transparent p-0 overflow-hidden"
                />
                <div className="flex items-center gap-1.5 flex-wrap">
                  {QUICK_TAG_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setNewTagColor(hex)}
                      className={`h-5 w-5 rounded-full transition-transform ${
                        newTagColor === hex
                          ? "ring-2 ring-offset-1 ring-foreground scale-110"
                          : "hover:scale-105"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTagModalOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={creatingTag || !newTagName.trim()}>
                <Plus className="h-4 w-4" />
                {creatingTag ? t("common.saving") : t("songEditor.createAndLink")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: Add Existing Song into Mix (copies slides independently) */}
      <Dialog open={mixImportOpen} onOpenChange={setMixImportOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>{t("songEditor.mixImportTitle")}</DialogTitle>
            <DialogDescription>{t("songEditor.mixImportDesc")}</DialogDescription>
          </DialogHeader>
          <Input
            leftIcon={<Search />}
            value={mixSearchQuery}
            onChange={(e) => setMixSearchQuery(e.target.value)}
            placeholder={t("songEditor.mixSearchPlaceholder")}
            autoFocus
          />
          <div className="flex-1 min-h-0 overflow-y-auto divide-y border rounded-lg max-h-80">
            {mixSearchResults.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">
                {t("songEditor.mixNoResults")}
              </div>
            ) : (
              mixSearchResults.map((song) => (
                <div
                  key={song.uuid}
                  className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-accent/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate">
                      {formatSongTitle(song.title)}
                    </div>
                    <div className="text-[10.5px] text-muted-foreground truncate">
                      {[
                        song.sourceSubtitle,
                        song.toneName
                          ? t("common.keyPrefix", { tone: song.toneName })
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" • ") || t("songEditor.mixNoSubtitle")}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outlinePrimary"
                    className="h-7 text-xs shrink-0"
                    disabled={importingMixSong}
                    onClick={() => void handleImportSongIntoMix(song)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t("common.add")}
                  </Button>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL: Add New Song Block into Mix */}
      <Dialog open={mixNewSongOpen} onOpenChange={setMixNewSongOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("songEditor.mixNewTitle")}</DialogTitle>
            <DialogDescription>{t("songEditor.mixNewDesc")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddNewSongBlockToMix} className="space-y-3">
            <div className="grid grid-cols-[1fr_110px] gap-2.5">
              <div className="space-y-1">
                <Label className="block">{t("songEditor.mixNewNameLabel")}</Label>
                <Input
                  leftIcon={<Music />}
                  value={mixNewSongTitle}
                  onChange={(e) => setMixNewSongTitle(e.target.value)}
                  placeholder={t("songEditor.mixNewNamePlaceholder")}
                  required
                  autoFocus
                />
              </div>
              <div className="space-y-1">
                <Label className="block">{t("songEditor.toneLabel")}</Label>
                <select
                  className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                  value={mixNewSongTone}
                  onChange={(e) => setMixNewSongTone(e.target.value)}
                >
                  <option value="">{t("songEditor.mixToneBase")}</option>
                  {tones.map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="block">{t("songEditor.mixNewLyricsLabel")}</Label>
              <Textarea
                value={mixNewSongLyrics}
                onChange={(e) => setMixNewSongLyrics(e.target.value)}
                placeholder={t("songEditor.mixNewLyricsPlaceholder")}
                className="min-h-[140px] font-mono text-xs"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMixNewSongOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit">
                <Plus className="h-4 w-4" />
                {t("songEditor.mixAddBtn")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: Confirm Leave / Save Changes */}
      <Dialog
        open={leaveDialogOpen}
        onOpenChange={(open) => {
          setLeaveDialogOpen(open);
          if (!open) pendingLeaveActionRef.current = null;
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {isDirty ? t("songEditor.leaveDirtyTitle") : t("songEditor.leaveCleanTitle")}
            </DialogTitle>
            <DialogDescription>
              {isDirty ? t("songEditor.leaveDirtyDesc") : t("songEditor.leaveCleanDesc")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setLeaveDialogOpen(false);
                pendingLeaveActionRef.current = null;
              }}
            >
              {t("songEditor.keepEditing")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                const action = pendingLeaveActionRef.current;
                pendingLeaveActionRef.current = null;
                setLeaveDialogOpen(false);
                clearSavedDraft();
                action?.();
              }}
            >
              {isDirty ? t("songEditor.leaveWithoutSaving") : t("songEditor.confirmLeave")}
            </Button>
            {isDirty && (
              <Button
                type="button"
                disabled={saving}
                onClick={() => {
                  const action = pendingLeaveActionRef.current;
                  pendingLeaveActionRef.current = null;
                  setLeaveDialogOpen(false);
                  void handleSave({ skipConfirm: true, afterSave: action ?? undefined });
                }}
              >
                <Save className="h-4 w-4" />
                {saving ? t("common.saving") : t("songEditor.saveAndLeave")}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {isAdmin && webLyricsSearchEnabled && (
        <WebLyricsSearchDialog
          open={webSearchOpen}
          onOpenChange={setWebSearchOpen}
          initialQuery={title.trim()}
          initialArtist={selectedAuthors[0] ?? ""}
          maxLinesPerSlide={maxLinesPerSlide}
          maxCharsPerLine={maxCharsPerLine}
          onImport={(payload) => {
            if (!title.trim()) {
              setTitle(payload.title);
            }
            if (
              payload.artist &&
              payload.artist !== "Desconocido" &&
              !selectedAuthors.some((a) => a.toLowerCase() === payload.artist.toLowerCase())
            ) {
              setSelectedAuthors((prev) => [...prev, payload.artist]);
            }
            setSlides(payload.slides);
            notifySuccess(
              t("songEditor.webImportTitle"),
              payload.appliedTimings
                ? t("songEditor.webImportLrcDesc", {
                    count: payload.slides.length,
                    source: payload.sourceName,
                  })
                : t("songEditor.webImportDesc", {
                    count: payload.slides.length,
                    source: payload.sourceName,
                  })
            );
          }}
        />
      )}

      {initialSong && (
        <SongVersionHistoryDialog
          open={historyOpen}
          onOpenChange={setHistoryOpen}
          songUuid={initialSong.uuid}
          songTitle={title || initialSong.title}
          canRestore={true}
          onRestored={(restored) => {
            clearSavedDraft();
            onSaved(restored);
          }}
        />
      )}
    </div>
  );
};
