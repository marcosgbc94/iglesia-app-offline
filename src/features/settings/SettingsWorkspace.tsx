import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Archive,
  AtSign,
  BookOpen,
  Building2,
  Check,
  Church,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Globe,
  HardDrive,
  Hash,
  Keyboard,
  KeyRound,
  Loader2,
  Lock,
  MapPin,
  Monitor,
  Palette,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SquarePen,
  Trash2,
  Upload,
  User as UserIcon,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { open as openFileDialog, save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { api } from "@/lib/tauriApi";
import {
  getChurchDefaultLocale,
  setChurchDefaultLocale,
  useT,
} from "@/i18n";
import { searchFaqCatalog } from "@/lib/settingsFaqCatalog";
import { clearSafeUiCache, formatBytes, formatLocalDateTime } from "@/lib/utils";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { runWithLoading } from "@/stores/useLoadingStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import {
  ACCENT_PALETTES,
  LIVE_BAR_STYLES,
  SLIDE_TRANSITION_OPTIONS,
  applyAccentPalette,
  applyCardGradients,
  applyLowPowerMode,
  getSavedAccentPalette,
  getSavedCardGradients,
  getSavedLiveBarDock,
  getSavedLiveBarGlass,
  getSavedLowPowerMode,
  getSavedNavSolidBackground,
  getSavedVisorAmbientGlow,
  saveChurchDefaultAccentPalette,
  saveChurchDefaultCardGradients,
  saveLiveBarDock,
  saveLiveBarGlass,
  saveNavSolidBackground,
  saveVisorAmbientGlow,
  type AccentPaletteId,
} from "@/lib/theme";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { InputGroupAddon } from "@/components/ui/input-group";
import { Label } from "@/components/ui/label";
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
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import { TablePagination } from "@/components/ui/table-pagination";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/ui/empty-state";
import {
  PasswordStrengthMeter,
  isPasswordPolicyBlocked,
  useStrongPasswordRequired,
} from "@/components/ui/password-strength";
import { LyricsApiSourcesPanel } from "@/features/settings/LyricsApiSourcesPanel";
import { PeopleSectionPanel, formatPersonDisplay } from "@/features/settings/PeopleSectionPanel";
import { SongBatchImportDialog } from "@/features/songs/SongBatchImportDialog";
import { ShortcutKbd } from "@/components/ui/kbd";
import {
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  eventToShortcutCombo,
  isBareNavigationCombo,
  useShortcutsStore,
  type ShortcutActionId,
} from "@/stores/useShortcutsStore";
import type {
  AutoBackupStatus,
  BibleVersion,
  ChurchRole,
  FactoryDefaultItem,
  Language,
  MonitorDescriptor,
  Person,
  PersonReference,
  SongSummary,
  SongType,
  SystemParameter,
  Tone,
  User,
  UserRole,
} from "@/types/models";

type SettingsSectionId =
  | "appearance"
  | "shortcuts"
  | "monitors"
  | "media"
  | "church"
  | "people"
  | "users"
  | "parameters"
  | "lyrics_apis"
  | "bibles"
  | "backups";

