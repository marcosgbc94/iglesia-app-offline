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
import { TablePagination } from "@/components/ui/table-pagination";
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

function formatDateEs(dateStr?: string | null): string {
  if (!dateStr) return "Sin fecha";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

export const SetlistsWorkspace: React.FC = () => {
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
  const setlistPageSize = 10;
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
      showErrorDialog("Error al cargar listas de culto", String(err));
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
      showErrorDialog("No se pudo actualizar la lista", String(err));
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
        formEditingUuid ? "Lista actualizada" : "Lista de culto creada",
        `"${saved.name}" se guardó correctamente.`
      );
      setFormModalOpen(false);
      await loadAll(saved.uuid);
    } catch (err) {
      showErrorDialog("Error al guardar lista de culto", String(err));
    } finally {
      setFormSaving(false);
    }
  };

  const openDuplicateModal = (list: Setlist) => {
    setDupSource(list);
    setDupName(`${list.name} (Copia)`);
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
      notifySuccess("Lista duplicada", `Se creó "${copy.name}" con ${copy.items.length} ítems.`);
      setDupModalOpen(false);
      await loadAll(copy.uuid);
    } catch (err) {
      showErrorDialog("Error al duplicar lista", String(err));
    } finally {
      setDupSaving(false);
    }
  };

  const handleDeleteSetlist = async (list: Setlist) => {
    const ok = await confirmAction({
      title: `¿Eliminar lista "${list.name}"?`,
      description: "Esta acción eliminará la lista de culto y su orden de ítems.",
      confirmLabel: "Eliminar",
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteSetlist(list.uuid);
      notifySuccess("Lista eliminada", `"${list.name}" fue eliminada.`);
      await loadAll(selected?.uuid === list.uuid ? null : selected?.uuid);
    } catch (err) {
      showErrorDialog("Error al eliminar lista", String(err));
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
    notifySuccess("Canción agregada", `"${song.title}" se añadió al culto.`);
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
    notifySuccess("Lectura agregada", `${refLabel} (${selectedBibleCode}) se añadió al culto.`);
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
    notifySuccess("Alerta agregada", `"${alert.title}" se añadió al culto.`);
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
      title: "¿Quitar elemento del culto?",
      description: `Se quitará "${item?.songTitle ?? "este elemento"}" de la lista "${selected.name}".`,
      confirmLabel: "Quitar",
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
      "Cola rápida agregada",
      `Se añadieron ${quickQueue.length} canción(es) a "${selected.name}".`
    );
  };

  const handleSaveQuickQueueAsSetlist = async () => {
    if (quickQueue.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    try {
      const saved = await api.saveSetlist({
        name: `Lista rápida ${formatDateEs(today)}`,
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
        "Lista creada desde cola rápida",
        `"${saved.name}" guardada con ${saved.items.length} canciones.`
      );
      await loadAll(saved.uuid);
    } catch (err) {
      showErrorDialog("Error al guardar cola rápida", String(err));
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
      "Cola Rápida Temporal",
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
        defaultPath: `${safeName || "lista_culto"}.pdf`,
        filters: [{ name: "Documento PDF", extensions: ["pdf"] }],
      });
      if (!targetPath) return;
      await api.exportSetlistPdf(selected.uuid, targetPath);
      notifySuccess("PDF exportado", `Se guardó el orden del culto en ${targetPath}`);
    } catch (err) {
      showErrorDialog("No se pudo exportar a PDF", String(err));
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
        "Copiado para WhatsApp",
        `Resumen de "${selected.name}" copiado al portapapeles.`
      );
    } catch (err) {
      showErrorDialog("No se pudo copiar para WhatsApp", String(err));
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
              <CardTitle className="truncate">Listas de Culto</CardTitle>
              <span className="inline-flex items-center justify-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                {filteredSetlists.length}
              </span>
            </div>
            {canEdit && (
              <RoundIconButton
                size="sm"
                active
                tone="primary"
                title="Nueva lista"
                aria-label="Nueva lista"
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
              placeholder="Buscar lista..."
            />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
            {paginatedSetlists.length === 0 ? (
              <EmptyState
                compact
                icon={listQuery ? <SearchX className="h-5 w-5" /> : <ListMusic className="h-5 w-5" />}
                title={listQuery ? "Sin coincidencias" : "Sin listas creadas"}
                description={
                  listQuery
                    ? "Prueba con otro término."
                    : "Crea una nueva lista para organizar el próximo culto."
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
                          label: isSelected ? "Cerrar selección" : "Abrir lista",
                          icon: <ListMusic />,
                          onSelect: () => setSelected(isSelected ? null : list),
                        },
                      ];
                      if (canEdit) {
                        items.push(
                          {
                            label: "Editar nombre y fecha",
                            icon: <SquarePen />,
                            onSelect: () => openEditModal(list),
                          },
                          {
                            label: "Duplicar lista",
                            icon: <CopyPlus />,
                            onSelect: () => openDuplicateModal(list),
                          }
                        );
                      }
                      if (isSelected) {
                        items.push(
                          { type: "separator" },
                          {
                            label: "Copiar resumen",
                            icon: <Copy />,
                            onSelect: () => void handleCopyWhatsapp(),
                          },
                          {
                            label: "Imprimir lista",
                            icon: <Printer />,
                            onSelect: () => void handlePrintSetlist(),
                          },
                          {
                            label: "Exportar a PDF",
                            icon: <FileDown />,
                            onSelect: () => void handleExportPdf(),
                          }
                        );
                      }
                      if (canEdit) {
                        items.push(
                          { type: "separator" },
                          {
                            label: "Eliminar lista",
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
                        <span>{formatDateEs(list.serviceDate)}</span>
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
                          <TooltipContent>Editar nombre/fecha</TooltipContent>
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
                          <TooltipContent>Duplicar lista</TooltipContent>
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
                          <TooltipContent>Eliminar lista</TooltipContent>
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
                Cola Rápida ({quickQueue.length})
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
                          + A lista
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>Agregar estas canciones a la lista seleccionada</TooltipContent>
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
                          Guardar
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>Guardar cola rápida como nueva lista de culto</TooltipContent>
                    </Tooltip>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: "¿Limpiar cola rápida temporal?",
                        description: "Se vaciarán todas las canciones de la cola rápida.",
                        confirmLabel: "Limpiar",
                        variant: "destructive",
                      });
                      if (ok) clearQuickQueue();
                    }}
                    className="text-[10px] text-destructive hover:underline"
                  >
                    Limpiar
                  </button>
                </div>
              )}
            </div>
            {quickQueue.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                Agrega canciones rápidas desde el Himnario.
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
                      title="Quitar"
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
                      <h2 className="text-sm font-bold truncate">Cola Rápida Temporal</h2>
                      <span className="inline-flex items-center rounded-full bg-primary/15 text-primary px-2 py-0.5 text-[10px] font-semibold tabular-nums">
                        {quickQueue.length} {quickQueue.length === 1 ? "canción" : "canciones"}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Agrega canciones desde el panel derecho o guárdala como una lista de culto.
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
                        Guardar como lista
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs text-destructive hover:text-destructive"
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: "¿Limpiar cola rápida temporal?",
                          description: "Se vaciarán todas las canciones de la cola rápida.",
                          confirmLabel: "Limpiar",
                          variant: "destructive",
                        });
                        if (ok) clearQuickQueue();
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Limpiar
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
                                aria-label="Proyectar canción"
                                onClick={() => void handleProjectQuickQueueIndex(idx)}
                              >
                                <Play className="h-3.5 w-3.5" />
                              </RoundIconButton>
                            </TooltipTrigger>
                            <TooltipContent>Proyectar directamente en el proyector externo</TooltipContent>
                          </Tooltip>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <RoundIconButton
                                size="sm"
                                aria-label="Abrir en Himnario"
                                onClick={() => handleOpenInModule(asSetlistItem)}
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </RoundIconButton>
                            </TooltipTrigger>
                            <TooltipContent>Abrir en Himnario</TooltipContent>
                          </Tooltip>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <RoundIconButton
                                size="sm"
                                tone="destructive"
                                className="text-destructive hover:text-destructive hover:bg-destructive/15"
                                aria-label="Quitar de la cola rápida"
                                onClick={() => removeFromQuickQueue(qItem.uuid)}
                              >
                                <X className="h-3.5 w-3.5" />
                              </RoundIconButton>
                            </TooltipTrigger>
                            <TooltipContent>Quitar de la cola rápida</TooltipContent>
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
                title="Sin lista de culto seleccionada"
                description="Selecciona una lista a la izquierda, crea una nueva o agrega canciones desde el panel derecho para armar una Cola Rápida Temporal."
                action={
                  canEdit ? (
                    <Button variant="outlinePrimary" size="sm" onClick={openCreateModal}>
                      <Plus className="h-3.5 w-3.5" />
                      Crear nueva lista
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
                      {selected.items.length}{" "}
                      {selected.items.length === 1 ? "ítem" : "ítems"}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                    <Calendar className="h-3 w-3" />
                    <span>{formatDateEs(selected.serviceDate)}</span>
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
                        <TooltipContent>Ítem anterior del culto</TooltipContent>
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
                        <TooltipContent>Siguiente ítem del culto</TooltipContent>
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
                        <TooltipContent>Editar nombre y fecha</TooltipContent>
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
                        <TooltipContent>Duplicar lista</TooltipContent>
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
                    <TooltipContent>Copiar resumen para WhatsApp</TooltipContent>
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
                    <TooltipContent>Imprimir orden del culto</TooltipContent>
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
                    <TooltipContent>Exportar a PDF</TooltipContent>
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
                    <TooltipContent>Deseleccionar lista (ir a Cola Rápida)</TooltipContent>
                  </Tooltip>
                </div>
              </CardHeader>

              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2 select-none">
                {selected.items.length === 0 ? (
                  <EmptyState
                    icon={<ListMusic className="h-6 w-6" />}
                    title="Esta lista aún está vacía"
                    description="Agrega canciones, lecturas bíblicas o alertas desde el panel derecho para armar el orden del culto."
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
                                label: "Proyectar ahora",
                                icon: <Play />,
                                onSelect: () => void handleProjectSetlistIndex(idx),
                              },
                              {
                                label: "Abrir en su módulo",
                                icon: <ExternalLink />,
                                onSelect: () => handleOpenInModule(item),
                              },
                            ];
                            if (canEdit) {
                              menuItems.push(
                                { type: "separator" },
                                {
                                  label: "Editar nota del ítem",
                                  icon: <StickyNote />,
                                  onSelect: () => {
                                    setEditingNoteIdx(idx);
                                    setEditingNoteDraft(item.notes ?? "");
                                  },
                                },
                                {
                                  label: "Mover arriba",
                                  icon: <ArrowUp />,
                                  disabled: idx === 0,
                                  onSelect: () => void handleMoveItem(idx, idx - 1),
                                },
                                {
                                  label: "Mover abajo",
                                  icon: <ArrowDown />,
                                  disabled: idx === selected.items.length - 1,
                                  onSelect: () => void handleMoveItem(idx, idx + 1),
                                },
                                { type: "separator" },
                                {
                                  label: "Quitar de la lista",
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
                                title="Arrastrar para reordenar"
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
                                    En vivo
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
                                  title="Bajar 1 semitono"
                                >
                                  -1
                                </button>
                                {item.transposeSemitones !== 0 && (
                                  <button
                                    type="button"
                                    onClick={() => void handleUpdateTranspose(idx, "reset")}
                                    className="h-7 px-1.5 text-muted-foreground hover:text-foreground hover:bg-accent border-x border-border/60 transition-colors"
                                    title="Restablecer tono original"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateTranspose(idx, 1)}
                                  className="h-7 px-2 text-[11px] font-medium hover:bg-accent rounded-r-full transition-colors"
                                  title="Subir 1 semitono"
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
                                      aria-label={item.notes ? "Editar nota" : "Agregar nota"}
                                      onClick={() => {
                                        setEditingNoteIdx(idx);
                                        setEditingNoteDraft(item.notes ?? "");
                                      }}
                                    >
                                      <StickyNote className="h-3.5 w-3.5" />
                                    </RoundIconButton>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {item.notes ? "Editar nota" : "Agregar nota"}
                                  </TooltipContent>
                                </Tooltip>

                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <RoundIconButton
                                      size="sm"
                                      disabled={idx === 0}
                                      aria-label="Subir"
                                      onClick={() => void handleMoveItem(idx, idx - 1)}
                                    >
                                      <ArrowUp className="h-3.5 w-3.5" />
                                    </RoundIconButton>
                                  </TooltipTrigger>
                                  <TooltipContent>Subir</TooltipContent>
                                </Tooltip>

                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <RoundIconButton
                                      size="sm"
                                      disabled={idx === selected.items.length - 1}
                                      aria-label="Bajar"
                                      onClick={() => void handleMoveItem(idx, idx + 1)}
                                    >
                                      <ArrowDown className="h-3.5 w-3.5" />
                                    </RoundIconButton>
                                  </TooltipTrigger>
                                  <TooltipContent>Bajar</TooltipContent>
                                </Tooltip>
                              </>
                            )}

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <RoundIconButton
                                  size="sm"
                                  active
                                  tone="primary"
                                  aria-label="Proyectar"
                                  onClick={() => void handleProjectSetlistIndex(idx)}
                                >
                                  <Play className="h-3.5 w-3.5" />
                                </RoundIconButton>
                              </TooltipTrigger>
                              <TooltipContent>Proyectar directamente en el proyector externo</TooltipContent>
                            </Tooltip>

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <RoundIconButton
                                  size="sm"
                                  aria-label="Abrir en su módulo"
                                  onClick={() => handleOpenInModule(item)}
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </RoundIconButton>
                              </TooltipTrigger>
                              <TooltipContent>Abrir en su módulo</TooltipContent>
                            </Tooltip>

                            {canEdit && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <RoundIconButton
                                    size="sm"
                                    tone="destructive"
                                    className="text-destructive hover:text-destructive hover:bg-destructive/15"
                                    aria-label="Quitar de la lista"
                                    onClick={() => void handleRemoveItem(idx)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </RoundIconButton>
                                </TooltipTrigger>
                                <TooltipContent>Quitar de la lista</TooltipContent>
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
                              placeholder="Ej. Empezar suave con piano, repetir coro 2 veces..."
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
                              title="Guardar nota"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 shrink-0"
                              onClick={() => setEditingNoteIdx(null)}
                              title="Cancelar"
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
            <span className="text-xs font-semibold truncate">Agregar al culto</span>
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
                Canciones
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
                Biblia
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
                Alertas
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
                  placeholder="Buscar canción, fuente, tono..."
                />
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/50">
                {filteredSongs.length === 0 ? (
                  <EmptyState
                    compact
                    icon={<SearchX className="h-5 w-5" />}
                    title="Sin canciones"
                    description="No hay canciones que coincidan con tu búsqueda."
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
                                "Agregada a la cola rápida",
                                `"${song.title}" se añadió a la cola rápida temporal.`
                              );
                            }
                          }}
                          title={
                            selected
                              ? "Agregar canción al culto"
                              : "Agregar canción a la cola rápida temporal"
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
                  title="Sin Biblias disponibles"
                  description="Activa o importa una versión de Biblia en Configuración."
                />
              ) : (
                <>
                  <div className="space-y-1">
                    <Label className="block text-[11px]">Versión de Biblia</Label>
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
                    <Label className="block text-[11px]">Libro</Label>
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
                      <Label className="block text-[11px]">Capítulo</Label>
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
                      <Label className="block text-[11px]">Desde v.</Label>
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
                      <Label className="block text-[11px]">Hasta v.</Label>
                      <Input
                        type="number"
                        min={1}
                        max={chapterVerses.length || 176}
                        value={verseEnd}
                        onChange={(e) => setVerseEnd(e.target.value)}
                        placeholder={verseStart || "Fin"}
                      />
                    </div>
                  </div>

                  {chapterVerses.length > 0 && (
                    <div className="rounded-md border border-border/70 bg-muted/25 p-2.5 text-[11px] text-muted-foreground space-y-1 max-h-40 overflow-y-auto">
                      <div className="font-semibold text-foreground">
                        Vista previa ({chapterVerses.length} versículos en cap. {selectedChapter})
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
                      Agregar lectura al culto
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
                  placeholder="Buscar alerta..."
                />
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/50">
                {filteredAlerts.length === 0 ? (
                  <EmptyState
                    compact
                    icon={<Bell className="h-5 w-5" />}
                    title="Sin alertas"
                    description="No se encontraron alertas guardadas."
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
                          title="Agregar alerta al culto"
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
            Fecha: {formatDateEs(selected.serviceDate)} &nbsp;•&nbsp; {selected.items.length}{" "}
            {selected.items.length === 1 ? "elemento" : "elementos"}
          </div>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", fontSize: 11, textTransform: "uppercase", color: "#6b7280", padding: "8px 6px", borderBottom: "1px solid #d1d5db", width: 32 }}>#</th>
                <th style={{ textAlign: "left", fontSize: 11, textTransform: "uppercase", color: "#6b7280", padding: "8px 6px", borderBottom: "1px solid #d1d5db" }}>Elemento</th>
                <th style={{ textAlign: "right", fontSize: 11, textTransform: "uppercase", color: "#6b7280", padding: "8px 6px", borderBottom: "1px solid #d1d5db", width: 120 }}>Tono</th>
              </tr>
            </thead>
            <tbody>
              {selected.items.map((item, idx) => {
                const kindLabel =
                  item.itemType === "bible"
                    ? "Biblia"
                    : item.itemType === "alert"
                      ? "Alerta"
                      : "Canción";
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
                          Nota: {item.notes}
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
              {formEditingUuid ? "Editar lista de culto" : "Nueva lista de culto"}
            </DialogTitle>
            <DialogDescription>
              Define el nombre y la fecha de la reunión para organizar su orden.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitForm} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="block">Nombre del culto *</Label>
              <Input
                leftIcon={<ListMusic />}
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Ej. Culto Domingo AM, Reunión de Oración..."
                required
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="block">Fecha (opcional)</Label>
                {formDate && (
                  <button
                    type="button"
                    onClick={() => setFormDate("")}
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-destructive"
                  >
                    <X className="h-3 w-3" />
                    Quitar fecha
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
                    title="Borrar fecha"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={formSaving}>
                <Save className="h-4 w-4" />
                {formSaving ? "Guardando..." : formEditingUuid ? "Guardar cambios" : "Crear lista"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Duplicate Setlist Modal */}
      <Dialog open={dupModalOpen} onOpenChange={setDupModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Duplicar lista de culto</DialogTitle>
            <DialogDescription>
              Se copiarán todos los ítems, tonos y notas de "{dupSource?.name}" en una nueva lista.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitDuplicate} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="block">Nuevo nombre *</Label>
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
                <Label className="block">Nueva fecha (opcional)</Label>
                {dupDate && (
                  <button
                    type="button"
                    onClick={() => setDupDate("")}
                    className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-destructive"
                  >
                    <X className="h-3 w-3" />
                    Quitar fecha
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
                    title="Borrar fecha"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDupModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={dupSaving}>
                <CopyPlus className="h-4 w-4" />
                {dupSaving ? "Duplicando..." : "Duplicar lista"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      </PageContainer>
    </div>
  );
};
