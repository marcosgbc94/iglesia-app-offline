import React, { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, BookOpenText, Copy, ExternalLink, Heading, Layers, LocateFixed, Play, Plus, Search, Star, Trash2, X } from "lucide-react";
import { api } from "@/lib/tauriApi";
import { scrollSlideIntoViewWithLookahead } from "@/lib/scrollFade";
import { useT } from "@/i18n";
import { applySlideLineFormatting, buildBibleVerseSlides } from "@/lib/slides";
import { resolveModuleStyle } from "@/lib/visorStyles";
import { useAppStore, type OpenBibleReading } from "@/stores/useAppStore";
import { useProjectionStore, useLiveProjectionPayload } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { LocalVisorStage } from "@/features/projector/LocalVisorStage";
import { ProjectionStyleControls } from "@/features/projector/ProjectionStyleControls";
import { Button, RoundIconButton } from "@/components/ui/button";
import { AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge, Input } from "@/components/ui/primitives";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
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
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { TablePagination } from "@/components/ui/table-pagination";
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
  const [searchBibleCode, setSearchBibleCode] = useState("");
  const [searchResults, setSearchResults] = useState<BibleVerse[]>([]);
  const [searchDrawerOpen, setSearchDrawerOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [lastSearchedQuery, setLastSearchedQuery] = useState("");
  const [searchLimit, setSearchLimit] = useState<number>(50);
  const [favoritesDrawerOpen, setFavoritesDrawerOpen] = useState(false);
  const [maxOpenReadings, setMaxOpenReadings] = useState<number>(8);
  const [readingPage, setReadingPage] = useState(1);
  const readingPageSize = 10;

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

  const isThisChapterLive =
    livePayload.source === "bible" &&
    chapterSlides.length > 0 &&
    liveSlides.length === chapterSlides.length &&
    liveSlides[0]?.id === chapterSlides[0]?.id;

  const activeChapterSlideIdx = useMemo(() => {
    if (isThisChapterLive) {
      return Math.max(0, Math.min(livePayload.slideIndex, chapterEntries.length - 1));
    }
    if (activeReading?.selectedVerse != null) {
      return chapterEntries.findIndex((e) => e.verse.verse === activeReading.selectedVerse);
    }
    return -1;
  }, [isThisChapterLive, livePayload.slideIndex, chapterEntries, activeReading?.selectedVerse]);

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
    const entry = chapterEntries[targetIdx];
    projectSlides("bible", chapterSlides, targetIdx, {
      songTitle: `${entry.verse.bookName} ${entry.verse.chapter}:${entry.verseLabel}`,
    });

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

  const readingReady = isReadingComplete(activeReading);
  const showRightWorkspace = readingReady;

  const activeSelectedVerseObj = activeEntry?.verse ?? null;
  const isThisReadingLive = isThisChapterLive;

  const biblePreviewPayload = useMemo(() => {
    if (isThisChapterLive) return livePayload;
    if (activeChapterSlideIdx >= 0 && chapterSlides[activeChapterSlideIdx]) {
      const entry = chapterEntries[activeChapterSlideIdx];
      return {
        ...livePayload,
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
  ]);

  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(bibleReadings.length / readingPageSize));
    if (readingPage > totalPages) {
      setReadingPage(totalPages);
    }
  }, [bibleReadings.length, readingPage]);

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
          <CardHeader className="h-[56px] py-0">
            <div className="flex items-center gap-2 min-w-0">
              <BookOpen className="h-4 w-4 text-primary shrink-0" />
              <CardTitle className="truncate">{t("bible.title")}</CardTitle>
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                {bibleReadings.length}/{maxOpenReadings}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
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
          </CardHeader>

          {/* Bible / Book / Chapter Selectors */}
          <div className="px-3.5 py-2.5 shrink-0 text-xs">
            <div className="grid grid-cols-[minmax(0,92px)_minmax(0,1fr)_76px] w-full rounded-full border border-input bg-background shadow-sm overflow-hidden divide-x divide-input focus-within:ring-1 focus-within:ring-ring">
              <select
                aria-label={t("bibleExtra.bibleVersionAria")}
                title={activeBible?.name ?? t("bibleExtra.bibleVersionAria")}
                className="h-8 min-w-0 w-full bg-transparent pl-3 pr-1.5 text-[11px] font-medium truncate focus:outline-none"
                value={selectedBibleCode}
                onChange={(e) => handleSelectBible(e.target.value)}
              >
                {bibles.length !== 1 && (
                  <option value="">{t("bibleExtra.bibleOptionPlaceholder")}</option>
                )}
                {bibles.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.code}
                  </option>
                ))}
              </select>

              <select
                aria-label={t("bibleExtra.bookAria")}
                disabled={!selectedBibleCode}
                className="h-8 min-w-0 w-full bg-transparent px-2 text-[11px] truncate focus:outline-none disabled:opacity-50"
                value={selectedBookIndex ?? ""}
                onChange={(e) => handleSelectBook(e.target.value)}
              >
                <option value="">{t("bibleExtra.bookOptionPlaceholder")}</option>
                <optgroup label={t("bibleExtra.oldTestament")}>
                  {books
                    .filter((b) => b.testament === "AT")
                    .map((b) => (
                      <option key={b.bookIndex} value={b.bookIndex}>
                        {b.name}
                      </option>
                    ))}
                </optgroup>
                <optgroup label={t("bibleExtra.newTestament")}>
                  {books
                    .filter((b) => b.testament === "NT")
                    .map((b) => (
                      <option key={b.bookIndex} value={b.bookIndex}>
                        {b.name}
                      </option>
                    ))}
                </optgroup>
              </select>

              <select
                aria-label={t("bibleExtra.chapterAria")}
                disabled={!selectedBookIndex || chapterCount === 0}
                className="h-8 min-w-0 w-full bg-transparent pl-2 pr-2.5 text-[11px] truncate focus:outline-none disabled:opacity-50"
                value={selectedChapter ?? ""}
                onChange={(e) => handleSelectChapter(e.target.value)}
              >
                <option value="">{t("bibleExtra.chapterOptionPlaceholder")}</option>
                {Array.from({ length: chapterCount }, (_, i) => i + 1).map((ch) => (
                  <option key={ch} value={ch}>
                    {t("bibleExtra.chapterShort", { chapter: ch })}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Open Readings List */}
          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
            {bibleReadings.length === 0 ? (
              <EmptyState
                compact
                icon={<BookOpen className="h-5 w-5" />}
                title={t("bibleExtra.noOpenReadingsTitle")}
                description={t("bibleExtra.noOpenReadingsDesc")}
              />
            ) : (
              paginatedReadings.map((reading, index) => {
                const absoluteIndex = (readingPage - 1) * readingPageSize + index;
                const isActive = reading.id === activeBibleReadingId;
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
                        (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        (e.currentTarget.previousElementSibling as HTMLElement | null)?.focus();
                      }
                    }}
                    className={`rounded-xl px-3 py-2.5 cursor-pointer transition-all flex items-center gap-2.5 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      isActive
                        ? "bg-primary/15 border-primary/35 shadow-sm"
                        : "border-transparent hover:bg-accent/50"
                    }`}
                  >
                    <div
                      className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${
                        readingColor
                          ? ""
                          : complete
                            ? "bg-primary/15 text-primary"
                            : "bg-muted text-muted-foreground"
                      }`}
                      style={
                        readingColor
                          ? {
                              backgroundColor: `${readingColor}22`,
                              color: readingColor,
                            }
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
            />
          </div>
        ) : (
          <Card className="h-full min-h-0 min-w-0 grid grid-cols-[minmax(0,1fr)_clamp(290px,22vw,440px)] overflow-hidden">
            <div className="min-w-0 min-h-0 flex flex-col overflow-hidden">
            <CardHeader className="h-[56px] py-0">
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
              <div className="flex items-center gap-1.5 shrink-0">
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

              {/* LEFT PANE: Local Live Projection Preview + Bible Projection Controls */}
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden text-xs">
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

                <div className="p-3.5">
                  <ProjectionStyleControls
                    context="bible"
                    extraItems={
                      activeBible ? (
                        <AccordionItem value="bible_info">
                          <AccordionTrigger>
                            <BookOpen className="h-3.5 w-3.5 text-primary" />
                            <span>{t("bibleExtra.bibleInfoTitle")}</span>
                          </AccordionTrigger>
                          <AccordionContent className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold truncate">{activeBible.name}</span>
                              {activeBible.isPublicDomain && <Badge>{t("common.publicDomain")}</Badge>}
                            </div>
                            {activeBible.attribution && (
                              <p className="text-[11px] text-muted-foreground">
                                {activeBible.attribution}
                              </p>
                            )}
                            {activeBible.copyrightNotice && (
                              <p className="text-[11px] text-muted-foreground">
                                {activeBible.copyrightNotice}
                              </p>
                            )}
                          </AccordionContent>
                        </AccordionItem>
                      ) : undefined
                    }
                  />
                </div>
              </div>
            </div>

            {/* RIGHT PANE: Full-height contrasting side pane */}
            <div className="h-full min-h-0 flex flex-col overflow-hidden surface-side-pane">
                <div className="h-[56px] px-3.5 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <Layers className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="text-xs font-semibold truncate">{t("bible.verses")}</span>
                    {readingReady && (
                      <span className="inline-flex items-center justify-center min-w-[20px] h-5 rounded-full bg-foreground/[0.08] px-2 text-[11px] font-medium text-muted-foreground tabular-nums shrink-0">
                        {chapterEntries.length}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {readingReady && chapterSectionHeadings.length > 0 && (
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
                    {readingReady && chapterEntries.length > 0 && (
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
                </div>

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
                placeholder={t("bible.searchPlaceholder")}
              />
            </form>
          </SheetHeader>

          <SheetBody className="space-y-2.5">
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
                    className="rounded-xl border bg-background/70 p-3.5 space-y-2.5 hover:border-primary/40 transition-colors"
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