export const SettingsWorkspace: React.FC = () => {
  const {
    t,
    locale,
    setLocale,
    availableLocales,
    importLocaleJson,
    removeCustomLocale,
    getTemplateJson,
  } = useT();
  const [churchDefaultLocale, setChurchDefaultLocaleState] = useState<string>(() =>
    getChurchDefaultLocale()
  );
  const { activeUser, church, setChurch, setSession } = useAppStore();
  const { preferences, setPreferences, slideTransition, setSlideTransition } = useProjectionStore();
  const {
    shortcuts,
    saveShortcuts,
    resetToDefaults: resetShortcutsToDefaults,
    setRecording: setShortcutRecordingGlobal,
  } = useShortcutsStore();

  const isAdmin = activeUser?.role === "Administrator";

  const [activeSection, setActiveSection] = useState<SettingsSectionId>("appearance");
  const [settingsSearchQuery, setSettingsSearchQuery] = useState("");
  const [settingsSearchIdx, setSettingsSearchIdx] = useState(0);
  const [draftShortcuts, setDraftShortcuts] = useState<Record<ShortcutActionId, string>>(() => ({
    ...shortcuts,
  }));
  const [recordingAction, setRecordingAction] = useState<ShortcutActionId | null>(null);
  const [savingShortcuts, setSavingShortcuts] = useState(false);

  useEffect(() => {
    setDraftShortcuts({ ...shortcuts });
  }, [shortcuts]);

  useEffect(() => {
    setShortcutRecordingGlobal(recordingAction !== null);
    if (!recordingAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecordingAction(null);
        return;
      }
      const combo = eventToShortcutCombo(e);
      if (!combo) return;
      setDraftShortcuts((prev) => ({ ...prev, [recordingAction]: combo }));
      setRecordingAction(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      setShortcutRecordingGlobal(false);
    };
  }, [recordingAction, setShortcutRecordingGlobal]);
  const [accentPalette, setAccentPalette] = useState<AccentPaletteId>(() =>
    getSavedAccentPalette(activeUser?.uuid)
  );
  const [liveBarGlass, setLiveBarGlass] = useState<boolean>(() => getSavedLiveBarGlass());
  const [liveBarDock, setLiveBarDock] = useState<boolean>(() => getSavedLiveBarDock());
  const [navSolidBackground, setNavSolidBackground] = useState<boolean>(() =>
    getSavedNavSolidBackground()
  );
  const [cardGradients, setCardGradients] = useState<boolean>(() =>
    getSavedCardGradients(activeUser?.uuid)
  );
  const [visorAmbientGlow, setVisorAmbientGlow] = useState<boolean>(() =>
    getSavedVisorAmbientGlow()
  );
  const [lowPowerMode, setLowPowerMode] = useState<boolean>(() => getSavedLowPowerMode());

  useEffect(() => {
    const syncPowerAppearance = () => {
      setLowPowerMode(getSavedLowPowerMode());
      setLiveBarGlass(getSavedLiveBarGlass());
      setNavSolidBackground(getSavedNavSolidBackground());
      setCardGradients(getSavedCardGradients(activeUser?.uuid));
      setVisorAmbientGlow(getSavedVisorAmbientGlow());
    };
    window.addEventListener("himnario:low-power-changed", syncPowerAppearance);
    return () => window.removeEventListener("himnario:low-power-changed", syncPowerAppearance);
  }, [activeUser?.uuid]);
  const [bibles, setBibles] = useState<BibleVersion[]>([]);
  const [biblesPage, setBiblesPage] = useState(1);
  const [biblesPageSize, setBiblesPageSize] = useState(10);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [churchRoles, setChurchRoles] = useState<ChurchRole[]>([]);
  const [newUserPersonMode, setNewUserPersonMode] = useState<"existing" | "new">("existing");
  const [newUserPersonUuid, setNewUserPersonUuid] = useState("");
  const [newUserPersonRef, setNewUserPersonRef] = useState<PersonReference>("hno");
  const [newUserPersonFirst, setNewUserPersonFirst] = useState("");
  const [newUserPersonLast, setNewUserPersonLast] = useState("");
  const [newUserPersonMother, setNewUserPersonMother] = useState("");
  const [newUserPersonNotes, setNewUserPersonNotes] = useState("");
  const [newUserPersonRoleIds, setNewUserPersonRoleIds] = useState<number[]>([]);
  const [newUserUsePersonName, setNewUserUsePersonName] = useState(true);
  const [editUserPersonUuid, setEditUserPersonUuid] = useState("");
  const [editUserUsePersonName, setEditUserUsePersonName] = useState(false);
  const [usersPage, setUsersPage] = useState(1);
  const [usersPageSize, setUsersPageSize] = useState(10);
  const [monitors, setMonitors] = useState<MonitorDescriptor[]>([]);
  const [mediaUsage, setMediaUsage] = useState<[string, number]>(["", 0]);
  const [systemParams, setSystemParams] = useState<SystemParameter[]>([]);
  const requireStrongPassword = useStrongPasswordRequired();
  const [paramDrafts, setParamDrafts] = useState<Record<string, string>>({});
  const [paramSearch, setParamSearch] = useState("");
  const [savingParams, setSavingParams] = useState(false);

  const [churchAdminPassInput, setChurchAdminPassInput] = useState("");
  const [churchPassInput, setChurchPassInput] = useState("");
  const [churchPassConfirm, setChurchPassConfirm] = useState("");
  const [includeMediaInBackup, setIncludeMediaInBackup] = useState(false);
  const [pkgIncludeAlerts, setPkgIncludeAlerts] = useState(true);
  const [pkgIncludeSetlists, setPkgIncludeSetlists] = useState(true);
  const [autoBackupStatus, setAutoBackupStatus] = useState<AutoBackupStatus | null>(null);
  const [runningAutoBackup, setRunningAutoBackup] = useState(false);
  const [batchImportOpen, setBatchImportOpen] = useState(false);
  const [batchExistingSongs, setBatchExistingSongs] = useState<SongSummary[]>([]);
  const [batchTones, setBatchTones] = useState<Tone[]>([]);
  const [batchSongTypes, setBatchSongTypes] = useState<SongType[]>([]);
  const [dbHealthStatus, setDbHealthStatus] = useState<string | null>(null);
  const [checkingDbHealth, setCheckingDbHealth] = useState(false);
  const [optimizingDb, setOptimizingDb] = useState(false);
  const [dbOptimizeSummary, setDbOptimizeSummary] = useState<string | null>(null);
  const [scanningOrphans, setScanningOrphans] = useState(false);
  const [cleaningOrphans, setCleaningOrphans] = useState(false);
  const [orphanReport, setOrphanReport] = useState<{
    orphanCount: number;
    totalBytes: number;
    sampleFiles: string[];
  } | null>(null);
  const [uiCacheSummary, setUiCacheSummary] = useState<string | null>(null);
  const [logsInfo, setLogsInfo] = useState<{
    logsDir: string;
    currentLogFile: string;
    totalFiles: number;
    recentLines: string[];
  } | null>(null);
  const [showLogViewer, setShowLogViewer] = useState(false);
  const [licenseBibleDeleteTarget, setLicenseBibleDeleteTarget] = useState<BibleVersion | null>(null);
  const [licenseBiblePassword, setLicenseBiblePassword] = useState("");
  const [deletingLicensedBible, setDeletingLicensedBible] = useState(false);

  const refreshLogsInfo = async () => {
    try {
      const info = await api.getLogsInfo(100);
      setLogsInfo(info);
    } catch {
      // ignore in non-tauri preview
    }
  };

  const refreshAutoBackupStatus = async () => {
    try {
      const st = await api.getAutoBackupStatus();
      setAutoBackupStatus(st);
    } catch {
      // ignore in non-tauri preview
    }
  };

  useEffect(() => {
    void refreshLogsInfo();
    void refreshAutoBackupStatus();
  }, []);

  const [churchName, setChurchName] = useState(church?.name ?? "");
  const [churchAddress, setChurchAddress] = useState(church?.address ?? "");
  const [churchPastor, setChurchPastor] = useState(church?.pastor ?? "");
  const [churchCcli, setChurchCcli] = useState(church?.ccliNumber ?? "");
  const screensaverLogo = useProjectionStore((s) => s.screensaverLogo);
  const setScreensaverLogo = useProjectionStore((s) => s.setScreensaverLogo);

  // Create User Modal state
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [newDisplay, setNewDisplay] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("Editor");

  // Edit User Modal state
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editUserDisplay, setEditUserDisplay] = useState("");
  const [editUserRole, setEditUserRole] = useState<UserRole>("Editor");
  const [editUserActive, setEditUserActive] = useState(true);
  const [editUserCurrentPassword, setEditUserCurrentPassword] = useState("");
  const [editUserPassword, setEditUserPassword] = useState("");
  const [editUserPasswordConfirm, setEditUserPasswordConfirm] = useState("");

  // Import Bible Modal state
  const [importBibleOpen, setImportBibleOpen] = useState(false);
  const [importBibleName, setImportBibleName] = useState("");
  const [importBibleCode, setImportBibleCode] = useState("");
  const [importBibleLanguage, setImportBibleLanguage] = useState("Español");
  const [importBibleFilePath, setImportBibleFilePath] = useState("");
  const [importBibleLicenseType, setImportBibleLicenseType] = useState<"dominio_publico" | "licenciada">("dominio_publico");
  const [importBibleCertified, setImportBibleCertified] = useState(false);
  const [importBibleColor, setImportBibleColor] = useState<string>("");
  const [importBibleDefault, setImportBibleDefault] = useState(false);
  const [importingBible, setImportingBible] = useState(false);

  // Edit Bible Modal state
  const [editingBible, setEditingBible] = useState<BibleVersion | null>(null);
  const [editBibleName, setEditBibleName] = useState("");
  const [editBibleCode, setEditBibleCode] = useState("");
  const [editBibleLanguage, setEditBibleLanguage] = useState("");
  const [editBibleAttribution, setEditBibleAttribution] = useState("");
  const [editBibleCopyright, setEditBibleCopyright] = useState("");
  const [editBibleColor, setEditBibleColor] = useState<string>("");
  const [editBibleDefault, setEditBibleDefault] = useState(false);
  const [editBibleActive, setEditBibleActive] = useState(true);
  const [savingBible, setSavingBible] = useState(false);

  // Factory Reset modal state (Admin only, double secret verification)
  const [factoryResetOpen, setFactoryResetOpen] = useState(false);
  const [factoryManifest, setFactoryManifest] = useState<FactoryDefaultItem[]>([]);
  const [factoryAdminPass, setFactoryAdminPass] = useState("");
  const [factoryRecoveryCode, setFactoryRecoveryCode] = useState("");
  const [showFactoryAdminPass, setShowFactoryAdminPass] = useState(false);
  const [showFactoryRecovery, setShowFactoryRecovery] = useState(false);
  const [resettingFactory, setResettingFactory] = useState(false);

  // Regenerate Church Recovery Code modal (Admin only)
  const [regenRecoveryOpen, setRegenRecoveryOpen] = useState(false);
  const [regenAdminPass, setRegenAdminPass] = useState("");
  const [showRegenAdminPass, setShowRegenAdminPass] = useState(false);
  const [regeneratingRecovery, setRegeneratingRecovery] = useState(false);
  const [generatedRecoveryCode, setGeneratedRecoveryCode] = useState<string | null>(null);

  const openRegenRecoveryModal = () => {
    setRegenAdminPass("");
    setShowRegenAdminPass(false);
    setGeneratedRecoveryCode(null);
    setRegenRecoveryOpen(true);
  };

  const handleRegenerateRecoveryCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regenAdminPass) return;
    setRegeneratingRecovery(true);
    try {
      const code = await api.regenerateRecoveryCode(regenAdminPass);
      setGeneratedRecoveryCode(code);
      setRegenAdminPass("");
      notifySuccess(
        t("settingsExtra.regenSuccessTitle"),
        t("settingsExtra.regenSuccessDesc")
      );
    } catch (err) {
      showErrorDialog(t("settingsExtra.regenError"), err);
    } finally {
      setRegeneratingRecovery(false);
    }
  };

  const openFactoryResetModal = () => {
    setFactoryAdminPass("");
    setFactoryRecoveryCode("");
    setShowFactoryAdminPass(false);
    setShowFactoryRecovery(false);
    setFactoryResetOpen(true);
    void api
      .getFactoryDefaultsManifest()
      .then((res) => setFactoryManifest(res.items))
      .catch(() => setFactoryManifest([]));
  };

  const handleConfirmFactoryReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!factoryAdminPass || !factoryRecoveryCode.trim()) {
      showErrorDialog(
        t("settingsExtra.factoryRequiredTitle"),
        t("settingsExtra.factoryRequiredDesc")
      );
      return;
    }
    setResettingFactory(true);
    try {
      await api.factoryResetSystem(factoryAdminPass, factoryRecoveryCode.trim());
      // Clear local UI preferences so theme/dock/glass also return to defaults
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && k.startsWith("himnario.")) {
            localStorage.removeItem(k);
          }
        }
      } catch {}
      setFactoryResetOpen(false);
      setSession(null, null);
      window.location.reload();
    } catch (err) {
      showErrorDialog(t("settingsExtra.factoryResetError"), err);
    } finally {
      setResettingFactory(false);
    }
  };

  const reloadAll = async () => {
    const [bb, langs, usersList, peopleList, rolesList, mons, usage, paramsList] = await Promise.all([
      api.listBibles(isAdmin),
      api.listLanguages().catch(() => []),
      isAdmin ? api.listAllUsers().catch(() => []) : api.getSetupStatus().then((s) => s.users),
      isAdmin ? api.listPeople(false).catch(() => []) : Promise.resolve([]),
      isAdmin ? api.listChurchRoles().catch(() => []) : Promise.resolve([]),
      api.listMonitors().catch(() => []),
      api.getMediaLibraryUsage().catch(() => ["", 0] as [string, number]),
      isAdmin ? api.listSystemParameters().catch(() => []) : Promise.resolve([]),
    ]);
    setBibles(bb);
    setLanguages(langs);
    setUsers(usersList);
    setPeople(peopleList);
    setChurchRoles(rolesList);
    setMonitors(mons);
    setMediaUsage(usage);
    setSystemParams(paramsList);
    if (activeUser) {
      const refreshedActive = usersList.find((u) => u.uuid === activeUser.uuid);
      if (refreshedActive) {
        setSession(refreshedActive, church);
      }
    }
    const nextDrafts: Record<string, string> = {};
    for (const p of paramsList) {
      nextDrafts[p.key] = p.value;
    }
    setParamDrafts(nextDrafts);
  };

  useEffect(() => {
    void reloadAll();
  }, []);

  const sections: {
    id: SettingsSectionId;
    label: string;
    description: string;
    icon: React.ReactNode;
    adminOnly?: boolean;
  }[] = [
    {
      id: "appearance",
      label: t("settings.appearance"),
      description: t("settingsExtra.appearanceDesc"),
      icon: <Palette className="h-4 w-4 shrink-0" />,
    },
    {
      id: "shortcuts",
      label: t("settings.shortcuts"),
      description: t("settingsExtra.shortcutsDesc"),
      icon: <Keyboard className="h-4 w-4 shrink-0" />,
    },
    {
      id: "monitors",
      label: t("settingsExtra.monitorsTitle"),
      description: t("settingsExtra.monitorsDesc"),
      icon: <Monitor className="h-4 w-4 shrink-0" />,
    },
    {
      id: "media",
      label: t("settingsExtra.mediaTitle"),
      description: t("settingsExtra.mediaDesc"),
      icon: <HardDrive className="h-4 w-4 shrink-0" />,
    },
    {
      id: "parameters",
      label: t("settingsExtra.parametersTitle"),
      description: t("settingsExtra.parametersDesc"),
      icon: <SlidersHorizontal className="h-4 w-4 shrink-0" />,
      adminOnly: true,
    },
    {
      id: "lyrics_apis",
      label: t("settings.lyricsApis"),
      description: t("settingsExtra.lyricsApisDesc"),
      icon: <Globe className="h-4 w-4 shrink-0" />,
      adminOnly: true,
    },
    {
      id: "bibles",
      label: t("settings.bibles"),
      description: t("settingsExtra.biblesDesc"),
      icon: <BookOpen className="h-4 w-4 shrink-0" />,
      adminOnly: true,
    },
    {
      id: "backups",
      label: t("settings.backups"),
      description: t("settingsExtra.backupsDesc"),
      icon: <Archive className="h-4 w-4 shrink-0" />,
      adminOnly: true,
    },
  ];

  const visibleSections = sections.filter((s) => !s.adminOnly || isAdmin);
  const setBreadcrumbSubLabel = useAppStore((s) => s.setBreadcrumbSubLabel);
  const requestedSettingsSection = useAppStore((s) => s.requestedSettingsSection);
  const clearRequestedSettingsSection = useAppStore((s) => s.clearRequestedSettingsSection);

  useEffect(() => {
    if (!requestedSettingsSection) return;
    if (visibleSections.some((s) => s.id === requestedSettingsSection)) {
      setActiveSection(requestedSettingsSection as SettingsSectionId);
    }
    clearRequestedSettingsSection();
  }, [requestedSettingsSection, visibleSections, clearRequestedSettingsSection]);

  useEffect(() => {
    const current = sections.find((s) => s.id === activeSection);
    if (current) {
      setBreadcrumbSubLabel({ tab: "settings", label: current.label });
    }
    return () => setBreadcrumbSubLabel(null);
  }, [activeSection, setBreadcrumbSubLabel, locale]);

  const handleOpenImportBibleModal = () => {
    const activeCount = bibles.filter((b) => b.active).length;
    setImportBibleName("");
    setImportBibleCode("");
    setImportBibleFilePath("");
    setImportBibleLicenseType("dominio_publico");
    setImportBibleCertified(false);
    setImportBibleColor("");
    setImportBibleDefault(activeCount === 0);
    setImportBibleOpen(true);
  };

  const handlePickBibleJsonFile = async () => {
    const file = await openFileDialog({
      multiple: false,
      filters: [{ name: t("settingsBibles.bibleJsonFilter"), extensions: ["json"] }],
    });
    if (typeof file === "string") {
      setImportBibleFilePath(file);
      const fileName = file.split(/[\\/]/).pop() ?? "";
      const stem = fileName.replace(/\.json$/i, "").trim();
      if (stem) {
        if (!importBibleCode.trim()) {
          setImportBibleCode(stem.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 16));
        }
        if (!importBibleName.trim()) {
          setImportBibleName(stem.slice(0, 80));
        }
      }
    }
  };

  const handleOpenEditBibleModal = (b: BibleVersion) => {
    const activeBibles = bibles.filter((item) => item.active);
    const isOnlyActive = b.active && activeBibles.length === 1;
    setEditingBible(b);
    setEditBibleName(b.name);
    setEditBibleCode(b.code);
    setEditBibleLanguage(b.languageName || "Español");
    setEditBibleAttribution(b.attribution ?? "");
    setEditBibleCopyright(b.copyrightNotice ?? "");
    setEditBibleColor(b.color ?? "");
    setEditBibleDefault(Boolean(b.isDefault) || isOnlyActive);
    setEditBibleActive(b.active);
  };

  const handleExportBackup = async () => {
    const out = await saveFileDialog({
      defaultPath: `himnario-respaldo-${new Date().toISOString().slice(0, 10)}.zip`,
      filters: [{ name: t("settingsBackups.zipFilter"), extensions: ["zip"] }],
    });
    if (typeof out === "string") {
      try {
        const bytes = await api.exportBackup(out, includeMediaInBackup);
        notifySuccess(
          t("settingsBackups.exportedTitle"),
          t("settingsBackups.exportedDesc", { size: formatBytes(bytes) })
        );
      } catch (err) {
        showErrorDialog(t("settingsBackups.exportError"), err);
      }
    }
  };

  const handleImportBackup = async () => {
    const file = await openFileDialog({
      multiple: false,
      filters: [{ name: t("settingsBackups.backupFilter"), extensions: ["zip", "sqlite"] }],
    });
    if (typeof file === "string") {
      const ok = await confirmAction({
        title: t("settingsBackups.importConfirmTitle"),
        description: t("settingsBackups.importConfirmDesc"),
        confirmLabel: t("settingsBackups.importConfirmBtn"),
        variant: "destructive",
      });
      if (!ok) return;
      try {
        await api.importBackup(file);
        notifySuccess(
          t("settingsBackups.importedTitle"),
          t("settingsBackups.importedDesc")
        );
      } catch (err) {
        showErrorDialog(t("settingsBackups.importError"), err);
      }
    }
  };

  const handleExportContentPackage = async () => {
    const out = await saveFileDialog({
      defaultPath: `himnario-contenido-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: t("settingsBackups.contentPkgFilter"), extensions: ["json"] }],
    });
    if (typeof out === "string") {
      try {
        const res = await runWithLoading(
          t("settingsBackups.contentPkgExportingTitle"),
          () =>
            api.exportContentPackage(out, {
              includeAlerts: pkgIncludeAlerts,
              includeSetlists: pkgIncludeSetlists,
            }),
          t("settingsBackups.contentPkgExportingDesc")
        );
        notifySuccess(
          t("settingsBackups.contentPkgExportedTitle"),
          t("settingsBackups.contentPkgExportedDesc", {
            songs: res.songs,
            authors: res.authors,
            alerts: res.alerts,
            setlists: res.setlists,
            size: formatBytes(res.bytes),
          })
        );
      } catch (err) {
        showErrorDialog(t("settingsBackups.contentPkgExportError"), err);
      }
    }
  };

  const handleImportContentPackage = async () => {
    const file = await openFileDialog({
      multiple: false,
      filters: [{ name: t("settingsBackups.contentPkgFilter"), extensions: ["json"] }],
    });
    if (typeof file === "string") {
      const ok = await confirmAction({
        title: t("settingsBackups.contentPkgImportConfirmTitle"),
        description: t("settingsBackups.contentPkgImportConfirmDesc"),
        confirmLabel: t("settingsBackups.contentPkgImportConfirmBtn"),
      });
      if (!ok) return;
      try {
        const res = await runWithLoading(
          t("settingsBackups.contentPkgImportingTitle"),
          () => api.importContentPackage(file),
          t("settingsBackups.contentPkgImportingDesc")
        );
        notifySuccess(
          t("settingsBackups.contentPkgImportedTitle"),
          t("settingsBackups.contentPkgImportedDesc", {
            songs: res.songsImported,
            skipped: res.songsSkipped,
            authors: res.authorsImported,
            alerts: res.alertsImported,
            setlists: res.setlistsImported,
          })
        );
        await reloadAll();
      } catch (err) {
        showErrorDialog(t("settingsBackups.contentPkgImportError"), err);
      }
    }
  };

  const handleImportMigrationJson = async () => {
    const file = await openFileDialog({
      multiple: false,
      filters: [{ name: t("settingsBackups.migrationFilter"), extensions: ["json"] }],
    });
    if (typeof file === "string") {
      const ok = await confirmAction({
        title: t("settingsBackups.migrationConfirmTitle"),
        description: t("settingsBackups.migrationConfirmDesc"),
        confirmLabel: t("common.import"),
      });
      if (!ok) return;
      try {
        const raw = await readTextFile(file);
        const count = await api.importMigrationPackage(raw);
        notifySuccess(
          t("settingsBackups.migrationSuccessTitle"),
          t("settingsBackups.migrationSuccessDesc", { count })
        );
      } catch (err) {
        showErrorDialog(t("settingsBackups.migrationError"), err);
      }
    }
  };

  return (
    <div className="page-shell">
      <PageContainer className="flex-1 min-h-0 flex flex-col gap-5 overflow-hidden">
      <PageHeader
        icon={<Settings className="h-5 w-5" />}
        title={t("settings.title")}
        subtitle={t("settings.subtitle")}
      />

      {/* Two-column layout: Active Section Content on Left (1fr) + Section Menu on Right (260px) */}
      <div className="flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)_clamp(240px,18vw,340px)] gap-6 overflow-hidden">
        {/* LEFT: Active Section Card (inner body scrolls while header/footer stay pinned) */}
        <section className="h-full min-h-0 overflow-hidden flex flex-col">
          {activeSection === "appearance" && (
            <div className="surface-card h-full flex flex-col">
              <div className="surface-card-header">
                <div className="flex items-center gap-2.5">
                  <Palette className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-bold">{t("settings.appearance")}</h2>
                </div>
                <Button
                  size="sm"
                  variant="outlinePrimary"
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: t("settingsAppearance.restoreConfirmTitle"),
                      description: t("settingsAppearance.restoreConfirmDesc"),
                      confirmLabel: t("settingsAppearance.restoreConfirmBtn"),
                    });
                    if (!ok) return;
                    setAccentPalette("blue");
                    applyAccentPalette("blue", activeUser?.uuid);
                    if (activeUser?.isChurchAccount) saveChurchDefaultAccentPalette("blue");
                    setLiveBarGlass(true);
                    saveLiveBarGlass(true);
                    setLiveBarDock(false);
                    saveLiveBarDock(false);
                    setNavSolidBackground(true);
                    saveNavSolidBackground(true);
                    setCardGradients(true);
                    applyCardGradients(true, activeUser?.uuid);
                    if (activeUser?.isChurchAccount) saveChurchDefaultCardGradients(true);
                    setVisorAmbientGlow(true);
                    saveVisorAmbientGlow(true);
                    setLowPowerMode(false);
                    applyLowPowerMode(false);
                    setSlideTransition("fade");
                    const next = { ...preferences, liveBarStyle: "blue_glass" as const };
                    setPreferences(next);
                    await api.savePreferences(next, false).catch(() => {});
                    notifySuccess(
                      t("settingsAppearance.restoredTitle"),
                      t("settingsAppearance.restoredDesc")
                    );
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> {t("settings.restoreDefaults")}
                </Button>
              </div>

              <div className="p-5 space-y-6 flex-1 min-h-0 overflow-y-auto">
                {/* 0. INTERFACE LANGUAGE (JSON-based i18n) */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                      <h3 className="text-xs font-semibold flex items-center gap-2">
                        <Globe className="h-3.5 w-3.5 text-primary" />
                        <span>{t("settings.languageSectionTitle")}</span>
                      </h3>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {t("settings.languageSectionDesc")}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        onClick={async () => {
                          try {
                            const outPath = await saveFileDialog({
                              defaultPath: `himnario-idioma-${locale}.json`,
                              filters: [{ name: t("settingsAppearance.langJsonFilter"), extensions: ["json"] }],
                            });
                            if (typeof outPath !== "string" || !outPath) return;
                            await writeTextFile(outPath, getTemplateJson(locale));
                            notifySuccess(
                              t("settingsAppearance.templateExportedTitle"),
                              t("settingsAppearance.templateExportedDesc")
                            );
                          } catch (err) {
                            showErrorDialog(t("settingsAppearance.templateExportError"), err);
                          }
                        }}
                      >
                        <Download className="h-3 w-3" /> {t("settings.exportLanguageJson")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outlinePrimary"
                        className="h-7 text-[11px]"
                        onClick={async () => {
                          try {
                            const selected = await openFileDialog({
                              multiple: false,
                              filters: [{ name: t("settingsAppearance.langJsonFilter"), extensions: ["json"] }],
                            });
                            if (typeof selected !== "string" || !selected) return;
                            const raw = await readTextFile(selected);
                            const { meta, keyCount } = importLocaleJson(raw, activeUser?.uuid);
                            notifySuccess(
                              t("settings.languageImported"),
                              t("settings.languageImportedDesc", {
                                name: meta.nativeName,
                                count: keyCount,
                              })
                            );
                          } catch (err) {
                            showErrorDialog(t("settingsAppearance.langImportError"), err);
                          }
                        }}
                      >
                        <Upload className="h-3 w-3" /> {t("settings.importLanguageJson")}
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-[11px]">{t("settings.languageLabel")}</Label>
                      <div className="flex items-center gap-1.5">
                        <Select
                          value={locale}
                          onValueChange={(val) => {
                            setLocale(val, activeUser?.uuid);
                            const chosen = availableLocales.find((l) => l.code === val);
                            notifySuccess(
                              t("settings.languageChanged"),
                              t("settings.languageChangedDesc", {
                                name: chosen?.nativeName ?? val,
                              })
                            );
                          }}
                        >
                          <SelectTrigger className="h-8 text-xs flex-1">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {availableLocales.map((loc) => (
                              <SelectItem key={loc.code} value={loc.code} className="text-xs">
                                {loc.nativeName} ({loc.code.toUpperCase()})
                                {!loc.isBuiltin ? t("settingsAppearance.customLocaleTag") : ""}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {!availableLocales.find((l) => l.code === locale)?.isBuiltin && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-destructive shrink-0"
                            title={t("settingsAppearance.deleteCustomLocaleTitle")}
                            onClick={() => {
                              removeCustomLocale(locale, activeUser?.uuid);
                              notifySuccess(
                                t("settingsAppearance.langDeletedTitle"),
                                t("settingsAppearance.langDeletedDesc")
                              );
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="space-y-1">
                        <Label className="text-[11px]">
                          {t("settings.churchDefaultLanguage")}
                        </Label>
                        <Select
                          value={churchDefaultLocale}
                          onValueChange={(val) => {
                            setChurchDefaultLocale(val);
                            setChurchDefaultLocaleState(val);
                            notifySuccess(
                              t("settingsAppearance.churchDefaultLangTitle"),
                              t("settingsAppearance.churchDefaultLangDesc")
                            );
                          }}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {availableLocales.map((loc) => (
                              <SelectItem key={loc.code} value={loc.code} className="text-xs">
                                {loc.nativeName} ({loc.code.toUpperCase()})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </div>
                </section>
                {/* 1. Accent Color */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold flex items-center gap-2">
                        <Palette className="h-3.5 w-3.5 text-primary" />
                        <span>{t("settingsAppearance.accentTitle")}</span>
                      </h3>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {t("settingsAppearance.accentDesc")}
                      </p>
                    </div>
                  </div>

                  {/* Solid accents */}
                  <div className="space-y-2">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {t("settingsAppearance.solidsHeading")}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {ACCENT_PALETTES.filter((p) => p.category === "solid").map((palette) => {
                        const active = accentPalette === palette.id;
                        const label = t(palette.labelKey);
                        return (
                          <button
                            key={palette.id}
                            type="button"
                            onClick={() => {
                              setAccentPalette(palette.id);
                              applyAccentPalette(palette.id, activeUser?.uuid);
                              if (activeUser?.isChurchAccount) {
                                saveChurchDefaultAccentPalette(palette.id);
                              }
                              notifySuccess(
                                t("settingsAppearance.themeUpdatedTitle"),
                                t("settingsAppearance.accentChangedDesc", { name: label })
                              );
                            }}
                            className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium border transition-all text-left ${
                              active
                                ? "border-primary bg-primary/10 text-foreground ring-2 ring-primary/20 shadow-sm"
                                : "border-border/80 bg-background/80 hover:bg-accent/50 text-foreground/90"
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="h-4 w-4 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/20 shadow-inner"
                                style={{ backgroundColor: palette.swatchHex }}
                              />
                              <span className="truncate">{label}</span>
                            </span>
                            {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Gradient accents */}
                  <div className="space-y-2">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {t("settingsAppearance.gradientsHeading")}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {ACCENT_PALETTES.filter((p) => p.category === "gradient").map((palette) => {
                        const active = accentPalette === palette.id;
                        const label = t(palette.labelKey);
                        return (
                          <button
                            key={palette.id}
                            type="button"
                            onClick={() => {
                              setAccentPalette(palette.id);
                              applyAccentPalette(palette.id, activeUser?.uuid);
                              if (activeUser?.isChurchAccount) {
                                saveChurchDefaultAccentPalette(palette.id);
                              }
                              notifySuccess(
                                t("settingsAppearance.themeUpdatedTitle"),
                                t("settingsAppearance.accentGradientChangedDesc", { name: label })
                              );
                            }}
                            className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium border transition-all text-left ${
                              active
                                ? "border-primary bg-primary/10 text-foreground ring-2 ring-primary/20 shadow-sm"
                                : "border-border/80 bg-background/80 hover:bg-accent/50 text-foreground/90"
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="h-4 w-7 rounded-md shrink-0 ring-1 ring-black/15 dark:ring-white/20 shadow-inner"
                                style={{ backgroundImage: palette.gradientCss }}
                              />
                              <span className="truncate">{label}</span>
                            </span>
                            {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* 2. Bottom Live Player Bar */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-4">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <Sparkles className="h-3.5 w-3.5 text-primary" />
                      <span>{t("settingsAppearance.liveBarTitle")}</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {t("settingsAppearance.liveBarDesc")}
                    </p>
                  </div>

                  {/* Classic themes */}
                  <div className="space-y-2">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {t("settingsAppearance.classicsHeading")}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {LIVE_BAR_STYLES.filter((s) => s.category === "classic").map((style) => {
                        const active = (preferences.liveBarStyle || "blue_glass") === style.id;
                        const label = t(style.labelKey);
                        return (
                          <button
                            key={style.id}
                            type="button"
                            onClick={async () => {
                              const next = { ...preferences, liveBarStyle: style.id };
                              setPreferences(next);
                              await api.savePreferences(next, false).catch(() => {});
                              notifySuccess(
                                t("settingsAppearance.liveBarUpdatedTitle"),
                                t("settingsAppearance.liveBarThemeChangedDesc", { name: label })
                              );
                            }}
                            className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium border transition-all text-left ${
                              active
                                ? "border-primary bg-primary/10 text-foreground ring-2 ring-primary/20 shadow-sm"
                                : "border-border/80 bg-background/80 hover:bg-accent/50 text-foreground/90"
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`h-4 w-7 rounded-md shrink-0 ring-1 ring-black/15 dark:ring-white/20 ${style.swatchClass}`}
                              />
                              <span className="truncate">{label}</span>
                            </span>
                            {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Gradient themes */}
                  <div className="space-y-2">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {t("settingsAppearance.gradientsHeading")}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {LIVE_BAR_STYLES.filter((s) => s.category === "gradient").map((style) => {
                        const active = (preferences.liveBarStyle || "blue_glass") === style.id;
                        const label = t(style.labelKey);
                        return (
                          <button
                            key={style.id}
                            type="button"
                            onClick={async () => {
                              const next = { ...preferences, liveBarStyle: style.id };
                              setPreferences(next);
                              await api.savePreferences(next, false).catch(() => {});
                              notifySuccess(
                                t("settingsAppearance.liveBarUpdatedTitle"),
                                t("settingsAppearance.liveBarGradientChangedDesc", { name: label })
                              );
                            }}
                            className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium border transition-all text-left ${
                              active
                                ? "border-primary bg-primary/10 text-foreground ring-2 ring-primary/20 shadow-sm"
                                : "border-border/80 bg-background/80 hover:bg-accent/50 text-foreground/90"
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`h-4 w-7 rounded-md shrink-0 ring-1 ring-black/15 dark:ring-white/20 ${style.swatchClass}`}
                              />
                              <span className="truncate">{label}</span>
                            </span>
                            {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bar behavior toggles */}
                  <div className="rounded-xl border border-border/70 bg-background/70 divide-y divide-border/60 overflow-hidden">
                    <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="text-xs font-medium">{t("settingsAppearance.glassTitle")}</div>
                        <p className="text-[11px] text-muted-foreground">
                          {t("settingsAppearance.glassDesc")}
                        </p>
                      </div>
                      <Switch
                        checked={liveBarGlass}
                        onCheckedChange={(checked) => {
                          setLiveBarGlass(checked);
                          saveLiveBarGlass(checked);
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="text-xs font-medium">{t("settingsAppearance.dockTitle")}</div>
                        <p className="text-[11px] text-muted-foreground">
                          {t("settingsAppearance.dockDesc")}
                        </p>
                      </div>
                      <Switch
                        checked={liveBarDock}
                        onCheckedChange={(checked) => {
                          setLiveBarDock(checked);
                          saveLiveBarDock(checked);
                        }}
                      />
                    </div>
                  </div>
                </section>

                {/* 3. Window & Visual Performance */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
                      <span>{t("settingsAppearance.perfTitle")}</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {t("settingsAppearance.perfDesc")}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-background/70 divide-y divide-border/60 overflow-hidden">
                    <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 bg-primary/5">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">{t("settingsAppearance.lowPowerTitle")}</div>
                        <p className="text-[11px] text-muted-foreground">
                          {t("settingsAppearance.lowPowerDesc")}
                        </p>
                      </div>
                      <Switch
                        checked={lowPowerMode}
                        onCheckedChange={(checked) => {
                          setLowPowerMode(checked);
                          applyLowPowerMode(checked);
                          if (checked) {
                            setLiveBarGlass(false);
                            saveLiveBarGlass(false);
                            setNavSolidBackground(true);
                            saveNavSolidBackground(true);
                            setCardGradients(false);
                            applyCardGradients(false, activeUser?.uuid);
                            setVisorAmbientGlow(false);
                            saveVisorAmbientGlow(false);
                            setSlideTransition("none");
                            notifySuccess(
                              t("settingsAppearance.lowPowerEnabledTitle"),
                              t("settingsAppearance.lowPowerEnabledDesc")
                            );
                          } else {
                            setLiveBarGlass(true);
                            saveLiveBarGlass(true);
                            setCardGradients(true);
                            applyCardGradients(true, activeUser?.uuid);
                            setVisorAmbientGlow(true);
                            saveVisorAmbientGlow(true);
                            setSlideTransition("fade");
                            notifySuccess(
                              t("settingsAppearance.lowPowerDisabledTitle"),
                              t("settingsAppearance.lowPowerDisabledDesc")
                            );
                          }
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="text-xs font-medium">{t("settingsAppearance.navSolidTitle")}</div>
                        <p className="text-[11px] text-muted-foreground">
                          {t("settingsAppearance.navSolidDesc")}
                        </p>
                      </div>
                      <Switch
                        checked={navSolidBackground}
                        onCheckedChange={(checked) => {
                          setNavSolidBackground(checked);
                          saveNavSolidBackground(checked);
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="text-xs font-medium">{t("settingsAppearance.cardGradientsTitle")}</div>
                        <p className="text-[11px] text-muted-foreground">
                          {t("settingsAppearance.cardGradientsDesc")}
                        </p>
                      </div>
                      <Switch
                        checked={cardGradients}
                        onCheckedChange={(checked) => {
                          setCardGradients(checked);
                          applyCardGradients(checked, activeUser?.uuid);
                          if (activeUser?.isChurchAccount) {
                            saveChurchDefaultCardGradients(checked);
                          }
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="text-xs font-medium">{t("settingsAppearance.ambientGlowTitle")}</div>
                        <p className="text-[11px] text-muted-foreground">
                          {t("settingsAppearance.ambientGlowDesc")}
                        </p>
                      </div>
                      <Switch
                        checked={visorAmbientGlow}
                        onCheckedChange={(checked) => {
                          setVisorAmbientGlow(checked);
                          saveVisorAmbientGlow(checked);
                        }}
                      />
                    </div>
                  </div>
                </section>

                {/* 4. Slide Transitions (External Visor) */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <Monitor className="h-3.5 w-3.5 text-primary" />
                      <span>{t("settingsAppearance.transitionsTitle")}</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {t("settingsAppearance.transitionsDesc")}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {SLIDE_TRANSITION_OPTIONS.map((opt) => {
                      const active = slideTransition === opt.id;
                      const label = t(opt.labelKey);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setSlideTransition(opt.id);
                            notifySuccess(
                              t("settingsAppearance.transitionUpdatedTitle"),
                              t("settingsAppearance.transitionModeDesc", { name: label })
                            );
                          }}
                          className={`rounded-xl px-3 py-2.5 text-left border transition-all ${
                            active
                              ? "border-primary bg-primary/10 ring-2 ring-primary/20 shadow-sm"
                              : "border-border/80 bg-background/80 hover:bg-accent/50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-foreground">{label}</span>
                            {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                          </div>
                          <p className="text-[10.5px] text-muted-foreground mt-0.5 leading-snug">
                            {t(opt.descriptionKey)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            </div>
          )}

          {activeSection === "shortcuts" && (
            <div className="surface-card h-full flex flex-col">
              <div className="surface-card-header">
                <div className="flex items-center gap-2.5">
                  <Keyboard className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-bold">{t("settings.shortcuts")}</h2>
                  <Badge variant="outline">{t("settingsShortcuts.perUserBadge")}</Badge>
                </div>
                <Button
                  size="sm"
                  variant="outlinePrimary"
                  disabled={savingShortcuts}
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: t("settingsShortcuts.resetConfirmTitle"),
                      description: t("settingsShortcuts.resetConfirmDesc"),
                      confirmLabel: t("settingsShortcuts.resetConfirmBtn"),
                    });
                    if (!ok) return;
                    setSavingShortcuts(true);
                    try {
                      await resetShortcutsToDefaults();
                      setDraftShortcuts({ ...DEFAULT_SHORTCUTS });
                      notifySuccess(
                        t("settingsShortcuts.resetSuccessTitle"),
                        t("settingsShortcuts.resetSuccessDesc")
                      );
                    } catch (err) {
                      showErrorDialog(t("settingsShortcuts.resetError"), err);
                    } finally {
                      setSavingShortcuts(false);
                    }
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> {t("settingsShortcuts.resetDefaultsBtn")}
                </Button>
              </div>

              <div className="p-5 space-y-5 text-xs flex-1 min-h-0 overflow-y-auto">
                <div className="rounded-xl border border-border/70 bg-muted/20 px-4 py-3 text-muted-foreground leading-relaxed">
                  {t("settingsShortcuts.instructionsPrefix")}
                  <ShortcutKbd combo="B" className="mx-0.5 align-middle" />
                  {t("settingsShortcuts.instructionsOr")}
                  <ShortcutKbd combo="Mod+K" className="mx-0.5 align-middle" />
                  {t("settingsShortcuts.instructionsSuffix")}
                </div>

                {(["navigation", "live"] as const).map((category) => {
                  const categoryActions = SHORTCUT_ACTIONS.filter((a) => a.category === category);
                  const categoryLabel =
                    category === "navigation"
                      ? t("shortcuts.catNavigation")
                      : t("shortcuts.catLive");
                  return (
                    <section
                      key={category}
                      className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold flex items-center gap-2">
                          <Keyboard className="h-3.5 w-3.5 text-primary" />
                          <span>{categoryLabel}</span>
                        </h3>
                        <span className="rounded-full bg-background/80 border border-border/70 px-2 py-0.5 text-[10.5px] text-muted-foreground tabular-nums">
                          {categoryActions.length}
                        </span>
                      </div>
                      <div className="rounded-xl border border-border/70 bg-background/70 divide-y divide-border/60 overflow-hidden">
                        {categoryActions.map((action) => {
                          const isRecordingThis = recordingAction === action.id;
                          const combo = draftShortcuts[action.id];
                          const conflict = SHORTCUT_ACTIONS.find(
                            (other) =>
                              other.id !== action.id &&
                              draftShortcuts[other.id]?.toLowerCase() === combo?.toLowerCase()
                          );
                          return (
                            <div
                              key={action.id}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-4 hover:bg-accent/30 transition-colors"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-xs">{t(action.labelKey)}</div>
                                <div className="text-[11px] text-muted-foreground">
                                  {t(action.descriptionKey)}
                                </div>
                                {conflict && (
                                  <div className="text-[10.5px] text-amber-600 dark:text-amber-400 mt-0.5">
                                    {t("settingsShortcuts.duplicateWith", {
                                      label: t(conflict.labelKey),
                                    })}
                                  </div>
                                )}
                                {!conflict && isBareNavigationCombo(combo) && (
                                  <div className="text-[10.5px] text-muted-foreground mt-0.5">
                                    {t("settingsShortcuts.bareNavKeyHint")}
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setRecordingAction(isRecordingThis ? null : action.id)
                                }
                                className={`h-8 min-w-[116px] px-3 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-all shrink-0 ${
                                  isRecordingThis
                                    ? "border-primary bg-primary/15 text-primary ring-2 ring-primary/30 animate-pulse"
                                    : "border-input bg-background hover:bg-accent/60"
                                }`}
                                title={t("settingsShortcuts.recordTitle")}
                              >
                                {isRecordingThis ? (
                                  <span>{t("settingsShortcuts.pressKey")}</span>
                                ) : (
                                  <ShortcutKbd combo={combo} />
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>

              <div className="surface-card-footer">
                <Button
                  size="sm"
                  disabled={savingShortcuts}
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: t("settingsShortcuts.saveConfirmTitle"),
                      description: t("settingsShortcuts.saveConfirmDesc"),
                      confirmLabel: t("settingsShortcuts.saveBtn"),
                    });
                    if (!ok) return;
                    setSavingShortcuts(true);
                    try {
                      await saveShortcuts(draftShortcuts);
                      notifySuccess(
                        t("settingsShortcuts.saveSuccessTitle"),
                        t("settingsShortcuts.saveSuccessDesc")
                      );
                    } catch (err) {
                      showErrorDialog(t("settingsShortcuts.saveError"), err);
                    } finally {
                      setSavingShortcuts(false);
                    }
                  }}
                >
                  {savingShortcuts ? t("common.saving") : t("settingsShortcuts.saveBtn")}
                </Button>
              </div>
            </div>
          )}

          {activeSection === "monitors" && (
            <div className="surface-card h-full flex flex-col">
              <div className="surface-card-header">
                <div className="flex items-center gap-2.5">
                  <Monitor className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-bold">{t("settingsMonitors.title")}</h2>
                </div>
                <Badge variant="outline">
                  {monitors.length === 1
                    ? t("settingsMonitors.screenSingular", { count: monitors.length })
                    : t("settingsMonitors.screenPlural", { count: monitors.length })}
                </Badge>
              </div>
              <div className="p-5 space-y-5 text-xs flex-1 min-h-0 overflow-y-auto">
                {/* 1. Projection Displays */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3.5">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <Monitor className="h-3.5 w-3.5 text-primary" />
                      <span>{t("settingsMonitors.displaysTitle")}</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {t("settingsMonitors.displaysDesc")}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="rounded-xl border border-border/70 bg-background/70 p-3.5 space-y-2">
                      <Label className="text-xs font-semibold">
                        {t("settingsMonitors.externalMonitorLabel")}
                      </Label>
                      <Select
                        value={preferences.projectorMonitor ?? "__auto__"}
                        onValueChange={async (val) => {
                          const next = {
                            ...preferences,
                            projectorMonitor: val === "__auto__" ? null : val,
                          };
                          setPreferences(next);
                          await api.savePreferences(next, false);
                          notifySuccess(
                            t("settingsMonitors.monitorUpdatedTitle"),
                            t("settingsMonitors.externalMonitorSaved")
                          );
                        }}
                      >
                        <SelectTrigger className="h-9 bg-background">
                          <SelectValue placeholder={t("settingsMonitors.autoSecondary")} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__auto__">
                            {t("settingsMonitors.autoSecondary")}
                          </SelectItem>
                          {monitors.map((m) => (
                            <SelectItem key={m.name} value={m.name}>
                              {m.name} ({m.width}×{m.height})
                              {m.isPrimary ? t("settingsMonitors.primaryTag") : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="rounded-xl border border-border/70 bg-background/70 p-3.5 space-y-2">
                      <Label className="text-xs font-semibold">
                        {t("settingsMonitors.stageMonitorLabel")}
                      </Label>
                      <Select
                        value={preferences.stageMonitor ?? "__auto__"}
                        onValueChange={async (val) => {
                          const next = {
                            ...preferences,
                            stageMonitor: val === "__auto__" ? null : val,
                          };
                          setPreferences(next);
                          await api.savePreferences(next, false);
                          notifySuccess(
                            t("settingsMonitors.monitorUpdatedTitle"),
                            t("settingsMonitors.stageMonitorSaved")
                          );
                        }}
                      >
                        <SelectTrigger className="h-9 bg-background">
                          <SelectValue placeholder={t("settingsMonitors.autoLabel")} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__auto__">{t("settingsMonitors.autoLabel")}</SelectItem>
                          {monitors.map((m) => (
                            <SelectItem key={m.name} value={m.name}>
                              {m.name} ({m.width}×{m.height})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </section>

                {/* 2. Session Security */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3.5">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <Shield className="h-3.5 w-3.5 text-primary" />
                      <span>{t("settingsMonitors.sessionSecurityTitle")}</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {t("settingsMonitors.sessionSecurityDesc")}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-background/70 px-3.5 py-3 flex items-center justify-between gap-4 flex-wrap">
                    <div className="min-w-0">
                      <div className="text-xs font-medium">{t("settingsMonitors.autoLockLabel")}</div>
                      <p className="text-[11px] text-muted-foreground">
                        {t("settingsMonitors.autoLockDesc")}
                      </p>
                    </div>
                    <Input
                      leftIcon={<Clock />}
                      type="number"
                      min={0}
                      max={240}
                      groupClassName="w-32"
                      value={preferences.autoLockMinutes}
                      onChange={async (e) => {
                        const next = { ...preferences, autoLockMinutes: Math.max(0, Number(e.target.value)) };
                        setPreferences(next);
                        await api.savePreferences(next, false);
                      }}
                    />
                  </div>
                </section>

                {/* 3. Church Default Preferences (Admin only) */}
                {isAdmin && (
                  <section className="rounded-xl border border-border/70 bg-muted/20 p-4">
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <h3 className="text-xs font-semibold flex items-center gap-2">
                          <Church className="h-3.5 w-3.5 text-primary" />
                          <span>{t("settingsMonitors.churchDefaultsTitle")}</span>
                        </h3>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {t("settingsMonitors.churchDefaultsDesc")}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        onClick={async () => {
                          const ok = await confirmAction({
                            title: t("settingsMonitors.saveDefaultsConfirmTitle"),
                            description: t("settingsMonitors.saveDefaultsConfirmDesc"),
                            confirmLabel: t("common.save"),
                          });
                          if (!ok) return;
                          await api.savePreferences(preferences, true);
                          saveChurchDefaultAccentPalette(accentPalette);
                          saveChurchDefaultCardGradients(cardGradients);
                          notifySuccess(
                            t("settingsMonitors.defaultsSavedTitle"),
                            t("settingsMonitors.defaultsSavedDesc")
                          );
                        }}
                      >
                        {t("settingsMonitors.saveAsDefaultBtn")}
                      </Button>
                    </div>
                  </section>
                )}
              </div>
            </div>
          )}

          {activeSection === "media" && (
            <div className="surface-card h-full flex flex-col">
              <div className="surface-card-header">
                <div className="flex items-center gap-2.5">
                  <HardDrive className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-bold">{t("settingsMedia.title")}</h2>
                  <Badge variant="outline">
                    {t("settingsMedia.usedBadge", { size: formatBytes(mediaUsage[1]) })}
                  </Badge>
                </div>
                <Button
                  size="sm"
                  variant="outlinePrimary"
                  onClick={async () => {
                    try {
                      await api.openMediaLibraryFolder();
                    } catch (err) {
                      showErrorDialog(t("settingsMedia.openFolderError"), err);
                    }
                  }}
                >
                  <FolderOpen className="h-3.5 w-3.5" />{" "}
                  {/Mac/i.test(navigator.userAgent)
                    ? t("settingsMedia.openInFinder")
                    : /Win/i.test(navigator.userAgent)
                      ? t("settingsMedia.openInExplorer")
                      : t("settingsMedia.openFolder")}
                </Button>
              </div>
              <div className="p-5 space-y-5 text-xs flex-1 min-h-0 overflow-y-auto">
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <FolderOpen className="h-3.5 w-3.5 text-primary" />
                      <span>{t("settingsMedia.dirTitle")}</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {t("settingsMedia.dirDescPrefix")} <code>audio/</code>{" "}
                      {t("settingsMedia.dirDescAnd")} <code>video/</code>.
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-background/70 px-3.5 py-3 font-mono text-xs break-all">
                    {mediaUsage[0] || t("settingsMedia.defaultDirFallback")}
                  </div>
                </section>

                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <HardDrive className="h-3.5 w-3.5 text-primary" />
                      <span>{t("settingsMedia.offlineFormatsTitle")}</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {t("settingsMedia.offlineFormatsDesc")}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-border/70 bg-background/70 p-3.5 space-y-1">
                      <div className="font-semibold text-xs">{t("settingsMedia.videoFormatTitle")}</div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        {t("settingsMedia.videoFormatDesc")}
                      </p>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-background/70 p-3.5 space-y-1">
                      <div className="font-semibold text-xs">{t("settingsMedia.audioFormatTitle")}</div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        {t("settingsMedia.audioFormatDesc")}
                      </p>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          )}

          {activeSection === "church" && isAdmin && (
            <div className="surface-card h-full flex flex-col">
              <div className="surface-card-header">
                <div className="flex items-center gap-2.5">
                  <Church className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-bold">{t("settings.church")}</h2>
                </div>
                <Badge variant="secondary">{t("settingsExtra.adminBadge")}</Badge>
              </div>

              <div className="p-5 space-y-5 text-xs flex-1 min-h-0 overflow-y-auto">
                {/* 1. Church Identity */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h3 className="text-xs font-semibold flex items-center gap-2">
                        <Building2 className="h-3.5 w-3.5 text-primary" />
                        <span>{t("settingsChurch.infoTitle")}</span>
                      </h3>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {t("settingsChurch.infoDesc")}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: t("settingsChurch.saveInfoConfirmTitle"),
                          description: t("settingsChurch.saveInfoConfirmDesc", {
                            name: churchName,
                          }),
                          confirmLabel: t("common.save"),
                        });
                        if (!ok) return;
                        try {
                          const updated = await api.updateChurchConfig(
                            churchName,
                            churchAddress || undefined,
                            churchPastor || undefined,
                            churchCcli || undefined
                          );
                          setChurch(updated);
                          notifySuccess(
                            t("settingsChurch.churchUpdatedTitle"),
                            t("settingsChurch.churchUpdatedDesc")
                          );
                        } catch (err) {
                          showErrorDialog(t("settingsChurch.saveInfoError"), err);
                        }
                      }}
                    >
                      {t("settingsChurch.saveInfoBtn")}
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <label className="space-y-1.5">
                      <span className="font-medium">{t("settingsChurch.nameLabel")}</span>
                      <Input leftIcon={<Church />} maxLength={100} value={churchName} onChange={(e) => setChurchName(e.target.value)} />
                    </label>
                    <label className="space-y-1.5">
                      <span className="font-medium">{t("settingsChurch.pastorLabel")}</span>
                      <Input
                        leftIcon={<Users />}
                        maxLength={100}
                        value={churchPastor}
                        onChange={(e) => setChurchPastor(e.target.value)}
                        placeholder={t("settingsChurch.pastorPlaceholder")}
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className="font-medium">{t("settingsChurch.addressLabel")}</span>
                      <Input leftIcon={<MapPin />} maxLength={200} value={churchAddress} onChange={(e) => setChurchAddress(e.target.value)} />
                    </label>
                    <label className="space-y-1.5">
                      <span className="font-medium">{t("settingsChurch.ccliLabel")}</span>
                      <Input leftIcon={<Hash />} maxLength={32} value={churchCcli} onChange={(e) => setChurchCcli(e.target.value)} />
                    </label>
                  </div>
                </section>

                {/* 2. Church Logo */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <Upload className="h-3.5 w-3.5 text-primary" />
                      <span>{t("settingsChurch.logoTitle")}</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {t("settingsChurch.logoDesc")}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-background/70 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {screensaverLogo?.dataUrl ? (
                          <img
                            src={screensaverLogo.dataUrl}
                            alt={t("settingsChurch.logoAlt")}
                            className="h-12 w-12 rounded-lg border border-border bg-slate-950 object-contain p-1 shrink-0"
                          />
                        ) : (
                          <div className="h-12 w-12 rounded-lg border border-dashed border-border flex items-center justify-center text-[10px] text-muted-foreground shrink-0">
                            {t("settingsChurch.logoPlaceholder")}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-xs">
                            {screensaverLogo?.dataUrl
                              ? t("settingsChurch.logoLoaded")
                              : t("settingsChurch.logoEmpty")}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {t("settingsChurch.logoHint")}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <label className="inline-flex">
                          <input
                            type="file"
                            accept="image/png,image/webp,image/jpeg,image/svg+xml"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = "";
                              if (!file) return;
                              if (file.size > 2 * 1024 * 1024) {
                                showErrorDialog(
                                  t("settingsChurch.logoTooBigTitle"),
                                  t("settingsChurch.logoTooBigDesc")
                                );
                                return;
                              }
                              const reader = new FileReader();
                              reader.onload = () => {
                                if (typeof reader.result !== "string") return;
                                const dataUrl = reader.result;
                                const img = new Image();
                                img.onload = () => {
                                  if (img.naturalWidth > 300 || img.naturalHeight > 300) {
                                    showErrorDialog(
                                      t("settingsChurch.logoDimsTitle"),
                                      t("settingsChurch.logoDimsDesc", {
                                        width: img.naturalWidth,
                                        height: img.naturalHeight,
                                      })
                                    );
                                    return;
                                  }
                                  setScreensaverLogo({
                                    dataUrl,
                                    position: screensaverLogo?.position ?? "center",
                                    visibility: screensaverLogo?.visibility ?? "screensaver",
                                    slideCounterPosition:
                                      screensaverLogo?.slideCounterPosition ?? "auto",
                                    size: screensaverLogo?.size ?? 100,
                                  });
                                  notifySuccess(
                                    t("settingsChurch.logoUpdatedTitle"),
                                    t("settingsChurch.logoUpdatedDesc")
                                  );
                                };
                                img.onerror = () => {
                                  showErrorDialog(
                                    t("settingsChurch.logoInvalidTitle"),
                                    t("settingsChurch.logoInvalidDesc")
                                  );
                                };
                                img.src = dataUrl;
                              };
                              reader.readAsDataURL(file);
                            }}
                          />
                          <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-primary/50 text-primary hover:bg-primary/10 text-xs font-medium cursor-pointer transition-colors">
                            <Upload className="h-3.5 w-3.5" />
                            {screensaverLogo?.dataUrl
                              ? t("settingsChurch.changeLogoBtn")
                              : t("settingsChurch.uploadLogoBtn")}
                          </span>
                        </label>
                        {screensaverLogo?.dataUrl && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 text-xs text-destructive hover:text-destructive"
                            onClick={() => {
                              setScreensaverLogo(null);
                              notifySuccess(
                                t("settingsChurch.logoRemovedTitle"),
                                t("settingsChurch.logoRemovedDesc")
                              );
                            }}
                          >
                            {t("settingsChurch.removeLogoBtn")}
                          </Button>
                        )}
                      </div>
                    </div>

                    {screensaverLogo?.dataUrl && (() => {
                      const activeVisibility = screensaverLogo.visibility ?? "screensaver";
                      const activeCounterPos = screensaverLogo.slideCounterPosition ?? "auto";
                      const logoCornerInLive =
                        activeVisibility === "always" &&
                        (screensaverLogo.position === "top-left" ||
                          screensaverLogo.position === "top-right" ||
                          screensaverLogo.position === "bottom-left" ||
                          screensaverLogo.position === "bottom-right")
                          ? screensaverLogo.position
                          : null;

                      return (
                        <div className="pt-3 border-t border-border/60 space-y-2.5">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <label className="space-y-1">
                              <span className="text-[11px] font-medium text-muted-foreground block">
                                {t("settingsChurch.logoPositionLabel")}
                              </span>
                              <select
                                className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                                value={screensaverLogo.position}
                                onChange={(e) => {
                                  const nextPos = e.target.value as
                                    | "none"
                                    | "center"
                                    | "top-left"
                                    | "top-right"
                                    | "bottom-left"
                                    | "bottom-right";
                                  const conflictsCounter =
                                    activeVisibility === "always" &&
                                    activeCounterPos !== "auto" &&
                                    activeCounterPos === nextPos;
                                  setScreensaverLogo({
                                    ...screensaverLogo,
                                    position: nextPos,
                                    slideCounterPosition: conflictsCounter
                                      ? "auto"
                                      : activeCounterPos,
                                  });
                                }}
                              >
                                <option value="none">{t("settingsChurch.logoPosNone")}</option>
                                <option value="center">{t("settingsChurch.logoPosCenter")}</option>
                                <option value="top-left">{t("settingsChurch.logoPosTopLeft")}</option>
                                <option value="top-right">{t("settingsChurch.logoPosTopRight")}</option>
                                <option value="bottom-left">{t("settingsChurch.logoPosBottomLeft")}</option>
                                <option value="bottom-right">{t("settingsChurch.logoPosBottomRight")}</option>
                              </select>
                            </label>

                            <label className="space-y-1">
                              <span className="text-[11px] font-medium text-muted-foreground block">
                                {t("settingsChurch.logoVisibilityLabel")}
                              </span>
                              <select
                                className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs disabled:opacity-50"
                                disabled={screensaverLogo.position === "none"}
                                value={activeVisibility}
                                onChange={(e) => {
                                  const nextVis = e.target.value as "screensaver" | "always";
                                  const conflictsCounter =
                                    nextVis === "always" &&
                                    activeCounterPos !== "auto" &&
                                    activeCounterPos === screensaverLogo.position;
                                  setScreensaverLogo({
                                    ...screensaverLogo,
                                    visibility: nextVis,
                                    slideCounterPosition: conflictsCounter
                                      ? "auto"
                                      : activeCounterPos,
                                  });
                                }}
                              >
                                <option value="screensaver">
                                  {t("settingsChurch.logoVisScreensaver")}
                                </option>
                                <option value="always">
                                  {t("settingsChurch.logoVisAlways")}
                                </option>
                              </select>
                            </label>

                            <label className="space-y-1">
                              <span className="text-[11px] font-medium text-muted-foreground block">
                                {t("settingsChurch.slideCounterPosLabel")}
                              </span>
                              <select
                                className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs"
                                value={activeCounterPos}
                                onChange={(e) =>
                                  setScreensaverLogo({
                                    ...screensaverLogo,
                                    slideCounterPosition: e.target.value as
                                      | "auto"
                                      | "top-right"
                                      | "top-left"
                                      | "bottom-right"
                                      | "bottom-left",
                                  })
                                }
                              >
                                <option value="auto">
                                  {t("settingsChurch.slideCounterPosAuto")}
                                </option>
                                <option
                                  value="top-right"
                                  disabled={logoCornerInLive === "top-right"}
                                >
                                  {t("settingsChurch.slideCounterPosTopRight")}
                                  {logoCornerInLive === "top-right"
                                    ? ` ${t("settingsChurch.slideCounterPosLogoTag")}`
                                    : ""}
                                </option>
                                <option
                                  value="top-left"
                                  disabled={logoCornerInLive === "top-left"}
                                >
                                  {t("settingsChurch.slideCounterPosTopLeft")}
                                  {logoCornerInLive === "top-left"
                                    ? ` ${t("settingsChurch.slideCounterPosLogoTag")}`
                                    : ""}
                                </option>
                                <option
                                  value="bottom-right"
                                  disabled={logoCornerInLive === "bottom-right"}
                                >
                                  {t("settingsChurch.slideCounterPosBottomRight")}
                                  {logoCornerInLive === "bottom-right"
                                    ? ` ${t("settingsChurch.slideCounterPosLogoTag")}`
                                    : ""}
                                </option>
                                <option
                                  value="bottom-left"
                                  disabled={logoCornerInLive === "bottom-left"}
                                >
                                  {t("settingsChurch.slideCounterPosBottomLeft")}
                                  {logoCornerInLive === "bottom-left"
                                    ? ` ${t("settingsChurch.slideCounterPosLogoTag")}`
                                    : ""}
                                </option>
                              </select>
                            </label>
                          </div>

                          {screensaverLogo.position !== "none" && (
                            <div className="space-y-1.5 rounded-lg border border-border/70 bg-background/60 px-3 py-2">
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-medium text-muted-foreground">
                                  {t("settingsChurch.logoSizeLabel")}
                                </span>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono tabular-nums text-foreground">
                                    {screensaverLogo.size ?? 100}%
                                  </span>
                                  {(screensaverLogo.size ?? 100) !== 100 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setScreensaverLogo({
                                          ...screensaverLogo,
                                          size: 100,
                                        })
                                      }
                                      className="text-[10.5px] text-primary hover:underline"
                                    >
                                      {t("common.reset")}
                                    </button>
                                  )}
                                </div>
                              </div>
                              <Slider
                                min={40}
                                max={200}
                                step={5}
                                value={[screensaverLogo.size ?? 100]}
                                onValueChange={([val]) =>
                                  setScreensaverLogo({
                                    ...screensaverLogo,
                                    size: val,
                                  })
                                }
                                aria-label={t("settingsChurch.logoSizeLabel")}
                              />
                            </div>
                          )}

                          <p className="text-[11px] text-muted-foreground">
                            {t("settingsChurch.logoCollisionHint")}
                          </p>
                        </div>
                      );
                    })()}
                  </div>
                </section>

                {/* 3. Shared Church Account Password */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3.5">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <Lock className="h-3.5 w-3.5 text-primary" />
                      <span>{t("settingsChurch.sharedPwTitle")}</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {t("settingsChurch.sharedPwDesc")}
                    </p>
                  </div>
                  <form
                    className="rounded-xl border border-border/70 bg-background/70 p-3.5 space-y-3"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!churchAdminPassInput) {
                        showErrorDialog(
                          t("settingsChurch.verifyRequiredTitle"),
                          t("settingsChurch.verifyRequiredDesc")
                        );
                        return;
                      }
                      const trimmed = churchPassInput.trim();
                      const hasNew = Boolean(trimmed);
                      if (hasNew && isPasswordPolicyBlocked(trimmed, requireStrongPassword)) {
                        showErrorDialog(
                          t("settingsChurch.weakPwTitle"),
                          t("settingsChurch.weakPwDesc")
                        );
                        return;
                      }
                      if (hasNew && trimmed !== churchPassConfirm.trim()) {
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
                        await api.setChurchAccountPassword(churchAdminPassInput, trimmed || null);
                        setChurchAdminPassInput("");
                        setChurchPassInput("");
                        setChurchPassConfirm("");
                        notifySuccess(
                          t("settingsChurch.sharedPwUpdatedTitle"),
                          t("settingsChurch.sharedPwUpdatedDesc")
                        );
                        await reloadAll();
                      } catch (err) {
                        showErrorDialog(t("settingsChurch.sharedPwUpdateError"), err);
                      }
                    }}
                  >
                    <div className="space-y-1 max-w-sm">
                      <label className="text-xs font-medium">{t("settingsChurch.adminPassLabel")}</label>
                      <Input
                        leftIcon={<ShieldCheck />}
                        type="password"
                        value={churchAdminPassInput}
                        onChange={(e) => setChurchAdminPassInput(e.target.value)}
                        placeholder={t("settingsChurch.adminPassPlaceholder")}
                        required
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
                      <div className="space-y-1">
                        <label className="text-xs font-medium">{t("settingsChurch.newPassOptionalLabel")}</label>
                        <Input
                          leftIcon={<Lock />}
                          type="password"
                          value={churchPassInput}
                          onChange={(e) => setChurchPassInput(e.target.value)}
                          placeholder={t("settingsChurch.newPassPlaceholder")}
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium">{t("settingsChurch.confirmPassLabel")}</label>
                        <Input
                          leftIcon={<KeyRound />}
                          type="password"
                          value={churchPassConfirm}
                          onChange={(e) => setChurchPassConfirm(e.target.value)}
                          rightAddon={
                            <Button
                              type="submit"
                              size="sm"
                              className="h-full rounded-none shrink-0 px-4"
                              disabled={
                                !churchAdminPassInput ||
                                (churchPassInput.trim().length > 0 &&
                                  (isPasswordPolicyBlocked(
                                    churchPassInput.trim(),
                                    requireStrongPassword
                                  ) ||
                                    churchPassInput.trim() !== churchPassConfirm.trim())) ||
                                (churchPassInput.trim().length === 0 && churchPassConfirm.trim().length > 0)
                              }
                            >
                              {t("settingsChurch.applyBtn")}
                            </Button>
                          }
                        />
                      </div>
                    </div>
                    <PasswordStrengthMeter
                      password={churchPassInput}
                      requireStrong={requireStrongPassword}
                    />
                    {churchPassInput.length > 0 &&
                      churchPassConfirm.length > 0 &&
                      churchPassInput !== churchPassConfirm && (
                        <p className="text-[11px] text-destructive">{t("auth.passwordsMismatch")}</p>
                      )}
                  </form>
                </section>

                {/* 4. Secret Recovery Code */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4">
                  <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <h3 className="text-xs font-semibold flex items-center gap-2">
                        <KeyRound className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span>{t("settingsChurch.recoveryTitle")}</span>
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        {t("settingsChurch.recoveryDesc")}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={openRegenRecoveryModal}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      {t("settingsChurch.regenBtn")}
                    </Button>
                  </div>
                </section>
              </div>
            </div>
          )}

          {activeSection === "people" && isAdmin && (
            <PeopleSectionPanel onPeopleChanged={reloadAll} />
          )}

          {activeSection === "users" && isAdmin && (
            <div className="surface-card h-full flex flex-col">
              <div className="surface-card-header">
                <div className="flex items-center gap-2.5">
                  <Users className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-bold">{t("settings.users")}</h2>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
                    {users.length}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="outlinePrimary"
                  onClick={() => {
                    const firstPerson = people[0];
                    setNewUsername("");
                    setNewDisplay(firstPerson ? formatPersonDisplay(firstPerson) : "");
                    setNewPassword("");
                    setNewPasswordConfirm("");
                    setNewRole("Editor");
                    setNewUserPersonMode(people.length > 0 ? "existing" : "new");
                    setNewUserPersonUuid(firstPerson?.uuid ?? "");
                    setNewUserPersonRef("hno");
                    setNewUserPersonFirst("");
                    setNewUserPersonLast("");
                    setNewUserPersonMother("");
                    setNewUserPersonNotes("");
                    setNewUserPersonRoleIds([]);
                    setNewUserUsePersonName(true);
                    setCreateUserOpen(true);
                  }}
                >
                  <UserPlus className="h-3.5 w-3.5" /> {t("settingsUsers.newUserBtn")}
                </Button>
              </div>

              <div className="p-5 flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
                <p className="text-[11.5px] text-muted-foreground shrink-0">
                  {t("settingsUsers.accountsDesc")}
                </p>

                <div className="rounded-xl border border-border/70 bg-background/70 flex-1 min-h-0 flex flex-col overflow-hidden">
                    <div className="surface-table-header grid grid-cols-[1fr_130px_110px_120px_64px]">
                      <div>{t("settingsUsers.colUser")}</div>
                      <div>{t("settingsUsers.colRole")}</div>
                      <div className="text-center">{t("settingsUsers.colStatus")}</div>
                      <div className="text-center">{t("settingsUsers.colAccess")}</div>
                      <div className="text-right">{t("settingsUsers.colActions")}</div>
                    </div>
                    <div className="divide-y divide-border/60 text-xs flex-1 min-h-0 overflow-y-auto">
                      {users
                        .slice((usersPage - 1) * usersPageSize, usersPage * usersPageSize)
                        .map((u) => {
                        const initials = (u.displayName || u.username || "?")
                          .trim()
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((w) => w[0]?.toUpperCase() ?? "")
                          .join("");
                        return (
                          <div
                            key={u.uuid}
                            className="px-4 py-3 grid grid-cols-[1fr_130px_110px_120px_64px] items-center gap-2 hover:bg-accent/40 transition-colors"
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
                            <div>
                              <Badge variant={u.role === "Administrator" ? "default" : "secondary"}>
                                {u.role === "Administrator"
                                  ? t("auth.roleAdmin")
                                  : u.role === "Editor"
                                    ? t("auth.roleEditor")
                                    : t("auth.roleViewer")}
                              </Badge>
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
                            <div className="flex justify-end">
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
                                onClick={() => {
                                  const linkedPerson = u.personUuid
                                    ? people.find((p) => p.uuid === u.personUuid)
                                    : null;
                                  const linkedFullName = linkedPerson
                                    ? formatPersonDisplay(linkedPerson)
                                    : "";
                                  setEditingUser(u);
                                  setEditUserDisplay(u.displayName);
                                  setEditUserRole(u.role);
                                  setEditUserActive(u.active);
                                  setEditUserPersonUuid(u.personUuid ?? "");
                                  setEditUserUsePersonName(
                                    Boolean(linkedFullName) &&
                                      u.displayName.trim() === linkedFullName
                                  );
                                  setEditUserCurrentPassword("");
                                  setEditUserPassword("");
                                  setEditUserPasswordConfirm("");
                                }}
                              >
                                {u.isChurchAccount ? (
                                  <KeyRound className="h-3.5 w-3.5" />
                                ) : (
                                  <SquarePen className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="border-t border-border/60 bg-muted/15">
                      <TablePagination
                        totalItems={users.length}
                        page={usersPage}
                        pageSize={usersPageSize}
                        onPageChange={setUsersPage}
                        onPageSizeChange={setUsersPageSize}
                        pageSizeOptions={[5, 10, 20, 50]}
                      />
                    </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === "parameters" && isAdmin && (
            <div className="surface-card h-full flex flex-col">
              <div className="surface-card-header">
                <div className="flex items-center gap-2.5 min-w-0">
                  <SlidersHorizontal className="h-4 w-4 text-primary shrink-0" />
                  <h2 className="text-sm font-bold truncate">{t("settingsParams.title")}</h2>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
                    {systemParams.length}
                  </span>
                  <Badge variant="secondary">{t("settingsExtra.adminOnly")}</Badge>
                </div>
                <Button
                  size="sm"
                  variant="outlinePrimary"
                  disabled={savingParams}
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: t("settingsParams.resetConfirmTitle"),
                      description: t("settingsParams.resetConfirmDesc"),
                      confirmLabel: t("settingsParams.resetConfirmBtn"),
                      variant: "destructive",
                    });
                    if (!ok) return;
                    setSavingParams(true);
                    try {
                      const reset = await api.resetSystemParameters();
                      setSystemParams(reset);
                      const nextDrafts: Record<string, string> = {};
                      for (const p of reset) nextDrafts[p.key] = p.value;
                      setParamDrafts(nextDrafts);
                      window.dispatchEvent(new Event("himnario:system-params-updated"));
                      notifySuccess(
                        t("settingsParams.resetSuccessTitle"),
                        t("settingsParams.resetSuccessDesc")
                      );
                    } catch (err) {
                      showErrorDialog(t("settingsParams.resetError"), err);
                    } finally {
                      setSavingParams(false);
                    }
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> {t("settingsParams.resetBtn")}
                </Button>
              </div>

              <div className="p-5 space-y-4 text-xs flex-1 min-h-0 overflow-y-auto">
                <section className="rounded-xl border border-border/70 bg-muted/20 px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
                  <p className="text-[11px] text-muted-foreground max-w-lg leading-relaxed">
                    {t("settingsParams.introDesc")}
                  </p>
                  <Input
                    data-global-search="true"
                    leftIcon={<Search />}
                    rightAddon={
                      <InputGroupAddon align="inline-end">
                        <ShortcutKbd combo={shortcuts.focus_search} />
                      </InputGroupAddon>
                    }
                    groupClassName="w-64 rounded-full bg-background"
                    value={paramSearch}
                    onChange={(e) => setParamSearch(e.target.value)}
                    placeholder={t("settingsParams.filterPlaceholder")}
                  />
                </section>

                {(() => {
                  const q = paramSearch.trim().toLowerCase();
                  const filtered = q
                    ? systemParams.filter(
                        (p) =>
                          p.name.toLowerCase().includes(q) ||
                          p.key.toLowerCase().includes(q) ||
                          p.category.toLowerCase().includes(q) ||
                          p.description.toLowerCase().includes(q)
                      )
                    : systemParams;

                  if (filtered.length === 0) {
                    return (
                      <EmptyState
                        compact
                        icon={<SlidersHorizontal className="h-5 w-5" />}
                        title={t("settingsParams.emptyTitle")}
                        description={t("settingsParams.emptyDesc")}
                      />
                    );
                  }

                  const categories = Array.from(new Set(filtered.map((p) => p.category)));
                  return (
                    <Accordion
                      type="multiple"
                      defaultValue={[]}
                      value={q ? categories : undefined}
                    >
                      {categories.map((category) => {
                        const categoryParams = filtered.filter((p) => p.category === category);
                        return (
                          <AccordionItem key={category} value={category}>
                            <AccordionTrigger>
                              <span>{category}</span>
                              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                                {categoryParams.length}
                              </span>
                            </AccordionTrigger>
                            <AccordionContent className="p-0 space-y-0">
                              <div className="divide-y divide-border/60 bg-background/60">
                                {categoryParams.map((param) => {
                                  const val = paramDrafts[param.key] ?? param.value;
                                  const isModifiedFromDefault = val !== param.defaultValue;
                                  let selectOptions: string[] = [];
                                  if (param.valueType === "select" && param.optionsJson) {
                                    try {
                                      selectOptions = JSON.parse(param.optionsJson) as string[];
                                    } catch {
                                      selectOptions = [];
                                    }
                                  }

                                  return (
                                    <div
                                      key={param.key}
                                      className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-accent/30 transition-colors"
                                    >
                                      <div className="min-w-0 flex-1 space-y-0.5">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="font-semibold text-xs">{param.name}</span>
                                          <code className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground font-mono">
                                            {param.key}
                                          </code>
                                        </div>
                                        <p className="text-[11px] text-muted-foreground leading-snug">
                                          {param.description}
                                        </p>
                                        <div className="flex items-center gap-2 pt-0.5 text-[10.5px] text-muted-foreground">
                                          <span>
                                            {t("settingsParams.defaultValuePrefix")}{" "}
                                            <strong className="font-mono text-foreground/80">
                                              {param.defaultValue}
                                            </strong>
                                          </span>
                                          {isModifiedFromDefault && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setParamDrafts((prev) => ({
                                                  ...prev,
                                                  [param.key]: param.defaultValue,
                                                }))
                                              }
                                              className="text-primary hover:underline inline-flex items-center gap-0.5"
                                            >
                                              <RotateCcw className="h-2.5 w-2.5" />{" "}
                                              {t("settingsParams.restoreSingle")}
                                            </button>
                                          )}
                                        </div>
                                      </div>

                                      <div className="shrink-0 w-44 flex items-center justify-end">
                                        {param.valueType === "boolean" ? (
                                          <Switch
                                            checked={val === "true"}
                                            onCheckedChange={(checked) =>
                                              setParamDrafts((prev) => ({
                                                ...prev,
                                                [param.key]: checked ? "true" : "false",
                                              }))
                                            }
                                            aria-label={param.name}
                                          />
                                        ) : param.valueType === "select" ? (
                                          <Select
                                            value={val}
                                            onValueChange={(next) =>
                                              setParamDrafts((prev) => ({
                                                ...prev,
                                                [param.key]: next,
                                              }))
                                            }
                                          >
                                            <SelectTrigger className="w-44">
                                              <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                              {selectOptions.map((opt) => {
                                                const matchedStyle = LIVE_BAR_STYLES.find(
                                                  (s) => s.id === opt
                                                );
                                                return (
                                                  <SelectItem key={opt} value={opt}>
                                                    {matchedStyle
                                                      ? t(matchedStyle.labelKey)
                                                      : opt}
                                                  </SelectItem>
                                                );
                                              })}
                                            </SelectContent>
                                          </Select>
                                        ) : param.valueType === "number" ? (
                                          <Input
                                            leftIcon={<Hash />}
                                            type="number"
                                            groupClassName="w-32"
                                            value={val}
                                            onChange={(e) =>
                                              setParamDrafts((prev) => ({
                                                ...prev,
                                                [param.key]: e.target.value,
                                              }))
                                            }
                                          />
                                        ) : (
                                          <Input
                                            leftIcon={<SlidersHorizontal />}
                                            groupClassName="w-44"
                                            value={val}
                                            onChange={(e) =>
                                              setParamDrafts((prev) => ({
                                                ...prev,
                                                [param.key]: e.target.value,
                                              }))
                                            }
                                          />
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </AccordionContent>
                          </AccordionItem>
                        );
                      })}
                    </Accordion>
                  );
                })()}
              </div>

              <div className="surface-card-footer">
                <Button
                  size="sm"
                  disabled={savingParams}
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: t("settingsParams.saveConfirmTitle"),
                      description: t("settingsParams.saveConfirmDesc"),
                      confirmLabel: t("settingsParams.saveBtn"),
                    });
                    if (!ok) return;
                    setSavingParams(true);
                    try {
                      const updates = systemParams.map((p) => ({
                        key: p.key,
                        value: (paramDrafts[p.key] ?? p.value).trim() || p.defaultValue,
                      }));
                      const saved = await api.saveSystemParameters(updates);
                      setSystemParams(saved);
                      const nextDrafts: Record<string, string> = {};
                      for (const p of saved) nextDrafts[p.key] = p.value;
                      setParamDrafts(nextDrafts);
                      window.dispatchEvent(new Event("himnario:system-params-updated"));
                      notifySuccess(
                        t("settingsParams.saveSuccessTitle"),
                        t("settingsParams.saveSuccessDesc")
                      );
                    } catch (err) {
                      showErrorDialog(t("settingsParams.saveError"), err);
                    } finally {
                      setSavingParams(false);
                    }
                  }}
                >
                  {savingParams ? t("common.saving") : t("settingsParams.saveBtn")}
                </Button>
              </div>
            </div>
          )}

          {activeSection === "lyrics_apis" && isAdmin && (
            <LyricsApiSourcesPanel
              webSearchEnabled={
                (
                  paramDrafts["busqueda_letras_web_habilitada"] ??
                  systemParams.find((p) => p.key === "busqueda_letras_web_habilitada")?.value ??
                  "true"
                ).toLowerCase() === "true"
              }
              onToggleWebSearchEnabled={async (enabled) => {
                const nextVal = enabled ? "true" : "false";
                try {
                  const updated = await api.saveSystemParameters([
                    { key: "busqueda_letras_web_habilitada", value: nextVal },
                  ]);
                  setSystemParams(updated);
                  setParamDrafts((prev) => ({
                    ...prev,
                    busqueda_letras_web_habilitada: nextVal,
                  }));
                  window.dispatchEvent(new CustomEvent("himnario:system-params-updated"));
                  notifySuccess(
                    enabled
                      ? t("settingsExtra.webSearchEnabledTitle")
                      : t("settingsExtra.webSearchDisabledTitle"),
                    enabled
                      ? t("settingsExtra.webSearchEnabledDesc")
                      : t("settingsExtra.webSearchDisabledDesc")
                  );
                } catch (err) {
                  showErrorDialog(t("settingsExtra.paramUpdateError"), err);
                }
              }}
            />
          )}

          {activeSection === "bibles" && isAdmin && (
            <div className="surface-card h-full flex flex-col">
              <div className="surface-card-header">
                <div className="flex items-center gap-2.5">
                  <BookOpen className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-bold">{t("settings.bibles")}</h2>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
                    {bibles.length}
                  </span>
                </div>
                <Button size="sm" variant="outlinePrimary" onClick={handleOpenImportBibleModal}>
                  <Upload className="h-3.5 w-3.5" /> {t("settingsBibles.importBtn")}
                </Button>
              </div>
              <div className="p-5 flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
                <p className="text-[11.5px] text-muted-foreground shrink-0">
                  {t("settingsBibles.installedDesc")}
                </p>

                <div className="rounded-xl border border-border/70 bg-background/70 flex-1 min-h-0 flex flex-col overflow-hidden">
                    <div className="surface-table-header grid grid-cols-[1fr_130px_110px_88px]">
                      <div>{t("settingsBibles.colVersion")}</div>
                      <div>{t("settingsBibles.colFormat")}</div>
                      <div className="text-center">{t("settingsBibles.colStatus")}</div>
                      <div className="text-right">{t("settingsBibles.colActions")}</div>
                    </div>
                    <div className="divide-y divide-border/60 text-xs flex-1 min-h-0 overflow-y-auto">
                      {bibles.length === 0 ? (
                        <EmptyState
                          compact
                          icon={<BookOpen className="h-5 w-5" />}
                          title={t("settingsBibles.emptyTitle")}
                          description={t("settingsBibles.emptyDesc")}
                        />
                      ) : (
                        bibles
                          .slice((biblesPage - 1) * biblesPageSize, biblesPage * biblesPageSize)
                          .map((b) => (
                          <div key={b.code} className="px-4 py-3 grid grid-cols-[1fr_130px_110px_88px] items-center gap-2 hover:bg-accent/40 transition-colors">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {b.color && (
                                  <span
                                    className="h-2.5 w-2.5 rounded-full border border-black/15 dark:border-white/20 shrink-0"
                                    style={{ backgroundColor: b.color }}
                                    title={b.color}
                                  />
                                )}
                                <span className="font-semibold truncate">
                                  {b.name} <span className="text-muted-foreground">({b.code})</span>
                                </span>
                                {b.isDefault && (
                                  <Badge variant="default" className="text-[10px] shrink-0">
                                    {t("settingsBibles.badgeDefault")}
                                  </Badge>
                                )}
                                <Badge
                                  variant={b.isPublicDomain ? "secondary" : "outline"}
                                  className="text-[10px] shrink-0"
                                >
                                  {b.isPublicDomain
                                    ? t("settingsBibles.badgePublicDomain")
                                    : t("settingsBibles.badgeLicensed")}
                                </Badge>
                              </div>
                              {b.attribution && (
                                <div className="text-[11px] text-muted-foreground truncate">{b.attribution}</div>
                              )}
                              {b.certifiedAt && (
                                <div className="text-[10.5px] text-muted-foreground truncate">
                                  {t("settingsBibles.certifiedAt", {
                                    date: formatLocalDateTime(b.certifiedAt),
                                  })}
                                  {b.certifiedByName
                                    ? t("settingsBibles.certifiedBy", {
                                        name: b.certifiedByName,
                                      })
                                    : ""}
                                </div>
                              )}
                            </div>
                            <div className="text-[11px] text-muted-foreground font-mono">{b.format}</div>
                            <div className="flex justify-center">
                              <Switch
                                checked={b.active}
                                onCheckedChange={async (checked) => {
                                  const ok = await confirmAction({
                                    title: checked
                                      ? t("settingsBibles.activateConfirmTitle", { name: b.name })
                                      : t("settingsBibles.deactivateConfirmTitle", { name: b.name }),
                                    description: checked
                                      ? t("settingsBibles.activateConfirmDesc")
                                      : t("settingsBibles.deactivateConfirmDesc"),
                                    confirmLabel: checked
                                      ? t("settingsBibles.activateBtn")
                                      : t("settingsBibles.deactivateBtn"),
                                  });
                                  if (!ok) return;
                                  await api.setBibleActive(b.code, checked);
                                  notifySuccess(
                                    t("settingsBibles.toggledTitle"),
                                    t("settingsBibles.toggledDesc", {
                                      name: b.name,
                                      status: checked ? t("common.active") : t("common.inactive"),
                                    })
                                  );
                                  await reloadAll();
                                }}
                              />
                            </div>
                            <div className="flex justify-end gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                title={t("settingsBibles.editTooltip")}
                                onClick={() => handleOpenEditBibleModal(b)}
                              >
                                <SquarePen className="h-3.5 w-3.5" />
                              </Button>
                              {b.code !== "RV1909" && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                  title={t("settingsBibles.deleteTooltip")}
                                  onClick={async () => {
                                    const isLicensed =
                                      !b.isPublicDomain || b.licenseType === "licenciada";
                                    if (isLicensed) {
                                      setLicenseBibleDeleteTarget(b);
                                      setLicenseBiblePassword("");
                                      return;
                                    }
                                    const ok = await confirmAction({
                                      title: t("settingsBibles.deleteConfirmTitle", {
                                        name: b.name,
                                      }),
                                      description: t("settingsBibles.deleteConfirmDesc"),
                                      confirmLabel: t("settingsBibles.deleteConfirmBtn"),
                                      variant: "destructive",
                                    });
                                    if (!ok) return;
                                    try {
                                      await api.deleteBible(b.code);
                                      // Close any open Bible readings referencing this deleted version
                                      const { bibleReadings, closeBibleReading } = useAppStore.getState();
                                      for (const r of bibleReadings) {
                                        if (r.bibleCode === b.code) {
                                          closeBibleReading(r.id);
                                        }
                                      }
                                      notifySuccess(
                                        t("settingsBibles.deletedTitle"),
                                        t("settingsBibles.deletedDesc", { name: b.name })
                                      );
                                      await reloadAll();
                                    } catch (err) {
                                      showErrorDialog(t("settingsBibles.deleteError"), err);
                                    }
                                  }}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                    <div className="border-t border-border/60 bg-muted/15">
                      <TablePagination
                        totalItems={bibles.length}
                        page={biblesPage}
                        pageSize={biblesPageSize}
                        onPageChange={setBiblesPage}
                        onPageSizeChange={setBiblesPageSize}
                        pageSizeOptions={[5, 10, 20, 50]}
                      />
                    </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === "backups" && isAdmin && (
            <div className="surface-card h-full flex flex-col">
              <div className="surface-card-header">
                <div className="flex items-center gap-2.5">
                  <Archive className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-bold">{t("settingsBackups.title")}</h2>
                </div>
                <Badge variant="secondary">{t("settingsBackups.portabilityBadge")}</Badge>
              </div>
              <div className="p-5 space-y-5 text-xs flex-1 min-h-0 overflow-y-auto">
                {/* 1. Backup & Migration */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3.5">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <Archive className="h-3.5 w-3.5 text-primary" />
                      <span>{t("settingsBackups.sectionTitle")}</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {t("settingsBackups.sectionDesc")}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-background/70 px-3.5 py-2.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-medium text-xs">{t("settingsBackups.includeMediaTitle")}</div>
                      <p className="text-[11px] text-muted-foreground">
                        {t("settingsBackups.includeMediaDesc")}
                      </p>
                    </div>
                    <Switch
                      checked={includeMediaInBackup}
                      onCheckedChange={setIncludeMediaInBackup}
                      aria-label={t("settingsBackups.includeMediaAria")}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <Button onClick={handleExportBackup} className="justify-center">
                      <Archive className="h-4 w-4" /> {t("settingsBackups.exportZipBtn")}
                    </Button>
                    <Button variant="outline" onClick={handleImportBackup} className="justify-center">
                      <Upload className="h-4 w-4" /> {t("settingsBackups.importBackupBtn")}
                    </Button>
                    <Button variant="secondary" onClick={handleImportMigrationJson} className="justify-center">
                      <Upload className="h-4 w-4" /> {t("settingsBackups.migrateBtn")}
                    </Button>
                    <Button
                      variant="outlinePrimary"
                      className="justify-center"
                      onClick={async () => {
                        try {
                          const [existing, tonesList, typesList] = await Promise.all([
                            api.searchSongs({ includeDrafts: true }).catch(() => []),
                            api.listTones().catch(() => []),
                            api.listSongTypes().catch(() => []),
                          ]);
                          setBatchExistingSongs(existing);
                          setBatchTones(tonesList);
                          setBatchSongTypes(typesList);
                          setBatchImportOpen(true);
                        } catch (err) {
                          showErrorDialog(t("settingsBackups.batchOpenError"), err);
                        }
                      }}
                    >
                      <Upload className="h-4 w-4" /> {t("settingsBackups.batchImportBtn")}
                    </Button>
                  </div>

                  {/* Portable Content Package (.json) — songs, catalogs, alerts & setlists without Bibles/media */}
                  <div className="rounded-xl border border-border/70 bg-background/70 p-3.5 space-y-3">
                    <div>
                      <div className="font-semibold text-xs flex items-center gap-2">
                        <Download className="h-3.5 w-3.5 text-primary" />
                        <span>{t("settingsBackups.contentPkgTitle")}</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {t("settingsBackups.contentPkgDesc")}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/20 px-3 py-2 cursor-pointer">
                        <span className="text-[11px] font-medium">
                          {t("settingsBackups.contentPkgIncludeAlerts")}
                        </span>
                        <Switch
                          checked={pkgIncludeAlerts}
                          onCheckedChange={setPkgIncludeAlerts}
                          aria-label={t("settingsBackups.contentPkgIncludeAlerts")}
                        />
                      </label>
                      <label className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/20 px-3 py-2 cursor-pointer">
                        <span className="text-[11px] font-medium">
                          {t("settingsBackups.contentPkgIncludeSetlists")}
                        </span>
                        <Switch
                          checked={pkgIncludeSetlists}
                          onCheckedChange={setPkgIncludeSetlists}
                          aria-label={t("settingsBackups.contentPkgIncludeSetlists")}
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <Button onClick={handleExportContentPackage} className="justify-center">
                        <Download className="h-4 w-4" /> {t("settingsBackups.contentPkgExportBtn")}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={handleImportContentPackage}
                        className="justify-center"
                      >
                        <Upload className="h-4 w-4" /> {t("settingsBackups.contentPkgImportBtn")}
                      </Button>
                    </div>
                  </div>

                  {/* Rotating Automatic Backups */}
                  {(() => {
                    const autoEnabled =
                      (
                        paramDrafts["respaldo_auto_habilitado"] ??
                        systemParams.find((p) => p.key === "respaldo_auto_habilitado")?.value ??
                        String(autoBackupStatus?.enabled ?? true)
                      ).toLowerCase() === "true";
                    const autoInterval =
                      paramDrafts["respaldo_auto_intervalo"] ??
                      systemParams.find((p) => p.key === "respaldo_auto_intervalo")?.value ??
                      autoBackupStatus?.interval ??
                      "semanal";
                    const autoRetention =
                      paramDrafts["respaldo_auto_retencion"] ??
                      systemParams.find((p) => p.key === "respaldo_auto_retencion")?.value ??
                      String(autoBackupStatus?.retention ?? 5);

                    const saveAutoBackupParam = async (key: string, value: string) => {
                      try {
                        const saved = await api.saveSystemParameters([{ key, value }]);
                        setSystemParams(saved);
                        setParamDrafts((prev) => ({ ...prev, [key]: value }));
                        await refreshAutoBackupStatus();
                        notifySuccess(
                          t("settingsBackups.autoUpdatedTitle"),
                          t("settingsBackups.autoUpdatedDesc")
                        );
                      } catch (err) {
                        showErrorDialog(t("settingsBackups.autoUpdateError"), err);
                      }
                    };

                    return (
                      <div className="rounded-xl border border-border/70 bg-background/70 p-3.5 space-y-3">
                        <div className="flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <div className="font-semibold text-xs flex items-center gap-2">
                              <span>{t("settingsBackups.autoTitle")}</span>
                              <Badge variant={autoEnabled ? "default" : "secondary"} className="text-[10px]">
                                {autoEnabled ? t("common.active") : t("settingsBackups.autoDisabled")}
                              </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              {t("settingsBackups.autoDesc", { retention: autoRetention })}
                            </p>
                          </div>
                          <Switch
                            checked={autoEnabled}
                            onCheckedChange={(checked) =>
                              void saveAutoBackupParam("respaldo_auto_habilitado", checked ? "true" : "false")
                            }
                            aria-label={t("settingsBackups.autoAria")}
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          <div className="space-y-1">
                            <Label className="text-[11px]">{t("settingsBackups.frequencyLabel")}</Label>
                            <Select
                              value={autoInterval}
                              disabled={!autoEnabled}
                              onValueChange={(val) => void saveAutoBackupParam("respaldo_auto_intervalo", val)}
                            >
                              <SelectTrigger className="h-8 text-xs bg-background">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="diario">{t("settingsBackups.freqDaily")}</SelectItem>
                                <SelectItem value="semanal">{t("settingsBackups.freqWeekly")}</SelectItem>
                                <SelectItem value="mensual">{t("settingsBackups.freqMonthly")}</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-1">
                            <Label className="text-[11px]">{t("settingsBackups.retentionLabel")}</Label>
                            <Select
                              value={autoRetention}
                              disabled={!autoEnabled}
                              onValueChange={(val) => void saveAutoBackupParam("respaldo_auto_retencion", val)}
                            >
                              <SelectTrigger className="h-8 text-xs bg-background">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {["3", "5", "7", "10", "15"].map((n) => (
                                  <SelectItem key={n} value={n}>
                                    {t("settingsBackups.retentionOption", { count: n })}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60 text-[11px] text-muted-foreground">
                          <div className="min-w-0 truncate">
                            {autoBackupStatus && autoBackupStatus.backupCount > 0 ? (
                              <>
                                {t("settingsBackups.autoStatusCount", {
                                  count: autoBackupStatus.backupCount,
                                  size: formatBytes(autoBackupStatus.totalBytes),
                                })}
                                {autoBackupStatus.lastBackupAt
                                  ? t("settingsBackups.autoStatusLast", {
                                      date: formatLocalDateTime(autoBackupStatus.lastBackupAt),
                                    })
                                  : ""}
                              </>
                            ) : (
                              t("settingsBackups.autoStatusEmpty")
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px]"
                              disabled={runningAutoBackup}
                              onClick={async () => {
                                setRunningAutoBackup(true);
                                try {
                                  const st = await api.runAutoBackupNow();
                                  setAutoBackupStatus(st);
                                  notifySuccess(
                                    t("settingsBackups.autoCreatedTitle"),
                                    st.latestFile || t("settingsBackups.autoCreatedFallback")
                                  );
                                } catch (err) {
                                  showErrorDialog(t("settingsBackups.autoCreateError"), err);
                                } finally {
                                  setRunningAutoBackup(false);
                                }
                              }}
                            >
                              {runningAutoBackup
                                ? t("settingsBackups.autoCreatingBtn")
                                : t("settingsBackups.autoBackupNowBtn")}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 text-[11px]"
                              onClick={async () => {
                                try {
                                  await api.openAutoBackupsFolder();
                                } catch (err) {
                                  showErrorDialog(t("settingsBackups.openFolderError"), err);
                                }
                              }}
                            >
                              <FolderOpen className="h-3.5 w-3.5" /> {t("settingsBackups.openFolderBtn")}
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </section>

                {/* 2. Diagnostics & System Logs */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <Shield className="h-3.5 w-3.5 text-primary" />
                      <span>{t("settingsBackups.diagTitle")}</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {t("settingsBackups.diagDesc")}
                    </p>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-background/70 divide-y divide-border/60 overflow-hidden">
                    {/* SQLite Integrity Check */}
                    <div className="px-3.5 py-3 flex items-center justify-between gap-3 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-xs">{t("settingsBackups.dbIntegrityTitle")}</div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {dbHealthStatus
                            ? dbHealthStatus === "ok"
                              ? t("settingsBackups.dbHealthy")
                              : t("settingsBackups.dbWarning", { result: dbHealthStatus })
                            : t("settingsBackups.dbDefaultDesc")}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={checkingDbHealth}
                        onClick={async () => {
                          setCheckingDbHealth(true);
                          try {
                            const res = await api.checkDatabaseIntegrity();
                            setDbHealthStatus(res);
                            if (res === "ok") {
                              notifySuccess(
                                t("settingsBackups.dbOkTitle"),
                                t("settingsBackups.dbOkDesc")
                              );
                            } else {
                              showErrorDialog(
                                t("settingsBackups.dbResultTitle"),
                                t("settingsBackups.dbResultDesc", { result: res })
                              );
                            }
                          } catch (err) {
                            showErrorDialog(t("settingsBackups.dbCheckError"), err);
                          } finally {
                            setCheckingDbHealth(false);
                          }
                        }}
                      >
                        {checkingDbHealth
                          ? t("settingsBackups.dbCheckingBtn")
                          : t("settingsBackups.dbCheckBtn")}
                      </Button>
                    </div>

                    {/* SQLite Optimize & Compact (VACUUM + WAL + FTS5) */}
                    <div className="px-3.5 py-3 flex items-center justify-between gap-3 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-xs">{t("settingsBackups.dbOptimizeTitle")}</div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {dbOptimizeSummary ?? t("settingsBackups.dbOptimizeDesc")}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={optimizingDb}
                        onClick={async () => {
                          const ok = await confirmAction({
                            title: t("settingsBackups.dbOptimizeConfirmTitle"),
                            description: t("settingsBackups.dbOptimizeConfirmDesc"),
                            confirmLabel: t("settingsBackups.dbOptimizeBtn"),
                          });
                          if (!ok) return;
                          setOptimizingDb(true);
                          try {
                            const res = await api.optimizeDatabase();
                            const summary = t("settingsBackups.dbOptimizeResult", {
                              before: formatBytes(res.sizeBeforeBytes),
                              after: formatBytes(res.sizeAfterBytes),
                              freed: formatBytes(res.freedBytes),
                            });
                            setDbOptimizeSummary(summary);
                            notifySuccess(t("settingsBackups.dbOptimizeOkTitle"), summary);
                          } catch (err) {
                            showErrorDialog(t("settingsBackups.dbOptimizeError"), err);
                          } finally {
                            setOptimizingDb(false);
                          }
                        }}
                      >
                        {optimizingDb
                          ? t("settingsBackups.dbOptimizingBtn")
                          : t("settingsBackups.dbOptimizeBtn")}
                      </Button>
                    </div>

                    {/* Orphan Media Scanner & Cleaner */}
                    <div className="px-3.5 py-3 flex items-center justify-between gap-3 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-xs">{t("settingsBackups.orphanMediaTitle")}</div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {orphanReport
                            ? orphanReport.orphanCount === 0
                              ? t("settingsBackups.orphanMediaNone")
                              : t("settingsBackups.orphanMediaFound", {
                                  count: orphanReport.orphanCount,
                                  size: formatBytes(orphanReport.totalBytes),
                                })
                            : t("settingsBackups.orphanMediaDesc")}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={scanningOrphans || cleaningOrphans}
                          onClick={async () => {
                            setScanningOrphans(true);
                            try {
                              const rep = await api.scanOrphanMedia();
                              setOrphanReport(rep);
                            } catch (err) {
                              showErrorDialog(t("settingsBackups.orphanMediaError"), err);
                            } finally {
                              setScanningOrphans(false);
                            }
                          }}
                        >
                          {scanningOrphans
                            ? t("settingsBackups.orphanMediaScanningBtn")
                            : t("settingsBackups.orphanMediaScanBtn")}
                        </Button>
                        {orphanReport && orphanReport.orphanCount > 0 && (
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={cleaningOrphans || scanningOrphans}
                            onClick={async () => {
                              const ok = await confirmAction({
                                title: t("settingsBackups.orphanMediaConfirmTitle", {
                                  count: orphanReport.orphanCount,
                                }),
                                description: t("settingsBackups.orphanMediaConfirmDesc", {
                                  size: formatBytes(orphanReport.totalBytes),
                                }),
                                confirmLabel: t("common.delete"),
                                variant: "destructive",
                              });
                              if (!ok) return;
                              setCleaningOrphans(true);
                              try {
                                const cleaned = await api.cleanOrphanMedia();
                                setOrphanReport({
                                  orphanCount: 0,
                                  totalBytes: 0,
                                  sampleFiles: [],
                                });
                                notifySuccess(
                                  t("settingsBackups.orphanMediaCleanedTitle"),
                                  t("settingsBackups.orphanMediaCleanedDesc", {
                                    count: cleaned.removedCount,
                                    size: formatBytes(cleaned.freedBytes),
                                  })
                                );
                              } catch (err) {
                                showErrorDialog(t("settingsBackups.orphanMediaError"), err);
                              } finally {
                                setCleaningOrphans(false);
                              }
                            }}
                          >
                            {cleaningOrphans
                              ? t("settingsBackups.orphanMediaCleaningBtn")
                              : t("settingsBackups.orphanMediaCleanBtn", {
                                  count: orphanReport.orphanCount,
                                })}
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Temporary UI Cache Cleaner */}
                    <div className="px-3.5 py-3 flex items-center justify-between gap-3 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-xs">{t("settingsBackups.uiCacheTitle")}</div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {uiCacheSummary ?? t("settingsBackups.uiCacheDesc")}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          const ok = await confirmAction({
                            title: t("settingsBackups.uiCacheConfirmTitle"),
                            description: t("settingsBackups.uiCacheConfirmDesc"),
                            confirmLabel: t("settingsBackups.uiCacheBtn"),
                          });
                          if (!ok) return;
                          const res = clearSafeUiCache();
                          const summary = t("settingsBackups.uiCacheResult", {
                            count: res.clearedCount,
                            size: formatBytes(res.freedBytes),
                          });
                          setUiCacheSummary(summary);
                          notifySuccess(
                            t("settingsBackups.uiCacheCleanedTitle"),
                            res.clearedCount > 0
                              ? t("settingsBackups.uiCacheCleanedDesc", {
                                  count: res.clearedCount,
                                  size: formatBytes(res.freedBytes),
                                })
                              : t("settingsBackups.uiCacheAlreadyCleanDesc")
                          );
                        }}
                      >
                        {t("settingsBackups.uiCacheBtn")}
                      </Button>
                    </div>

                    {/* Local Rotating System Logs */}
                    <div className="px-3.5 py-3 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-xs">{t("settingsBackups.logsTitle")}</div>
                          <div className="text-[11px] text-muted-foreground mt-0.5 truncate" title={logsInfo?.logsDir}>
                            {t("settingsBackups.logsFolderPrefix")}{" "}
                            <span className="font-mono text-foreground">
                              {logsInfo?.logsDir || t("settingsBackups.logsDefaultDir")}
                            </span>{" "}
                            {logsInfo
                              ? `(${
                                  logsInfo.totalFiles === 1
                                    ? t("settingsBackups.logsFileSingular", {
                                        count: logsInfo.totalFiles,
                                      })
                                    : t("settingsBackups.logsFilePlural", {
                                        count: logsInfo.totalFiles,
                                      })
                                })`
                              : ""}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            onClick={async () => {
                              const picked = await openFileDialog({
                                directory: true,
                                multiple: false,
                                title: t("settingsBackups.pickLogsDirTitle"),
                              });
                              if (typeof picked === "string" && picked) {
                                try {
                                  const next = await api.setLogsDirectory(picked);
                                  setLogsInfo(next);
                                  notifySuccess(
                                    t("settingsBackups.logsDirUpdatedTitle"),
                                    next.logsDir
                                  );
                                } catch (err) {
                                  showErrorDialog(t("settingsBackups.logsDirError"), err);
                                }
                              }
                            }}
                          >
                            {t("settingsBackups.chooseFolderBtn")}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            onClick={async () => {
                              try {
                                await api.openLogsFolder();
                              } catch (err) {
                                showErrorDialog(t("settingsBackups.openFolderError"), err);
                              }
                            }}
                          >
                            {t("settingsBackups.openFolderBtn")}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 text-xs"
                            onClick={() => {
                              setShowLogViewer((v) => !v);
                              void refreshLogsInfo();
                            }}
                          >
                            {showLogViewer
                              ? t("settingsBackups.hideLogsBtn")
                              : t("settingsBackups.viewLogsBtn")}
                          </Button>
                        </div>
                      </div>

                      {showLogViewer && (
                        <div className="space-y-2">
                          <div className="rounded-lg border border-border bg-slate-950 text-slate-200 p-3 font-mono text-[10.5px] leading-relaxed max-h-52 overflow-y-auto whitespace-pre-wrap">
                            {logsInfo && logsInfo.recentLines.length > 0
                              ? logsInfo.recentLines.join("\n")
                              : t("settingsBackups.noLogsToday")}
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 text-[11px] text-muted-foreground"
                              onClick={async () => {
                                try {
                                  const removed = await api.clearOldLogs();
                                  await refreshLogsInfo();
                                  notifySuccess(
                                    t("settingsBackups.logsCleanedTitle"),
                                    t("settingsBackups.logsCleanedDesc", { count: removed })
                                  );
                                } catch (err) {
                                  showErrorDialog(t("settingsBackups.logsCleanError"), err);
                                }
                              }}
                            >
                              {t("settingsBackups.clearOldLogsBtn")}
                            </Button>
                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px]"
                                onClick={() => void refreshLogsInfo()}
                              >
                                {t("common.refresh")}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px]"
                                disabled={!logsInfo || logsInfo.recentLines.length === 0}
                                onClick={async () => {
                                  if (!logsInfo) return;
                                  try {
                                    await navigator.clipboard.writeText(logsInfo.recentLines.join("\n"));
                                    notifySuccess(
                                      t("settingsBackups.logsCopiedTitle"),
                                      t("settingsBackups.logsCopiedDesc")
                                    );
                                  } catch {
                                    // ignore
                                  }
                                }}
                              >
                                {t("settingsBackups.copyBtn")}
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {/* 4. Factory Reset Danger Zone (Admin only) */}
                <section className="rounded-xl border border-destructive/35 bg-destructive/5 p-4 flex items-center justify-between gap-4 flex-wrap">
                  <div className="space-y-1 min-w-0 flex-1">
                    <h3 className="flex items-center gap-2 text-xs font-bold text-destructive">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>{t("settingsBackups.factoryZoneTitle")}</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      {t("settingsBackups.factoryZoneDesc")}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={openFactoryResetModal}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t("settingsBackups.factoryZoneBtn")}
                  </Button>
                </section>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT: Floating Section Navigation Card + Scoped Settings Search */}
        <aside className="h-full min-h-0 overflow-hidden flex flex-col">
          <div className="surface-card h-full flex flex-col">
            <div className="surface-card-header">
              <div className="flex items-center gap-2.5">
                <Settings className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-bold">{t("settingsExtra.sectionsHeading")}</h2>
              </div>
            </div>
            <div className="px-2.5 pt-2.5 pb-1 shrink-0">
              {(() => {
                const faqMatches = settingsSearchQuery.trim()
                  ? searchFaqCatalog(settingsSearchQuery, t, { isAdmin, scope: "settings" })
                  : [];
                const activeMatchIdx =
                  faqMatches.length > 0 ? Math.min(settingsSearchIdx, faqMatches.length - 1) : 0;
                return (
                  <Input
                    data-global-search={activeSection !== "parameters" ? "true" : undefined}
                    leftIcon={<Search />}
                    groupClassName="w-full rounded-full"
                    rightAddon={
                      <InputGroupAddon align="inline-end">
                        {settingsSearchQuery ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSettingsSearchQuery("");
                              setSettingsSearchIdx(0);
                            }}
                            aria-label={t("common.close")}
                            className="h-5 w-5 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        ) : (
                          <ShortcutKbd combo={shortcuts.focus_search} />
                        )}
                      </InputGroupAddon>
                    }
                    value={settingsSearchQuery}
                    onChange={(e) => {
                      setSettingsSearchQuery(e.target.value);
                      setSettingsSearchIdx(0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && settingsSearchQuery) {
                        e.preventDefault();
                        setSettingsSearchQuery("");
                        setSettingsSearchIdx(0);
                      } else if (e.key === "ArrowDown" && faqMatches.length > 0) {
                        e.preventDefault();
                        setSettingsSearchIdx((prev) => (prev + 1) % faqMatches.length);
                      } else if (e.key === "ArrowUp" && faqMatches.length > 0) {
                        e.preventDefault();
                        setSettingsSearchIdx((prev) =>
                          prev <= 0 ? faqMatches.length - 1 : prev - 1
                        );
                      } else if (e.key === "Enter" && faqMatches.length > 0) {
                        e.preventDefault();
                        const chosen = faqMatches[activeMatchIdx];
                        if (chosen && chosen.entry.target.type === "settings") {
                          setActiveSection(chosen.entry.target.section);
                          setSettingsSearchQuery("");
                          setSettingsSearchIdx(0);
                        }
                      }
                    }}
                    placeholder={t("faq.settingsSearchPlaceholder")}
                    aria-label={t("faq.settingsSearchPlaceholder")}
                    className="h-8 text-xs"
                  />
                );
              })()}
            </div>
            <div className="p-2.5 space-y-1 flex-1 min-h-0 overflow-y-auto">
              {settingsSearchQuery.trim() ? (
                (() => {
                  const faqResults = searchFaqCatalog(settingsSearchQuery, t, {
                    isAdmin,
                    scope: "settings",
                  });
                  const activeMatchIdx =
                    faqResults.length > 0 ? Math.min(settingsSearchIdx, faqResults.length - 1) : 0;
                  if (faqResults.length === 0) {
                    return (
                      <div className="px-3 py-6 text-center text-[11px] text-muted-foreground">
                        {t("faq.noSettingsResults")}
                      </div>
                    );
                  }
                  return faqResults.map((item, idx) => {
                    const targetSec =
                      item.entry.target.type === "settings" ? item.entry.target.section : null;
                    const secMeta = targetSec
                      ? visibleSections.find((s) => s.id === targetSec)
                      : null;
                    const isHighlighted = idx === activeMatchIdx;
                    return (
                      <button
                        key={item.entry.id}
                        type="button"
                        onMouseEnter={() => setSettingsSearchIdx(idx)}
                        onClick={() => {
                          if (targetSec) setActiveSection(targetSec);
                          setSettingsSearchQuery("");
                          setSettingsSearchIdx(0);
                        }}
                        className={`w-full rounded-xl px-3 py-2 flex items-start gap-2.5 text-left transition-all duration-150 ${
                          isHighlighted
                            ? "bg-primary/15 text-primary ring-1 ring-primary/30 shadow-sm"
                            : "text-foreground hover:bg-primary/10 hover:text-primary"
                        }`}
                      >
                        <span className="mt-0.5 shrink-0 text-primary">
                          {secMeta?.icon ?? <Settings className="h-3.5 w-3.5" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold leading-snug">{item.title}</div>
                          <div className="text-[10.5px] text-muted-foreground leading-snug mt-0.5 line-clamp-2">
                            {item.description}
                          </div>
                        </div>
                      </button>
                    );
                  });
                })()
              ) : (
                visibleSections.map((sec) => {
                  const active = activeSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setActiveSection(sec.id)}
                      className={`w-full rounded-xl px-3 py-2.5 flex items-center gap-2.5 text-left transition-all duration-150 ${
                        active
                          ? "bg-primary/20 dark:bg-primary/25 text-primary shadow-sm"
                          : "text-muted-foreground hover:bg-black/[0.05] dark:hover:bg-white/[0.07] hover:text-foreground"
                      }`}
                    >
                      {sec.icon}
                      <div className="min-w-0 flex-1">
                        <div className={`text-xs truncate ${active ? "font-semibold" : "font-medium"}`}>
                          {sec.label}
                        </div>
                        <div className="text-[10.5px] text-muted-foreground truncate">
                          {sec.description}
                        </div>
                      </div>
                      {sec.adminOnly && (
                        <span title={t("settingsExtra.adminOnly")} className="shrink-0">
                          <Shield className="h-3 w-3 opacity-60" />
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* CREATE USER MODAL (shadcn/ui Dialog) */}
      <Dialog open={createUserOpen} onOpenChange={setCreateUserOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("settingsUsers.createTitle")}</DialogTitle>
            <DialogDescription>{t("settingsUsers.createDesc")}</DialogDescription>
          </DialogHeader>

          <form
            className="space-y-3.5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                newUserPersonMode === "existing"
                  ? !newUserPersonUuid
                  : !newUserPersonFirst.trim() || !newUserPersonLast.trim()
              ) {
                showErrorDialog(
                  t("settingsUsers.createError"),
                  t("people.personRequiredError")
                );
                return;
              }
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
              const roleLabel =
                newRole === "Administrator"
                  ? t("auth.roleAdmin")
                  : newRole === "Editor"
                    ? t("auth.roleEditor")
                    : t("auth.roleViewer");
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
                  newRole,
                  newUserPersonMode === "existing" ? newUserPersonUuid : null,
                  newUserPersonMode === "new"
                    ? {
                        firstName: newUserPersonFirst.trim(),
                        lastName: newUserPersonLast.trim(),
                        motherLastName: newUserPersonMother.trim() || null,
                        reference: newUserPersonRef,
                        notes: newUserPersonNotes.trim() || null,
                        roleIds: newUserPersonRoleIds,
                      }
                    : null
                );
                setCreateUserOpen(false);
                notifySuccess(
                  t("settingsUsers.createSuccessTitle"),
                  t("settingsUsers.createSuccessDesc", { name: newDisplay.trim() })
                );
                await reloadAll();
              } catch (err) {
                showErrorDialog(t("settingsUsers.createError"), err);
              }
            }}
          >
            {/* Linked Person Picker / Quick Registration */}
            <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs font-semibold">{t("people.personSectionLabel")}</Label>
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-background/90 dark:bg-black/35 border border-input p-0.5">
                  <button
                    type="button"
                    disabled={people.length === 0}
                    onClick={() => setNewUserPersonMode("existing")}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors disabled:opacity-40 ${
                      newUserPersonMode === "existing"
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t("people.linkExistingTab")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewUserPersonMode("new")}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                      newUserPersonMode === "new"
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t("people.linkNewTab")}
                  </button>
                </div>
              </div>

              {newUserPersonMode === "existing" ? (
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
                    {people.map((p) => (
                      <SelectItem key={p.uuid} value={p.uuid} className="text-xs">
                        {p.reference === "hna"
                          ? t("people.refHna")
                          : p.reference === "visita"
                            ? t("people.refVisita")
                            : t("people.refHno")}{" "}
                        {formatPersonDisplay(p)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Select
                    value={newUserPersonRef}
                    onValueChange={(v) => setNewUserPersonRef(v as PersonReference)}
                  >
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="hno">{t("people.refHnoFull")}</SelectItem>
                      <SelectItem value="hna">{t("people.refHnaFull")}</SelectItem>
                      <SelectItem value="visita">{t("people.refVisitaFull")}</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    maxLength={80}
                    value={newUserPersonFirst}
                    onChange={(e) => {
                      const v = e.target.value;
                      setNewUserPersonFirst(v);
                      if (newUserUsePersonName) {
                        setNewDisplay(
                          [v.trim(), newUserPersonLast.trim(), newUserPersonMother.trim()]
                            .filter(Boolean)
                            .join(" ")
                        );
                      }
                    }}
                    placeholder={t("people.firstNameLabel")}
                  />
                  <Input
                    maxLength={80}
                    value={newUserPersonLast}
                    onChange={(e) => {
                      const v = e.target.value;
                      setNewUserPersonLast(v);
                      if (newUserUsePersonName) {
                        setNewDisplay(
                          [newUserPersonFirst.trim(), v.trim(), newUserPersonMother.trim()]
                            .filter(Boolean)
                            .join(" ")
                        );
                      }
                    }}
                    placeholder={t("people.lastNameLabel")}
                  />
                  <Input
                    maxLength={80}
                    value={newUserPersonMother}
                    onChange={(e) => {
                      const v = e.target.value;
                      setNewUserPersonMother(v);
                      if (newUserUsePersonName) {
                        setNewDisplay(
                          [newUserPersonFirst.trim(), newUserPersonLast.trim(), v.trim()]
                            .filter(Boolean)
                            .join(" ")
                        );
                      }
                    }}
                    placeholder={t("people.motherLastNamePlaceholder")}
                  />
                  <div className="sm:col-span-2">
                    <Input
                      maxLength={300}
                      value={newUserPersonNotes}
                      onChange={(e) => setNewUserPersonNotes(e.target.value)}
                      placeholder={t("people.notesPlaceholder")}
                    />
                  </div>
                  {churchRoles.length > 0 && (
                    <div className="sm:col-span-2 space-y-1">
                      <div className="text-[11px] font-medium text-muted-foreground">
                        {t("people.rolesLabel")}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {churchRoles.map((role) => {
                          const selected = newUserPersonRoleIds.includes(role.id);
                          return (
                            <button
                              key={role.id}
                              type="button"
                              onClick={() =>
                                setNewUserPersonRoleIds((prev) =>
                                  prev.includes(role.id)
                                    ? prev.filter((id) => id !== role.id)
                                    : [...prev, role.id]
                                )
                              }
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-medium border transition-colors ${
                                selected
                                  ? "bg-primary text-primary-foreground border-primary shadow-sm"
                                  : "bg-background/70 text-muted-foreground border-border/70 hover:text-foreground hover:bg-accent/50"
                              }`}
                            >
                              {newUserPersonRef === "hna" ? role.labelF : role.labelM}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/50">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium">{t("people.usePersonNameToggle")}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {t("people.usePersonNameToggleDesc")}
                  </div>
                </div>
                <Switch
                  checked={newUserUsePersonName}
                  onCheckedChange={(checked) => {
                    setNewUserUsePersonName(checked);
                    if (checked) {
                      if (newUserPersonMode === "existing") {
                        const picked = people.find((p) => p.uuid === newUserPersonUuid);
                        if (picked) setNewDisplay(formatPersonDisplay(picked));
                      } else {
                        setNewDisplay(
                          [
                            newUserPersonFirst.trim(),
                            newUserPersonLast.trim(),
                            newUserPersonMother.trim(),
                          ]
                            .filter(Boolean)
                            .join(" ")
                        );
                      }
                    }
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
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
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t("settingsUsers.roleLabel")}</Label>
                <Select value={newRole} onValueChange={(v) => setNewRole(v as UserRole)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Editor">{t("auth.roleEditor")}</SelectItem>
                    <SelectItem value="Administrator">{t("auth.roleAdmin")}</SelectItem>
                    <SelectItem value="Viewer">{t("auth.roleViewer")}</SelectItem>
                  </SelectContent>
                </Select>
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

            <div className="space-y-2 pt-2 border-t">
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
                <Label htmlFor="new-user-pw-confirm">{t("settingsUsers.confirmPasswordLabel")}</Label>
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

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateUserOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={
                  !newUsername.trim() ||
                  !newDisplay.trim() ||
                  (newUserPersonMode === "existing"
                    ? !newUserPersonUuid
                    : !newUserPersonFirst.trim() || !newUserPersonLast.trim()) ||
                  isPasswordPolicyBlocked(newPassword, requireStrongPassword) ||
                  newPassword !== newPasswordConfirm
                }
              >
                <Plus className="h-3.5 w-3.5" /> {t("settingsUsers.createConfirmBtn")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* EDIT USER MODAL (shadcn/ui Dialog) */}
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
                    } catch (err) {
                      showErrorDialog(t("settingsUsers.churchPwError"), err);
                    }
                  }}
                >
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {t("settingsUsers.churchModalDesc")}
                  </p>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-church-admin-pw">{t("settingsChurch.adminPassLabel")}</Label>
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
                    <Label htmlFor="edit-church-new-pw">{t("settingsChurch.newPassOptionalLabel")}</Label>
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
                      <Label htmlFor="edit-church-confirm-pw">{t("settingsUsers.confirmPasswordLabel")}</Label>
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
                      editUserRole,
                      editUserActive,
                      editUserPassword ? editUserCurrentPassword : null,
                      editUserPassword || null,
                      editUserPersonUuid || null
                    );
                    if (activeUser && updated.uuid === activeUser.uuid) {
                      setSession(updated, church);
                    }
                    setEditingUser(null);
                    notifySuccess(
                      t("settingsUsers.editSuccessTitle"),
                      t("settingsUsers.editSuccessDesc", { name: editUserDisplay.trim() })
                    );
                    await reloadAll();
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
                          {people.map((p) => (
                            <SelectItem key={p.uuid} value={p.uuid} className="text-xs">
                              {p.reference === "hna"
                                ? t("people.refHna")
                                : p.reference === "visita"
                                  ? t("people.refVisita")
                                  : t("people.refHno")}{" "}
                              {formatPersonDisplay(p)}
                            </SelectItem>
                          ))}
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

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>{t("settingsUsers.roleFieldLabel")}</Label>
                    <Select value={editUserRole} onValueChange={(v) => setEditUserRole(v as UserRole)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Editor">{t("auth.roleEditor")}</SelectItem>
                        <SelectItem value="Administrator">{t("auth.roleAdmin")}</SelectItem>
                        <SelectItem value="Viewer">{t("auth.roleViewer")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-1.5 self-end h-8">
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
                      <Label htmlFor="edit-user-confirm-pw">{t("settingsUsers.confirmNewPwLabel")}</Label>
                      <Input
                        id="edit-user-confirm-pw"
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
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" size="sm" onClick={() => setEditingUser(null)}>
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

      {/* IMPORT BIBLE MODAL (shadcn/ui Dialog) */}
      <Dialog
        open={importBibleOpen}
        onOpenChange={(open) => !importingBible && setImportBibleOpen(open)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("settingsBibles.importModalTitle")}</DialogTitle>
            <DialogDescription>{t("settingsBibles.importModalDesc")}</DialogDescription>
          </DialogHeader>

          <form
            className="space-y-3.5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                !importBibleName.trim() ||
                !importBibleCode.trim() ||
                !importBibleFilePath ||
                !importBibleCertified
              )
                return;
              const isPublic = importBibleLicenseType === "dominio_publico";
              const ok = await confirmAction({
                title: t("settingsBibles.importConfirmTitle", {
                  name: importBibleName.trim(),
                  code: importBibleCode.trim().toUpperCase(),
                }),
                description: isPublic
                  ? t("settingsBibles.importConfirmDescPublic")
                  : t("settingsBibles.importConfirmDescLicensed"),
                confirmLabel: t("common.import"),
              });
              if (!ok) return;
              setImportingBible(true);
              try {
                const code = await api.importBibleJson(
                  importBibleFilePath,
                  importBibleName.trim(),
                  importBibleCode.trim().toUpperCase(),
                  isPublic,
                  importBibleCertified,
                  importBibleLanguage || undefined,
                  importBibleColor || null,
                  importBibleDefault
                );
                setImportBibleOpen(false);
                notifySuccess(
                  t("settingsBibles.importSuccessTitle"),
                  t("settingsBibles.importSuccessDesc", { code })
                );
                await reloadAll();
              } catch (err) {
                showErrorDialog(t("settingsBibles.importError"), err);
              } finally {
                setImportingBible(false);
              }
            }}
          >
            <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="import-bible-name">{t("settingsBibles.nameLabel")}</Label>
                <Input
                  id="import-bible-name"
                  leftIcon={<BookOpen />}
                  maxLength={80}
                  value={importBibleName}
                  onChange={(e) => setImportBibleName(e.target.value)}
                  placeholder={t("settingsBibles.namePlaceholder")}
                  required
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="import-bible-code">{t("settingsBibles.codeLabel")}</Label>
                <Input
                  id="import-bible-code"
                  leftIcon={<Hash />}
                  maxLength={16}
                  value={importBibleCode}
                  onChange={(e) => setImportBibleCode(e.target.value.toUpperCase())}
                  placeholder={t("settingsBibles.codePlaceholder")}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="import-bible-lang">{t("settingsBibles.langLabelRequired")}</Label>
              <Select value={importBibleLanguage} onValueChange={setImportBibleLanguage}>
                <SelectTrigger id="import-bible-lang" className="h-8 text-xs">
                  <SelectValue placeholder={t("settingsBibles.selectLangPlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {importBibleLanguage &&
                    !languages.some((l) => l.name === importBibleLanguage) && (
                      <SelectItem value={importBibleLanguage} className="text-xs">
                        {importBibleLanguage}
                      </SelectItem>
                    )}
                  {languages.map((lang) => (
                    <SelectItem key={lang.uuid} value={lang.name} className="text-xs">
                      {lang.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Optional Accent Color & Default Toggle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="import-bible-color">{t("settingsBibles.colorLabel")}</Label>
                <div className="h-8 rounded-lg border border-input bg-background px-2.5 flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                    <span
                      className="relative h-4 w-4 rounded-full border border-black/20 dark:border-white/25 shrink-0 overflow-hidden"
                      style={{ backgroundColor: importBibleColor || "transparent" }}
                    >
                      <input
                        id="import-bible-color"
                        type="color"
                        value={importBibleColor || "#3b82f6"}
                        onChange={(e) => setImportBibleColor(e.target.value)}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                    </span>
                    <span className="text-[11px] truncate text-muted-foreground font-mono">
                      {importBibleColor ? importBibleColor.toUpperCase() : t("settingsBibles.noColorLabel")}
                    </span>
                  </label>
                  {importBibleColor && (
                    <button
                      type="button"
                      onClick={() => setImportBibleColor("")}
                      className="text-[10.5px] text-primary hover:underline shrink-0"
                    >
                      {t("settingsBibles.clearColorBtn")}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-1.5 self-end h-8">
                <span className="text-xs font-medium truncate">
                  {t("settingsBibles.defaultLabel")}
                </span>
                <Switch
                  checked={importBibleDefault}
                  disabled={bibles.filter((b) => b.active).length === 0}
                  onCheckedChange={setImportBibleDefault}
                />
              </div>
            </div>

            <div className="space-y-1.5 min-w-0">
              <Label>{t("settingsBibles.jsonFileLabel")}</Label>
              <div className="rounded-xl border border-dashed border-border bg-muted/30 p-3.5 flex items-center justify-between gap-3 min-w-0 overflow-hidden">
                <div className="min-w-0 flex-1 overflow-hidden">
                  {importBibleFilePath ? (
                    <>
                      <div
                        className="text-xs font-semibold truncate"
                        title={importBibleFilePath.split(/[\\/]/).pop()}
                      >
                        {importBibleFilePath.split(/[\\/]/).pop()}
                      </div>
                      <div
                        className="text-[11px] text-muted-foreground truncate font-mono"
                        title={importBibleFilePath}
                      >
                        {importBibleFilePath}
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-muted-foreground">
                      {t("settingsBibles.noFileSelected")}
                    </div>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outlinePrimary"
                  className="shrink-0"
                  onClick={handlePickBibleJsonFile}
                  disabled={importingBible}
                >
                  <Upload className="h-3.5 w-3.5" /> {t("settingsBibles.selectFileBtn")}
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t("settingsBibles.licenseTypeLabel")}</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setImportBibleLicenseType("dominio_publico");
                    setImportBibleCertified(false);
                  }}
                  className={`rounded-xl border p-2.5 text-left transition-all ${
                    importBibleLicenseType === "dominio_publico"
                      ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                      : "border-border bg-background hover:border-primary/40"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Globe className="h-3.5 w-3.5 text-primary" />{" "}
                    {t("settingsBibles.publicDomainOption")}
                  </div>
                  <div className="text-[10.5px] text-muted-foreground mt-0.5">
                    {t("settingsBibles.storedInPrefix")}{" "}
                    <code className="font-mono">bibles/public/</code>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImportBibleLicenseType("licenciada");
                    setImportBibleCertified(false);
                  }}
                  className={`rounded-xl border p-2.5 text-left transition-all ${
                    importBibleLicenseType === "licenciada"
                      ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                      : "border-border bg-background hover:border-primary/40"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />{" "}
                    {t("settingsBibles.licensedOption")}
                  </div>
                  <div className="text-[10.5px] text-muted-foreground mt-0.5">
                    {t("settingsBibles.storedSeparatelyPrefix")}{" "}
                    <code className="font-mono">bibles/licensed/</code>
                  </div>
                </button>
              </div>

              <label
                htmlFor="import-bible-cert"
                className="flex items-start gap-2.5 rounded-xl border bg-muted/30 p-3 cursor-pointer"
              >
                <Checkbox
                  id="import-bible-cert"
                  checked={importBibleCertified}
                  onCheckedChange={(checked) => setImportBibleCertified(checked === true)}
                  className="mt-0.5"
                />
                <span className="text-xs leading-relaxed text-foreground/90">
                  {importBibleLicenseType === "dominio_publico"
                    ? t("settingsBibles.certPublic")
                    : t("settingsBibles.certLicensed")}
                </span>
              </label>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={importingBible}
                onClick={() => setImportBibleOpen(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={
                  importingBible ||
                  !importBibleName.trim() ||
                  !importBibleCode.trim() ||
                  !importBibleFilePath ||
                  !importBibleCertified
                }
              >
                <Upload className="h-3.5 w-3.5" />{" "}
                {importingBible
                  ? t("settingsBibles.importingBtn")
                  : t("settingsBibles.importSubmitBtn")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* EDIT BIBLE MODAL (shadcn/ui Dialog) */}
      <Dialog
        open={Boolean(editingBible)}
        onOpenChange={(open) => !savingBible && !open && setEditingBible(null)}
      >
        <DialogContent>
          {editingBible && (
            <>
              <DialogHeader>
                <DialogTitle>{t("settingsBibles.editModalTitle")}</DialogTitle>
                <DialogDescription>
                  {t("settingsBibles.editModalDesc", {
                    format: editingBible.format,
                    code: editingBible.code,
                  })}
                </DialogDescription>
              </DialogHeader>

              <form
                className="space-y-3.5"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!editBibleName.trim() || !editBibleCode.trim()) return;
                  const ok = await confirmAction({
                    title: t("settingsBibles.editConfirmTitle", {
                      name: editBibleName.trim(),
                    }),
                    description: t("settingsBibles.editConfirmDesc"),
                    confirmLabel: t("settingsUsers.saveChangesBtn"),
                  });
                  if (!ok) return;
                  setSavingBible(true);
                  try {
                    await api.updateBible(
                      editingBible.code,
                      editBibleCode.trim().toUpperCase(),
                      editBibleName.trim(),
                      editBibleLanguage.trim() || undefined,
                      editBibleAttribution.trim() || undefined,
                      editBibleCopyright.trim() || undefined,
                      editBibleActive,
                      editBibleColor || null,
                      editBibleDefault
                    );
                    setEditingBible(null);
                    notifySuccess(
                      t("settingsBibles.editSuccessTitle"),
                      t("settingsBibles.editSuccessDesc", { name: editBibleName.trim() })
                    );
                    await reloadAll();
                  } catch (err) {
                    showErrorDialog(t("settingsBibles.editError"), err);
                  } finally {
                    setSavingBible(false);
                  }
                }}
              >
                <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-bible-name">{t("settingsBibles.nameLabel")}</Label>
                    <Input
                      id="edit-bible-name"
                      leftIcon={<BookOpen />}
                      maxLength={80}
                      value={editBibleName}
                      onChange={(e) => setEditBibleName(e.target.value)}
                      required
                      autoFocus
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-bible-code">{t("settingsBibles.codeLabel")}</Label>
                    <Input
                      id="edit-bible-code"
                      leftIcon={<Hash />}
                      maxLength={16}
                      value={editBibleCode}
                      onChange={(e) => setEditBibleCode(e.target.value.toUpperCase())}
                      disabled={editingBible.code === "RV1909"}
                      title={
                        editingBible.code === "RV1909"
                          ? t("settingsBibles.rv1909CodeLocked")
                          : undefined
                      }
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-bible-lang">{t("settingsBibles.langLabel")}</Label>
                    <Select
                      value={editBibleLanguage}
                      onValueChange={setEditBibleLanguage}
                    >
                      <SelectTrigger id="edit-bible-lang" className="h-8 text-xs">
                        <SelectValue placeholder={t("settingsBibles.selectLangPlaceholder")} />
                      </SelectTrigger>
                      <SelectContent>
                        {editBibleLanguage &&
                          !languages.some((l) => l.name === editBibleLanguage) && (
                            <SelectItem value={editBibleLanguage} className="text-xs">
                              {editBibleLanguage}
                            </SelectItem>
                          )}
                        {languages.map((lang) => (
                          <SelectItem key={lang.uuid} value={lang.name} className="text-xs">
                            {lang.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-1.5 self-end h-8">
                    <span className="text-xs font-medium">{t("settingsUsers.colStatus")}</span>
                    <Switch
                      checked={editBibleActive}
                      onCheckedChange={(checked) => {
                        setEditBibleActive(checked);
                        if (!checked) setEditBibleDefault(false);
                      }}
                    />
                  </div>
                </div>

                {/* Optional Accent Color & Default Toggle */}
                {(() => {
                  const otherActiveCount = bibles.filter(
                    (item) => item.active && item.code !== editingBible.code
                  ).length;
                  const mustBeDefault = editBibleActive && otherActiveCount === 0;
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="edit-bible-color">{t("settingsBibles.colorLabel")}</Label>
                        <div className="h-8 rounded-lg border border-input bg-background px-2.5 flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                            <span
                              className="relative h-4 w-4 rounded-full border border-black/20 dark:border-white/25 shrink-0 overflow-hidden"
                              style={{ backgroundColor: editBibleColor || "transparent" }}
                            >
                              <input
                                id="edit-bible-color"
                                type="color"
                                value={editBibleColor || "#3b82f6"}
                                onChange={(e) => setEditBibleColor(e.target.value)}
                                className="absolute inset-0 opacity-0 cursor-pointer"
                              />
                            </span>
                            <span className="text-[11px] truncate text-muted-foreground font-mono">
                              {editBibleColor ? editBibleColor.toUpperCase() : t("settingsBibles.noColorLabel")}
                            </span>
                          </label>
                          {editBibleColor && (
                            <button
                              type="button"
                              onClick={() => setEditBibleColor("")}
                              className="text-[10.5px] text-primary hover:underline shrink-0"
                            >
                              {t("settingsBibles.clearColorBtn")}
                            </button>
                          )}
                        </div>
                      </div>

                      <div
                        className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-1.5 self-end h-8"
                        title={mustBeDefault ? t("settingsBibles.defaultHintSingle") : undefined}
                      >
                        <span className="text-xs font-medium truncate">
                          {t("settingsBibles.defaultLabel")}
                        </span>
                        <Switch
                          checked={mustBeDefault ? true : editBibleDefault}
                          disabled={!editBibleActive || mustBeDefault}
                          onCheckedChange={setEditBibleDefault}
                        />
                      </div>
                    </div>
                  );
                })()}

                <div className="space-y-1.5">
                  <Label htmlFor="edit-bible-attr">{t("settingsBibles.attributionLabel")}</Label>
                  <Input
                    id="edit-bible-attr"
                    leftIcon={<Building2 />}
                    maxLength={160}
                    value={editBibleAttribution}
                    onChange={(e) => setEditBibleAttribution(e.target.value)}
                    placeholder={t("settingsBibles.optionalPlaceholder")}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edit-bible-copy">{t("settingsBibles.copyrightLabel")}</Label>
                  <Input
                    id="edit-bible-copy"
                    leftIcon={<Shield />}
                    maxLength={240}
                    value={editBibleCopyright}
                    onChange={(e) => setEditBibleCopyright(e.target.value)}
                    placeholder={t("settingsBibles.optionalPlaceholder")}
                  />
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={savingBible}
                    onClick={() => setEditingBible(null)}
                  >
                    {t("common.cancel")}
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={savingBible || !editBibleName.trim() || !editBibleCode.trim()}
                  >
                    {savingBible ? t("common.saving") : t("settingsUsers.saveChangesBtn")}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL: Password-Protected Licensed Bible Permanent Deletion */}
      <Dialog
        open={Boolean(licenseBibleDeleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deletingLicensedBible) {
            setLicenseBibleDeleteTarget(null);
            setLicenseBiblePassword("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-destructive">
              {t("settingsBibles.licensedDeleteTitle")}
            </DialogTitle>
            <DialogDescription>
              {t("settingsBibles.licensedDeleteDescPrefix")}{" "}
              <strong>
                {licenseBibleDeleteTarget?.name} ({licenseBibleDeleteTarget?.code})
              </strong>
              {t("settingsBibles.licensedDeleteDescSuffix")}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!licenseBibleDeleteTarget || !licenseBiblePassword.trim()) return;
              setDeletingLicensedBible(true);
              try {
                const target = licenseBibleDeleteTarget;
                await api.deleteBible(target.code, licenseBiblePassword);
                const { bibleReadings, closeBibleReading } = useAppStore.getState();
                for (const r of bibleReadings) {
                  if (r.bibleCode === target.code) closeBibleReading(r.id);
                }
                setLicenseBibleDeleteTarget(null);
                setLicenseBiblePassword("");
                notifySuccess(
                  t("settingsBibles.licensedDeletedTitle"),
                  t("settingsBibles.licensedDeletedDesc", { name: target.name })
                );
                await reloadAll();
              } catch (err) {
                showErrorDialog(t("settingsBibles.deleteError"), err);
              } finally {
                setDeletingLicensedBible(false);
              }
            }}
            className="space-y-3"
          >
            <div className="space-y-1.5">
              <Label className="block text-xs">{t("settingsBibles.adminPwLabel")}</Label>
              <Input
                type="password"
                autoFocus
                value={licenseBiblePassword}
                onChange={(e) => setLicenseBiblePassword(e.target.value)}
                placeholder={t("settingsBibles.adminPwPlaceholder")}
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setLicenseBibleDeleteTarget(null)}
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={deletingLicensedBible || !licenseBiblePassword.trim()}
              >
                {deletingLicensedBible
                  ? t("settingsBibles.deletingBtn")
                  : t("settingsBibles.deleteForeverBtn")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Factory Reset Double-Verification Modal (Admin only) */}
      {isAdmin && (
        <Dialog open={factoryResetOpen} onOpenChange={setFactoryResetOpen}>
          <DialogContent className="max-w-lg max-h-[88vh] flex flex-col overflow-hidden">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {t("settingsExtra.factoryModalTitle")}
              </DialogTitle>
              <DialogDescription>{t("settingsExtra.factoryModalDesc")}</DialogDescription>
            </DialogHeader>

            <form
              onSubmit={(e) => void handleConfirmFactoryReset(e)}
              className="space-y-4 flex-1 min-h-0 flex flex-col overflow-hidden text-xs"
            >
              <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-1">
                {/* Authoritative manifest of factory defaults that will be reloaded */}
                <div className="rounded-xl border border-border/80 bg-muted/30 p-3 space-y-2">
                  <div className="text-[11px] font-semibold text-foreground">
                    {t("settingsExtra.factoryManifestTitle")}
                  </div>
                  <ul className="space-y-1.5">
                    {factoryManifest.map((item) => (
                      <li key={item.category} className="text-[11px] leading-snug">
                        <span className="font-semibold text-foreground">{item.category}:</span>{" "}
                        <span className="text-muted-foreground">
                          {item.label} — {item.details}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Double credential verification */}
                <div className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3.5">
                  <div className="text-[11px] font-semibold text-destructive">
                    {t("settingsExtra.factoryDoubleCheck")}
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px]">{t("settingsExtra.factoryAdminPassLabel")}</Label>
                    <div className="relative">
                      <Input
                        leftIcon={<Lock />}
                        type={showFactoryAdminPass ? "text" : "password"}
                        value={factoryAdminPass}
                        onChange={(e) => setFactoryAdminPass(e.target.value)}
                        placeholder={t("settingsExtra.factoryAdminPassPlaceholder")}
                        className="pr-9"
                        clearable={false}
                        required
                      />
                      <button
                        type="button"
                        aria-label={
                          showFactoryAdminPass
                            ? t("settingsExtra.hidePassword")
                            : t("settingsExtra.showPassword")
                        }
                        aria-pressed={showFactoryAdminPass}
                        onClick={() => setShowFactoryAdminPass((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 text-muted-foreground hover:text-foreground"
                      >
                        {showFactoryAdminPass ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px]">{t("settingsExtra.factoryRecoveryLabel")}</Label>
                    <div className="relative">
                      <Input
                        leftIcon={<KeyRound />}
                        type={showFactoryRecovery ? "text" : "password"}
                        value={factoryRecoveryCode}
                        onChange={(e) => setFactoryRecoveryCode(e.target.value)}
                        placeholder={t("settingsExtra.factoryRecoveryPlaceholder")}
                        className="pr-9 font-mono"
                        clearable={false}
                        required
                      />
                      <button
                        type="button"
                        aria-label={
                          showFactoryRecovery
                            ? t("settingsExtra.factoryHideRecovery")
                            : t("settingsExtra.factoryShowRecovery")
                        }
                        aria-pressed={showFactoryRecovery}
                        onClick={() => setShowFactoryRecovery((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 text-muted-foreground hover:text-foreground"
                      >
                        {showFactoryRecovery ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <DialogFooter className="pt-2 border-t border-border/60">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setFactoryResetOpen(false)}
                  disabled={resettingFactory}
                >
                  {t("common.cancel")}
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={
                    resettingFactory || !factoryAdminPass || !factoryRecoveryCode.trim()
                  }
                >
                  {resettingFactory ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  {resettingFactory
                    ? t("settingsExtra.factoryResetting")
                    : t("settingsExtra.factoryConfirmBtn")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Regenerate Church Recovery Code Modal (Admin only) */}
      {isAdmin && (
        <Dialog open={regenRecoveryOpen} onOpenChange={setRegenRecoveryOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-primary" />
                {t("settingsExtra.regenModalTitle")}
              </DialogTitle>
              <DialogDescription>
                {generatedRecoveryCode
                  ? t("settingsExtra.regenModalDescGenerated")
                  : t("settingsExtra.regenModalDescPrompt")}
              </DialogDescription>
            </DialogHeader>

            {generatedRecoveryCode ? (
              <div className="space-y-4 py-1 text-xs">
                <div className="rounded-xl border border-primary/40 bg-primary/10 p-4 text-center space-y-2">
                  <div className="text-[10.5px] uppercase tracking-wider text-muted-foreground font-semibold">
                    {t("settingsExtra.regenNewCodeLabel")}
                  </div>
                  <div className="font-mono text-base font-bold tracking-wider select-all text-foreground">
                    {generatedRecoveryCode}
                  </div>
                </div>
                <DialogFooter className="flex items-center justify-between sm:justify-between gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(generatedRecoveryCode);
                        notifySuccess(
                          t("settingsExtra.regenCopiedTitle"),
                          t("settingsExtra.regenCopiedDesc")
                        );
                      } catch {}
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {t("settingsExtra.regenCopyBtn")}
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      setGeneratedRecoveryCode(null);
                      setRegenRecoveryOpen(false);
                    }}
                  >
                    {t("settingsExtra.regenSavedBtn")}
                  </Button>
                </DialogFooter>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleRegenerateRecoveryCode(e)}
                className="space-y-4 text-xs"
              >
                <div className="space-y-1.5">
                  <Label className="text-[11px]">{t("settingsExtra.regenAdminPassLabel")}</Label>
                  <div className="relative">
                    <Input
                      leftIcon={<Lock />}
                      type={showRegenAdminPass ? "text" : "password"}
                      value={regenAdminPass}
                      onChange={(e) => setRegenAdminPass(e.target.value)}
                      placeholder={t("settingsExtra.regenAdminPassPlaceholder")}
                      className="pr-9"
                      clearable={false}
                      autoFocus
                      required
                    />
                    <button
                      type="button"
                      aria-label={
                        showRegenAdminPass
                          ? t("settingsExtra.hidePassword")
                          : t("settingsExtra.showPassword")
                      }
                      aria-pressed={showRegenAdminPass}
                      onClick={() => setShowRegenAdminPass((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 text-muted-foreground hover:text-foreground"
                    >
                      {showRegenAdminPass ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setRegenRecoveryOpen(false)}
                    disabled={regeneratingRecovery}
                  >
                    {t("common.cancel")}
                  </Button>
                  <Button
                    type="submit"
                    disabled={regeneratingRecovery || !regenAdminPass}
                  >
                    {regeneratingRecovery ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <KeyRound className="h-3.5 w-3.5" />
                    )}
                    {regeneratingRecovery
                      ? t("settingsExtra.regenGenerating")
                      : t("settingsExtra.regenSubmitBtn")}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </DialogContent>
        </Dialog>
      )}
      {isAdmin && (
        <SongBatchImportDialog
          open={batchImportOpen}
          onOpenChange={setBatchImportOpen}
          existingSongs={batchExistingSongs}
          languages={languages}
          tones={batchTones}
          songTypes={batchSongTypes}
          onImported={async () => {
            await reloadAll();
          }}
        />
      )}
      </PageContainer>
    </div>
  );
};
