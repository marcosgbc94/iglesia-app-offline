import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AtSign,
  Church,
  History,
  KeyRound,
  Lock,
  Plus,
  RotateCcw,
  Search,
  SearchX,
  ShieldCheck,
  SquarePen,
  Trash2,
  User as UserIcon,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { useT } from "@/i18n";
import { useAppStore } from "@/stores/useAppStore";
import { useShortcutsStore } from "@/stores/useShortcutsStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { formatPersonDisplay } from "@/features/settings/PeopleSectionPanel";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputGroupAddon } from "@/components/ui/input-group";
import { ShortcutKbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/primitives";
import { EmptyState } from "@/components/ui/empty-state";
import { TablePagination, useAutoPageSize } from "@/components/ui/table-pagination";
import {
  PasswordStrengthMeter,
  isPasswordPolicyBlocked,
  useStrongPasswordRequired,
} from "@/components/ui/password-strength";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Person, User, UserRole } from "@/types/models";

const ALL_USER_ROLES: UserRole[] = ["Administrator", "Editor", "Viewer"];

function getUserRolesList(u: User): UserRole[] {
  if (u.isChurchAccount) return ["Viewer"];
  return u.roles && u.roles.length > 0 ? u.roles : [u.role];
}

function toggleRoleInList(current: UserRole[], role: UserRole): UserRole[] {
  const exists = current.includes(role);
  if (exists) {
    if (current.length <= 1) return current; // at least one role required
    return current.filter((r) => r !== role);
  }
  const next = [...current, role];
  return ALL_USER_ROLES.filter((r) => next.includes(r));
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

interface UsersSectionPanelProps {
  onUsersChanged?: () => void;
  embedded?: boolean;
}

export const UsersSectionPanel: React.FC<UsersSectionPanelProps> = ({
  onUsersChanged,
  embedded = false,
}) => {
  const { t } = useT();
  const { activeUser, church, setSession } = useAppStore();
  const focusSearchShortcut = useShortcutsStore((s) => s.shortcuts.focus_search);
  const requireStrongPassword = useStrongPasswordRequired();

  const [users, setUsers] = useState<User[]>([]);
  const [showTrash, setShowTrash] = useState(false);
  const [trashedUsers, setTrashedUsers] = useState<User[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [usersPage, setUsersPage] = useState(1);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const tableBodyRef = useRef<HTMLDivElement | null>(null);
  const {
    pageSize: usersPageSize,
    autoPageSize: usersAutoPageSize,
    isAutoPageSize: isUsersAutoPageSize,
    setManualPageSize: setUsersManualPageSize,
  } = useAutoPageSize(tableBodyRef, {
    rowHeight: 58,
    minRows: 4,
    maxRows: 50,
    fallback: 10,
    paddingY: 20,
  });

  // Create user form state (right floating side-pane — must pick an existing person)
  const [newUsername, setNewUsername] = useState("");
  const [newDisplay, setNewDisplay] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [newRoles, setNewRoles] = useState<UserRole[]>(["Editor"]);
  const [newUserPersonUuid, setNewUserPersonUuid] = useState("");
  const [newUserUsePersonName, setNewUserUsePersonName] = useState(true);

  // Edit user modal state (edit-only)
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editUserDisplay, setEditUserDisplay] = useState("");
  const [editUserRoles, setEditUserRoles] = useState<UserRole[]>(["Editor"]);
  const [editUserActive, setEditUserActive] = useState(true);
  const [editUserPersonUuid, setEditUserPersonUuid] = useState("");
  const [editUserUsePersonName, setEditUserUsePersonName] = useState(false);
  const [editUserCurrentPassword, setEditUserCurrentPassword] = useState("");
  const [editUserPassword, setEditUserPassword] = useState("");
  const [editUserPasswordConfirm, setEditUserPasswordConfirm] = useState("");

  const loadTrash = async () => {
    try {
      setTrashedUsers(await api.listAllUsers(true));
    } catch {
      setTrashedUsers([]);
    }
  };

  useEffect(() => {
    if (showTrash) void loadTrash();
  }, [showTrash]);

  const handleDeleteUser = async (u: User) => {
    const ok = await confirmAction({
      title: t("settingsUsers.deleteUserConfirmTitle", { name: u.displayName }),
      description: t("settingsUsers.deleteUserConfirmDesc"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteLocalUser(u.uuid);
      notifySuccess(t("settingsUsers.userDeletedTitle"), u.displayName);
      await reloadAll();
      if (showTrash) await loadTrash();
      onUsersChanged?.();
    } catch (err) {
      showErrorDialog(t("settingsUsers.userDeleteError"), err);
    }
  };

  const handleRestoreUser = async (u: User) => {
    try {
      await api.restoreLocalUser(u.uuid);
      notifySuccess(t("settingsUsers.userRestoredTitle"), u.displayName);
      await Promise.all([reloadAll(), loadTrash()]);
      onUsersChanged?.();
    } catch (err) {
      showErrorDialog(t("settingsUsers.userRestoreError"), err);
    }
  };

  const reloadAll = async () => {
    try {
      const [uList, pList] = await Promise.all([
        api.listAllUsers().catch(() => []),
        api.listPeople(false).catch(() => []),
      ]);
      setUsers(uList);
      setPeople(pList);
      const takenPersonIds = new Set(
        uList
          .filter((u) => !u.isChurchAccount && u.personUuid)
          .map((u) => u.personUuid as string)
      );
      const firstAvailable = pList.find((p) => !takenPersonIds.has(p.uuid));
      setNewUserPersonUuid((prev) => {
        if (prev && pList.some((p) => p.uuid === prev) && !takenPersonIds.has(prev)) {
          return prev;
        }
        if (firstAvailable) {
          if (newUserUsePersonName) {
            setNewDisplay(formatPersonDisplay(firstAvailable));
          }
          return firstAvailable.uuid;
        }
        return "";
      });
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void reloadAll();
  }, []);

  const sourceUsers = showTrash ? trashedUsers : users;

  const filteredUsers = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    if (!q) return sourceUsers;
    return sourceUsers.filter((u) => {
      const roleText = getUserRolesList(u)
        .map((r) =>
          r === "Administrator"
            ? t("auth.roleAdmin")
            : r === "Editor"
              ? t("auth.roleEditor")
              : t("auth.roleViewer")
        )
        .join(" ");
      const hay = [
        u.displayName,
        u.username,
        roleText,
        u.firstName ?? "",
        u.lastName ?? "",
        u.motherLastName ?? "",
      ].join(" ");
      return normalizeSearch(hay).includes(q);
    });
  }, [sourceUsers, searchQuery, t]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / usersPageSize));
  useEffect(() => {
    if (usersPage > totalPages) setUsersPage(totalPages);
  }, [usersPage, totalPages]);

  const paginatedUsers = useMemo(
    () =>
      filteredUsers.slice((usersPage - 1) * usersPageSize, usersPage * usersPageSize),
    [filteredUsers, usersPage, usersPageSize]
  );

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = tableBodyRef.current?.querySelectorAll<HTMLElement>('[data-user-item="true"]');
    if (!items || items.length === 0) return;
    e.preventDefault();
    const targetEl = e.key === "ArrowDown" ? items[0] : items[items.length - 1];
    targetEl.focus();
    targetEl.scrollIntoView({ block: "nearest" });
  };

  const handleItemKeyDown = (e: React.KeyboardEvent<HTMLElement>, onActivate: () => void) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onActivate();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = Array.from(
      tableBodyRef.current?.querySelectorAll<HTMLElement>('[data-user-item="true"]') ?? []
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

  const openEditUser = (u: User) => {
    const linkedPerson = u.personUuid ? people.find((p) => p.uuid === u.personUuid) : null;
    const linkedFullName = linkedPerson ? formatPersonDisplay(linkedPerson) : "";
    setEditingUser(u);
    setEditUserDisplay(u.displayName);
    setEditUserRoles(getUserRolesList(u));
    setEditUserActive(u.active);
    setEditUserPersonUuid(u.personUuid ?? "");
    setEditUserUsePersonName(
      Boolean(linkedFullName) && u.displayName.trim() === linkedFullName
    );
    setEditUserCurrentPassword("");
    setEditUserPassword("");
    setEditUserPasswordConfirm("");
  };

  return (
    <div
      className={
        embedded
          ? "flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_clamp(340px,34%,430px)] gap-2 overflow-hidden"
          : "surface-card h-full grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_clamp(340px,34%,430px)] gap-2 overflow-hidden"
      }
    >
      {/* Left: Header + Standard Search + Rounded Table + Full Pagination */}
      <div className="min-h-0 flex flex-col overflow-hidden">
        <div className="px-5 py-3 flex items-center justify-between gap-3 shrink-0 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="h-4 w-4 text-primary shrink-0" />
            <h2 className="text-xs font-bold truncate">{t("settings.users")}</h2>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums shrink-0">
              {filteredUsers.length}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
                setUsersPage(1);
              }}
            >
              <History className="h-3.5 w-3.5" />
            </RoundIconButton>

            <div className="relative w-52 sm:w-64 shrink-0">
            <Input
              ref={searchInputRef}
              data-global-search="true"
              leftIcon={<Search />}
              rightAddon={
                !searchQuery ? (
                  <InputGroupAddon align="inline-end">
                    <ShortcutKbd combo={focusSearchShortcut} />
                  </InputGroupAddon>
                ) : undefined
              }
              groupClassName="w-full rounded-full"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setUsersPage(1);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder={t("settingsUsers.searchPlaceholder")}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setUsersPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                aria-label={t("hymnalExtra.clearBtn")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            </div>
          </div>
        </div>

        {/* Rounded Table Container (exact Tags/Ministries format) */}
        <div className="px-5 pb-5 pt-2 flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="rounded-xl border border-border/70 bg-background/70 flex-1 min-h-0 flex flex-col overflow-hidden">
            <div className="surface-table-header grid grid-cols-[1fr_minmax(125px,175px)_96px_110px_76px] items-center shrink-0">
              <div>{t("settingsUsers.colUser")}</div>
              <div>{t("settingsUsers.colRole")}</div>
              <div className="text-center">{t("settingsUsers.colStatus")}</div>
              <div className="text-center">{t("settingsUsers.colAccess")}</div>
              <div className="text-right">{t("settingsUsers.colActions")}</div>
            </div>
            <div
              ref={tableBodyRef}
              className="divide-y divide-border/60 text-xs flex-1 min-h-0 overflow-y-auto"
            >
              {paginatedUsers.length === 0 ? (
                <div className="h-full flex items-center justify-center p-6">
                  <EmptyState
                    compact
                    icon={showTrash ? <History className="h-5 w-5" /> : <SearchX className="h-5 w-5" />}
                    title={
                      showTrash && !searchQuery.trim()
                        ? t("churchAdmin.trashEmptyTitle")
                        : t("planner.noMatchesTitle")
                    }
                    description={
                      showTrash && !searchQuery.trim()
                        ? t("churchAdmin.trashEmptyDesc")
                        : t("planner.noMatchesDesc")
                    }
                    action={
                      searchQuery.trim() ? (
                        <Button
                          size="sm"
                          variant="outlinePrimary"
                          onClick={() => {
                            setSearchQuery("");
                            setUsersPage(1);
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
                paginatedUsers.map((u) => {
                  const initials = (u.displayName || u.username || "?")
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase() ?? "")
                    .join("");
                  return (
                    <div
                      key={u.uuid}
                      data-user-item="true"
                      tabIndex={0}
                      onKeyDown={(e) => handleItemKeyDown(e, () => openEditUser(u))}
                      className="px-5 py-3 grid grid-cols-[1fr_minmax(125px,175px)_96px_110px_76px] items-center gap-2 hover:bg-accent/40 focus:bg-accent/50 focus:outline-none transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`h-8 w-8 rounded-full shrink-0 flex items-center justify-center text-[11px] font-bold border ${
                            u.isChurchAccount
                              ? "bg-primary/15 text-primary border-primary/30"
                              : "bg-muted text-foreground/80 border-border/80"
                          }`}
                        >
                          {u.isChurchAccount ? <Church className="h-3.5 w-3.5" /> : initials}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{u.displayName}</div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            @{u.username}
                            {u.isChurchAccount
                              ? ` · ${t("people.sharedAccountNoPerson")}`
                              : u.firstName
                                ? ` · ${
                                    u.personReference === "hna"
                                      ? t("people.refHna")
                                      : u.personReference === "visita"
                                        ? t("people.refVisita")
                                        : t("people.refHno")
                                  } ${[u.firstName, u.lastName, u.motherLastName]
                                    .filter((s) => s && s !== "-")
                                    .join(" ")}`
                                : ""}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 flex-wrap">
                        {getUserRolesList(u).map((r) => (
                          <Badge key={r} variant={r === "Administrator" ? "default" : "secondary"}>
                            {r === "Administrator"
                              ? t("auth.roleAdmin")
                              : r === "Editor"
                                ? t("auth.roleEditor")
                                : t("auth.roleViewer")}
                          </Badge>
                        ))}
                      </div>
                      <div className="flex justify-center">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                            u.active
                              ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                              : "bg-muted text-muted-foreground border-border"
                          }`}
                        >
                          {u.active ? t("common.active") : t("common.inactive")}
                        </span>
                      </div>
                      <div className="flex justify-center">
                        <Badge variant="outline">
                          {u.hasPassword
                            ? t("settingsUsers.withPassword")
                            : t("settingsUsers.oneClick")}
                        </Badge>
                      </div>
                      <div className="flex justify-end items-center gap-1">
                        {showTrash ? (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-primary hover:text-primary"
                            title={t("churchAdmin.restoreBtn")}
                            aria-label={t("churchAdmin.restoreBtn")}
                            onClick={() => void handleRestoreUser(u)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </Button>
                        ) : (
                          <>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              title={
                                u.isChurchAccount
                                  ? t("settingsUsers.editChurchPwTooltip")
                                  : t("settingsUsers.editUserTooltip")
                              }
                              aria-label={
                                u.isChurchAccount
                                  ? t("settingsUsers.editChurchPwTooltip")
                                  : t("settingsUsers.editUserAria", { name: u.displayName })
                              }
                              onClick={() => openEditUser(u)}
                            >
                              {u.isChurchAccount ? (
                                <KeyRound className="h-3.5 w-3.5" />
                              ) : (
                                <SquarePen className="h-3.5 w-3.5" />
                              )}
                            </Button>
                            {!u.isChurchAccount && activeUser?.uuid !== u.uuid && (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                title={t("common.delete")}
                                aria-label={t("common.delete")}
                                onClick={() => void handleDeleteUser(u)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <div className="border-t border-border/60 bg-muted/15 shrink-0">
              <TablePagination
                totalItems={filteredUsers.length}
                page={usersPage}
                pageSize={usersPageSize}
                autoPageSize={usersAutoPageSize}
                isAutoPageSize={isUsersAutoPageSize}
                onResetAutoPageSize={() => setUsersManualPageSize(null)}
                onPageChange={setUsersPage}
                onPageSizeChange={(next) => setUsersManualPageSize(next)}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Right: Floating Create User Pane (surface-side-pane standard) */}
      <div className="min-h-0 m-2.5 lg:ml-0 rounded-2xl flex flex-col overflow-hidden surface-side-pane p-4 gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <UserPlus className="h-4 w-4 text-primary shrink-0" />
          <div className="min-w-0">
            <h3 className="text-xs font-bold truncate">{t("settingsUsers.createTitle")}</h3>
            <p className="text-[11px] text-muted-foreground truncate">
              {t("settingsUsers.createDesc")}
            </p>
          </div>
        </div>

        <form
          className="flex-1 min-h-0 flex flex-col overflow-hidden gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (isPasswordPolicyBlocked(newPassword, requireStrongPassword)) {
              showErrorDialog(
                t("settingsChurch.weakPwTitle"),
                t("settingsChurch.weakPwDesc")
              );
              return;
            }
            if (newPassword !== newPasswordConfirm) {
              showErrorDialog(
                t("settingsChurch.mismatchTitle"),
                t("settingsChurch.mismatchDesc")
              );
              return;
            }
            const roleLabel = newRoles
              .map((r) =>
                r === "Administrator"
                  ? t("auth.roleAdmin")
                  : r === "Editor"
                    ? t("auth.roleEditor")
                    : t("auth.roleViewer")
              )
              .join(", ");
            const ok = await confirmAction({
              title: t("settingsUsers.createConfirmTitle", {
                name: newDisplay || newUsername,
              }),
              description: t("settingsUsers.createConfirmDesc", { role: roleLabel }),
              confirmLabel: t("settingsUsers.createConfirmBtn"),
            });
            if (!ok) return;
            try {
              await api.createLocalUser(
                newUsername,
                newDisplay,
                newPassword,
                newRoles[0] ?? "Editor",
                newUserPersonUuid,
                null,
                newRoles
              );
              notifySuccess(
                t("settingsUsers.createSuccessTitle"),
                t("settingsUsers.createSuccessDesc", { name: newDisplay.trim() })
              );
              setNewUsername("");
              setNewPassword("");
              setNewPasswordConfirm("");
              setNewRoles(["Editor"]);
              await reloadAll();
              onUsersChanged?.();
            } catch (err) {
              showErrorDialog(t("settingsUsers.createError"), err);
            }
          }}
        >
          <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
            {/* Linked Person Picker (existing person required) */}
            <div className="space-y-2 rounded-xl bg-background/40 p-3">
              <Label className="text-xs font-semibold block">{t("people.personSectionLabel")}</Label>

              {people.length === 0 ? (
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  {t("people.emptyDesc")}
                </p>
              ) : (
                <Select
                  value={newUserPersonUuid}
                  onValueChange={(val) => {
                    setNewUserPersonUuid(val);
                    const picked = people.find((p) => p.uuid === val);
                    if (picked && newUserUsePersonName) {
                      setNewDisplay(formatPersonDisplay(picked));
                    }
                  }}
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder={t("people.selectPersonPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {people.map((p) => {
                      const existingUser = users.find(
                        (u) => !u.isChurchAccount && u.personUuid === p.uuid
                      );
                      return (
                        <SelectItem
                          key={p.uuid}
                          value={p.uuid}
                          disabled={Boolean(existingUser)}
                          className="text-xs"
                        >
                          {p.reference === "hna"
                            ? t("people.refHna")
                            : p.reference === "visita"
                              ? t("people.refVisita")
                              : t("people.refHno")}{" "}
                          {formatPersonDisplay(p)}
                          {existingUser ? ` (@${existingUser.username})` : ""}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium">{t("people.usePersonNameToggle")}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {t("people.usePersonNameToggleDesc")}
                  </div>
                </div>
                <Switch
                  checked={newUserUsePersonName}
                  disabled={!newUserPersonUuid}
                  onCheckedChange={(checked) => {
                    setNewUserUsePersonName(checked);
                    if (checked) {
                      const picked = people.find((p) => p.uuid === newUserPersonUuid);
                      if (picked) setNewDisplay(formatPersonDisplay(picked));
                    }
                  }}
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="space-y-1.5">
                <Label htmlFor="new-user-username">{t("settingsUsers.usernameLabel")}</Label>
                <Input
                  id="new-user-username"
                  leftIcon={<AtSign />}
                  maxLength={40}
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder={t("settingsUsers.usernamePlaceholder")}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t("settingsUsers.profilesFieldLabel")}</Label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {ALL_USER_ROLES.map((r) => {
                    const selected = newRoles.includes(r);
                    const label =
                      r === "Administrator"
                        ? t("auth.roleAdmin")
                        : r === "Editor"
                          ? t("auth.roleEditor")
                          : t("auth.roleViewer");
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setNewRoles((prev) => toggleRoleInList(prev, r))}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                          selected
                            ? "bg-primary text-primary-foreground border-primary shadow-xs"
                            : "bg-background/70 text-muted-foreground border-border/80 hover:text-foreground hover:bg-accent/60"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-muted-foreground">
                  {t("settingsUsers.profilesFieldHint")}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-user-display">{t("settingsUsers.displayNameLabel")}</Label>
              <Input
                id="new-user-display"
                leftIcon={<UserIcon />}
                maxLength={80}
                value={newDisplay}
                onChange={(e) => {
                  setNewUserUsePersonName(false);
                  setNewDisplay(e.target.value);
                }}
                placeholder={t("settingsUsers.displayNamePlaceholder")}
                disabled={newUserUsePersonName}
                required
              />
            </div>

            <div className="space-y-2">
              <div className="space-y-1.5">
                <Label htmlFor="new-user-pw">{t("settingsUsers.passwordLabel")}</Label>
                <Input
                  id="new-user-pw"
                  leftIcon={<Lock />}
                  type="password"
                  maxLength={128}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <PasswordStrengthMeter
                password={newPassword}
                requireStrong={requireStrongPassword}
              />
              <div className="space-y-1.5">
                <Label htmlFor="new-user-pw-confirm">
                  {t("settingsUsers.confirmPasswordLabel")}
                </Label>
                <Input
                  id="new-user-pw-confirm"
                  leftIcon={<KeyRound />}
                  type="password"
                  maxLength={128}
                  value={newPasswordConfirm}
                  onChange={(e) => setNewPasswordConfirm(e.target.value)}
                  required
                />
                {newPasswordConfirm && newPassword !== newPasswordConfirm && (
                  <p className="text-[11px] text-destructive">{t("auth.passwordsMismatch")}</p>
                )}
              </div>
            </div>
          </div>

          <Button
            type="submit"
            size="sm"
            className="w-full shrink-0"
            disabled={
              !newUsername.trim() ||
              !newDisplay.trim() ||
              !newUserPersonUuid ||
              isPasswordPolicyBlocked(newPassword, requireStrongPassword) ||
              newPassword !== newPasswordConfirm
            }
          >
            <Plus className="h-3.5 w-3.5" /> {t("settingsUsers.createConfirmBtn")}
          </Button>
        </form>
      </div>

      {/* EDIT USER MODAL (edit-only) */}
      <Dialog open={Boolean(editingUser)} onOpenChange={(open) => !open && setEditingUser(null)}>
        <DialogContent>
          {editingUser && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {editingUser.isChurchAccount
                    ? t("settingsUsers.editChurchTitle")
                    : t("settingsUsers.editTitle")}
                </DialogTitle>
                <DialogDescription>@{editingUser.username}</DialogDescription>
              </DialogHeader>

              {editingUser.isChurchAccount ? (
                <form
                  className="space-y-3.5"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!editUserCurrentPassword) {
                      showErrorDialog(
                        t("settingsChurch.verifyRequiredTitle"),
                        t("settingsChurch.verifyRequiredDesc")
                      );
                      return;
                    }
                    const trimmed = editUserPassword.trim();
                    const hasNew = trimmed.length > 0;
                    if (hasNew && isPasswordPolicyBlocked(trimmed, requireStrongPassword)) {
                      showErrorDialog(
                        t("settingsChurch.weakPwTitle"),
                        t("settingsChurch.weakPwDesc")
                      );
                      return;
                    }
                    if (hasNew && trimmed !== editUserPasswordConfirm.trim()) {
                      showErrorDialog(
                        t("settingsChurch.mismatchTitle"),
                        t("settingsChurch.mismatchDesc")
                      );
                      return;
                    }
                    const ok = await confirmAction({
                      title: hasNew
                        ? t("settingsChurch.assignPwConfirmTitle")
                        : t("settingsChurch.removePwConfirmTitle"),
                      description: hasNew
                        ? t("settingsChurch.assignPwConfirmDesc")
                        : t("settingsChurch.removePwConfirmDesc"),
                      confirmLabel: t("settingsChurch.applyBtn"),
                    });
                    if (!ok) return;
                    try {
                      await api.setChurchAccountPassword(
                        editUserCurrentPassword,
                        hasNew ? trimmed : null
                      );
                      setEditingUser(null);
                      notifySuccess(
                        t("settingsChurch.sharedPwUpdatedTitle"),
                        hasNew
                          ? t("settingsUsers.churchPwAssignedDesc")
                          : t("settingsUsers.churchPwRemovedDesc")
                      );
                      await reloadAll();
                      onUsersChanged?.();
                    } catch (err) {
                      showErrorDialog(t("settingsUsers.churchPwError"), err);
                    }
                  }}
                >
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {t("settingsUsers.churchModalDesc")}
                  </p>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-church-admin-pw">
                      {t("settingsChurch.adminPassLabel")}
                    </Label>
                    <Input
                      id="edit-church-admin-pw"
                      leftIcon={<ShieldCheck />}
                      type="password"
                      value={editUserCurrentPassword}
                      onChange={(e) => setEditUserCurrentPassword(e.target.value)}
                      placeholder={t("settingsUsers.adminConfirmPlaceholder")}
                      required
                      autoFocus
                    />
                  </div>
                  <div className="space-y-1.5 pt-2 border-t">
                    <Label htmlFor="edit-church-new-pw">
                      {t("settingsChurch.newPassOptionalLabel")}
                    </Label>
                    <Input
                      id="edit-church-new-pw"
                      leftIcon={<Lock />}
                      type="password"
                      value={editUserPassword}
                      onChange={(e) => setEditUserPassword(e.target.value)}
                      placeholder={
                        editingUser.hasPassword
                          ? t("settingsUsers.churchNewPwPlaceholderReplace")
                          : t("settingsUsers.churchNewPwPlaceholderSet")
                      }
                    />
                  </div>
                  <PasswordStrengthMeter
                    password={editUserPassword}
                    requireStrong={requireStrongPassword}
                  />
                  {editUserPassword.length > 0 && (
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-church-confirm-pw">
                        {t("settingsUsers.confirmPasswordLabel")}
                      </Label>
                      <Input
                        id="edit-church-confirm-pw"
                        leftIcon={<KeyRound />}
                        type="password"
                        value={editUserPasswordConfirm}
                        onChange={(e) => setEditUserPasswordConfirm(e.target.value)}
                        required
                      />
                      {editUserPasswordConfirm && editUserPassword !== editUserPasswordConfirm && (
                        <p className="text-[11px] text-destructive">{t("auth.passwordsMismatch")}</p>
                      )}
                    </div>
                  )}
                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingUser(null)}
                    >
                      {t("common.cancel")}
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={
                        !editUserCurrentPassword ||
                        (editUserPassword.length > 0 &&
                          (isPasswordPolicyBlocked(editUserPassword, requireStrongPassword) ||
                            editUserPassword !== editUserPasswordConfirm))
                      }
                    >
                      {editUserPassword.trim()
                        ? t("settingsUsers.savePasswordBtn")
                        : t("settingsUsers.leaveWithoutPasswordBtn")}
                    </Button>
                  </DialogFooter>
                </form>
              ) : (
                <form
                  className="space-y-3.5"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (
                      editUserPassword &&
                      isPasswordPolicyBlocked(editUserPassword, requireStrongPassword)
                    ) {
                      showErrorDialog(
                        t("settingsChurch.weakPwTitle"),
                        t("settingsChurch.weakPwDesc")
                      );
                      return;
                    }
                    if (editUserPassword && editUserPassword !== editUserPasswordConfirm) {
                      showErrorDialog(
                        t("settingsChurch.mismatchTitle"),
                        t("settingsChurch.mismatchDesc")
                      );
                      return;
                    }
                    const ok = await confirmAction({
                      title: t("settingsUsers.editSaveConfirmTitle", {
                        name: editUserDisplay.trim(),
                      }),
                      description: editUserPassword
                        ? t("settingsUsers.editSaveConfirmDescWithPw")
                        : t("settingsUsers.editSaveConfirmDescNoPw"),
                      confirmLabel: t("settingsUsers.saveChangesBtn"),
                    });
                    if (!ok) return;
                    try {
                      const updated = await api.updateLocalUser(
                        editingUser.uuid,
                        editUserDisplay,
                        editUserRoles[0] ?? "Editor",
                        editUserActive,
                        editUserPassword ? editUserCurrentPassword : null,
                        editUserPassword || null,
                        editUserPersonUuid || null,
                        editUserRoles
                      );
                      if (activeUser && updated.uuid === activeUser.uuid) {
                        const preservedRole =
                          updated.roles && updated.roles.includes(activeUser.role)
                            ? activeUser.role
                            : updated.role;
                        setSession({ ...updated, role: preservedRole }, church);
                      }
                      setEditingUser(null);
                      notifySuccess(
                        t("settingsUsers.editSuccessTitle"),
                        t("settingsUsers.editSuccessDesc", { name: editUserDisplay.trim() })
                      );
                      await reloadAll();
                      onUsersChanged?.();
                    } catch (err) {
                      showErrorDialog(t("settingsUsers.editError"), err);
                    }
                  }}
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-user-display">{t("settingsUsers.displayNameLabel")}</Label>
                    <Input
                      id="edit-user-display"
                      leftIcon={<UserIcon />}
                      maxLength={80}
                      value={editUserDisplay}
                      onChange={(e) => {
                        setEditUserUsePersonName(false);
                        setEditUserDisplay(e.target.value);
                      }}
                      disabled={editUserUsePersonName && Boolean(editUserPersonUuid)}
                      required
                      autoFocus
                    />
                  </div>

                  {people.length > 0 && (
                    <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3">
                      <div className="space-y-1.5">
                        <Label>{t("people.personSectionLabel")}</Label>
                        <Select
                          value={editUserPersonUuid}
                          onValueChange={(val) => {
                            setEditUserPersonUuid(val);
                            const picked = people.find((p) => p.uuid === val);
                            if (picked && editUserUsePersonName) {
                              setEditUserDisplay(formatPersonDisplay(picked));
                            }
                          }}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder={t("people.selectPersonPlaceholder")} />
                          </SelectTrigger>
                          <SelectContent>
                            {people.map((p) => {
                              const existingUser = users.find(
                                (u) =>
                                  !u.isChurchAccount &&
                                  u.personUuid === p.uuid &&
                                  u.uuid !== editingUser.uuid
                              );
                              return (
                                <SelectItem
                                  key={p.uuid}
                                  value={p.uuid}
                                  disabled={Boolean(existingUser)}
                                  className="text-xs"
                                >
                                  {p.reference === "hna"
                                    ? t("people.refHna")
                                    : p.reference === "visita"
                                      ? t("people.refVisita")
                                      : t("people.refHno")}{" "}
                                  {formatPersonDisplay(p)}
                                  {existingUser ? ` (@${existingUser.username})` : ""}
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      </div>

                      {editUserPersonUuid && (
                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/50">
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium">
                              {t("people.usePersonNameToggle")}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {t("people.usePersonNameToggleDesc")}
                            </div>
                          </div>
                          <Switch
                            checked={editUserUsePersonName}
                            onCheckedChange={(checked) => {
                              setEditUserUsePersonName(checked);
                              if (checked) {
                                const picked = people.find((p) => p.uuid === editUserPersonUuid);
                                if (picked) setEditUserDisplay(formatPersonDisplay(picked));
                              }
                            }}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label>{t("settingsUsers.profilesFieldLabel")}</Label>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {ALL_USER_ROLES.map((r) => {
                          const selected = editUserRoles.includes(r);
                          const label =
                            r === "Administrator"
                              ? t("auth.roleAdmin")
                              : r === "Editor"
                                ? t("auth.roleEditor")
                                : t("auth.roleViewer");
                          return (
                            <button
                              key={r}
                              type="button"
                              onClick={() =>
                                setEditUserRoles((prev) => toggleRoleInList(prev, r))
                              }
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                                selected
                                  ? "bg-primary text-primary-foreground border-primary shadow-xs"
                                  : "bg-background/70 text-muted-foreground border-border/80 hover:text-foreground hover:bg-accent/60"
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[10.5px] text-muted-foreground">
                        {t("settingsUsers.profilesFieldHint")}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-1.5 h-8">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-medium">{t("settingsUsers.colStatus")}</span>
                        <span
                          className={`text-[10.5px] font-semibold ${
                            editUserActive
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-muted-foreground"
                          }`}
                        >
                          {editUserActive ? t("common.active") : t("common.inactive")}
                        </span>
                      </div>
                      <Switch checked={editUserActive} onCheckedChange={setEditUserActive} />
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t">
                    <div className="text-[11px] font-medium text-muted-foreground">
                      {t("settingsUsers.changePwSection")}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-user-current-pw">
                        {t("settingsUsers.currentPwLabel")} {editUserPassword.length > 0 ? "*" : ""}
                      </Label>
                      <Input
                        id="edit-user-current-pw"
                        leftIcon={<ShieldCheck />}
                        type="password"
                        value={editUserCurrentPassword}
                        onChange={(e) => setEditUserCurrentPassword(e.target.value)}
                        required={editUserPassword.length > 0}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-user-new-pw">{t("settingsUsers.newPwLabel")}</Label>
                      <Input
                        id="edit-user-new-pw"
                        leftIcon={<Lock />}
                        type="password"
                        value={editUserPassword}
                        onChange={(e) => setEditUserPassword(e.target.value)}
                      />
                    </div>
                    <PasswordStrengthMeter
                      password={editUserPassword}
                      requireStrong={requireStrongPassword}
                    />
                    {editUserPassword.length > 0 && (
                      <div className="space-y-1.5">
                        <Label htmlFor="edit-user-confirm-pw">
                          {t("settingsUsers.confirmNewPwLabel")}
                        </Label>
                        <Input
                          id="edit-user-confirm-pw"
                          leftIcon={<KeyRound />}
                          type="password"
                          value={editUserPasswordConfirm}
                          onChange={(e) => setEditUserPasswordConfirm(e.target.value)}
                          required
                        />
                        {editUserPasswordConfirm && editUserPassword !== editUserPasswordConfirm && (
                          <p className="text-[11px] text-destructive">
                            {t("auth.passwordsMismatch")}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingUser(null)}
                    >
                      {t("common.cancel")}
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={
                        !editUserDisplay.trim() ||
                        (editUserPassword.length > 0 &&
                          (!editUserCurrentPassword ||
                            isPasswordPolicyBlocked(editUserPassword, requireStrongPassword) ||
                            editUserPassword !== editUserPasswordConfirm))
                      }
                    >
                      {t("settingsUsers.saveChangesBtn")}
                    </Button>
                  </DialogFooter>
                </form>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
