import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  DoorOpen,
  History,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  Search,
  SearchX,
  SquarePen,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { normalizeSearchText } from "@/lib/utils";
import { useT } from "@/i18n";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroupAddon } from "@/components/ui/input-group";
import { ShortcutKbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/primitives";
import { EmptyState } from "@/components/ui/empty-state";
import { TablePagination, useAutoPageSize } from "@/components/ui/table-pagination";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ChurchSpace, ChurchSpaceEquipment } from "@/types/models";

const EQUIPMENT_OPTIONS: ChurchSpaceEquipment[] = [
  "projector",
  "sound",
  "piano",
  "ac",
  "kitchen",
  "restroom",
  "streaming",
  "whiteboard",
];

interface SpacesTabPanelProps {
  isAdmin: boolean;
  spaces: ChurchSpace[];
  onReload: () => Promise<void>;
}

export const SpacesTabPanel: React.FC<SpacesTabPanelProps> = ({
  isAdmin,
  spaces,
  onReload,
}) => {
  const { t } = useT();
  const focusSearchShortcut = useShortcutsStore((s) => s.shortcuts.focus_search);

  // Search, trash & pagination
  const [showTrash, setShowTrash] = useState(false);
  const [trashedSpaces, setTrashedSpaces] = useState<ChurchSpace[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const tableContainerRef = useRef<HTMLDivElement | null>(null);

  const loadTrash = async () => {
    try {
      const list = await api.listChurchSpaces(true);
      setTrashedSpaces(list);
    } catch {
      setTrashedSpaces([]);
    }
  };

  useEffect(() => {
    if (showTrash) {
      void loadTrash();
    }
  }, [showTrash]);

  const {
    pageSize,
    autoPageSize,
    isAutoPageSize,
    setManualPageSize,
  } = useAutoPageSize(tableContainerRef, {
    rowHeight: 56,
    minRows: 4,
    maxRows: 50,
    fallback: 8,
    paddingY: 44,
  });

  // Create form (right floating pane)
  const [newName, setNewName] = useState("");
  const [newLocationNote, setNewLocationNote] = useState("");
  const [newCapacity, setNewCapacity] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newEquipment, setNewEquipment] = useState<ChurchSpaceEquipment[]>([]);
  const [newActive, setNewActive] = useState(true);
  const [creating, setCreating] = useState(false);

  // Edit modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingUuid, setEditingUuid] = useState<string | null>(null);
  const [editSortOrder, setEditSortOrder] = useState(0);
  const [editName, setEditName] = useState("");
  const [editLocationNote, setEditLocationNote] = useState("");
  const [editCapacity, setEditCapacity] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editEquipment, setEditEquipment] = useState<ChurchSpaceEquipment[]>([]);
  const [editActive, setEditActive] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  const equipmentLabel = (eq: ChurchSpaceEquipment): string => {
    switch (eq) {
      case "projector":
        return t("churchAdmin.equip_projector");
      case "sound":
        return t("churchAdmin.equip_sound");
      case "piano":
        return t("churchAdmin.equip_piano");
      case "ac":
        return t("churchAdmin.equip_ac");
      case "kitchen":
        return t("churchAdmin.equip_kitchen");
      case "restroom":
        return t("churchAdmin.equip_restroom");
      case "streaming":
        return t("churchAdmin.equip_streaming");
      case "whiteboard":
        return t("churchAdmin.equip_whiteboard");
    }
  };

  const toggleEquip = (
    list: ChurchSpaceEquipment[],
    setList: React.Dispatch<React.SetStateAction<ChurchSpaceEquipment[]>>,
    item: ChurchSpaceEquipment
  ) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const sourceSpaces = showTrash ? trashedSpaces : spaces;

  const filteredSpaces = useMemo(() => {
    const q = normalizeSearchText(search);
    if (!q) return sourceSpaces;
    return sourceSpaces.filter((sp) => {
      const equipText = (sp.equipment ?? []).map((e) => equipmentLabel(e)).join(" ");
      const hay = normalizeSearchText(
        [
          sp.name,
          sp.locationNote ?? "",
          sp.description ?? "",
          sp.capacity !== null && sp.capacity !== undefined ? String(sp.capacity) : "",
          equipText,
        ].join(" ")
      );
      return hay.includes(q);
    });
  }, [sourceSpaces, search, t]);

  const totalPages = Math.max(1, Math.ceil(filteredSpaces.length / pageSize));
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const paginatedSpaces = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredSpaces.slice(start, start + pageSize);
  }, [filteredSpaces, page, pageSize]);

  const parseCapacity = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      await api.saveChurchSpace({
        uuid: null,
        name: newName.trim(),
        locationNote: newLocationNote.trim() || null,
        capacity: parseCapacity(newCapacity),
        description: newDescription.trim() || null,
        equipment: newEquipment,
        sortOrder: spaces.length,
        active: newActive,
      });
      setNewName("");
      setNewLocationNote("");
      setNewCapacity("");
      setNewDescription("");
      setNewEquipment([]);
      setNewActive(true);
      await onReload();
      notifySuccess(t("churchAdmin.spaceCreatedTitle"));
    } catch (err) {
      showErrorDialog(t("churchAdmin.spaceSaveError"), err);
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (sp: ChurchSpace) => {
    setEditingUuid(sp.uuid);
    setEditSortOrder(sp.sortOrder);
    setEditName(sp.name);
    setEditLocationNote(sp.locationNote ?? "");
    setEditCapacity(sp.capacity !== null && sp.capacity !== undefined ? String(sp.capacity) : "");
    setEditDescription(sp.description ?? "");
    setEditEquipment(sp.equipment ?? []);
    setEditActive(sp.active);
    setEditModalOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUuid || !editName.trim()) return;
    setSavingEdit(true);
    try {
      await api.saveChurchSpace({
        uuid: editingUuid,
        name: editName.trim(),
        locationNote: editLocationNote.trim() || null,
        capacity: parseCapacity(editCapacity),
        description: editDescription.trim() || null,
        equipment: editEquipment,
        sortOrder: editSortOrder,
        active: editActive,
      });
      setEditModalOpen(false);
      await onReload();
      notifySuccess(t("churchAdmin.spaceUpdatedTitle"));
    } catch (err) {
      showErrorDialog(t("churchAdmin.spaceSaveError"), err);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (sp: ChurchSpace, nextActive: boolean) => {
    try {
      await api.saveChurchSpace({
        uuid: sp.uuid,
        name: sp.name,
        locationNote: sp.locationNote ?? null,
        capacity: sp.capacity ?? null,
        description: sp.description ?? null,
        equipment: sp.equipment ?? [],
        sortOrder: sp.sortOrder,
        active: nextActive,
      });
      await onReload();
    } catch (err) {
      showErrorDialog(t("churchAdmin.spaceSaveError"), err);
    }
  };

  const handleDelete = async (sp: ChurchSpace) => {
    const ok = await confirmAction({
      title: t("churchAdmin.deleteSpaceConfirmTitle", { name: sp.name }),
      description: t("churchAdmin.deleteSpaceConfirmDesc"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteChurchSpace(sp.uuid);
      await onReload();
      if (showTrash) await loadTrash();
      notifySuccess(t("churchAdmin.spaceDeletedTitle"));
    } catch (err) {
      showErrorDialog(t("churchAdmin.spaceDeleteError"), err);
    }
  };

  const handleRestore = async (sp: ChurchSpace) => {
    try {
      await api.restoreChurchSpace(sp.uuid);
      await Promise.all([onReload(), loadTrash()]);
      notifySuccess(t("churchAdmin.restoredTitle"), sp.name);
    } catch (err) {
      showErrorDialog(t("churchAdmin.restoreError"), err);
    }
  };

  const renderEquipmentPicker = (
    selected: ChurchSpaceEquipment[],
    setSelected: React.Dispatch<React.SetStateAction<ChurchSpaceEquipment[]>>
  ) => (
    <div className="flex flex-wrap gap-1.5">
      {EQUIPMENT_OPTIONS.map((eq) => {
        const active = selected.includes(eq);
        return (
          <button
            key={eq}
            type="button"
            onClick={() => toggleEquip(selected, setSelected, eq)}
            className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium border transition-colors ${
              active
                ? "bg-primary/15 text-primary border-primary/35"
                : "bg-background/60 text-muted-foreground border-border/70 hover:text-foreground hover:border-border"
            }`}
          >
            {equipmentLabel(eq)}
          </button>
        );
      })}
    </div>
  );

  return (
    <div
      className={`flex-1 min-h-0 grid grid-cols-1 overflow-hidden ${
        isAdmin ? "lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_385px]" : ""
      }`}
    >
      {/* Left pane: Spaces table */}
      <div className="min-w-0 flex flex-col min-h-0 overflow-hidden">
        <div className="px-5 pt-4 pb-2 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <DoorOpen className="h-4 w-4 text-primary shrink-0" />
            <h2 className="text-sm font-semibold text-foreground truncate">
              {t("churchAdmin.spacesListTitle")}
            </h2>
            <span className="inline-flex items-center justify-center rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
              {filteredSpaces.length}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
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
                  setPage(1);
                }}
              >
                <History className="h-3.5 w-3.5" />
              </RoundIconButton>
            )}

            <div className="relative w-full sm:w-[270px] shrink-0">
            <Input
              ref={searchRef}
              data-global-search="true"
              leftIcon={<Search />}
              rightAddon={
                !search ? (
                  <InputGroupAddon align="inline-end">
                    <ShortcutKbd combo={focusSearchShortcut} />
                  </InputGroupAddon>
                ) : undefined
              }
              groupClassName="w-full rounded-full"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t("churchAdmin.spacesSearchPlaceholder")}
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                  searchRef.current?.focus();
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 rounded"
                aria-label={t("hymnalExtra.clearBtn")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            </div>
          </div>
        </div>

        <div className="px-5 pb-5 pt-2 flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="rounded-xl border border-border/70 bg-background/70 overflow-hidden flex-1 min-h-0 flex flex-col">
            <div
              className={`surface-table-header grid items-center shrink-0 ${
                isAdmin
                  ? "grid-cols-[minmax(160px,1.2fr)_110px_minmax(150px,1.1fr)_84px_76px]"
                  : "grid-cols-[minmax(180px,1.2fr)_115px_minmax(160px,1.1fr)_90px]"
              }`}
            >
              <div>{t("churchAdmin.spaceColName")}</div>
              <div>{t("churchAdmin.spaceColCapacity")}</div>
              <div>{t("churchAdmin.spaceColEquipment")}</div>
              <div className="text-center">{t("churchAdmin.spaceColStatus")}</div>
              {isAdmin && <div className="text-right">{t("churchAdmin.colActions")}</div>}
            </div>

            <div
              ref={tableContainerRef}
              className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/60 text-xs"
            >
              {sourceSpaces.length === 0 ? (
                <div className="h-full flex items-center justify-center p-6">
                  <EmptyState
                    compact
                    icon={showTrash ? <History className="h-5 w-5" /> : <DoorOpen className="h-5 w-5" />}
                    title={
                      showTrash ? t("churchAdmin.trashEmptyTitle") : t("churchAdmin.spacesEmptyTitle")
                    }
                    description={
                      showTrash ? t("churchAdmin.trashEmptyDesc") : t("churchAdmin.spacesEmptyDesc")
                    }
                  />
                </div>
              ) : filteredSpaces.length === 0 ? (
                <div className="h-full flex items-center justify-center p-6">
                  <EmptyState
                    compact
                    icon={<SearchX className="h-5 w-5" />}
                    title={t("churchAdmin.spacesNoResultsTitle")}
                    description={t("churchAdmin.spacesNoResultsDesc")}
                    action={
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSearch("");
                          setPage(1);
                        }}
                      >
                        {t("hymnalExtra.clearBtn")}
                      </Button>
                    }
                  />
                </div>
              ) : (
                paginatedSpaces.map((sp) => (
                  <div
                    key={sp.uuid}
                    className={`px-5 py-3 grid items-center gap-2 transition-colors hover:bg-accent/40 ${
                      isAdmin
                        ? "grid-cols-[minmax(160px,1.2fr)_110px_minmax(150px,1.1fr)_84px_76px]"
                        : "grid-cols-[minmax(180px,1.2fr)_115px_minmax(160px,1.1fr)_90px]"
                    } ${sp.active || showTrash ? "" : "opacity-60"}`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground leading-tight truncate">
                        {sp.name}
                      </div>
                      {sp.locationNote && (
                        <div className="inline-flex items-center gap-1 text-[11px] text-muted-foreground mt-0.5 max-w-full">
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span className="truncate">{sp.locationNote}</span>
                        </div>
                      )}
                      {sp.description && (
                        <div className="text-[11px] text-muted-foreground/90 line-clamp-1 mt-0.5">
                          {sp.description}
                        </div>
                      )}
                    </div>

                    <div className="whitespace-nowrap">
                      {sp.capacity !== null && sp.capacity !== undefined ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted/70 border border-border/60 px-2 py-0.5 text-[11px] font-medium text-foreground tabular-nums">
                          <Users className="h-3 w-3 text-muted-foreground" />
                          {t("churchAdmin.spaceCapacityPeople", { count: sp.capacity })}
                        </span>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">
                          {t("churchAdmin.spaceCapacityUnset")}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      {sp.equipment && sp.equipment.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {sp.equipment.map((eq) => (
                            <span
                              key={eq}
                              className="inline-flex items-center rounded-full bg-background/80 border border-border/70 px-2 py-0.5 text-[10.5px] text-foreground/90"
                            >
                              {equipmentLabel(eq)}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">
                          {t("churchAdmin.spaceNoEquipment")}
                        </span>
                      )}
                    </div>

                    <div className="flex justify-center">
                      {isAdmin && !showTrash ? (
                        <Switch
                          checked={sp.active}
                          onCheckedChange={(checked) => void handleToggleActive(sp, checked)}
                          aria-label={sp.name}
                        />
                      ) : (
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-medium border ${
                            sp.active && !showTrash
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                              : "bg-muted text-muted-foreground border-border"
                          }`}
                        >
                          {sp.active && !showTrash ? t("common.active") : t("common.inactive")}
                        </span>
                      )}
                    </div>

                    {isAdmin && (
                      <div className="flex items-center justify-end gap-1">
                        {showTrash ? (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-primary hover:text-primary"
                            title={t("churchAdmin.restoreBtn")}
                            aria-label={t("churchAdmin.restoreBtn")}
                            onClick={() => void handleRestore(sp)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </Button>
                        ) : (
                          <>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              title={t("common.edit")}
                              aria-label={t("common.edit")}
                              onClick={() => openEdit(sp)}
                            >
                              <SquarePen className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              title={t("common.delete")}
                              aria-label={t("common.delete")}
                              onClick={() => void handleDelete(sp)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-border/60 bg-muted/15 shrink-0">
              <TablePagination
                totalItems={filteredSpaces.length}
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
      </div>

      {/* Right floating pane: Create space (Admin only) */}
      {isAdmin && (
        <aside className="min-h-0 m-2.5 lg:ml-0 rounded-2xl flex flex-col overflow-y-auto surface-side-pane p-4">
          <form onSubmit={handleCreate} className="space-y-3.5">
            <div className="flex items-center gap-2 pb-2 border-b border-border/60">
              <Plus className="h-4 w-4 text-primary shrink-0" />
              <h3 className="text-sm font-semibold text-foreground">
                {t("churchAdmin.spaceNewTitle")}
              </h3>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-space-name" className="text-xs">
                {t("churchAdmin.spaceNameLabel")}
              </Label>
              <Input
                id="new-space-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t("churchAdmin.spaceNamePlaceholder")}
                maxLength={120}
                required
                className="h-8 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <Label htmlFor="new-space-location" className="text-xs">
                  {t("churchAdmin.spaceLocationNoteLabel")}
                </Label>
                <Input
                  id="new-space-location"
                  value={newLocationNote}
                  onChange={(e) => setNewLocationNote(e.target.value)}
                  placeholder={t("churchAdmin.spaceLocationNotePlaceholder")}
                  maxLength={160}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-space-capacity" className="text-xs">
                  {t("churchAdmin.spaceCapacityLabel")}
                </Label>
                <Input
                  id="new-space-capacity"
                  type="number"
                  min={0}
                  max={100000}
                  value={newCapacity}
                  onChange={(e) => setNewCapacity(e.target.value)}
                  placeholder={t("churchAdmin.spaceCapacityPlaceholder")}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">{t("churchAdmin.spaceEquipmentLabel")}</Label>
              {renderEquipmentPicker(newEquipment, setNewEquipment)}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-space-desc" className="text-xs">
                {t("churchAdmin.spaceDescriptionLabel")}
              </Label>
              <Textarea
                id="new-space-desc"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder={t("churchAdmin.spaceDescriptionPlaceholder")}
                maxLength={400}
                rows={2}
                className="text-xs resize-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/40 px-3 py-2">
              <Label htmlFor="new-space-active" className="text-xs cursor-pointer">
                {t("churchAdmin.spaceActiveLabel")}
              </Label>
              <Switch
                id="new-space-active"
                checked={newActive}
                onCheckedChange={setNewActive}
              />
            </div>

            <Button
              type="submit"
              className="w-full"
              size="sm"
              disabled={creating || !newName.trim()}
            >
              <Plus className="h-3.5 w-3.5 mr-1.5" />
              {t("churchAdmin.createSpaceBtn")}
            </Button>
          </form>
        </aside>
      )}

      {/* Edit Space Modal */}
      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <form onSubmit={handleSaveEdit}>
            <DialogHeader>
              <DialogTitle>{t("churchAdmin.spaceEditTitle")}</DialogTitle>
            </DialogHeader>

            <div className="space-y-3.5 py-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-space-name" className="text-xs">
                  {t("churchAdmin.spaceNameLabel")}
                </Label>
                <Input
                  id="edit-space-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder={t("churchAdmin.spaceNamePlaceholder")}
                  maxLength={120}
                  required
                  className="h-8 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-space-location" className="text-xs">
                    {t("churchAdmin.spaceLocationNoteLabel")}
                  </Label>
                  <Input
                    id="edit-space-location"
                    value={editLocationNote}
                    onChange={(e) => setEditLocationNote(e.target.value)}
                    placeholder={t("churchAdmin.spaceLocationNotePlaceholder")}
                    maxLength={160}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edit-space-capacity" className="text-xs">
                    {t("churchAdmin.spaceCapacityLabel")}
                  </Label>
                  <Input
                    id="edit-space-capacity"
                    type="number"
                    min={0}
                    max={100000}
                    value={editCapacity}
                    onChange={(e) => setEditCapacity(e.target.value)}
                    placeholder={t("churchAdmin.spaceCapacityPlaceholder")}
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{t("churchAdmin.spaceEquipmentLabel")}</Label>
                {renderEquipmentPicker(editEquipment, setEditEquipment)}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-space-desc" className="text-xs">
                  {t("churchAdmin.spaceDescriptionLabel")}
                </Label>
                <Textarea
                  id="edit-space-desc"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder={t("churchAdmin.spaceDescriptionPlaceholder")}
                  maxLength={400}
                  rows={2}
                  className="text-xs resize-none"
                />
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/40 px-3 py-2">
                <Label htmlFor="edit-space-active" className="text-xs cursor-pointer">
                  {t("churchAdmin.spaceActiveLabel")}
                </Label>
                <Switch
                  id="edit-space-active"
                  checked={editActive}
                  onCheckedChange={setEditActive}
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditModalOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" size="sm" disabled={savingEdit || !editName.trim()}>
                <Save className="h-3.5 w-3.5 mr-1.5" />
                {t("common.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
