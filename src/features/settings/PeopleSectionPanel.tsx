import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  History,
  Plus,
  RotateCcw,
  Search,
  SearchX,
  SquarePen,
  Trash2,
  User as UserIcon,
  Users,
  X,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { useT } from "@/i18n";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroupAddon } from "@/components/ui/input-group";
import { ShortcutKbd } from "@/components/ui/kbd";
import { Badge } from "@/components/ui/primitives";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/ui/empty-state";
import { TablePagination, useAutoPageSize } from "@/components/ui/table-pagination";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ChurchRole, Person, PersonReference } from "@/types/models";

function formatRoleForRef(role: ChurchRole, ref: PersonReference): string {
  return ref === "hna" ? role.labelF : role.labelM;
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

interface PeopleSectionPanelProps {
  onPeopleChanged?: () => void | Promise<void>;
  embedded?: boolean;
}

export function formatPersonDisplay(
  person: Pick<Person, "firstName" | "lastName" | "motherLastName">
): string {
  return [person.firstName, person.lastName, person.motherLastName]
    .map((s) => (s ?? "").trim())
    .filter((s) => s.length > 0 && s !== "-")
    .join(" ");
}

export const PeopleSectionPanel: React.FC<PeopleSectionPanelProps> = ({
  onPeopleChanged,
  embedded = false,
}) => {
  const { t } = useT();
  const focusSearchShortcut = useShortcutsStore((s) => s.shortcuts.focus_search);

  const [people, setPeople] = useState<Person[]>([]);
  const [churchRoles, setChurchRoles] = useState<ChurchRole[]>([]);
  const [showTrash, setShowTrash] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const tableBodyRef = useRef<HTMLDivElement | null>(null);

  const {
    pageSize,
    autoPageSize,
    isAutoPageSize,
    setManualPageSize,
  } = useAutoPageSize(tableBodyRef, {
    rowHeight: 56,
    minRows: 4,
    maxRows: 50,
    fallback: 8,
    paddingY: 20,
    reattachKey: showTrash,
  });

  // Create form state (right floating side-pane)
  const [newRef, setNewRef] = useState<PersonReference>("hno");
  const [newFirst, setNewFirst] = useState("");
  const [newLast, setNewLast] = useState("");
  const [newMother, setNewMother] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [newRoleIds, setNewRoleIds] = useState<number[]>([]);
  const [creating, setCreating] = useState(false);

  // Edit modal state (edit-only)
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [reference, setReference] = useState<PersonReference>("hno");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [motherLastName, setMotherLastName] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>([]);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void api
      .listChurchRoles()
      .then(setChurchRoles)
      .catch(() => {});
  }, []);

  const loadPeople = async (trash = showTrash) => {
    try {
      const list = await api.listPeople(trash);
      setPeople(list);
    } catch (err) {
      showErrorDialog(t("people.saveError"), err);
    }
  };

  useEffect(() => {
    setPage(1);
    void loadPeople(showTrash);
  }, [showTrash]);

  const refLabel = (ref: PersonReference) =>
    ref === "hna"
      ? t("people.refHna")
      : ref === "visita"
        ? t("people.refVisita")
        : t("people.refHno");

  const refBadgeClass = (ref: PersonReference) =>
    ref === "hna"
      ? "bg-pink-500/10 text-pink-600 dark:text-pink-400 border-pink-500/30"
      : ref === "visita"
        ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
        : "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/30";

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return people;
    return people.filter((p) => {
      const hay = [
        refLabel(p.reference),
        formatPersonDisplay(p),
        p.notes ?? "",
        ...p.linkedUsers.map((u) => `@${u.username} ${u.displayName}`),
        ...p.roles.map((r) => `${r.labelM} ${r.labelF}`),
      ].join(" ");
      return normalizeSearch(hay).includes(q);
    });
  }, [people, query]);

  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    if (page > totalPages) setPage(totalPages);
  }, [filtered.length, page, pageSize]);

  const paginated = useMemo(
    () => filtered.slice((page - 1) * pageSize, page * pageSize),
    [filtered, page, pageSize]
  );

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = tableBodyRef.current?.querySelectorAll<HTMLElement>('[data-person-item="true"]');
    if (!items || items.length === 0) return;
    e.preventDefault();
    const targetEl = e.key === "ArrowDown" ? items[0] : items[items.length - 1];
    targetEl.focus();
    targetEl.scrollIntoView({ block: "nearest" });
  };

  const handleItemKeyDown = (e: React.KeyboardEvent<HTMLElement>, onActivate?: () => void) => {
    if (e.target !== e.currentTarget) return;
    if ((e.key === "Enter" || e.key === " ") && onActivate) {
      e.preventDefault();
      onActivate();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = Array.from(
      tableBodyRef.current?.querySelectorAll<HTMLElement>('[data-person-item="true"]') ?? []
    );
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
        searchInputRef.current?.focus();
      }
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFirst.trim() || !newLast.trim()) return;
    setCreating(true);
    try {
      const saved = await api.createPerson({
        firstName: newFirst.trim(),
        lastName: newLast.trim(),
        motherLastName: newMother.trim() || null,
        reference: newRef,
        notes: newNotes.trim() || null,
        roleIds: newRoleIds,
      });
      notifySuccess(
        t("people.createSuccessTitle"),
        t("people.createSuccessDesc", { name: formatPersonDisplay(saved) })
      );
      setNewRef("hno");
      setNewFirst("");
      setNewLast("");
      setNewMother("");
      setNewNotes("");
      setNewRoleIds([]);
      if (showTrash) setShowTrash(false);
      await loadPeople(false);
      await onPeopleChanged?.();
    } catch (err) {
      showErrorDialog(t("people.saveError"), err);
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (p: Person) => {
    setEditing(p);
    setReference(p.reference);
    setFirstName(p.firstName);
    setLastName(p.lastName === "-" ? "" : p.lastName);
    setMotherLastName(p.motherLastName ?? "");
    setNotes(p.notes ?? "");
    setSelectedRoleIds(p.roles.map((r) => r.id));
    setActive(p.active);
    setModalOpen(true);
  };

  const handleToggleActive = async (p: Person, nextActive: boolean) => {
    const fullName = formatPersonDisplay(p);
    const ok = await confirmAction({
      title: nextActive
        ? t("churchAdmin.activateMinistryConfirmTitle", { name: fullName })
        : t("churchAdmin.deactivateMinistryConfirmTitle", { name: fullName }),
      description: t("people.activeToggleDesc"),
      confirmLabel: nextActive ? t("churchAdmin.activateBtn") : t("churchAdmin.deactivateBtn"),
      variant: nextActive ? "default" : "destructive",
    });
    if (!ok) return;
    try {
      await api.updatePerson(
        p.uuid,
        {
          firstName: p.firstName,
          lastName: p.lastName,
          motherLastName: p.motherLastName ?? null,
          reference: p.reference,
          notes: p.notes ?? null,
          roleIds: p.roles.map((r) => r.id),
        },
        nextActive
      );
      notifySuccess(t("people.updateSuccessTitle"), t("people.updateSuccessDesc", { name: fullName }));
      await loadPeople(showTrash);
      await onPeopleChanged?.();
    } catch (err) {
      showErrorDialog(t("people.saveError"), err);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !firstName.trim() || !lastName.trim()) return;
    setSaving(true);
    try {
      const saved = await api.updatePerson(
        editing.uuid,
        {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          motherLastName: motherLastName.trim() || null,
          reference,
          notes: notes.trim() || null,
          roleIds: selectedRoleIds,
        },
        active
      );
      notifySuccess(
        t("people.updateSuccessTitle"),
        t("people.updateSuccessDesc", { name: formatPersonDisplay(saved) })
      );
      setModalOpen(false);
      await loadPeople(showTrash);
      await onPeopleChanged?.();
    } catch (err) {
      showErrorDialog(t("people.saveError"), err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: Person) => {
    const fullName = formatPersonDisplay(p);
    const ok = await confirmAction({
      title: t("people.deleteConfirmTitle", { name: fullName }),
      description: t("people.deleteConfirmDesc"),
      confirmLabel: t("people.deleteBtn"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deletePerson(p.uuid);
      notifySuccess(
        t("people.deleteSuccessTitle"),
        t("people.deleteSuccessDesc", { name: fullName })
      );
      await loadPeople(showTrash);
      await onPeopleChanged?.();
    } catch (err) {
      showErrorDialog(t("people.deleteError"), err);
    }
  };

  const handleRestore = async (p: Person) => {
    const fullName = formatPersonDisplay(p);
    const ok = await confirmAction({
      title: t("people.restoreConfirmTitle", { name: fullName }),
      description: t("people.restoreConfirmDesc"),
      confirmLabel: t("people.restoreBtn"),
    });
    if (!ok) return;
    try {
      await api.restorePerson(p.uuid);
      notifySuccess(
        t("people.restoreSuccessTitle"),
        t("people.restoreSuccessDesc", { name: fullName })
      );
      await loadPeople(showTrash);
      await onPeopleChanged?.();
    } catch (err) {
      showErrorDialog(t("people.restoreError"), err);
    }
  };

  return (
    <div
      className={
        embedded
          ? "flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_clamp(340px,34%,430px)] gap-2 overflow-hidden"
          : "surface-card h-full grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_clamp(340px,34%,430px)] gap-2 overflow-hidden"
      }
    >
      {/* Left: Header + Standard Search + Trash Toggle + Rounded Table + Pagination */}
      <div className="min-h-0 flex flex-col overflow-hidden">
        <div className="px-5 py-3 flex items-center justify-between gap-3 shrink-0 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="h-4 w-4 text-primary shrink-0" />
            <h2 className="text-xs font-bold truncate">{t("people.sectionTitle")}</h2>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums shrink-0">
              {filtered.length}
            </span>
            {showTrash && (
              <span className="inline-flex items-center rounded-full bg-destructive/15 text-destructive px-2 py-0.5 text-[10.5px] font-semibold shrink-0">
                {t("catalogs.deletedBadge")}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative w-52 sm:w-64 shrink-0">
              <Input
                ref={searchInputRef}
                data-global-search="true"
                leftIcon={<Search />}
                rightAddon={
                  !query ? (
                    <InputGroupAddon align="inline-end">
                      <ShortcutKbd combo={focusSearchShortcut} />
                    </InputGroupAddon>
                  ) : undefined
                }
                groupClassName="w-full rounded-full"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder={t("people.searchPlaceholder")}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                  aria-label={t("hymnalExtra.clearBtn")}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowTrash((v) => !v)}
              title={showTrash ? t("people.backToActive") : t("people.viewTrash")}
              aria-label={showTrash ? t("people.backToActive") : t("people.viewTrash")}
              className={`h-8 w-8 rounded-full flex items-center justify-center transition-all duration-150 shrink-0 ${
                showTrash
                  ? "bg-destructive/15 text-destructive hover:bg-destructive/25"
                  : "bg-transparent text-muted-foreground hover:text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12]"
              }`}
            >
              <History className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Rounded Table Container (exact Tags/Ministries format) */}
        <div className="px-5 pb-5 pt-2 flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="rounded-xl border border-border/70 bg-background/70 flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="surface-table-header grid grid-cols-[72px_minmax(130px,1.1fr)_minmax(110px,0.9fr)_minmax(110px,0.9fr)_120px_68px] items-center shrink-0">
              <div>{t("people.refLabel")}</div>
              <div>{t("settings.people")}</div>
              <div>{t("people.colRoles")}</div>
              <div>{t("people.linkedUsersLabel")}</div>
              <div className="text-center">{t("settingsUsers.colStatus")}</div>
              <div className="text-right">{t("settingsUsers.colActions")}</div>
            </div>

            <div
              ref={tableBodyRef}
              className="divide-y divide-border/60 text-xs flex-1 min-h-0 overflow-y-auto"
            >
              {paginated.length === 0 ? (
                <div className="h-full flex items-center justify-center p-6">
                  <EmptyState
                    compact
                    icon={
                      query.trim() ? (
                        <SearchX className="h-5 w-5" />
                      ) : (
                        <UserIcon className="h-5 w-5" />
                      )
                    }
                    title={
                      query.trim()
                        ? t("people.emptySearchTitle")
                        : showTrash
                          ? t("people.emptyTrashTitle")
                          : t("people.emptyTitle")
                    }
                    description={
                      query.trim()
                        ? t("people.emptySearchDesc")
                        : showTrash
                          ? t("people.emptyTrashDesc")
                          : t("people.emptyDesc")
                    }
                    action={
                      query.trim() ? (
                        <Button
                          size="sm"
                          variant="outlinePrimary"
                          onClick={() => {
                            setQuery("");
                            setPage(1);
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {t("hymnalExtra.clearFiltersBtn")}
                        </Button>
                      ) : undefined
                    }
                  />
                </div>
              ) : (
                paginated.map((p) => (
                  <div
                    key={p.uuid}
                    data-person-item="true"
                    tabIndex={0}
                    onKeyDown={(e) =>
                      handleItemKeyDown(e, !showTrash ? () => openEdit(p) : undefined)
                    }
                    className="px-5 py-3 grid grid-cols-[72px_minmax(130px,1.1fr)_minmax(110px,0.9fr)_minmax(110px,0.9fr)_120px_68px] items-center gap-2 hover:bg-accent/40 focus:bg-accent/50 focus:outline-none transition-colors"
                  >
                    <div>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold border ${refBadgeClass(
                          p.reference
                        )}`}
                      >
                        {refLabel(p.reference)}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div
                        className={`font-semibold truncate ${
                          !p.active && p.vigencia ? "text-muted-foreground line-through" : ""
                        }`}
                      >
                        {formatPersonDisplay(p)}
                      </div>
                      {p.notes && (
                        <div
                          className="text-[10.5px] text-muted-foreground truncate mt-0.5"
                          title={p.notes}
                        >
                          {p.notes}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 min-w-0">
                      {p.roles.length === 0 ? (
                        <span className="text-[11px] text-muted-foreground italic">
                          {t("people.noRole")}
                        </span>
                      ) : (
                        p.roles.map((r) => (
                          <Badge
                            key={r.id}
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 border-primary/30 bg-primary/10 text-primary"
                          >
                            {formatRoleForRef(r, p.reference)}
                          </Badge>
                        ))
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 min-w-0">
                      {p.linkedUsers.length === 0 ? (
                        <span className="text-[11px] text-muted-foreground italic">
                          {t("people.noLinkedUsers")}
                        </span>
                      ) : (
                        p.linkedUsers.map((u) => (
                          <Badge
                            key={u.uuid}
                            variant={u.role === "Administrator" ? "default" : "secondary"}
                            className={`text-[10px] px-1.5 py-0 ${!u.active ? "opacity-50" : ""}`}
                            title={`@${u.username}`}
                          >
                            @{u.username}
                          </Badge>
                        ))
                      )}
                    </div>
                    <div className="flex items-center justify-center gap-2">
                      {!showTrash && (
                        <Switch
                          checked={p.active}
                          onCheckedChange={(checked) => void handleToggleActive(p, checked)}
                          aria-label={formatPersonDisplay(p)}
                        />
                      )}
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-medium border ${
                          !p.vigencia
                            ? "bg-destructive/10 text-destructive border-destructive/30"
                            : p.active
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                              : "bg-muted text-muted-foreground border-border"
                        }`}
                      >
                        {!p.vigencia
                          ? t("sources.statusRemoved")
                          : p.active
                            ? t("common.active")
                            : t("common.inactive")}
                      </span>
                    </div>
                    <div className="flex items-center justify-end gap-0.5">
                      {showTrash ? (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-emerald-600 hover:text-emerald-600"
                          title={t("people.restoreBtn")}
                          aria-label={t("people.restoreBtn")}
                          onClick={() => void handleRestore(p)}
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
                            onClick={() => openEdit(p)}
                          >
                            <SquarePen className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            title={t("people.deleteBtn")}
                            aria-label={t("people.deleteBtn")}
                            onClick={() => void handleDelete(p)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-border/60 bg-muted/15 shrink-0">
              <TablePagination
                totalItems={filtered.length}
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

      {/* Right: Floating Create Person Pane (surface-side-pane standard) */}
      <div className="min-h-0 m-2.5 lg:ml-0 rounded-2xl flex flex-col overflow-hidden surface-side-pane p-4 gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <Plus className="h-4 w-4 text-primary shrink-0" />
          <div className="min-w-0">
            <h3 className="text-xs font-bold truncate">{t("people.createTitle")}</h3>
            <p className="text-[11px] text-muted-foreground truncate">{t("people.createDesc")}</p>
          </div>
        </div>

        <form onSubmit={handleCreate} className="flex-1 min-h-0 flex flex-col overflow-hidden gap-3">
          <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
            <div className="space-y-1.5">
              <Label>{t("people.refLabel")}</Label>
              <Select value={newRef} onValueChange={(v) => setNewRef(v as PersonReference)}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="hno">{t("people.refHnoFull")}</SelectItem>
                  <SelectItem value="hna">{t("people.refHnaFull")}</SelectItem>
                  <SelectItem value="visita">{t("people.refVisitaFull")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-person-first">{t("people.firstNameLabel")}</Label>
              <Input
                id="new-person-first"
                maxLength={80}
                value={newFirst}
                onChange={(e) => setNewFirst(e.target.value)}
                placeholder={t("people.firstNamePlaceholder")}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <Label htmlFor="new-person-last">{t("people.lastNameLabel")}</Label>
                <Input
                  id="new-person-last"
                  maxLength={80}
                  value={newLast}
                  onChange={(e) => setNewLast(e.target.value)}
                  placeholder={t("people.lastNamePlaceholder")}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-person-mother">{t("people.motherLastNameLabel")}</Label>
                <Input
                  id="new-person-mother"
                  maxLength={80}
                  value={newMother}
                  onChange={(e) => setNewMother(e.target.value)}
                  placeholder={t("people.motherLastNamePlaceholder")}
                />
              </div>
            </div>

            {churchRoles.length > 0 && (
              <div className="space-y-1.5">
                <Label>{t("people.rolesLabel")}</Label>
                <div className="flex flex-wrap gap-1">
                  {churchRoles.map((role) => {
                    const selected = newRoleIds.includes(role.id);
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() =>
                          setNewRoleIds((prev) =>
                            prev.includes(role.id)
                              ? prev.filter((id) => id !== role.id)
                              : [...prev, role.id]
                          )
                        }
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium border transition-colors ${
                          selected
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-background/60 text-muted-foreground border-border/70 hover:text-foreground hover:bg-accent/50"
                        }`}
                      >
                        {formatRoleForRef(role, newRef)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="new-person-notes">{t("people.notesLabel")}</Label>
              <Input
                id="new-person-notes"
                maxLength={300}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder={t("people.notesPlaceholder")}
              />
            </div>
          </div>

          <Button
            type="submit"
            size="sm"
            className="w-full shrink-0"
            disabled={creating || !newFirst.trim() || !newLast.trim()}
          >
            <Plus className="h-3.5 w-3.5" />
            {creating ? t("common.saving") : t("people.newPersonBtn")}
          </Button>
        </form>
      </div>

      {/* Edit Person Dialog (edit-only) */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("people.editTitle")}</DialogTitle>
            <DialogDescription>{t("people.editDesc")}</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEdit} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label>{t("people.refLabel")}</Label>
              <Select
                value={reference}
                onValueChange={(v) => setReference(v as PersonReference)}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="hno">{t("people.refHnoFull")}</SelectItem>
                  <SelectItem value="hna">{t("people.refHnaFull")}</SelectItem>
                  <SelectItem value="visita">{t("people.refVisitaFull")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="person-first-name">{t("people.firstNameLabel")}</Label>
              <Input
                id="person-first-name"
                maxLength={80}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder={t("people.firstNamePlaceholder")}
                required
                autoFocus
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="person-last-name">{t("people.lastNameLabel")}</Label>
                <Input
                  id="person-last-name"
                  maxLength={80}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder={t("people.lastNamePlaceholder")}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="person-mother-name">{t("people.motherLastNameLabel")}</Label>
                <Input
                  id="person-mother-name"
                  maxLength={80}
                  value={motherLastName}
                  onChange={(e) => setMotherLastName(e.target.value)}
                  placeholder={t("people.motherLastNamePlaceholder")}
                />
              </div>
            </div>

            {churchRoles.length > 0 && (
              <div className="space-y-1.5">
                <Label>{t("people.rolesLabel")}</Label>
                <div className="flex flex-wrap gap-1.5">
                  {churchRoles.map((role) => {
                    const selected = selectedRoleIds.includes(role.id);
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() =>
                          setSelectedRoleIds((prev) =>
                            prev.includes(role.id)
                              ? prev.filter((id) => id !== role.id)
                              : [...prev, role.id]
                          )
                        }
                        className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                          selected
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-background/70 text-muted-foreground border-border/70 hover:text-foreground hover:bg-accent/50"
                        }`}
                      >
                        {formatRoleForRef(role, reference)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="person-notes">{t("people.notesLabel")}</Label>
              <Input
                id="person-notes"
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("people.notesPlaceholder")}
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 px-3 py-2.5">
              <div>
                <div className="text-xs font-medium">{t("people.activeToggle")}</div>
                <div className="text-[11px] text-muted-foreground">
                  {t("people.activeToggleDesc")}
                </div>
              </div>
              <Switch checked={active} onCheckedChange={setActive} />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setModalOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={saving || !firstName.trim() || !lastName.trim()}
              >
                {saving ? t("common.saving") : t("common.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
