import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Disc3,
  Globe,
  History,
  Layers,
  Mic2,
  Plus,
  PlusCircle,
  RotateCcw,
  Save,
  Search,
  SearchX,
  SquarePen,
  Tags,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroupAddon } from "@/components/ui/input-group";
import { ShortcutKbd } from "@/components/ui/kbd";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { TablePagination, useAutoPageSize } from "@/components/ui/table-pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { openContextMenu, type ContextMenuEntry } from "@/components/ui/context-menu";
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatLocalDateTime, formatRelativeTime } from "@/lib/utils";
import { useT } from "@/i18n";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { useAppStore } from "@/stores/useAppStore";

export type CatalogKind = "authors" | "tags" | "languages" | "songTypes" | "musicGenres";

interface CatalogItem {
  uuid: string;
  name: string;
  color?: string;
  active: boolean;
  songCount: number;
  deletedAt?: string | null;
  deletedByName?: string | null;
  updatedAt: string;
}

const PRESET_TAG_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
  "#64748b",
];

interface CatalogMeta {
  pageTitle: string;
  pageSubtitle: string;
  listTitle: string;
  listTitleLower: string;
  singular: string;
  filterPlaceholder: string;
  placeholder: string;
  icon: React.ReactNode;
  headerIcon: React.ReactNode;
}

interface CatalogWorkspaceProps {
  kind: CatalogKind;
}

