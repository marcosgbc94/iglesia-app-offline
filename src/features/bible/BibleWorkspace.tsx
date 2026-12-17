import React, { useEffect, useRef, useState } from "react";
import { BookOpen, BookOpenText, ExternalLink, Layers, Plus, Search, Sparkles, Star, Trash2, X } from "lucide-react";
import { api } from "@/lib/tauriApi";
import { buildBibleVerseSlides } from "@/lib/slides";
import { useAppStore, type OpenBibleReading } from "@/stores/useAppStore";
import { useProjectionStore, useLiveProjectionPayload } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { ProjectionCanvas } from "@/features/projector/ProjectionCanvas";
import { Button } from "@/components/ui/button";
import { Badge, Input } from "@/components/ui/primitives";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { InputGroupAddon } from "@/components/ui/input-group";
import { ShortcutKbd } from "@/components/ui/kbd";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { EmptyState } from "@/components/ui/empty-state";
import { TablePagination } from "@/components/ui/table-pagination";
import type { BibleBook, BibleFavorite, BibleVerse, BibleVersion } from "@/types/models";

function isReadingComplete(r: OpenBibleReading | null): r is OpenBibleReading & {
  bibleCode: string;
  bookIndex: number;
  bookName: string;
  chapter: number;
} {
  return Boolean(r && r.bibleCode && r.bookIndex != null && r.chapter != null);
}

