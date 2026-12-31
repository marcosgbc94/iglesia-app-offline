import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BookMarked,
  BookOpen,
  Check,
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
  Tag,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import type { SongSource, SongSourceFieldInput, SongSourceInput } from "@/types/models";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroupAddon } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
import { Popover } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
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

interface SourceFormFieldsProps {
  name: string;
  onNameChange: (v: string) => void;
  nameInputRef?: React.RefObject<HTMLInputElement>;
  kind: "fisica" | "virtual";
  onKindChange: (v: "fisica" | "virtual") => void;
  baseUrl: string;
  onBaseUrlChange: (v: string) => void;
  active: boolean;
  onActiveChange: (v: boolean) => void;
  fields: EditableField[];
  onFieldsChange: React.Dispatch<React.SetStateAction<EditableField[]>>;
  compact?: boolean;
}

interface FieldDraft {
  name: string;
  abbreviation: string;
  dataType: "text" | "number" | "url";
  searchable: boolean;
  showInList: boolean;
}

interface FieldPopoverFormProps {
  title: string;
  initial: FieldDraft;
  submitLabel: string;
  onCancel: () => void;
  onSubmit: (draft: FieldDraft) => void;
}

const FieldPopoverForm: React.FC<FieldPopoverFormProps> = ({
  title,
  initial,
  submitLabel,
  onCancel,
  onSubmit,
}) => {
  const { t } = useT();
  const [draft, setDraft] = useState<FieldDraft>(initial);

  useEffect(() => {
    setDraft(initial);
  }, [
    initial.name,
    initial.abbreviation,
    initial.dataType,
    initial.searchable,
    initial.showInList,
  ]);

  const canSave = draft.name.trim().length > 0;

  const handleConfirm = () => {
    if (!canSave) return;
    onSubmit({
      ...draft,
      name: draft.name.trim(),
      abbreviation: draft.abbreviation.trim(),
    });
  };

  return (
    <div className="w-full space-y-2.5">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/60">
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <Tag className="h-3.5 w-3.5 text-primary shrink-0" />
          <span>{title}</span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label={t("common.cancel")}
          className="h-6 w-6 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-1.5">
        <Label className="text-[11px]">{t("sources.fieldNameLabel")}</Label>
        <Input
          leftIcon={<Type />}
          value={draft.name}
          onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleConfirm();
            }
          }}
          placeholder={t("sources.fieldNameInputPlaceholder")}
          autoFocus
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1.5">
          <Label className="text-[11px]">{t("sources.fieldAbbrevLabel")}</Label>
          <Input
            leftIcon={<Tag />}
            value={draft.abbreviation}
            onChange={(e) => setDraft((prev) => ({ ...prev, abbreviation: e.target.value }))}
            title={t("sources.fieldAbbrevTooltip")}
            placeholder={
              draft.name.trim().length > 3
                ? `${draft.name.trim().slice(0, 3)}.`
                : draft.name.trim() || t("sources.fieldAbbrevPlaceholder")
            }
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-[11px]">{t("sources.fieldDataTypeLabel")}</Label>
          <Select
            value={draft.dataType}
            onValueChange={(val) =>
              setDraft((prev) => ({
                ...prev,
                dataType: val as "text" | "number" | "url",
              }))
            }
          >
            <SelectTrigger className="h-8 w-full text-xs">
              <div className="flex items-center gap-1.5 min-w-0">
                {draft.dataType === "number" ? (
                  <Hash className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                ) : draft.dataType === "url" ? (
                  <Link2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                ) : (
                  <Type className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                )}
                <span className="truncate">
                  {draft.dataType === "number"
                    ? t("sources.dataTypeNumber")
                    : draft.dataType === "url"
                      ? t("sources.dataTypeUrl")
                      : t("sources.dataTypeText")}
                </span>
              </div>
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
        </div>
      </div>

      <div className="space-y-2 pt-2 border-t border-border/60">
        <label className="flex items-center justify-between gap-2 text-xs cursor-pointer select-none">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Search className="h-3.5 w-3.5 text-primary shrink-0" />
            <span>{t("sources.fieldSearchable")}</span>
          </span>
          <Switch
            checked={draft.searchable}
            onCheckedChange={(v) => setDraft((prev) => ({ ...prev, searchable: v }))}
          />
        </label>
        <label className="flex items-center justify-between gap-2 text-xs cursor-pointer select-none">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Eye className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            <span>{t("sources.fieldShowInCover")}</span>
          </span>
          <Switch
            checked={draft.showInList}
            onCheckedChange={(v) => setDraft((prev) => ({ ...prev, showInList: v }))}
          />
        </label>
      </div>

      <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-border/60">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="button" size="sm" disabled={!canSave} onClick={handleConfirm}>
          <Check className="h-3.5 w-3.5" />
          {submitLabel}
        </Button>
      </div>
    </div>
  );
};

