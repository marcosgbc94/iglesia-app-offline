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
} from "lucide-react";
import { open as openFileDialog, save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { readTextFile } from "@tauri-apps/plugin-fs";
import { api } from "@/lib/tauriApi";
import { buildQrSvgDataUrl } from "@/lib/qrSvg";
import { formatBytes, formatLocalDateTimeEs } from "@/lib/utils";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import {
  ACCENT_PALETTES,
  LIVE_BAR_STYLES,
  SLIDE_TRANSITION_OPTIONS,
  applyAccentPalette,
  applyCardGradients,
  getSavedAccentPalette,
  getSavedCardGradients,
  getSavedLiveBarDock,
  getSavedLiveBarGlass,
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
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/ui/empty-state";
import { PasswordStrengthMeter, isPasswordWeak } from "@/components/ui/password-strength";
import { LyricsApiSourcesPanel } from "@/features/settings/LyricsApiSourcesPanel";
import { SongBatchImportDialog } from "@/features/songs/SongBatchImportDialog";
import { ShortcutKbd } from "@/components/ui/kbd";
import {
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  eventToShortcutCombo,
  useShortcutsStore,
  type ShortcutActionId,
} from "@/stores/useShortcutsStore";
import type {
  AutoBackupStatus,
  BibleVersion,
  FactoryDefaultItem,
  Language,
  MonitorDescriptor,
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
  | "users"
  | "parameters"
  | "lyrics_apis"
  | "bibles"
  | "backups";

export const SettingsWorkspace: React.FC = () => {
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
  const [bibles, setBibles] = useState<BibleVersion[]>([]);
  const [biblesPage, setBiblesPage] = useState(1);
  const [biblesPageSize, setBiblesPageSize] = useState(10);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [usersPage, setUsersPage] = useState(1);
  const [usersPageSize, setUsersPageSize] = useState(10);
  const [monitors, setMonitors] = useState<MonitorDescriptor[]>([]);
  const [mediaUsage, setMediaUsage] = useState<[string, number]>(["", 0]);
  const [systemParams, setSystemParams] = useState<SystemParameter[]>([]);
  const [paramDrafts, setParamDrafts] = useState<Record<string, string>>({});
  const [paramSearch, setParamSearch] = useState("");
  const [savingParams, setSavingParams] = useState(false);

  const [churchAdminPassInput, setChurchAdminPassInput] = useState("");
  const [churchPassInput, setChurchPassInput] = useState("");
  const [churchPassConfirm, setChurchPassConfirm] = useState("");
  const [includeMediaInBackup, setIncludeMediaInBackup] = useState(false);
  const [autoBackupStatus, setAutoBackupStatus] = useState<AutoBackupStatus | null>(null);
  const [runningAutoBackup, setRunningAutoBackup] = useState(false);
  const [batchImportOpen, setBatchImportOpen] = useState(false);
  const [batchExistingSongs, setBatchExistingSongs] = useState<SongSummary[]>([]);
  const [batchTones, setBatchTones] = useState<Tone[]>([]);
  const [batchSongTypes, setBatchSongTypes] = useState<SongType[]>([]);
  const [remoteStatus, setRemoteStatus] = useState<{
    running: boolean;
    port: number;
    url: string | null;
    stageUrl: string | null;
    pinEnabled: boolean;
  }>({ running: false, port: 8765, url: null, stageUrl: null, pinEnabled: false });
  const [remotePin, setRemotePin] = useState("");
  const [remoteBusy, setRemoteBusy] = useState(false);
  const [dbHealthStatus, setDbHealthStatus] = useState<string | null>(null);
  const [checkingDbHealth, setCheckingDbHealth] = useState(false);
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
    void api
      .getRemoteServerStatus()
      .then(setRemoteStatus)
      .catch(() => {});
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
  const [importingBible, setImportingBible] = useState(false);

  // Edit Bible Modal state
  const [editingBible, setEditingBible] = useState<BibleVersion | null>(null);
  const [editBibleName, setEditBibleName] = useState("");
  const [editBibleCode, setEditBibleCode] = useState("");
  const [editBibleLanguage, setEditBibleLanguage] = useState("");
  const [editBibleAttribution, setEditBibleAttribution] = useState("");
  const [editBibleCopyright, setEditBibleCopyright] = useState("");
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
        "Nueva clave de recuperación generada",
        "Guárdala en un lugar seguro. La clave anterior quedó invalidada."
      );
    } catch (err) {
      showErrorDialog("No se pudo regenerar la clave", err);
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
        "Campos obligatorios",
        "Ingresa la contraseña de administrador y la clave secreta de recuperación."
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
      showErrorDialog("No se pudo restaurar el sistema", err);
    } finally {
      setResettingFactory(false);
    }
  };

  const reloadAll = async () => {
    const [bb, langs, usersList, mons, usage, paramsList] = await Promise.all([
      api.listBibles(isAdmin),
      api.listLanguages().catch(() => []),
      isAdmin ? api.listAllUsers().catch(() => []) : api.getSetupStatus().then((s) => s.users),
      api.listMonitors().catch(() => []),
      api.getMediaLibraryUsage().catch(() => ["", 0] as [string, number]),
      isAdmin ? api.listSystemParameters().catch(() => []) : Promise.resolve([]),
    ]);
    setBibles(bb);
    setLanguages(langs);
    setUsers(usersList);
    setMonitors(mons);
    setMediaUsage(usage);
    setSystemParams(paramsList);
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
      label: "Apariencia y Tema",
      description: "Énfasis y barra reproductor",
      icon: <Palette className="h-4 w-4 shrink-0" />,
    },
    {
      id: "shortcuts",
      label: "Atajos de Teclado",
      description: "Teclas rápidas por usuario",
      icon: <Keyboard className="h-4 w-4 shrink-0" />,
    },
    {
      id: "monitors",
      label: "Monitores y Seguridad",
      description: "Pantallas y auto-bloqueo",
      icon: <Monitor className="h-4 w-4 shrink-0" />,
    },
    {
      id: "media",
      label: "Biblioteca Multimedia",
      description: "Audio y video en disco",
      icon: <HardDrive className="h-4 w-4 shrink-0" />,
    },
    {
      id: "church",
      label: "Mi Iglesia",
      description: "Datos e ingreso común",
      icon: <Church className="h-4 w-4 shrink-0" />,
      adminOnly: true,
    },
    {
      id: "users",
      label: "Usuarios",
      description: "Cuentas locales y roles",
      icon: <Users className="h-4 w-4 shrink-0" />,
      adminOnly: true,
    },
    {
      id: "parameters",
      label: "Parámetros",
      description: "Variables y valores por defecto",
      icon: <SlidersHorizontal className="h-4 w-4 shrink-0" />,
      adminOnly: true,
    },
    {
      id: "lyrics_apis",
      label: "APIs de Letras Web",
      description: "Fuentes HTTP y tiempos LRC",
      icon: <Globe className="h-4 w-4 shrink-0" />,
      adminOnly: true,
    },
    {
      id: "bibles",
      label: "Biblias Locales JSON",
      description: "Importar y activar versiones",
      icon: <BookOpen className="h-4 w-4 shrink-0" />,
      adminOnly: true,
    },
    {
      id: "backups",
      label: "Respaldos y Migración",
      description: "Exportar .zip e importar",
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
  }, [activeSection, setBreadcrumbSubLabel]);

  const handleOpenImportBibleModal = () => {
    setImportBibleName("");
    setImportBibleCode("");
    setImportBibleFilePath("");
    setImportBibleLicenseType("dominio_publico");
    setImportBibleCertified(false);
    setImportBibleOpen(true);
  };

  const handlePickBibleJsonFile = async () => {
    const file = await openFileDialog({
      multiple: false,
      filters: [{ name: "Biblia JSON", extensions: ["json"] }],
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
          setImportBibleName(stem);
        }
      }
    }
  };

  const handleOpenEditBibleModal = (b: BibleVersion) => {
    setEditingBible(b);
    setEditBibleName(b.name);
    setEditBibleCode(b.code);
    setEditBibleLanguage(b.languageName || "Español");
    setEditBibleAttribution(b.attribution ?? "");
    setEditBibleCopyright(b.copyrightNotice ?? "");
    setEditBibleActive(b.active);
  };

  const handleExportBackup = async () => {
    const out = await saveFileDialog({
      defaultPath: `himnario-respaldo-${new Date().toISOString().slice(0, 10)}.zip`,
      filters: [{ name: "Respaldo ZIP", extensions: ["zip"] }],
    });
    if (typeof out === "string") {
      try {
        const bytes = await api.exportBackup(out, includeMediaInBackup);
        notifySuccess("Respaldo exportado", `Archivo generado (${formatBytes(bytes)}).`);
      } catch (err) {
        showErrorDialog("Error al exportar respaldo", err);
      }
    }
  };

  const handleImportBackup = async () => {
    const file = await openFileDialog({
      multiple: false,
      filters: [{ name: "Respaldo", extensions: ["zip", "sqlite"] }],
    });
    if (typeof file === "string") {
      const ok = await confirmAction({
        title: "¿Importar respaldo local?",
        description: "Esto reemplazará la base de datos local actual con el respaldo seleccionado.",
        confirmLabel: "Importar respaldo",
        variant: "destructive",
      });
      if (!ok) return;
      try {
        await api.importBackup(file);
        notifySuccess(
          "Respaldo importado",
          "Reinicia la aplicación para recargar la base de datos restaurada."
        );
      } catch (err) {
        showErrorDialog("Error al importar respaldo", err);
      }
    }
  };

  const handleImportMigrationJson = async () => {
    const file = await openFileDialog({
      multiple: false,
      filters: [{ name: "Paquete JSON iglesia-app-online", extensions: ["json"] }],
    });
    if (typeof file === "string") {
      const ok = await confirmAction({
        title: "¿Importar paquete de migración?",
        description: "Se importarán las canciones del archivo JSON en la base de datos local.",
        confirmLabel: "Importar",
      });
      if (!ok) return;
      try {
        const raw = await readTextFile(file);
        const count = await api.importMigrationPackage(raw);
        notifySuccess("Migración completada", `Se importaron ${count} canciones correctamente.`);
      } catch (err) {
        showErrorDialog("Error al importar migración", err);
      }
    }
  };

  return (
    <div className="page-shell">
      <PageContainer className="flex-1 min-h-0 flex flex-col gap-5 overflow-hidden">
      <PageHeader
        icon={<Settings className="h-5 w-5" />}
        title="Configuración del Sistema"
        subtitle="Personaliza apariencia, pantallas, biblioteca local, perfiles, Biblias y respaldos"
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
                  <h2 className="text-sm font-bold">Apariencia y Tema</h2>
                </div>
                <Button
                  size="sm"
                  variant="outlinePrimary"
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: "¿Restaurar apariencia predeterminada?",
                      description:
                        "Se restablecerán el color de énfasis (Santuario), el estilo y opciones de la barra inferior, la ventana y la transición entre diapositivas a sus valores iniciales.",
                      confirmLabel: "Restaurar",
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
                    setSlideTransition("fade");
                    const next = { ...preferences, liveBarStyle: "blue_glass" as const };
                    setPreferences(next);
                    await api.savePreferences(next, false).catch(() => {});
                    notifySuccess(
                      "Apariencia restaurada",
                      "Todos los ajustes visuales volvieron a sus valores predeterminados."
                    );
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Restaurar predeterminados
                </Button>
              </div>

              <div className="p-5 space-y-6 flex-1 min-h-0 overflow-y-auto">
                {/* 1. Accent Color */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold flex items-center gap-2">
                        <Palette className="h-3.5 w-3.5 text-primary" />
                        <span>Color de Énfasis de la Interfaz</span>
                      </h3>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Define el acento principal de botones, switches, indicadores y selecciones activas.
                      </p>
                    </div>
                  </div>

                  {/* Solid accents */}
                  <div className="space-y-2">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Sólidos
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {ACCENT_PALETTES.filter((p) => p.category === "solid").map((palette) => {
                        const active = accentPalette === palette.id;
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
                              notifySuccess("Tema actualizado", `Color de énfasis cambiado a ${palette.label}.`);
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
                              <span className="truncate">{palette.label}</span>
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
                      Degradados
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {ACCENT_PALETTES.filter((p) => p.category === "gradient").map((palette) => {
                        const active = accentPalette === palette.id;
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
                                "Tema actualizado",
                                `Énfasis degradado cambiado a ${palette.label}.`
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
                              <span className="truncate">{palette.label}</span>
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
                      <span>Barra Inferior (Reproductor en Vivo)</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Elige un tema clásico o un degradado en CSS puro (sin consumo extra de recursos).
                    </p>
                  </div>

                  {/* Classic themes */}
                  <div className="space-y-2">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Clásicos
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {LIVE_BAR_STYLES.filter((s) => s.category === "classic").map((style) => {
                        const active = (preferences.liveBarStyle || "blue_glass") === style.id;
                        return (
                          <button
                            key={style.id}
                            type="button"
                            onClick={async () => {
                              const next = { ...preferences, liveBarStyle: style.id };
                              setPreferences(next);
                              await api.savePreferences(next, false).catch(() => {});
                              notifySuccess("Barra inferior actualizada", `Tema cambiado a ${style.label}.`);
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
                              <span className="truncate">{style.label}</span>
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
                      Degradados
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {LIVE_BAR_STYLES.filter((s) => s.category === "gradient").map((style) => {
                        const active = (preferences.liveBarStyle || "blue_glass") === style.id;
                        return (
                          <button
                            key={style.id}
                            type="button"
                            onClick={async () => {
                              const next = { ...preferences, liveBarStyle: style.id };
                              setPreferences(next);
                              await api.savePreferences(next, false).catch(() => {});
                              notifySuccess("Barra inferior actualizada", `Degradado cambiado a ${style.label}.`);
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
                              <span className="truncate">{style.label}</span>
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
                        <div className="text-xs font-medium">Efecto cristal (Glass)</div>
                        <p className="text-[11px] text-muted-foreground">
                          Aplica translucidez, desenfoque y brillo superior en la barra reproductora.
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
                        <div className="text-xs font-medium">Estilo Dock flotante</div>
                        <p className="text-[11px] text-muted-foreground">
                          Muestra la barra más angosta, redondeada y flotando centrada en la parte inferior.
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
                      <span>Ventana y Rendimiento Visual</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Ajusta la superficie de navegación y los efectos visuales en tarjetas.
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-background/70 divide-y divide-border/60 overflow-hidden">
                    <div className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="text-xs font-medium">Barra superior y menú lateral con fondo sólido</div>
                        <p className="text-[11px] text-muted-foreground">
                          Mantiene la navegación con su fondo diferenciado; al desactivarlo se integra al fondo general.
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
                        <div className="text-xs font-medium">Degradados y brillos en tarjetas</div>
                        <p className="text-[11px] text-muted-foreground">
                          Fondos degradados suaves y brillos en tarjetas. Desactívalo en equipos con pocos recursos gráficos.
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
                        <div className="text-xs font-medium">Modo ambiente (resplandor) en visor interno</div>
                        <p className="text-[11px] text-muted-foreground">
                          Proyecta un resplandor suave detrás del visor local usando el color o fondo activo del módulo (estilo YouTube).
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
                      <span>Transición entre Diapositivas (Visor Externo)</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Efecto visual al cambiar de diapositiva, versículo o alerta en proyección.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {SLIDE_TRANSITION_OPTIONS.map((opt) => {
                      const active = slideTransition === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setSlideTransition(opt.id);
                            notifySuccess("Transición actualizada", `Modo: ${opt.label}`);
                          }}
                          className={`rounded-xl px-3 py-2.5 text-left border transition-all ${
                            active
                              ? "border-primary bg-primary/10 ring-2 ring-primary/20 shadow-sm"
                              : "border-border/80 bg-background/80 hover:bg-accent/50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-foreground">{opt.label}</span>
                            {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                          </div>
                          <p className="text-[10.5px] text-muted-foreground mt-0.5 leading-snug">
                            {opt.description}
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
                  <h2 className="text-sm font-bold">Atajos de Teclado</h2>
                  <Badge variant="outline">Por usuario</Badge>
                </div>
                <Button
                  size="sm"
                  variant="outlinePrimary"
                  disabled={savingShortcuts}
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: "¿Restablecer atajos predeterminados?",
                      description:
                        "Todas tus teclas rápidas volverán a la configuración inicial recomendada.",
                      confirmLabel: "Restablecer",
                    });
                    if (!ok) return;
                    setSavingShortcuts(true);
                    try {
                      await resetShortcutsToDefaults();
                      setDraftShortcuts({ ...DEFAULT_SHORTCUTS });
                      notifySuccess("Atajos restablecidos", "Se restauraron las teclas predeterminadas.");
                    } catch (err) {
                      showErrorDialog("Error al restablecer atajos", err);
                    } finally {
                      setSavingShortcuts(false);
                    }
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Restablecer predeterminados
                </Button>
              </div>

              <div className="p-5 space-y-5 text-xs flex-1 min-h-0 overflow-y-auto">
                <div className="rounded-xl border border-border/70 bg-muted/20 px-4 py-3 text-muted-foreground leading-relaxed">
                  Haz clic en cualquier combinación y presiona la tecla o atajo que deseas asignar (por
                  ejemplo <ShortcutKbd combo="B" className="mx-0.5 align-middle" /> o{" "}
                  <ShortcutKbd combo="Mod+K" className="mx-0.5 align-middle" />). Los cambios se
                  reflejan inmediatamente en los tooltips y cajas de búsqueda.
                </div>

                {(["Búsqueda y Navegación", "Proyección en Vivo"] as const).map((category) => {
                  const categoryActions = SHORTCUT_ACTIONS.filter((a) => a.category === category);
                  return (
                    <section
                      key={category}
                      className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold flex items-center gap-2">
                          <Keyboard className="h-3.5 w-3.5 text-primary" />
                          <span>{category}</span>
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
                                <div className="font-semibold text-xs">{action.label}</div>
                                <div className="text-[11px] text-muted-foreground">
                                  {action.description}
                                </div>
                                {conflict && (
                                  <div className="text-[10.5px] text-amber-600 dark:text-amber-400 mt-0.5">
                                    Duplicado con &quot;{conflict.label}&quot;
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
                                title="Haz clic para cambiar esta tecla (Esc para cancelar)"
                              >
                                {isRecordingThis ? (
                                  <span>Presiona tecla...</span>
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
                      title: "¿Guardar tus atajos de teclado?",
                      description:
                        "Tus teclas personalizadas se guardarán en SQLite para tu perfil actual.",
                      confirmLabel: "Guardar atajos",
                    });
                    if (!ok) return;
                    setSavingShortcuts(true);
                    try {
                      await saveShortcuts(draftShortcuts);
                      notifySuccess(
                        "Atajos guardados",
                        "Tus teclas rápidas ya están activas en todo el sistema."
                      );
                    } catch (err) {
                      showErrorDialog("Error al guardar atajos", err);
                    } finally {
                      setSavingShortcuts(false);
                    }
                  }}
                >
                  {savingShortcuts ? "Guardando..." : "Guardar atajos"}
                </Button>
              </div>
            </div>
          )}

          {activeSection === "monitors" && (
            <div className="surface-card h-full flex flex-col">
              <div className="surface-card-header">
                <div className="flex items-center gap-2.5">
                  <Monitor className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-bold">Monitores y Seguridad de Sesión</h2>
                </div>
                <Badge variant="outline">
                  {monitors.length} {monitors.length === 1 ? "pantalla detectada" : "pantallas detectadas"}
                </Badge>
              </div>
              <div className="p-5 space-y-5 text-xs flex-1 min-h-0 overflow-y-auto">
                {/* 1. Projection Displays */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3.5">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <Monitor className="h-3.5 w-3.5 text-primary" />
                      <span>Pantallas de Proyección</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Asigna en qué monitor físico se abrirán el proyector de congregación y el retorno de escenario.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="rounded-xl border border-border/70 bg-background/70 p-3.5 space-y-2">
                      <Label className="text-xs font-semibold">Monitor Proyector Externo</Label>
                      <Select
                        value={preferences.projectorMonitor ?? "__auto__"}
                        onValueChange={async (val) => {
                          const next = {
                            ...preferences,
                            projectorMonitor: val === "__auto__" ? null : val,
                          };
                          setPreferences(next);
                          await api.savePreferences(next, false);
                          notifySuccess("Monitor actualizado", "Preferencia de Proyector Externo guardada.");
                        }}
                      >
                        <SelectTrigger className="h-9 bg-background">
                          <SelectValue placeholder="Automático (monitor secundario)" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__auto__">Automático (monitor secundario)</SelectItem>
                          {monitors.map((m) => (
                            <SelectItem key={m.name} value={m.name}>
                              {m.name} ({m.width}×{m.height}){m.isPrimary ? " [Principal]" : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="rounded-xl border border-border/70 bg-background/70 p-3.5 space-y-2">
                      <Label className="text-xs font-semibold">Monitor Retorno de Escenario</Label>
                      <Select
                        value={preferences.stageMonitor ?? "__auto__"}
                        onValueChange={async (val) => {
                          const next = {
                            ...preferences,
                            stageMonitor: val === "__auto__" ? null : val,
                          };
                          setPreferences(next);
                          await api.savePreferences(next, false);
                          notifySuccess("Monitor actualizado", "Preferencia de Retorno guardada.");
                        }}
                      >
                        <SelectTrigger className="h-9 bg-background">
                          <SelectValue placeholder="Automático" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__auto__">Automático</SelectItem>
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
                      <span>Seguridad de Sesión</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Bloquea automáticamente la consola tras un periodo sin actividad. Nunca interrumpe una proyección activa en curso.
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-background/70 px-3.5 py-3 flex items-center justify-between gap-4 flex-wrap">
                    <div className="min-w-0">
                      <div className="text-xs font-medium">Auto-bloqueo por inactividad</div>
                      <p className="text-[11px] text-muted-foreground">
                        Minutos antes de solicitar contraseña nuevamente (0 = desactivado).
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
                          <span>Valores Predeterminados de la Iglesia</span>
                        </h3>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Aplica tu apariencia y configuración de pantallas actual como base para todos los perfiles que hereden la configuración de iglesia.
                        </p>
                      </div>
                      <Button
                        size="sm"
                        onClick={async () => {
                          const ok = await confirmAction({
                            title: "¿Guardar como predeterminado de la Iglesia?",
                            description: "Los usuarios que hereden la apariencia de la iglesia usarán estos valores.",
                            confirmLabel: "Guardar",
                          });
                          if (!ok) return;
                          await api.savePreferences(preferences, true);
                          saveChurchDefaultAccentPalette(accentPalette);
                          saveChurchDefaultCardGradients(cardGradients);
                          notifySuccess(
                            "Predeterminados guardados",
                            "Se actualizaron los valores base de la iglesia (también visibles en el inicio de sesión)."
                          );
                        }}
                      >
                        Guardar como predeterminado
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
                  <h2 className="text-sm font-bold">Biblioteca Local de Audio y Video</h2>
                  <Badge variant="outline">Ocupado: {formatBytes(mediaUsage[1])}</Badge>
                </div>
                <Button
                  size="sm"
                  variant="outlinePrimary"
                  onClick={async () => {
                    try {
                      await api.openMediaLibraryFolder();
                    } catch (err) {
                      showErrorDialog("No se pudo abrir la carpeta", err);
                    }
                  }}
                >
                  <FolderOpen className="h-3.5 w-3.5" />{" "}
                  {/Mac/i.test(navigator.userAgent)
                    ? "Abrir en Finder"
                    : /Win/i.test(navigator.userAgent)
                      ? "Abrir en Explorador"
                      : "Abrir carpeta"}
                </Button>
              </div>
              <div className="p-5 space-y-5 text-xs flex-1 min-h-0 overflow-y-auto">
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <FolderOpen className="h-3.5 w-3.5 text-primary" />
                      <span>Directorio en Disco</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Los archivos adjuntados a canciones se copian localmente en subcarpetas aisladas <code>audio/</code> y <code>video/</code>.
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-background/70 px-3.5 py-3 font-mono text-xs break-all">
                    {mediaUsage[0] || "Documentos/HimnarioBiblioteca"}
                  </div>
                </section>

                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <HardDrive className="h-3.5 w-3.5 text-primary" />
                      <span>Almacenamiento Offline y Formatos Recomendados</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Todo el contenido multimedia permanece 100% local en este equipo y nunca se sube a servidores externos.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-border/70 bg-background/70 p-3.5 space-y-1">
                      <div className="font-semibold text-xs">Video de fondo y reproducción</div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        Se recomienda <strong>MP4 (H.264)</strong> en 720p o 1080p para una reproducción fluida y bajo consumo de CPU.
                      </p>
                    </div>
                    <div className="rounded-xl border border-border/70 bg-background/70 p-3.5 space-y-1">
                      <div className="font-semibold text-xs">Pistas de audio</div>
                      <p className="text-[11px] text-muted-foreground leading-relaxed">
                        Se recomienda <strong>MP3</strong> o <strong>AAC (M4A)</strong> para máxima compatibilidad y tamaño ligero en respaldos.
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
                  <h2 className="text-sm font-bold">Mi Iglesia</h2>
                </div>
                <Badge variant="secondary">Administrador</Badge>
              </div>

              <div className="p-5 space-y-5 text-xs flex-1 min-h-0 overflow-y-auto">
                {/* 1. Church Identity */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <h3 className="text-xs font-semibold flex items-center gap-2">
                        <Building2 className="h-3.5 w-3.5 text-primary" />
                        <span>Información de la Iglesia</span>
                      </h3>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Datos generales usados en la pantalla de inicio, reportes CCLI e impresiones.
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: "¿Guardar datos de Mi Iglesia?",
                          description: `Se actualizará la información de "${churchName}".`,
                          confirmLabel: "Guardar",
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
                          notifySuccess("Iglesia actualizada", "Datos guardados en SQLite.");
                        } catch (err) {
                          showErrorDialog("Error al guardar datos de iglesia", err);
                        }
                      }}
                    >
                      Guardar datos
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <label className="space-y-1.5">
                      <span className="font-medium">Nombre de la Iglesia *</span>
                      <Input leftIcon={<Church />} value={churchName} onChange={(e) => setChurchName(e.target.value)} />
                    </label>
                    <label className="space-y-1.5">
                      <span className="font-medium">Pastores o encargados</span>
                      <Input
                        leftIcon={<Users />}
                        value={churchPastor}
                        onChange={(e) => setChurchPastor(e.target.value)}
                        placeholder="Ej. Pastor Juan Pérez / Directiva"
                      />
                    </label>
                    <label className="space-y-1.5">
                      <span className="font-medium">Dirección</span>
                      <Input leftIcon={<MapPin />} value={churchAddress} onChange={(e) => setChurchAddress(e.target.value)} />
                    </label>
                    <label className="space-y-1.5">
                      <span className="font-medium">Número CCLI Iglesia</span>
                      <Input leftIcon={<Hash />} value={churchCcli} onChange={(e) => setChurchCcli(e.target.value)} />
                    </label>
                  </div>
                </section>

                {/* 2. Church Logo */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <Upload className="h-3.5 w-3.5 text-primary" />
                      <span>Logo de la Iglesia</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Se muestra en la barra superior junto a HIMNARIO, en el inicio de sesión y en el salvapantallas del proyector.
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-background/70 p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {screensaverLogo?.dataUrl ? (
                        <img
                          src={screensaverLogo.dataUrl}
                          alt="Logo iglesia"
                          className="h-12 w-12 rounded-lg border border-border bg-slate-950 object-contain p-1 shrink-0"
                        />
                      ) : (
                        <div className="h-12 w-12 rounded-lg border border-dashed border-border flex items-center justify-center text-[10px] text-muted-foreground shrink-0">
                          Logo
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-xs">
                          {screensaverLogo?.dataUrl ? "Logo cargado" : "Sin logo personalizado"}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          PNG transparente, WebP, JPG o SVG (máx. 300×300 px y 2 MB).
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {screensaverLogo?.dataUrl && (
                        <select
                          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                          value={screensaverLogo.position}
                          onChange={(e) =>
                            setScreensaverLogo({
                              ...screensaverLogo,
                              position: e.target.value as
                                | "none"
                                | "center"
                                | "top-left"
                                | "top-right"
                                | "bottom-left"
                                | "bottom-right",
                            })
                          }
                        >
                          <option value="none">No mostrar en visor externo</option>
                          <option value="center">Centrado</option>
                          <option value="top-left">Esquina superior izquierda</option>
                          <option value="top-right">Esquina superior derecha</option>
                          <option value="bottom-left">Esquina inferior izquierda</option>
                          <option value="bottom-right">Esquina inferior derecha</option>
                        </select>
                      )}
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
                              showErrorDialog("Archivo demasiado grande", "El logo debe pesar menos de 2 MB.");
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
                                    "Dimensiones excedidas",
                                    `El logo no debe superar los 300×300 px (tu imagen mide ${img.naturalWidth}×${img.naturalHeight} px).`
                                  );
                                  return;
                                }
                                setScreensaverLogo({
                                  dataUrl,
                                  position: screensaverLogo?.position ?? "center",
                                });
                                notifySuccess("Logo actualizado", "Visible en la barra superior, inicio de sesión y salvapantallas.");
                              };
                              img.onerror = () => {
                                showErrorDialog("Imagen no válida", "No se pudo leer el archivo seleccionado.");
                              };
                              img.src = dataUrl;
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                        <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-primary/50 text-primary hover:bg-primary/10 text-xs font-medium cursor-pointer transition-colors">
                          <Upload className="h-3.5 w-3.5" />
                          {screensaverLogo?.dataUrl ? "Cambiar logo" : "Subir logo"}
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
                            notifySuccess("Logo quitado", "Ya no se mostrará en el salvapantallas.");
                          }}
                        >
                          Quitar
                        </Button>
                      )}
                    </div>
                  </div>
                </section>

                {/* 3. Shared Church Account Password */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3.5">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <Lock className="h-3.5 w-3.5 text-primary" />
                      <span>Contraseña de Cuenta Común &quot;Mi Iglesia&quot;</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Por defecto permite ingreso en 1 clic sin clave. Asigna una contraseña segura o deja los campos vacíos para quitarla.
                    </p>
                  </div>
                  <form
                    className="rounded-xl border border-border/70 bg-background/70 p-3.5 space-y-3"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!churchAdminPassInput) {
                        showErrorDialog(
                          "Verificación requerida",
                          "Ingresa tu contraseña actual de administrador para continuar."
                        );
                        return;
                      }
                      const trimmed = churchPassInput.trim();
                      const hasNew = Boolean(trimmed);
                      if (hasNew && isPasswordWeak(trimmed)) {
                        showErrorDialog(
                          "Contraseña demasiado débil",
                          "Usa al menos 6 caracteres combinando mayúsculas, números o símbolos."
                        );
                        return;
                      }
                      if (hasNew && trimmed !== churchPassConfirm.trim()) {
                        showErrorDialog("Contraseñas no coinciden", "Verifica que ambas contraseñas sean iguales.");
                        return;
                      }
                      const ok = await confirmAction({
                        title: hasNew ? "¿Asignar clave a Mi Iglesia?" : "¿Quitar clave a Mi Iglesia?",
                        description: hasNew
                          ? "Se solicitará esta contraseña cada vez que alguien ingrese con la cuenta común Mi Iglesia."
                          : "La cuenta común Mi Iglesia volverá a permitir acceso en 1 clic sin contraseña.",
                        confirmLabel: "Aplicar",
                      });
                      if (!ok) return;
                      try {
                        await api.setChurchAccountPassword(churchAdminPassInput, trimmed || null);
                        setChurchAdminPassInput("");
                        setChurchPassInput("");
                        setChurchPassConfirm("");
                        notifySuccess("Cuenta Mi Iglesia actualizada", "Política de contraseña aplicada.");
                        await reloadAll();
                      } catch (err) {
                        showErrorDialog("Error al actualizar clave", err);
                      }
                    }}
                  >
                    <div className="space-y-1 max-w-sm">
                      <label className="text-xs font-medium">Tu contraseña de administrador *</label>
                      <Input
                        leftIcon={<ShieldCheck />}
                        type="password"
                        value={churchAdminPassInput}
                        onChange={(e) => setChurchAdminPassInput(e.target.value)}
                        placeholder="Confirma tu clave actual"
                        required
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
                      <div className="space-y-1">
                        <label className="text-xs font-medium">Nueva contraseña (opcional)</label>
                        <Input
                          leftIcon={<Lock />}
                          type="password"
                          value={churchPassInput}
                          onChange={(e) => setChurchPassInput(e.target.value)}
                          placeholder="Vacío para dejar en 1 clic"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium">Confirmar contraseña</label>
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
                                  (isPasswordWeak(churchPassInput.trim()) ||
                                    churchPassInput.trim() !== churchPassConfirm.trim())) ||
                                (churchPassInput.trim().length === 0 && churchPassConfirm.trim().length > 0)
                              }
                            >
                              Aplicar
                            </Button>
                          }
                        />
                      </div>
                    </div>
                    <PasswordStrengthMeter password={churchPassInput} />
                    {churchPassInput.length > 0 &&
                      churchPassConfirm.length > 0 &&
                      churchPassInput !== churchPassConfirm && (
                        <p className="text-[11px] text-destructive">Las contraseñas no coinciden.</p>
                      )}
                  </form>
                </section>

                {/* 4. Secret Recovery Code */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4">
                  <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <h3 className="text-xs font-semibold flex items-center gap-2">
                        <KeyRound className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span>Clave Secreta de Recuperación</span>
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        Se usa para restablecer la contraseña de administrador o restaurar el sistema de fábrica. Si la olvidaste, genera una nueva confirmando tu contraseña actual.
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={openRegenRecoveryModal}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Regenerar clave
                    </Button>
                  </div>
                </section>
              </div>
            </div>
          )}

          {activeSection === "users" && isAdmin && (
            <div className="surface-card h-full flex flex-col">
              <div className="surface-card-header">
                <div className="flex items-center gap-2.5">
                  <Users className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-bold">Usuarios</h2>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
                    {users.length}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="outlinePrimary"
                  onClick={() => {
                    setNewUsername("");
                    setNewDisplay("");
                    setNewPassword("");
                    setNewPasswordConfirm("");
                    setNewRole("Editor");
                    setCreateUserOpen(true);
                  }}
                >
                  <UserPlus className="h-3.5 w-3.5" /> Nuevo usuario
                </Button>
              </div>

              <div className="p-5 flex-1 min-h-0 flex flex-col overflow-hidden">
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                      <span>Cuentas Locales y Permisos</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Administra los perfiles del equipo de proyección y la política de contraseña de la cuenta común Mi Iglesia.
                    </p>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-background/70 flex-1 min-h-0 flex flex-col overflow-hidden">
                    <div className="surface-table-header grid grid-cols-[1fr_130px_110px_120px_64px]">
                      <div>Usuario</div>
                      <div>Rol</div>
                      <div className="text-center">Estado</div>
                      <div className="text-center">Acceso</div>
                      <div className="text-right">Acciones</div>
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
                                <div className="text-[11px] text-muted-foreground truncate">@{u.username}</div>
                              </div>
                            </div>
                            <div>
                              <Badge variant={u.role === "Administrator" ? "default" : "secondary"}>
                                {u.role === "Administrator"
                                  ? "Administrador"
                                  : u.role === "Editor"
                                    ? "Editor"
                                    : "Visualizador"}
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
                                {u.active ? "Activo" : "Inactivo"}
                              </span>
                            </div>
                            <div className="flex justify-center">
                              <Badge variant="outline">
                                {u.hasPassword ? "Con clave" : "1 clic"}
                              </Badge>
                            </div>
                            <div className="flex justify-end">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                title={
                                  u.isChurchAccount
                                    ? "Configurar contraseña de Mi Iglesia"
                                    : "Editar usuario"
                                }
                                aria-label={
                                  u.isChurchAccount
                                    ? "Configurar contraseña de Mi Iglesia"
                                    : `Editar usuario ${u.displayName}`
                                }
                                onClick={() => {
                                  setEditingUser(u);
                                  setEditUserDisplay(u.displayName);
                                  setEditUserRole(u.role);
                                  setEditUserActive(u.active);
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
                </section>
              </div>
            </div>
          )}

          {activeSection === "parameters" && isAdmin && (
            <div className="surface-card h-full flex flex-col">
              <div className="surface-card-header">
                <div className="flex items-center gap-2.5 min-w-0">
                  <SlidersHorizontal className="h-4 w-4 text-primary shrink-0" />
                  <h2 className="text-sm font-bold truncate">Parámetros del Sistema</h2>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
                    {systemParams.length}
                  </span>
                  <Badge variant="secondary">Solo Administrador</Badge>
                </div>
                <Button
                  size="sm"
                  variant="outlinePrimary"
                  disabled={savingParams}
                  onClick={async () => {
                    const ok = await confirmAction({
                      title: "¿Restablecer todos los parámetros?",
                      description:
                        "Todos los parámetros del sistema volverán a su valor por defecto.",
                      confirmLabel: "Restablecer",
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
                        "Parámetros restablecidos",
                        "Se restauraron todos los valores por defecto."
                      );
                    } catch (err) {
                      showErrorDialog("Error al restablecer parámetros", err);
                    } finally {
                      setSavingParams(false);
                    }
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Restablecer por defecto
                </Button>
              </div>

              <div className="p-5 space-y-4 text-xs flex-1 min-h-0 overflow-y-auto">
                <section className="rounded-xl border border-border/70 bg-muted/20 px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
                  <p className="text-[11px] text-muted-foreground max-w-lg leading-relaxed">
                    Configura los parámetros internos del sistema almacenados en SQLite. Cada
                    parámetro conserva su valor por defecto para restablecerlo cuando lo necesites.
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
                    placeholder="Filtrar parámetros..."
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
                        title="Sin parámetros coincidentes"
                        description="Prueba con otro término de búsqueda."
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
                                            Por defecto:{" "}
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
                                              <RotateCcw className="h-2.5 w-2.5" /> Restaurar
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
                                              {selectOptions.map((opt) => (
                                                <SelectItem key={opt} value={opt}>
                                                  {LIVE_BAR_STYLES.find((s) => s.id === opt)
                                                    ?.label ?? opt}
                                                </SelectItem>
                                              ))}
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
                      title: "¿Guardar parámetros del sistema?",
                      description:
                        "Se actualizarán los parámetros configurados en la base de datos local SQLite.",
                      confirmLabel: "Guardar parámetros",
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
                        "Parámetros guardados",
                        "Los parámetros del sistema fueron actualizados."
                      );
                    } catch (err) {
                      showErrorDialog("Error al guardar parámetros", err);
                    } finally {
                      setSavingParams(false);
                    }
                  }}
                >
                  {savingParams ? "Guardando..." : "Guardar parámetros"}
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
                    enabled ? "Búsqueda web activada" : "Búsqueda web desactivada",
                    enabled
                      ? "Ahora puedes buscar letras y tiempos desde el Himnario y el Editor."
                      : "Se ocultó la búsqueda de letras en la web."
                  );
                } catch (err) {
                  showErrorDialog("No se pudo actualizar el parámetro", err);
                }
              }}
            />
          )}

          {activeSection === "bibles" && isAdmin && (
            <div className="surface-card h-full flex flex-col">
              <div className="surface-card-header">
                <div className="flex items-center gap-2.5">
                  <BookOpen className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-bold">Biblias Locales JSON</h2>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground tabular-nums">
                    {bibles.length}
                  </span>
                </div>
                <Button size="sm" variant="outlinePrimary" onClick={handleOpenImportBibleModal}>
                  <Upload className="h-3.5 w-3.5" /> Importar Biblia JSON
                </Button>
              </div>
              <div className="p-5 flex-1 min-h-0 flex flex-col overflow-hidden">
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <BookOpen className="h-3.5 w-3.5 text-primary" />
                      <span>Versiones Instaladas Offline</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Activa, edita o importa traducciones bíblicas en formato JSON para proyectar sin conexión a internet.
                    </p>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-background/70 flex-1 min-h-0 flex flex-col overflow-hidden">
                    <div className="surface-table-header grid grid-cols-[1fr_130px_110px_88px]">
                      <div>Versión</div>
                      <div>Formato</div>
                      <div className="text-center">Estado</div>
                      <div className="text-right">Acciones</div>
                    </div>
                    <div className="divide-y divide-border/60 text-xs flex-1 min-h-0 overflow-y-auto">
                      {bibles.length === 0 ? (
                        <EmptyState
                          compact
                          icon={<BookOpen className="h-5 w-5" />}
                          title="Sin Biblias cargadas"
                          description="Importa una Biblia en formato JSON para indexarla offline."
                        />
                      ) : (
                        bibles
                          .slice((biblesPage - 1) * biblesPageSize, biblesPage * biblesPageSize)
                          .map((b) => (
                          <div key={b.code} className="px-4 py-3 grid grid-cols-[1fr_130px_110px_88px] items-center gap-2 hover:bg-accent/40 transition-colors">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold truncate">
                                  {b.name} <span className="text-muted-foreground">({b.code})</span>
                                </span>
                                <Badge
                                  variant={b.isPublicDomain ? "secondary" : "outline"}
                                  className="text-[10px] shrink-0"
                                >
                                  {b.isPublicDomain ? "Dominio público" : "Licenciada"}
                                </Badge>
                              </div>
                              {b.attribution && (
                                <div className="text-[11px] text-muted-foreground truncate">{b.attribution}</div>
                              )}
                              {b.certifiedAt && (
                                <div className="text-[10.5px] text-muted-foreground truncate">
                                  Certificada el {formatLocalDateTimeEs(b.certifiedAt)}
                                  {b.certifiedByName ? ` por ${b.certifiedByName}` : ""}
                                </div>
                              )}
                            </div>
                            <div className="text-[11px] text-muted-foreground font-mono">{b.format}</div>
                            <div className="flex justify-center">
                              <Switch
                                checked={b.active}
                                onCheckedChange={async (checked) => {
                                  const ok = await confirmAction({
                                    title: checked ? `¿Activar Biblia ${b.name}?` : `¿Desactivar Biblia ${b.name}?`,
                                    description: checked
                                      ? "Volverá a estar disponible en el selector de Biblia."
                                      : "Dejará de mostrarse en el selector de Biblia.",
                                    confirmLabel: checked ? "Activar" : "Desactivar",
                                  });
                                  if (!ok) return;
                                  await api.setBibleActive(b.code, checked);
                                  notifySuccess("Biblia actualizada", `${b.name} ahora está ${checked ? "Activa" : "Inactiva"}.`);
                                  await reloadAll();
                                }}
                              />
                            </div>
                            <div className="flex justify-end gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                                title="Editar Biblia"
                                onClick={() => handleOpenEditBibleModal(b)}
                              >
                                <SquarePen className="h-3.5 w-3.5" />
                              </Button>
                              {b.code !== "RV1909" && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                  title="Eliminar Biblia permanentemente"
                                  onClick={async () => {
                                    const isLicensed =
                                      !b.isPublicDomain || b.licenseType === "licenciada";
                                    if (isLicensed) {
                                      setLicenseBibleDeleteTarget(b);
                                      setLicenseBiblePassword("");
                                      return;
                                    }
                                    const ok = await confirmAction({
                                      title: `¿Eliminar permanentemente la Biblia "${b.name}"?`,
                                      description:
                                        "Se eliminarán permanentemente el archivo JSON local, todos sus libros y versículos, el índice de búsqueda FTS5 y los favoritos guardados de esta versión. Esta acción no se puede deshacer.",
                                      confirmLabel: "Eliminar permanentemente",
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
                                        "Biblia eliminada por completo",
                                        `${b.name}, sus versículos, favoritos y archivo local fueron eliminados.`
                                      );
                                      await reloadAll();
                                    } catch (err) {
                                      showErrorDialog("No se pudo eliminar la Biblia", err);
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
                </section>
              </div>
            </div>
          )}

          {activeSection === "backups" && isAdmin && (
            <div className="surface-card h-full flex flex-col">
              <div className="surface-card-header">
                <div className="flex items-center gap-2.5">
                  <Archive className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-bold">Respaldos Locales y Migración</h2>
                </div>
                <Badge variant="secondary">Portabilidad Offline</Badge>
              </div>
              <div className="p-5 space-y-5 text-xs flex-1 min-h-0 overflow-y-auto">
                {/* 1. Backup & Migration */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3.5">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <Archive className="h-3.5 w-3.5 text-primary" />
                      <span>Copia de Seguridad y Migración</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Exporta o restaura tu base de datos SQLite y Biblias locales en un paquete .zip portable.
                    </p>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-background/70 px-3.5 py-2.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-medium text-xs">Incluir biblioteca multimedia en el respaldo</div>
                      <p className="text-[11px] text-muted-foreground">
                        Incluye audios, videos y fondos locales dentro del .zip (por defecto solo BD SQLite + Biblias).
                      </p>
                    </div>
                    <Switch
                      checked={includeMediaInBackup}
                      onCheckedChange={setIncludeMediaInBackup}
                      aria-label="Incluir biblioteca multimedia"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <Button onClick={handleExportBackup} className="justify-center">
                      <Archive className="h-4 w-4" /> Exportar Respaldo (.zip)
                    </Button>
                    <Button variant="outline" onClick={handleImportBackup} className="justify-center">
                      <Upload className="h-4 w-4" /> Importar Respaldo
                    </Button>
                    <Button variant="secondary" onClick={handleImportMigrationJson} className="justify-center">
                      <Upload className="h-4 w-4" /> Migrar iglesia-app-online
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
                          showErrorDialog("No se pudo abrir el importador", err);
                        }
                      }}
                    >
                      <Upload className="h-4 w-4" /> Importar lote (.txt / XML / JSON)
                    </Button>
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
                        notifySuccess("Respaldo automático actualizado", "Preferencia guardada.");
                      } catch (err) {
                        showErrorDialog("No se pudo actualizar el respaldo automático", err);
                      }
                    };

                    return (
                      <div className="rounded-xl border border-border/70 bg-background/70 p-3.5 space-y-3">
                        <div className="flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <div className="font-semibold text-xs flex items-center gap-2">
                              <span>Respaldos automáticos rotativos</span>
                              <Badge variant={autoEnabled ? "default" : "secondary"} className="text-[10px]">
                                {autoEnabled ? "Activo" : "Desactivado"}
                              </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-0.5">
                              Guarda copias livianas (SQLite + Biblias) automáticamente al abrir la app y conserva solo las últimas {autoRetention}.
                            </p>
                          </div>
                          <Switch
                            checked={autoEnabled}
                            onCheckedChange={(checked) =>
                              void saveAutoBackupParam("respaldo_auto_habilitado", checked ? "true" : "false")
                            }
                            aria-label="Activar respaldos automáticos rotativos"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          <div className="space-y-1">
                            <Label className="text-[11px]">Frecuencia</Label>
                            <Select
                              value={autoInterval}
                              disabled={!autoEnabled}
                              onValueChange={(val) => void saveAutoBackupParam("respaldo_auto_intervalo", val)}
                            >
                              <SelectTrigger className="h-8 text-xs bg-background">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="diario">Cada día</SelectItem>
                                <SelectItem value="semanal">Cada semana</SelectItem>
                                <SelectItem value="mensual">Cada mes</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-1">
                            <Label className="text-[11px]">Copias a conservar (rotación)</Label>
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
                                    Últimas {n} copias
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
                                {autoBackupStatus.backupCount} copia(s) ({formatBytes(autoBackupStatus.totalBytes)})
                                {autoBackupStatus.lastBackupAt
                                  ? ` • Última: ${formatLocalDateTimeEs(autoBackupStatus.lastBackupAt)}`
                                  : ""}
                              </>
                            ) : (
                              "Aún no hay respaldos automáticos generados."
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
                                    "Respaldo automático creado",
                                    st.latestFile || "Copia guardada en la carpeta de respaldos."
                                  );
                                } catch (err) {
                                  showErrorDialog("Error al crear respaldo automático", err);
                                } finally {
                                  setRunningAutoBackup(false);
                                }
                              }}
                            >
                              {runningAutoBackup ? "Creando..." : "Respaldar ahora"}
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
                                  showErrorDialog("No se pudo abrir la carpeta", err);
                                }
                              }}
                            >
                              <FolderOpen className="h-3.5 w-3.5" /> Abrir carpeta
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </section>

                {/* 2. Offline LAN Remote Control Server */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-semibold flex items-center gap-2">
                        <Globe className="h-3.5 w-3.5 text-primary" />
                        <span>Control Remoto y Retorno LAN (100% Offline)</span>
                      </h3>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Escanea el QR desde tu celular o tablet en la misma red Wi-Fi. Usa <code className="font-mono">/stage</code> para retorno solo lectura de músicos.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!remoteStatus.running && (
                        <Input
                          value={remotePin}
                          onChange={(e) => setRemotePin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                          placeholder="PIN (opcional)"
                          className="w-28 h-8 text-xs font-mono text-center"
                          title="PIN opcional de 4 dígitos para proteger los controles"
                        />
                      )}
                      <Button
                        size="sm"
                        variant={remoteStatus.running ? "destructive" : "outlinePrimary"}
                        disabled={remoteBusy}
                        onClick={async () => {
                          setRemoteBusy(true);
                          try {
                            const next = remoteStatus.running
                              ? await api.stopRemoteServer()
                              : await api.startRemoteServer(8765, remotePin || null);
                            setRemoteStatus(next);
                            if (next.running) {
                              useProjectionStore.getState().broadcastNow();
                            }
                            notifySuccess(
                              next.running ? "Control remoto activado" : "Control remoto detenido",
                              next.url ? `Disponible en ${next.url}` : "El servidor local fue cerrado."
                            );
                          } catch (err) {
                            showErrorDialog("Error en Control Remoto LAN", err);
                          } finally {
                            setRemoteBusy(false);
                          }
                        }}
                      >
                        {remoteStatus.running ? "Detener servidor" : "Activar servidor LAN"}
                      </Button>
                    </div>
                  </div>
                  {remoteStatus.running && remoteStatus.url && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Operator Control QR */}
                        <div className="rounded-xl border border-primary/30 bg-background/80 p-3 flex items-center gap-3">
                          <img
                            src={buildQrSvgDataUrl(remoteStatus.url)}
                            alt="QR Control Operador"
                            className="h-28 w-28 rounded-lg border border-border bg-white p-1 shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="text-[11px] font-bold text-primary">
                              Control Operador {remoteStatus.pinEnabled ? "• PIN activo" : ""}
                            </div>
                            <div className="font-mono text-[10.5px] text-foreground truncate">
                              {remoteStatus.url}
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-6 px-2 text-[10.5px]"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(remoteStatus.url!);
                                  notifySuccess("Enlace copiado", remoteStatus.url!);
                                } catch {
                                  // ignore
                                }
                              }}
                            >
                              Copiar URL
                            </Button>
                          </div>
                        </div>

                        {/* Musicians Read-Only Stage QR */}
                        {remoteStatus.stageUrl && (
                          <div className="rounded-xl border border-amber-500/30 bg-background/80 p-3 flex items-center gap-3">
                            <img
                              src={buildQrSvgDataUrl(remoteStatus.stageUrl)}
                              alt="QR Retorno Músicos"
                              className="h-28 w-28 rounded-lg border border-border bg-white p-1 shrink-0"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="text-[11px] font-bold text-amber-500">
                                Retorno Músicos (Solo lectura)
                              </div>
                              <div className="font-mono text-[10.5px] text-foreground truncate">
                                {remoteStatus.stageUrl}
                              </div>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-6 px-2 text-[10.5px]"
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(remoteStatus.stageUrl!);
                                    notifySuccess("Enlace de retorno copiado", remoteStatus.stageUrl!);
                                  } catch {
                                    // ignore
                                  }
                                }}
                              >
                                Copiar URL
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                      <p className="text-[10.5px] text-muted-foreground">
                        Usa siempre <code className="font-mono">http://</code> (no{" "}
                        <code className="font-mono">https://</code>) en el navegador del celular o tablet conectado al mismo Wi-Fi.
                      </p>
                    </div>
                  )}
                </section>

                {/* 3. Diagnostics & System Logs */}
                <section className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3">
                  <div>
                    <h3 className="text-xs font-semibold flex items-center gap-2">
                      <Shield className="h-3.5 w-3.5 text-primary" />
                      <span>Diagnóstico y Registros del Sistema</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Comprueba la salud de la base de datos SQLite y revisa los archivos de registro diarios.
                    </p>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-background/70 divide-y divide-border/60 overflow-hidden">
                    {/* SQLite Integrity Check */}
                    <div className="px-3.5 py-3 flex items-center justify-between gap-3 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-xs">Integridad de Base de Datos (SQLite)</div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {dbHealthStatus
                            ? dbHealthStatus === "ok"
                              ? "Estado saludable (PRAGMA quick_check: ok)."
                              : `Advertencia detectada: ${dbHealthStatus}`
                            : "Verifica que la base de datos local no tenga corrupción tras cortes de energía."}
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
                              notifySuccess("Base de datos íntegra", "PRAGMA quick_check superado sin errores.");
                            } else {
                              showErrorDialog("Integridad SQLite", `Resultado: ${res}`);
                            }
                          } catch (err) {
                            showErrorDialog("Error al verificar integridad", err);
                          } finally {
                            setCheckingDbHealth(false);
                          }
                        }}
                      >
                        {checkingDbHealth ? "Verificando..." : "Verificar integridad"}
                      </Button>
                    </div>

                    {/* Local Rotating System Logs */}
                    <div className="px-3.5 py-3 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-xs">Registros del Sistema (Logs diarios)</div>
                          <div className="text-[11px] text-muted-foreground mt-0.5 truncate" title={logsInfo?.logsDir}>
                            Carpeta actual:{" "}
                            <span className="font-mono text-foreground">
                              {logsInfo?.logsDir || "Documentos/HimnarioLogs"}
                            </span>{" "}
                            {logsInfo ? `(${logsInfo.totalFiles} archivo${logsInfo.totalFiles === 1 ? "" : "s"})` : ""}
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
                                title: "Elegir carpeta para guardar los logs",
                              });
                              if (typeof picked === "string" && picked) {
                                try {
                                  const next = await api.setLogsDirectory(picked);
                                  setLogsInfo(next);
                                  notifySuccess("Carpeta de logs actualizada", next.logsDir);
                                } catch (err) {
                                  showErrorDialog("No se pudo cambiar carpeta de logs", err);
                                }
                              }
                            }}
                          >
                            Elegir carpeta
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            onClick={async () => {
                              try {
                                await api.openLogsFolder();
                              } catch (err) {
                                showErrorDialog("No se pudo abrir la carpeta", err);
                              }
                            }}
                          >
                            Abrir carpeta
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
                            {showLogViewer ? "Ocultar registros" : "Ver registros"}
                          </Button>
                        </div>
                      </div>

                      {showLogViewer && (
                        <div className="space-y-2">
                          <div className="rounded-lg border border-border bg-slate-950 text-slate-200 p-3 font-mono text-[10.5px] leading-relaxed max-h-52 overflow-y-auto whitespace-pre-wrap">
                            {logsInfo && logsInfo.recentLines.length > 0
                              ? logsInfo.recentLines.join("\n")
                              : "Sin registros aún para hoy."}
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
                                    "Logs antiguos limpiados",
                                    `Se eliminaron ${removed} archivo(s) de días anteriores.`
                                  );
                                } catch (err) {
                                  showErrorDialog("Error al limpiar logs", err);
                                }
                              }}
                            >
                              Limpiar logs antiguos
                            </Button>
                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px]"
                                onClick={() => void refreshLogsInfo()}
                              >
                                Actualizar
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
                                    notifySuccess("Logs copiados", "Últimos registros copiados al portapapeles.");
                                  } catch {
                                    // ignore
                                  }
                                }}
                              >
                                Copiar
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
                      <span>Restaurar sistema a estado de fábrica</span>
                    </h3>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Elimina canciones, listas, usuarios, configuración de iglesia y ajustes personalizados, dejando la aplicación exactamente como la primera vez con los datos por defecto. Requiere contraseña de administrador y clave secreta de recuperación.
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={openFactoryResetModal}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restaurar de fábrica
                  </Button>
                </section>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT: Floating Section Navigation Card */}
        <aside className="h-full min-h-0 overflow-hidden flex flex-col">
          <div className="surface-card h-full flex flex-col">
            <div className="surface-card-header">
              <div className="flex items-center gap-2.5">
                <Settings className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-bold">Secciones</h2>
              </div>
            </div>
            <div className="p-2.5 space-y-1 flex-1 min-h-0 overflow-y-auto">
              {visibleSections.map((sec) => {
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
                      <span title="Solo Administrador" className="shrink-0">
                        <Shield className="h-3 w-3 opacity-60" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {/* CREATE USER MODAL (shadcn/ui Dialog) */}
      <Dialog open={createUserOpen} onOpenChange={setCreateUserOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nuevo usuario</DialogTitle>
            <DialogDescription>
              Crea una cuenta local con contraseña protegida por Argon2id
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-3.5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (isPasswordWeak(newPassword)) {
                showErrorDialog(
                  "Contraseña demasiado débil",
                  "Usa al menos 6 caracteres combinando mayúsculas, números o símbolos."
                );
                return;
              }
              if (newPassword !== newPasswordConfirm) {
                showErrorDialog("Contraseñas no coinciden", "Verifica que ambas contraseñas sean iguales.");
                return;
              }
              const ok = await confirmAction({
                title: `¿Crear usuario "${newDisplay || newUsername}"?`,
                description: `Se creará una cuenta local con rol ${newRole}.`,
                confirmLabel: "Crear usuario",
              });
              if (!ok) return;
              try {
                await api.createLocalUser(newUsername, newDisplay, newPassword, newRole);
                setCreateUserOpen(false);
                notifySuccess("Usuario creado", `"${newDisplay.trim()}" ya puede iniciar sesión.`);
                await reloadAll();
              } catch (err) {
                showErrorDialog("Error al crear usuario", err);
              }
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="new-user-username">Usuario *</Label>
                <Input
                  id="new-user-username"
                  leftIcon={<AtSign />}
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="ej. juan"
                  required
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label>Rol *</Label>
                <Select value={newRole} onValueChange={(v) => setNewRole(v as UserRole)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Editor">Editor</SelectItem>
                    <SelectItem value="Administrator">Administrador</SelectItem>
                    <SelectItem value="Viewer">Visualizador</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-user-display">Nombre visible *</Label>
              <Input
                id="new-user-display"
                leftIcon={<UserIcon />}
                value={newDisplay}
                onChange={(e) => setNewDisplay(e.target.value)}
                placeholder="Ej. Juan Pérez"
                required
              />
            </div>

            <div className="space-y-2 pt-2 border-t">
              <div className="space-y-1.5">
                <Label htmlFor="new-user-pw">Contraseña *</Label>
                <Input
                  id="new-user-pw"
                  leftIcon={<Lock />}
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <PasswordStrengthMeter password={newPassword} />
              <div className="space-y-1.5">
                <Label htmlFor="new-user-pw-confirm">Confirmar contraseña *</Label>
                <Input
                  id="new-user-pw-confirm"
                  leftIcon={<KeyRound />}
                  type="password"
                  value={newPasswordConfirm}
                  onChange={(e) => setNewPasswordConfirm(e.target.value)}
                  required
                />
                {newPasswordConfirm && newPassword !== newPasswordConfirm && (
                  <p className="text-[11px] text-destructive">Las contraseñas no coinciden.</p>
                )}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateUserOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={
                  !newUsername.trim() ||
                  !newDisplay.trim() ||
                  isPasswordWeak(newPassword) ||
                  newPassword !== newPasswordConfirm
                }
              >
                <Plus className="h-3.5 w-3.5" /> Crear usuario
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
                    ? "Contraseña de cuenta Mi Iglesia"
                    : "Editar usuario"}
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
                        "Verificación requerida",
                        "Ingresa tu contraseña actual de administrador para continuar."
                      );
                      return;
                    }
                    const trimmed = editUserPassword.trim();
                    const hasNew = trimmed.length > 0;
                    if (hasNew && isPasswordWeak(trimmed)) {
                      showErrorDialog(
                        "Contraseña demasiado débil",
                        "Usa al menos 6 caracteres combinando mayúsculas, números o símbolos."
                      );
                      return;
                    }
                    if (hasNew && trimmed !== editUserPasswordConfirm.trim()) {
                      showErrorDialog(
                        "Contraseñas no coinciden",
                        "Verifica que ambas contraseñas sean iguales."
                      );
                      return;
                    }
                    const ok = await confirmAction({
                      title: hasNew
                        ? "¿Asignar contraseña a Mi Iglesia?"
                        : "¿Quitar contraseña a Mi Iglesia?",
                      description: hasNew
                        ? "Se pedirá esta contraseña al ingresar con la cuenta común Mi Iglesia."
                        : "La cuenta común Mi Iglesia volverá a permitir ingreso en 1 clic sin contraseña.",
                      confirmLabel: "Aplicar",
                    });
                    if (!ok) return;
                    try {
                      await api.setChurchAccountPassword(
                        editUserCurrentPassword,
                        hasNew ? trimmed : null
                      );
                      setEditingUser(null);
                      notifySuccess(
                        "Cuenta Mi Iglesia actualizada",
                        hasNew
                          ? "Contraseña asignada correctamente."
                          : "Se quitó la contraseña; el acceso vuelve a ser en 1 clic."
                      );
                      await reloadAll();
                    } catch (err) {
                      showErrorDialog("Error al actualizar clave de Mi Iglesia", err);
                    }
                  }}
                >
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Esta es la cuenta común de proyección (rol Visualizador). Deja la nueva contraseña vacía para permitir acceso en 1 clic, o ingresa una clave segura para protegerla.
                  </p>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-church-admin-pw">Tu contraseña de administrador *</Label>
                    <Input
                      id="edit-church-admin-pw"
                      leftIcon={<ShieldCheck />}
                      type="password"
                      value={editUserCurrentPassword}
                      onChange={(e) => setEditUserCurrentPassword(e.target.value)}
                      placeholder="Confirma tu contraseña actual"
                      required
                      autoFocus
                    />
                  </div>
                  <div className="space-y-1.5 pt-2 border-t">
                    <Label htmlFor="edit-church-new-pw">Nueva contraseña (opcional)</Label>
                    <Input
                      id="edit-church-new-pw"
                      leftIcon={<Lock />}
                      type="password"
                      value={editUserPassword}
                      onChange={(e) => setEditUserPassword(e.target.value)}
                      placeholder={
                        editingUser.hasPassword
                          ? "Nueva clave (o dejar vacío para quitarla)"
                          : "Asignar contraseña segura"
                      }
                    />
                  </div>
                  <PasswordStrengthMeter password={editUserPassword} />
                  {editUserPassword.length > 0 && (
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-church-confirm-pw">Confirmar contraseña *</Label>
                      <Input
                        id="edit-church-confirm-pw"
                        leftIcon={<KeyRound />}
                        type="password"
                        value={editUserPasswordConfirm}
                        onChange={(e) => setEditUserPasswordConfirm(e.target.value)}
                        required
                      />
                      {editUserPasswordConfirm && editUserPassword !== editUserPasswordConfirm && (
                        <p className="text-[11px] text-destructive">Las contraseñas no coinciden.</p>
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
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={
                        !editUserCurrentPassword ||
                        (editUserPassword.length > 0 &&
                          (isPasswordWeak(editUserPassword) ||
                            editUserPassword !== editUserPasswordConfirm))
                      }
                    >
                      {editUserPassword.trim() ? "Guardar contraseña" : "Dejar sin contraseña"}
                    </Button>
                  </DialogFooter>
                </form>
              ) : (
              <form
                className="space-y-3.5"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (editUserPassword && isPasswordWeak(editUserPassword)) {
                    showErrorDialog(
                      "Contraseña demasiado débil",
                      "Usa al menos 6 caracteres combinando mayúsculas, números o símbolos."
                    );
                    return;
                  }
                  if (editUserPassword && editUserPassword !== editUserPasswordConfirm) {
                    showErrorDialog("Contraseñas no coinciden", "Verifica que ambas contraseñas sean iguales.");
                    return;
                  }
                  const ok = await confirmAction({
                    title: `¿Guardar cambios de "${editUserDisplay.trim()}"?`,
                    description: editUserPassword
                      ? "Se actualizarán los datos del usuario y se cambiará su contraseña."
                      : "Se actualizarán los datos y permisos del usuario.",
                    confirmLabel: "Guardar cambios",
                  });
                  if (!ok) return;
                  try {
                    await api.updateLocalUser(
                      editingUser.uuid,
                      editUserDisplay,
                      editUserRole,
                      editUserActive,
                      editUserPassword ? editUserCurrentPassword : null,
                      editUserPassword || null
                    );
                    setEditingUser(null);
                    notifySuccess("Usuario actualizado", `Los cambios de "${editUserDisplay.trim()}" fueron guardados.`);
                    await reloadAll();
                  } catch (err) {
                    showErrorDialog("Error al actualizar usuario", err);
                  }
                }}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="edit-user-display">Nombre visible *</Label>
                  <Input
                    id="edit-user-display"
                    leftIcon={<UserIcon />}
                    value={editUserDisplay}
                    onChange={(e) => setEditUserDisplay(e.target.value)}
                    required
                    autoFocus
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Rol</Label>
                    <Select value={editUserRole} onValueChange={(v) => setEditUserRole(v as UserRole)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Editor">Editor</SelectItem>
                        <SelectItem value="Administrator">Administrador</SelectItem>
                        <SelectItem value="Viewer">Visualizador</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-1.5 self-end h-8">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-medium">Estado</span>
                      <span
                        className={`text-[10.5px] font-semibold ${
                          editUserActive
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-muted-foreground"
                        }`}
                      >
                        {editUserActive ? "Activo" : "Inactivo"}
                      </span>
                    </div>
                    <Switch checked={editUserActive} onCheckedChange={setEditUserActive} />
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t">
                  <div className="text-[11px] font-medium text-muted-foreground">
                    Cambiar contraseña (opcional — requiere comprobar la contraseña actual)
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-user-current-pw">
                      Contraseña actual {editUserPassword.length > 0 ? "*" : ""}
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
                    <Label htmlFor="edit-user-new-pw">Nueva contraseña</Label>
                    <Input
                      id="edit-user-new-pw"
                      leftIcon={<Lock />}
                      type="password"
                      value={editUserPassword}
                      onChange={(e) => setEditUserPassword(e.target.value)}
                    />
                  </div>
                  <PasswordStrengthMeter password={editUserPassword} />
                  {editUserPassword.length > 0 && (
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-user-confirm-pw">Confirmar nueva contraseña *</Label>
                      <Input
                        id="edit-user-confirm-pw"
                        leftIcon={<KeyRound />}
                        type="password"
                        value={editUserPasswordConfirm}
                        onChange={(e) => setEditUserPasswordConfirm(e.target.value)}
                        required
                      />
                      {editUserPasswordConfirm && editUserPassword !== editUserPasswordConfirm && (
                        <p className="text-[11px] text-destructive">Las contraseñas no coinciden.</p>
                      )}
                    </div>
                  )}
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" size="sm" onClick={() => setEditingUser(null)}>
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={
                      !editUserDisplay.trim() ||
                      (editUserPassword.length > 0 &&
                        (!editUserCurrentPassword ||
                          isPasswordWeak(editUserPassword) ||
                          editUserPassword !== editUserPasswordConfirm))
                    }
                  >
                    Guardar cambios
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
            <DialogTitle>Importar Biblia JSON</DialogTitle>
            <DialogDescription>
              Indexa una versión local en SQLite y FTS5 (formatos legacy_books o only_bible_flat)
            </DialogDescription>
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
                title: `¿Importar Biblia "${importBibleName.trim()}" (${importBibleCode.trim().toUpperCase()})?`,
                description: isPublic
                  ? "Se guardará en la carpeta de Biblias de dominio público (bibles/public/), se registrará tu certificación con fecha y hora, y se indexará en FTS5."
                  : "Se guardará en la carpeta separada de Biblias con licencia (bibles/licensed/), se registrará tu certificación con fecha y hora, y se indexará en FTS5.",
                confirmLabel: "Importar",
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
                  importBibleLanguage || undefined
                );
                setImportBibleOpen(false);
                notifySuccess("Biblia importada", `La versión ${code} fue indexada en FTS5.`);
                await reloadAll();
              } catch (err) {
                showErrorDialog("Error al importar Biblia JSON", err);
              } finally {
                setImportingBible(false);
              }
            }}
          >
            <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="import-bible-name">Nombre de la Biblia *</Label>
                <Input
                  id="import-bible-name"
                  leftIcon={<BookOpen />}
                  value={importBibleName}
                  onChange={(e) => setImportBibleName(e.target.value)}
                  placeholder="Ej. Reina-Valera 1960"
                  required
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="import-bible-code">Código *</Label>
                <Input
                  id="import-bible-code"
                  leftIcon={<Hash />}
                  value={importBibleCode}
                  onChange={(e) => setImportBibleCode(e.target.value.toUpperCase())}
                  placeholder="Ej. RV1960"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="import-bible-lang">Idioma *</Label>
              <Select value={importBibleLanguage} onValueChange={setImportBibleLanguage}>
                <SelectTrigger id="import-bible-lang" className="h-8 text-xs">
                  <SelectValue placeholder="Seleccionar idioma" />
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

            <div className="space-y-1.5 min-w-0">
              <Label>Archivo JSON *</Label>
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
                      Ningún archivo seleccionado (.json)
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
                  <Upload className="h-3.5 w-3.5" /> Seleccionar
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Tipo de licencia y almacenamiento *</Label>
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
                    <Globe className="h-3.5 w-3.5 text-primary" /> Dominio Público
                  </div>
                  <div className="text-[10.5px] text-muted-foreground mt-0.5">
                    Se guarda en <code className="font-mono">bibles/public/</code>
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
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" /> Con Licencia
                  </div>
                  <div className="text-[10.5px] text-muted-foreground mt-0.5">
                    Se guarda aparte en <code className="font-mono">bibles/licensed/</code>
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
                    ? "Certifico que esta Biblia es de dominio público y puede utilizarse libremente. Esta declaración quedará registrada con fecha y hora."
                    : "Certifico que esta Biblia tiene derechos de autor y que cuento con la licencia correspondiente para su uso local. Esta declaración quedará registrada con fecha y hora."}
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
                Cancelar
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
                <Upload className="h-3.5 w-3.5" /> {importingBible ? "Importando..." : "Importar Biblia"}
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
                <DialogTitle>Editar Biblia</DialogTitle>
                <DialogDescription>
                  Formato {editingBible.format} • {editingBible.code}
                </DialogDescription>
              </DialogHeader>

              <form
                className="space-y-3.5"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!editBibleName.trim() || !editBibleCode.trim()) return;
                  const ok = await confirmAction({
                    title: `¿Guardar cambios de "${editBibleName.trim()}"?`,
                    description: "Se actualizarán los datos de esta versión bíblica en SQLite.",
                    confirmLabel: "Guardar cambios",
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
                      editBibleActive
                    );
                    setEditingBible(null);
                    notifySuccess("Biblia actualizada", `Los cambios de "${editBibleName.trim()}" fueron guardados.`);
                    await reloadAll();
                  } catch (err) {
                    showErrorDialog("Error al actualizar Biblia", err);
                  } finally {
                    setSavingBible(false);
                  }
                }}
              >
                <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-bible-name">Nombre de la Biblia *</Label>
                    <Input
                      id="edit-bible-name"
                      leftIcon={<BookOpen />}
                      value={editBibleName}
                      onChange={(e) => setEditBibleName(e.target.value)}
                      required
                      autoFocus
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-bible-code">Código *</Label>
                    <Input
                      id="edit-bible-code"
                      leftIcon={<Hash />}
                      value={editBibleCode}
                      onChange={(e) => setEditBibleCode(e.target.value.toUpperCase())}
                      disabled={editingBible.code === "RV1909"}
                      title={
                        editingBible.code === "RV1909"
                          ? "El código de la versión base RV1909 no se puede modificar"
                          : undefined
                      }
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-bible-lang">Idioma</Label>
                    <Select
                      value={editBibleLanguage}
                      onValueChange={setEditBibleLanguage}
                    >
                      <SelectTrigger id="edit-bible-lang" className="h-8 text-xs">
                        <SelectValue placeholder="Seleccionar idioma" />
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
                    <span className="text-xs font-medium">Estado</span>
                    <Switch checked={editBibleActive} onCheckedChange={setEditBibleActive} />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edit-bible-attr">Atribución / Editorial</Label>
                  <Input
                    id="edit-bible-attr"
                    leftIcon={<Building2 />}
                    value={editBibleAttribution}
                    onChange={(e) => setEditBibleAttribution(e.target.value)}
                    placeholder="Opcional"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edit-bible-copy">Aviso de copyright</Label>
                  <Input
                    id="edit-bible-copy"
                    leftIcon={<Shield />}
                    value={editBibleCopyright}
                    onChange={(e) => setEditBibleCopyright(e.target.value)}
                    placeholder="Opcional"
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
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={savingBible || !editBibleName.trim() || !editBibleCode.trim()}
                  >
                    {savingBible ? "Guardando..." : "Guardar cambios"}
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
              Eliminar definitivamente por licencia
            </DialogTitle>
            <DialogDescription>
              Esta acción borrará irreversiblemente{" "}
              <strong>
                {licenseBibleDeleteTarget?.name} ({licenseBibleDeleteTarget?.code})
              </strong>
              , su archivo JSON local, todos sus versículos, índice FTS5 y favoritos. Ingresa tu
              contraseña de Administrador para confirmar.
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
                  "Biblia eliminada por licencia",
                  `${target.name} y todos sus datos fueron eliminados permanentemente.`
                );
                await reloadAll();
              } catch (err) {
                showErrorDialog("No se pudo eliminar la Biblia", err);
              } finally {
                setDeletingLicensedBible(false);
              }
            }}
            className="space-y-3"
          >
            <div className="space-y-1.5">
              <Label className="block text-xs">Contraseña de Administrador *</Label>
              <Input
                type="password"
                autoFocus
                value={licenseBiblePassword}
                onChange={(e) => setLicenseBiblePassword(e.target.value)}
                placeholder="Ingresa tu contraseña"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setLicenseBibleDeleteTarget(null)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={deletingLicensedBible || !licenseBiblePassword.trim()}
              >
                {deletingLicensedBible ? "Eliminando..." : "Eliminar definitivamente"}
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
                Restaurar sistema a estado de fábrica
              </DialogTitle>
              <DialogDescription>
                Esta acción dejará el programa exactamente como la primera vez (volverás a la pantalla de configuración inicial). Antes de borrar, se guardará un respaldo automático de seguridad en la carpeta de respaldos.
              </DialogDescription>
            </DialogHeader>

            <form
              onSubmit={(e) => void handleConfirmFactoryReset(e)}
              className="space-y-4 flex-1 min-h-0 flex flex-col overflow-hidden text-xs"
            >
              <div className="flex-1 min-h-0 overflow-y-auto space-y-4 pr-1">
                {/* Authoritative manifest of factory defaults that will be reloaded */}
                <div className="rounded-xl border border-border/80 bg-muted/30 p-3 space-y-2">
                  <div className="text-[11px] font-semibold text-foreground">
                    Datos por defecto que se recargarán automáticamente:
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
                    Verificación doble obligatoria
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px]">Contraseña actual de Administrador *</Label>
                    <div className="relative">
                      <Input
                        leftIcon={<Lock />}
                        type={showFactoryAdminPass ? "text" : "password"}
                        value={factoryAdminPass}
                        onChange={(e) => setFactoryAdminPass(e.target.value)}
                        placeholder="Tu contraseña de administrador"
                        className="pr-9"
                        required
                      />
                      <button
                        type="button"
                        aria-label={showFactoryAdminPass ? "Ocultar contraseña" : "Mostrar contraseña"}
                        aria-pressed={showFactoryAdminPass}
                        onClick={() => setShowFactoryAdminPass((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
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
                    <Label className="text-[11px]">Clave secreta de recuperación de la iglesia *</Label>
                    <div className="relative">
                      <Input
                        leftIcon={<KeyRound />}
                        type={showFactoryRecovery ? "text" : "password"}
                        value={factoryRecoveryCode}
                        onChange={(e) => setFactoryRecoveryCode(e.target.value)}
                        placeholder="Código entregado en la configuración inicial"
                        className="pr-9 font-mono"
                        required
                      />
                      <button
                        type="button"
                        aria-label={showFactoryRecovery ? "Ocultar clave de recuperación" : "Mostrar clave de recuperación"}
                        aria-pressed={showFactoryRecovery}
                        onClick={() => setShowFactoryRecovery((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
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
                  Cancelar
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
                  {resettingFactory ? "Restaurando..." : "Confirmar restauración total"}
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
                Regenerar clave de recuperación
              </DialogTitle>
              <DialogDescription>
                {generatedRecoveryCode
                  ? "Guarda esta nueva clave en un lugar seguro. Por seguridad, no volverá a mostrarse."
                  : "Ingresa tu contraseña actual de administrador para invalidar la clave anterior y generar una nueva."}
              </DialogDescription>
            </DialogHeader>

            {generatedRecoveryCode ? (
              <div className="space-y-4 py-1 text-xs">
                <div className="rounded-xl border border-primary/40 bg-primary/10 p-4 text-center space-y-2">
                  <div className="text-[10.5px] uppercase tracking-wider text-muted-foreground font-semibold">
                    Nueva clave secreta de recuperación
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
                          "Clave copiada",
                          "La nueva clave secreta se copió al portapapeles."
                        );
                      } catch {}
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copiar clave
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      setGeneratedRecoveryCode(null);
                      setRegenRecoveryOpen(false);
                    }}
                  >
                    Ya la guardé
                  </Button>
                </DialogFooter>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleRegenerateRecoveryCode(e)}
                className="space-y-4 text-xs"
              >
                <div className="space-y-1.5">
                  <Label className="text-[11px]">Contraseña actual de Administrador *</Label>
                  <div className="relative">
                    <Input
                      leftIcon={<Lock />}
                      type={showRegenAdminPass ? "text" : "password"}
                      value={regenAdminPass}
                      onChange={(e) => setRegenAdminPass(e.target.value)}
                      placeholder="Ingresa tu contraseña actual"
                      className="pr-9"
                      autoFocus
                      required
                    />
                    <button
                      type="button"
                      aria-label={showRegenAdminPass ? "Ocultar contraseña" : "Mostrar contraseña"}
                      aria-pressed={showRegenAdminPass}
                      onClick={() => setShowRegenAdminPass((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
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
                    Cancelar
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
                    {regeneratingRecovery ? "Generando..." : "Generar nueva clave"}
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