export const BibleWorkspace: React.FC = () => {
  const focusSearchShortcut = useShortcutsStore((s) => s.shortcuts.focus_search);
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
    preferences,
    scrollRatio,
    projectSlides,
    setPreferences,
    setScrollRatio,
  } = useProjectionStore();
  const livePayload = useLiveProjectionPayload();

  const [bibles, setBibles] = useState<BibleVersion[]>([]);
  const [books, setBooks] = useState<BibleBook[]>([]);
  const [verses, setVerses] = useState<BibleVerse[]>([]);
  const [favorites, setFavorites] = useState<BibleFavorite[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<BibleVerse[]>([]);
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

  // Load available Bibles, favorites, and max readings parameter (refresh when returning to Bible tab)
  useEffect(() => {
    if (activeTab !== "bible" && bibles.length > 0) return;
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
      })
      .catch(() => {});
  }, [activeTab]);

  // If there is only one Bible installed, keep it auto-selected on empty active readings
  useEffect(() => {
    if (bibles.length === 1) {
      if (!activeReading && !draftBibleCode) {
        setDraftBibleCode(bibles[0].code);
      } else if (activeReading && !activeReading.bibleCode) {
        updateBibleReading(activeReading.id, { bibleCode: bibles[0].code });
      }
    }
  }, [bibles, activeReading?.id, activeReading?.bibleCode, draftBibleCode]);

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

  // When switching back to a reading that already had an open verse, restore it in Visor Local & scroll to it
  useEffect(() => {
    if (!isReadingComplete(activeReading) || activeReading.selectedVerse == null) return;
    const restoreKey = `${activeReading.id}:${activeReading.bibleCode}:${activeReading.bookIndex}:${activeReading.chapter}:${activeReading.selectedVerse}`;
    if (lastRestoredReadingRef.current === restoreKey) return;

    const targetVerse = verses.find(
      (v) =>
        v.bibleCode === activeReading.bibleCode &&
        v.bookIndex === activeReading.bookIndex &&
        v.chapter === activeReading.chapter &&
        v.verse === activeReading.selectedVerse
    );
    if (!targetVerse) return;

    lastRestoredReadingRef.current = restoreKey;
    const bibleInfo = bibles.find((b) => b.code === targetVerse.bibleCode) ?? activeBible;
    const slides = buildBibleVerseSlides(
      targetVerse,
      bibleInfo?.name ?? targetVerse.bibleCode,
      preferences.bibleOverflowMode,
      preferences.bibleBaseFontSize,
      bibleInfo?.attribution
    );
    projectSlides("bible", slides, 0, {
      songTitle: `${targetVerse.bookName} ${targetVerse.chapter}:${targetVerse.verse}`,
    });

    window.requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(
        `[data-bible-verse="${targetVerse.bookIndex}-${targetVerse.chapter}-${targetVerse.verse}"]`
      );
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }, [
    activeReading?.id,
    activeReading?.bibleCode,
    activeReading?.bookIndex,
    activeReading?.chapter,
    activeReading?.selectedVerse,
    verses,
  ]);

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

  const canAddMoreReadings = bibleReadings.length < maxOpenReadings;

  const handleNewReading = () => {
    if (!canAddMoreReadings) {
      showErrorDialog(
        "Límite de lecturas alcanzado",
        `Solo se permiten hasta ${maxOpenReadings} lecturas abiertas simultáneamente (configurable en Configuración → Parámetros).`
      );
      return;
    }
    setSearchResults([]);
    const singleBibleCode = bibles.length === 1 ? bibles[0].code : null;
    setDraftBibleCode(singleBibleCode ?? "");
    setDraftBookIndex(null);
    setDraftChapter(null);
    lastRestoredReadingRef.current = null;
    const nextNumber = bibleReadings.length + 1;
    openBibleReading({
      id: `reading-${Date.now()}`,
      label: `Lectura ${nextNumber}`,
      bibleCode: singleBibleCode,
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
        "Límite de lecturas alcanzado",
        `Ya tienes ${bibleReadings.length}/${maxOpenReadings} lecturas abiertas. Cierra una o abre este favorito en la lectura actual.`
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

  const handleProjectVerse = (verse: BibleVerse) => {
    const bibleInfo = bibles.find((b) => b.code === verse.bibleCode) ?? activeBible;
    if (activeReading) {
      lastRestoredReadingRef.current = `${activeReading.id}:${verse.bibleCode}:${verse.bookIndex}:${verse.chapter}:${verse.verse}`;
      updateBibleReading(activeReading.id, { selectedVerse: verse.verse });
    }
    const slides = buildBibleVerseSlides(
      verse,
      bibleInfo?.name ?? verse.bibleCode,
      preferences.bibleOverflowMode,
      preferences.bibleBaseFontSize,
      bibleInfo?.attribution
    );
    projectSlides("bible", slides, 0, {
      songTitle: `${verse.bookName} ${verse.chapter}:${verse.verse}`,
    });
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetBibleCode = selectedBibleCode || bibles[0]?.code;
    if (!targetBibleCode || !searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const res = await api.searchBible(targetBibleCode, searchQuery, 50);
    setSearchResults(res);
  };

  const handleAddFavorite = async (verse: BibleVerse) => {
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
      notifySuccess("Favorito guardado", `${verse.bookName} ${verse.chapter}:${verse.verse}`);
    } catch (err) {
      showErrorDialog("Error al guardar favorito", err);
    }
  };

  const readingReady = isReadingComplete(activeReading);
  const showRightWorkspace = readingReady || searchResults.length > 0;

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
      <div className="flex-1 min-h-0 grid grid-cols-[clamp(360px,24vw,460px)_minmax(0,1fr)] gap-5 overflow-hidden">
        {/* LEFT ISLAND: Search + Bible/Book/Chapter Selectors + Open Readings List */}
        <Card className="h-full flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2 min-w-0">
              <BookOpen className="h-4 w-4 text-primary shrink-0" />
              <CardTitle className="truncate">Biblia</CardTitle>
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                {bibleReadings.length}/{maxOpenReadings}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                size="icon"
                variant={favoritesDrawerOpen ? "default" : "ghost"}
                className="h-7 w-7 rounded-full"
                title={`Favoritos (${favorites.length})`}
                onClick={() => setFavoritesDrawerOpen(true)}
              >
                <Star className={`h-3.5 w-3.5 ${favoritesDrawerOpen ? "fill-current" : ""}`} />
              </Button>
              <Button
                size="sm"
                variant="outlinePrimary"
                disabled={!canAddMoreReadings}
                title={
                  canAddMoreReadings
                    ? "Abrir nueva lectura"
                    : `Límite máximo alcanzado (${maxOpenReadings} lecturas)`
                }
                onClick={handleNewReading}
              >
                <Plus className="h-3.5 w-3.5" /> Nueva lectura
              </Button>
            </div>
          </CardHeader>

          {/* Search + Bible / Book / Chapter Selectors */}
          <div className="px-3.5 py-2.5 space-y-2 shrink-0 text-xs">
            <form onSubmit={handleSearch}>
              <Input
                data-global-search="true"
                leftIcon={<BookOpenText />}
                rightAddon={
                  <>
                    <InputGroupAddon align="inline-end" className="pr-1">
                      <ShortcutKbd combo={focusSearchShortcut} />
                    </InputGroupAddon>
                    <Button
                      type="submit"
                      size="icon"
                      variant="ghost"
                      title="Buscar versículos"
                      aria-label="Buscar versículos"
                      className="h-7 w-7 rounded-full shrink-0 mr-0.5 text-muted-foreground hover:text-foreground"
                    >
                      <Search className="h-3.5 w-3.5" />
                    </Button>
                  </>
                }
                groupClassName="w-full rounded-full"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar versículos (FTS5)..."
              />
            </form>

            <div className="grid grid-cols-[minmax(0,96px)_minmax(0,1fr)_74px] gap-1.5 w-full">
              <select
                aria-label="Versión bíblica"
                title={activeBible?.name ?? "Versión bíblica"}
                className="h-8 min-w-0 w-full rounded-md border border-input bg-background px-1.5 text-[11px] font-medium truncate"
                value={selectedBibleCode}
                onChange={(e) => handleSelectBible(e.target.value)}
              >
                {bibles.length !== 1 && <option value="">Biblia...</option>}
                {bibles.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.code}
                  </option>
                ))}
              </select>

              <select
                aria-label="Libro"
                disabled={!selectedBibleCode}
                className="h-8 min-w-0 w-full rounded-md border border-input bg-background px-1.5 text-[11px] truncate disabled:opacity-50"
                value={selectedBookIndex ?? ""}
                onChange={(e) => handleSelectBook(e.target.value)}
              >
                <option value="">Libro...</option>
                <optgroup label="Antiguo Testamento (AT)">
                  {books
                    .filter((b) => b.testament === "AT")
                    .map((b) => (
                      <option key={b.bookIndex} value={b.bookIndex}>
                        {b.name}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Nuevo Testamento (NT)">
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
                aria-label="Capítulo"
                disabled={!selectedBookIndex || chapterCount === 0}
                className="h-8 min-w-0 w-full rounded-md border border-input bg-background px-1.5 text-[11px] truncate disabled:opacity-50"
                value={selectedChapter ?? ""}
                onChange={(e) => handleSelectChapter(e.target.value)}
              >
                <option value="">Cap...</option>
                {Array.from({ length: chapterCount }, (_, i) => i + 1).map((ch) => (
                  <option key={ch} value={ch}>
                    Cap. {ch}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Open Readings List */}
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/50">
            {bibleReadings.length === 0 ? (
              <EmptyState
                compact
                icon={<BookOpen className="h-5 w-5" />}
                title="Sin lecturas abiertas"
                description="Selecciona Biblia, libro y capítulo arriba para abrir tu primera lectura."
              />
            ) : (
              paginatedReadings.map((reading, index) => {
                const absoluteIndex = (readingPage - 1) * readingPageSize + index;
                const isActive = reading.id === activeBibleReadingId;
                const complete = isReadingComplete(reading);
                const title = complete
                  ? `${reading.bookName} ${reading.chapter}${
                      reading.selectedVerse ? `:${reading.selectedVerse}` : ""
                    }`
                  : reading.label || `Lectura ${absoluteIndex + 1}`;
                const subtitle = complete
                  ? `${reading.bibleCode}${
                      reading.selectedVerse ? ` • Versículo ${reading.selectedVerse}` : " • Capítulo completo"
                    }`
                  : "Sin pasaje seleccionado";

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
                    className={`px-3.5 py-2.5 cursor-pointer transition-colors flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                      isActive ? "bg-primary/15 dark:bg-primary/20" : "hover:bg-accent/50"
                    }`}
                  >
                    <div
                      className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${
                        complete
                          ? "bg-primary/15 text-primary"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold truncate">{title}</div>
                      <div className="text-[11px] text-muted-foreground truncate">{subtitle}</div>
                    </div>
                    <button
                      type="button"
                      title="Cerrar lectura"
                      aria-label={`Cerrar ${title}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        closeBibleReading(reading.id);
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
                  ? `${activeReading.label || "Lectura vacía"}`
                  : "Ninguna lectura abierta"
              }
              description="Selecciona la Biblia, libro y capítulo en el panel izquierdo para abrir el visor local y los versículos."
            />
          </div>
        ) : (
          <div className="h-full min-h-0 min-w-0 grid grid-cols-[minmax(0,1fr)_clamp(290px,18vw,350px)] gap-5 overflow-hidden">
            {/* CENTER ISLAND: Local Live Projection Preview + Bible Projection Controls */}
            <Card className="h-full flex flex-col">
              <CardHeader>
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="h-4 w-4 text-primary shrink-0" />
                  <CardTitle className="truncate">Visor Local</CardTitle>
                  <Badge variant={livePayload.panicMode === "normal" ? "default" : "destructive"}>
                    {livePayload.panicMode === "normal"
                      ? "AL AIRE"
                      : livePayload.panicMode === "blackout"
                        ? "NEGRO"
                        : livePayload.panicMode === "clear_text"
                          ? "SOLO FONDO"
                          : "SALVAPANTALLAS"}
                  </Badge>
                </div>
              </CardHeader>

              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 text-xs">
                <div className="w-full aspect-video rounded-xl overflow-hidden border bg-black shadow-inner">
                  <ProjectionCanvas
                    payload={livePayload}
                    scrollRatio={scrollRatio}
                    onScrollRatioChange={setScrollRatio}
                    interactiveScroll
                  />
                </div>

                <div className="space-y-3 pt-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Ajustes de Proyección Bíblica
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Modo de desborde para versículos largos</Label>
                      <select
                        className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                        value={preferences.bibleOverflowMode}
                        onChange={async (e) => {
                          const next = {
                            ...preferences,
                            bibleOverflowMode: e.target.value as "auto_paginate" | "scroll_sync",
                          };
                          setPreferences(next);
                          await api.savePreferences(next, false).catch(() => {});
                        }}
                      >
                        <option value="auto_paginate">Auto-paginar en sub-diapositivas (1/2, 2/2)</option>
                        <option value="scroll_sync">Scroll sincronizado</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label>Tamaño de letra Biblia ({preferences.bibleBaseFontSize}px)</Label>
                      <input
                        type="range"
                        min={26}
                        max={78}
                        value={preferences.bibleBaseFontSize}
                        onChange={async (e) => {
                          const next = { ...preferences, bibleBaseFontSize: Number(e.target.value) };
                          setPreferences(next);
                          await api.savePreferences(next, false).catch(() => {});
                        }}
                        className="w-full mt-1.5"
                      />
                    </div>
                  </div>

                  {activeBible && (
                    <div className="rounded-xl border p-3 bg-muted/30 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold truncate">{activeBible.name}</span>
                        {activeBible.isPublicDomain && <Badge>Dominio Público</Badge>}
                      </div>
                      {activeBible.attribution && (
                        <p className="text-[11px] text-muted-foreground">{activeBible.attribution}</p>
                      )}
                      {activeBible.copyrightNotice && (
                        <p className="text-[11px] text-muted-foreground">{activeBible.copyrightNotice}</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </Card>

            {/* RIGHT ISLAND: Verses (Slides) of Active Reading / Search Results */}
            <Card className="h-full flex flex-col">
              <CardHeader>
                <div className="flex items-center gap-2 min-w-0">
                  <Layers className="h-4 w-4 text-primary shrink-0" />
                  <CardTitle className="truncate">
                    {searchResults.length > 0
                      ? `Resultados (${searchResults.length})`
                      : readingReady
                        ? `${activeReading.bookName} ${activeReading.chapter}`
                        : "Versículos"}
                  </CardTitle>
                  {searchResults.length === 0 && readingReady && (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums shrink-0">
                      {verses.length}
                    </span>
                  )}
                </div>
                {searchResults.length > 0 && readingReady && (
                  <Button
                    size="sm"
                    variant="outlinePrimary"
                    onClick={() => setSearchResults([])}
                  >
                    Capítulo
                  </Button>
                )}
              </CardHeader>

              <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
                {searchResults.length > 0 ? (
                  searchResults.map((v) => (
                    <div
                      key={`${v.bibleCode}-${v.bookIndex}-${v.chapter}-${v.verse}`}
                      onClick={() => {
                        applyReadingTarget(v.bibleCode, v.bookIndex, v.bookName, v.chapter, v.verse);
                        setSearchResults([]);
                        handleProjectVerse(v);
                      }}
                      className="rounded-xl border p-3 hover:border-primary/60 hover:bg-accent/40 cursor-pointer transition-colors"
                    >
                      <div className="text-xs font-bold text-primary">
                        {v.bookName} {v.chapter}:{v.verse}
                      </div>
                      <p className="text-xs mt-1 leading-relaxed">{v.text}</p>
                    </div>
                  ))
                ) : (
                  verses.map((v) => {
                    const selected = activeReading?.selectedVerse === v.verse;
                    return (
                      <div
                        key={v.id}
                        data-bible-verse={`${v.bookIndex}-${v.chapter}-${v.verse}`}
                        role="button"
                        tabIndex={0}
                        aria-selected={selected}
                        onClick={() => handleProjectVerse(v)}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleProjectVerse(v);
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
                        <span className="text-xs font-bold text-primary tabular-nums min-w-[20px] pt-0.5">
                          {v.verse}
                        </span>
                        <div className="flex-1 min-w-0">
                          {v.sectionTitle && (
                            <div className="text-[10.5px] font-semibold text-amber-500 mb-0.5">
                              {v.sectionTitle}
                            </div>
                          )}
                          <p className="text-xs leading-relaxed">{v.text}</p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleAddFavorite(v);
                          }}
                          className="p-1 text-muted-foreground hover:text-amber-400 shrink-0"
                          title="Guardar favorito"
                        >
                          <Star className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </Card>
          </div>
        )}
      </div>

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
                  <span>Versículos Favoritos</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                    {favorites.length}
                  </span>
                </SheetTitle>
                <SheetDescription className="mt-1">
                  Lecturas abiertas: {bibleReadings.length} de {maxOpenReadings} permitidas
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <SheetBody className="space-y-2.5">
            {favorites.length === 0 ? (
              <EmptyState
                compact
                icon={<Star className="h-5 w-5" />}
                title="Sin versículos favoritos"
                description="Haz clic en la estrella junto a cualquier versículo para guardarlo aquí."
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
                      title="Eliminar de favoritos"
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: "¿Eliminar versículo de favoritos?",
                          description: `Se quitará ${fav.bookName} ${fav.chapter}:${fav.verse} de tu lista de favoritos.`,
                          confirmLabel: "Eliminar",
                          variant: "destructive",
                        });
                        if (!ok) return;
                        try {
                          await api.removeBibleFavorite(fav.uuid);
                          setFavorites((prev) => prev.filter((f) => f.uuid !== fav.uuid));
                          notifySuccess(
                            "Favorito eliminado",
                            `${fav.bookName} ${fav.chapter}:${fav.verse}`
                          );
                        } catch (err) {
                          showErrorDialog("Error al eliminar favorito", err);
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
                      {activeReading ? "Abrir en esta lectura" : "Abrir lectura"}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-7 flex-1 text-[11px]"
                      disabled={!canAddMoreReadings}
                      title={
                        canAddMoreReadings
                          ? "Abrir en una nueva lectura"
                          : `Límite máximo alcanzado (${maxOpenReadings} lecturas)`
                      }
                      onClick={() => openFavoriteInNewReading(fav)}
                    >
                      <ExternalLink className="h-3 w-3" /> Nueva lectura
                    </Button>
                  </div>
                </div>
              ))
            )}
          </SheetBody>

          <SheetFooter>
            <Button variant="outline" size="sm" onClick={() => setFavoritesDrawerOpen(false)}>
              Cerrar
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
};
