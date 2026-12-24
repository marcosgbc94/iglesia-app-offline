import React, { useEffect, useState } from "react";
import {
  Archive,
  AtSign,
  BookOpen,
  Building2,
  Church,
  Clock,
  FolderOpen,
  Globe,
  HardDrive,
  Hash,
  Keyboard,
  KeyRound,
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
  getSavedLiveBarGlass,
  getSavedNavSolidBackground,
  saveLiveBarGlass,
  saveNavSolidBackground,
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
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/ui/empty-state";
import { PasswordStrengthMeter, isPasswordWeak } from "@/components/ui/password-strength";
import { LyricsApiSourcesPanel } from "@/features/settings/LyricsApiSourcesPanel";
import { ShortcutKbd } from "@/components/ui/kbd";
import {
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  eventToShortcutCombo,
  useShortcutsStore,
  type ShortcutActionId,
} from "@/stores/useShortcutsStore";
import type {
  BibleVersion,
  Language,
  MonitorDescriptor,
  SystemParameter,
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
  const { activeUser, church, setChurch } = useAppStore();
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
  const [accentPalette, setAccentPalette] = useState<AccentPaletteId>(() => getSavedAccentPalette());
  const [liveBarGlass, setLiveBarGlass] = useState<boolean>(() => getSavedLiveBarGlass());
  const [navSolidBackground, setNavSolidBackground] = useState<boolean>(() =>
    getSavedNavSolidBackground()
  );
  const [cardGradients, setCardGradients] = useState<boolean>(() => getSavedCardGradients());
  const [bibles, setBibles] = useState<BibleVersion[]>([]);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [monitors, setMonitors] = useState<MonitorDescriptor[]>([]);
  const [mediaUsage, setMediaUsage] = useState<[string, number]>(["", 0]);
  const [systemParams, setSystemParams] = useState<SystemParameter[]>([]);
  const [paramDrafts, setParamDrafts] = useState<Record<string, string>>({});
  const [paramSearch, setParamSearch] = useState("");
  const [savingParams, setSavingParams] = useState(false);

  const [churchPassInput, setChurchPassInput] = useState("");
  const [churchPassConfirm, setChurchPassConfirm] = useState("");
  const [includeMediaInBackup, setIncludeMediaInBackup] = useState(false);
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

  useEffect(() => {
    void api
      .getRemoteServerStatus()
      .then(setRemoteStatus)
      .catch(() => {});
    void refreshLogsInfo();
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
              </div>
              <div className="p-5 space-y-6 flex-1 min-h-0 overflow-y-auto">
                <div className="space-y-2.5">
                  <div>
                    <div className="text-xs font-semibold">Color de Énfasis de la Interfaz</div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Cambia el color primario de botones, switches, indicadores y acentos desde una paleta centralizada.
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {ACCENT_PALETTES.map((palette) => {
                      const active = accentPalette === palette.id;
                      return (
                        <button
                          key={palette.id}
                          type="button"
                          onClick={() => {
                            setAccentPalette(palette.id);
                            applyAccentPalette(palette.id);
                            notifySuccess("Tema actualizado", `Color de énfasis cambiado a ${palette.label}.`);
                          }}
                          className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium border transition-all ${
                            active
                              ? "border-primary bg-primary/15 text-primary ring-2 ring-primary/25"
                              : "border-border bg-background hover:bg-accent/60"
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full shrink-0"
                            style={{ backgroundColor: palette.swatchHex }}
                          />
                          <span>{palette.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-5 border-t space-y-2.5">
                  <div>
                    <div className="text-xs font-semibold">Estilo de la Barra Inferior (Reproductor en Vivo)</div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Persistido en la base de datos local por usuario (o heredado de la configuración de iglesia).
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {LIVE_BAR_STYLES.map((style) => {
                      const active = (preferences.liveBarStyle || "blue_glass") === style.id;
                      return (
                        <button
                          key={style.id}
                          type="button"
                          onClick={async () => {
                            const next = { ...preferences, liveBarStyle: style.id };
                            setPreferences(next);
                            await api.savePreferences(next, false).catch(() => {});
                            notifySuccess("Barra inferior actualizada", `Estilo cambiado a ${style.label}.`);
                          }}
                          className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium border transition-all ${
                            active
                              ? "border-primary bg-primary/15 text-primary ring-2 ring-primary/25"
                              : "border-border bg-background hover:bg-accent/60"
                          }`}
                        >
                          <span className={`h-3.5 w-3.5 rounded-full shrink-0 ${style.swatchClass}`} />
                          <span>{style.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2.5">
                    <div>
                      <div className="text-xs font-medium">Efecto cristal (Glass) en la barra inferior</div>
                      <p className="text-[11px] text-muted-foreground">
                        Aplica translucidez, desenfoque y brillo especular exclusivamente en la barra reproductora inferior.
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

                  <div className="mt-2.5 flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2.5">
                    <div>
                      <div className="text-xs font-medium">Barra superior y menú lateral con fondo sólido</div>
                      <p className="text-[11px] text-muted-foreground">
                        Mantiene la barra superior y el menú lateral con su fondo sólido diferenciado; al desactivarlo quedan integrados al fondo de la ventana.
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

                  <div className="mt-2.5 flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2.5">
                    <div>
                      <div className="text-xs font-medium">Degradados y brillos en tarjetas</div>
                      <p className="text-[11px] text-muted-foreground">
                        Aplica fondos degradados suaves y efectos de brillo en las tarjetas del sistema. Desactívalo para ahorrar recursos gráficos.
                      </p>
                    </div>
                    <Switch
                      checked={cardGradients}
                      onCheckedChange={(checked) => {
                        setCardGradients(checked);
                        applyCardGradients(checked);
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <div className="text-xs font-semibold">Transición entre diapositivas (Visor Externo)</div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Efecto visual al cambiar de diapositiva, versículo o alerta en proyección.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {SLIDE_TRANSITION_OPTIONS.map((opt) => {
                      const active = slideTransition === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          title={opt.description}
                          onClick={() => {
                            setSlideTransition(opt.id);
                            notifySuccess("Transición actualizada", `Modo: ${opt.label}`);
                          }}
                          className={`h-8 px-3.5 rounded-full text-xs font-medium border transition-all ${
                            active
                              ? "border-primary bg-primary text-primary-foreground shadow-sm"
                              : "border-border bg-background hover:bg-accent/60 text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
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
                <p className="text-muted-foreground">
                  Haz clic en cualquier combinación y presiona la tecla o atajo que deseas asignar (por
                  ejemplo <ShortcutKbd combo="B" className="mx-0.5 align-middle" /> o{" "}
                  <ShortcutKbd combo="Mod+K" className="mx-0.5 align-middle" />). Los cambios se
                  reflejan inmediatamente en los tooltips y cajas de búsqueda.
                </p>

                {(["Búsqueda y Navegación", "Proyección en Vivo"] as const).map((category) => {
                  const categoryActions = SHORTCUT_ACTIONS.filter((a) => a.category === category);
                  return (
                    <div key={category} className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {category}
                      </div>
                      <div className="rounded-xl border divide-y divide-border/60 overflow-hidden">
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
                              className="px-4 py-2.5 flex items-center justify-between gap-4 hover:bg-accent/30 transition-colors"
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
                    </div>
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
              </div>
              <div className="p-5 space-y-5 text-xs flex-1 min-h-0 overflow-y-auto">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Monitor Proyector Externo</Label>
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
                      <SelectTrigger className="h-9">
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

                  <div className="space-y-1.5">
                    <Label>Monitor Retorno de Escenario</Label>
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
                      <SelectTrigger className="h-9">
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

                <label className="space-y-1.5 block max-w-xs">
                  <span className="font-medium">Auto-bloqueo por inactividad (minutos, 0 = desactivado)</span>
                  <Input
                    leftIcon={<Clock />}
                    type="number"
                    min={0}
                    max={240}
                    value={preferences.autoLockMinutes}
                    onChange={async (e) => {
                      const next = { ...preferences, autoLockMinutes: Math.max(0, Number(e.target.value)) };
                      setPreferences(next);
                      await api.savePreferences(next, false);
                    }}
                  />
                  <span className="text-[11px] text-muted-foreground block">
                    Nunca interrumpe una proyección activa en curso.
                  </span>
                </label>
              </div>

              {isAdmin && (
                <div className="surface-card-footer justify-between">
                    <div>
                      <div className="text-xs font-semibold">Valores predeterminados de la Iglesia</div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Aplica tu apariencia y configuración actual como base para todos los perfiles.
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
                        notifySuccess(
                          "Predeterminados guardados",
                          "Se actualizaron los valores base de la iglesia."
                        );
                      }}
                    >
                      Guardar como predeterminado
                    </Button>
                  </div>
                )}
            </div>
          )}

          {activeSection === "media" && (
            <div className="surface-card overflow-hidden">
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
              <div className="p-5 space-y-4 text-xs">
                <div className="rounded-xl bg-muted/40 p-4 space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Directorio en disco
                  </div>
                  <div className="font-mono text-xs break-all">
                    {mediaUsage[0] || "Documentos/HimnarioBiblioteca"}
                  </div>
                </div>
                <p className="text-muted-foreground leading-relaxed">
                  Los archivos adjuntados se copian dentro de subcarpetas aisladas <code>audio/</code> y{" "}
                  <code>video/</code>. Los videos son 100% locales y nunca se suben a la nube. Para mejor
                  rendimiento en equipos de iglesia se recomienda <strong>MP4 H.264</strong> para video y{" "}
                  <strong>MP3 / AAC</strong> para audio.
                </p>
              </div>
            </div>
          )}

          {activeSection === "church" && isAdmin && (
            <div className="h-full min-h-0 overflow-y-auto space-y-5 pr-1">
              <div className="surface-card overflow-hidden">
                <div className="surface-card-header">
                  <div className="flex items-center gap-2.5">
                    <Church className="h-4 w-4 text-primary" />
                    <h2 className="text-sm font-bold">Mi Iglesia</h2>
                  </div>
                  <Badge variant="secondary">Administrador</Badge>
                </div>
                <div className="p-5 space-y-4 text-xs">
                  <div className="grid grid-cols-2 gap-4">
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

                  {/* Church Logo for Screensaver */}
                  <div className="mt-4 pt-4 border-t border-border/70 flex flex-wrap items-center justify-between gap-3">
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
                        <div className="font-semibold text-xs">Logo de la Iglesia en Salvapantallas</div>
                        <div className="text-[11px] text-muted-foreground">
                          Sube un PNG transparente o imagen para mostrarla en el salvapantallas.
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {screensaverLogo?.dataUrl && (
                        <select
                          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                          value={screensaverLogo.position}
                          onChange={(e) =>
                            setScreensaverLogo({
                              ...screensaverLogo,
                              position: e.target.value as "center" | "bottom-right" | "top-left",
                            })
                          }
                        >
                          <option value="center">Centrado</option>
                          <option value="bottom-right">Esquina inferior derecha</option>
                          <option value="top-left">Esquina superior izquierda</option>
                        </select>
                      )}
                      <label className="inline-flex">
                        <input
                          type="file"
                          accept="image/png,image/webp,image/jpeg,image/svg+xml"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (file.size > 2 * 1024 * 1024) {
                              showErrorDialog("Archivo demasiado grande", "El logo debe pesar menos de 2 MB.");
                              return;
                            }
                            const reader = new FileReader();
                            reader.onload = () => {
                              if (typeof reader.result === "string") {
                                setScreensaverLogo({
                                  dataUrl: reader.result,
                                  position: screensaverLogo?.position ?? "center",
                                });
                                notifySuccess("Logo actualizado", "Visible en el salvapantallas.");
                              }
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
                </div>
                <div className="surface-card-footer">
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
                    Guardar cambios
                  </Button>
                </div>
              </div>

              <div className="surface-card overflow-hidden">
                <div className="surface-card-header">
                  <div className="flex items-center gap-2.5">
                    <KeyRound className="h-4 w-4 text-primary" />
                    <h2 className="text-sm font-bold">Contraseña de cuenta común &quot;Mi Iglesia&quot;</h2>
                  </div>
                </div>
                <form
                  className="p-5 space-y-3 text-xs"
                  onSubmit={async (e) => {
                    e.preventDefault();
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
                      await api.setChurchAccountPassword(trimmed || null);
                      setChurchPassInput("");
                      setChurchPassConfirm("");
                      notifySuccess("Cuenta Mi Iglesia actualizada", "Política de contraseña aplicada.");
                      await reloadAll();
                    } catch (err) {
                      showErrorDialog("Error al actualizar clave", err);
                    }
                  }}
                >
                  <p className="text-muted-foreground">
                    Por defecto permite ingreso en 1 clic sin clave. Puedes asignarle una contraseña segura o dejar los campos vacíos para quitarla.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
                    <div className="space-y-1">
                      <label className="text-xs font-medium">Nueva contraseña</label>
                      <Input
                        leftIcon={<Lock />}
                        type="password"
                        value={churchPassInput}
                        onChange={(e) => setChurchPassInput(e.target.value)}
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

                <div className="surface-table-header grid grid-cols-[1fr_130px_110px_130px_70px]">
                  <div>Usuario</div>
                  <div>Rol</div>
                  <div className="text-center">Estado</div>
                  <div className="text-center">Acceso</div>
                  <div className="text-right">Acciones</div>
                </div>
                <div className="divide-y divide-border/60 text-xs flex-1 min-h-0 overflow-y-auto">
                  {users.map((u) => (
                    <div
                      key={u.uuid}
                      className="px-5 py-3 grid grid-cols-[1fr_130px_110px_130px_70px] items-center gap-2 hover:bg-accent/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">{u.displayName}</div>
                        <div className="text-[11px] text-muted-foreground">@{u.username}</div>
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
                        {!u.isChurchAccount && (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            title="Editar usuario"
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
                            <SquarePen className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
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

              <div className="p-5 space-y-5 text-xs flex-1 min-h-0 overflow-y-auto">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <p className="text-muted-foreground max-w-lg">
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
                    groupClassName="w-64 rounded-full"
                    value={paramSearch}
                    onChange={(e) => setParamSearch(e.target.value)}
                    placeholder="Filtrar parámetros..."
                  />
                </div>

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
                  bibles.map((b) => (
                    <div key={b.code} className="px-5 py-3 grid grid-cols-[1fr_130px_110px_88px] items-center gap-2 hover:bg-accent/40 transition-colors">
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
            </div>
          )}

          {activeSection === "backups" && isAdmin && (
            <div className="surface-card overflow-hidden">
              <div className="surface-card-header">
                <div className="flex items-center gap-2.5">
                  <Archive className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-bold">Respaldos Locales y Migración</h2>
                </div>
                <Badge variant="secondary">Portabilidad Offline</Badge>
              </div>
              <div className="p-5 space-y-5 text-xs">
                <div className="flex items-center justify-between rounded-xl bg-muted/40 px-4 py-3">
                  <div>
                    <div className="font-semibold">Incluir biblioteca multimedia en el respaldo</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      Incluye audios, videos y fondos locales dentro del paquete .zip (por defecto solo BD SQLite + Biblias).
                    </div>
                  </div>
                  <Switch
                    checked={includeMediaInBackup}
                    onCheckedChange={setIncludeMediaInBackup}
                    aria-label="Incluir biblioteca multimedia"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <Button onClick={handleExportBackup} className="justify-center">
                    <Archive className="h-4 w-4" /> Exportar Respaldo (.zip)
                  </Button>
                  <Button variant="outline" onClick={handleImportBackup} className="justify-center">
                    <Upload className="h-4 w-4" /> Importar Respaldo
                  </Button>
                  <Button variant="secondary" onClick={handleImportMigrationJson} className="justify-center">
                    <Upload className="h-4 w-4" /> Migrar iglesia-app-online
                  </Button>
                </div>

                {/* Offline LAN Remote Control Server */}
                <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-xs">Control Remoto y Retorno LAN (100% Offline)</div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        Escanea el código QR desde tu celular o tablet en la misma red Wi-Fi. Usa <code className="font-mono">/stage</code> para retorno solo lectura de músicos.
                      </div>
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
                        <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 flex items-center gap-3">
                          <img
                            src={buildQrSvgDataUrl(remoteStatus.url)}
                            alt="QR Control Operador"
                            className="h-20 w-20 rounded-md border border-border bg-white p-1 shrink-0"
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
                          <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 flex items-center gap-3">
                            <img
                              src={buildQrSvgDataUrl(remoteStatus.stageUrl)}
                              alt="QR Retorno Músicos"
                              className="h-20 w-20 rounded-md border border-border bg-white p-1 shrink-0"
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
                </div>

                {/* SQLite Integrity Check */}
                <div className="rounded-xl border border-border/80 bg-muted/20 p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-xs">Integridad de Base de Datos (SQLite)</div>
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
                <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-xs">Registros del Sistema (Logs diarios)</div>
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
                <DialogTitle>Editar usuario</DialogTitle>
                <DialogDescription>@{editingUser.username}</DialogDescription>
              </DialogHeader>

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
                  <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3 py-1.5 self-end h-8">
                    <span className="text-xs font-medium">Estado</span>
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
      </PageContainer>
    </div>
  );
};
