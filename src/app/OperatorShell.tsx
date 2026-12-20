import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  EyeOff,
  Globe,
  KeyRound,
  Laptop,
  Layers,
  ListMusic,
  Lock,
  LogOut,
  Menu,
  Mic2,
  Monitor,
  MonitorOff,
  Moon,
  Music,
  Palette,
  Pause,
  Play,
  Settings,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Square,
  Sun,
  Tags,
  Tv,
  User as UserIcon,
  UserCog,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { useAppStore, type ActiveNavTab } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { applyAccentPalette, getSavedAccentPalette, resolveLiveBarStyle } from "@/lib/theme";
import { resolveModuleStyle } from "@/lib/visorStyles";
import { HymnalWorkspace } from "@/features/songs/HymnalWorkspace";
import { BibleWorkspace } from "@/features/bible/BibleWorkspace";
import { AlertsWorkspace } from "@/features/alerts/AlertsWorkspace";
import { SetlistsWorkspace } from "@/features/setlists/SetlistsWorkspace";
import { StylesWorkspace } from "@/features/styles/StylesWorkspace";
import { StatsWorkspace } from "@/features/stats/StatsWorkspace";
import { SettingsWorkspace } from "@/features/settings/SettingsWorkspace";
import { CatalogWorkspace } from "@/features/catalogs/CatalogWorkspace";
import { SourcesWorkspace } from "@/features/catalogs/SourcesWorkspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { PasswordStrengthMeter, isPasswordWeak } from "@/components/ui/password-strength";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ShortcutKbd } from "@/components/ui/kbd";
import {
  comboHasModifier,
  matchesShortcutEvent,
  useShortcutsStore,
  type ShortcutActionId,
} from "@/stores/useShortcutsStore";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { MonitorDescriptor } from "@/types/models";

interface OperatorShellProps {
  onLockSession: () => void;
}

