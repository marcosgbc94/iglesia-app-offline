import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  BookOpen,
  Eye,
  Globe,
  GripVertical,
  Hash,
  History,
  Link2,
  Plus,
  RotateCcw,
  Save,
  Search,
  SearchX,
  SquarePen,
  Trash2,
  Type,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import type { SongSource, SongSourceFieldInput, SongSourceInput } from "@/types/models";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroupAddon } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Card, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { TableSkeleton, useDelayedLoading } from "@/components/ui/skeleton";
import { TablePagination, useAutoPageSize } from "@/components/ui/table-pagination";
import { openContextMenu, type ContextMenuEntry } from "@/components/ui/context-menu";
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import { ShortcutKbd } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { useT } from "@/i18n";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { formatRelativeTime } from "@/lib/utils";

interface EditableField extends SongSourceFieldInput {
  tempId: string;
}

export const SourcesWorkspace: React.FC = () => {
  const { t } = useT();
  const focusSearchShortcut = useShortcutsStore((s) => s.shortcuts.focus_search);

  const [sources, setSources] = useState<SongSource[]>([]);
  const [loading, setLoading] = useState(false);
  const showLoading = useDelayedLoading(loading, 120);
  const [query, setQuery] = useState("");
  const [showTrash, setShowTrash] = useState(false);
  const [page, setPage] = useState(1);
  const sourcesTableBodyRef = useRef<HTMLDivElement | null>(null);
  const {
    pageSize,
    autoPageSize,
    isAutoPageSize,
    setManualPageSize,
  } = useAutoPageSize(sourcesTableBodyRef, { rowHeight: 58, minRows: 5, fallback: 10 });

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingUuid, setEditingUuid] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"fisica" | "virtual">("fisica");
  const [baseUrl, setBaseUrl] = useState("");
  const [active, setActive] = useState(true);
  const [fields, setFields] = useState<EditableField[]>([]);
  const fieldListRef = useRef<HTMLDivElement | null>(null);
  const [draggingFieldIdx, setDraggingFieldIdx] = useState<number | null>(null);
  const [dropSlotIdx, setDropSlotIdx] = useState<number | null>(null);

  const loadSources = async () => {
    setLoading(true);
    try {
      const list = await api.listSongSources(true, showTrash);
      setSources(list);
    } catch (err) {
      showErrorDialog(t("sources.loadErrorTitle"), String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSources();
  }, [showTrash]);

  const filteredSources = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sources;
    return sources.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.baseUrl ?? "").toLowerCase().includes(q) ||
        s.fields.some((f) => f.name.toLowerCase().includes(q))
    );
  }, [sources, query]);

  const paginatedSources = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredSources.slice(start, start + pageSize);
  }, [filteredSources, page, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [query, showTrash]);

  const openCreateModal = () => {
    setEditingUuid(null);
    setName("");
    setKind("fisica");
    setBaseUrl("");
    setActive(true);
    setFields([
      {
        tempId: crypto.randomUUID(),
        uuid: null,
        name: t("sources.defaultFieldName"),
        abbreviation: "",
        dataType: "number",
        sortOrder: 1,
        searchable: true,
        showInList: true,
      },
    ]);
    setModalOpen(true);
  };

  const openEditModal = (src: SongSource) => {
    setEditingUuid(src.uuid);
    setName(src.name);
    setKind(src.kind);
    setBaseUrl(src.baseUrl ?? "");
    setActive(src.active);
    setFields(
      src.fields.map((f, idx) => ({
        tempId: f.uuid || crypto.randomUUID(),
        uuid: f.uuid,
        name: f.name,
        abbreviation: f.abbreviation ?? "",
        dataType: f.dataType,
        sortOrder: f.sortOrder || idx + 1,
        searchable: f.searchable,
        showInList: f.showInList,
      }))
    );
    setModalOpen(true);
  };

  const addField = () => {
    setFields((prev) => [
      ...prev,
      {
        tempId: crypto.randomUUID(),
        uuid: null,
        name: "",
        abbreviation: "",
        dataType: kind === "virtual" ? "url" : "text",
        sortOrder: prev.length + 1,
        searchable: true,
        showInList: false,
      },
    ]);
  };

  const updateField = (tempId: string, patch: Partial<EditableField>) => {
    setFields((prev) => prev.map((f) => (f.tempId === tempId ? { ...f, ...patch } : f)));
  };

  const removeField = (tempId: string) => {
    setFields((prev) => prev.filter((f) => f.tempId !== tempId));
  };

  const moveField = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    setFields((prev) => {
      if (toIndex < 0 || toIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next.map((f, idx) => ({ ...f, sortOrder: idx + 1 }));
    });
  };

  const handleFieldDragStart = (fromIndex: number, e: React.PointerEvent) => {
    if (fields.length <= 1) return;
    e.preventDefault();
    setDraggingFieldIdx(fromIndex);
    setDropSlotIdx(fromIndex);

    let latestSlot = fromIndex;

    const computeSlot = (clientY: number) => {
      const container = fieldListRef.current;
      if (!container) return fromIndex;
      const rows = Array.from(
        container.querySelectorAll<HTMLElement>("[data-source-field-row]")
      );
      let slot = rows.length;
      for (let i = 0; i < rows.length; i++) {
        const rect = rows[i].getBoundingClientRect();
        if (clientY < rect.top + rect.height / 2) {
          slot = i;
          break;
        }
      }
      return slot;
    };

    const onPointerMove = (moveEvt: PointerEvent) => {
      latestSlot = computeSlot(moveEvt.clientY);
      setDropSlotIdx(latestSlot);
    };

    const onPointerUp = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      const targetIdx = latestSlot > fromIndex ? latestSlot - 1 : latestSlot;
      if (targetIdx !== fromIndex) {
        moveField(fromIndex, targetIdx);
      }
      setDraggingFieldIdx(null);
      setDropSlotIdx(null);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  };

  const handleToggleActive = async (src: SongSource, nextActive: boolean) => {
    try {
      await api.saveSongSource({
        uuid: src.uuid,
        name: src.name,
        kind: src.kind,
        baseUrl: src.baseUrl ?? null,
        active: nextActive,
        fields: src.fields.map((f, idx) => ({
          uuid: f.uuid,
          name: f.name,
          abbreviation: f.abbreviation ?? null,
          dataType: f.dataType,
          sortOrder: f.sortOrder || idx + 1,
          searchable: f.searchable,
          showInList: f.showInList,
        })),
      });
      notifySuccess(
        t("sources.statusUpdatedTitle"),
        t("sources.statusUpdatedDesc", {
          name: src.name,
          status: nextActive ? t("sources.statusActive") : t("sources.statusInactive"),
        })
      );
      await loadSources();
    } catch (err) {
      showErrorDialog(t("sources.statusErrorTitle"), String(err));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showErrorDialog(t("sources.nameRequiredTitle"), t("sources.nameRequiredDesc"));
      return;
    }
    const cleanedFields: SongSourceFieldInput[] = fields
      .map((f, idx) => ({
        uuid: f.uuid ?? null,
        name: f.name.trim(),
        abbreviation: f.abbreviation?.trim() || null,
        dataType: f.dataType,
        sortOrder: idx + 1,
        searchable: f.searchable,
        showInList: f.showInList,
      }))
      .filter((f) => f.name.length > 0);

    const payload: SongSourceInput = {
      uuid: editingUuid,
      name: name.trim(),
      kind,
      baseUrl: kind === "virtual" && baseUrl.trim() ? baseUrl.trim() : null,
      active,
      fields: cleanedFields,
    };

    setSaving(true);
    try {
      await api.saveSongSource(payload);
      notifySuccess(editingUuid ? t("sources.updatedSuccess") : t("sources.createdSuccess"));
      setModalOpen(false);
      await loadSources();
    } catch (err) {
      showErrorDialog(t("sources.saveErrorTitle"), String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (src: SongSource) => {
    const ok = await confirmAction({
      title: t("sources.deleteConfirmTitle", { name: src.name }),
      description:
        src.songCount > 0
          ? t("sources.deleteConfirmWithSongs", { count: src.songCount })
          : t("sources.deleteConfirmEmpty"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteSongSource(src.uuid);
      notifySuccess(t("sources.deleteSuccess"));
      await loadSources();
    } catch (err) {
      showErrorDialog(t("sources.deleteErrorTitle"), String(err));
    }
  };

  const handleRestore = async (src: SongSource) => {
    try {
      await api.restoreSongSource(src.uuid);
      notifySuccess(t("sources.restoreSuccess", { name: src.name }));
      await loadSources();
    } catch (err) {
      showErrorDialog(t("sources.restoreErrorTitle"), String(err));
    }
  };

  return (
    <div className="page-shell">
      <PageContainer className="flex-1 min-h-0 flex flex-col gap-5 overflow-hidden">
      <PageHeader
        icon={<BookMarked className="h-5 w-5" />}
        title={t("sources.pageTitle")}
        subtitle={t("sources.pageSubtitle")}
        action={
          !showTrash ? (
            <Button variant="outlinePrimary" size="sm" onClick={openCreateModal}>
              <Plus className="h-3.5 w-3.5" />
              {t("sources.newSource")}
            </Button>
          ) : undefined
        }
      />

      <Card className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-2.5 min-w-0">
            <BookMarked className="h-4 w-4 text-primary shrink-0" />
            <h1 className="text-sm font-bold truncate">{t("sources.listTitle")}</h1>
            <span className="inline-flex items-center justify-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {filteredSources.length}
            </span>
            {showTrash && (
              <span className="inline-flex items-center rounded-full bg-destructive/15 text-destructive px-2 py-0.5 text-[11px] font-semibold">
                {t("sources.trashBadge")}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Input
              data-global-search="true"
              leftIcon={<Search />}
              rightAddon={
                !query ? (
                  <InputGroupAddon align="inline-end">
                    <ShortcutKbd combo={focusSearchShortcut} />
                  </InputGroupAddon>
                ) : undefined
              }
              groupClassName="w-64 rounded-full"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("sources.searchPlaceholder")}
            />
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setShowTrash((v) => !v)}
                  aria-label={
                    showTrash
                      ? t("sources.backToActiveAria")
                      : t("sources.viewDeletedAria")
                  }
                  className={`h-8 w-8 rounded-full flex items-center justify-center transition-all duration-150 ${
                    showTrash
                      ? "bg-destructive/15 text-destructive hover:bg-destructive/25"
                      : "bg-transparent text-muted-foreground hover:text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12]"
                  }`}
                >
                  <History className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent>
                {showTrash
                  ? t("sources.backToActiveTooltip")
                  : t("sources.viewTrashTooltip")}
              </TooltipContent>
            </Tooltip>
          </div>
        </CardHeader>

        {/* Rounded Table Container (matches Settings tables) */}
        <div className="px-5 pb-5 pt-2 flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="rounded-xl border border-border/70 bg-background/70 flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Table Header */}
            <div className="surface-table-header grid grid-cols-[minmax(180px,1.2fr)_100px_minmax(220px,1.6fr)_90px_110px_84px] items-center gap-2">
              <div>{t("sources.colSource")}</div>
              <div>{t("sources.colType")}</div>
              <div>{t("sources.colFields")}</div>
              <div className="text-center">{t("sources.colSongs")}</div>
              <div className="text-center">{t("sources.colStatus")}</div>
              <div className="text-right">{t("sources.colActions")}</div>
            </div>

            {/* Table Body */}
            <div ref={sourcesTableBodyRef} className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/60">
          {loading ? (
            showLoading ? (
              <div className="p-3">
                <TableSkeleton rows={5} cols={4} />
              </div>
            ) : (
              <div className="h-40" />
            )
          ) : filteredSources.length === 0 ? (
            <EmptyState
              icon={query ? <SearchX className="h-6 w-6" /> : <BookMarked className="h-6 w-6" />}
              title={
                query
                  ? t("sources.emptySearchTitle")
                  : showTrash
                    ? t("sources.emptyTrashTitle")
                    : t("sources.emptyListTitle")
              }
              description={
                query
                  ? t("sources.emptySearchDesc", { query: query.trim() })
                  : showTrash
                    ? t("sources.emptyTrashDesc")
                    : t("sources.emptyListDesc")
              }
              action={
                query ? (
                  <Button size="sm" variant="outline" onClick={() => setQuery("")}>
                    {t("sources.clearSearch")}
                  </Button>
                ) : !showTrash ? (
                  <Button variant="outlinePrimary" size="sm" onClick={openCreateModal}>
                    <Plus className="h-3.5 w-3.5" />
                    {t("sources.createFirstSource")}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            paginatedSources.map((src) => (
              <div
                key={src.uuid}
                onContextMenu={(e) => {
                  const items: ContextMenuEntry[] = showTrash
                    ? [
                        {
                          label: t("sources.ctxRestore"),
                          icon: <RotateCcw />,
                          onSelect: () => void handleRestore(src),
                        },
                      ]
                    : [
                        {
                          label: t("sources.ctxEdit"),
                          icon: <SquarePen />,
                          onSelect: () => openEditModal(src),
                        },
                        {
                          label: src.active
                            ? t("sources.ctxDeactivate")
                            : t("sources.ctxActivate"),
                          icon: <History />,
                          onSelect: () => void handleToggleActive(src, !src.active),
                        },
                        { type: "separator" },
                        {
                          label: t("sources.ctxDelete"),
                          icon: <Trash2 />,
                          destructive: true,
                          onSelect: () => void handleDelete(src),
                        },
                      ];
                  openContextMenu(e, items, src.name);
                }}
                className="grid grid-cols-[minmax(180px,1.2fr)_100px_minmax(220px,1.6fr)_90px_110px_84px] items-center px-5 py-3 hover:bg-accent/40 transition-colors gap-2"
              >
                {/* Fuente */}
                <div className="min-w-0 pr-2">
                  <div className="font-semibold text-sm truncate">{src.name}</div>
                  {src.kind === "virtual" && src.baseUrl ? (
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground truncate">
                      <Link2 className="h-3 w-3 shrink-0" />
                      <span className="truncate">{src.baseUrl}</span>
                    </div>
                  ) : (
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {t("sources.updatedRelative", {
                        relative: formatRelativeTime(src.updatedAt),
                      })}
                    </div>
                  )}
                </div>

                {/* Tipo */}
                <div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                      src.kind === "virtual"
                        ? "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30"
                        : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                    }`}
                  >
                    {src.kind === "virtual" ? (
                      <Globe className="h-3 w-3" />
                    ) : (
                      <BookOpen className="h-3 w-3" />
                    )}
                    {src.kind === "virtual"
                      ? t("sources.kindVirtual")
                      : t("sources.kindPhysical")}
                  </span>
                </div>

                {/* Campos */}
                <div className="flex flex-wrap gap-1.5 min-w-0">
                  {src.fields.length === 0 ? (
                    <span className="text-xs text-muted-foreground italic">
                      {t("sources.noFields")}
                    </span>
                  ) : (
                    src.fields.map((f) => (
                      <span
                        key={f.uuid}
                        className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-muted/40 px-2 py-0.5 text-[11px]"
                      >
                        {f.dataType === "number" ? (
                          <Hash className="h-3 w-3 text-muted-foreground" />
                        ) : f.dataType === "url" ? (
                          <Link2 className="h-3 w-3 text-muted-foreground" />
                        ) : (
                          <Type className="h-3 w-3 text-muted-foreground" />
                        )}
                        <span className="font-medium">{f.name}</span>
                        {f.searchable && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Search className="h-3 w-3 text-primary" />
                            </TooltipTrigger>
                            <TooltipContent>{t("sources.searchableTooltip")}</TooltipContent>
                          </Tooltip>
                        )}
                        {f.showInList && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Eye className="h-3 w-3 text-emerald-500" />
                            </TooltipTrigger>
                            <TooltipContent>{t("sources.showInCoverTooltip")}</TooltipContent>
                          </Tooltip>
                        )}
                      </span>
                    ))
                  )}
                </div>

                {/* Canciones */}
                <div className="text-center">
                  <span className="inline-flex items-center justify-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums">
                    {src.songCount}
                  </span>
                </div>

                {/* Estado */}
                <div className="flex items-center justify-center gap-2">
                  {showTrash ? (
                    <span className="text-[11px] font-medium text-destructive">
                      {t("sources.statusRemoved")}
                    </span>
                  ) : (
                    <>
                      <Switch
                        checked={src.active}
                        onCheckedChange={(v) => void handleToggleActive(src, v)}
                        aria-label={src.name}
                      />
                      <span className="text-[11px] text-muted-foreground">
                        {src.active ? t("sources.statusActive") : t("sources.statusInactive")}
                      </span>
                    </>
                  )}
                </div>

                {/* Acciones */}
                <div className="flex items-center justify-end gap-1">
                  {showTrash ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-emerald-600"
                          aria-label={t("sources.ctxRestore")}
                          onClick={() => void handleRestore(src)}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("sources.ctxRestore")}</TooltipContent>
                    </Tooltip>
                  ) : (
                    <>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            aria-label={t("sources.ctxEdit")}
                            onClick={() => openEditModal(src)}
                          >
                            <SquarePen className="h-3.5 w-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>{t("sources.ctxEdit")}</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive hover:text-destructive"
                            aria-label={t("sources.ctxDelete")}
                            onClick={() => void handleDelete(src)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>{t("sources.ctxDelete")}</TooltipContent>
                      </Tooltip>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

            <div className="border-t border-border/60 bg-muted/15">
              <TablePagination
                totalItems={filteredSources.length}
                page={page}
                pageSize={pageSize}
                autoPageSize={autoPageSize}
                isAutoPageSize={isAutoPageSize}
                onResetAutoPageSize={() => setManualPageSize(null)}
                onPageChange={setPage}
                onPageSizeChange={(nextSize) => {
                  setManualPageSize(nextSize);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Create / Edit Source Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-2xl max-h-[88vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>
              {editingUuid ? t("sources.modalEditTitle") : t("sources.modalCreateTitle")}
            </DialogTitle>
            <DialogDescription>{t("sources.modalDesc")}</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="flex-1 overflow-y-auto space-y-4 pr-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="space-y-1.5">
                <Label className="block">{t("sources.sourceNameLabel")}</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("sources.sourceNamePlaceholder")}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="block">{t("sources.sourceKindLabel")}</Label>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-background/90 dark:bg-black/35 p-1 border border-input h-9">
                  <button
                    type="button"
                    onClick={() => setKind("fisica")}
                    className={`flex items-center justify-center gap-1.5 h-full rounded-md text-xs font-semibold transition-all ${
                      kind === "fisica"
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5 shrink-0" />
                    {t("sources.kindPhysical")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setKind("virtual")}
                    className={`flex items-center justify-center gap-1.5 h-full rounded-md text-xs font-semibold transition-all ${
                      kind === "virtual"
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5 shrink-0" />
                    {t("sources.kindVirtual")}
                  </button>
                </div>
              </div>
            </div>

            {kind === "virtual" && (
              <div className="space-y-1.5">
                <Label>{t("sources.baseUrlLabel")}</Label>
                <Input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder={t("sources.baseUrlPlaceholder")}
                  leftIcon={<Link2 className="h-4 w-4" />}
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="text-xs font-semibold">{t("sources.activeToggleTitle")}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">
                  {t("sources.activeToggleDesc")}
                </div>
              </div>
              <Switch
                checked={active}
                onCheckedChange={setActive}
                aria-label={t("sources.activeToggleTitle")}
              />
            </div>

            {/* Dynamic Fields */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm">{t("sources.fieldsTitle")}</Label>
                  <p className="text-[11px] text-muted-foreground">{t("sources.fieldsDesc")}</p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={addField}>
                  <Plus className="h-3.5 w-3.5" />
                  {t("sources.addField")}
                </Button>
              </div>

              {fields.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  {t("sources.emptyFieldsHint")}
                </div>
              ) : (
                <div ref={fieldListRef} className="space-y-2 select-none">
                  {fields.map((field, index) => {
                    const showDropLineBefore =
                      draggingFieldIdx !== null &&
                      dropSlotIdx === index &&
                      dropSlotIdx !== draggingFieldIdx &&
                      dropSlotIdx !== draggingFieldIdx + 1;
                    return (
                      <React.Fragment key={field.tempId}>
                        {showDropLineBefore && (
                          <div className="relative h-0.5 rounded-full bg-primary shadow-[0_0_8px_hsl(var(--primary)/0.85)] my-1.5">
                            <span className="absolute -left-0.5 -top-[3px] h-2 w-2 rounded-full bg-primary" />
                            <span className="absolute -right-0.5 -top-[3px] h-2 w-2 rounded-full bg-primary" />
                          </div>
                        )}
                        <div
                          data-source-field-row="true"
                          className={`rounded-xl border bg-muted/20 p-3 space-y-2.5 transition-all ${
                            draggingFieldIdx === index
                              ? "border-primary/60 opacity-55 scale-[0.99] shadow-md"
                              : "border-border/70"
                          }`}
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr_88px_115px_auto] gap-2 items-center">
                            <div className="flex items-center gap-0.5 shrink-0">
                              {fields.length > 1 && (
                                <button
                                  type="button"
                                  onPointerDown={(e) => handleFieldDragStart(index, e)}
                                  className="cursor-grab active:cursor-grabbing text-muted-foreground/80 hover:text-foreground p-1 rounded-md hover:bg-accent/60 touch-none"
                                  aria-label="⋮⋮"
                                >
                                  <GripVertical className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                disabled={index === 0}
                                onClick={() => moveField(index, index - 1)}
                                aria-label="↑"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                disabled={index === fields.length - 1}
                                onClick={() => moveField(index, index + 1)}
                                aria-label="↓"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                            <Input
                              value={field.name}
                              onChange={(e) => updateField(field.tempId, { name: e.target.value })}
                              placeholder={t("sources.fieldNamePlaceholder", { index: index + 1 })}
                            />
                            <Input
                              value={field.abbreviation ?? ""}
                              onChange={(e) =>
                                updateField(field.tempId, { abbreviation: e.target.value })
                              }
                              title={t("sources.fieldAbbrevTooltip")}
                              placeholder={
                                field.name.trim().length > 3
                                  ? `${field.name.trim().slice(0, 3)}.`
                                  : field.name.trim() || t("sources.fieldAbbrevPlaceholder")
                              }
                            />
                            <Select
                              value={field.dataType}
                              onValueChange={(val) =>
                                updateField(field.tempId, {
                                  dataType: val as "text" | "number" | "url",
                                })
                              }
                            >
                              <SelectTrigger className="h-8 w-full text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="text" className="text-xs">
                                  {t("sources.dataTypeText")}
                                </SelectItem>
                                <SelectItem value="number" className="text-xs">
                                  {t("sources.dataTypeNumber")}
                                </SelectItem>
                                <SelectItem value="url" className="text-xs">
                                  {t("sources.dataTypeUrl")}
                                </SelectItem>
                              </SelectContent>
                            </Select>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => removeField(field.tempId)}
                              title={t("sources.removeFieldTitle")}
                              aria-label={t("sources.removeFieldTitle")}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>

                          <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-border/50">
                            <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                              <Switch
                                checked={field.searchable}
                                onCheckedChange={(v) => updateField(field.tempId, { searchable: v })}
                              />
                              <span className="flex items-center gap-1 text-muted-foreground">
                                <Search className="h-3 w-3 text-primary" />
                                {t("sources.fieldSearchable")}
                              </span>
                            </label>
                            <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                              <Switch
                                checked={field.showInList}
                                onCheckedChange={(v) => updateField(field.tempId, { showInList: v })}
                              />
                              <span className="flex items-center gap-1 text-muted-foreground">
                                <Eye className="h-3 w-3 text-emerald-500" />
                                {t("sources.fieldShowInCover")}
                              </span>
                            </label>
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })}
                  {draggingFieldIdx !== null &&
                    dropSlotIdx === fields.length &&
                    dropSlotIdx !== draggingFieldIdx + 1 && (
                      <div className="relative h-0.5 rounded-full bg-primary shadow-[0_0_8px_hsl(var(--primary)/0.85)] my-1.5">
                        <span className="absolute -left-0.5 -top-[3px] h-2 w-2 rounded-full bg-primary" />
                        <span className="absolute -right-0.5 -top-[3px] h-2 w-2 rounded-full bg-primary" />
                      </div>
                    )}
                </div>
              )}
            </div>

            <DialogFooter className="pt-3 mt-1 border-t border-border/60">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={saving}>
                <Save className="h-4 w-4" />
                {saving ? t("common.saving") : t("sources.saveSource")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      </PageContainer>
    </div>
  );
};
