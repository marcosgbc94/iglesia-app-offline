import React, { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, BookOpenText, CheckSquare, Copy, ExternalLink, EyeOff, Heading, Layers, LocateFixed, MoreVertical, Palette, Play, Plus, Search, Send, Star, Trash2, X } from "lucide-react";
import { api } from "@/lib/tauriApi";
import { openExternalProjectorIfClosed } from "@/lib/setlistPlayback";
import { scrollSlideIntoViewWithLookahead } from "@/lib/scrollFade";
import { useHeaderActionsCollapse } from "@/lib/useHeaderActionsCollapse";
import { useT } from "@/i18n";
import { applySlideLineFormatting, buildBibleVerseSlides } from "@/lib/slides";
import { resolveModuleStyle } from "@/lib/visorStyles";
import { useAppStore, type OpenBibleReading } from "@/stores/useAppStore";
import { useProjectionStore, useLiveProjectionPayload } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { LocalVisorStage } from "@/features/projector/LocalVisorStage";
import { SlideNeighborsStrip } from "@/features/projector/VisorBottomStrip";
import { ProjectionStyleControls, StyleTabActions } from "@/features/projector/ProjectionStyleControls";
import { SidePaneTabBar } from "@/components/ui/side-pane-tabs";
import { getContrastingTextColor } from "@/components/songs/SongAvatar";
import type { VisorTarget } from "@/lib/visorStyles";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Badge, Input } from "@/components/ui/primitives";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { PageContainer } from "@/components/ui/page-container";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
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
import { EmptyState } from "@/components/ui/empty-state";
import { TablePagination, useAutoPageSize } from "@/components/ui/table-pagination";
import { openContextMenu } from "@/components/ui/context-menu";
import type { BibleBook, BibleFavorite, BibleVerse, BibleVersion, PresentationSlide } from "@/types/models";

interface ChapterSlideEntry {
  slide: PresentationSlide;
  verse: BibleVerse;
  verseLabel: string;
  showSectionBanner: boolean;
}

function isReadingComplete(r: OpenBibleReading | null): r is OpenBibleReading & {
  bibleCode: string;
  bookIndex: number;
  bookName: string;
  chapter: number;
} {
  return Boolean(r && r.bibleCode && r.bookIndex != null && r.chapter != null);
}

