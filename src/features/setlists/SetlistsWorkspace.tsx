import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bell,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  CopyPlus,
  ExternalLink,
  FileDown,
  GripVertical,
  ListMusic,
  Music,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  SearchX,
  SquarePen,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { api } from "@/lib/tauriApi";
import { toIntlLocale, useT } from "@/i18n";
import { transposeChord } from "@/lib/chordpro";
import { projectSetlistSequenceItem } from "@/lib/setlistPlayback";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { InputGroupAddon } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/primitives";
import { PageContainer } from "@/components/ui/page-container";
import { openContextMenu, type ContextMenuEntry } from "@/components/ui/context-menu";
import { ShortcutKbd } from "@/components/ui/kbd";
import { TablePagination, useAutoPageSize } from "@/components/ui/table-pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  Alert,
  BibleBook,
  BibleVerse,
  BibleVersion,
  Setlist,
  SetlistItem,
  SetlistItemInput,
  SongSummary,
} from "@/types/models";

type PickerTab = "songs" | "bible" | "alerts";

function toItemInput(item: SetlistItem): SetlistItemInput {
  return {
    itemType: item.itemType,
    songUuid: item.songUuid ?? null,
    transposeSemitones: item.transposeSemitones,
    bibleCode: item.bibleCode ?? null,
    bibleBookIndex: item.bibleBookIndex ?? null,
    bibleBookName: item.bibleBookName ?? null,
    bibleChapter: item.bibleChapter ?? null,
    bibleVerseStart: item.bibleVerseStart ?? null,
    bibleVerseEnd: item.bibleVerseEnd ?? null,
    alertUuid: item.alertUuid ?? null,
    titleSnapshot: item.songTitle,
    bodySnapshot: item.alertBody ?? null,
    notes: item.notes ?? null,
  };
}