export const CatalogWorkspace: React.FC<CatalogWorkspaceProps> = ({ kind }) => {
  const { t } = useT();
  const { activeUser } = useAppStore();
  const focusSearchShortcut = useShortcutsStore((s) => s.shortcuts.focus_search);
  const isAdmin = activeUser?.role === "Administrator";
  const isTag = kind === "tags";
  const hasColor = kind === "tags" || kind === "songTypes";

  const meta: CatalogMeta = useMemo(() => {
    switch (kind) {
      case "authors":
        return {
          pageTitle: t("catalogs.authorsPageTitle"),
          pageSubtitle: t("catalogs.authorsPageSubtitle"),
          listTitle: t("catalogs.authorsListTitle"),
          listTitleLower: t("catalogs.authorsListTitleLower"),
          singular: t("catalogs.authorsSingular"),
          filterPlaceholder: t("catalogs.authorsFilterPlaceholder"),
          placeholder: t("catalogs.authorsPlaceholder"),
          icon: <Mic2 className="h-4 w-4 text-primary" />,
          headerIcon: <Mic2 className="h-5 w-5" />,
        };
      case "tags":
        return {
          pageTitle: t("catalogs.tagsPageTitle"),
          pageSubtitle: t("catalogs.tagsPageSubtitle"),
          listTitle: t("catalogs.tagsListTitle"),
          listTitleLower: t("catalogs.tagsListTitleLower"),
          singular: t("catalogs.tagsSingular"),
          filterPlaceholder: t("catalogs.tagsFilterPlaceholder"),
          placeholder: t("catalogs.tagsPlaceholder"),
          icon: <Tags className="h-4 w-4 text-primary" />,
          headerIcon: <Tags className="h-5 w-5" />,
        };
      case "languages":
        return {
          pageTitle: t("catalogs.languagesPageTitle"),
          pageSubtitle: t("catalogs.languagesPageSubtitle"),
          listTitle: t("catalogs.languagesListTitle"),
          listTitleLower: t("catalogs.languagesListTitleLower"),
          singular: t("catalogs.languagesSingular"),
          filterPlaceholder: t("catalogs.languagesFilterPlaceholder"),
          placeholder: t("catalogs.languagesPlaceholder"),
          icon: <Globe className="h-4 w-4 text-primary" />,
          headerIcon: <Globe className="h-5 w-5" />,
        };
      case "songTypes":
        return {
          pageTitle: t("catalogs.songTypesPageTitle"),
          pageSubtitle: t("catalogs.songTypesPageSubtitle"),
          listTitle: t("catalogs.songTypesListTitle"),
          listTitleLower: t("catalogs.songTypesListTitleLower"),
          singular: t("catalogs.songTypesSingular"),
          filterPlaceholder: t("catalogs.songTypesFilterPlaceholder"),
          placeholder: t("catalogs.songTypesPlaceholder"),
          icon: <Layers className="h-4 w-4 text-primary" />,
          headerIcon: <Layers className="h-5 w-5" />,
        };
      case "musicGenres":
        return {
          pageTitle: t("catalogs.musicGenresPageTitle"),
          pageSubtitle: t("catalogs.musicGenresPageSubtitle"),
          listTitle: t("catalogs.musicGenresListTitle"),
          listTitleLower: t("catalogs.musicGenresListTitleLower"),
          singular: t("catalogs.musicGenresSingular"),
          filterPlaceholder: t("catalogs.musicGenresFilterPlaceholder"),
          placeholder: t("catalogs.musicGenresPlaceholder"),
          icon: <Disc3 className="h-4 w-4 text-primary" />,
          headerIcon: <Disc3 className="h-5 w-5" />,
        };
    }
  }, [kind, t]);

  const [items, setItems] = useState<CatalogItem[]>([]);
  const [search, setSearch] = useState("");
  const [showDeleted, setShowDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const tableBodyRef = useRef<HTMLDivElement | null>(null);
  const {
    pageSize,
    autoPageSize,
    isAutoPageSize,
    setManualPageSize,
  } = useAutoPageSize(tableBodyRef, { rowHeight: 46, minRows: 5, fallback: 10 });

  // Add-only form state (left floating container)
  const [addName, setAddName] = useState("");
  const [addColor, setAddColor] = useState("#3b82f6");
  const [addActive, setAddActive] = useState(true);
  const [adding, setAdding] = useState(false);

  // Edit modal state
  const [editItem, setEditItem] = useState<CatalogItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("#3b82f6");
  const [editActive, setEditActive] = useState(true);
  const [updating, setUpdating] = useState(false);

  const loadItems = async (deletedMode = showDeleted) => {
    try {
      const onlyDeleted = isAdmin && deletedMode;
      if (kind === "authors") {
        setItems(await api.listAuthors(true, onlyDeleted));
      } else if (kind === "tags") {
        setItems(await api.listTags(true, onlyDeleted));
      } else if (kind === "languages") {
        setItems(await api.listLanguages(true, onlyDeleted));
      } else if (kind === "musicGenres") {
        setItems(await api.listMusicGenres(true, onlyDeleted));
      } else {
        setItems(await api.listSongTypes(true, onlyDeleted));
      }
    } catch (err) {
      showErrorDialog(t("catalogs.loadErrorTitle", { list: meta.listTitleLower }), err);
    }
  };

  useEffect(() => {
    setAddName("");
    setAddColor("#3b82f6");
    setAddActive(true);
    setEditItem(null);
    setSearch("");
    setShowDeleted(false);
    setPage(1);
    void loadItems(false);
  }, [kind]);

  useEffect(() => {
    setPage(1);
    void loadItems(showDeleted);
  }, [showDeleted]);

  // Close edit modal on Escape
  useEffect(() => {
    if (!editItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditItem(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editItem]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => item.name.toLowerCase().includes(q));
  }, [items, search]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  const paginatedItems = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, page, pageSize]);

  const saveRecord = async (uuid: string | null, name: string, color: string, active: boolean) => {
    if (kind === "authors") {
      await api.saveAuthor(uuid, name, active);
    } else if (kind === "tags") {
      await api.saveTag(uuid, name, color, active);
    } else if (kind === "languages") {
      await api.saveLanguage(uuid, name, active);
    } else if (kind === "musicGenres") {
      await api.saveMusicGenre(uuid, name, active);
    } else {
      await api.saveSongType(uuid, name, color, active);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = addName.trim();
    if (!clean) return;
    const statusLabel = addActive ? t("common.active") : t("common.inactive");
    const confirmed = await confirmAction({
      title: t("catalogs.addConfirmTitle", { singular: meta.singular }),
      description: t("catalogs.addConfirmDesc", { name: clean, status: statusLabel }),
      confirmLabel: t("common.add"),
    });
    if (!confirmed) return;

    setAdding(true);
    try {
      await saveRecord(null, clean, addColor, addActive);
      notifySuccess(
        t("catalogs.addSuccessTitle"),
        t("catalogs.addSuccessDesc", { name: clean, status: statusLabel })
      );
      setAddName("");
      setAddColor("#3b82f6");
      setAddActive(true);
      await loadItems();
    } catch (err) {
      showErrorDialog(t("catalogs.addErrorTitle", { singular: meta.singular }), err);
    } finally {
      setAdding(false);
    }
  };

  const openEditModal = (item: CatalogItem) => {
    setEditItem(item);
    setEditName(item.name);
    setEditColor(item.color || "#3b82f6");
    setEditActive(item.active);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    const clean = editName.trim();
    if (!clean) return;

    const statusLabel = editActive ? t("common.active") : t("common.inactive");
    const confirmed = await confirmAction({
      title: t("catalogs.editConfirmTitle", { singular: meta.singular }),
      description: t("catalogs.editConfirmDesc", { name: clean, status: statusLabel }),
      confirmLabel: t("catalogs.saveChanges"),
    });
    if (!confirmed) return;

    setUpdating(true);
    try {
      await saveRecord(editItem.uuid, clean, editColor, editActive);
      notifySuccess(
        t("catalogs.editSuccessTitle"),
        t("catalogs.editSuccessDesc", { name: clean, status: statusLabel })
      );
      setEditItem(null);
      await loadItems();
    } catch (err) {
      showErrorDialog(t("catalogs.editErrorTitle", { singular: meta.singular }), err);
    } finally {
      setUpdating(false);
    }
  };

  const handleToggleActive = async (item: CatalogItem, nextActive: boolean) => {
    const confirmed = await confirmAction({
      title: nextActive
        ? t("catalogs.activateConfirmTitle", { name: item.name })
        : t("catalogs.deactivateConfirmTitle", { name: item.name }),
      description: nextActive
        ? t("catalogs.activateConfirmDesc", { name: item.name })
        : t("catalogs.deactivateConfirmDesc", { name: item.name }),
      confirmLabel: nextActive ? t("catalogs.activate") : t("catalogs.deactivate"),
    });
    if (!confirmed) return;
    try {
      await saveRecord(item.uuid, item.name, item.color || "#3b82f6", nextActive);
      notifySuccess(
        t("catalogs.statusUpdatedTitle"),
        t("catalogs.statusUpdatedDesc", {
          name: item.name,
          status: nextActive ? t("common.active") : t("common.inactive"),
        })
      );
      await loadItems();
    } catch (err) {
      showErrorDialog(t("catalogs.statusUpdateErrorTitle"), err);
    }
  };

  const handleDelete = async (item: CatalogItem) => {
    const confirmed = await confirmAction({
      title: t("catalogs.deleteConfirmTitle", { name: item.name }),
      description: t("catalogs.deleteConfirmDesc"),
      confirmLabel: t("catalogs.deleteConfirmAction"),
      variant: "destructive",
    });
    if (!confirmed) return;
    try {
      if (kind === "authors") {
        await api.deleteAuthor(item.uuid);
      } else if (kind === "tags") {
        await api.deleteTag(item.uuid);
      } else if (kind === "languages") {
        await api.deleteLanguage(item.uuid);
      } else if (kind === "musicGenres") {
        await api.deleteMusicGenre(item.uuid);
      } else {
        await api.deleteSongType(item.uuid);
      }
      if (editItem?.uuid === item.uuid) setEditItem(null);
      notifySuccess(
        t("catalogs.deleteSuccessTitle"),
        t("catalogs.deleteSuccessDesc", { name: item.name })
      );
      await loadItems();
    } catch (err) {
      showErrorDialog(t("catalogs.deleteErrorTitle"), err);
    }
  };

  const handleRestore = async (item: CatalogItem) => {
    const confirmed = await confirmAction({
      title: t("catalogs.restoreConfirmTitle", { name: item.name }),
      description: t("catalogs.restoreConfirmDesc", { name: item.name }),
      confirmLabel: t("catalogs.restoreAction"),
    });
    if (!confirmed) return;
    try {
      if (kind === "authors") {
        await api.restoreAuthor(item.uuid);
      } else if (kind === "tags") {
        await api.restoreTag(item.uuid);
      } else if (kind === "languages") {
        await api.restoreLanguage(item.uuid);
      } else if (kind === "musicGenres") {
        await api.restoreMusicGenre(item.uuid);
      } else {
        await api.restoreSongType(item.uuid);
      }
      notifySuccess(
        t("catalogs.restoreSuccessTitle"),
        t("catalogs.restoreSuccessDesc", { name: item.name })
      );
      await loadItems(true);
    } catch (err) {
      showErrorDialog(t("catalogs.restoreErrorTitle"), err);
    }
  };

  return (
    <div className="page-shell">
      <PageContainer className="flex-1 min-h-0 flex flex-col gap-5 overflow-hidden">
      <PageHeader
        icon={meta.headerIcon}
        title={meta.pageTitle}
        subtitle={meta.pageSubtitle}
      />

      <div className="flex-1 grid grid-cols-[minmax(0,1fr)_clamp(320px,24vw,440px)] gap-6 overflow-hidden">
      {/* RIGHT: Floating Add-Only Container (shadcn/ui Card) */}
      <aside className="order-2 h-full overflow-y-auto">
        <Card>
          <form onSubmit={handleAddSubmit}>
            <CardHeader>
              <div className="flex items-center gap-2.5 min-w-0">
                <PlusCircle className="h-4 w-4 text-primary shrink-0" />
                <CardTitle className="truncate">
                  {t("catalogs.addCardTitle", { singular: meta.singular })}
                </CardTitle>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="catalog-add-name">{t("catalogs.nameLabel")}</Label>
                <Input
                  id="catalog-add-name"
                  leftIcon={meta.icon}
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  placeholder={meta.placeholder}
                  required
                  autoFocus
                />
              </div>

              {hasColor && (
                <div className="space-y-2">
                  <Label className="block">{t("catalogs.tagColorLabel")}</Label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={addColor}
                      onChange={(e) => setAddColor(e.target.value)}
                      className="h-8 w-12 rounded-md border border-input cursor-pointer bg-background"
                    />
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {PRESET_TAG_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setAddColor(hex)}
                          className={`h-5 w-5 rounded-full transition-transform ${
                            addColor.toLowerCase() === hex ? "scale-110 ring-2 ring-ring ring-offset-1" : ""
                          }`}
                          style={{ backgroundColor: hex }}
                          title={hex}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="pt-1">
                    <span
                      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold border"
                      style={{
                        backgroundColor: `${addColor}22`,
                        borderColor: `${addColor}55`,
                        color: addColor,
                      }}
                    >
                      #{addName.trim() || t("catalogs.previewTag")}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl bg-muted/40 px-3.5 py-2.5">
                <div>
                  <div className="text-xs font-medium">{t("catalogs.statusLabel")}</div>
                  <div className="text-[11px] text-muted-foreground">
                    {addActive ? t("common.active") : t("common.inactive")}
                  </div>
                </div>
                <Switch
                  checked={addActive}
                  onCheckedChange={setAddActive}
                  aria-label={t("catalogs.activeStatusAria")}
                />
              </div>
            </CardContent>

            <CardFooter>
              <Button type="submit" size="sm" disabled={adding || !addName.trim()}>
                <Plus className="h-3.5 w-3.5" /> {t("common.add")}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </aside>

      {/* LEFT: Floating Table Card Container (shadcn/ui Card) */}
      <Card className="order-1 h-full flex flex-col">
        {/* Card Header: Title + count on left, pill search + Admin history icon on right */}
        <CardHeader>
          <div className="flex items-center gap-2.5 min-w-0">
            {meta.icon}
            <h1 className="text-sm font-bold truncate">{meta.listTitle}</h1>
            <span className="inline-flex items-center justify-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              {filteredItems.length}
            </span>
            {showDeleted && (
              <span className="inline-flex items-center rounded-full bg-destructive/15 text-destructive px-2 py-0.5 text-[11px] font-semibold">
                {t("catalogs.deletedBadge")}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Input
              data-global-search="true"
              leftIcon={<Search />}
              rightAddon={
                <InputGroupAddon align="inline-end">
                  <ShortcutKbd combo={focusSearchShortcut} />
                </InputGroupAddon>
              }
              groupClassName="w-64 rounded-full"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={meta.filterPlaceholder}
            />
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowDeleted((v) => !v)}
                title={
                  showDeleted
                    ? t("catalogs.backToActiveTooltip")
                    : t("catalogs.viewDeletedTooltip")
                }
                aria-label={
                  showDeleted
                    ? t("catalogs.backToActiveTooltip")
                    : t("catalogs.viewDeletedTooltip")
                }
                className={`h-8 w-8 rounded-full flex items-center justify-center transition-all duration-150 ${
                  showDeleted
                    ? "bg-destructive/15 text-destructive hover:bg-destructive/25"
                    : "bg-transparent text-muted-foreground hover:text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12]"
                }`}
              >
                <History className="h-4 w-4" />
              </button>
            )}
          </div>
        </CardHeader>

        {/* Rounded Table Container (matches Settings tables) */}
        <div className="px-5 pb-5 pt-2 flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="rounded-xl border border-border/70 bg-background/70 flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Table Column Headers */}
            <div className="surface-table-header grid grid-cols-[1fr_100px_140px_90px] items-center">
              <div>{t("catalogs.colName")}</div>
              <div className="text-center">{t("catalogs.colSongs")}</div>
              <div className="text-center">{t("catalogs.colStatus")}</div>
              <div className="text-right">{t("catalogs.colActions")}</div>
            </div>

            {/* Scrollable Table Body */}
            <div ref={tableBodyRef} className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/60">
          {paginatedItems.length === 0 ? (
            <EmptyState
              icon={
                search.trim() ? (
                  <SearchX className="h-6 w-6" />
                ) : kind === "authors" ? (
                  <Mic2 className="h-6 w-6" />
                ) : kind === "tags" ? (
                  <Tags className="h-6 w-6" />
                ) : kind === "languages" ? (
                  <Globe className="h-6 w-6" />
                ) : (
                  <Layers className="h-6 w-6" />
                )
              }
              title={
                search.trim()
                  ? t("catalogs.emptySearchTitle")
                  : t("catalogs.emptyListTitle", { list: meta.listTitleLower })
              }
              description={
                search.trim()
                  ? t("catalogs.emptySearchDesc", { query: search.trim() })
                  : t("catalogs.emptyListDesc", { singular: meta.singular })
              }
              action={
                search.trim() ? (
                  <Button size="sm" variant="outline" onClick={() => setSearch("")}>
                    {t("catalogs.clearSearch")}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            paginatedItems.map((item) => {
              const tagColor = item.color || "#3b82f6";
              return (
                <div
                  key={item.uuid}
                  onContextMenu={(e) => {
                    const items: ContextMenuEntry[] = showDeleted
                      ? [
                          {
                            label: t("catalogs.ctxRestore"),
                            icon: <RotateCcw />,
                            onSelect: () => void handleRestore(item),
                          },
                        ]
                      : [
                          {
                            label: t("common.edit"),
                            icon: <SquarePen />,
                            onSelect: () => openEditModal(item),
                          },
                          {
                            label: item.active
                              ? t("catalogs.deactivate")
                              : t("catalogs.activate"),
                            icon: <History />,
                            onSelect: () => void handleToggleActive(item, !item.active),
                          },
                          { type: "separator" },
                          {
                            label: t("common.delete"),
                            icon: <Trash2 />,
                            destructive: true,
                            onSelect: () => void handleDelete(item),
                          },
                        ];
                    openContextMenu(e, items, isTag ? `#${item.name}` : item.name);
                  }}
                  className="grid grid-cols-[1fr_100px_140px_90px] items-center px-5 py-3 hover:bg-accent/40 transition-colors"
                >
                  {/* NAME */}
                  <div className="min-w-0 pr-3">
                    {hasColor ? (
                      <span
                        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold border max-w-full truncate"
                        style={{
                          backgroundColor: `${tagColor}22`,
                          borderColor: `${tagColor}55`,
                          color: tagColor,
                        }}
                      >
                        {isTag ? `#${item.name}` : item.name}
                      </span>
                    ) : (
                      <span
                        className={`text-xs font-medium truncate block ${
                          !item.active ? "text-muted-foreground line-through" : ""
                        }`}
                      >
                        {item.name}
                      </span>
                    )}
                  </div>

                  {/* SONGS COUNT */}
                  <div className="flex justify-center">
                    <span className="inline-flex items-center justify-center min-w-[26px] rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                      {item.songCount}
                    </span>
                  </div>

                  {/* STATUS (Compact Switch + Pill, or Deleted pill with audit tooltip) */}
                  <div className="flex items-center justify-center gap-2">
                    {showDeleted ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium border bg-destructive/10 text-destructive border-destructive/30 cursor-help">
                            {t("catalogs.statusRemoved")}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="space-y-1 max-w-[240px]">
                          <div className="font-semibold text-destructive">
                            {t("catalogs.deletedRelative", {
                              relative: formatRelativeTime(item.deletedAt),
                            })}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {t("catalogs.deletedDateLabel")}{" "}
                            <span className="text-foreground">
                              {formatLocalDateTime(item.deletedAt)}
                            </span>
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {t("catalogs.deletedByLabel")}{" "}
                            <span className="text-foreground font-medium">
                              {item.deletedByName || t("catalogs.unknownUser")}
                            </span>
                          </div>
                        </TooltipContent>
                      </Tooltip>
                    ) : (
                      <>
                        <Switch
                          checked={item.active}
                          onCheckedChange={(checked) => void handleToggleActive(item, checked)}
                          aria-label={t("catalogs.itemStatusAria", { name: item.name })}
                        />
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                            item.active
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                              : "bg-muted text-muted-foreground border-border"
                          }`}
                        >
                          {item.active ? t("common.active") : t("common.inactive")}
                        </span>
                      </>
                    )}
                  </div>

                  {/* ACTIONS */}
                  <div className="flex items-center justify-end gap-1">
                    {showDeleted ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-[11px]"
                        title={t("catalogs.ctxRestore")}
                        onClick={() => void handleRestore(item)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> {t("catalogs.restoreAction")}
                      </Button>
                    ) : (
                      <>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          title={t("common.edit")}
                          aria-label={t("common.edit")}
                          onClick={() => openEditModal(item)}
                        >
                          <SquarePen className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          title={t("catalogs.deleteConfirmAction")}
                          aria-label={t("catalogs.deleteConfirmAction")}
                          onClick={() => void handleDelete(item)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

            {/* Pagination Footer */}
            <div className="border-t border-border/60 bg-muted/15">
              <TablePagination
                totalItems={filteredItems.length}
                page={page}
                pageSize={pageSize}
                autoPageSize={autoPageSize}
                isAutoPageSize={isAutoPageSize}
                onResetAutoPageSize={() => setManualPageSize(null)}
                onPageChange={setPage}
                onPageSizeChange={(next) => setManualPageSize(next)}
              />
            </div>
          </div>
        </div>
      </Card>
      </div>

      {/* EDIT MODAL DIALOG (shadcn/ui Dialog) */}
      <Dialog open={Boolean(editItem)} onOpenChange={(open) => !open && setEditItem(null)}>
        <DialogContent>
          {editItem && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {t("catalogs.editDialogTitle", { singular: meta.singular })}
                </DialogTitle>
                <DialogDescription>{t("catalogs.editDialogDesc")}</DialogDescription>
              </DialogHeader>

              <form onSubmit={handleEditSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="catalog-edit-name">{t("catalogs.nameLabel")}</Label>
                  <Input
                    id="catalog-edit-name"
                    leftIcon={meta.icon}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder={meta.placeholder}
                    required
                    autoFocus
                  />
                </div>

                {hasColor && (
                  <div className="space-y-2">
                    <Label className="block">{t("catalogs.tagColorLabel")}</Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={editColor}
                        onChange={(e) => setEditColor(e.target.value)}
                        className="h-8 w-12 rounded-md border border-input cursor-pointer bg-background"
                      />
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {PRESET_TAG_COLORS.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setEditColor(hex)}
                            className={`h-5 w-5 rounded-full transition-transform ${
                              editColor.toLowerCase() === hex ? "scale-110 ring-2 ring-ring ring-offset-1" : ""
                            }`}
                            style={{ backgroundColor: hex }}
                            title={hex}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="pt-1">
                      <span
                        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold border"
                        style={{
                          backgroundColor: `${editColor}22`,
                          borderColor: `${editColor}55`,
                          color: editColor,
                        }}
                      >
                        #{editName.trim() || t("catalogs.previewTag")}
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between rounded-xl bg-muted/40 px-3.5 py-2.5">
                  <div>
                    <div className="text-xs font-medium">{t("catalogs.statusLabel")}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {editActive ? t("common.active") : t("common.inactive")}
                    </div>
                  </div>
                  <Switch
                    checked={editActive}
                    onCheckedChange={setEditActive}
                    aria-label={t("catalogs.activeStatusAria")}
                  />
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" size="sm" onClick={() => setEditItem(null)}>
                    {t("common.cancel")}
                  </Button>
                  <Button type="submit" size="sm" disabled={updating || !editName.trim()}>
                    <Save className="h-3.5 w-3.5" /> {t("catalogs.saveChanges")}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
      </PageContainer>
    </div>
  );
};