export const BibleWorkspace: React.FC = () => {
  const { t } = useT();
  const {
    activeTab,
    bibleReadings,
    activeBibleReadingId,
    openBibleReading,
    updateBibleReading,
    closeBibleReading,
    setActiveBibleReadingId,
  } = useAppStore();
  const {
    slides: liveSlides,
    preferences,
    projectorOpen,
    maxCharsPerLine,
    maxLinesPerSlide,
    scrollRatio,
    projectSlides,
    setScrollRatio,
  } = useProjectionStore();
  const livePayload = useLiveProjectionPayload();

  const [bibles, setBibles] = useState<BibleVersion[]>([]);
  const [books, setBooks] = useState<BibleBook[]>([]);
  const [verses, setVerses] = useState<BibleVerse[]>([]);
  const [favorites, setFavorites] = useState<BibleFavorite[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const bibleSearchInputRef = useRef<HTMLInputElement | null>(null);
  const bibleSearchListRef = useRef<HTMLDivElement | null>(null);
  const bibleReadingsListRef = useRef<HTMLDivElement | null>(null);
  const [searchBibleCode, setSearchBibleCode] = useState("");
  const [searchResults, setSearchResults] = useState<BibleVerse[]>([]);
  const [searchDrawerOpen, setSearchDrawerOpen] = useState(false);
  const [rightPaneTab, setRightPaneTab] = useState<"verses" | "styles">("verses");
  const [styleTarget, setStyleTarget] = useState<VisorTarget>("internal");
  const [isSearching, setIsSearching] = useState(false);
  const [lastSearchedQuery, setLastSearchedQuery] = useState("");
  const [searchLimit, setSearchLimit] = useState<number>(50);
  const [favoritesDrawerOpen, setFavoritesDrawerOpen] = useState(false);
  const [maxOpenReadings, setMaxOpenReadings] = useState<number>(8);
  const [readingPage, setReadingPage] = useState(1);
  const { pageSize: readingPageSize } = useAutoPageSize(bibleReadingsListRef, {
    rowHeight: 60,
    paddingY: 12,
    minRows: 5,
    fallback: 10,
    reattachKey: activeTab,
  });

  // Draft selectors used only before the very first reading is created
  const [draftBibleCode, setDraftBibleCode] = useState<string>("");
  const [draftBookIndex, setDraftBookIndex] = useState<number | null>(null);
  const [draftChapter, setDraftChapter] = useState<number | null>(null);
  const lastRestoredReadingRef = useRef<string | null>(null);

  const activeReading = bibleReadings.find((r) => r.id === activeBibleReadingId) ?? null;

  // Current selector values come from activeReading if one exists, else from draft
  const selectedBibleCode = activeReading ? (activeReading.bibleCode ?? "") : draftBibleCode;
  const selectedBookIndex = activeReading ? activeReading.bookIndex : draftBookIndex;
  const selectedChapter = activeReading ? activeReading.chapter : draftChapter;

  const activeBible = bibles.find((b) => b.code === selectedBibleCode) ?? null;
  const activeBook = books.find((b) => b.bookIndex === selectedBookIndex) ?? null;
  const chapterCount = activeBook?.totalChapters ?? 0;

  const prevTabRef = useRef(activeTab);

  const loadBibleMeta = () => {
    void api
      .listBibles(false)
      .then((list) => {
        setBibles(list);
        if (list.length === 1) {
          setDraftBibleCode((prev) => prev || list[0].code);
        }
      })
      .catch(() => {});
    void api.listBibleFavorites().then(setFavorites).catch(() => {});
    void api
      .listSystemParameters()
      .then((params) => {
        const limitParam = params.find((p) => p.key === "max_lecturas_biblia_abiertas");
        const parsed = Number(limitParam?.value);
        if (Number.isFinite(parsed) && parsed >= 1) {
          setMaxOpenReadings(Math.floor(parsed));
        }
        const searchLimitParam = params.find((p) => p.key === "limite_busqueda_biblia");
        const parsedSearchLimit = Number(searchLimitParam?.value);
        if (Number.isFinite(parsedSearchLimit) && parsedSearchLimit >= 1) {
          setSearchLimit(Math.min(200, Math.floor(parsedSearchLimit)));
        }
      })
      .catch(() => {});
  };

  // Load once on mount; only re-fetch when returning from Settings (not on fast Hymnal <-> Bible switches)
  useEffect(() => {
    loadBibleMeta();
  }, []);

  useEffect(() => {
    const prev = prevTabRef.current;
    prevTabRef.current = activeTab;
    if (activeTab === "bible" && prev !== "bible" && prev !== "hymnal") {
      loadBibleMeta();
    }
  }, [activeTab]);

  const defaultBibleCode = useMemo(() => {
    const explicit = bibles.find((b) => b.isDefault);
    if (explicit) return explicit.code;
    if (bibles.length === 1) return bibles[0].code;
    return null;
  }, [bibles]);

  const bibleColorByCode = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of bibles) {
      if (b.color) map.set(b.code, b.color);
    }
    return map;
  }, [bibles]);

  // If a default Bible is configured (or only one Bible is installed), auto-select it on empty readings
  useEffect(() => {
    if (!defaultBibleCode) return;
    if (!activeReading && !draftBibleCode) {
      setDraftBibleCode(defaultBibleCode);
    } else if (activeReading && !activeReading.bibleCode) {
      updateBibleReading(activeReading.id, { bibleCode: defaultBibleCode });
    }
  }, [defaultBibleCode, activeReading?.id, activeReading?.bibleCode, draftBibleCode]);

  // Load books whenever selectedBibleCode changes
  useEffect(() => {
    if (!selectedBibleCode) {
      setBooks([]);
      return;
    }
    void api.listBibleBooks(selectedBibleCode).then(setBooks).catch(() => setBooks([]));
  }, [selectedBibleCode]);

  // Load chapter verses whenever activeReading is complete
  useEffect(() => {
    if (!isReadingComplete(activeReading)) {
      setVerses([]);
      return;
    }
    let cancelled = false;
    void api
      .getBibleChapter(activeReading.bibleCode, activeReading.bookIndex, activeReading.chapter)
      .then((loaded) => {
        if (!cancelled) setVerses(loaded);
      })
      .catch(() => {
        if (!cancelled) setVerses([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeReading?.bibleCode, activeReading?.bookIndex, activeReading?.chapter]);

  const bibleInternalStyle = useMemo(
    () => resolveModuleStyle(preferences, "bible", "internal"),
    [preferences]
  );
  const bibleProjectorStyle = useMemo(
    () => resolveModuleStyle(preferences, "bible", "projector"),
    [preferences]
  );
  const enforceBibleMaxChars =
    bibleInternalStyle.enforceMaxCharsPerLine ||
    (projectorOpen && bibleProjectorStyle.enforceMaxCharsPerLine);
  const splitBibleLongSlides =
    bibleInternalStyle.splitLongSlides ||
    (projectorOpen && bibleProjectorStyle.splitLongSlides);

  const buildFormattedBibleSlides = (verse: BibleVerse, isSectionStartOverride?: boolean) => {
    const bibleInfo = bibles.find((b) => b.code === verse.bibleCode) ?? activeBible;
    const isSectionStart =
      isSectionStartOverride !== undefined
        ? isSectionStartOverride
        : Boolean(verse.sectionTitle);

    const base = buildBibleVerseSlides(
      verse,
      bibleInfo?.name ?? verse.bibleCode,
      "scroll_sync",
      preferences.bibleBaseFontSize,
      bibleInfo?.attribution,
      bibleInfo?.copyrightNotice,
      bibleInfo?.isPublicDomain ?? true,
      isSectionStart
    );
    return applySlideLineFormatting(base, {
      enforceMaxCharsPerLine: enforceBibleMaxChars,
      maxCharsPerLine,
      splitLongSlides: splitBibleLongSlides,
      maxLinesPerSlide,
    });
  };

  // Build the unified slide sequence for the entire open chapter (splitting long verses into 5.1, 5.2, 5.3...)
  const chapterEntries = useMemo<ChapterSlideEntry[]>(() => {
    const entries: ChapterSlideEntry[] = [];
    for (let vIdx = 0; vIdx < verses.length; vIdx++) {
      const v = verses[vIdx];
      const prevSection = vIdx > 0 ? verses[vIdx - 1]?.sectionTitle : null;
      const isSectionStart = Boolean(v.sectionTitle && v.sectionTitle !== prevSection);
      const parts = buildFormattedBibleSlides(v, isSectionStart);
      parts.forEach((slide, partIdx) => {
        entries.push({
          slide,
          verse: v,
          verseLabel: parts.length > 1 ? `${v.verse}.${partIdx + 1}` : String(v.verse),
          showSectionBanner: partIdx === 0 && isSectionStart,
        });
      });
    }
    return entries;
  }, [
    verses,
    bibles,
    activeBible,
    preferences.bibleBaseFontSize,
    enforceBibleMaxChars,
    maxCharsPerLine,
    splitBibleLongSlides,
    maxLinesPerSlide,
    bibleColorByCode,
  ]);

  const chapterSlides = useMemo(() => chapterEntries.map((e) => e.slide), [chapterEntries]);

  const chapterSectionHeadings = useMemo(
    () =>
      chapterEntries
        .map((entry, slideIdx) => ({
          title: entry.verse.sectionTitle?.trim() || "",
          verseNumber: entry.verse.verse,
          slideIdx,
          showBanner: entry.showSectionBanner,
        }))
        .filter((item) => item.showBanner && Boolean(item.title)),
    [chapterEntries]
  );

  const matchedLiveSlideIdx = useMemo(() => {
    if (livePayload.source !== "bible" || !livePayload.currentSlide?.id || chapterSlides.length === 0) {
      return -1;
    }
    const liveId = livePayload.currentSlide.id;
    const exact = chapterSlides.findIndex((s) => s.id === liveId);
    if (exact >= 0) return exact;
    const liveBaseId = liveId.replace(/::part-\d+$/, "");
    return chapterSlides.findIndex((s) => s.id.replace(/::part-\d+$/, "") === liveBaseId);
  }, [livePayload.source, livePayload.currentSlide?.id, chapterSlides]);

  const isThisChapterLive = matchedLiveSlideIdx >= 0;

  const activeChapterSlideIdx = useMemo(() => {
    if (isThisChapterLive) {
      return Math.max(0, Math.min(matchedLiveSlideIdx, chapterEntries.length - 1));
    }
    if (activeReading?.selectedVerse != null) {
      return chapterEntries.findIndex((e) => e.verse.verse === activeReading.selectedVerse);
    }
    return -1;
  }, [isThisChapterLive, matchedLiveSlideIdx, chapterEntries, activeReading?.selectedVerse]);

  const activeEntry = activeChapterSlideIdx >= 0 ? chapterEntries[activeChapterSlideIdx] ?? null : null;

  const setViewProgress = useAppStore((s) => s.setViewProgress);
  const setBreadcrumbSubLabel = useAppStore((s) => s.setBreadcrumbSubLabel);
  useEffect(() => {
    if (activeTab !== "bible") return;
    if (activeReading?.bookName && activeReading?.chapter) {
      const refLabel = `${activeReading.bookName} ${activeReading.chapter}${
        activeReading.selectedVerse ? `:${activeReading.selectedVerse}` : ""
      }`;
      setBreadcrumbSubLabel({ tab: "bible", label: refLabel });
    } else {
      setBreadcrumbSubLabel(null);
    }
  }, [
    activeTab,
    activeReading?.bookName,
    activeReading?.chapter,
    activeReading?.selectedVerse,
    setBreadcrumbSubLabel,
  ]);
  useEffect(() => {
    if (activeTab !== "bible") return;
    if (chapterSlides.length > 0 && activeChapterSlideIdx >= 0) {
      setViewProgress({
        tab: "bible",
        current: activeChapterSlideIdx + 1,
        total: chapterSlides.length,
      });
    } else {
      setViewProgress(null);
    }
  }, [activeTab, chapterSlides.length, activeChapterSlideIdx, setViewProgress]);

  const lastRecordedVerseKeyRef = useRef<string>("");

  const handleProjectChapterSlide = (slideIdx: number) => {
    if (chapterEntries.length === 0) return;
    const clamped = Math.max(0, Math.min(slideIdx, chapterEntries.length - 1));
    const entry = chapterEntries[clamped];
    if (activeReading) {
      lastRestoredReadingRef.current = `${activeReading.id}:${entry.verse.bibleCode}:${entry.verse.bookIndex}:${entry.verse.chapter}:${entry.verse.verse}`;
      updateBibleReading(activeReading.id, { selectedVerse: entry.verse.verse });
    }
    const verseKey = `${entry.verse.bibleCode}:${entry.verse.bookIndex}:${entry.verse.chapter}:${entry.verse.verse}`;
    if (lastRecordedVerseKeyRef.current !== verseKey) {
      lastRecordedVerseKeyRef.current = verseKey;
      void api.recordUserActivity(
        "verse",
        verseKey,
        `${entry.verse.bookName} ${entry.verse.chapter}:${entry.verse.verse} (${entry.verse.bibleCode})`
      );
    }
    projectSlides("bible", chapterSlides, clamped, {
      songTitle: `${entry.verse.bookName} ${entry.verse.chapter}:${entry.verseLabel}`,
      bibleColor: bibleColorByCode.get(entry.verse.bibleCode) ?? null,
    });
  };

  // Keep activeReading.selectedVerse synced when stepping slides via bottom live bar or shortcuts
  useEffect(() => {
    if (!isThisChapterLive || !activeReading || !activeEntry) return;
    if (activeReading.selectedVerse !== activeEntry.verse.verse) {
      lastRestoredReadingRef.current = `${activeReading.id}:${activeEntry.verse.bibleCode}:${activeEntry.verse.bookIndex}:${activeEntry.verse.chapter}:${activeEntry.verse.verse}`;
      updateBibleReading(activeReading.id, { selectedVerse: activeEntry.verse.verse });
    }
  }, [isThisChapterLive, activeEntry?.verse.verse, activeReading?.id]);

  // When switching back to a reading that already had an open verse, restore it in Visor Local & scroll to it
  useEffect(() => {
    if (!isReadingComplete(activeReading) || activeReading.selectedVerse == null) return;
    if (chapterEntries.length === 0) return;
    const restoreKey = `${activeReading.id}:${activeReading.bibleCode}:${activeReading.bookIndex}:${activeReading.chapter}:${activeReading.selectedVerse}`;
    if (lastRestoredReadingRef.current === restoreKey) return;

    const targetIdx = chapterEntries.findIndex(
      (e) =>
        e.verse.bibleCode === activeReading.bibleCode &&
        e.verse.bookIndex === activeReading.bookIndex &&
        e.verse.chapter === activeReading.chapter &&
        e.verse.verse === activeReading.selectedVerse
    );
    if (targetIdx < 0) return;

    lastRestoredReadingRef.current = restoreKey;
    // Never overwrite an active setlist verse-range projection with the full chapter
    if (!useProjectionStore.getState().setlistPlayback) {
      const entry = chapterEntries[targetIdx];
      projectSlides("bible", chapterSlides, targetIdx, {
        songTitle: `${entry.verse.bookName} ${entry.verse.chapter}:${entry.verseLabel}`,
        bibleColor: bibleColorByCode.get(entry.verse.bibleCode) ?? null,
      });
    }

    window.requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-bible-slide-idx="${targetIdx}"]`);
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }, [
    activeReading?.id,
    activeReading?.bibleCode,
    activeReading?.bookIndex,
    activeReading?.chapter,
    activeReading?.selectedVerse,
    chapterEntries,
    chapterSlides,
    bibleColorByCode,
  ]);

  const scrollToActiveBibleVerse = (block: ScrollLogicalPosition = "nearest") => {
    if (activeChapterSlideIdx < 0) return;
    window.requestAnimationFrame(() => {
      scrollSlideIntoViewWithLookahead("data-bible-slide-idx", activeChapterSlideIdx, block);
    });
  };

  useEffect(() => {
    if (activeChapterSlideIdx < 0) return;
    scrollToActiveBibleVerse("nearest");
  }, [activeChapterSlideIdx, chapterEntries.length]);

  const handleSelectBible = (code: string) => {
    setSearchResults([]);
    if (activeReading) {
      updateBibleReading(activeReading.id, {
        bibleCode: code || null,
        bookIndex: code ? activeReading.bookIndex : null,
        bookName: code ? activeReading.bookName : null,
        chapter: code ? activeReading.chapter : null,
        selectedVerse: null,
      });
    } else {
      setDraftBibleCode(code);
      if (!code) {
        setDraftBookIndex(null);
        setDraftChapter(null);
      }
    }
  };

  const handleSelectBook = (bookIdxStr: string) => {
    setSearchResults([]);
    const idx = bookIdxStr ? Number(bookIdxStr) : null;
    const bk = idx != null ? books.find((b) => b.bookIndex === idx) ?? null : null;

    if (activeReading) {
      updateBibleReading(activeReading.id, {
        bookIndex: bk ? bk.bookIndex : null,
        bookName: bk ? bk.name : null,
        // If this reading already had a chapter, reset to 1 so it stays valid; if it was empty, keep null until chapter is picked
        chapter: bk ? (activeReading.chapter != null ? 1 : null) : null,
        selectedVerse: null,
      });
    } else {
      setDraftBookIndex(bk ? bk.bookIndex : null);
      setDraftChapter(null);
    }
  };

  const handleSelectChapter = (chapterStr: string) => {
    setSearchResults([]);
    const ch = chapterStr ? Number(chapterStr) : null;

    if (activeReading) {
      updateBibleReading(activeReading.id, {
        chapter: ch,
        selectedVerse: null,
      });
    } else {
      setDraftChapter(ch);
      // When no reading exists yet and user completes Bible + Book + Chapter -> auto-create first reading!
      if (draftBibleCode && draftBookIndex != null && ch != null) {
        const bk = books.find((b) => b.bookIndex === draftBookIndex);
        if (bk) {
          openBibleReading({
            id: `reading-${Date.now()}`,
            bibleCode: draftBibleCode,
            bookIndex: bk.bookIndex,
            bookName: bk.name,
            chapter: ch,
            selectedVerse: null,
          });
          setDraftBibleCode("");
          setDraftBookIndex(null);
          setDraftChapter(null);
        }
      }
    }
  };

  const emptyReading = bibleReadings.find((r) => !isReadingComplete(r)) ?? null;
  const canAddMoreReadings = bibleReadings.length < maxOpenReadings && !emptyReading;

  const handleNewReading = () => {
    if (emptyReading) {
      setActiveBibleReadingId(emptyReading.id);
      return;
    }
    if (bibleReadings.length >= maxOpenReadings) {
      showErrorDialog(
        t("bibleExtra.readingLimitTitle"),
        t("bibleExtra.readingLimitDesc", { max: maxOpenReadings })
      );
      return;
    }
    setSearchResults([]);
    const initialBibleCode = defaultBibleCode;
    setDraftBibleCode(initialBibleCode ?? "");
    setDraftBookIndex(null);
    setDraftChapter(null);
    lastRestoredReadingRef.current = null;
    const nextNumber = bibleReadings.length + 1;
    openBibleReading({
      id: `reading-${Date.now()}`,
      label: t("bibleExtra.readingNumber", { number: nextNumber }),
      bibleCode: initialBibleCode,
      bookIndex: null,
      bookName: null,
      chapter: null,
      selectedVerse: null,
    });
  };

  const openFavoriteInCurrentReading = (fav: BibleFavorite) => {
    lastRestoredReadingRef.current = null;
    applyReadingTarget(fav.bibleCode, fav.bookIndex, fav.bookName, fav.chapter, fav.verse);
    setSearchResults([]);
    setFavoritesDrawerOpen(false);
  };

  const openFavoriteInNewReading = (fav: BibleFavorite) => {
    if (!canAddMoreReadings) {
      showErrorDialog(
        t("bibleExtra.readingLimitTitle"),
        t("bibleExtra.readingLimitFavDesc", {
          current: bibleReadings.length,
          max: maxOpenReadings,
        })
      );
      return;
    }
    lastRestoredReadingRef.current = null;
    openBibleReading({
      id: `reading-${Date.now()}`,
      bibleCode: fav.bibleCode,
      bookIndex: fav.bookIndex,
      bookName: fav.bookName,
      chapter: fav.chapter,
      selectedVerse: fav.verse,
    });
    setSearchResults([]);
    setFavoritesDrawerOpen(false);
  };

  const applyReadingTarget = (
    bibleCode: string,
    bookIndex: number,
    bookName: string,
    chapter: number,
    selectedVerse: number | null
  ) => {
    if (activeReading) {
      updateBibleReading(activeReading.id, {
        bibleCode,
        bookIndex,
        bookName,
        chapter,
        selectedVerse,
      });
    } else {
      openBibleReading({
        id: `reading-${Date.now()}`,
        bibleCode,
        bookIndex,
        bookName,
        chapter,
        selectedVerse,
      });
    }
  };

  // Keep searchBibleCode defaulting to the default or first available Bible
  useEffect(() => {
    if (bibles.length === 0) return;
    if (!searchBibleCode || !bibles.some((b) => b.code === searchBibleCode)) {
      setSearchBibleCode(defaultBibleCode ?? bibles[0].code);
    }
  }, [bibles, defaultBibleCode, searchBibleCode]);

  const effectiveSearchBibleCode = searchBibleCode || bibles[0]?.code || "";
  const activeSearchBible =
    bibles.find((b) => b.code === effectiveSearchBibleCode) ?? bibles[0] ?? null;

  const runBibleSearch = async (bibleCode: string, queryText: string) => {
    const trimmed = queryText.trim();
    if (!bibleCode || !trimmed) {
      setSearchResults([]);
      setLastSearchedQuery("");
      return;
    }
    setSearchDrawerOpen(true);
    setIsSearching(true);
    setLastSearchedQuery(trimmed);
    try {
      const res = await api.searchBible(bibleCode, trimmed, searchLimit);
      setSearchResults(res);
    } catch (err) {
      showErrorDialog(t("bibleExtra.searchError"), err);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await runBibleSearch(effectiveSearchBibleCode, searchQuery);
  };

  const openSearchVerseInCurrentReading = (verse: BibleVerse) => {
    lastRestoredReadingRef.current = null;
    applyReadingTarget(
      verse.bibleCode,
      verse.bookIndex,
      verse.bookName,
      verse.chapter,
      verse.verse
    );
    const slides = buildFormattedBibleSlides(verse);
    projectSlides("bible", slides, 0, {
      songTitle: `${verse.bookName} ${verse.chapter}:${verse.verse}`,
      bibleColor: bibleColorByCode.get(verse.bibleCode) ?? null,
    });
    setSearchDrawerOpen(false);
  };

  const openSearchVerseInNewReading = (verse: BibleVerse) => {
    if (!canAddMoreReadings) {
      showErrorDialog(
        t("bibleExtra.readingLimitTitle"),
        t("bibleExtra.readingLimitSearchDesc", { max: maxOpenReadings })
      );
      return;
    }
    lastRestoredReadingRef.current = null;
    openBibleReading({
      id: `reading-${Date.now()}`,
      bibleCode: verse.bibleCode,
      bookIndex: verse.bookIndex,
      bookName: verse.bookName,
      chapter: verse.chapter,
      selectedVerse: verse.verse,
    });
    const slides = buildFormattedBibleSlides(verse);
    projectSlides("bible", slides, 0, {
      songTitle: `${verse.bookName} ${verse.chapter}:${verse.verse}`,
      bibleColor: bibleColorByCode.get(verse.bibleCode) ?? null,
    });
    setSearchDrawerOpen(false);
  };

  const findFavoriteForVerse = (verse: BibleVerse) =>
    favorites.find(
      (f) =>
        f.bibleCode === verse.bibleCode &&
        f.bookIndex === verse.bookIndex &&
        f.chapter === verse.chapter &&
        f.verse === verse.verse
    );

  const handleToggleFavorite = async (verse: BibleVerse) => {
    const existing = findFavoriteForVerse(verse);
    if (existing) {
      try {
        await api.removeBibleFavorite(existing.uuid);
        setFavorites((prev) => prev.filter((f) => f.uuid !== existing.uuid));
        notifySuccess(
          t("bibleExtra.favoriteRemoved"),
          `${verse.bookName} ${verse.chapter}:${verse.verse}`
        );
      } catch (err) {
        showErrorDialog(t("bibleExtra.favoriteRemoveError"), err);
      }
      return;
    }
    try {
      const fav = await api.addBibleFavorite(
        verse.bibleCode,
        verse.bookIndex,
        verse.bookName,
        verse.chapter,
        verse.verse,
        verse.text.slice(0, 140)
      );
      setFavorites((prev) => [fav, ...prev]);
      notifySuccess(
        t("bibleExtra.favoriteSaved"),
        `${verse.bookName} ${verse.chapter}:${verse.verse}`
      );
    } catch (err) {
      showErrorDialog(t("bibleExtra.favoriteSaveError"), err);
    }
  };

  const isReadingCurrentlyLive = (reading: OpenBibleReading | null): boolean => {
    if (!reading || !reading.bibleCode || reading.bookIndex == null || reading.chapter == null) {
      return false;
    }
    const proj = useProjectionStore.getState();
    if (proj.source !== "bible" || proj.panicMode === "screensaver" || proj.slides.length === 0) {
      return false;
    }
    const prefix = `bible-${reading.bibleCode}-${reading.bookIndex}-${reading.chapter}-`;
    return proj.slides[0]?.id?.startsWith(prefix) ?? false;
  };

  const closeReadingAndClearIfLive = (reading: OpenBibleReading) => {
    if (isReadingCurrentlyLive(reading) || (activeReading?.id === reading.id && isThisChapterLive)) {
      useProjectionStore.getState().clearScreen();
    }
    closeBibleReading(reading.id);
    setCheckedReadingIds((prev) => {
      if (!prev.has(reading.id)) return prev;
      const next = new Set(prev);
      next.delete(reading.id);
      return next;
    });
    if (activeReading?.id === reading.id) {
      setActiveBibleReadingId(null);
      setSearchResults([]);
      setDraftBookIndex(null);
      setDraftChapter(null);
    }
  };

  const requestCloseReading = async (reading: OpenBibleReading) => {
    if (!isReadingComplete(reading)) {
      closeReadingAndClearIfLive(reading);
      return;
    }
    const passageLabel = `${reading.bookName} ${reading.chapter}${
      reading.selectedVerse ? `:${reading.selectedVerse}` : ""
    }`;
    const projected =
      isReadingCurrentlyLive(reading) || (activeReading?.id === reading.id && isThisChapterLive);
    const ok = await confirmAction({
      title: t("bibleExtra.closeReadingTitle"),
      description: projected
        ? t("bibleExtra.closeReadingDescLive", { passage: passageLabel })
        : t("bibleExtra.closeReadingDesc", { passage: passageLabel }),
      confirmLabel: t("bibleExtra.closeReadingConfirm"),
      cancelLabel: t("bibleExtra.keepViewing"),
      variant: "destructive",
    });
    if (ok) {
      closeReadingAndClearIfLive(reading);
    }
  };

  const requestCloseActiveReading = async () => {
    if (!activeReading || !isReadingComplete(activeReading)) return;
    await requestCloseReading(activeReading);
  };

  useEffect(() => {
    const onCloseActiveItem = (e: Event) => {
      const tab = (e as CustomEvent<string>).detail;
      if (tab !== "bible" || !activeReading || !isReadingComplete(activeReading)) return;
      void requestCloseActiveReading();
    };
    window.addEventListener("himnario:close-active-item", onCloseActiveItem);
    return () => window.removeEventListener("himnario:close-active-item", onCloseActiveItem);
  }, [activeReading, isThisChapterLive]);

  const [selectionMode, setSelectionMode] = useState(false);
  const [checkedReadingIds, setCheckedReadingIds] = useState<Set<string>>(() => new Set());
  const bibleHeaderRef = useRef<HTMLDivElement | null>(null);
  const bibleHeaderLeftRef = useRef<HTMLDivElement | null>(null);
  const bibleHeaderCollapsed = useHeaderActionsCollapse(bibleHeaderRef, bibleHeaderLeftRef, {
    buttonCount: 4,
    buttonGap: 6,
    deps: [bibleReadings.length, maxOpenReadings, activeTab],
  });

  const readingReady = isReadingComplete(activeReading);
  const showRightWorkspace = readingReady;

  // ArrowUp / ArrowDown navigates open readings when no reading is open
  useEffect(() => {
    if (activeTab !== "bible" || readingReady || searchDrawerOpen) return;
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
          target.getAttribute("data-bible-reading-item") === "true")
      ) {
        return;
      }
      const items = bibleReadingsListRef.current?.querySelectorAll<HTMLElement>(
        '[data-bible-reading-item="true"]'
      );
      if (!items || items.length === 0) return;
      e.preventDefault();
      const targetEl = e.key === "ArrowDown" ? items[0] : items[items.length - 1];
      targetEl.focus();
      targetEl.scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTab, readingReady, searchDrawerOpen]);

  const activeSelectedVerseObj = activeEntry?.verse ?? null;
  const isThisReadingLive = isThisChapterLive;

  const biblePreviewPayload = useMemo(() => {
    if (isThisChapterLive) return { ...livePayload, mediaOverlay: null };
    if (activeChapterSlideIdx >= 0 && chapterSlides[activeChapterSlideIdx]) {
      const entry = chapterEntries[activeChapterSlideIdx];
      return {
        ...livePayload,
        mediaOverlay: null,
        source: "bible" as const,
        panicMode: "normal" as const,
        slideIndex: activeChapterSlideIdx,
        totalSlides: chapterSlides.length,
        currentSlide: chapterSlides[activeChapterSlideIdx] ?? null,
        nextSlide: chapterSlides[activeChapterSlideIdx + 1] ?? null,
        songTitle: `${entry.verse.bookName} ${entry.verse.chapter}:${entry.verseLabel}`,
        songTone: null,
      };
    }
    return {
      ...livePayload,
      mediaOverlay: null,
      source: "bible" as const,
      panicMode: "normal" as const,
      slideIndex: 0,
      totalSlides: chapterSlides.length,
      currentSlide: null,
      nextSlide: null,
      songTitle: null,
      songTone: null,
    };
  }, [isThisChapterLive, livePayload, activeChapterSlideIdx, chapterEntries, chapterSlides]);

  // Keep live Bible slides in sync if line-limit or split toggles change while projecting
  const lastBibleFormatSigRef = useRef<string>("");
  useEffect(() => {
    if (livePayload.source !== "bible" || !readingReady || chapterSlides.length === 0) return;
    if (useProjectionStore.getState().setlistPlayback) return;
    const activeVerseNum = activeReading?.selectedVerse;
    if (activeVerseNum == null) return;
    const sig = `${activeReading.bibleCode}:${activeReading.bookIndex}:${activeReading.chapter}:${enforceBibleMaxChars}:${maxCharsPerLine}:${splitBibleLongSlides}:${maxLinesPerSlide}:${chapterSlides.length}`;
    if (lastBibleFormatSigRef.current === sig) return;
    lastBibleFormatSigRef.current = sig;

    const targetIdx = chapterEntries.findIndex((e) => e.verse.verse === activeVerseNum);
    if (targetIdx < 0) return;
    const differs =
      liveSlides.length !== chapterSlides.length ||
      liveSlides[0]?.id !== chapterSlides[0]?.id ||
      liveSlides[targetIdx]?.text !== chapterSlides[targetIdx]?.text;
    if (differs) {
      const entry = chapterEntries[targetIdx];
      projectSlides("bible", chapterSlides, targetIdx, {
        songTitle: `${entry.verse.bookName} ${entry.verse.chapter}:${entry.verseLabel}`,
        bibleColor: bibleColorByCode.get(entry.verse.bibleCode) ?? null,
      });
    }
  }, [
    livePayload.source,
    readingReady,
    activeReading?.bibleCode,
    activeReading?.bookIndex,
    activeReading?.chapter,
    activeReading?.selectedVerse,
    chapterEntries,
    chapterSlides,
    enforceBibleMaxChars,
    maxCharsPerLine,
    splitBibleLongSlides,
    maxLinesPerSlide,
    bibleColorByCode,
  ]);

  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(bibleReadings.length / readingPageSize));
    if (readingPage > totalPages) {
      setReadingPage(totalPages);
    }
  }, [bibleReadings.length, readingPage, readingPageSize]);

  const paginatedReadings = bibleReadings.slice(
    (readingPage - 1) * readingPageSize,
    readingPage * readingPageSize
  );

  return (
    <div className="page-shell">
      <PageContainer className="flex-1 min-h-0 flex flex-col gap-5 overflow-hidden">
      <div className="flex-1 min-h-0 grid grid-cols-[clamp(360px,24vw,460px)_minmax(0,1fr)] gap-5 overflow-hidden">
        {/* LEFT ISLAND: Search + Bible/Book/Chapter Selectors + Open Readings List */}
        <Card className="h-full flex flex-col">
          <CardHeader ref={bibleHeaderRef} className="h-[56px] py-0">
            <div ref={bibleHeaderLeftRef} className="flex items-center gap-2 min-w-0">
              <BookOpen className="h-4 w-4 text-primary shrink-0" />
              <CardTitle className="truncate">{t("bible.title")}</CardTitle>
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums shrink-0">
                {bibleReadings.length}/{maxOpenReadings}
              </span>
            </div>
            {bibleHeaderCollapsed ? (
              <div className="flex items-center shrink-0">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <RoundIconButton
                      size="sm"
                      active={selectionMode || searchDrawerOpen || favoritesDrawerOpen}
                      tone="primary"
                      title={t("alertsExtra.moreOptions")}
                      aria-label={t("alertsExtra.moreOptions")}
                    >
                      <MoreVertical className="h-3.5 w-3.5" />
                    </RoundIconButton>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuItem
                      disabled={!canAddMoreReadings}
                      onSelect={handleNewReading}
                    >
                      <Plus className="h-4 w-4 text-primary" />
                      <span>{t("bible.addReading")}</span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() => {
                        setSelectionMode((prev) => {
                          if (prev) setCheckedReadingIds(new Set());
                          return !prev;
                        });
                      }}
                    >
                      <CheckSquare className="h-4 w-4 text-muted-foreground" />
                      <span>
                        {selectionMode
                          ? t("bibleExtra.exitSelection")
                          : t("bibleExtra.selectReadings")}
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setSearchDrawerOpen(true)}>
                      <Search className="h-4 w-4 text-muted-foreground" />
                      <span>{t("bibleExtra.searchVersesTooltip")}</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setFavoritesDrawerOpen(true)}>
                      <Star
                        className={`h-4 w-4 ${
                          favoritesDrawerOpen ? "fill-current text-primary" : "text-muted-foreground"
                        }`}
                      />
                      <span>
                        {t("bibleExtra.favoritesCountTooltip", { count: favorites.length })}
                      </span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 shrink-0">
                <RoundIconButton
                  size="sm"
                  active={selectionMode}
                  tone="primary"
                  onClick={() => {
                    setSelectionMode((prev) => {
                      if (prev) setCheckedReadingIds(new Set());
                      return !prev;
                    });
                  }}
                  title={
                    selectionMode ? t("bibleExtra.exitSelection") : t("bibleExtra.selectReadings")
                  }
                  aria-label={
                    selectionMode ? t("bibleExtra.exitSelection") : t("bibleExtra.selectReadings")
                  }
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                </RoundIconButton>
                <RoundIconButton
                  size="sm"
                  active={searchDrawerOpen}
                  tone="primary"
                  title={t("bibleExtra.searchVersesTooltip")}
                  aria-label={t("bibleExtra.searchVersesTooltip")}
                  onClick={() => setSearchDrawerOpen(true)}
                >
                  <Search className="h-3.5 w-3.5" />
                </RoundIconButton>
                <RoundIconButton
                  size="sm"
                  active={favoritesDrawerOpen}
                  tone="primary"
                  title={t("bibleExtra.favoritesCountTooltip", { count: favorites.length })}
                  aria-label={t("bibleExtra.favoritesCountTooltip", { count: favorites.length })}
                  onClick={() => setFavoritesDrawerOpen(true)}
                >
                  <Star className={`h-3.5 w-3.5 ${favoritesDrawerOpen ? "fill-current" : ""}`} />
                </RoundIconButton>
                <RoundIconButton
                  size="sm"
                  active
                  tone="primary"
                  disabled={!canAddMoreReadings}
                  title={
                    emptyReading
                      ? t("bibleExtra.completeEmptyReadingHint")
                      : canAddMoreReadings
                        ? t("bible.addReading")
                        : t("bibleExtra.maxReadingsTooltip", { max: maxOpenReadings })
                  }
                  aria-label={t("bible.addReading")}
                  onClick={handleNewReading}
                >
                  <Plus className="h-3.5 w-3.5" />
                </RoundIconButton>
              </div>
            )}
          </CardHeader>

          {/* Bible / Book / Chapter Selectors (shadcn Select pill group) */}
          <div className="px-3.5 py-2.5 shrink-0 text-xs">
            <div className="grid grid-cols-[minmax(0,108px)_minmax(0,1fr)_76px] w-full rounded-full border border-input bg-background shadow-sm overflow-hidden divide-x divide-input focus-within:ring-1 focus-within:ring-ring">
              <Select
                value={selectedBibleCode || ""}
                onValueChange={handleSelectBible}
              >
                <SelectTrigger
                  aria-label={t("bibleExtra.bibleVersionAria")}
                  title={
                    activeBible
                      ? `${activeBible.code} — ${activeBible.name}`
                      : t("bibleExtra.bibleVersionAria")
                  }
                  className="h-8 min-w-0 w-full border-0 rounded-none bg-transparent shadow-none pl-2.5 pr-1.5 text-[11px] font-medium gap-1 focus:ring-0"
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                    {activeBible ? (
                      <>
                        {activeBible.color && (
                          <span
                            className="h-2 w-2 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/20"
                            style={{ backgroundColor: activeBible.color }}
                          />
                        )}
                        <span className="font-semibold truncate whitespace-nowrap">
                          {activeBible.code}
                        </span>
                      </>
                    ) : (
                      <span className="text-muted-foreground truncate whitespace-nowrap">
                        {t("bibleExtra.bibleOptionPlaceholder")}
                      </span>
                    )}
                  </div>
                </SelectTrigger>
                <SelectContent>
                  {bibles.map((b) => (
                    <SelectItem key={b.code} value={b.code} className="text-xs">
                      <span className="inline-flex items-center gap-1.5">
                        {b.color && (
                          <span
                            className="h-2 w-2 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/20"
                            style={{ backgroundColor: b.color }}
                          />
                        )}
                        <span className="font-semibold">{b.code}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={selectedBookIndex != null ? String(selectedBookIndex) : ""}
                onValueChange={handleSelectBook}
                disabled={!selectedBibleCode}
              >
                <SelectTrigger
                  aria-label={t("bibleExtra.bookAria")}
                  className="h-8 min-w-0 w-full border-0 rounded-none bg-transparent shadow-none px-2 text-[11px] gap-1 focus:ring-0"
                >
                  <SelectValue placeholder={t("bibleExtra.bookOptionPlaceholder")} />
                </SelectTrigger>
                <SelectContent className="max-h-80">
                  <SelectGroup>
                    <SelectLabel className="text-[10px]">
                      {t("bibleExtra.oldTestament")}
                    </SelectLabel>
                    {books
                      .filter((b) => b.testament === "AT")
                      .map((b) => (
                        <SelectItem key={b.bookIndex} value={String(b.bookIndex)} className="text-xs">
                          {b.name}
                        </SelectItem>
                      ))}
                  </SelectGroup>
                  <SelectSeparator />
                  <SelectGroup>
                    <SelectLabel className="text-[10px]">
                      {t("bibleExtra.newTestament")}
                    </SelectLabel>
                    {books
                      .filter((b) => b.testament === "NT")
                      .map((b) => (
                        <SelectItem key={b.bookIndex} value={String(b.bookIndex)} className="text-xs">
                          {b.name}
                        </SelectItem>
                      ))}
                  </SelectGroup>
                </SelectContent>
              </Select>

              <Select
                value={selectedChapter != null ? String(selectedChapter) : ""}
                onValueChange={handleSelectChapter}
                disabled={!selectedBookIndex || chapterCount === 0}
              >
                <SelectTrigger
                  aria-label={t("bibleExtra.chapterAria")}
                  className="h-8 min-w-0 w-full border-0 rounded-none bg-transparent shadow-none pl-2 pr-2.5 text-[11px] gap-1 focus:ring-0"
                >
                  <SelectValue placeholder={t("bibleExtra.chapterOptionPlaceholder")} />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {Array.from({ length: chapterCount }, (_, i) => i + 1).map((ch) => (
                    <SelectItem key={ch} value={String(ch)} className="text-xs">
                      {t("bibleExtra.chapterShort", { chapter: ch })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Open Readings List */}
          <div ref={bibleReadingsListRef} className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
            {bibleReadings.length === 0 ? (
              <div className="h-full flex items-center justify-center p-3">
                <EmptyState
                  compact
                  icon={<BookOpen className="h-5 w-5" />}
                  title={t("bibleExtra.noOpenReadingsTitle")}
                  description={t("bibleExtra.noOpenReadingsDesc")}
                  action={
                    <Button
                      type="button"
                      size="sm"
                      variant="outlinePrimary"
                      className="h-7 text-[11px]"
                      onClick={handleNewReading}
                    >
                      <Plus className="h-3.5 w-3.5" /> {t("bible.addReading")}
                    </Button>
                  }
                />
              </div>
            ) : (
              paginatedReadings.map((reading, index) => {
                const absoluteIndex = (readingPage - 1) * readingPageSize + index;
                const isActive = reading.id === activeBibleReadingId;
                const isChecked = checkedReadingIds.has(reading.id);
                const complete = isReadingComplete(reading);
                const readingColor = reading.bibleCode
                  ? (bibleColorByCode.get(reading.bibleCode) ?? null)
                  : null;
                const title = complete
                  ? `${reading.bookName} ${reading.chapter}${
                      reading.selectedVerse ? `:${reading.selectedVerse}` : ""
                    }`
                  : reading.label || t("bibleExtra.readingNumber", { number: absoluteIndex + 1 });
                const subtitle = complete
                  ? reading.selectedVerse
                    ? t("bibleExtra.readingSubtitleVerse", {
                        code: reading.bibleCode,
                        verse: reading.selectedVerse,
                      })
                    : t("bibleExtra.readingSubtitleChapter", { code: reading.bibleCode })
                  : t("bibleExtra.noPassageSelected");

                return (
                  <div
                    key={reading.id}
                    data-bible-reading-item="true"
                    role="button"
                    tabIndex={0}
                    aria-selected={isActive}
                    onClick={() => {
                      lastRestoredReadingRef.current = null;
                      setActiveBibleReadingId(reading.id);
                      setSearchResults([]);
                    }}
                    onContextMenu={(e) =>
                      openContextMenu(
                        e,
                        [
                          {
                            label: t("bibleExtra.openReading"),
                            icon: <BookOpen />,
                            onSelect: () => {
                              lastRestoredReadingRef.current = null;
                              setActiveBibleReadingId(reading.id);
                              setSearchResults([]);
                            },
                          },
                          { type: "separator" },
                          {
                            label: t("bibleExtra.closeReadingConfirm"),
                            icon: <X />,
                            destructive: true,
                            onSelect: () => void requestCloseReading(reading),
                          },
                        ],
                        title
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        lastRestoredReadingRef.current = null;
                        setActiveBibleReadingId(reading.id);
                        setSearchResults([]);
                      } else if (e.key === "ArrowDown") {
                        e.preventDefault();
                        const next = e.currentTarget.nextElementSibling as HTMLElement | null;
                        if (next) {
                          next.focus();
                          next.scrollIntoView({ block: "nearest" });
                        }
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        const prev = e.currentTarget.previousElementSibling as HTMLElement | null;
                        if (prev) {
                          prev.focus();
                          prev.scrollIntoView({ block: "nearest" });
                        }
                      }
                    }}
                    className={`rounded-xl px-3 py-2.5 cursor-pointer transition-all flex items-center gap-2.5 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      isActive
                        ? "bg-primary/15 border-primary/35 shadow-sm"
                        : "border-transparent hover:bg-accent/50"
                    }`}
                  >
                    {selectionMode && (
                      <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isChecked}
                          aria-label={t("bibleExtra.selectReadingAria", { title })}
                          onCheckedChange={(checked) => {
                            setCheckedReadingIds((prev) => {
                              const next = new Set(prev);
                              if (checked === true) {
                                next.add(reading.id);
                              } else {
                                next.delete(reading.id);
                              }
                              return next;
                            });
                          }}
                        />
                      </div>
                    )}
                    <div
                      className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 shadow-xs ${
                        readingColor
                          ? "border"
                          : complete
                            ? "bg-primary/15 text-primary"
                            : "bg-muted text-muted-foreground"
                      }`}
                      style={
                        readingColor
                          ? (() => {
                              const fg = getContrastingTextColor(readingColor);
                              return {
                                backgroundColor: readingColor,
                                color: fg,
                                borderColor:
                                  fg === "#0f172a"
                                    ? "rgba(15, 23, 42, 0.16)"
                                    : "rgba(255, 255, 255, 0.14)",
                              };
                            })()
                          : undefined
                      }
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold truncate">{title}</div>
                      <div className="text-[11px] text-muted-foreground truncate">{subtitle}</div>
                    </div>
                    <button
                      type="button"
                      title={t("bibleExtra.closeReadingConfirm")}
                      aria-label={t("bibleExtra.closeReadingAria", { title })}
                      onClick={(e) => {
                        e.stopPropagation();
                        void requestCloseReading(reading);
                      }}
                      className="h-7 w-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Contextual Bulk Action Bar when readings are checked */}
          {checkedReadingIds.size > 0 && (
            <div className="px-3 py-2 border-t border-primary/20 bg-primary/10 flex items-center justify-between gap-2 text-xs shrink-0">
              <span className="font-semibold text-primary tabular-nums truncate min-w-0">
                {checkedReadingIds.size === 1
                  ? t("bibleExtra.bulkSelectedOne")
                  : t("bibleExtra.bulkSelectedMany", { count: checkedReadingIds.size })}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <RoundIconButton
                  size="sm"
                  active
                  tone="destructive"
                  title={t("bibleExtra.bulkCloseBtn")}
                  aria-label={t("bibleExtra.bulkCloseBtn")}
                  onClick={async () => {
                    const selectedReadings = bibleReadings.filter((r) =>
                      checkedReadingIds.has(r.id)
                    );
                    if (selectedReadings.length === 0) return;
                    const count = selectedReadings.length;
                    const anyLive = selectedReadings.some(
                      (r) =>
                        isReadingCurrentlyLive(r) ||
                        (activeReading?.id === r.id && isThisChapterLive)
                    );
                    const ok = await confirmAction({
                      title:
                        count === 1
                          ? t("bibleExtra.bulkCloseTitleOne")
                          : t("bibleExtra.bulkCloseTitleMany", { count }),
                      description: anyLive
                        ? t("bibleExtra.bulkCloseDescLive")
                        : t("bibleExtra.bulkCloseDesc"),
                      confirmLabel: t("bibleExtra.bulkCloseBtn"),
                      cancelLabel: t("bibleExtra.keepViewing"),
                      variant: "destructive",
                    });
                    if (!ok) return;
                    for (const r of selectedReadings) {
                      closeReadingAndClearIfLive(r);
                    }
                    setCheckedReadingIds(new Set());
                    notifySuccess(
                      t("bibleExtra.bulkCloseSuccessTitle"),
                      t("bibleExtra.bulkCloseSuccessDesc", { count })
                    );
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </RoundIconButton>

                <RoundIconButton
                  size="sm"
                  title={t("bibleExtra.clearSelection")}
                  aria-label={t("bibleExtra.clearSelection")}
                  onClick={() => setCheckedReadingIds(new Set())}
                >
                  <X className="h-3.5 w-3.5" />
                </RoundIconButton>
              </div>
            </div>
          )}

          <TablePagination
            totalItems={bibleReadings.length}
            page={readingPage}
            pageSize={readingPageSize}
            onPageChange={setReadingPage}
            compact
          />
        </Card>

        {/* RIGHT AREA: Floating Empty State when reading is empty/none, else Center Visor Local + Right Slides (Verses) */}
        {!showRightWorkspace ? (
          <div className="h-full flex items-center justify-center">
            <EmptyState
              icon={<BookOpen className="h-6 w-6" />}
              title={
                activeReading
                  ? `${activeReading.label || t("bibleExtra.emptyReadingTitle")}`
                  : t("bibleExtra.noActiveReadingTitle")
              }
              description={t("bibleExtra.noActiveReadingDesc")}
              action={
                <Button size="sm" variant="outlinePrimary" onClick={handleNewReading}>
                  <Plus className="h-4 w-4" /> {t("bible.addReading")}
                </Button>
              }
            />
          </div>
        ) : (
          <Card className="h-full min-h-0 min-w-0 flex flex-col overflow-hidden">
            <CardHeader className="relative z-10 h-[56px] py-0 px-4 flex items-center justify-between gap-3 shrink-0">
              {/* Left: Passage Reference, Status Badge & Bible Name */}
              <div className="flex items-center gap-2.5 min-w-0">
                <BookOpen className="h-4 w-4 text-primary shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <CardTitle className="truncate leading-tight">
                      {`${activeReading?.bookName ?? activeBook?.name ?? ""} ${activeReading?.chapter ?? ""}${
                        activeReading?.selectedVerse != null ? `:${activeReading.selectedVerse}` : ""
                      }`.trim()}
                    </CardTitle>
                    <Badge
                      className="shrink-0"
                      variant={
                        !isThisReadingLive
                          ? "secondary"
                          : livePayload.panicMode === "normal"
                            ? "default"
                            : "destructive"
                      }
                    >
                      {!isThisReadingLive
                        ? t("bibleExtra.badgePreview")
                        : livePayload.panicMode === "normal"
                          ? t("bibleExtra.badgeLive")
                          : livePayload.panicMode === "blackout"
                            ? t("bibleExtra.badgeBlackout")
                            : livePayload.panicMode === "clear_text"
                              ? t("bibleExtra.badgeClearText")
                              : t("bibleExtra.badgeScreensaver")}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate leading-tight mt-0.5">
                    {activeBible
                      ? `${activeBible.name} (${activeBible.code})`
                      : activeReading?.bibleCode ?? ""}
                  </p>
                </div>
              </div>

              {/* Far Right: Close X */}
              <div className="flex items-center justify-end gap-1.5 shrink-0">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 text-muted-foreground hover:text-foreground"
                  title={t("bibleExtra.closeReadingConfirm")}
                  onClick={() => void requestCloseActiveReading()}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>

            {/* 2-Column Split Body: Left Local Visor + Right Verses/Styles Tabs */}
            <div className="flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)_clamp(290px,22vw,440px)]">
              {/* LEFT PANE: Clean Local Live Projection Preview + Verse Neighbors */}
              <div className="min-w-0 min-h-0 flex flex-col overflow-y-auto overflow-x-hidden text-xs">
                <LocalVisorStage
                  mode="bible"
                  payload={biblePreviewPayload}
                  scrollRatio={isThisReadingLive ? scrollRatio : 0}
                  onScrollRatioChange={isThisReadingLive ? setScrollRatio : undefined}
                  interactiveScroll={isThisReadingLive}
                  canPrev={activeChapterSlideIdx > 0}
                  canRestart={chapterSlides.length > 0}
                  canNext={
                    chapterSlides.length > 0 &&
                    (activeChapterSlideIdx < 0 || activeChapterSlideIdx < chapterSlides.length - 1)
                  }
                  onPrev={() => {
                    if (activeChapterSlideIdx > 0) {
                      handleProjectChapterSlide(activeChapterSlideIdx - 1);
                    }
                  }}
                  onRestart={() => {
                    if (chapterSlides.length > 0) handleProjectChapterSlide(0);
                  }}
                  onNext={() => {
                    if (chapterSlides.length === 0) return;
                    if (activeChapterSlideIdx < 0) {
                      handleProjectChapterSlide(0);
                    } else if (activeChapterSlideIdx < chapterSlides.length - 1) {
                      handleProjectChapterSlide(activeChapterSlideIdx + 1);
                    }
                  }}
                  copyText={
                    activeEntry
                      ? `${activeEntry.verse.bookName} ${activeEntry.verse.chapter}:${activeEntry.verseLabel} — ${activeEntry.slide.text}`
                      : null
                  }
                  isFavorite={Boolean(
                    activeSelectedVerseObj && findFavoriteForVerse(activeSelectedVerseObj)
                  )}
                  canFavorite={Boolean(activeSelectedVerseObj)}
                  onToggleFavorite={() => {
                    if (activeSelectedVerseObj) void handleToggleFavorite(activeSelectedVerseObj);
                  }}
                  counterLabel={
                    activeChapterSlideIdx >= 0 && chapterSlides.length > 0
                      ? `${activeChapterSlideIdx + 1}/${chapterSlides.length}`
                      : undefined
                  }
                />

                {(() => {
                  const prevEntry =
                    activeChapterSlideIdx > 0
                      ? chapterEntries[activeChapterSlideIdx - 1] ?? null
                      : null;
                  const nextEntry =
                    chapterEntries.length === 0
                      ? null
                      : activeChapterSlideIdx < 0
                        ? chapterEntries[0] ?? null
                        : activeChapterSlideIdx + 1 < chapterEntries.length
                          ? chapterEntries[activeChapterSlideIdx + 1] ?? null
                          : null;
                  return (
                    <SlideNeighborsStrip
                      prev={
                        prevEntry
                          ? {
                              badge: `v.${prevEntry.verseLabel}`,
                              text: prevEntry.slide.text,
                            }
                          : null
                      }
                      next={
                        nextEntry
                          ? {
                              badge: `v.${nextEntry.verseLabel}`,
                              text: nextEntry.slide.text,
                            }
                          : null
                      }
                      onPrev={() => {
                        if (activeChapterSlideIdx > 0) {
                          handleProjectChapterSlide(activeChapterSlideIdx - 1);
                        }
                      }}
                      onNext={() => {
                        if (chapterSlides.length === 0) return;
                        if (activeChapterSlideIdx < 0) {
                          handleProjectChapterSlide(0);
                        } else if (activeChapterSlideIdx < chapterSlides.length - 1) {
                          handleProjectChapterSlide(activeChapterSlideIdx + 1);
                        }
                      }}
                    />
                  );
                })()}

                {activeBible && (
                  <div className="px-3.5 pb-3 shrink-0">
                    <div className="rounded-xl border border-border/70 bg-muted/30 px-3 py-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <BookOpen className="h-3.5 w-3.5 text-primary shrink-0" />
                          <span className="text-[11px] font-semibold text-foreground truncate">
                            {t("bibleExtra.bibleInfoTitle")}
                          </span>
                          <span className="text-[11px] text-muted-foreground shrink-0">·</span>
                          <span className="text-[11px] font-medium text-foreground/90 truncate">
                            {activeBible.name}
                          </span>
                        </div>
                        {activeBible.isPublicDomain && (
                          <Badge className="shrink-0">{t("common.publicDomain")}</Badge>
                        )}
                      </div>
                      {activeBible.attribution && (
                        <p className="text-[11px] text-muted-foreground leading-snug">
                          {activeBible.attribution}
                        </p>
                      )}
                      {activeBible.copyrightNotice && (
                        <p className="text-[11px] text-muted-foreground leading-snug">
                          {activeBible.copyrightNotice}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

            {/* RIGHT PANE: Floating flat rounded container with Verses | Styles tabs */}
            <div className="relative z-10 min-h-0 m-2.5 ml-0 rounded-2xl flex flex-col overflow-hidden surface-side-pane">
                <SidePaneTabBar
                  tabs={[
                    {
                      id: "verses",
                      label: t("bible.verses"),
                      icon: <Layers className="h-3.5 w-3.5 shrink-0" />,
                      badge: readingReady ? chapterEntries.length : null,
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
                      <StyleTabActions context="bible" target={styleTarget} />
                    ) : readingReady &&
                      (chapterSectionHeadings.length > 0 || chapterEntries.length > 0) ? (
                      <>
                        {/* Wide screens: show section headings + locate inline */}
                        <div className="hidden min-[1600px]:flex items-center gap-1">
                          {chapterSectionHeadings.length > 0 && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <RoundIconButton
                                  size="sm"
                                  title={t("bibleExtra.jumpToSectionTitle")}
                                  aria-label={t("bibleExtra.jumpToSectionTitle")}
                                >
                                  <Heading className="h-3.5 w-3.5" />
                                </RoundIconButton>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-72 max-h-72 overflow-y-auto">
                                <div className="px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground">
                                  {t("bibleExtra.sectionTitlesMenuTitle")}
                                </div>
                                <DropdownMenuSeparator />
                                {chapterSectionHeadings.map((heading) => {
                                  const isActiveSection =
                                    activeChapterSlideIdx >= 0 &&
                                    chapterEntries[activeChapterSlideIdx]?.verse.sectionTitle?.trim() ===
                                      heading.title;
                                  return (
                                    <DropdownMenuItem
                                      key={`${heading.slideIdx}-${heading.title}`}
                                      onSelect={() => {
                                        handleProjectChapterSlide(heading.slideIdx);
                                        window.requestAnimationFrame(() => {
                                          scrollSlideIntoViewWithLookahead(
                                            "data-bible-slide-idx",
                                            heading.slideIdx,
                                            "center"
                                          );
                                        });
                                      }}
                                      className={`flex items-center gap-2 text-xs cursor-pointer ${
                                        isActiveSection ? "bg-primary/10 text-primary font-semibold" : ""
                                      }`}
                                    >
                                      <span className="inline-flex items-center justify-center min-w-[24px] h-5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 px-1.5 text-[10px] font-mono font-semibold tabular-nums shrink-0">
                                        v.{heading.verseNumber}
                                      </span>
                                      <span className="truncate">{heading.title}</span>
                                    </DropdownMenuItem>
                                  );
                                })}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                          {chapterEntries.length > 0 && (
                            <RoundIconButton
                              size="sm"
                              title={t("bibleExtra.goToCurrentVerse")}
                              aria-label={t("bibleExtra.goToCurrentVerse")}
                              onClick={() => {
                                if (activeChapterSlideIdx >= 0) {
                                  scrollToActiveBibleVerse("center");
                                } else {
                                  window.requestAnimationFrame(() => {
                                    scrollSlideIntoViewWithLookahead("data-bible-slide-idx", 0, "center");
                                  });
                                }
                              }}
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
                                title={t("bibleExtra.jumpToSectionTitle")}
                                aria-label={t("bibleExtra.jumpToSectionTitle")}
                              >
                                <MoreVertical className="h-3.5 w-3.5" />
                              </RoundIconButton>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-64 max-h-72 overflow-y-auto">
                              {chapterEntries.length > 0 && (
                                <DropdownMenuItem
                                  onSelect={() => {
                                    if (activeChapterSlideIdx >= 0) {
                                      scrollToActiveBibleVerse("center");
                                    } else {
                                      window.requestAnimationFrame(() => {
                                        scrollSlideIntoViewWithLookahead("data-bible-slide-idx", 0, "center");
                                      });
                                    }
                                  }}
                                >
                                  <LocateFixed className="h-3.5 w-3.5 text-primary" />
                                  <span>{t("bibleExtra.goToCurrentVerse")}</span>
                                </DropdownMenuItem>
                              )}
                              {chapterSectionHeadings.length > 0 && (
                                <>
                                  {chapterEntries.length > 0 && <DropdownMenuSeparator />}
                                  <div className="px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                                    {t("bibleExtra.sectionTitlesMenuTitle")}
                                  </div>
                                  {chapterSectionHeadings.map((heading) => {
                                    const isActiveSection =
                                      activeChapterSlideIdx >= 0 &&
                                      chapterEntries[activeChapterSlideIdx]?.verse.sectionTitle?.trim() ===
                                        heading.title;
                                    return (
                                      <DropdownMenuItem
                                        key={`compact-${heading.slideIdx}-${heading.title}`}
                                        onSelect={() => {
                                          handleProjectChapterSlide(heading.slideIdx);
                                          window.requestAnimationFrame(() => {
                                            scrollSlideIntoViewWithLookahead(
                                              "data-bible-slide-idx",
                                              heading.slideIdx,
                                              "center"
                                            );
                                          });
                                        }}
                                        className={`flex items-center gap-2 text-xs cursor-pointer ${
                                          isActiveSection ? "bg-primary/10 text-primary font-semibold" : ""
                                        }`}
                                      >
                                        <span className="inline-flex items-center justify-center min-w-[24px] h-5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 px-1.5 text-[10px] font-mono font-semibold tabular-nums shrink-0">
                                          v.{heading.verseNumber}
                                        </span>
                                        <span className="truncate">{heading.title}</span>
                                      </DropdownMenuItem>
                                    );
                                  })}
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </>
                    ) : null
                  }
                />

                {rightPaneTab === "styles" ? (
                  <ProjectionStyleControls
                    context="bible"
                    target={styleTarget}
                    onTargetChange={setStyleTarget}
                  />
                ) : (
                <>
                <div className="flex-1 min-h-0 overflow-y-auto px-3.5 pt-2.5 pb-3 space-y-2">
                {chapterEntries.map((entry, slideIdx) => {
                    const v = entry.verse;
                    const selected = slideIdx === activeChapterSlideIdx;
                    const isFavorite = Boolean(findFavoriteForVerse(v));
                    return (
                      <React.Fragment key={entry.slide.id}>
                        {entry.showSectionBanner && v.sectionTitle && (
                          <div className="px-2 pt-1.5 pb-0.5 text-[11px] font-bold text-amber-500 tracking-wide">
                            {v.sectionTitle}
                          </div>
                        )}
                        <div
                          data-bible-slide-idx={slideIdx}
                          data-bible-verse={`${v.bookIndex}-${v.chapter}-${v.verse}`}
                          role="button"
                          tabIndex={0}
                          aria-selected={selected}
                          onClick={() => handleProjectChapterSlide(slideIdx)}
                          onContextMenu={(e) =>
                            openContextMenu(
                              e,
                              [
                                {
                                  label: t("bibleExtra.projectVerse"),
                                  icon: <Play />,
                                  onSelect: () => handleProjectChapterSlide(slideIdx),
                                },
                                {
                                  label: isFavorite
                                    ? t("bibleExtra.removeFromFavorites")
                                    : t("bibleExtra.addToFavorites"),
                                  icon: (
                                    <Star
                                      className={
                                        isFavorite ? "fill-amber-400 text-amber-400" : ""
                                      }
                                    />
                                  ),
                                  onSelect: () => void handleToggleFavorite(v),
                                },
                                { type: "separator" },
                                {
                                  label: t("bibleExtra.copyVerse"),
                                  icon: <Copy />,
                                  onSelect: async () => {
                                    try {
                                      const refLabel = `${entry.slide.title || ""} (${v.bibleCode})`.trim();
                                      await navigator.clipboard.writeText(`${refLabel}\n${v.text}`);
                                      notifySuccess(t("bibleExtra.verseCopied"), refLabel);
                                    } catch {
                                      // ignore
                                    }
                                  },
                                },
                              ],
                              entry.slide.title ||
                                t("bibleExtra.verseFallbackTitle", { verse: entry.verseLabel })
                            )
                          }
                          onKeyDown={(e) => {
                            if (e.target !== e.currentTarget) return;
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleProjectChapterSlide(slideIdx);
                            } else if (e.key === "ArrowDown") {
                              e.preventDefault();
                              (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
                            } else if (e.key === "ArrowUp") {
                              e.preventDefault();
                              (e.currentTarget.previousElementSibling as HTMLElement | null)?.focus();
                            }
                          }}
                          className={`rounded-xl border p-3 cursor-pointer transition-all flex items-start gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            selected
                              ? "border-primary bg-primary/15 dark:bg-primary/20 ring-1 ring-primary/40 shadow-sm"
                              : "border-border/80 bg-background/60 hover:border-primary/50 hover:bg-accent/40"
                          }`}
                        >
                          <span className="text-xs font-bold text-primary tabular-nums min-w-[26px] pt-0.5">
                            {entry.verseLabel}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs leading-relaxed whitespace-pre-line">
                              {entry.slide.text}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleFavorite(v);
                            }}
                            className={`p-1 shrink-0 transition-colors ${
                              isFavorite
                                ? "text-amber-400 hover:text-amber-500"
                                : "text-muted-foreground hover:text-amber-400"
                            }`}
                            title={
                              isFavorite
                                ? t("bibleExtra.removeFromFavorites")
                                : t("bibleExtra.saveFavorite")
                            }
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${
                                isFavorite ? "fill-amber-400 text-amber-400" : ""
                              }`}
                            />
                          </button>
                        </div>
                      </React.Fragment>
                    );
                })}
                </div>
                {/* Verses Footer: Project to External Display / Stop Projecting */}
                <div className="p-3 pt-2 shrink-0">
                  {(() => {
                    const isProjectingExternal = projectorOpen && isThisReadingLive;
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
                        disabled={!isProjectingExternal && chapterEntries.length === 0}
                        onClick={() => {
                          if (isProjectingExternal) {
                            useProjectionStore.getState().clearScreen();
                          } else {
                            handleProjectChapterSlide(
                              activeChapterSlideIdx >= 0 ? activeChapterSlideIdx : 0
                            );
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

      {/* LEFT-SIDE DRAWER: Resultados de Búsqueda Bíblica */}
      <Sheet open={searchDrawerOpen} onOpenChange={setSearchDrawerOpen}>
        <SheetContent side="left" className="sm:max-w-lg">
          <SheetHeader className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                <Search className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <SheetTitle className="flex items-center gap-2">
                  <span>{t("bibleExtra.searchResultsTitle")}</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                    {searchResults.length}
                  </span>
                </SheetTitle>
                <SheetDescription className="mt-1">
                  {activeSearchBible
                    ? `${activeSearchBible.name} (${activeSearchBible.code})`
                    : t("bible.title")}{" "}
                  ·{" "}
                  {t("bibleExtra.openReadingsCount", {
                    current: bibleReadings.length,
                    max: maxOpenReadings,
                  })}
                </SheetDescription>
              </div>
            </div>

            <form onSubmit={handleSearch} className="flex items-center w-full">
              {bibles.length > 0 && (
                <Select
                  value={effectiveSearchBibleCode}
                  onValueChange={(code) => {
                    setSearchBibleCode(code);
                    if (searchQuery.trim()) {
                      void runBibleSearch(code, searchQuery);
                    }
                  }}
                >
                  <SelectTrigger
                    className="h-8 w-auto min-w-[72px] max-w-[96px] shrink-0 rounded-l-full rounded-r-none border-r-0 text-[11px] font-semibold px-2.5 gap-1 focus:z-10"
                    title={t("bibleExtra.searchBibleSelectTitle")}
                  >
                    <span className="truncate">{effectiveSearchBibleCode || t("bible.title")}</span>
                  </SelectTrigger>
                  <SelectContent>
                    {bibles.map((b) => (
                      <SelectItem key={b.code} value={b.code} className="text-xs">
                        {b.code} — {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Input
                ref={bibleSearchInputRef}
                autoFocus
                leftIcon={<BookOpenText />}
                rightAddon={
                  <Button
                    type="submit"
                    size="icon"
                    variant="ghost"
                    title={t("common.search")}
                    aria-label={t("common.search")}
                    className="h-7 w-7 rounded-full shrink-0 mr-0.5 text-muted-foreground hover:text-foreground"
                  >
                    <Search className="h-3.5 w-3.5" />
                  </Button>
                }
                groupClassName={`flex-1 min-w-0 ${
                  bibles.length > 0 ? "rounded-l-none rounded-r-full" : "rounded-full"
                }`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
                  const items = bibleSearchListRef.current?.querySelectorAll<HTMLElement>(
                    '[data-bible-search-item="true"]'
                  );
                  if (!items || items.length === 0) return;
                  e.preventDefault();
                  const targetEl = e.key === "ArrowDown" ? items[0] : items[items.length - 1];
                  targetEl.focus();
                  targetEl.scrollIntoView({ block: "nearest" });
                }}
                placeholder={t("bible.searchPlaceholder")}
              />
            </form>
          </SheetHeader>

          <SheetBody ref={bibleSearchListRef} className="space-y-2.5">
            {isSearching ? (
              <div className="py-12 text-center text-xs text-muted-foreground">
                {t("bibleExtra.searchingVerses")}
              </div>
            ) : searchResults.length === 0 ? (
              <EmptyState
                compact
                icon={<Search className="h-5 w-5" />}
                title={
                  lastSearchedQuery
                    ? t("bibleExtra.noResultsForQuery", { query: lastSearchedQuery })
                    : t("bibleExtra.typeToSearchTitle")
                }
                description={t("bibleExtra.searchHelpDesc")}
              />
            ) : (
              searchResults.map((v) => {
                const isFav = Boolean(findFavoriteForVerse(v));
                return (
                  <div
                    key={`${v.bibleCode}-${v.bookIndex}-${v.chapter}-${v.verse}`}
                    data-bible-search-item="true"
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openSearchVerseInCurrentReading(v);
                      } else if (e.key === "ArrowDown") {
                        e.preventDefault();
                        const next = e.currentTarget.nextElementSibling as HTMLElement | null;
                        if (next) {
                          next.focus();
                          next.scrollIntoView({ block: "nearest" });
                        }
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        const prev = e.currentTarget.previousElementSibling as HTMLElement | null;
                        if (prev) {
                          prev.focus();
                          prev.scrollIntoView({ block: "nearest" });
                        } else {
                          bibleSearchInputRef.current?.focus();
                        }
                      }
                    }}
                    className="rounded-xl border bg-background/70 p-3.5 space-y-2.5 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-primary">
                            {v.bookName} {v.chapter}:{v.verse}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {v.bibleCode}
                          </Badge>
                        </div>
                        {v.sectionTitle && (
                          <div className="text-[10.5px] font-semibold text-amber-500 mt-0.5">
                            {v.sectionTitle}
                          </div>
                        )}
                        <p className="text-xs text-foreground/90 mt-1 leading-relaxed">
                          {v.text}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleToggleFavorite(v)}
                        className={`p-1 shrink-0 transition-colors ${
                          isFav
                            ? "text-amber-400 hover:text-amber-500"
                            : "text-muted-foreground hover:text-amber-400"
                        }`}
                        title={
                          isFav ? t("bibleExtra.removeFromFavorites") : t("bibleExtra.saveFavorite")
                        }
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            isFav ? "fill-amber-400 text-amber-400" : ""
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 pt-1 border-t border-border/50">
                      <Button
                        size="sm"
                        variant="outlinePrimary"
                        className="h-7 flex-1 text-[11px]"
                        onClick={() => openSearchVerseInCurrentReading(v)}
                      >
                        <BookOpen className="h-3 w-3" />
                        {activeReading
                          ? t("bibleExtra.openInCurrentReading")
                          : t("bibleExtra.openReading")}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-7 flex-1 text-[11px]"
                        disabled={!canAddMoreReadings}
                        title={
                          canAddMoreReadings
                            ? t("bibleExtra.openInNewReadingTitle")
                            : t("bibleExtra.maxReadingsTooltip", { max: maxOpenReadings })
                        }
                        onClick={() => openSearchVerseInNewReading(v)}
                      >
                        <ExternalLink className="h-3 w-3" /> {t("bible.addReading")}
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </SheetBody>

          <SheetFooter>
            <Button variant="outline" size="sm" onClick={() => setSearchDrawerOpen(false)}>
              {t("common.close")}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* LEFT-SIDE DRAWER: Versículos Favoritos */}
      <Sheet open={favoritesDrawerOpen} onOpenChange={setFavoritesDrawerOpen}>
        <SheetContent side="left" className="sm:max-w-md">
          <SheetHeader>
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                <Star className="h-4 w-4 fill-current" />
              </div>
              <div className="min-w-0">
                <SheetTitle className="flex items-center gap-2">
                  <span>{t("bibleExtra.favoriteVersesTitle")}</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                    {favorites.length}
                  </span>
                </SheetTitle>
                <SheetDescription className="mt-1">
                  {t("bibleExtra.openReadingsAllowed", {
                    current: bibleReadings.length,
                    max: maxOpenReadings,
                  })}
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <SheetBody className="space-y-2.5">
            {favorites.length === 0 ? (
              <EmptyState
                compact
                icon={<Star className="h-5 w-5" />}
                title={t("bibleExtra.noFavoritesTitle")}
                description={t("bibleExtra.noFavoritesDesc")}
              />
            ) : (
              favorites.map((fav) => (
                <div
                  key={fav.uuid}
                  className="rounded-xl border bg-background/70 p-3.5 space-y-2.5 hover:border-primary/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-primary">
                          {fav.bookName} {fav.chapter}:{fav.verse}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {fav.bibleCode}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        {fav.excerpt}
                      </p>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                      title={t("bibleExtra.deleteFromFavorites")}
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: t("bibleExtra.deleteFavoriteTitle"),
                          description: t("bibleExtra.deleteFavoriteDesc", {
                            ref: `${fav.bookName} ${fav.chapter}:${fav.verse}`,
                          }),
                          confirmLabel: t("common.delete"),
                          variant: "destructive",
                        });
                        if (!ok) return;
                        try {
                          await api.removeBibleFavorite(fav.uuid);
                          setFavorites((prev) => prev.filter((f) => f.uuid !== fav.uuid));
                          notifySuccess(
                            t("bibleExtra.favoriteDeleted"),
                            `${fav.bookName} ${fav.chapter}:${fav.verse}`
                          );
                        } catch (err) {
                          showErrorDialog(t("bibleExtra.favoriteDeleteError"), err);
                        }
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="flex items-center gap-1.5 pt-1 border-t border-border/50">
                    <Button
                      size="sm"
                      variant="outlinePrimary"
                      className="h-7 flex-1 text-[11px]"
                      onClick={() => openFavoriteInCurrentReading(fav)}
                    >
                      <BookOpen className="h-3 w-3" />
                      {activeReading
                        ? t("bibleExtra.openInCurrentReading")
                        : t("bibleExtra.openReading")}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-7 flex-1 text-[11px]"
                      disabled={!canAddMoreReadings}
                      title={
                        canAddMoreReadings
                          ? t("bibleExtra.openInNewReadingTitle")
                          : t("bibleExtra.maxReadingsTooltip", { max: maxOpenReadings })
                      }
                      onClick={() => openFavoriteInNewReading(fav)}
                    >
                      <ExternalLink className="h-3 w-3" /> {t("bible.addReading")}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </SheetBody>

          <SheetFooter>
            <Button variant="outline" size="sm" onClick={() => setFavoritesDrawerOpen(false)}>
              {t("common.close")}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      </PageContainer>
    </div>
  );
};