function formatSetlistDate(
  dateStr: string | null | undefined,
  locale: string,
  noDateLabel: string
): string {
  if (!dateStr) return noDateLabel;
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const [y, m, d] = parts.map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return dateStr;
  const parsed = new Date(y, m - 1, d);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat(toIntlLocale(locale), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(parsed);
}

export const SetlistsWorkspace: React.FC = () => {
  const { t, locale } = useT();
  const formatDate = (dateStr?: string | null) =>
    formatSetlistDate(dateStr, locale, t("setlistsExtra.noDate"));
  const {
    activeUser,
    church,
    setActiveTab,
    setSelectedSongUuid,
    setSelectedAlertUuid,
    openBibleReading,
  } = useAppStore();
  const {
    setlistPlayback,
    setTransposeSemitones,
    quickQueue,
    addToQuickQueue,
    removeFromQuickQueue,
    clearQuickQueue,
  } = useProjectionStore();
  const focusSearchShortcut = useShortcutsStore((s) => s.shortcuts.focus_search);
  const canEdit = activeUser?.role === "Administrator" || activeUser?.role === "Editor";

  // Setlists state
  const [setlists, setSetlists] = useState<Setlist[]>([]);
  const [listQuery, setListQuery] = useState("");
  const [setlistPage, setSetlistPage] = useState(1);
  const setlistsListRef = useRef<HTMLDivElement | null>(null);
  const { pageSize: setlistPageSize } = useAutoPageSize(setlistsListRef, {
    rowHeight: 64,
    paddingY: 16,
    minRows: 5,
    fallback: 10,
  });
  const [selected, setSelected] = useState<Setlist | null>(null);

  // Right picker state
  const [pickerTab, setPickerTab] = useState<PickerTab>("songs");
  const [allSongs, setAllSongs] = useState<SongSummary[]>([]);
  const [songQuery, setSongQuery] = useState("");
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [alertQuery, setAlertQuery] = useState("");

  // Bible picker state
  const [bibles, setBibles] = useState<BibleVersion[]>([]);
  const [selectedBibleCode, setSelectedBibleCode] = useState("");
  const [bibleBooks, setBibleBooks] = useState<BibleBook[]>([]);
  const [selectedBookIndex, setSelectedBookIndex] = useState<number>(1);
  const [selectedChapter, setSelectedChapter] = useState<number>(1);
  const [chapterVerses, setChapterVerses] = useState<BibleVerse[]>([]);
  const [verseStart, setVerseStart] = useState<string>("1");
  const [verseEnd, setVerseEnd] = useState<string>("");

  // Inline note editing state
  const [editingNoteIdx, setEditingNoteIdx] = useState<number | null>(null);
  const [editingNoteDraft, setEditingNoteDraft] = useState("");

  // Pointer-based drag & drop reorder state (reliable in WKWebView/Tauri)
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropInsertIndex, setDropInsertIndex] = useState<number | null>(null);
  const dragIndexRef = useRef<number | null>(null);
  const dropInsertIndexRef = useRef<number | null>(null);

  // Create / Edit modal state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [formEditingUuid, setFormEditingUuid] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formDate, setFormDate] = useState("");
  const [formSaving, setFormSaving] = useState(false);

  // Duplicate modal state
  const [dupModalOpen, setDupModalOpen] = useState(false);
  const [dupSource, setDupSource] = useState<Setlist | null>(null);
  const [dupName, setDupName] = useState("");
  const [dupDate, setDupDate] = useState("");
  const [dupSaving, setDupSaving] = useState(false);

  const loadAll = async (preferredUuid?: string | null) => {
    try {
      const [lists, songs, alertList, bibleList] = await Promise.all([
        api.listSetlists(),
        api.searchSongs({}),
        api.listAlerts(),
        api.listBibles(false),
      ]);
      setSetlists(lists);
      setAllSongs(songs);
      setAlerts(alertList);
      setBibles(bibleList);
      if (bibleList.length > 0 && !selectedBibleCode) {
        setSelectedBibleCode(bibleList[0].code);
      }

      const targetUuid = preferredUuid !== undefined ? preferredUuid : selected?.uuid;
      if (targetUuid) {
        setSelected(lists.find((l) => l.uuid === targetUuid) ?? null);
      } else {
        setSelected(null);
      }
    } catch (err) {
      showErrorDialog(t("setlistsExtra.loadError"), String(err));
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  // Load Bible books when selectedBibleCode changes
  useEffect(() => {
    if (!selectedBibleCode) {
      setBibleBooks([]);
      return;
    }
    void api
      .listBibleBooks(selectedBibleCode)
      .then((books) => {
        setBibleBooks(books);
        if (books.length > 0) {
          const exists = books.some((b) => b.bookIndex === selectedBookIndex);
          if (!exists) {
            setSelectedBookIndex(books[0].bookIndex);
            setSelectedChapter(1);
          }
        }
      })
      .catch(() => setBibleBooks([]));
  }, [selectedBibleCode]);

  // Load chapter verses when bible/book/chapter changes
  useEffect(() => {
    if (!selectedBibleCode || !selectedBookIndex || !selectedChapter) {
      setChapterVerses([]);
      return;
    }
    void api
      .getBibleChapter(selectedBibleCode, selectedBookIndex, selectedChapter)
      .then((verses) => {
        setChapterVerses(verses);
        if (verses.length > 0) {
          setVerseStart("1");
          setVerseEnd("");
        }
      })
      .catch(() => setChapterVerses([]));
  }, [selectedBibleCode, selectedBookIndex, selectedChapter]);

  const currentBook = useMemo(
    () => bibleBooks.find((b) => b.bookIndex === selectedBookIndex) ?? null,
    [bibleBooks, selectedBookIndex]
  );

  const filteredSetlists = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    if (!q) return setlists;
    return setlists.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        (l.serviceDate ?? "").toLowerCase().includes(q) ||
        l.items.some((i) => i.songTitle.toLowerCase().includes(q))
    );
  }, [setlists, listQuery]);

  const paginatedSetlists = useMemo(
    () =>
      filteredSetlists.slice(
        (setlistPage - 1) * setlistPageSize,
        setlistPage * setlistPageSize
      ),
    [filteredSetlists, setlistPage]
  );

  const filteredSongs = useMemo(() => {
    const q = songQuery.trim().toLowerCase();
    if (!q) return allSongs;
    return allSongs.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.sourceSubtitle ?? "").toLowerCase().includes(q) ||
        (s.code ?? "").toLowerCase().includes(q) ||
        (s.authorsLabel ?? "").toLowerCase().includes(q) ||
        (s.toneName ?? "").toLowerCase().includes(q)
    );
  }, [allSongs, songQuery]);

  const filteredAlerts = useMemo(() => {
    const q = alertQuery.trim().toLowerCase();
    if (!q) return alerts;
    return alerts.filter(
      (a) => a.title.toLowerCase().includes(q) || a.text.toLowerCase().includes(q)
    );
  }, [alerts, alertQuery]);

  const persistSelectedItems = async (nextItems: SetlistItemInput[]) => {
    if (!selected) return;
    try {
      const updated = await api.saveSetlist({
        uuid: selected.uuid,
        name: selected.name,
        serviceDate: selected.serviceDate,
        items: nextItems,
      });
      setSelected(updated);
      setSetlists((prev) => prev.map((l) => (l.uuid === updated.uuid ? updated : l)));
    } catch (err) {
      showErrorDialog(t("setlistsExtra.updateError"), String(err));
    }
  };

  // --- CRUD Setlist Modals ---
  const openCreateModal = () => {
    setFormEditingUuid(null);
    setFormName("");
    setFormDate("");
    setFormModalOpen(true);
  };

  const openEditModal = (list: Setlist) => {
    setFormEditingUuid(list.uuid);
    setFormName(list.name);
    setFormDate(list.serviceDate ?? "");
    setFormModalOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setFormSaving(true);
    try {
      const existing = formEditingUuid
        ? setlists.find((l) => l.uuid === formEditingUuid)
        : null;
      const saved = await api.saveSetlist({
        uuid: formEditingUuid ?? undefined,
        name: formName.trim(),
        serviceDate: formDate || null,
        items: existing ? existing.items.map(toItemInput) : [],
      });
      notifySuccess(
        formEditingUuid
          ? t("setlistsExtra.updatedTitle")
          : t("setlistsExtra.createdTitle"),
        t("setlistsExtra.savedDesc", { name: saved.name })
      );
      setFormModalOpen(false);
      await loadAll(saved.uuid);
    } catch (err) {
      showErrorDialog(t("setlistsExtra.saveError"), String(err));
    } finally {
      setFormSaving(false);
    }
  };

  const openDuplicateModal = (list: Setlist) => {
    setDupSource(list);
    setDupName(`${list.name} (${t("setlistsExtra.copySuffix")})`);
    setDupDate("");
    setDupModalOpen(true);
  };

  const handleSubmitDuplicate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dupSource || !dupName.trim()) return;
    setDupSaving(true);
    try {
      const copy = await api.duplicateSetlist(
        dupSource.uuid,
        dupName.trim(),
        dupDate || null
      );
      notifySuccess(
        t("setlistsExtra.duplicatedTitle"),
        t("setlistsExtra.duplicatedDesc", { name: copy.name, count: copy.items.length })
      );
      setDupModalOpen(false);
      await loadAll(copy.uuid);
    } catch (err) {
      showErrorDialog(t("setlistsExtra.duplicateError"), String(err));
    } finally {
      setDupSaving(false);
    }
  };

  const handleDeleteSetlist = async (list: Setlist) => {
    const ok = await confirmAction({
      title: t("setlistsExtra.deleteTitle", { name: list.name }),
      description: t("setlistsExtra.deleteDesc"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteSetlist(list.uuid);
      notifySuccess(
        t("setlistsExtra.deletedTitle"),
        t("setlistsExtra.deletedDesc", { name: list.name })
      );
      await loadAll(selected?.uuid === list.uuid ? null : selected?.uuid);
    } catch (err) {
      showErrorDialog(t("setlistsExtra.deleteError"), String(err));
    }
  };

  // --- Add items to active setlist ---
  const handleAddSong = async (song: SongSummary) => {
    if (!selected) return;
    const nextItems: SetlistItemInput[] = [
      ...selected.items.map(toItemInput),
      {
        itemType: "song",
        songUuid: song.uuid,
        transposeSemitones: 0,
        titleSnapshot: song.title,
        notes: null,
      },
    ];
    await persistSelectedItems(nextItems);
    notifySuccess(
      t("setlistsExtra.songAddedTitle"),
      t("setlistsExtra.songAddedDesc", { title: song.title })
    );
  };

  const handleAddBibleReading = async () => {
    if (!selected || !selectedBibleCode || !currentBook) return;
    const startNum = verseStart.trim() ? Math.max(1, Number(verseStart)) : null;
    const endNumRaw = verseEnd.trim() ? Number(verseEnd) : null;
    const endNum =
      startNum && endNumRaw && endNumRaw >= startNum ? endNumRaw : startNum;

    const refLabel = startNum
      ? endNum && endNum > startNum
        ? `${currentBook.name} ${selectedChapter}:${startNum}-${endNum}`
        : `${currentBook.name} ${selectedChapter}:${startNum}`
      : `${currentBook.name} ${selectedChapter}`;

    const nextItems: SetlistItemInput[] = [
      ...selected.items.map(toItemInput),
      {
        itemType: "bible",
        bibleCode: selectedBibleCode,
        bibleBookIndex: currentBook.bookIndex,
        bibleBookName: currentBook.name,
        bibleChapter: selectedChapter,
        bibleVerseStart: startNum,
        bibleVerseEnd: endNum,
        titleSnapshot: refLabel,
        notes: null,
      },
    ];
    await persistSelectedItems(nextItems);
    notifySuccess(
      t("setlistsExtra.bibleAddedTitle"),
      t("setlistsExtra.bibleAddedDesc", { ref: refLabel, code: selectedBibleCode })
    );
  };

  const handleAddAlert = async (alert: Alert) => {
    if (!selected) return;
    const nextItems: SetlistItemInput[] = [
      ...selected.items.map(toItemInput),
      {
        itemType: "alert",
        alertUuid: alert.uuid,
        titleSnapshot: alert.title,
        bodySnapshot: alert.text,
        notes: null,
      },
    ];
    await persistSelectedItems(nextItems);
    notifySuccess(
      t("setlistsExtra.alertAddedTitle"),
      t("setlistsExtra.alertAddedDesc", { title: alert.title })
    );
  };

  // --- Reorder, Transpose, Notes, Remove ---
  const handleMoveItem = async (fromIdx: number, toIdx: number) => {
    if (!selected) return;
    if (toIdx < 0 || toIdx >= selected.items.length || fromIdx === toIdx) return;
    const copy = selected.items.map(toItemInput);
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    await persistSelectedItems(copy);
  };

  // Pointer-based Drag & Drop listeners
  useEffect(() => {
    if (dragIndex === null) return;

    const handlePointerMove = (e: PointerEvent) => {
      const count = selected?.items.length ?? 0;
      if (count === 0) return;
      let insertAt = count;
      for (let i = 0; i < count; i++) {
        const el = itemRefs.current[i];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        if (e.clientY < midY) {
          insertAt = i;
          break;
        }
      }
      dropInsertIndexRef.current = insertAt;
      setDropInsertIndex(insertAt);
    };

    const handlePointerUp = () => {
      const from = dragIndexRef.current;
      const insertAt = dropInsertIndexRef.current;
      dragIndexRef.current = null;
      dropInsertIndexRef.current = null;
      setDragIndex(null);
      setDropInsertIndex(null);

      if (from !== null && insertAt !== null) {
        const targetIdx = insertAt > from ? insertAt - 1 : insertAt;
        if (targetIdx !== from) {
          void handleMoveItem(from, targetIdx);
        }
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [dragIndex, selected]);

  const handleUpdateTranspose = async (idx: number, delta: number | "reset") => {
    if (!selected) return;
    const nextItems = selected.items.map((item, i) => {
      const base = toItemInput(item);
      if (i !== idx) return base;
      const nextVal =
        delta === "reset"
          ? 0
          : Math.max(-11, Math.min(11, item.transposeSemitones + delta));
      return { ...base, transposeSemitones: nextVal };
    });
    await persistSelectedItems(nextItems);
  };

  const handleSaveNote = async (idx: number) => {
    if (!selected) return;
    const nextItems = selected.items.map((item, i) => {
      const base = toItemInput(item);
      if (i !== idx) return base;
      return { ...base, notes: editingNoteDraft.trim() || null };
    });
    setEditingNoteIdx(null);
    await persistSelectedItems(nextItems);
  };

  const handleRemoveItem = async (idx: number) => {
    if (!selected) return;
    const item = selected.items[idx];
    const ok = await confirmAction({
      title: t("setlistsExtra.removeItemTitle"),
      description: t("setlistsExtra.removeItemDesc", {
        item: item?.songTitle ?? t("setlistsExtra.thisItem"),
        list: selected.name,
      }),
      confirmLabel: t("setlistsExtra.removeConfirm"),
      variant: "destructive",
    });
    if (!ok) return;
    const nextItems = selected.items.filter((_, i) => i !== idx).map(toItemInput);
    await persistSelectedItems(nextItems);
  };

  // --- Quick Queue Actions ---
  const handleAppendQuickQueue = async () => {
    if (!selected || quickQueue.length === 0) return;
    const nextItems: SetlistItemInput[] = [
      ...selected.items.map(toItemInput),
      ...quickQueue.map((q) => ({
        itemType: "song" as const,
        songUuid: q.uuid,
        transposeSemitones: 0,
        titleSnapshot: q.title,
        notes: null,
      })),
    ];
    await persistSelectedItems(nextItems);
    notifySuccess(
      t("setlistsExtra.quickQueueAppendedTitle"),
      t("setlistsExtra.quickQueueAppendedDesc", {
        count: quickQueue.length,
        name: selected.name,
      })
    );
  };

  const handleSaveQuickQueueAsSetlist = async () => {
    if (quickQueue.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    try {
      const saved = await api.saveSetlist({
        name: t("setlistsExtra.quickQueueDefaultName", { date: formatDate(today) }),
        serviceDate: today,
        items: quickQueue.map((q) => ({
          itemType: "song",
          songUuid: q.uuid,
          transposeSemitones: 0,
          titleSnapshot: q.title,
          notes: null,
        })),
      });
      notifySuccess(
        t("setlistsExtra.quickQueueSavedTitle"),
        t("setlistsExtra.quickQueueSavedDesc", {
          name: saved.name,
          count: saved.items.length,
        })
      );
      await loadAll(saved.uuid);
    } catch (err) {
      showErrorDialog(t("setlistsExtra.quickQueueSaveError"), String(err));
    }
  };

  // --- Open Item in its Own Module (without forcing projector) ---
  const handleOpenInModule = (item: SetlistItem) => {
    if (item.itemType === "song" && item.songUuid) {
      setTransposeSemitones(item.transposeSemitones);
      setSelectedSongUuid(item.songUuid);
      setActiveTab("hymnal");
    } else if (
      item.itemType === "bible" &&
      item.bibleCode &&
      item.bibleBookIndex != null &&
      item.bibleChapter != null
    ) {
      openBibleReading({
        id: `setlist-${item.bibleCode}-${item.bibleBookIndex}-${item.bibleChapter}`,
        label: item.songTitle,
        bibleCode: item.bibleCode,
        bookIndex: item.bibleBookIndex,
        bookName: item.bibleBookName ?? null,
        chapter: item.bibleChapter,
        selectedVerse: item.bibleVerseStart ?? 1,
      });
      setActiveTab("bible");
    } else if (item.itemType === "alert") {
      if (item.alertUuid) {
        setSelectedAlertUuid(item.alertUuid);
      }
      setActiveTab("alerts");
    }
  };

  // --- Project Mixed Item Live (registers continuous sequence across all items) ---
  const handleProjectSetlistIndex = async (itemIndex: number) => {
    if (!selected) return;
    await projectSetlistSequenceItem(
      selected.uuid,
      selected.name,
      selected.items,
      itemIndex,
      { openProjector: true, bibles }
    );
  };

  const handleProjectQuickQueueIndex = async (itemIndex: number) => {
    const queueItems: SetlistItem[] = quickQueue.map((q, idx) => ({
      uuid: `quick-${q.uuid}`,
      setlistUuid: "quick",
      sortOrder: idx + 1,
      itemType: "song",
      songUuid: q.uuid,
      songTitle: q.title,
      transposeSemitones: 0,
    }));
    await projectSetlistSequenceItem(
      "quick",
      t("setlistsExtra.quickQueueTitle"),
      queueItems,
      itemIndex,
      { openProjector: true, bibles }
    );
  };

  const handlePrintSetlist = async () => {
    if (!selected) return;
    try {
      await api.printCurrentWindow();
    } catch {
      window.print();
    }
  };

  const handleExportPdf = async () => {
    if (!selected) return;
    const safeName = selected.name
      .trim()
      .replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ\s-_]/g, "")
      .replace(/\s+/g, "_");
    try {
      const targetPath = await saveFileDialog({
        defaultPath: `${safeName || t("setlistsExtra.defaultPdfFilename")}.pdf`,
        filters: [{ name: t("setlistsExtra.pdfFilterName"), extensions: ["pdf"] }],
      });
      if (!targetPath) return;
      await api.exportSetlistPdf(selected.uuid, targetPath);
      notifySuccess(
        t("setlistsExtra.pdfExportedTitle"),
        t("setlistsExtra.pdfExportedDesc", { path: targetPath })
      );
    } catch (err) {
      showErrorDialog(t("setlistsExtra.pdfExportError"), String(err));
    }
  };

  const activeProjectedIndex = useMemo(() => {
    if (!selected || !setlistPlayback || setlistPlayback.setlistUuid !== selected.uuid) {
      return -1;
    }
    return setlistPlayback.activeIndex;
  }, [selected, setlistPlayback]);

  const activeProjectedItemUuid =
    selected && activeProjectedIndex >= 0
      ? selected.items[activeProjectedIndex]?.uuid ?? null
      : null;

  const handleCopyWhatsapp = async () => {
    if (!selected) return;
    try {
      const text = await api.exportSetlistWhatsapp(selected.uuid);
      await navigator.clipboard.writeText(text);
      notifySuccess(
        t("setlistsExtra.whatsappCopiedTitle"),
        t("setlistsExtra.whatsappCopiedDesc", { name: selected.name })
      );
    } catch (err) {
      showErrorDialog(t("setlistsExtra.whatsappCopyError"), String(err));
    }
  };

  return (
    <div className="page-shell">
      <PageContainer className="flex-1 min-h-0 flex flex-col gap-5 overflow-hidden">
      <div className="flex-1 min-h-0 grid grid-cols-[clamp(360px,24vw,460px)_minmax(0,1fr)] gap-5 overflow-hidden">
        {/* LEFT CARD: Saved Setlists + Temporary Quick Queue */}
        <Card className="h-full min-h-0 flex flex-col overflow-hidden">
          <CardHeader className="h-[56px] py-0">
            <div className="flex items-center gap-2 min-w-0">
              <ListMusic className="h-4 w-4 text-primary shrink-0" />
              <CardTitle className="truncate">{t("setlists.title")}</CardTitle>
              <span className="inline-flex items-center justify-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                {filteredSetlists.length}
              </span>
            </div>
            {canEdit && (
              <RoundIconButton
                size="sm"
                active
                tone="primary"
                title={t("setlists.newSetlist")}
                aria-label={t("setlists.newSetlist")}
                onClick={openCreateModal}
              >
                <Plus className="h-3.5 w-3.5" />
              </RoundIconButton>
            )}
          </CardHeader>

          <div className="px-3.5 py-2.5 shrink-0">
            <Input
              data-global-search="true"
              leftIcon={<Search />}
              rightAddon={
                !listQuery ? (
                  <InputGroupAddon align="inline-end">
                    <ShortcutKbd combo={focusSearchShortcut} />
                  </InputGroupAddon>
                ) : undefined
              }
              groupClassName="w-full rounded-full"
              value={listQuery}
              onChange={(e) => {
                setListQuery(e.target.value);
                setSetlistPage(1);
              }}
              placeholder={t("setlistsExtra.searchPlaceholder")}
            />
          </div>

          <div ref={setlistsListRef} className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
            {paginatedSetlists.length === 0 ? (
              <EmptyState
                compact
                icon={listQuery ? <SearchX className="h-5 w-5" /> : <ListMusic className="h-5 w-5" />}
                title={
                  listQuery
                    ? t("setlistsExtra.noMatchesTitle")
                    : t("setlistsExtra.emptyListTitle")
                }
                description={
                  listQuery
                    ? t("setlistsExtra.noMatchesDesc")
                    : t("setlistsExtra.emptyListDesc")
                }
              />
            ) : (
              paginatedSetlists.map((list) => {
                const isSelected = selected?.uuid === list.uuid;
                const songsCount = list.items.filter((i) => i.itemType === "song").length;
                const bibleCount = list.items.filter((i) => i.itemType === "bible").length;
                const alertCount = list.items.filter((i) => i.itemType === "alert").length;

                return (
                  <div
                    key={list.uuid}
                    onClick={() => setSelected(isSelected ? null : list)}
                    onContextMenu={(e) => {
                      const items: ContextMenuEntry[] = [
                        {
                          label: isSelected
                            ? t("setlistsExtra.closeSelection")
                            : t("setlistsExtra.openSetlist"),
                          icon: <ListMusic />,
                          onSelect: () => setSelected(isSelected ? null : list),
                        },
                      ];
                      if (canEdit) {
                        items.push(
                          {
                            label: t("setlistsExtra.editNameAndDate"),
                            icon: <SquarePen />,
                            onSelect: () => openEditModal(list),
                          },
                          {
                            label: t("setlistsExtra.duplicateSetlist"),
                            icon: <CopyPlus />,
                            onSelect: () => openDuplicateModal(list),
                          }
                        );
                      }
                      if (isSelected) {
                        items.push(
                          { type: "separator" },
                          {
                            label: t("setlistsExtra.copySummary"),
                            icon: <Copy />,
                            onSelect: () => void handleCopyWhatsapp(),
                          },
                          {
                            label: t("setlistsExtra.printSetlist"),
                            icon: <Printer />,
                            onSelect: () => void handlePrintSetlist(),
                          },
                          {
                            label: t("setlistsExtra.exportPdf"),
                            icon: <FileDown />,
                            onSelect: () => void handleExportPdf(),
                          }
                        );
                      }
                      if (canEdit) {
                        items.push(
                          { type: "separator" },
                          {
                            label: t("setlistsExtra.deleteSetlist"),
                            icon: <Trash2 />,
                            destructive: true,
                            onSelect: () => void handleDeleteSetlist(list),
                          }
                        );
                      }
                      openContextMenu(e, items, list.name);
                    }}
                    className={`rounded-xl px-3 py-2.5 cursor-pointer transition-all flex items-start justify-between gap-2 border ${
                      isSelected
                        ? "bg-primary/15 border-primary/35 shadow-sm"
                        : "border-transparent hover:bg-accent/50"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold truncate">{list.name}</div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                        <Calendar className="h-3 w-3 shrink-0" />
                        <span>{formatDate(list.serviceDate)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap text-[10px] text-muted-foreground">
                        <span className="inline-flex items-center gap-0.5">
                          <Music className="h-2.5 w-2.5 text-primary" />
                          {songsCount}
                        </span>
                        {bibleCount > 0 && (
                          <span className="inline-flex items-center gap-0.5">
                            <BookOpen className="h-2.5 w-2.5 text-sky-500" />
                            {bibleCount}
                          </span>
                        )}
                        {alertCount > 0 && (
                          <span className="inline-flex items-center gap-0.5">
                            <Bell className="h-2.5 w-2.5 text-amber-500" />
                            {alertCount}
                          </span>
                        )}
                      </div>
                    </div>

                    {canEdit && (
                      <div
                        className="flex items-center gap-0.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-6 w-6"
                              onClick={() => openEditModal(list)}
                            >
                              <SquarePen className="h-3 w-3" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{t("setlistsExtra.editNameAndDateShort")}</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-6 w-6"
                              onClick={() => openDuplicateModal(list)}
                            >
                              <CopyPlus className="h-3 w-3" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{t("setlistsExtra.duplicateSetlist")}</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-6 w-6 text-destructive hover:text-destructive"
                              onClick={() => void handleDeleteSetlist(list)}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{t("setlistsExtra.deleteSetlist")}</TooltipContent>
                        </Tooltip>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <TablePagination
            totalItems={filteredSetlists.length}
            page={setlistPage}
            pageSize={setlistPageSize}
            onPageChange={setSetlistPage}
            compact
          />

          {/* Temporary Quick Queue */}
          <div className="border-t p-3 space-y-2 bg-muted/25 max-h-48 overflow-y-auto shrink-0">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {t("setlistsExtra.quickQueueShort", { count: quickQueue.length })}
              </span>
              {quickQueue.length > 0 && (
                <div className="flex items-center gap-1.5">
                  {canEdit && selected && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => void handleAppendQuickQueue()}
                          className="text-[10px] font-medium text-primary hover:underline"
                        >
                          {t("setlistsExtra.addToSetlistShort")}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>{t("setlistsExtra.addToSetlistTooltip")}</TooltipContent>
                    </Tooltip>
                  )}
                  {canEdit && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => void handleSaveQuickQueueAsSetlist()}
                          className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                        >
                          {t("common.save")}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>{t("setlistsExtra.saveQuickQueueTooltip")}</TooltipContent>
                    </Tooltip>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: t("setlistsExtra.clearQuickQueueTitle"),
                        description: t("setlistsExtra.clearQuickQueueDesc"),
                        confirmLabel: t("setlistsExtra.clearBtn"),
                        variant: "destructive",
                      });
                      if (ok) clearQuickQueue();
                    }}
                    className="text-[10px] text-destructive hover:underline"
                  >
                    {t("setlistsExtra.clearBtn")}
                  </button>
                </div>
              )}
            </div>
            {quickQueue.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                {t("setlistsExtra.quickQueueEmptyHint")}
              </p>
            ) : (
              <div className="space-y-1">
                {quickQueue.map((item) => (
                  <div
                    key={item.uuid}
                    className="flex items-center justify-between text-xs bg-background px-2 py-1 rounded-md border border-border/70"
                  >
                    <button
                      type="button"
                      className="truncate text-left hover:text-primary flex-1"
                      onClick={() =>
                        handleOpenInModule({
                          uuid: `quick-${item.uuid}`,
                          setlistUuid: "quick",
                          sortOrder: 0,
                          itemType: "song",
                          songUuid: item.uuid,
                          songTitle: item.title,
                          transposeSemitones: 0,
                        })
                      }
                    >
                      {item.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFromQuickQueue(item.uuid)}
                      className="text-muted-foreground hover:text-destructive ml-1"
                      title={t("setlistsExtra.removeConfirm")}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>

        {/* UNIFIED CONTENT CARD: Active Setlist Order / Quick Queue + Full-height Resource Picker */}
        <Card className="h-full min-h-0 min-w-0 grid grid-cols-[minmax(0,1fr)_clamp(280px,21vw,400px)] overflow-hidden">
          <div className="min-w-0 min-h-0 flex flex-col overflow-hidden">
          {!selected ? (
            quickQueue.length > 0 ? (
              <>
                <CardHeader className="min-h-[64px] py-3 gap-3 flex-wrap">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold truncate">
                        {t("setlistsExtra.quickQueueTitle")}
                      </h2>
                      <span className="inline-flex items-center rounded-full bg-primary/15 text-primary px-2 py-0.5 text-[10px] font-semibold tabular-nums">
                        {quickQueue.length === 1
                          ? t("setlistsExtra.songCountOne")
                          : t("setlistsExtra.songCountMany", { count: quickQueue.length })}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {t("setlistsExtra.quickQueueSubtitle")}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {canEdit && (
                      <Button
                        size="sm"
                        variant="outlinePrimary"
                        className="h-7 text-xs"
                        onClick={() => void handleSaveQuickQueueAsSetlist()}
                      >
                        <Save className="h-3.5 w-3.5" />
                        {t("setlistsExtra.saveAsSetlist")}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs text-destructive hover:text-destructive"
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: t("setlistsExtra.clearQuickQueueTitle"),
                          description: t("setlistsExtra.clearQuickQueueDesc"),
                          confirmLabel: t("setlistsExtra.clearBtn"),
                          variant: "destructive",
                        });
                        if (ok) clearQuickQueue();
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {t("setlistsExtra.clearBtn")}
                    </Button>
                  </div>
                </CardHeader>
                <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2">
                  {quickQueue.map((qItem, idx) => {
                    const asSetlistItem: SetlistItem = {
                      uuid: `quick-${qItem.uuid}`,
                      setlistUuid: "quick",
                      sortOrder: idx + 1,
                      itemType: "song",
                      songUuid: qItem.uuid,
                      songTitle: qItem.title,
                      transposeSemitones: 0,
                    };
                    return (
                      <div
                        key={qItem.uuid}
                        className="rounded-lg border border-border/80 bg-card p-3 flex flex-wrap items-center justify-between gap-2 hover:bg-accent/25 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-[180px] flex-1">
                          <span className="text-xs font-bold text-muted-foreground w-5 text-right tabular-nums shrink-0">
                            {idx + 1}.
                          </span>
                          <span className="h-7 w-7 rounded-md flex items-center justify-center shrink-0 border bg-primary/10 text-primary border-primary/30">
                            <Music className="h-3.5 w-3.5" />
                          </span>
                          <span className="text-xs font-semibold truncate">{qItem.title}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0 ml-auto">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <RoundIconButton
                                size="sm"
                                active
                                tone="primary"
                                aria-label={t("setlistsExtra.projectSongAria")}
                                onClick={() => void handleProjectQuickQueueIndex(idx)}
                              >
                                <Play className="h-3.5 w-3.5" />
                              </RoundIconButton>
                            </TooltipTrigger>
                            <TooltipContent>{t("setlistsExtra.projectDirectTooltip")}</TooltipContent>
                          </Tooltip>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <RoundIconButton
                                size="sm"
                                aria-label={t("setlistsExtra.openInHymnal")}
                                onClick={() => handleOpenInModule(asSetlistItem)}
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </RoundIconButton>
                            </TooltipTrigger>
                            <TooltipContent>{t("setlistsExtra.openInHymnal")}</TooltipContent>
                          </Tooltip>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <RoundIconButton
                                size="sm"
                                tone="destructive"
                                className="text-destructive hover:text-destructive hover:bg-destructive/15"
                                aria-label={t("setlistsExtra.removeFromQuickQueue")}
                                onClick={() => removeFromQuickQueue(qItem.uuid)}
                              >
                                <X className="h-3.5 w-3.5" />
                              </RoundIconButton>
                            </TooltipTrigger>
                            <TooltipContent>{t("setlistsExtra.removeFromQuickQueue")}</TooltipContent>
                          </Tooltip>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <EmptyState
                icon={<ListMusic className="h-7 w-7" />}
                title={t("setlistsExtra.noSetlistSelectedTitle")}
                description={t("setlistsExtra.noSetlistSelectedDesc")}
                action={
                  canEdit ? (
                    <Button variant="outlinePrimary" size="sm" onClick={openCreateModal}>
                      <Plus className="h-3.5 w-3.5" />
                      {t("setlistsExtra.createNewSetlist")}
                    </Button>
                  ) : undefined
                }
              />
            )
          ) : (
            <>
              <CardHeader className="min-h-[64px] py-3 gap-3 flex-wrap">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-bold truncate">{selected.name}</h2>
                    <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                      {selected.items.length === 1
                        ? t("setlistsExtra.itemCountOne")
                        : t("setlistsExtra.itemCountMany", { count: selected.items.length })}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                    <Calendar className="h-3 w-3" />
                    <span>{formatDate(selected.serviceDate)}</span>
                  </p>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  {/* Live sequence navigation across setlist items */}
                  {selected.items.length > 0 && (
                    <div className="inline-flex items-center rounded-full border border-border/80 bg-muted/40 p-0.5 mr-1">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            disabled={activeProjectedIndex <= 0}
                            onClick={() => {
                              if (activeProjectedIndex > 0) {
                                void handleProjectSetlistIndex(activeProjectedIndex - 1);
                              }
                            }}
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>{t("setlistsExtra.prevServiceItem")}</TooltipContent>
                      </Tooltip>
                      <span className="px-1.5 text-[10px] font-medium tabular-nums text-muted-foreground">
                        {activeProjectedIndex >= 0
                          ? `${activeProjectedIndex + 1}/${selected.items.length}`
                          : `0/${selected.items.length}`}
                      </span>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            disabled={
                              selected.items.length === 0 ||
                              activeProjectedIndex >= selected.items.length - 1
                            }
                            onClick={() => {
                              const nextIdx =
                                activeProjectedIndex < 0 ? 0 : activeProjectedIndex + 1;
                              void handleProjectSetlistIndex(nextIdx);
                            }}
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>{t("setlistsExtra.nextServiceItem")}</TooltipContent>
                      </Tooltip>
                    </div>
                  )}

                  {canEdit && (
                    <>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            onClick={() => openEditModal(selected)}
                          >
                            <SquarePen className="h-3.5 w-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>{t("setlistsExtra.editNameAndDate")}</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            onClick={() => openDuplicateModal(selected)}
                          >
                            <CopyPlus className="h-3.5 w-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>{t("setlistsExtra.duplicateSetlist")}</TooltipContent>
                      </Tooltip>
                    </>
                  )}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        onClick={handleCopyWhatsapp}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{t("setlistsExtra.copyWhatsappTooltip")}</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        onClick={() => void handlePrintSetlist()}
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{t("setlistsExtra.printOrderTooltip")}</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        onClick={() => void handleExportPdf()}
                      >
                        <FileDown className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{t("setlistsExtra.exportPdf")}</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        onClick={() => setSelected(null)}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{t("setlistsExtra.deselectSetlistTooltip")}</TooltipContent>
                  </Tooltip>
                </div>
              </CardHeader>

              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2 select-none">
                {selected.items.length === 0 ? (
                  <EmptyState
                    icon={<ListMusic className="h-6 w-6" />}
                    title={t("setlistsExtra.emptyItemsTitle")}
                    description={t("setlistsExtra.emptyItemsDesc")}
                  />
                ) : (
                  <>
                  {selected.items.map((item, idx) => {
                    const isProjected = activeProjectedItemUuid === item.uuid;
                    const isDragging = dragIndex === idx;
                    const showDividerBefore =
                      dragIndex !== null &&
                      dropInsertIndex === idx &&
                      dropInsertIndex !== dragIndex &&
                      dropInsertIndex !== dragIndex + 1;
                    const transposedTone =
                      item.toneName && item.transposeSemitones !== 0
                        ? transposeChord(item.toneName, item.transposeSemitones)
                        : null;

                    return (
                      <React.Fragment key={item.uuid}>
                        {showDividerBefore && (
                          <div className="relative flex items-center py-0.5 pointer-events-none">
                            <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                            <div className="h-0.5 flex-1 bg-primary rounded-full" />
                            <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                          </div>
                        )}
                        <div
                          ref={(el) => {
                            itemRefs.current[idx] = el;
                          }}
                          onContextMenu={(e) => {
                            const menuItems: ContextMenuEntry[] = [
                              {
                                label: t("setlistsExtra.projectNow"),
                                icon: <Play />,
                                onSelect: () => void handleProjectSetlistIndex(idx),
                              },
                              {
                                label: t("setlistsExtra.openInModule"),
                                icon: <ExternalLink />,
                                onSelect: () => handleOpenInModule(item),
                              },
                            ];
                            if (canEdit) {
                              menuItems.push(
                                { type: "separator" },
                                {
                                  label: t("setlistsExtra.editItemNote"),
                                  icon: <StickyNote />,
                                  onSelect: () => {
                                    setEditingNoteIdx(idx);
                                    setEditingNoteDraft(item.notes ?? "");
                                  },
                                },
                                {
                                  label: t("setlistsExtra.moveUp"),
                                  icon: <ArrowUp />,
                                  disabled: idx === 0,
                                  onSelect: () => void handleMoveItem(idx, idx - 1),
                                },
                                {
                                  label: t("setlistsExtra.moveDown"),
                                  icon: <ArrowDown />,
                                  disabled: idx === selected.items.length - 1,
                                  onSelect: () => void handleMoveItem(idx, idx + 1),
                                },
                                { type: "separator" },
                                {
                                  label: t("setlistsExtra.removeFromSetlist"),
                                  icon: <Trash2 />,
                                  destructive: true,
                                  onSelect: () => void handleRemoveItem(idx),
                                }
                              );
                            }
                            openContextMenu(e, menuItems, `${idx + 1}. ${item.songTitle}`);
                          }}
                          className={`rounded-lg border p-3 transition-all space-y-2 ${
                            isDragging
                              ? "opacity-45 scale-[0.99] border-primary/60 bg-primary/5"
                              : isProjected
                                ? "border-primary bg-primary/5"
                                : "border-border/80 bg-card hover:bg-accent/25"
                          }`}
                        >
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
                          <div className="flex items-center gap-2.5 min-w-[200px] flex-1">
                            {canEdit && (
                              <button
                                type="button"
                                onPointerDown={(e) => {
                                  e.preventDefault();
                                  dragIndexRef.current = idx;
                                  dropInsertIndexRef.current = idx;
                                  setDragIndex(idx);
                                  setDropInsertIndex(idx);
                                }}
                                title={t("setlistsExtra.dragToReorder")}
                                className="p-0.5 text-muted-foreground/70 hover:text-foreground cursor-grab active:cursor-grabbing touch-none shrink-0"
                              >
                                <GripVertical className="h-4 w-4" />
                              </button>
                            )}
                            <span className="text-xs font-bold text-muted-foreground w-5 text-right tabular-nums shrink-0">
                              {idx + 1}.
                            </span>

                            {/* Type badge icon */}
                            <span
                              className={`h-7 w-7 rounded-md flex items-center justify-center shrink-0 border ${
                                item.itemType === "bible"
                                  ? "bg-sky-500/10 text-sky-500 border-sky-500/30"
                                  : item.itemType === "alert"
                                    ? "bg-amber-500/10 text-amber-500 border-amber-500/30"
                                    : "bg-primary/10 text-primary border-primary/30"
                              }`}
                            >
                              {item.itemType === "bible" ? (
                                <BookOpen className="h-3.5 w-3.5" />
                              ) : item.itemType === "alert" ? (
                                <Bell className="h-3.5 w-3.5" />
                              ) : (
                                <Music className="h-3.5 w-3.5" />
                              )}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-xs font-semibold truncate">
                                  {item.songTitle}
                                </span>
                                {isProjected && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 px-1.5 py-0 text-[10px] font-semibold shrink-0">
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                    {t("header.liveBadge")}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                {item.sourceSubtitle && (
                                  <span className="text-[11px] text-muted-foreground truncate">
                                    {item.sourceSubtitle}
                                  </span>
                                )}
                                {item.itemType === "alert" && item.alertBody && (
                                  <span className="text-[11px] text-muted-foreground truncate max-w-[260px]">
                                    {item.alertBody}
                                  </span>
                                )}
                                {item.itemType === "song" && item.toneName && (
                                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                    {transposedTone
                                      ? `${item.toneName} → ${transposedTone}`
                                      : item.toneName}
                                  </Badge>
                                )}
                                {item.itemType === "song" && item.transposeSemitones !== 0 && (
                                  <Badge className="text-[10px] px-1.5 py-0">
                                    {item.transposeSemitones > 0
                                      ? `+${item.transposeSemitones}`
                                      : item.transposeSemitones}{" "}
                                    st
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Item actions */}
                          <div className="flex items-center gap-1 shrink-0 ml-auto flex-wrap">
                            {canEdit && item.itemType === "song" && (
                              <div className="inline-flex items-center rounded-full border border-border/70 bg-background overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateTranspose(idx, -1)}
                                  className="h-7 px-2 text-[11px] font-medium hover:bg-accent rounded-l-full transition-colors"
                                  title={t("setlistsExtra.transposeDownTooltip")}
                                >
                                  -1
                                </button>
                                {item.transposeSemitones !== 0 && (
                                  <button
                                    type="button"
                                    onClick={() => void handleUpdateTranspose(idx, "reset")}
                                    className="h-7 px-1.5 text-muted-foreground hover:text-foreground hover:bg-accent border-x border-border/60 transition-colors"
                                    title={t("setlistsExtra.transposeResetTooltip")}
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateTranspose(idx, 1)}
                                  className="h-7 px-2 text-[11px] font-medium hover:bg-accent rounded-r-full transition-colors"
                                  title={t("setlistsExtra.transposeUpTooltip")}
                                >
                                  +1
                                </button>
                              </div>
                            )}

                            {canEdit && (
                              <>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <RoundIconButton
                                      size="sm"
                                      active={Boolean(item.notes)}
                                      tone="amber"
                                      aria-label={
                                        item.notes
                                          ? t("setlistsExtra.editNote")
                                          : t("setlistsExtra.addNote")
                                      }
                                      onClick={() => {
                                        setEditingNoteIdx(idx);
                                        setEditingNoteDraft(item.notes ?? "");
                                      }}
                                    >
                                      <StickyNote className="h-3.5 w-3.5" />
                                    </RoundIconButton>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {item.notes
                                      ? t("setlistsExtra.editNote")
                                      : t("setlistsExtra.addNote")}
                                  </TooltipContent>
                                </Tooltip>

                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <RoundIconButton
                                      size="sm"
                                      disabled={idx === 0}
                                      aria-label={t("setlistsExtra.moveUpShort")}
                                      onClick={() => void handleMoveItem(idx, idx - 1)}
                                    >
                                      <ArrowUp className="h-3.5 w-3.5" />
                                    </RoundIconButton>
                                  </TooltipTrigger>
                                  <TooltipContent>{t("setlistsExtra.moveUpShort")}</TooltipContent>
                                </Tooltip>

                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <RoundIconButton
                                      size="sm"
                                      disabled={idx === selected.items.length - 1}
                                      aria-label={t("setlistsExtra.moveDownShort")}
                                      onClick={() => void handleMoveItem(idx, idx + 1)}
                                    >
                                      <ArrowDown className="h-3.5 w-3.5" />
                                    </RoundIconButton>
                                  </TooltipTrigger>
                                  <TooltipContent>{t("setlistsExtra.moveDownShort")}</TooltipContent>
                                </Tooltip>
                              </>
                            )}

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <RoundIconButton
                                  size="sm"
                                  active
                                  tone="primary"
                                  aria-label={t("setlistsExtra.projectBtn")}
                                  onClick={() => void handleProjectSetlistIndex(idx)}
                                >
                                  <Play className="h-3.5 w-3.5" />
                                </RoundIconButton>
                              </TooltipTrigger>
                              <TooltipContent>{t("setlistsExtra.projectDirectTooltip")}</TooltipContent>
                            </Tooltip>

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <RoundIconButton
                                  size="sm"
                                  aria-label={t("setlistsExtra.openInModule")}
                                  onClick={() => handleOpenInModule(item)}
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </RoundIconButton>
                              </TooltipTrigger>
                              <TooltipContent>{t("setlistsExtra.openInModule")}</TooltipContent>
                            </Tooltip>

                            {canEdit && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <RoundIconButton
                                    size="sm"
                                    tone="destructive"
                                    className="text-destructive hover:text-destructive hover:bg-destructive/15"
                                    aria-label={t("setlistsExtra.removeFromSetlist")}
                                    onClick={() => void handleRemoveItem(idx)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </RoundIconButton>
                                </TooltipTrigger>
                                <TooltipContent>{t("setlistsExtra.removeFromSetlist")}</TooltipContent>
                              </Tooltip>
                            )}
                          </div>
                        </div>

                        {/* Inline Note Display / Editor */}
                        {editingNoteIdx === idx ? (
                          <div className="pl-10 flex items-center gap-1.5">
                            <Input
                              value={editingNoteDraft}
                              onChange={(e) => setEditingNoteDraft(e.target.value)}
                              placeholder={t("setlistsExtra.notePlaceholder")}
                              autoFocus
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void handleSaveNote(idx);
                                } else if (e.key === "Escape") {
                                  setEditingNoteIdx(null);
                                }
                              }}
                            />
                            <Button
                              size="icon"
                              variant="outlinePrimary"
                              className="h-8 w-8 shrink-0"
                              onClick={() => void handleSaveNote(idx)}
                              title={t("setlistsExtra.saveNote")}
                            >
                              <Check className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 shrink-0"
                              onClick={() => setEditingNoteIdx(null)}
                              title={t("common.cancel")}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ) : item.notes ? (
                          <div
                            onClick={() => {
                              if (!canEdit) return;
                              setEditingNoteIdx(idx);
                              setEditingNoteDraft(item.notes ?? "");
                            }}
                            className={`ml-10 flex items-center gap-1.5 rounded-md bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 text-[11px] text-amber-700 dark:text-amber-300 ${
                              canEdit ? "cursor-pointer hover:bg-amber-500/15" : ""
                            }`}
                          >
                            <StickyNote className="h-3 w-3 shrink-0" />
                            <span className="truncate">{item.notes}</span>
                          </div>
                        ) : null}
                        </div>
                      </React.Fragment>
                    );
                  })}
                  {dragIndex !== null &&
                    dropInsertIndex === selected.items.length &&
                    dropInsertIndex !== dragIndex + 1 && (
                      <div className="relative flex items-center py-0.5 pointer-events-none">
                        <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                        <div className="h-0.5 flex-1 bg-primary rounded-full" />
                        <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                      </div>
                    )}
                  </>
                )}
              </div>
            </>
          )}
          </div>

          {/* RIGHT PANE: Full-height contrasting Resource Picker (Songs | Bible | Alerts) */}
          <div className="h-full min-h-0 flex flex-col overflow-hidden surface-side-pane">
          <div className="h-[56px] px-4 flex items-center gap-2 shrink-0">
            <Plus className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="text-xs font-semibold truncate">
              {t("setlistsExtra.addToServiceTitle")}
            </span>
          </div>
          <div className="px-4 pt-2.5 pb-2 shrink-0">
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/[0.06] dark:bg-black/35 p-1">
              <button
                type="button"
                onClick={() => setPickerTab("songs")}
                className={`flex items-center justify-center gap-1 h-7 rounded-lg text-[11px] font-semibold transition-colors ${
                  pickerTab === "songs"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/50"
                }`}
              >
                <Music className="h-3 w-3" />
                {t("setlistsExtra.tabSongs")}
              </button>
              <button
                type="button"
                onClick={() => setPickerTab("bible")}
                className={`flex items-center justify-center gap-1 h-7 rounded-lg text-[11px] font-semibold transition-colors ${
                  pickerTab === "bible"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/50"
                }`}
              >
                <BookOpen className="h-3 w-3" />
                {t("bible.title")}
              </button>
              <button
                type="button"
                onClick={() => setPickerTab("alerts")}
                className={`flex items-center justify-center gap-1 h-7 rounded-lg text-[11px] font-semibold transition-colors ${
                  pickerTab === "alerts"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/50"
                }`}
              >
                <Bell className="h-3 w-3" />
                {t("alerts.alertsTab")}
              </button>
            </div>
          </div>

          {/* SONGS PICKER */}
          {pickerTab === "songs" && (
            <>
              <div className="px-4 py-2 shrink-0">
                <Input
                  leftIcon={<Search />}
                  groupClassName="rounded-full"
                  value={songQuery}
                  onChange={(e) => setSongQuery(e.target.value)}
                  placeholder={t("setlistsExtra.searchSongsPlaceholder")}
                />
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/50">
                {filteredSongs.length === 0 ? (
                  <EmptyState
                    compact
                    icon={<SearchX className="h-5 w-5" />}
                    title={t("setlistsExtra.noSongsTitle")}
                    description={t("setlistsExtra.noSongsDesc")}
                  />
                ) : (
                  filteredSongs.map((song) => (
                    <div
                      key={song.uuid}
                      className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-accent/40 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">{song.title}</div>
                        <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground mt-0.5 truncate">
                          {song.sourceSubtitle && (
                            <span className="truncate">{song.sourceSubtitle}</span>
                          )}
                          {song.toneName && (
                            <span className="rounded bg-muted px-1 py-0 font-mono text-[10px] shrink-0">
                              {song.toneName}
                            </span>
                          )}
                        </div>
                      </div>
                      {(selected ? canEdit : true) && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 shrink-0 text-primary hover:bg-primary/15 hover:text-primary"
                          onClick={() => {
                            if (selected) {
                              void handleAddSong(song);
                            } else {
                              addToQuickQueue(song);
                              notifySuccess(
                                t("setlistsExtra.addedToQuickQueueTitle"),
                                t("setlistsExtra.addedToQuickQueueDesc", { title: song.title })
                              );
                            }
                          }}
                          title={
                            selected
                              ? t("setlistsExtra.addSongToService")
                              : t("setlistsExtra.addSongToQuickQueue")
                          }
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {/* BIBLE PICKER */}
          {pickerTab === "bible" && (
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
              {bibles.length === 0 ? (
                <EmptyState
                  compact
                  icon={<BookOpen className="h-5 w-5" />}
                  title={t("setlistsExtra.noBiblesTitle")}
                  description={t("setlistsExtra.noBiblesDesc")}
                />
              ) : (
                <>
                  <div className="space-y-1">
                    <Label className="block text-[11px]">
                      {t("setlistsExtra.bibleVersionLabel")}
                    </Label>
                    <select
                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                      value={selectedBibleCode}
                      onChange={(e) => setSelectedBibleCode(e.target.value)}
                    >
                      {bibles.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.code} — {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <Label className="block text-[11px]">{t("setlistsExtra.bookLabel")}</Label>
                    <select
                      className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                      value={selectedBookIndex}
                      onChange={(e) => {
                        setSelectedBookIndex(Number(e.target.value));
                        setSelectedChapter(1);
                      }}
                    >
                      {bibleBooks.map((b) => (
                        <option key={b.bookIndex} value={b.bookIndex}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <Label className="block text-[11px]">
                        {t("setlistsExtra.chapterLabel")}
                      </Label>
                      <select
                        className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                        value={selectedChapter}
                        onChange={(e) => setSelectedChapter(Number(e.target.value))}
                      >
                        {Array.from(
                          { length: currentBook?.totalChapters ?? 1 },
                          (_, i) => i + 1
                        ).map((ch) => (
                          <option key={ch} value={ch}>
                            {ch}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <Label className="block text-[11px]">
                        {t("setlistsExtra.fromVerseLabel")}
                      </Label>
                      <Input
                        type="number"
                        min={1}
                        max={chapterVerses.length || 176}
                        value={verseStart}
                        onChange={(e) => setVerseStart(e.target.value)}
                        placeholder="1"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="block text-[11px]">
                        {t("setlistsExtra.toVerseLabel")}
                      </Label>
                      <Input
                        type="number"
                        min={1}
                        max={chapterVerses.length || 176}
                        value={verseEnd}
                        onChange={(e) => setVerseEnd(e.target.value)}
                        placeholder={verseStart || t("setlistsExtra.endVersePlaceholder")}
                      />
                    </div>
                  </div>

                  {chapterVerses.length > 0 && (
                    <div className="rounded-md border border-border/70 bg-muted/25 p-2.5 text-[11px] text-muted-foreground space-y-1 max-h-40 overflow-y-auto">
                      <div className="font-semibold text-foreground">
                        {t("setlistsExtra.biblePreviewTitle", {
                          count: chapterVerses.length,
                          chapter: selectedChapter,
                        })}
                      </div>
                      {chapterVerses
                        .filter((v) => {
                          const s = verseStart.trim() ? Number(verseStart) : 1;
                          const e = verseEnd.trim()
                            ? Number(verseEnd)
                            : verseStart.trim()
                              ? s
                              : chapterVerses.length;
                          return v.verse >= s && v.verse <= Math.max(s, e);
                        })
                        .slice(0, 4)
                        .map((v) => (
                          <p key={v.verse} className="leading-snug">
                            <span className="font-semibold text-primary mr-1">{v.verse}</span>
                            {v.text}
                          </p>
                        ))}
                    </div>
                  )}

                  {canEdit && selected && (
                    <Button
                      variant="outlinePrimary"
                      size="sm"
                      className="w-full"
                      onClick={() => void handleAddBibleReading()}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {t("setlistsExtra.addBibleReadingBtn")}
                    </Button>
                  )}
                </>
              )}
            </div>
          )}

          {/* ALERTS PICKER */}
          {pickerTab === "alerts" && (
            <>
              <div className="px-3 py-2.5 border-b shrink-0">
                <Input
                  leftIcon={<Search />}
                  groupClassName="rounded-full"
                  value={alertQuery}
                  onChange={(e) => setAlertQuery(e.target.value)}
                  placeholder={t("setlistsExtra.searchAlertsPlaceholder")}
                />
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/50">
                {filteredAlerts.length === 0 ? (
                  <EmptyState
                    compact
                    icon={<Bell className="h-5 w-5" />}
                    title={t("setlistsExtra.noAlertsTitle")}
                    description={t("setlistsExtra.noAlertsDesc")}
                  />
                ) : (
                  filteredAlerts.map((alert) => (
                    <div
                      key={alert.uuid}
                      className="px-3 py-2.5 flex items-start justify-between gap-2 hover:bg-accent/40 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium truncate">{alert.title}</div>
                        <p className="text-[10px] text-muted-foreground line-clamp-2 mt-0.5">
                          {alert.text}
                        </p>
                      </div>
                      {canEdit && selected && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 shrink-0 text-primary hover:bg-primary/15 hover:text-primary"
                          onClick={() => void handleAddAlert(alert)}
                          title={t("setlistsExtra.addAlertToService")}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
          </div>
        </Card>
      </div>

      {/* Dedicated clean print sheet (only visible in @media print) */}
      {selected && (
        <div id="setlist-print-sheet" className="hidden">
          {church?.name && (
            <div style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "#6b7280", fontWeight: 600 }}>
              {church.name}
            </div>
          )}
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: "4px 0 6px", color: "#111827" }}>
            {selected.name}
          </h1>
          <div style={{ fontSize: 12, color: "#4b5563", marginBottom: 16, paddingBottom: 10, borderBottom: "1px solid #d1d5db" }}>
            {t("setlistsExtra.printDatePrefix", { date: formatDate(selected.serviceDate) })}{" "}
            &nbsp;•&nbsp;{" "}
            {selected.items.length === 1
              ? t("setlistsExtra.printElementOne")
              : t("setlistsExtra.printElementMany", { count: selected.items.length })}
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", fontSize: 11, textTransform: "uppercase", color: "#6b7280", padding: "8px 6px", borderBottom: "1px solid #d1d5db", width: 32 }}>#</th>
                <th style={{ textAlign: "left", fontSize: 11, textTransform: "uppercase", color: "#6b7280", padding: "8px 6px", borderBottom: "1px solid #d1d5db" }}>
                  {t("setlistsExtra.printColItem")}
                </th>
                <th style={{ textAlign: "right", fontSize: 11, textTransform: "uppercase", color: "#6b7280", padding: "8px 6px", borderBottom: "1px solid #d1d5db", width: 120 }}>
                  {t("setlistsExtra.printColKey")}
                </th>
              </tr>
            </thead>
            <tbody>
              {selected.items.map((item, idx) => {
                const kindLabel =
                  item.itemType === "bible"
                    ? t("bible.title")
                    : item.itemType === "alert"
                      ? t("setlistsExtra.kindAlert")
                      : t("setlistsExtra.kindSong");
                const transposed =
                  item.toneName && item.transposeSemitones !== 0
                    ? `${item.toneName} → ${transposeChord(item.toneName, item.transposeSemitones)} (${item.transposeSemitones > 0 ? `+${item.transposeSemitones}` : item.transposeSemitones} st)`
                    : item.toneName ?? "";
                return (
                  <tr key={item.uuid}>
                    <td style={{ padding: "10px 6px", borderBottom: "1px solid #e5e7eb", verticalAlign: "top", fontWeight: 700, color: "#6b7280", fontSize: 13 }}>
                      {idx + 1}
                    </td>
                    <td style={{ padding: "10px 6px", borderBottom: "1px solid #e5e7eb", verticalAlign: "top", fontSize: 13 }}>
                      <div style={{ fontWeight: 600, color: "#111827" }}>
                        <span style={{ display: "inline-block", fontSize: 10, fontWeight: 600, padding: "1px 6px", borderRadius: 4, background: "#f3f4f6", color: "#374151", marginRight: 6, border: "1px solid #d1d5db" }}>
                          {kindLabel}
                        </span>
                        {item.songTitle}
                      </div>
                      {item.sourceSubtitle && (
                        <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>
                          {item.sourceSubtitle}
                        </div>
                      )}
                      {item.itemType === "alert" && item.alertBody && (
                        <div style={{ fontSize: 11.5, color: "#6b7280", marginTop: 2 }}>
                          {item.alertBody}
                        </div>
                      )}
                      {item.notes && (
                        <div style={{ fontSize: 11.5, color: "#92400e", background: "#fef3c7", padding: "2px 6px", borderRadius: 4, display: "inline-block", marginTop: 4 }}>
                          {t("setlistsExtra.printNotePrefix", { note: item.notes })}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: "10px 6px", borderBottom: "1px solid #e5e7eb", verticalAlign: "top", fontWeight: 600, textAlign: "right", whiteSpace: "nowrap", fontSize: 13 }}>
                      {transposed}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Setlist Modal */}
      <Dialog open={formModalOpen} onOpenChange={setFormModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {formEditingUuid
                ? t("setlistsExtra.editModalTitle")
                : t("setlistsExtra.createModalTitle")}
            </DialogTitle>
            <DialogDescription>{t("setlistsExtra.formModalDesc")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitForm} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="block">{t("setlistsExtra.formNameLabel")}</Label>
              <Input
                leftIcon={<ListMusic />}
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder={t("setlistsExtra.formNamePlaceholder")}
                required
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="block">{t("setlistsExtra.formDateLabel")}</Label>
                {formDate && (
                  <button
                    type="button"
                    onClick={() => setFormDate("")}
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-destructive"
                  >
                    <X className="h-3 w-3" />
                    {t("setlistsExtra.removeDate")}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <Input
                  key={formDate ? "form-date-set" : "form-date-empty"}
                  leftIcon={<Calendar />}
                  type="date"
                  clearable={false}
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                />
                {formDate && (
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 shrink-0"
                    onClick={() => setFormDate("")}
                    title={t("setlistsExtra.clearDate")}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormModalOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={formSaving}>
                <Save className="h-4 w-4" />
                {formSaving
                  ? t("common.saving")
                  : formEditingUuid
                    ? t("setlistsExtra.saveChanges")
                    : t("setlistsExtra.createListBtn")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Duplicate Setlist Modal */}
      <Dialog open={dupModalOpen} onOpenChange={setDupModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("setlistsExtra.duplicateModalTitle")}</DialogTitle>
            <DialogDescription>
              {t("setlistsExtra.duplicateModalDesc", { name: dupSource?.name ?? "" })}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitDuplicate} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="block">{t("setlistsExtra.duplicateNameLabel")}</Label>
              <Input
                leftIcon={<CopyPlus />}
                value={dupName}
                onChange={(e) => setDupName(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="block">{t("setlistsExtra.duplicateDateLabel")}</Label>
                {dupDate && (
                  <button
                    type="button"
                    onClick={() => setDupDate("")}
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-destructive"
                  >
                    <X className="h-3 w-3" />
                    {t("setlistsExtra.removeDate")}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <Input
                  key={dupDate ? "dup-date-set" : "dup-date-empty"}
                  leftIcon={<Calendar />}
                  type="date"
                  clearable={false}
                  value={dupDate}
                  onChange={(e) => setDupDate(e.target.value)}
                />
                {dupDate && (
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 shrink-0"
                    onClick={() => setDupDate("")}
                    title={t("setlistsExtra.clearDate")}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDupModalOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={dupSaving}>
                <CopyPlus className="h-4 w-4" />
                {dupSaving ? t("setlistsExtra.duplicating") : t("setlistsExtra.duplicateSetlist")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      </PageContainer>
    </div>
  );
};