export const OperatorShell: React.FC<OperatorShellProps> = ({ onLockSession }) => {
  const {
    activeUser,
    setSession,
    cloudSyncEnabled,
    activeTab,
    navHistory,
    navHistoryIndex,
    setActiveTab,
    goBack,
    goForward,
    uiTheme,
    setUiTheme,
  } = useAppStore();

  const canGoBack = navHistoryIndex > 0;
  const canGoForward = navHistoryIndex < navHistory.length - 1;
  const prevTab = canGoBack ? navHistory[navHistoryIndex - 1] : null;
  const nextTab = canGoForward ? navHistory[navHistoryIndex + 1] : null;

  const TAB_LABELS: Record<ActiveNavTab, string> = {
    hymnal: "Himnario",
    bible: "Biblia",
    alerts: "Alertas",
    setlists: "Listas de Culto",
    styles: "Estilos",
    stats: "Estadísticas",
    authors: "Autores",
    tags: "Etiquetas",
    languages: "Idiomas",
    songTypes: "Tipos de canción",
    sources: "Fuentes",
    settings: "Configuración",
  };
  const {
    source,
    slides,
    slideIndex,
    panicMode,
    songTitle,
    preferences,
    projectorOpen,
    stageOpen,
    autoplayActive,
    setPreferences,
    setSlideLineLimits,
    setDisplayStatus,
    nextSlide,
    prevSlide,
    togglePanicMode,
    clearScreen,
    setAutoplayActive,
    broadcastNow,
  } = useProjectionStore();
  const [monitors, setMonitors] = useState<MonitorDescriptor[]>([]);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountDisplayName, setAccountDisplayName] = useState("");
  const [accountCurrentPassword, setAccountCurrentPassword] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [accountPasswordConfirm, setAccountPasswordConfirm] = useState("");
  const [accountError, setAccountError] = useState<string | null>(null);
  const [accountSaving, setAccountSaving] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem("himnario.sidebarOpen") === "true";
    } catch {
      return false;
    }
  });

  const toggleSidebar = () => {
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("himnario.sidebarOpen", String(next));
      } catch {}
      return next;
    });
  };

  // Apply saved accent palette on mount
  useEffect(() => {
    applyAccentPalette(getSavedAccentPalette());
  }, []);

  // Load user preferences, system projection limits & available monitors on login
  useEffect(() => {
    void api.getPreferences().then((prefs) => {
      setPreferences(prefs);
      setUiTheme(prefs.uiTheme);
    });
    void api.getDisplayWindowsStatus().then(([p, s]) => setDisplayStatus(p, s)).catch(() => {});
    void api.listMonitors().then(setMonitors).catch(() => {});
  }, [activeUser?.uuid]);

  // Sync admin system parameters (max chars/line & max lines/slide) on login and after leaving settings
  useEffect(() => {
    if (!activeUser?.uuid || activeTab === "settings") return;
    void api
      .listSystemParameters()
      .then((params) => {
        const charsParam = params.find((p) => p.key === "max_caracteres_linea_slide");
        const linesParam = params.find((p) => p.key === "max_lineas_por_slide");
        const chars = Number(charsParam?.value) || 30;
        const lines = Number(linesParam?.value) || 5;
        setSlideLineLimits(chars, lines);
      })
      .catch(() => {});
  }, [activeUser?.uuid, activeTab, setSlideLineLimits]);

  // Reply immediately whenever Projector or Stage window mounts and requests sync
  useEffect(() => {
    let unlistenSync: (() => void) | undefined;
    let unlistenWindows: (() => void) | undefined;
    api.listenProjectionSyncRequest(() => {
      broadcastNow();
    }).then((fn) => {
      unlistenSync = fn;
    });
    api.listenDisplayWindowsChanged(([p, s]) => {
      setDisplayStatus(p, s);
    }).then((fn) => {
      unlistenWindows = fn;
    });
    return () => {
      unlistenSync?.();
      unlistenWindows?.();
    };
  }, [broadcastNow, setDisplayStatus]);

  // Apply Light/Dark/System mode class to root HTML element (with live OS theme sync)
  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const applyTheme = () => {
      if (uiTheme === "dark") {
        root.classList.add("dark");
      } else if (uiTheme === "light") {
        root.classList.remove("dark");
      } else {
        root.classList.toggle("dark", mediaQuery.matches);
      }
    };

    applyTheme();
    if (uiTheme === "system") {
      mediaQuery.addEventListener("change", applyTheme);
      return () => mediaQuery.removeEventListener("change", applyTheme);
    }
  }, [uiTheme]);

  // Autoplay interval
  useEffect(() => {
    if (!autoplayActive || slides.length === 0) return;
    const current = slides[slideIndex];
    const secs = current?.durationSeconds ?? preferences.autoplaySeconds ?? 8;
    const id = window.setTimeout(() => {
      nextSlide();
    }, Math.max(1, secs) * 1000);
    return () => window.clearTimeout(id);
  }, [autoplayActive, slideIndex, slides, preferences.autoplaySeconds, nextSlide]);

  const {
    shortcuts,
    recording: recordingShortcut,
    loadShortcuts,
  } = useShortcutsStore();

  useEffect(() => {
    if (activeUser?.uuid) {
      void loadShortcuts();
    }
  }, [activeUser?.uuid, loadShortcuts]);

  // Global reactive keyboard shortcuts (customizable per user in Configuración → Atajos de Teclado)
  useEffect(() => {
    const focusVisibleSearchInput = () => {
      const inputs = Array.from(
        document.querySelectorAll<HTMLInputElement>(
          'input[data-global-search="true"], input[type="search"]'
        )
      );
      const visible = inputs.find((el) => {
        if (el.disabled) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      });
      if (visible) {
        visible.focus();
        visible.select();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (recordingShortcut) return;
      const target = e.target as HTMLElement | null;
      const isTyping = Boolean(
        target &&
          (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)
      );

      const canTrigger = (combo: string) => {
        if (!matchesShortcutEvent(e, combo)) return false;
        if (isTyping && !comboHasModifier(combo)) return false;
        return true;
      };

      if (canTrigger(shortcuts.focus_search)) {
        e.preventDefault();
        focusVisibleSearchInput();
      } else if ((e.metaKey && e.key === "[") || (e.altKey && e.key === "ArrowLeft")) {
        e.preventDefault();
        goBack();
      } else if ((e.metaKey && e.key === "]") || (e.altKey && e.key === "ArrowRight")) {
        e.preventDefault();
        goForward();
      } else if (canTrigger(shortcuts.next_slide)) {
        e.preventDefault();
        const navEvt = new CustomEvent<"next" | "prev">("himnario:local-visor-nav", {
          detail: "next",
          cancelable: true,
        });
        const handledByLocal = !window.dispatchEvent(navEvt);
        if (!handledByLocal) {
          nextSlide();
        }
      } else if (canTrigger(shortcuts.prev_slide)) {
        e.preventDefault();
        const navEvt = new CustomEvent<"next" | "prev">("himnario:local-visor-nav", {
          detail: "prev",
          cancelable: true,
        });
        const handledByLocal = !window.dispatchEvent(navEvt);
        if (!handledByLocal) {
          prevSlide();
        }
      } else if (
        !isTyping &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        (e.key === "ArrowUp" || e.key === "ArrowDown") &&
        target?.getAttribute("role") !== "button"
      ) {
        // Scroll control via ArrowUp/ArrowDown: prioritizes External Projector when open
        const state = useProjectionStore.getState();
        const activeMod =
          state.panicMode === "screensaver"
            ? "screensaver"
            : state.source === "alert"
              ? "alerts"
              : state.source === "bible"
                ? "bible"
                : "hymnal";
        const effectiveTarget = state.projectorOpen ? "projector" : "internal";
        const targetStyle = resolveModuleStyle(state.preferences, activeMod, effectiveTarget);
        const canScroll = !targetStyle.wordWrap;
        if (canScroll && state.slides.length > 0) {
          e.preventDefault();
          const delta = e.key === "ArrowDown" ? 0.14 : -0.14;
          state.setScrollRatio(state.scrollRatio + delta);
        }
      } else if (canTrigger(shortcuts.toggle_autoplay)) {
        e.preventDefault();
        if (slides.length > 0) setAutoplayActive(!autoplayActive);
      } else if (canTrigger(shortcuts.toggle_blackout)) {
        e.preventDefault();
        togglePanicMode("blackout");
      } else if (canTrigger(shortcuts.toggle_clear_text)) {
        e.preventDefault();
        togglePanicMode("clear_text");
      } else if (canTrigger(shortcuts.clear_screen)) {
        e.preventDefault();
        clearScreen();
      } else if (canTrigger(shortcuts.toggle_projector)) {
        e.preventDefault();
        void handleToggleProjector();
      } else if (canTrigger(shortcuts.toggle_stage)) {
        e.preventDefault();
        void handleToggleStage();
      } else if (canTrigger(shortcuts.nav_hymnal)) {
        e.preventDefault();
        setActiveTab("hymnal");
      } else if (canTrigger(shortcuts.nav_bible)) {
        e.preventDefault();
        setActiveTab("bible");
      } else if (canTrigger(shortcuts.nav_alerts)) {
        e.preventDefault();
        setActiveTab("alerts");
      } else if (canTrigger(shortcuts.nav_setlists)) {
        e.preventDefault();
        setActiveTab("setlists");
      } else if (canTrigger(shortcuts.nav_styles)) {
        e.preventDefault();
        setActiveTab("styles");
      } else if (canTrigger(shortcuts.nav_stats)) {
        e.preventDefault();
        setActiveTab("stats");
      } else if (canTrigger(shortcuts.nav_settings)) {
        e.preventDefault();
        setActiveTab("settings");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 3) {
        e.preventDefault();
        goBack();
      } else if (e.button === 4) {
        e.preventDefault();
        goForward();
      }
    };
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [
    shortcuts,
    recordingShortcut,
    goBack,
    goForward,
    nextSlide,
    prevSlide,
    slides.length,
    autoplayActive,
    setAutoplayActive,
    togglePanicMode,
    clearScreen,
    setActiveTab,
    projectorOpen,
    stageOpen,
    preferences.projectorMonitor,
    preferences.stageMonitor,
  ]);

  // Optional auto-lock by inactivity for Editor/Admin (NEVER interrupts an active live projection)
  useEffect(() => {
    if (!activeUser || activeUser.isChurchAccount || preferences.autoLockMinutes <= 0) return;
    const ms = preferences.autoLockMinutes * 60 * 1000;
    let timer = window.setTimeout(() => {
      if (panicMode !== "normal" || !projectorOpen) {
        onLockSession();
      }
    }, ms);
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (panicMode !== "normal" || !projectorOpen) {
          onLockSession();
        }
      }, ms);
    };
    window.addEventListener("mousemove", reset);
    window.addEventListener("keydown", reset);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mousemove", reset);
      window.removeEventListener("keydown", reset);
    };
  }, [activeUser, preferences.autoLockMinutes, panicMode, projectorOpen, onLockSession]);

  const handleToggleProjector = async () => {
    const [actualProj, actualStage] = await api.getDisplayWindowsStatus().catch(() => [projectorOpen, stageOpen]);
    if (actualProj) {
      await api.closeProjectorWindow();
      setDisplayStatus(false, actualStage);
    } else {
      await api.openProjectorWindow(preferences.projectorMonitor, true);
      setDisplayStatus(true, actualStage);
      window.setTimeout(() => broadcastNow(), 350);
    }
  };

  const handleToggleStage = async () => {
    const [actualProj, actualStage] = await api.getDisplayWindowsStatus().catch(() => [projectorOpen, stageOpen]);
    if (actualStage) {
      await api.closeStageWindow();
      setDisplayStatus(actualProj, false);
    } else {
      await api.openStageWindow(preferences.stageMonitor, false);
      setDisplayStatus(actualProj, true);
      window.setTimeout(() => broadcastNow(), 350);
    }
  };

  const isAdmin = activeUser?.role === "Administrator";
  const canManageCatalogs = isAdmin || activeUser?.role === "Editor";

  const mainNavItems: {
    id: ActiveNavTab;
    label: string;
    icon: React.ReactNode;
    shortcutId?: ShortcutActionId;
  }[] = [
    { id: "hymnal", label: "Himnario", icon: <Music className="h-4 w-4 shrink-0" />, shortcutId: "nav_hymnal" },
    { id: "bible", label: "Biblia", icon: <BookOpen className="h-4 w-4 shrink-0" />, shortcutId: "nav_bible" },
    { id: "alerts", label: "Alertas", icon: <Bell className="h-4 w-4 shrink-0" />, shortcutId: "nav_alerts" },
    { id: "setlists", label: "Listas de Culto", icon: <ListMusic className="h-4 w-4 shrink-0" />, shortcutId: "nav_setlists" },
    { id: "styles", label: "Estilos", icon: <Palette className="h-4 w-4 shrink-0" />, shortcutId: "nav_styles" },
    { id: "stats", label: "Estadísticas", icon: <BarChart3 className="h-4 w-4 shrink-0" />, shortcutId: "nav_stats" },
  ];

  const catalogNavItems: { id: ActiveNavTab; label: string; icon: React.ReactNode }[] = [
    { id: "authors", label: "Autores", icon: <Mic2 className="h-4 w-4 shrink-0" /> },
    { id: "tags", label: "Etiquetas", icon: <Tags className="h-4 w-4 shrink-0" /> },
    { id: "languages", label: "Idiomas", icon: <Globe className="h-4 w-4 shrink-0" /> },
    { id: "songTypes", label: "Tipos de canción", icon: <Layers className="h-4 w-4 shrink-0" /> },
    ...(isAdmin
      ? [{ id: "sources" as ActiveNavTab, label: "Fuentes", icon: <BookMarked className="h-4 w-4 shrink-0" /> }]
      : []),
  ];

  const currentSlide = slides[slideIndex];
  const liveBarStyle = resolveLiveBarStyle(preferences.liveBarStyle);
  const progressPct =
    slides.length > 0 ? Math.round(((slideIndex + 1) / slides.length) * 100) : 0;

  const activeRoleLabel = !activeUser
    ? ""
    : activeUser.isChurchAccount
      ? "Cuenta común • Visualizador"
      : activeUser.role === "Administrator"
        ? "Administrador"
        : activeUser.role === "Editor"
          ? "Editor"
          : "Visualizador";

  const openAccountModal = () => {
    if (!activeUser) return;
    setAccountDisplayName(activeUser.displayName);
    setAccountCurrentPassword("");
    setAccountPassword("");
    setAccountPasswordConfirm("");
    setAccountError(null);
    setAccountModalOpen(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (accountPassword && isPasswordWeak(accountPassword)) {
      showErrorDialog(
        "Contraseña demasiado débil",
        "Usa al menos 6 caracteres combinando mayúsculas, números o símbolos."
      );
      return;
    }
    if (accountPassword && accountPassword !== accountPasswordConfirm) {
      showErrorDialog("Contraseñas no coinciden", "Verifica que ambas contraseñas nuevas sean iguales.");
      return;
    }
    const confirmed = await confirmAction({
      title: "¿Guardar cambios de tu cuenta?",
      description: accountPassword
        ? "Se actualizará tu nombre visible y tu contraseña de acceso."
        : "Se actualizará tu nombre visible.",
      confirmLabel: "Guardar",
    });
    if (!confirmed) return;
    setAccountError(null);
    setAccountSaving(true);
    try {
      const updated = await api.updateMyAccount(
        accountDisplayName,
        accountPassword ? accountCurrentPassword : undefined,
        accountPassword || undefined
      );
      setSession(updated);
      setAccountModalOpen(false);
      notifySuccess("Cuenta actualizada", "Tus datos de perfil fueron guardados.");
    } catch (err) {
      setAccountError(String(err));
      showErrorDialog("Error al actualizar cuenta", err);
    } finally {
      setAccountSaving(false);
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-chrome text-foreground">
      {/* FIXED TOP HEADER (compact h-12 = 48px, seamlessly unified with left sidebar) */}
      <header className="h-12 pr-2.5 pl-0 flex items-center justify-between gap-3 bg-chrome shrink-0">
        {/* Left: Clickable app icon + bold uppercase title + separator + Back/Forward history controls */}
        <div className="flex items-center min-w-0">
          <button
            type="button"
            onClick={() => setActiveTab("hymnal")}
            title="Ir al Himnario"
            className="flex items-center min-w-0 pr-3 h-12 cursor-pointer hover:opacity-85 transition-opacity focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <div className="w-14 h-12 flex items-center justify-center shrink-0">
              <img
                src="/logo.png"
                alt="Himnario"
                className="h-[22px] w-[22px] rounded-sm object-contain"
              />
            </div>
            <span className="-ml-1.5 font-bold uppercase tracking-wider text-sm leading-none select-none">
              HIMNARIO
            </span>
          </button>

          <div className="h-5 w-px bg-border/80 mx-1 shrink-0" />

          <div className="flex items-center gap-0.5 pl-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  disabled={!canGoBack}
                  onClick={goBack}
                  aria-label="Página anterior"
                  className="h-8 w-8 rounded-full flex items-center justify-center bg-transparent text-foreground/80 hover:text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] disabled:opacity-30 disabled:pointer-events-none transition-all duration-150"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-2">
                <span>{prevTab ? `Atrás: ${TAB_LABELS[prevTab]}` : "Atrás"}</span>
                <ShortcutKbd combo="Alt+ArrowLeft" />
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  disabled={!canGoForward}
                  onClick={goForward}
                  aria-label="Página siguiente"
                  className="h-8 w-8 rounded-full flex items-center justify-center bg-transparent text-foreground/80 hover:text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] disabled:opacity-30 disabled:pointer-events-none transition-all duration-150"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-2">
                <span>{nextTab ? `Adelante: ${TAB_LABELS[nextTab]}` : "Adelante"}</span>
                <ShortcutKbd combo="Alt+ArrowRight" />
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        {/* Right: Uniform h-8 w-8 round icon buttons + Concentric Profile pill */}
        <div className="flex items-center gap-1">
          {/* Cloud Sync Button — ONLY rendered when compiled with feature flag `cloud-sync` */}
          {cloudSyncEnabled && (
            <Button size="sm" variant="outline" className="mr-1 h-8">
              <Cloud className="h-4 w-4" /> Sincronizar
            </Button>
          )}

          <button
            type="button"
            title={
              uiTheme === "system"
                ? "Tema: Sistema (clic para Claro)"
                : uiTheme === "light"
                  ? "Tema: Claro (clic para Oscuro)"
                  : "Tema: Oscuro (clic para Sistema)"
            }
            aria-label="Cambiar tema (Sistema, Claro, Oscuro)"
            onClick={() => {
              const next: "system" | "light" | "dark" =
                uiTheme === "system" ? "light" : uiTheme === "light" ? "dark" : "system";
              setUiTheme(next);
              const updated = { ...preferences, uiTheme: next };
              setPreferences(updated);
              void api.savePreferences(updated, false).catch(() => {});
            }}
            className="h-8 w-8 rounded-full flex items-center justify-center bg-transparent text-foreground/80 hover:text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12] transition-all duration-150"
          >
            {uiTheme === "system" ? (
              <Laptop className="h-4 w-4" />
            ) : uiTheme === "dark" ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </button>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Abrir o cerrar proyector"
                onClick={handleToggleProjector}
                className={`h-8 w-8 rounded-full flex items-center justify-center bg-transparent transition-all duration-150 ${
                  projectorOpen
                    ? "text-primary hover:bg-primary/15"
                    : "text-foreground/80 hover:text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12]"
                }`}
              >
                <Monitor className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>{projectorOpen ? "Cerrar Proyector Externo" : "Abrir Proyector Externo"}</span>
              <ShortcutKbd combo={shortcuts.toggle_projector} />
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Abrir o cerrar retorno"
                onClick={handleToggleStage}
                className={`h-8 w-8 rounded-full flex items-center justify-center bg-transparent transition-all duration-150 ${
                  stageOpen
                    ? "text-primary hover:bg-primary/15"
                    : "text-foreground/80 hover:text-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.12]"
                }`}
              >
                <Tv className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>{stageOpen ? "Cerrar Retorno de Escenario" : "Abrir Retorno de Escenario"}</span>
              <ShortcutKbd combo={shortcuts.toggle_stage} />
            </TooltipContent>
          </Tooltip>

          {activeUser && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="ml-1 h-9 p-0.5 pr-2.5 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.09] transition-all duration-150 flex items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <span className="h-8 w-8 rounded-full bg-primary/15 text-primary ring-1 ring-primary/25 flex items-center justify-center shrink-0">
                    <UserIcon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 text-left">
                    <div className="text-xs font-semibold leading-tight truncate max-w-[165px]">
                      {activeUser.displayName}
                    </div>
                    <div className="text-[10.5px] text-muted-foreground leading-tight truncate max-w-[165px]">
                      {activeRoleLabel}
                    </div>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <div className="px-3 py-2.5 flex items-center gap-2.5">
                  <span className="h-9 w-9 rounded-full bg-primary/15 text-primary ring-1 ring-primary/25 flex items-center justify-center shrink-0">
                    <UserIcon className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{activeUser.displayName}</div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      @{activeUser.username} • {activeRoleLabel}
                    </div>
                  </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={openAccountModal}>
                  <UserCog className="h-4 w-4 text-muted-foreground" />
                  <span>Editar mi cuenta</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setActiveTab("settings")} className="justify-between">
                  <span className="inline-flex items-center gap-2">
                    <Settings className="h-4 w-4 text-muted-foreground" />
                    <span>Configuración</span>
                  </span>
                  <ShortcutKbd combo={shortcuts.nav_settings} />
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={async () => {
                    const confirmed = await confirmAction({
                      title: "¿Cerrar sesión?",
                      description: "Saldrás de tu cuenta actual y volverás a la pantalla de selección de usuario.",
                      confirmLabel: "Cerrar sesión",
                      variant: "destructive",
                    });
                    if (confirmed) onLockSession();
                  }}
                  className="text-destructive focus:text-destructive focus:bg-destructive/10"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Cerrar sesión</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      {/* BODY: Unified L-shaped Sidebar + Rounded Top-Left Main Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden bg-chrome">
        <aside
          className={`${
            sidebarOpen ? "w-48" : "w-14"
          } bg-chrome flex flex-col py-2.5 px-2 gap-1.5 shrink-0 transition-[width] duration-200 overflow-hidden`}
        >
          <nav className="flex flex-col gap-1.5 overflow-y-auto">
            {mainNavItems.map((item) => {
              const active = activeTab === item.id;
              const isLiveOnProjector =
                projectorOpen &&
                panicMode === "normal" &&
                ((item.id === "hymnal" && source === "song") ||
                  (item.id === "bible" && source === "bible") ||
                  (item.id === "alerts" && source === "alert"));
              return (
                <Tooltip key={item.id}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`relative h-10 rounded-xl flex items-center transition-all duration-200 ease-out ${
                        sidebarOpen ? "px-3 gap-2.5 justify-start" : "justify-center px-0"
                      } text-xs ${
                        active
                          ? "bg-primary/20 dark:bg-primary/25 text-primary font-semibold shadow-sm"
                          : "font-medium text-muted-foreground hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-foreground"
                      }`}
                    >
                      {item.icon}
                      {sidebarOpen && <span className="truncate flex-1 text-left">{item.label}</span>}
                      {isLiveOnProjector && (
                        <span
                          aria-label="Proyectando en visor externo"
                          className={
                            sidebarOpen
                              ? "h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_7px_rgba(16,185,129,0.9)] animate-pulse shrink-0"
                              : "absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-chrome shadow-[0_0_7px_rgba(16,185,129,0.9)] animate-pulse"
                          }
                        />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="flex items-center gap-2">
                    <span>{item.label}</span>
                    {isLiveOnProjector && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 text-[10px] font-semibold">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        En vivo
                      </span>
                    )}
                    {item.shortcutId && <ShortcutKbd combo={shortcuts[item.shortcutId]} />}
                  </TooltipContent>
                </Tooltip>
              );
            })}

            {canManageCatalogs && (
              <>
                <div className="my-1.5 border-t border-border/70" />
                {catalogNavItems.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.label}
                      onClick={() => setActiveTab(item.id)}
                      className={`relative h-10 rounded-xl flex items-center transition-all duration-200 ease-out ${
                        sidebarOpen ? "px-3 gap-2.5 justify-start" : "justify-center px-0"
                      } text-xs ${
                        active
                          ? "bg-primary/20 dark:bg-primary/25 text-primary font-semibold shadow-sm"
                          : "font-medium text-muted-foreground hover:bg-black/[0.06] dark:hover:bg-white/[0.08] hover:text-foreground"
                      }`}
                    >
                      {item.icon}
                      {sidebarOpen && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </>
            )}
          </nav>

          <div className="mt-auto pt-2 border-t border-border/60">
            <button
              type="button"
              onClick={toggleSidebar}
              title={sidebarOpen ? "Contraer menú" : "Expandir menú"}
              aria-label={sidebarOpen ? "Contraer menú" : "Expandir menú"}
              className={`w-full h-10 rounded-lg flex items-center text-muted-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.10] hover:text-foreground transition-all duration-200 ease-out ${
                sidebarOpen ? "px-3 gap-2.5 justify-start" : "justify-center px-0"
              }`}
            >
              <Menu className="h-4 w-4 shrink-0" />
              {sidebarOpen && <span className="text-xs font-medium truncate">Contraer menú</span>}
            </button>
          </div>
        </aside>

        <main className="flex-1 h-full overflow-hidden relative bg-background rounded-tl-2xl border-t border-l border-border/80 shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)]">
          {/* Hymnal & Bible stay mounted in parallel so state is never lost when switching */}
          <div className={`h-full w-full ${activeTab === "hymnal" ? "block" : "hidden"}`}>
            <HymnalWorkspace />
          </div>
          <div className={`h-full w-full ${activeTab === "bible" ? "block" : "hidden"}`}>
            <BibleWorkspace />
          </div>
          <div className={`h-full w-full ${activeTab === "alerts" ? "block" : "hidden"}`}>
            <AlertsWorkspace />
          </div>
          {activeTab === "setlists" && <SetlistsWorkspace />}
          {activeTab === "styles" && <StylesWorkspace />}
          {activeTab === "stats" && <StatsWorkspace />}
          {activeTab === "authors" && canManageCatalogs && <CatalogWorkspace kind="authors" />}
          {activeTab === "tags" && canManageCatalogs && <CatalogWorkspace kind="tags" />}
          {activeTab === "languages" && canManageCatalogs && <CatalogWorkspace kind="languages" />}
          {activeTab === "songTypes" && canManageCatalogs && <CatalogWorkspace kind="songTypes" />}
          {activeTab === "sources" && isAdmin && <SourcesWorkspace />}
          {activeTab === "settings" && <SettingsWorkspace />}
        </main>
      </div>

      {/* FIXED BOTTOM LIVE PLAYER BAR (always linked to External Projector & Stage Monitor) */}
      <footer
        className={`relative h-16 px-4 flex items-center justify-between gap-4 shrink-0 overflow-hidden transition-colors duration-300 ${liveBarStyle.barClass}`}
      >
        {/* Subtle mirror top highlight sheen */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent" />
        {/* Live progress bar along the very top edge */}
        {slides.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-white/15">
            <div
              className="h-full bg-white/85 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        {/* LEFT: Now Playing / On-Air Info */}
        <div className="flex items-center gap-3 min-w-0 flex-1 max-w-[34%]">
          <div
            className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border border-white/20 ${
              panicMode === "normal" && source !== "none"
                ? "bg-white/20 shadow-inner"
                : "bg-white/10"
            }`}
          >
            {source === "alert" ? (
              <Bell className="h-5 w-5" />
            ) : source === "bible" ? (
              <BookOpen className="h-5 w-5" />
            ) : source === "song" ? (
              <Music className="h-5 w-5" />
            ) : (
              <MonitorOff className="h-5 w-5 opacity-70" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${
                  panicMode === "normal" && source !== "none"
                    ? "bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)] animate-pulse"
                    : panicMode === "blackout" || panicMode === "clear_text"
                      ? "bg-amber-300"
                      : "bg-white/40"
                }`}
              />
              <span className="text-xs font-bold truncate">
                {source === "none"
                  ? "Sin emisión activa"
                  : songTitle || currentSlide?.title || "En vivo"}
              </span>
              {panicMode !== "normal" && (
                <span className="rounded-full bg-black/30 border border-white/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide shrink-0">
                  {panicMode === "blackout"
                    ? "Negro"
                    : panicMode === "clear_text"
                      ? "Solo fondo"
                      : "En espera"}
                </span>
              )}
            </div>
            <div className="text-[11px] text-white/75 truncate mt-0.5 flex items-center gap-1.5">
              <span>
                {source === "none"
                  ? "Selecciona una canción, versículo o alerta para proyectar"
                  : currentSlide?.section ||
                    (source === "alert"
                      ? "Alerta en pantalla"
                      : source === "bible"
                        ? "Lectura bíblica"
                        : "Diapositiva")}
              </span>
              {slides.length > 0 && (
                <span className="font-mono text-white/90 font-semibold tabular-nums">
                  • {slideIndex + 1}/{slides.length}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* CENTER: Player Transport + Live Output Panic Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={prevSlide}
                disabled={slides.length === 0}
                aria-label="Diapositiva anterior"
                className="h-9 w-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 disabled:opacity-35 transition-all"
              >
                <SkipBack className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>Diapositiva anterior</span>
              <ShortcutKbd combo={shortcuts.prev_slide} />
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setAutoplayActive(!autoplayActive)}
                disabled={slides.length === 0}
                aria-label={autoplayActive ? "Pausar Autoplay" : "Iniciar Autoplay"}
                className="h-10 w-10 rounded-full flex items-center justify-center bg-white text-slate-900 hover:scale-105 active:scale-95 disabled:opacity-40 shadow-md transition-all"
              >
                {autoplayActive ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current ml-0.5" />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>{autoplayActive ? "Pausar Autoplay" : "Iniciar Autoplay"}</span>
              <ShortcutKbd combo={shortcuts.toggle_autoplay} />
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={nextSlide}
                disabled={slides.length === 0}
                aria-label="Diapositiva siguiente"
                className="h-9 w-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 disabled:opacity-35 transition-all"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>Diapositiva siguiente</span>
              <ShortcutKbd combo={shortcuts.next_slide} />
            </TooltipContent>
          </Tooltip>

          <div className="h-6 w-px bg-white/20 mx-1.5" />

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Negro total"
                onClick={() => togglePanicMode("blackout")}
                className={`h-9 w-9 rounded-full border flex items-center justify-center transition-all ${
                  panicMode === "blackout"
                    ? "bg-red-500 border-red-300 text-white shadow-sm"
                    : "bg-white/10 border-white/20 hover:bg-white/20 text-white"
                }`}
              >
                <Square className="h-4 w-4 fill-current" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>Negro total (Blackout)</span>
              <ShortcutKbd combo={shortcuts.toggle_blackout} />
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Ocultar letra / Solo fondo"
                onClick={() => togglePanicMode("clear_text")}
                className={`h-9 w-9 rounded-full border flex items-center justify-center transition-all ${
                  panicMode === "clear_text"
                    ? "bg-amber-500 border-amber-300 text-white shadow-sm"
                    : "bg-white/10 border-white/20 hover:bg-white/20 text-white"
                }`}
              >
                <EyeOff className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>Ocultar letra / Solo fondo</span>
              <ShortcutKbd combo={shortcuts.toggle_clear_text} />
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Limpiar pantalla / Salvapantallas"
                onClick={clearScreen}
                className={`h-9 w-9 rounded-full border flex items-center justify-center transition-all ${
                  panicMode === "screensaver"
                    ? "bg-white/25 border-white/40 text-white"
                    : "bg-white/10 border-white/20 hover:bg-white/20 text-white"
                }`}
              >
                <MonitorOff className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>Limpiar pantalla / Salvapantallas</span>
              <ShortcutKbd combo={shortcuts.clear_screen} />
            </TooltipContent>
          </Tooltip>
        </div>

        {/* RIGHT: Live External Projector & Stage Icon-Only Status Buttons + Monitor Selector */}
        <div className="flex items-center justify-end gap-2 flex-1 max-w-[34%]">
          {monitors.length > 1 && (
            <select
              title="Monitor de destino para el Proyector Externo"
              className="h-8 max-w-[145px] rounded-full border border-white/25 bg-black/25 px-2.5 text-[11px] text-white outline-none hover:bg-black/35 transition-colors"
              value={preferences.projectorMonitor ?? ""}
              onChange={async (e) => {
                const monitorName = e.target.value || null;
                const next = { ...preferences, projectorMonitor: monitorName };
                setPreferences(next);
                await api.savePreferences(next, false).catch(() => {});
                if (projectorOpen) {
                  await api.openProjectorWindow(monitorName, true);
                }
              }}
            >
              <option value="" className="text-foreground bg-background">
                Secundario (Auto)
              </option>
              {monitors.map((m) => (
                <option key={m.name} value={m.name} className="text-foreground bg-background">
                  {m.name} {m.isPrimary ? "(Principal)" : "(Externo)"}
                </option>
              ))}
            </select>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleToggleProjector}
                aria-label="Alternar Proyector Externo"
                className={`relative h-9 w-9 rounded-full border flex items-center justify-center transition-all ${
                  projectorOpen
                    ? "bg-emerald-500/30 border-emerald-300/70 text-white shadow-sm"
                    : "bg-white/10 border-white/20 text-white/75 hover:bg-white/20 hover:text-white"
                }`}
              >
                <Monitor className="h-4 w-4" />
                <span
                  className={`absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-slate-900/50 ${
                    projectorOpen
                      ? "bg-emerald-300 shadow-[0_0_6px_rgba(110,231,183,0.95)]"
                      : "bg-white/35"
                  }`}
                />
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>
                {projectorOpen
                  ? "Proyector Externo: ACTIVO (clic para cerrar)"
                  : "Proyector Externo: CERRADO (clic para abrir)"}
              </span>
              <ShortcutKbd combo={shortcuts.toggle_projector} />
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleToggleStage}
                aria-label="Alternar Retorno de Escenario"
                className={`relative h-9 w-9 rounded-full border flex items-center justify-center transition-all ${
                  stageOpen
                    ? "bg-emerald-500/30 border-emerald-300/70 text-white shadow-sm"
                    : "bg-white/10 border-white/20 text-white/75 hover:bg-white/20 hover:text-white"
                }`}
              >
                <Tv className="h-4 w-4" />
                <span
                  className={`absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-slate-900/50 ${
                    stageOpen
                      ? "bg-emerald-300 shadow-[0_0_6px_rgba(110,231,183,0.95)]"
                      : "bg-white/35"
                  }`}
                />
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>
                {stageOpen
                  ? "Retorno de Escenario: ACTIVO (clic para cerrar)"
                  : "Retorno de Escenario: CERRADO (clic para abrir)"}
              </span>
              <ShortcutKbd combo={shortcuts.toggle_stage} />
            </TooltipContent>
          </Tooltip>
        </div>
      </footer>

      {/* Edit My Account Drawer (shadcn/ui Sheet) */}
      <Sheet open={accountModalOpen && Boolean(activeUser)} onOpenChange={setAccountModalOpen}>
        <SheetContent side="right">
          {activeUser && (
            <>
              <SheetHeader>
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-full bg-primary/15 text-primary flex items-center justify-center shrink-0">
                    <UserCog className="h-4 w-4" />
                  </div>
                  <div>
                    <SheetTitle>Editar mi cuenta</SheetTitle>
                    <SheetDescription className="mt-1">
                      @{activeUser.username} • {activeRoleLabel}
                    </SheetDescription>
                  </div>
                </div>
              </SheetHeader>

              {activeUser.isChurchAccount ? (
                <>
                  <SheetBody>
                    <div className="rounded-xl bg-muted/60 p-4 text-xs text-muted-foreground leading-relaxed">
                      La cuenta común <strong>&quot;Mi Iglesia&quot;</strong> solo puede ser configurada por un
                      Administrador desde <strong>Configuración → Mi Iglesia</strong>.
                    </div>
                  </SheetBody>
                  <SheetFooter>
                    <Button variant="outline" size="sm" onClick={() => setAccountModalOpen(false)}>
                      Cerrar
                    </Button>
                  </SheetFooter>
                </>
              ) : (
                <form onSubmit={handleSaveAccount} className="flex-1 min-h-0 flex flex-col">
                  <SheetBody className="space-y-4">
                    {accountError && (
                      <div className="rounded-md bg-destructive/15 border border-destructive/40 px-3 py-2 text-xs text-destructive">
                        {accountError}
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <Label htmlFor="account-display-name">Nombre visible *</Label>
                      <Input
                        id="account-display-name"
                        leftIcon={<UserIcon />}
                        value={accountDisplayName}
                        onChange={(e) => setAccountDisplayName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-3 pt-3 border-t">
                      <div>
                        <div className="text-xs font-semibold">Cambiar contraseña</div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Opcional — requiere comprobar tu contraseña actual y usar una clave segura.
                        </p>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="account-current-pw">
                          Contraseña actual {accountPassword.length > 0 ? "*" : ""}
                        </Label>
                        <Input
                          id="account-current-pw"
                          leftIcon={<ShieldCheck />}
                          type="password"
                          value={accountCurrentPassword}
                          onChange={(e) => setAccountCurrentPassword(e.target.value)}
                          required={accountPassword.length > 0}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="account-new-pw">Nueva contraseña</Label>
                        <Input
                          id="account-new-pw"
                          leftIcon={<Lock />}
                          type="password"
                          value={accountPassword}
                          onChange={(e) => setAccountPassword(e.target.value)}
                        />
                      </div>
                      <PasswordStrengthMeter password={accountPassword} />
                      <div className="space-y-1.5">
                        <Label htmlFor="account-confirm-pw">
                          Confirmar nueva contraseña {accountPassword.length > 0 ? "*" : ""}
                        </Label>
                        <Input
                          id="account-confirm-pw"
                          leftIcon={<KeyRound />}
                          type="password"
                          value={accountPasswordConfirm}
                          onChange={(e) => setAccountPasswordConfirm(e.target.value)}
                          required={accountPassword.length > 0}
                        />
                        {accountPasswordConfirm && accountPassword !== accountPasswordConfirm && (
                          <p className="text-[11px] text-destructive">Las contraseñas no coinciden.</p>
                        )}
                      </div>
                    </div>
                  </SheetBody>
                  <SheetFooter>
                    <Button type="button" variant="outline" size="sm" onClick={() => setAccountModalOpen(false)}>
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={
                        accountSaving ||
                        !accountDisplayName.trim() ||
                        (accountPassword.length > 0 &&
                          (!accountCurrentPassword ||
                            isPasswordWeak(accountPassword) ||
                            accountPassword !== accountPasswordConfirm)) ||
                        (accountPassword.length === 0 && accountPasswordConfirm.length > 0)
                      }
                    >
                      {accountSaving ? "Guardando..." : "Guardar cambios"}
                    </Button>
                  </SheetFooter>
                </form>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
};
