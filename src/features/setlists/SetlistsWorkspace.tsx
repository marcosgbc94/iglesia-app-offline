import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bell,
  BookOpen,
  Calendar,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  CopyPlus,
  ExternalLink,
  FileDown,
  Film,
  GripVertical,
  Heart,
  History,
  List,
  ListMusic,
  MoreVertical,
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
  Youtube,
} from "lucide-react";
import { save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { api } from "@/lib/tauriApi";
import { toIntlLocale, useT } from "@/i18n";
import { transposeChord } from "@/lib/chordpro";
import { formatSongTitle } from "@/lib/utils";
import { projectSetlistSequenceItem } from "@/lib/setlistPlayback";
import { useHeaderActionsCollapse } from "@/lib/useHeaderActionsCollapse";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore, type QuickQueueItem } from "@/stores/useProjectionStore";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { InputGroupAddon } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/primitives";
import { PageContainer } from "@/components/ui/page-container";
import { openContextMenu, type ContextMenuEntry } from "@/components/ui/context-menu";
import { ShortcutKbd } from "@/components/ui/kbd";
import { TablePagination, useAutoPageSize } from "@/components/ui/table-pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { SidePaneTabBar } from "@/components/ui/side-pane-tabs";
import { SongAvatar, getContrastingTextColor } from "@/components/songs/SongAvatar";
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
    selectedSetlistUuid,
    setSelectedSetlistUuid,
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
  const [selectionMode, setSelectionMode] = useState(false);
  const [checkedUuids, setCheckedUuids] = useState<Set<string>>(() => new Set());
  const setlistsHeaderRef = useRef<HTMLDivElement | null>(null);
  const setlistsHeaderLeftRef = useRef<HTMLDivElement | null>(null);
  const setlistsHeaderCollapsed = useHeaderActionsCollapse(
    setlistsHeaderRef,
    setlistsHeaderLeftRef,
    {
      buttonCount: canEdit ? 2 : 0,
      buttonGap: 4,
      deps: [setlists.length, canEdit, locale],
    }
  );
  const [listQuery, setListQuery] = useState("");
  const [listFilterMonth, setListFilterMonth] = useState<string>("all");
  const [listFilterYear, setListFilterYear] = useState<string>("all");
  const [setlistPage, setSetlistPage] = useState(1);
  const listSearchInputRef = useRef<HTMLInputElement | null>(null);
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
  const [songQuickFilter, setSongQuickFilter] = useState<
    "all" | "favorites" | "audio" | "video" | "youtube"
  >("all");
  const [songPickerPage, setSongPickerPage] = useState(1);
  const songPickerSearchRef = useRef<HTMLInputElement | null>(null);
  const songPickerListRef = useRef<HTMLDivElement | null>(null);
  const { pageSize: songPickerPageSize } = useAutoPageSize(songPickerListRef, {
    rowHeight: 50,
    paddingY: 12,
    minRows: 5,
    fallback: 10,
    reattachKey: pickerTab,
  });
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [alertQuery, setAlertQuery] = useState("");
  const [alertPickerPage, setAlertPickerPage] = useState(1);
  const alertPickerSearchRef = useRef<HTMLInputElement | null>(null);
  const alertPickerListRef = useRef<HTMLDivElement | null>(null);
  const { pageSize: alertPickerPageSize } = useAutoPageSize(alertPickerListRef, {
    rowHeight: 54,
    paddingY: 12,
    minRows: 5,
    fallback: 10,
    reattachKey: pickerTab,
  });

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
  const [formSaveQuickQueue, setFormSaveQuickQueue] = useState(false);
  const [formName, setFormName] = useState("");
  const [formDate, setFormDate] = useState("");
  const [formSaving, setFormSaving] = useState(false);

  // Duplicate modal state
  const [dupModalOpen, setDupModalOpen] = useState(false);
  const [dupSource, setDupSource] = useState<Setlist | null>(null);
  const [dupName, setDupName] = useState("");
  const [dupDate, setDupDate] = useState("");
  const [dupSaving, setDupSaving] = useState(false);

  const [showTrash, setShowTrash] = useState(false);

  const loadAll = async (preferredUuid?: string | null, trash = showTrash) => {
    try {
      const [lists, songs, alertList, bibleList] = await Promise.all([
        api.listSetlists(trash),
        api.searchSongs({}),
        api.listAlerts(),
        api.listBibles(false),
      ]);
      setSetlists(lists);
      setAllSongs(songs);
      setAlerts(alertList);
      setBibles(bibleList);
      if (bibleList.length > 0 && !selectedBibleCode) {
        const defaultBible = bibleList.find((b) => b.isDefault) ?? bibleList[0];
        setSelectedBibleCode(defaultBible.code);
      }

      setSelected((prev) => {
        if (preferredUuid !== undefined) {
          return preferredUuid ? (lists.find((l) => l.uuid === preferredUuid) ?? null) : null;
        }
        const requestedUuid = useAppStore.getState().selectedSetlistUuid;
        if (requestedUuid) {
          const matched = lists.find((l) => l.uuid === requestedUuid);
          if (matched) return matched;
        }
        if (prev) {
          return lists.find((l) => l.uuid === prev.uuid) ?? null;
        }
        const activePb = useProjectionStore.getState().setlistPlayback;
        if (activePb && activePb.setlistUuid !== "quick") {
          return lists.find((l) => l.uuid === activePb.setlistUuid) ?? null;
        }
        return null;
      });
    } catch (err) {
      showErrorDialog(t("setlistsExtra.loadError"), String(err));
    }
  };

  useEffect(() => {
    void loadAll(undefined, showTrash);
  }, [showTrash]);

  useEffect(() => {
    if (!selectedSetlistUuid || setlists.length === 0) return;
    const match = setlists.find((l) => l.uuid === selectedSetlistUuid);
    if (match) {
      setSelected(match);
      setSelectedSetlistUuid(null);
    }
  }, [selectedSetlistUuid, setlists, setSelectedSetlistUuid]);

  useEffect(() => {
    const onOpenActiveSetlist = () => {
      const pb = useProjectionStore.getState().setlistPlayback;
      if (!pb) return;
      if (pb.setlistUuid === "quick") {
        setSelected(null);
        return;
      }
      const match = setlists.find((l) => l.uuid === pb.setlistUuid);
      if (match) setSelected(match);
    };
    window.addEventListener("himnario:open-active-setlist", onOpenActiveSetlist);
    return () => window.removeEventListener("himnario:open-active-setlist", onOpenActiveSetlist);
  }, [setlists]);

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

  const availableSetlistYears = useMemo(() => {
    const years = new Set<string>();
    for (const l of setlists) {
      const y = l.serviceDate?.slice(0, 4);
      if (y && /^\d{4}$/.test(y)) years.add(y);
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [setlists]);

  const monthOptions = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(toIntlLocale(locale), { month: "long" });
    return Array.from({ length: 12 }, (_, idx) => {
      const raw = fmt.format(new Date(2024, idx, 15));
      return {
        value: String(idx + 1).padStart(2, "0"),
        label: raw.charAt(0).toUpperCase() + raw.slice(1),
      };
    });
  }, [locale]);

  const hasListFilters =
    Boolean(listQuery.trim()) || listFilterMonth !== "all" || listFilterYear !== "all";

  const filteredSetlists = useMemo(() => {
    let list = setlists;
    if (listFilterYear !== "all") {
      list = list.filter((l) => l.serviceDate?.slice(0, 4) === listFilterYear);
    }
    if (listFilterMonth !== "all") {
      list = list.filter((l) => l.serviceDate?.slice(5, 7) === listFilterMonth);
    }
    const q = listQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        (l.serviceDate ?? "").toLowerCase().includes(q) ||
        l.items.some((i) => i.songTitle.toLowerCase().includes(q))
    );
  }, [setlists, listQuery, listFilterYear, listFilterMonth]);

  const paginatedSetlists = useMemo(
    () =>
      filteredSetlists.slice(
        (setlistPage - 1) * setlistPageSize,
        setlistPage * setlistPageSize
      ),
    [filteredSetlists, setlistPage, setlistPageSize]
  );

  const handleSearchToListKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    listRef: React.RefObject<HTMLDivElement | null>,
    itemSelector: string
  ) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = listRef.current?.querySelectorAll<HTMLElement>(itemSelector);
    if (!items || items.length === 0) return;
    e.preventDefault();
    const targetEl = e.key === "ArrowDown" ? items[0] : items[items.length - 1];
    targetEl.focus();
    targetEl.scrollIntoView({ block: "nearest" });
  };

  const handleListItemKeyDown = (
    e: React.KeyboardEvent<HTMLElement>,
    listRef: React.RefObject<HTMLDivElement | null>,
    itemSelector: string,
    searchRef: React.RefObject<HTMLInputElement | null>,
    onActivate: () => void
  ) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onActivate();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = Array.from(listRef.current?.querySelectorAll<HTMLElement>(itemSelector) ?? []);
    const idx = items.indexOf(e.currentTarget);
    if (idx < 0) return;
    e.preventDefault();
    if (e.key === "ArrowDown") {
      const next = items[idx + 1];
      if (next) {
        next.focus();
        next.scrollIntoView({ block: "nearest" });
      }
    } else {
      const prev = items[idx - 1];
      if (prev) {
        prev.focus();
        prev.scrollIntoView({ block: "nearest" });
      } else {
        searchRef.current?.focus();
      }
    }
  };

  const songByUuid = useMemo(() => {
    const map = new Map<string, SongSummary>();
    for (const s of allSongs) map.set(s.uuid, s);
    return map;
  }, [allSongs]);

  const bibleColorByCode = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of bibles) {
      if (b.color) map.set(b.code, b.color);
    }
    return map;
  }, [bibles]);

  const renderItemBadge = (item: Pick<SetlistItem, "itemType" | "songUuid" | "songTitle" | "bibleCode">) => {
    if (item.itemType === "song") {
      const meta = item.songUuid ? songByUuid.get(item.songUuid) : undefined;
      return (
        <SongAvatar
          size="sm"
          title={item.songTitle}
          color={meta?.songTypeColor}
          typeName={meta?.songTypeName}
          isMix={meta?.isMix}
          className="h-7 w-7 text-[10px]"
        />
      );
    }
    if (item.itemType === "bible") {
      const bibleColor = item.bibleCode ? bibleColorByCode.get(item.bibleCode) : undefined;
      if (bibleColor) {
        const fg = getContrastingTextColor(bibleColor);
        return (
          <span
            className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0 border shadow-xs"
            style={{
              backgroundColor: bibleColor,
              color: fg,
              borderColor:
                fg === "#0f172a" ? "rgba(15, 23, 42, 0.16)" : "rgba(255, 255, 255, 0.14)",
            }}
          >
            <BookOpen className="h-3.5 w-3.5" />
          </span>
        );
      }
      return (
        <span className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0 border bg-sky-500/10 text-sky-500 border-sky-500/30">
          <BookOpen className="h-3.5 w-3.5" />
        </span>
      );
    }
    return (
      <span className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0 border bg-amber-500/10 text-amber-500 border-amber-500/30">
        <Bell className="h-3.5 w-3.5" />
      </span>
    );
  };

  const songPickerCounts = useMemo(() => {
    let favorites = 0;
    let audio = 0;
    let video = 0;
    let youtube = 0;
    for (const s of allSongs) {
      if (s.isFavorite) favorites++;
      if (s.hasAudio) audio++;
      if (s.hasVideo) video++;
      if (s.hasYoutube) youtube++;
    }
    return { favorites, audio, video, youtube };
  }, [allSongs]);

  const filteredSongs = useMemo(() => {
    let list = allSongs;
    if (songQuickFilter === "favorites") {
      list = list.filter((s) => s.isFavorite);
    } else if (songQuickFilter === "audio") {
      list = list.filter((s) => s.hasAudio);
    } else if (songQuickFilter === "video") {
      list = list.filter((s) => s.hasVideo);
    } else if (songQuickFilter === "youtube") {
      list = list.filter((s) => s.hasYoutube);
    }
    const q = songQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.sourceSubtitle ?? "").toLowerCase().includes(q) ||
        (s.code ?? "").toLowerCase().includes(q) ||
        (s.authorsLabel ?? "").toLowerCase().includes(q) ||
        (s.toneName ?? "").toLowerCase().includes(q) ||
        (s.songTypeName ?? "").toLowerCase().includes(q)
    );
  }, [allSongs, songQuery, songQuickFilter]);

  useEffect(() => {
    setSongPickerPage(1);
  }, [songQuery, songQuickFilter]);

  const paginatedSongs = useMemo(
    () =>
      filteredSongs.slice(
        (songPickerPage - 1) * songPickerPageSize,
        songPickerPage * songPickerPageSize
      ),
    [filteredSongs, songPickerPage, songPickerPageSize]
  );

  const filteredAlerts = useMemo(() => {
    const q = alertQuery.trim().toLowerCase();
    if (!q) return alerts;
    return alerts.filter(
      (a) => a.title.toLowerCase().includes(q) || a.text.toLowerCase().includes(q)
    );
  }, [alerts, alertQuery]);

  useEffect(() => {
    setAlertPickerPage(1);
  }, [alertQuery]);

  const paginatedAlerts = useMemo(
    () =>
      filteredAlerts.slice(
        (alertPickerPage - 1) * alertPickerPageSize,
        alertPickerPage * alertPickerPageSize
      ),
    [filteredAlerts, alertPickerPage, alertPickerPageSize]
  );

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
    setFormSaveQuickQueue(false);
    setFormName("");
    setFormDate("");
    setFormModalOpen(true);
  };

  const openEditModal = (list: Setlist) => {
    setFormEditingUuid(list.uuid);
    setFormSaveQuickQueue(false);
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
      const itemsToSave = formSaveQuickQueue
        ? quickQueue.map(quickQueueItemToInput)
        : existing
          ? existing.items.map(toItemInput)
          : [];
      const saved = await api.saveSetlist({
        uuid: formEditingUuid ?? undefined,
        name: formName.trim(),
        serviceDate: formDate || null,
        items: itemsToSave,
      });
      if (formSaveQuickQueue) {
        clearQuickQueue();
        notifySuccess(
          t("setlistsExtra.quickQueueSavedTitle"),
          t("setlistsExtra.quickQueueSavedDesc", {
            name: saved.name,
            count: saved.items.length,
          })
        );
      } else {
        notifySuccess(
          formEditingUuid
            ? t("setlistsExtra.updatedTitle")
            : t("setlistsExtra.createdTitle"),
          t("setlistsExtra.savedDesc", { name: saved.name })
        );
      }
      setFormSaveQuickQueue(false);
      setFormModalOpen(false);
      await loadAll(saved.uuid);
    } catch (err) {
      showErrorDialog(
        formSaveQuickQueue ? t("setlistsExtra.quickQueueSaveError") : t("setlistsExtra.saveError"),
        String(err)
      );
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

  const handleRestoreSetlist = async (list: Setlist) => {
    try {
      await api.restoreSetlist(list.uuid);
      notifySuccess(t("setlistsExtra.restoredTitle"), list.name);
      await loadAll(undefined, showTrash);
    } catch (err) {
      showErrorDialog(t("setlistsExtra.restoreError"), err);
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
      setCheckedUuids((prev) => {
        if (!prev.has(list.uuid)) return prev;
        const next = new Set(prev);
        next.delete(list.uuid);
        return next;
      });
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
    if (!selectedBibleCode || !currentBook) return;
    const startNum = verseStart.trim() ? Math.max(1, Number(verseStart)) : null;
    const endNumRaw = verseEnd.trim() ? Number(verseEnd) : null;
    const endNum =
      startNum && endNumRaw && endNumRaw >= startNum ? endNumRaw : startNum;

    const refLabel = startNum
      ? endNum && endNum > startNum
        ? `${currentBook.name} ${selectedChapter}:${startNum}-${endNum}`
        : `${currentBook.name} ${selectedChapter}:${startNum}`
      : `${currentBook.name} ${selectedChapter}`;

    if (!selected) {
      const displayTitle = `${refLabel} (${selectedBibleCode})`;
      addToQuickQueue({
        uuid: `bible:${selectedBibleCode}:${currentBook.bookIndex}:${selectedChapter}:${startNum ?? 0}-${endNum ?? 0}`,
        title: displayTitle,
        itemType: "bible",
        bibleCode: selectedBibleCode,
        bibleBookIndex: currentBook.bookIndex,
        bibleBookName: currentBook.name,
        bibleChapter: selectedChapter,
        bibleVerseStart: startNum,
        bibleVerseEnd: endNum,
      });
      notifySuccess(
        t("setlistsExtra.addedToQuickQueueTitle"),
        t("setlistsExtra.addedToQuickQueueDesc", { title: displayTitle })
      );
      return;
    }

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
    if (!selected) {
      addToQuickQueue({
        uuid: `alert:${alert.uuid}`,
        title: alert.title,
        itemType: "alert",
        alertUuid: alert.uuid,
        alertText: alert.text,
      });
      notifySuccess(
        t("setlistsExtra.addedToQuickQueueTitle"),
        t("setlistsExtra.addedToQuickQueueDesc", { title: alert.title })
      );
      return;
    }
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

  const quickQueueItemToInput = (q: QuickQueueItem): SetlistItemInput => {
    const kind = q.itemType ?? "song";
    if (kind === "bible") {
      return {
        itemType: "bible",
        bibleCode: q.bibleCode ?? null,
        bibleBookIndex: q.bibleBookIndex ?? null,
        bibleBookName: q.bibleBookName ?? null,
        bibleChapter: q.bibleChapter ?? null,
        bibleVerseStart: q.bibleVerseStart ?? null,
        bibleVerseEnd: q.bibleVerseEnd ?? null,
        titleSnapshot: q.title,
        notes: null,
      };
    }
    if (kind === "alert") {
      return {
        itemType: "alert",
        alertUuid: q.alertUuid ?? null,
        titleSnapshot: q.title,
        bodySnapshot: q.alertText ?? null,
        notes: null,
      };
    }
    return {
      itemType: "song",
      songUuid: q.uuid,
      transposeSemitones: 0,
      titleSnapshot: q.title,
      notes: null,
    };
  };

  const quickQueueItemToSetlistItem = (q: QuickQueueItem, idx: number): SetlistItem => {
    const kind = q.itemType ?? "song";
    return {
      uuid: `quick-${q.uuid}`,
      setlistUuid: "quick",
      sortOrder: idx + 1,
      itemType: kind,
      songUuid: kind === "song" ? q.uuid : null,
      songTitle: q.title,
      transposeSemitones: 0,
      bibleCode: kind === "bible" ? (q.bibleCode ?? null) : null,
      bibleBookIndex: kind === "bible" ? (q.bibleBookIndex ?? null) : null,
      bibleBookName: kind === "bible" ? (q.bibleBookName ?? null) : null,
      bibleChapter: kind === "bible" ? (q.bibleChapter ?? null) : null,
      bibleVerseStart: kind === "bible" ? (q.bibleVerseStart ?? null) : null,
      bibleVerseEnd: kind === "bible" ? (q.bibleVerseEnd ?? null) : null,
      alertUuid: kind === "alert" ? (q.alertUuid ?? null) : null,
      alertBody: kind === "alert" ? (q.alertText ?? null) : null,
    };
  };

  // --- Quick Queue Actions ---
  const handleAppendQuickQueue = async () => {
    if (!selected || quickQueue.length === 0) return;
    const count = quickQueue.length;
    const nextItems: SetlistItemInput[] = [
      ...selected.items.map(toItemInput),
      ...quickQueue.map(quickQueueItemToInput),
    ];
    await persistSelectedItems(nextItems);
    clearQuickQueue();
    notifySuccess(
      t("setlistsExtra.quickQueueAppendedTitle"),
      t("setlistsExtra.quickQueueAppendedDesc", {
        count,
        name: selected.name,
      })
    );
  };

  const handleSaveQuickQueueAsSetlist = () => {
    if (quickQueue.length === 0) return;
    setFormEditingUuid(null);
    setFormSaveQuickQueue(true);
    setFormName("");
    setFormDate("");
    setFormModalOpen(true);
  };

  // --- Clean Up Related Open Items in Hymnal / Bible / Alerts ---
  const cleanupSetlistRelatedItems = (setlistUuid: string, items: SetlistItem[]) => {
    const proj = useProjectionStore.getState();
    if (proj.setlistPlayback?.setlistUuid === setlistUuid) {
      proj.clearScreen();
    }
    const app = useAppStore.getState();
    const songUuids = new Set(
      items.filter((i) => i.itemType === "song" && i.songUuid).map((i) => i.songUuid!)
    );
    if (app.selectedSongUuid && songUuids.has(app.selectedSongUuid)) {
      app.setSelectedSongUuid(null);
    }
    const alertUuids = items
      .filter((i) => i.itemType === "alert" && i.alertUuid)
      .map((i) => i.alertUuid!);
    if (alertUuids.length > 0) {
      if (app.selectedAlertUuid && alertUuids.includes(app.selectedAlertUuid)) {
        app.setSelectedAlertUuid(null);
      }
      window.dispatchEvent(
        new CustomEvent("himnario:close-alerts-if-matching", { detail: alertUuids })
      );
    }
    for (const reading of app.bibleReadings) {
      if (reading.id === "setlist-live-reading" || reading.id.startsWith("setlist-")) {
        app.closeBibleReading(reading.id);
      }
    }
  };

  const handleCloseSetlist = (listToClose?: Setlist | null) => {
    const target = listToClose ?? selected;
    if (target) {
      cleanupSetlistRelatedItems(target.uuid, target.items);
    }
    setSelected(null);
  };

  useEffect(() => {
    const onCloseActive = (e: Event) => {
      const tab = (e as CustomEvent<string>).detail;
      if (tab !== "setlists" || !selected) return;
      handleCloseSetlist(selected);
    };
    window.addEventListener("himnario:close-active-item", onCloseActive);
    return () => window.removeEventListener("himnario:close-active-item", onCloseActive);
  }, [selected]);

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
    const queueItems: SetlistItem[] = quickQueue.map(quickQueueItemToSetlistItem);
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
          <CardHeader ref={setlistsHeaderRef} className="h-[56px] py-0">
            <div ref={setlistsHeaderLeftRef} className="flex items-center gap-2 min-w-0">
              <ListMusic className="h-4 w-4 text-primary shrink-0" />
              <CardTitle className="truncate">{t("setlists.title")}</CardTitle>
              <span className="inline-flex items-center justify-center rounded-full bg-background/80 border border-border/70 px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground tabular-nums shrink-0">
                {filteredSetlists.length}
              </span>
            </div>
            {canEdit &&
              (setlistsHeaderCollapsed ? (
                <div className="flex items-center shrink-0">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <RoundIconButton
                        size="sm"
                        active={selectionMode}
                        tone="primary"
                        title={t("alertsExtra.moreOptions")}
                        aria-label={t("alertsExtra.moreOptions")}
                      >
                        <MoreVertical className="h-3.5 w-3.5" />
                      </RoundIconButton>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52">
                      <DropdownMenuItem onSelect={openCreateModal}>
                        <Plus className="h-4 w-4 text-primary" />
                        <span>{t("setlists.newSetlist")}</span>
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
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
                          {selectionMode
                            ? t("setlistsExtra.exitSelection")
                            : t("setlistsExtra.selectSetlists")}
                        </span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ) : (
                <div className="flex items-center gap-1 shrink-0">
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
                    title={
                      selectionMode
                        ? t("setlistsExtra.exitSelection")
                        : t("setlistsExtra.selectSetlists")
                    }
                    aria-label={
                      selectionMode
                        ? t("setlistsExtra.exitSelection")
                        : t("setlistsExtra.selectSetlists")
                    }
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                  </RoundIconButton>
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
                </div>
              ))}
          </CardHeader>

          <div className="px-3.5 pt-2.5 pb-2 space-y-2 shrink-0">
            <div className="relative">
              <Input
                ref={listSearchInputRef}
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
                onKeyDown={(e) =>
                  handleSearchToListKeyDown(e, setlistsListRef, '[data-setlist-item="true"]')
                }
                placeholder={t("setlistsExtra.searchPlaceholder")}
              />
              {listQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setListQuery("");
                    setSetlistPage(1);
                  }}
                  aria-label={t("hymnalExtra.clearBtn")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Month & Year filters */}
            <div className="flex items-center gap-1.5">
              <Select
                value={listFilterMonth}
                onValueChange={(val) => {
                  setListFilterMonth(val);
                  setSetlistPage(1);
                }}
              >
                <SelectTrigger className="h-7 flex-1 min-w-0 rounded-full text-[11px] px-2.5 gap-1">
                  <Calendar className="h-3 w-3 text-muted-foreground shrink-0" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">
                    {t("setlistsExtra.allMonths")}
                  </SelectItem>
                  {monthOptions.map((m) => (
                    <SelectItem key={m.value} value={m.value} className="text-xs">
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={listFilterYear}
                onValueChange={(val) => {
                  setListFilterYear(val);
                  setSetlistPage(1);
                }}
              >
                <SelectTrigger className="h-7 w-[112px] shrink-0 rounded-full text-[11px] px-2.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" className="text-xs">
                    {t("setlistsExtra.allYears")}
                  </SelectItem>
                  {availableSetlistYears.map((y) => (
                    <SelectItem key={y} value={y} className="text-xs tabular-nums">
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {canEdit && (
                <RoundIconButton
                  type="button"
                  size="sm"
                  active={showTrash}
                  tone={showTrash ? "amber" : "default"}
                  title={
                    showTrash
                      ? t("churchAdmin.viewActiveTooltip")
                      : t("churchAdmin.viewTrashTooltip")
                  }
                  aria-label={
                    showTrash
                      ? t("churchAdmin.viewActiveTooltip")
                      : t("churchAdmin.viewTrashTooltip")
                  }
                  onClick={() => {
                    setShowTrash((prev) => !prev);
                    setSelected(null);
                    setCheckedUuids(new Set());
                    setSetlistPage(1);
                  }}
                >
                  <History className="h-3.5 w-3.5" />
                </RoundIconButton>
              )}

              {(listFilterMonth !== "all" || listFilterYear !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setListFilterMonth("all");
                    setListFilterYear("all");
                    setSetlistPage(1);
                  }}
                  title={t("hymnalExtra.clearFiltersBtn")}
                  aria-label={t("hymnalExtra.clearFiltersBtn")}
                  className="h-7 w-7 rounded-full border border-border/70 bg-background hover:bg-accent text-muted-foreground hover:text-foreground inline-flex items-center justify-center shrink-0 transition-colors"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div ref={setlistsListRef} className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
            {/* Pinned Temporary Quick Queue entry (opens in main center panel) */}
            {quickQueue.length > 0 && (() => {
              const isQuickActive = !selected;
              const qSongs = quickQueue.filter((i) => (i.itemType ?? "song") === "song").length;
              const qBible = quickQueue.filter((i) => i.itemType === "bible").length;
              const qAlerts = quickQueue.filter((i) => i.itemType === "alert").length;
              return (
                <div
                  data-setlist-item="true"
                  role="button"
                  tabIndex={0}
                  aria-selected={isQuickActive}
                  onClick={() => setSelected(null)}
                  onKeyDown={(e) =>
                    handleListItemKeyDown(
                      e,
                      setlistsListRef,
                      '[data-setlist-item="true"]',
                      listSearchInputRef,
                      () => setSelected(null)
                    )
                  }
                  className={`rounded-xl px-3 py-2.5 cursor-pointer transition-all flex items-center justify-between gap-2 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    isQuickActive
                      ? "bg-primary/15 border-primary/35 shadow-sm"
                      : "border-border/60 bg-muted/25 hover:bg-accent/50"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <ListMusic className="h-3.5 w-3.5 text-primary shrink-0" />
                      <span className="text-xs font-semibold truncate">
                        {t("setlistsExtra.quickQueueTitle")}
                      </span>
                      <span className="rounded-full bg-background/80 border border-border/70 px-1.5 py-0 text-[10px] font-medium text-muted-foreground tabular-nums shrink-0">
                        {quickQueue.length}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                      {qSongs > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <Music className="h-2.5 w-2.5 text-primary" />
                          {qSongs}
                        </span>
                      )}
                      {qBible > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <BookOpen className="h-2.5 w-2.5 text-sky-500" />
                          {qBible}
                        </span>
                      )}
                      {qAlerts > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <Bell className="h-2.5 w-2.5 text-amber-500" />
                          {qAlerts}
                        </span>
                      )}
                    </div>
                  </div>
                  {canEdit && selected && (
                    <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <RoundIconButton
                            size="sm"
                            active
                            tone="primary"
                            aria-label={t("setlistsExtra.addToSetlistTooltip")}
                            onClick={() => void handleAppendQuickQueue()}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </RoundIconButton>
                        </TooltipTrigger>
                        <TooltipContent>{t("setlistsExtra.addToSetlistTooltip")}</TooltipContent>
                      </Tooltip>
                    </div>
                  )}
                </div>
              );
            })()}

            {paginatedSetlists.length === 0 ? (
              quickQueue.length === 0 || hasListFilters ? (
                <div className="h-full flex items-center justify-center p-3">
                  <EmptyState
                    compact
                    icon={hasListFilters ? <SearchX className="h-5 w-5" /> : <ListMusic className="h-5 w-5" />}
                    title={
                      hasListFilters
                        ? t("setlistsExtra.noMatchesTitle")
                        : t("setlistsExtra.emptyListTitle")
                    }
                    description={
                      hasListFilters
                        ? t("setlistsExtra.noMatchesDesc")
                        : t("setlistsExtra.emptyListDesc")
                    }
                    action={
                      hasListFilters ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outlinePrimary"
                          className="h-7 text-[11px]"
                          onClick={() => {
                            setListQuery("");
                            setListFilterMonth("all");
                            setListFilterYear("all");
                            setSetlistPage(1);
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> {t("hymnalExtra.clearFiltersBtn")}
                        </Button>
                      ) : canEdit ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outlinePrimary"
                          className="h-7 text-[11px]"
                          onClick={openCreateModal}
                        >
                          <Plus className="h-3.5 w-3.5" /> {t("setlists.newSetlist")}
                        </Button>
                      ) : undefined
                    }
                  />
                </div>
              ) : null
            ) : (
              paginatedSetlists.map((list) => {
                const isSelected = selected?.uuid === list.uuid;
                const isChecked = checkedUuids.has(list.uuid);
                const songsCount = list.items.filter((i) => i.itemType === "song").length;
                const bibleCount = list.items.filter((i) => i.itemType === "bible").length;
                const alertCount = list.items.filter((i) => i.itemType === "alert").length;

                return (
                  <div
                    key={list.uuid}
                    data-setlist-item="true"
                    role="button"
                    tabIndex={0}
                    aria-selected={isSelected}
                    onClick={() => (isSelected ? handleCloseSetlist(list) : setSelected(list))}
                    onKeyDown={(e) =>
                      handleListItemKeyDown(
                        e,
                        setlistsListRef,
                        '[data-setlist-item="true"]',
                        listSearchInputRef,
                        () => (isSelected ? handleCloseSetlist(list) : setSelected(list))
                      )
                    }
                    onContextMenu={(e) => {
                      const items: ContextMenuEntry[] = [
                        {
                          label: isSelected
                            ? t("setlistsExtra.closeSelection")
                            : t("setlistsExtra.openSetlist"),
                          icon: <ListMusic />,
                          onSelect: () => (isSelected ? handleCloseSetlist(list) : setSelected(list)),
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
                    className={`rounded-xl px-3 py-2.5 cursor-pointer transition-all flex items-center gap-2.5 border ${
                      isSelected
                        ? "bg-primary/15 border-primary/35 shadow-sm"
                        : "border-transparent hover:bg-accent/50"
                    }`}
                  >
                    {selectionMode && canEdit && (
                      <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={isChecked}
                          aria-label={t("setlistsExtra.selectSetlistAria", { name: list.name })}
                          onCheckedChange={(checked) => {
                            setCheckedUuids((prev) => {
                              const next = new Set(prev);
                              if (checked === true) {
                                next.add(list.uuid);
                              } else {
                                next.delete(list.uuid);
                              }
                              return next;
                            });
                          }}
                        />
                      </div>
                    )}
                    <div
                      className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected
                          ? "bg-primary/20 text-primary"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      <ListMusic className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold truncate">{list.name}</div>
                      <div className="flex items-center gap-2 text-[10.5px] text-muted-foreground mt-0.5 flex-wrap">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-2.5 w-2.5 shrink-0" />
                          <span>{formatDate(list.serviceDate)}</span>
                        </span>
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
                      <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              aria-label={t("hymnalExtra.optionsTitle")}
                              className="h-7 w-7 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                            >
                              <MoreVertical className="h-3.5 w-3.5" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            {showTrash ? (
                              <DropdownMenuItem onSelect={() => void handleRestoreSetlist(list)}>
                                <RotateCcw className="h-3.5 w-3.5 text-primary" />
                                <span>{t("churchAdmin.restoreBtn")}</span>
                              </DropdownMenuItem>
                            ) : (
                              <>
                                <DropdownMenuItem onSelect={() => openEditModal(list)}>
                                  <SquarePen className="h-3.5 w-3.5" />
                                  <span>{t("setlistsExtra.editNameAndDateShort")}</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => openDuplicateModal(list)}>
                                  <CopyPlus className="h-3.5 w-3.5" />
                                  <span>{t("setlistsExtra.duplicateSetlist")}</span>
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onSelect={() => void handleDeleteSetlist(list)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>{t("setlistsExtra.deleteSetlist")}</span>
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Contextual Bulk Action Bar when setlists are checked */}
          {canEdit && checkedUuids.size > 0 && (
            <div className="px-3 py-2 border-t border-primary/20 bg-primary/10 flex items-center justify-between gap-2 text-xs shrink-0">
              <span className="font-semibold text-primary tabular-nums truncate min-w-0">
                {checkedUuids.size === 1
                  ? t("setlistsExtra.bulkSelectedOne")
                  : t("setlistsExtra.bulkSelectedMany", { count: checkedUuids.size })}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <RoundIconButton
                  size="sm"
                  active
                  tone="destructive"
                  title={t("common.delete")}
                  aria-label={t("common.delete")}
                  onClick={async () => {
                    const count = checkedUuids.size;
                    const ok = await confirmAction({
                      title:
                        count === 1
                          ? t("setlistsExtra.bulkDeleteTitleOne")
                          : t("setlistsExtra.bulkDeleteTitleMany", { count }),
                      description: t("setlistsExtra.bulkDeleteDesc"),
                      confirmLabel: t("common.delete"),
                      variant: "destructive",
                    });
                    if (!ok) return;
                    const uuidsToDelete = Array.from(checkedUuids);
                    const deletedUuids: string[] = [];
                    try {
                      for (const uuid of uuidsToDelete) {
                        await api.deleteSetlist(uuid);
                        deletedUuids.push(uuid);
                      }
                      const deletedSet = new Set(deletedUuids);
                      setCheckedUuids(new Set());
                      notifySuccess(
                        t("setlistsExtra.bulkDeleteSuccessTitle"),
                        t("setlistsExtra.bulkDeleteSuccessDesc", { count: deletedUuids.length })
                      );
                      await loadAll(
                        selected && deletedSet.has(selected.uuid) ? null : selected?.uuid
                      );
                    } catch (err) {
                      if (deletedUuids.length > 0) {
                        const deletedSet = new Set(deletedUuids);
                        setCheckedUuids((prev) => {
                          const next = new Set(prev);
                          for (const u of deletedUuids) next.delete(u);
                          return next;
                        });
                        await loadAll(
                          selected && deletedSet.has(selected.uuid) ? null : selected?.uuid
                        );
                      }
                      showErrorDialog(t("setlistsExtra.bulkDeleteError"), String(err));
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </RoundIconButton>

                <RoundIconButton
                  size="sm"
                  title={t("setlistsExtra.clearSelection")}
                  aria-label={t("setlistsExtra.clearSelection")}
                  onClick={() => setCheckedUuids(new Set())}
                >
                  <X className="h-3.5 w-3.5" />
                </RoundIconButton>
              </div>
            </div>
          )}

          <TablePagination
            totalItems={filteredSetlists.length}
            page={setlistPage}
            pageSize={setlistPageSize}
            onPageChange={setSetlistPage}
            compact
          />
        </Card>

        {/* UNIFIED CONTENT CARD: Active Setlist Order / Quick Queue + Floating Resource Picker */}
        <Card className="h-full min-h-0 min-w-0 grid grid-cols-[minmax(0,1fr)_clamp(280px,21vw,400px)] gap-2 overflow-hidden">
          <div className="min-w-0 min-h-0 flex flex-col overflow-hidden">
          {!selected ? (
            quickQueue.length > 0 ? (
              <>
                <CardHeader className="min-h-[60px] py-2.5 gap-3 flex-nowrap items-center justify-between">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <ListMusic className="h-4 w-4 text-primary shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <h2 className="text-sm font-bold truncate">
                          {t("setlistsExtra.quickQueueTitle")}
                        </h2>
                        <span className="inline-flex items-center rounded-full bg-background/80 border border-border/70 px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground tabular-nums shrink-0">
                          {quickQueue.length === 1
                            ? t("setlistsExtra.itemCountOne")
                            : t("setlistsExtra.itemCountMany", { count: quickQueue.length })}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                        {t("setlistsExtra.quickQueueSubtitle")}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {canEdit && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            size="sm"
                            className="h-8 text-xs"
                            onClick={() => void handleSaveQuickQueueAsSetlist()}
                          >
                            <Save className="h-3.5 w-3.5" />
                            {t("common.save")}
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>{t("setlistsExtra.saveQuickQueueTooltip")}</TooltipContent>
                      </Tooltip>
                    )}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <RoundIconButton
                          tone="destructive"
                          className="text-destructive hover:text-destructive hover:bg-destructive/15"
                          aria-label={t("setlistsExtra.clearBtn")}
                          onClick={async () => {
                            const ok = await confirmAction({
                              title: t("setlistsExtra.clearQuickQueueTitle"),
                              description: t("setlistsExtra.clearQuickQueueDesc"),
                              confirmLabel: t("setlistsExtra.clearBtn"),
                              variant: "destructive",
                            });
                            if (ok) {
                              cleanupSetlistRelatedItems(
                                "quick",
                                quickQueue.map(quickQueueItemToSetlistItem)
                              );
                              clearQuickQueue();
                            }
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </RoundIconButton>
                      </TooltipTrigger>
                      <TooltipContent>{t("setlistsExtra.clearBtn")}</TooltipContent>
                    </Tooltip>
                  </div>
                </CardHeader>
                <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2">
                  {quickQueue.map((qItem, idx) => {
                    const asSetlistItem = quickQueueItemToSetlistItem(qItem, idx);
                    return (
                      <div
                        key={qItem.uuid}
                        className="rounded-lg border border-border/80 bg-card p-3 flex flex-wrap items-center justify-between gap-2 hover:bg-accent/25 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-[180px] flex-1">
                          <span className="text-xs font-bold text-muted-foreground w-5 text-right tabular-nums shrink-0">
                            {idx + 1}.
                          </span>
                          {renderItemBadge(asSetlistItem)}
                          <span className="text-xs font-semibold truncate">
                            {(qItem.itemType ?? "song") === "song"
                              ? formatSongTitle(qItem.title)
                              : qItem.title}
                          </span>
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
                <div className="border-t border-border/60 px-4 py-2.5 flex items-center justify-end shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() => void handleProjectQuickQueueIndex(0)}
                  >
                    <Play className="h-3.5 w-3.5" />
                    {t("common.project")}
                  </Button>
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
              <CardHeader className="min-h-[60px] py-2.5 gap-3 flex-nowrap items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <ListMusic className="h-4 w-4 text-primary shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <h2 className="text-sm font-bold truncate">{selected.name}</h2>
                      <span className="inline-flex items-center rounded-full bg-background/80 border border-border/70 px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground tabular-nums shrink-0">
                        {selected.items.length === 1
                          ? t("setlistsExtra.itemCountOne")
                          : t("setlistsExtra.itemCountMany", { count: selected.items.length })}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5 truncate">
                      <Calendar className="h-3 w-3 shrink-0" />
                      <span className="truncate">{formatDate(selected.serviceDate)}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {/* Live sequence navigation across setlist items */}
                  {selected.items.length > 0 && (
                    <>
                      <div className="inline-flex items-center rounded-full border border-border/80 bg-muted/40 p-0.5">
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
                      <span className="h-4 w-px bg-border/80 mx-0.5 shrink-0" aria-hidden="true" />
                    </>
                  )}

                  {/* Full icon toolbar on wide screens */}
                  <div className="hidden 2xl:flex items-center gap-1.5 shrink-0">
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
                        <span className="h-4 w-px bg-border/80 mx-0.5 shrink-0" aria-hidden="true" />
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
                  </div>

                  {/* Compact 3-dot menu on smaller screens */}
                  <div className="flex 2xl:hidden items-center shrink-0">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <RoundIconButton
                          size="sm"
                          title={t("hymnalExtra.optionsTitle")}
                          aria-label={t("hymnalExtra.optionsTitle")}
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </RoundIconButton>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        {canEdit && (
                          <>
                            <DropdownMenuItem onSelect={() => openEditModal(selected)}>
                              <SquarePen className="h-3.5 w-3.5" />
                              <span>{t("setlistsExtra.editNameAndDate")}</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => openDuplicateModal(selected)}>
                              <CopyPlus className="h-3.5 w-3.5" />
                              <span>{t("setlistsExtra.duplicateSetlist")}</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                          </>
                        )}
                        <DropdownMenuItem onSelect={() => void handleCopyWhatsapp()}>
                          <Copy className="h-3.5 w-3.5" />
                          <span>{t("setlistsExtra.copySummary")}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => void handlePrintSetlist()}>
                          <Printer className="h-3.5 w-3.5" />
                          <span>{t("setlistsExtra.printSetlist")}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => void handleExportPdf()}>
                          <FileDown className="h-3.5 w-3.5" />
                          <span>{t("setlistsExtra.exportPdf")}</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <span className="h-4 w-px bg-border/80 mx-0.5 shrink-0" aria-hidden="true" />
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        onClick={() => handleCloseSetlist(selected)}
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
                            {renderItemBadge(item)}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-xs font-semibold truncate">
                                  {item.itemType === "song"
                                    ? formatSongTitle(item.songTitle)
                                    : item.songTitle}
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
                              </div>
                            </div>
                          </div>

                          {/* Item actions */}
                          <div className="flex items-center gap-1 shrink-0 ml-auto flex-wrap">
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
              {selected.items.length > 0 && (
                <div className="border-t border-border/60 px-4 py-2.5 flex items-center justify-end shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() =>
                      void handleProjectSetlistIndex(
                        activeProjectedIndex >= 0 ? activeProjectedIndex : 0
                      )
                    }
                  >
                    <Play className="h-3.5 w-3.5" />
                    {t("common.project")}
                  </Button>
                </div>
              )}
            </>
          )}
          </div>

          {/* RIGHT PANE: Floating rounded Resource Picker (Songs | Bible | Alerts) */}
          <div className="relative z-10 min-h-0 m-2.5 ml-0 rounded-2xl flex flex-col overflow-hidden surface-side-pane">
            <div className="h-9 px-3.5 pt-1 flex items-center gap-2 shrink-0">
              <Plus className="h-3.5 w-3.5 text-primary shrink-0" />
              <span className="text-xs font-semibold truncate">
                {t("setlistsExtra.addToServiceTitle")}
              </span>
            </div>
            <SidePaneTabBar
              fullWidth
              tabs={[
                {
                  id: "songs",
                  label: t("setlistsExtra.tabSongs"),
                  icon: <Music className="h-3.5 w-3.5 shrink-0" />,
                },
                {
                  id: "bible",
                  label: t("bible.title"),
                  icon: <BookOpen className="h-3.5 w-3.5 shrink-0" />,
                },
                {
                  id: "alerts",
                  label: t("alerts.alertsTab"),
                  icon: <Bell className="h-3.5 w-3.5 shrink-0" />,
                },
              ]}
              activeTab={pickerTab}
              onTabChange={setPickerTab}
            />

          {/* SONGS PICKER */}
          {pickerTab === "songs" && (
            <>
              <div className="px-3.5 pt-2.5 pb-1.5 space-y-2 shrink-0">
                <div className="relative">
                  <Input
                    ref={songPickerSearchRef}
                    leftIcon={<Search />}
                    groupClassName="rounded-full"
                    value={songQuery}
                    onChange={(e) => setSongQuery(e.target.value)}
                    onKeyDown={(e) =>
                      handleSearchToListKeyDown(e, songPickerListRef, '[data-picker-song-item="true"]')
                    }
                    placeholder={t("setlistsExtra.searchSongsPlaceholder")}
                  />
                  {songQuery && (
                    <button
                      type="button"
                      onClick={() => setSongQuery("")}
                      aria-label={t("hymnalExtra.clearBtn")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Quick filter pills (uniform height & compact styling) */}
                <div className="flex items-center gap-1 flex-wrap">
                  <button
                    type="button"
                    title={t("hymnal.allSongs")}
                    onClick={() => setSongQuickFilter("all")}
                    className={`h-6 px-2 leading-none box-border rounded-full text-[11px] font-medium inline-flex items-center justify-center gap-1 border transition-colors ${
                      songQuickFilter === "all"
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                    }`}
                  >
                    <List className="h-3 w-3 shrink-0" />
                    <span className="tabular-nums">{allSongs.length}</span>
                  </button>

                  <button
                    type="button"
                    title={t("hymnal.favorites")}
                    onClick={() =>
                      setSongQuickFilter(songQuickFilter === "favorites" ? "all" : "favorites")
                    }
                    className={`h-6 px-2 leading-none box-border rounded-full text-[11px] font-medium inline-flex items-center justify-center gap-1 border transition-colors ${
                      songQuickFilter === "favorites"
                        ? "bg-rose-500 text-white border-rose-500"
                        : "bg-background border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                    }`}
                  >
                    <Heart
                      className={`h-3 w-3 shrink-0 ${
                        songQuickFilter === "favorites" ? "fill-white" : "text-rose-500"
                      }`}
                    />
                    <span className="tabular-nums">{songPickerCounts.favorites}</span>
                  </button>

                  {songPickerCounts.audio > 0 && (
                    <button
                      type="button"
                      title={t("hymnalExtra.filterOnlyAudio")}
                      onClick={() =>
                        setSongQuickFilter(songQuickFilter === "audio" ? "all" : "audio")
                      }
                      className={`h-6 px-2 leading-none box-border rounded-full text-[11px] font-medium inline-flex items-center justify-center gap-1 border transition-colors ${
                        songQuickFilter === "audio"
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-background border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                      }`}
                    >
                      <Music
                        className={`h-3 w-3 shrink-0 ${
                          songQuickFilter === "audio" ? "text-white" : "text-emerald-500"
                        }`}
                      />
                      <span className="tabular-nums">{songPickerCounts.audio}</span>
                    </button>
                  )}

                  {songPickerCounts.video > 0 && (
                    <button
                      type="button"
                      title={t("hymnalExtra.filterOnlyVideo")}
                      onClick={() =>
                        setSongQuickFilter(songQuickFilter === "video" ? "all" : "video")
                      }
                      className={`h-6 px-2 leading-none box-border rounded-full text-[11px] font-medium inline-flex items-center justify-center gap-1 border transition-colors ${
                        songQuickFilter === "video"
                          ? "bg-sky-600 text-white border-sky-600"
                          : "bg-background border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                      }`}
                    >
                      <Film
                        className={`h-3 w-3 shrink-0 ${
                          songQuickFilter === "video" ? "text-white" : "text-sky-500"
                        }`}
                      />
                      <span className="tabular-nums">{songPickerCounts.video}</span>
                    </button>
                  )}

                  {songPickerCounts.youtube > 0 && (
                    <button
                      type="button"
                      title={t("hymnalExtra.filterOnlyYoutube")}
                      onClick={() =>
                        setSongQuickFilter(songQuickFilter === "youtube" ? "all" : "youtube")
                      }
                      className={`h-6 px-2 leading-none box-border rounded-full text-[11px] font-medium inline-flex items-center justify-center gap-1 border transition-colors ${
                        songQuickFilter === "youtube"
                          ? "bg-red-600 text-white border-red-600"
                          : "bg-background border-border text-muted-foreground hover:bg-accent hover:text-foreground"
                      }`}
                    >
                      <Youtube
                        className={`h-3 w-3 shrink-0 ${
                          songQuickFilter === "youtube" ? "text-white" : "text-red-500"
                        }`}
                      />
                      <span className="tabular-nums">{songPickerCounts.youtube}</span>
                    </button>
                  )}
                </div>
              </div>

              <div ref={songPickerListRef} className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
                {filteredSongs.length === 0 ? (
                  <div className="h-full flex items-center justify-center p-3">
                    <EmptyState
                      compact
                      icon={<SearchX className="h-5 w-5" />}
                      title={t("setlistsExtra.noSongsTitle")}
                      description={t("setlistsExtra.noSongsDesc")}
                      action={
                        songQuery.trim() || songQuickFilter !== "all" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outlinePrimary"
                            className="h-7 text-[11px]"
                            onClick={() => {
                              setSongQuery("");
                              setSongQuickFilter("all");
                            }}
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> {t("hymnalExtra.clearFiltersBtn")}
                          </Button>
                        ) : undefined
                      }
                    />
                  </div>
                ) : (
                  paginatedSongs.map((song) => {
                    const subtitle =
                      song.sourceSubtitle?.trim() || song.authorsLabel?.trim() || null;
                    return (
                      <div
                        key={song.uuid}
                        data-picker-song-item="true"
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) =>
                          handleListItemKeyDown(
                            e,
                            songPickerListRef,
                            '[data-picker-song-item="true"]',
                            songPickerSearchRef,
                            () => {
                              if (selected ? canEdit : true) {
                                if (selected) {
                                  void handleAddSong(song);
                                } else {
                                  addToQuickQueue(song);
                                  notifySuccess(
                                    t("setlistsExtra.addedToQuickQueueTitle"),
                                    t("setlistsExtra.addedToQuickQueueDesc", { title: song.title })
                                  );
                                }
                              }
                            }
                          )
                        }
                        className="rounded-xl px-2.5 py-2 flex items-center gap-2.5 border border-transparent hover:bg-accent/50 hover:border-border/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
                      >
                        <SongAvatar
                          size="sm"
                          title={song.title}
                          color={song.songTypeColor}
                          typeName={song.songTypeName}
                          isMix={song.isMix}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-semibold truncate">
                              {formatSongTitle(song.title)}
                            </span>
                            {song.isFavorite && (
                              <Heart className="h-2.5 w-2.5 fill-rose-500 text-rose-500 shrink-0" />
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground mt-0.5 min-w-0">
                            {subtitle && <span className="truncate">{subtitle}</span>}
                            {song.toneName && (
                              <span className="rounded bg-background/80 border border-border/60 px-1 py-0 font-mono text-[10px] shrink-0">
                                {song.toneName}
                              </span>
                            )}
                            {song.hasAudio && (
                              <Music className="h-2.5 w-2.5 text-emerald-500 shrink-0" />
                            )}
                            {song.hasVideo && (
                              <Film className="h-2.5 w-2.5 text-sky-500 shrink-0" />
                            )}
                            {song.hasYoutube && (
                              <Youtube className="h-2.5 w-2.5 text-red-500 shrink-0" />
                            )}
                          </div>
                        </div>
                        {(selected ? canEdit : true) && (
                          <RoundIconButton
                            size="sm"
                            active
                            tone="primary"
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
                            aria-label={
                              selected
                                ? t("setlistsExtra.addSongToService")
                                : t("setlistsExtra.addSongToQuickQueue")
                            }
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </RoundIconButton>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <TablePagination
                totalItems={filteredSongs.length}
                page={songPickerPage}
                pageSize={songPickerPageSize}
                onPageChange={setSongPickerPage}
                compact
              />
            </>
          )}

          {/* BIBLE PICKER */}
          {pickerTab === "bible" && (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {bibles.length === 0 ? (
                <div className="flex-1 flex items-center justify-center p-3.5">
                  <EmptyState
                    compact
                    icon={<BookOpen className="h-5 w-5" />}
                    title={t("setlistsExtra.noBiblesTitle")}
                    description={t("setlistsExtra.noBiblesDesc")}
                  />
                </div>
              ) : (
                <>
                  {/* Compact top selectors (standard shadcn Select with Bible colors) */}
                  <div className="px-3.5 pt-2.5 pb-2 space-y-2 shrink-0">
                    <div className="space-y-1">
                      <Label className="block text-[11px]">
                        {t("setlistsExtra.bibleVersionLabel")}
                      </Label>
                      <Select value={selectedBibleCode} onValueChange={setSelectedBibleCode}>
                        <SelectTrigger className="h-8 text-xs rounded-lg">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {bibles.map((b) => (
                            <SelectItem key={b.code} value={b.code} className="text-xs">
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                {b.color && (
                                  <span
                                    className="h-2.5 w-2.5 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/20"
                                    style={{ backgroundColor: b.color }}
                                  />
                                )}
                                <span className="font-semibold shrink-0">{b.code}</span>
                                <span className="text-muted-foreground truncate">— {b.name}</span>
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-[minmax(0,1fr)_74px] gap-2">
                      <div className="space-y-1 min-w-0">
                        <Label className="block text-[11px]">{t("setlistsExtra.bookLabel")}</Label>
                        <Select
                          value={String(selectedBookIndex)}
                          onValueChange={(val) => {
                            setSelectedBookIndex(Number(val));
                            setSelectedChapter(1);
                          }}
                        >
                          <SelectTrigger className="h-8 text-xs rounded-lg">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {bibleBooks.map((b) => (
                              <SelectItem
                                key={b.bookIndex}
                                value={String(b.bookIndex)}
                                className="text-xs"
                              >
                                {b.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <Label className="block text-[11px]">
                          {t("setlistsExtra.chapterLabel")}
                        </Label>
                        <Select
                          value={String(selectedChapter)}
                          onValueChange={(val) => setSelectedChapter(Number(val))}
                        >
                          <SelectTrigger className="h-8 text-xs rounded-lg">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {Array.from(
                              { length: currentBook?.totalChapters ?? 1 },
                              (_, i) => i + 1
                            ).map((ch) => (
                              <SelectItem key={ch} value={String(ch)} className="text-xs">
                                {ch}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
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
                  </div>

                  {/* Full-height scrollable verse preview list */}
                  <div className="flex-1 min-h-0 flex flex-col px-3.5 pb-2 overflow-hidden">
                    {chapterVerses.length > 0 && (() => {
                      const s = verseStart.trim() ? Number(verseStart) : 1;
                      const e = verseEnd.trim()
                        ? Number(verseEnd)
                        : verseStart.trim()
                          ? s
                          : chapterVerses.length;
                      const rangeEnd = Math.max(s, e);
                      const matchingVerses = chapterVerses.filter(
                        (v) => v.verse >= s && v.verse <= rangeEnd
                      );
                      return (
                        <div className="flex-1 min-h-0 flex flex-col rounded-xl border border-border/70 bg-background/60 overflow-hidden">
                          <div className="px-3 py-2 border-b border-border/50 flex items-center justify-between gap-2 shrink-0">
                            <span className="text-[11px] font-semibold text-foreground truncate">
                              {t("setlistsExtra.biblePreviewTitle", {
                                count: matchingVerses.length,
                                chapter: selectedChapter,
                              })}
                            </span>
                            <span className="rounded-full bg-background/80 border border-border/70 px-2 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums shrink-0">
                              {matchingVerses.length}
                            </span>
                          </div>
                          <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5 text-[11.5px] text-muted-foreground">
                            {matchingVerses.map((v) => (
                              <p
                                key={v.verse}
                                className="leading-relaxed rounded-lg px-2 py-1 hover:bg-accent/40 transition-colors"
                              >
                                <span className="font-semibold text-primary mr-1.5 tabular-nums">
                                  {v.verse}
                                </span>
                                <span className="text-foreground/90">{v.text}</span>
                              </p>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {(selected ? canEdit : true) && (
                    <div className="px-3.5 pb-3 pt-1 shrink-0">
                      <Button
                        variant="outlinePrimary"
                        size="sm"
                        className="w-full h-8 text-xs"
                        onClick={() => void handleAddBibleReading()}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {t("setlistsExtra.addBibleReadingBtn")}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ALERTS PICKER */}
          {pickerTab === "alerts" && (
            <>
              <div className="px-3.5 pt-2.5 pb-1.5 shrink-0">
                <div className="relative">
                  <Input
                    ref={alertPickerSearchRef}
                    leftIcon={<Search />}
                    groupClassName="rounded-full"
                    value={alertQuery}
                    onChange={(e) => setAlertQuery(e.target.value)}
                    onKeyDown={(e) =>
                      handleSearchToListKeyDown(
                        e,
                        alertPickerListRef,
                        '[data-picker-alert-item="true"]'
                      )
                    }
                    placeholder={t("setlistsExtra.searchAlertsPlaceholder")}
                  />
                  {alertQuery && (
                    <button
                      type="button"
                      onClick={() => setAlertQuery("")}
                      aria-label={t("hymnalExtra.clearBtn")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div ref={alertPickerListRef} className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
                {filteredAlerts.length === 0 ? (
                  <div className="h-full flex items-center justify-center p-3">
                    <EmptyState
                      compact
                      icon={alertQuery.trim() ? <SearchX className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
                      title={t("setlistsExtra.noAlertsTitle")}
                      description={t("setlistsExtra.noAlertsDesc")}
                      action={
                        alertQuery.trim() ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outlinePrimary"
                            className="h-7 text-[11px]"
                            onClick={() => setAlertQuery("")}
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> {t("hymnalExtra.clearFiltersBtn")}
                          </Button>
                        ) : undefined
                      }
                    />
                  </div>
                ) : (
                  paginatedAlerts.map((alert) => (
                    <div
                      key={alert.uuid}
                      data-picker-alert-item="true"
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) =>
                        handleListItemKeyDown(
                          e,
                          alertPickerListRef,
                          '[data-picker-alert-item="true"]',
                          alertPickerSearchRef,
                          () => {
                            if (selected ? canEdit : true) {
                              void handleAddAlert(alert);
                            }
                          }
                        )
                      }
                      className="rounded-xl px-2.5 py-2 flex items-center gap-2.5 border border-transparent hover:bg-accent/50 hover:border-border/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors"
                    >
                      <span className="h-7 w-7 rounded-lg bg-amber-500/12 text-amber-500 border border-amber-500/25 flex items-center justify-center shrink-0">
                        <Bell className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold truncate">{alert.title}</div>
                        <p className="text-[10px] text-muted-foreground line-clamp-2 mt-0.5 leading-snug">
                          {alert.text}
                        </p>
                      </div>
                      {(selected ? canEdit : true) && (
                        <RoundIconButton
                          size="sm"
                          active
                          tone="primary"
                          onClick={() => void handleAddAlert(alert)}
                          title={t("setlistsExtra.addAlertToService")}
                          aria-label={t("setlistsExtra.addAlertToService")}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </RoundIconButton>
                      )}
                    </div>
                  ))
                )}
              </div>

              <TablePagination
                totalItems={filteredAlerts.length}
                page={alertPickerPage}
                pageSize={alertPickerPageSize}
                onPageChange={setAlertPickerPage}
                compact
              />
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
                        {item.itemType === "song"
                          ? formatSongTitle(item.songTitle)
                          : item.songTitle}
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