const SourceFormFields: React.FC<SourceFormFieldsProps> = ({
  name,
  onNameChange,
  nameInputRef,
  kind,
  onKindChange,
  baseUrl,
  onBaseUrlChange,
  active,
  onActiveChange,
  fields,
  onFieldsChange,
  compact = false,
}) => {
  const { t } = useT();
  const fieldListRef = useRef<HTMLDivElement | null>(null);
  const [draggingFieldIdx, setDraggingFieldIdx] = useState<number | null>(null);
  const [dropSlotIdx, setDropSlotIdx] = useState<number | null>(null);
  const [addPopoverOpen, setAddPopoverOpen] = useState(false);
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);

  const handleAddField = (draft: FieldDraft) => {
    onFieldsChange((prev) => [
      ...prev,
      {
        tempId: crypto.randomUUID(),
        uuid: null,
        name: draft.name,
        abbreviation: draft.abbreviation,
        dataType: draft.dataType,
        sortOrder: prev.length + 1,
        searchable: draft.searchable,
        showInList: draft.showInList,
      },
    ]);
    setAddPopoverOpen(false);
  };

  const handleUpdateField = (tempId: string, draft: FieldDraft) => {
    onFieldsChange((prev) =>
      prev.map((f) =>
        f.tempId === tempId
          ? {
              ...f,
              name: draft.name,
              abbreviation: draft.abbreviation,
              dataType: draft.dataType,
              searchable: draft.searchable,
              showInList: draft.showInList,
            }
          : f
      )
    );
    setEditingFieldId(null);
  };

  const removeField = (tempId: string) => {
    if (editingFieldId === tempId) setEditingFieldId(null);
    onFieldsChange((prev) => prev.filter((f) => f.tempId !== tempId));
  };

  const moveField = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    onFieldsChange((prev) => {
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

  return (
    <div className="space-y-4">
      <div className={compact ? "space-y-3" : "grid grid-cols-1 sm:grid-cols-2 gap-3 items-end"}>
        <div className="space-y-1.5">
          <Label className="block">{t("sources.sourceNameLabel")}</Label>
          <Input
            ref={nameInputRef}
            leftIcon={<BookMarked />}
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder={t("sources.sourceNamePlaceholder")}
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label className="block">{t("sources.sourceKindLabel")}</Label>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-background/90 dark:bg-black/35 p-1 border border-input h-9">
            <button
              type="button"
              onClick={() => onKindChange("fisica")}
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
              onClick={() => onKindChange("virtual")}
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
            onChange={(e) => onBaseUrlChange(e.target.value)}
            placeholder={t("sources.baseUrlPlaceholder")}
            leftIcon={<Link2 />}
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
          onCheckedChange={onActiveChange}
          aria-label={t("sources.activeToggleTitle")}
        />
      </div>

      {/* Delimited Reference Fields List + Popover Card for Add/Edit */}
      <div className="rounded-xl border border-border/70 bg-background/60 overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-border/60 bg-muted/20 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Label className="text-xs font-bold">{t("sources.fieldsTitle")}</Label>
              <span className="inline-flex items-center justify-center rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground tabular-nums">
                {fields.length}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">
              {t("sources.fieldsDesc")}
            </p>
          </div>

          <Popover
            open={addPopoverOpen}
            onOpenChange={(next) => {
              setAddPopoverOpen(next);
              if (next) setEditingFieldId(null);
            }}
            align="end"
            className="w-[332px] p-3.5 overflow-visible"
            trigger={
              <RoundIconButton
                size="sm"
                tone="primary"
                title={t("sources.addField")}
                aria-label={t("sources.addField")}
                onClick={() => {
                  setEditingFieldId(null);
                  setAddPopoverOpen((v) => !v);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
              </RoundIconButton>
            }
          >
            <FieldPopoverForm
              title={t("sources.addField")}
              initial={{
                name: "",
                abbreviation: "",
                dataType: kind === "virtual" ? "url" : "text",
                searchable: true,
                showInList: false,
              }}
              submitLabel={t("common.add")}
              onCancel={() => setAddPopoverOpen(false)}
              onSubmit={handleAddField}
            />
          </Popover>
        </div>

        {fields.length === 0 ? (
          <div className="px-3 py-4">
            <EmptyState
              compact
              icon={<Tag className="h-5 w-5" />}
              title={t("sources.emptyFieldsTitle")}
              description={t("sources.emptyFieldsHint")}
            />
          </div>
        ) : (
          <div ref={fieldListRef} className="divide-y divide-border/60 select-none">
            {fields.map((field, index) => {
              const showDropLineBefore =
                draggingFieldIdx !== null &&
                dropSlotIdx === index &&
                dropSlotIdx !== draggingFieldIdx &&
                dropSlotIdx !== draggingFieldIdx + 1;
              const abbrevPreview =
                field.abbreviation?.trim() ||
                (field.name.trim().length > 3
                  ? `${field.name.trim().slice(0, 3)}.`
                  : field.name.trim());
              return (
                <React.Fragment key={field.tempId}>
                  {showDropLineBefore && (
                    <div className="relative h-0.5 rounded-full bg-primary shadow-[0_0_8px_hsl(var(--primary)/0.85)]">
                      <span className="absolute -left-0.5 -top-[3px] h-2 w-2 rounded-full bg-primary" />
                      <span className="absolute -right-0.5 -top-[3px] h-2 w-2 rounded-full bg-primary" />
                    </div>
                  )}
                  <div
                    data-source-field-row="true"
                    className={`flex items-center gap-2.5 px-3 py-2 transition-colors hover:bg-accent/35 ${
                      draggingFieldIdx === index ? "opacity-50 bg-primary/5" : ""
                    }`}
                  >
                    {fields.length > 1 && (
                      <button
                        type="button"
                        onPointerDown={(e) => handleFieldDragStart(index, e)}
                        className="cursor-grab active:cursor-grabbing text-muted-foreground/70 hover:text-foreground p-0.5 rounded hover:bg-accent/60 touch-none shrink-0"
                        aria-label="⋮⋮"
                      >
                        <GripVertical className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <span className="h-7 w-7 rounded-lg bg-muted/60 text-muted-foreground flex items-center justify-center shrink-0">
                      {field.dataType === "number" ? (
                        <Hash className="h-3.5 w-3.5" />
                      ) : field.dataType === "url" ? (
                        <Link2 className="h-3.5 w-3.5" />
                      ) : (
                        <Type className="h-3.5 w-3.5" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-semibold truncate">{field.name}</span>
                        {abbrevPreview && (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground shrink-0">
                            {abbrevPreview}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-[10.5px] text-muted-foreground">
                        <span>
                          {field.dataType === "number"
                            ? t("sources.dataTypeNumber")
                            : field.dataType === "url"
                              ? t("sources.dataTypeUrl")
                              : t("sources.dataTypeText")}
                        </span>
                        {field.searchable && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="inline-flex items-center text-primary">
                                <Search className="h-3 w-3" />
                              </span>
                            </TooltipTrigger>
                            <TooltipContent>{t("sources.searchableTooltip")}</TooltipContent>
                          </Tooltip>
                        )}
                        {field.showInList && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="inline-flex items-center text-emerald-500">
                                <Eye className="h-3 w-3" />
                              </span>
                            </TooltipTrigger>
                            <TooltipContent>{t("sources.showInCoverTooltip")}</TooltipContent>
                          </Tooltip>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <Popover
                        open={editingFieldId === field.tempId}
                        onOpenChange={(next) => {
                          setEditingFieldId(next ? field.tempId : null);
                          if (next) setAddPopoverOpen(false);
                        }}
                        align="end"
                        className="w-[332px] p-3.5 overflow-visible"
                        trigger={
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            aria-label={t("sources.editFieldTitle")}
                            title={t("sources.editFieldTitle")}
                            onClick={() => {
                              setAddPopoverOpen(false);
                              setEditingFieldId((prev) =>
                                prev === field.tempId ? null : field.tempId
                              );
                            }}
                          >
                            <SquarePen className="h-3.5 w-3.5" />
                          </Button>
                        }
                      >
                        <FieldPopoverForm
                          title={t("sources.editFieldTitle")}
                          initial={{
                            name: field.name,
                            abbreviation: field.abbreviation ?? "",
                            dataType: field.dataType,
                            searchable: field.searchable,
                            showInList: field.showInList,
                          }}
                          submitLabel={t("common.save")}
                          onCancel={() => setEditingFieldId(null)}
                          onSubmit={(draft) => handleUpdateField(field.tempId, draft)}
                        />
                      </Popover>

                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => removeField(field.tempId)}
                        title={t("sources.removeFieldTitle")}
                        aria-label={t("sources.removeFieldTitle")}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
            {draggingFieldIdx !== null &&
              dropSlotIdx === fields.length &&
              dropSlotIdx !== draggingFieldIdx + 1 && (
                <div className="relative h-0.5 rounded-full bg-primary shadow-[0_0_8px_hsl(var(--primary)/0.85)]">
                  <span className="absolute -left-0.5 -top-[3px] h-2 w-2 rounded-full bg-primary" />
                  <span className="absolute -right-0.5 -top-[3px] h-2 w-2 rounded-full bg-primary" />
                </div>
              )}
          </div>
        )}
      </div>
    </div>
  );
};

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
  const createNameInputRef = useRef<HTMLInputElement | null>(null);
  const {
    pageSize,
    autoPageSize,
    isAutoPageSize,
    setManualPageSize,
  } = useAutoPageSize(sourcesTableBodyRef, { rowHeight: 58, minRows: 5, fallback: 10 });

  // Right-panel Create state
  const [creating, setCreating] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createKind, setCreateKind] = useState<"fisica" | "virtual">("fisica");
  const [createBaseUrl, setCreateBaseUrl] = useState("");
  const [createActive, setCreateActive] = useState(true);
  const [createFields, setCreateFields] = useState<EditableField[]>([]);

  // Edit-only Modal state
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editingUuid, setEditingUuid] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editKind, setEditKind] = useState<"fisica" | "virtual">("fisica");
  const [editBaseUrl, setEditBaseUrl] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [editFields, setEditFields] = useState<EditableField[]>([]);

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

  const resetCreateForm = () => {
    setCreateName("");
    setCreateKind("fisica");
    setCreateBaseUrl("");
    setCreateActive(true);
    setCreateFields([]);
  };

  const openEditModal = (src: SongSource) => {
    setEditingUuid(src.uuid);
    setEditName(src.name);
    setEditKind(src.kind);
    setEditBaseUrl(src.baseUrl ?? "");
    setEditActive(src.active);
    setEditFields(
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
    setEditModalOpen(true);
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createName.trim()) {
      showErrorDialog(t("sources.nameRequiredTitle"), t("sources.nameRequiredDesc"));
      return;
    }
    const cleanedFields: SongSourceFieldInput[] = createFields
      .map((f, idx) => ({
        uuid: null,
        name: f.name.trim(),
        abbreviation: f.abbreviation?.trim() || null,
        dataType: f.dataType,
        sortOrder: idx + 1,
        searchable: f.searchable,
        showInList: f.showInList,
      }))
      .filter((f) => f.name.length > 0);

    const payload: SongSourceInput = {
      uuid: null,
      name: createName.trim(),
      kind: createKind,
      baseUrl: createKind === "virtual" && createBaseUrl.trim() ? createBaseUrl.trim() : null,
      active: createActive,
      fields: cleanedFields,
    };

    setCreating(true);
    try {
      await api.saveSongSource(payload);
      notifySuccess(t("sources.createdSuccess"));
      resetCreateForm();
      await loadSources();
    } catch (err) {
      showErrorDialog(t("sources.saveErrorTitle"), String(err));
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUuid) return;
    if (!editName.trim()) {
      showErrorDialog(t("sources.nameRequiredTitle"), t("sources.nameRequiredDesc"));
      return;
    }
    const cleanedFields: SongSourceFieldInput[] = editFields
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
      name: editName.trim(),
      kind: editKind,
      baseUrl: editKind === "virtual" && editBaseUrl.trim() ? editBaseUrl.trim() : null,
      active: editActive,
      fields: cleanedFields,
    };

    setSavingEdit(true);
    try {
      await api.saveSongSource(payload);
      notifySuccess(t("sources.updatedSuccess"));
      setEditModalOpen(false);
      await loadSources();
    } catch (err) {
      showErrorDialog(t("sources.saveErrorTitle"), String(err));
    } finally {
      setSavingEdit(false);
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
        />

        {/* Dual-panel layout: Left = List Card, Right = Separate Create Form Card */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_clamp(340px,30vw,440px)] gap-6 overflow-hidden">
          {/* LEFT: Sources List Card */}
          <Card className="min-h-0 flex flex-col overflow-hidden">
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
                  groupClassName="w-52 sm:w-60 rounded-full"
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

            {/* Rounded Table Container */}
            <div className="px-5 pb-5 pt-2 flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="rounded-xl border border-border/70 bg-background/70 flex-1 min-h-0 flex flex-col overflow-hidden">
                {/* Table Header */}
                <div className="surface-table-header grid grid-cols-[minmax(130px,1.2fr)_88px_minmax(130px,1.3fr)_64px_92px_68px] items-center gap-2">
                  <div>{t("sources.colSource")}</div>
                  <div>{t("sources.colType")}</div>
                  <div>{t("sources.colFields")}</div>
                  <div className="text-center">{t("sources.colSongs")}</div>
                  <div className="text-center">{t("sources.colStatus")}</div>
                  <div className="text-right">{t("sources.colActions")}</div>
                </div>

                {/* Table Body */}
                <div
                  ref={sourcesTableBodyRef}
                  className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/60"
                >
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
                      icon={
                        query ? (
                          <SearchX className="h-6 w-6" />
                        ) : (
                          <BookMarked className="h-6 w-6" />
                        )
                      }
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
                          <Button
                            variant="outlinePrimary"
                            size="sm"
                            onClick={() => createNameInputRef.current?.focus()}
                          >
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
                        className="grid grid-cols-[minmax(130px,1.2fr)_88px_minmax(130px,1.3fr)_64px_92px_68px] items-center px-5 py-3 hover:bg-accent/40 transition-colors gap-2"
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
                            <div className="mt-0.5 text-[11px] text-muted-foreground truncate">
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
                                    <TooltipContent>
                                      {t("sources.showInCoverTooltip")}
                                    </TooltipContent>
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
                        <div className="flex items-center justify-center gap-1.5">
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
                              <span className="text-[11px] text-muted-foreground hidden xl:inline">
                                {src.active
                                  ? t("sources.statusActive")
                                  : t("sources.statusInactive")}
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

          {/* RIGHT: Separate Create-Only Source Card */}
          <Card className="min-h-0 flex flex-col overflow-hidden">
            <CardHeader>
              <div className="flex items-center gap-2 min-w-0">
                <Plus className="h-4 w-4 text-primary shrink-0" />
                <h2 className="text-sm font-bold truncate">{t("sources.modalCreateTitle")}</h2>
              </div>
            </CardHeader>

            <form
              onSubmit={handleCreate}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-4 pt-2">
                <SourceFormFields
                  compact
                  name={createName}
                  onNameChange={setCreateName}
                  nameInputRef={createNameInputRef}
                  kind={createKind}
                  onKindChange={setCreateKind}
                  baseUrl={createBaseUrl}
                  onBaseUrlChange={setCreateBaseUrl}
                  active={createActive}
                  onActiveChange={setCreateActive}
                  fields={createFields}
                  onFieldsChange={setCreateFields}
                />
              </div>

              <div className="px-5 py-3 border-t border-border/60 bg-muted/15 shrink-0 flex items-center justify-end gap-2">
                <Button type="submit" disabled={creating} className="w-full">
                  <Plus className="h-4 w-4" />
                  {creating ? t("common.saving") : t("sources.newSource")}
                </Button>
              </div>
            </form>
          </Card>
        </div>

        {/* Edit-Only Source Modal */}
        <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
          <DialogContent className="max-w-2xl max-h-[88vh] flex flex-col">
            <DialogHeader>
              <DialogTitle>{t("sources.modalEditTitle")}</DialogTitle>
              <DialogDescription>{t("sources.modalDesc")}</DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSaveEdit} className="flex-1 overflow-y-auto space-y-4 pr-1">
              <SourceFormFields
                name={editName}
                onNameChange={setEditName}
                kind={editKind}
                onKindChange={setEditKind}
                baseUrl={editBaseUrl}
                onBaseUrlChange={setEditBaseUrl}
                active={editActive}
                onActiveChange={setEditActive}
                fields={editFields}
                onFieldsChange={setEditFields}
              />

              <DialogFooter className="pt-3 mt-1 border-t border-border/60">
                <Button type="button" variant="outline" onClick={() => setEditModalOpen(false)}>
                  {t("common.cancel")}
                </Button>
                <Button type="submit" disabled={savingEdit}>
                  <Save className="h-4 w-4" />
                  {savingEdit ? t("common.saving") : t("sources.saveSource")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </PageContainer>
    </div>
  );
};
