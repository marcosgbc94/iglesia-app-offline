import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  BarChart3,
  BatteryMedium,
  Bell,
  BookMarked,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Compass,
  Disc3,
  EyeOff,
  Film,
  Globe,
  Home,
  Info,
  Keyboard,
  KeyRound,
  Laptop,
  Layers,
  ListMusic,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  MessageSquareText,
  Mic2,
  Monitor,
  MonitorOff,
  Moon,
  Music,
  Palette,
  Pause,
  Play,
  Power,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Square,
  Sun,
  Tags,
  Timer,
  Tv,
  User as UserIcon,
  UserCog,
  Volume2,
  VolumeX,
  X,
  Youtube,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { useT } from "@/i18n";
import { useAppStore, type ActiveNavTab } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import {
  applyAccentPalette,
  applyCardGradients,
  getSavedAccentPalette,
  getSavedCardGradients,
  getSavedLiveBarDock,
  getSavedLiveBarGlass,
  getSavedNavSolidBackground,
  resolveLiveBarStyle,
} from "@/lib/theme";
import { formatMediaTime } from "@/lib/mediaUrl";
import {
  activateLowPowerProfile,
  useBatteryStatus,
  useLowPowerMode,
} from "@/lib/usePowerStatus";
import { resolveModuleStyle } from "@/lib/visorStyles";
import { DashboardWorkspace } from "@/features/dashboard/DashboardWorkspace";
import { HymnalWorkspace } from "@/features/songs/HymnalWorkspace";
import { BibleWorkspace } from "@/features/bible/BibleWorkspace";
import { AlertsWorkspace } from "@/features/alerts/AlertsWorkspace";

const SetlistsWorkspace = lazy(() =>
  import("@/features/setlists/SetlistsWorkspace").then((m) => ({ default: m.SetlistsWorkspace }))
);
const StylesWorkspace = lazy(() =>
  import("@/features/styles/StylesWorkspace").then((m) => ({ default: m.StylesWorkspace }))
);
const StatsWorkspace = lazy(() =>
  import("@/features/stats/StatsWorkspace").then((m) => ({ default: m.StatsWorkspace }))
);
const SettingsWorkspace = lazy(() =>
  import("@/features/settings/SettingsWorkspace").then((m) => ({ default: m.SettingsWorkspace }))
);
const CatalogWorkspace = lazy(() =>
  import("@/features/catalogs/CatalogWorkspace").then((m) => ({ default: m.CatalogWorkspace }))
);
const SourcesWorkspace = lazy(() =>
  import("@/features/catalogs/SourcesWorkspace").then((m) => ({ default: m.SourcesWorkspace }))
);
const ShortcutsGuideDialog = lazy(() =>
  import("@/components/live/ShortcutsGuideDialog").then((m) => ({
    default: m.ShortcutsGuideDialog,
  }))
);
const AboutLegalDialog = lazy(() =>
  import("@/components/legal/AboutLegalDialog").then((m) => ({ default: m.AboutLegalDialog }))
);
import { Button, RoundIconButton } from "@/components/ui/button";
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { PageContainer } from "@/components/ui/page-container";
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
import { Popover } from "@/components/ui/popover";
import { GlobalContextMenuHost } from "@/components/ui/context-menu";
import {
  CountdownPopoverContent,
  GlobalCommandPalette,
  LowerThirdPopoverContent,
  StageMessagePopoverContent,
} from "@/components/live/LiveToolsOverlay";
import {
  OnboardingTour,
  hasCompletedTour,
  markTourCompleted,
} from "@/components/live/OnboardingTour";
import { SongAvatar } from "@/components/songs/SongAvatar";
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
  const { t, locale } = useT();
  const {
    activeUser,
    setSession,
    cloudSyncEnabled,
    activeTab,
    selectedSongUuid,
    navHistory,
    navHistoryIndex,
    setActiveTab,
    openSettingsSection,
    goBack,
    goForward,
    uiTheme,
    setUiTheme,
    breadcrumbSubLabel,
  } = useAppStore();

  const canGoBack = navHistoryIndex > 0;
  const canGoForward = navHistoryIndex < navHistory.length - 1;
  const prevTab = canGoBack ? navHistory[navHistoryIndex - 1] : null;
  const nextTab = canGoForward ? navHistory[navHistoryIndex + 1] : null;

  const TAB_LABELS: Record<ActiveNavTab, string> = {
    dashboard: t("nav.dashboard"),
    hymnal: t("nav.hymnal"),
    bible: t("nav.bible"),
    alerts: t("nav.alerts"),
    setlists: t("nav.setlists"),
    styles: t("nav.styles"),
    stats: t("nav.stats"),
    authors: t("nav.authors"),
    tags: t("nav.tags"),
    languages: t("nav.languages"),
    songTypes: t("nav.songTypes"),
    musicGenres: t("nav.musicGenres"),
    sources: t("nav.sources"),
    settings: t("nav.settings"),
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
    autoplayRemainingSeconds,
    mediaOverlay,
    songTypeColor,
    songIsMix,
    lowerThird,
    stageMessage,
    countdown,
    screensaverLogo,
    songAudioState,
    songVideoState,
    audioOutputInfo,
    setlistPlayback,
    setPreferences,
    setSlideLineLimits,
    setPlayMediaOnAllVisors,
    setDisplayStatus,
    goToSlide,
    nextSlide,
    prevSlide,
    togglePanicMode,
    clearScreen,
    setAutoplayActive,
    setAutoplayRemainingSeconds,
    updateMediaOverlay,
    clearMediaOverlay,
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
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [commandPaletteSeedQuery, setCommandPaletteSeedQuery] = useState("");
  const [lowerThirdOpen, setLowerThirdOpen] = useState(false);
  const [stageMessageOpen, setStageMessageOpen] = useState(false);
  const [countdownOpen, setCountdownOpen] = useState(false);
  const [shortcutsGuideOpen, setShortcutsGuideOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [aboutLegalOpen, setAboutLegalOpen] = useState(false);
  const [navSolidBackground, setNavSolidBackground] = useState<boolean>(() =>
    getSavedNavSolidBackground()
  );
  const [liveBarGlass, setLiveBarGlass] = useState<boolean>(() => getSavedLiveBarGlass());
  const [liveBarDock, setLiveBarDock] = useState<boolean>(() => getSavedLiveBarDock());
  const lowPowerMode = useLowPowerMode();
  const battery = useBatteryStatus();
  const [batteryPromptDismissed, setBatteryPromptDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem("himnario.batteryPromptDismissed") === "true";
    } catch {
      return false;
    }
  });

  const dismissBatteryPrompt = () => {
    setBatteryPromptDismissed(true);
    try {
      window.sessionStorage.setItem("himnario.batteryPromptDismissed", "true");
    } catch {}
  };

  const handleEnableLowPowerFromBattery = () => {
    activateLowPowerProfile(activeUser?.uuid);
    notifySuccess(
      t("settingsAppearance.lowPowerEnabledTitle"),
      t("settingsAppearance.lowPowerEnabledDesc")
    );
  };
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

  // Apply active user's saved accent palette & card gradients whenever user changes
  useEffect(() => {
    applyAccentPalette(getSavedAccentPalette(activeUser?.uuid), activeUser?.uuid);
    applyCardGradients(getSavedCardGradients(activeUser?.uuid), activeUser?.uuid);
  }, [activeUser?.uuid]);

  // Keep external Projector & Stage windows synchronized when UI language changes
  useEffect(() => {
    useProjectionStore.getState().broadcastNow();
  }, [locale]);

  // Auto-launch the accessible welcome tour the first time a user logs in
  useEffect(() => {
    if (!activeUser?.uuid) return;
    if (hasCompletedTour(activeUser.uuid)) return;
    const timer = window.setTimeout(() => {
      setTourOpen(true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [activeUser?.uuid]);

  // Run due auto-backup silently (delayed so login/dashboard render first) & subscribe to live-bar toggles on mount
  useEffect(() => {
    const autoBackupTimer = window.setTimeout(() => {
      void api.checkAndRunAutoBackup().catch(() => {});
    }, 4000);
    const onGlassChanged = (e: Event) => {
      const enabled = (e as CustomEvent<boolean>).detail;
      setLiveBarGlass(Boolean(enabled));
    };
    const onDockChanged = (e: Event) => {
      const enabled = (e as CustomEvent<boolean>).detail;
      setLiveBarDock(Boolean(enabled));
    };
    const onNavSolidChanged = (e: Event) => {
      const enabled = (e as CustomEvent<boolean>).detail;
      setNavSolidBackground(Boolean(enabled));
    };
    window.addEventListener("himnario:live-bar-glass-changed", onGlassChanged);
    window.addEventListener("himnario:live-bar-dock-changed", onDockChanged);
    window.addEventListener("himnario:nav-solid-changed", onNavSolidChanged);
    return () => {
      window.clearTimeout(autoBackupTimer);
      window.removeEventListener("himnario:live-bar-glass-changed", onGlassChanged);
      window.removeEventListener("himnario:live-bar-dock-changed", onDockChanged);
      window.removeEventListener("himnario:nav-solid-changed", onNavSolidChanged);
    };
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

  // Sync admin system parameters (max chars/line, max lines/slide, media all-visors, nav chrome)
  useEffect(() => {
    if (!activeUser?.uuid) return;
    const syncParams = () => {
      void api
        .listSystemParameters()
        .then((params) => {
          const charsParam = params.find((p) => p.key === "max_caracteres_linea_slide");
          const linesParam = params.find((p) => p.key === "max_lineas_por_slide");
          const mediaAllParam = params.find((p) => p.key === "reproducir_media_todos_visores");
          const chars = Number(charsParam?.value) || 30;
          const lines = Number(linesParam?.value) || 5;
          setSlideLineLimits(chars, lines);
          setPlayMediaOnAllVisors(mediaAllParam?.value === "true");
          document.documentElement.classList.remove("ui-glass");
        })
        .catch(() => {});
    };
    syncParams();
    window.addEventListener("himnario:system-params-updated", syncParams);
    return () => window.removeEventListener("himnario:system-params-updated", syncParams);
  }, [activeUser?.uuid, activeTab, setSlideLineLimits, setPlayMediaOnAllVisors]);

  // Reply immediately whenever Projector or Stage window mounts and requests sync
  useEffect(() => {
    let disposed = false;
    let unlistenSync: (() => void) | undefined;
    let unlistenWindows: (() => void) | undefined;
    let unlistenRemote: (() => void) | undefined;

    void api
      .listenProjectionSyncRequest(() => {
        broadcastNow();
      })
      .then((fn) => {
        if (disposed) fn();
        else unlistenSync = fn;
      });

    void api
      .listenDisplayWindowsChanged(([p, s]) => {
        setDisplayStatus(p, s);
      })
      .then((fn) => {
        if (disposed) fn();
        else unlistenWindows = fn;
      });

    void api
      .listenRemoteControlAction((action) => {
        const proj = useProjectionStore.getState();
        if (action === "next") proj.nextSlide();
        else if (action === "prev") proj.prevSlide();
        else if (action === "restart") proj.goToSlide(0);
        else if (action === "blackout") proj.togglePanicMode("blackout");
        else if (action === "clear_text") proj.togglePanicMode("clear_text");
        else if (action === "screensaver") proj.togglePanicMode("screensaver");
      })
      .then((fn) => {
        if (disposed) fn();
        else unlistenRemote = fn;
      });

    return () => {
      disposed = true;
      unlistenSync?.();
      unlistenWindows?.();
      unlistenRemote?.();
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

  // Autoplay countdown ticker (preserves remaining milliseconds when paused on the same slide)
  const currentSlideId = slides[slideIndex]?.id ?? "";
  const currentSlideDuration = slides[slideIndex]?.durationSeconds ?? null;
  const totalSlidesCount = slides.length;
  const autoplaySlideKey = `${source}:${songTitle ?? ""}:${slideIndex}:${currentSlideId}`;
  const autoplayPausedRef = useRef<{ slideKey: string; remainingMs: number } | null>(null);

  // Reset paused remainder whenever the user switches to a different slide or clears projection
  useEffect(() => {
    if (
      autoplayPausedRef.current &&
      autoplayPausedRef.current.slideKey !== autoplaySlideKey
    ) {
      autoplayPausedRef.current = null;
    }
  }, [autoplaySlideKey]);

  useEffect(() => {
    if (totalSlidesCount === 0 || panicMode === "screensaver") {
      autoplayPausedRef.current = null;
      setAutoplayRemainingSeconds(null);
      return;
    }
    if (!autoplayActive) {
      return;
    }

    const perSlide =
      currentSlideDuration != null && currentSlideDuration > 0 ? currentSlideDuration : null;
    const defaultSecs = preferences.autoplaySeconds > 0 ? preferences.autoplaySeconds : 8;
    const fullMs = Math.max(1, perSlide ?? defaultSecs) * 1000;

    const resumedMs =
      autoplayPausedRef.current &&
      autoplayPausedRef.current.slideKey === autoplaySlideKey &&
      autoplayPausedRef.current.remainingMs > 150
        ? autoplayPausedRef.current.remainingMs
        : fullMs;
    autoplayPausedRef.current = null;

    const deadline = Date.now() + resumedMs;
    setAutoplayRemainingSeconds(Math.ceil(resumedMs / 1000));

    let finished = false;
    const intervalId = window.setInterval(() => {
      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) {
        finished = true;
        autoplayPausedRef.current = null;
        window.clearInterval(intervalId);
        setAutoplayRemainingSeconds(null);
        useProjectionStore.getState().nextSlide();
      } else {
        const nextSec = Math.ceil(remainingMs / 1000);
        if (useProjectionStore.getState().autoplayRemainingSeconds !== nextSec) {
          setAutoplayRemainingSeconds(nextSec);
        }
      }
    }, 150);

    return () => {
      window.clearInterval(intervalId);
      if (!finished) {
        const remainingMs = deadline - Date.now();
        if (!useProjectionStore.getState().autoplayActive && remainingMs > 150) {
          autoplayPausedRef.current = { slideKey: autoplaySlideKey, remainingMs };
        }
      }
    };
  }, [
    autoplayActive,
    autoplaySlideKey,
    totalSlidesCount,
    currentSlideDuration,
    panicMode,
    preferences.autoplaySeconds,
    setAutoplayRemainingSeconds,
  ]);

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

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteSeedQuery("");
        setCommandPaletteOpen((v) => !v);
        return;
      }

      if (e.key === "F1" || (!isTyping && !e.metaKey && !e.ctrlKey && !e.altKey && e.key === "?")) {
        e.preventDefault();
        setShortcutsGuideOpen((v) => !v);
        return;
      }

      if (canTrigger(shortcuts.focus_search)) {
        e.preventDefault();
        focusVisibleSearchInput();
      } else if (
        matchesShortcutEvent(e, shortcuts.close_active_item) &&
        (!isTyping || comboHasModifier(shortcuts.close_active_item) || e.key === "Escape")
      ) {
        // Don't close the underlying song/reading/alert if a modal, dialog, menu, or expanded visor is open
        const hasOverlay = Boolean(
          document.querySelector(
            '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"], [data-visor-expanded="true"]'
          )
        );
        if (!hasOverlay) {
          e.preventDefault();
          const currentTab = useAppStore.getState().activeTab;
          window.dispatchEvent(
            new CustomEvent("himnario:close-active-item", { detail: currentTab })
          );
        }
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
      } else if (canTrigger(shortcuts.toggle_song_audio)) {
        if (useProjectionStore.getState().songAudioState) {
          e.preventDefault();
          window.dispatchEvent(
            new CustomEvent("himnario:song-audio-cmd", { detail: "toggle_play" })
          );
        }
      } else if (canTrigger(shortcuts.toggle_song_video)) {
        if (useProjectionStore.getState().songVideoState) {
          e.preventDefault();
          window.dispatchEvent(
            new CustomEvent("himnario:song-video-cmd", { detail: "toggle_play" })
          );
        }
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
      } else if (canTrigger(shortcuts.nav_dashboard)) {
        e.preventDefault();
        setActiveTab("dashboard");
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
    activeTab,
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
    { id: "dashboard", label: t("nav.dashboard"), icon: <Home className="h-4 w-4 shrink-0" />, shortcutId: "nav_dashboard" },
    { id: "hymnal", label: t("nav.hymnal"), icon: <Music className="h-4 w-4 shrink-0" />, shortcutId: "nav_hymnal" },
    { id: "bible", label: t("nav.bible"), icon: <BookOpen className="h-4 w-4 shrink-0" />, shortcutId: "nav_bible" },
    { id: "alerts", label: t("nav.alerts"), icon: <Bell className="h-4 w-4 shrink-0" />, shortcutId: "nav_alerts" },
    { id: "setlists", label: t("nav.setlists"), icon: <ListMusic className="h-4 w-4 shrink-0" />, shortcutId: "nav_setlists" },
  ];

  const utilityNavItems: {
    id: ActiveNavTab;
    label: string;
    icon: React.ReactNode;
    shortcutId?: ShortcutActionId;
  }[] = [
    { id: "styles", label: t("nav.styles"), icon: <Palette className="h-4 w-4 shrink-0" />, shortcutId: "nav_styles" },
    { id: "stats", label: t("nav.stats"), icon: <BarChart3 className="h-4 w-4 shrink-0" />, shortcutId: "nav_stats" },
  ];

  const catalogNavItems: { id: ActiveNavTab; label: string; icon: React.ReactNode }[] = [
    { id: "authors", label: t("nav.authors"), icon: <Mic2 className="h-4 w-4 shrink-0" /> },
    { id: "tags", label: t("nav.tags"), icon: <Tags className="h-4 w-4 shrink-0" /> },
    { id: "languages", label: t("nav.languages"), icon: <Globe className="h-4 w-4 shrink-0" /> },
    { id: "songTypes", label: t("nav.songTypes"), icon: <Layers className="h-4 w-4 shrink-0" /> },
    { id: "musicGenres", label: t("nav.musicGenres"), icon: <Disc3 className="h-4 w-4 shrink-0" /> },
    ...(isAdmin
      ? [{ id: "sources" as ActiveNavTab, label: t("nav.sources"), icon: <BookMarked className="h-4 w-4 shrink-0" /> }]
      : []),
  ];

  const viewProgress = useAppStore((s) => s.viewProgress);
  const currentSlide = slides[slideIndex];
  const isLiveActive = source !== "none" && panicMode !== "screensaver";
  const hasMediaOverlay = Boolean(mediaOverlay && panicMode === "normal");
  const liveBarStyle = resolveLiveBarStyle(preferences.liveBarStyle);
  const activeProgress =
    hasMediaOverlay && viewProgress && viewProgress.tab === "alerts" && viewProgress.total > 0
      ? { current: viewProgress.current, total: viewProgress.total }
      : isLiveActive && slides.length > 0
        ? { current: slideIndex + 1, total: slides.length }
        : null;
  const progressPct = activeProgress
    ? Math.min(100, Math.max(0, Math.round((activeProgress.current / activeProgress.total) * 100)))
    : 0;

  // Screen-reader live region announcement for real-time projection state changes
  const liveScreenReaderAnnouncement = React.useMemo(() => {
    if (panicMode === "blackout") return t("shell.srBlackout");
    if (panicMode === "clear_text") return t("shell.srClearText");
    if (hasMediaOverlay && mediaOverlay) {
      return t("shell.srMediaOverlay", { label: mediaOverlay.label });
    }
    if (!isLiveActive || !currentSlide) return "";
    const titlePart = songTitle || currentSlide.title || t("shell.srProjectionFallback");
    const sectionPart = currentSlide.section ? `, ${currentSlide.section}` : "";
    return t("shell.srLiveSlide", {
      title: titlePart,
      section: sectionPart,
      current: slideIndex + 1,
      total: slides.length,
    });
  }, [
    panicMode,
    hasMediaOverlay,
    mediaOverlay?.label,
    isLiveActive,
    currentSlide?.id,
    currentSlide?.title,
    currentSlide?.section,
    songTitle,
    slideIndex,
    slides.length,
    locale,
  ]);

  const handleBarPrev = () => {
    if (hasMediaOverlay && mediaOverlay) {
      if (mediaOverlay.kind === "video") {
        updateMediaOverlay({
          currentTime: Math.max(0, (mediaOverlay.currentTime || 0) - 10),
          seekVersion: Date.now(),
        });
      }
      return;
    }
    if (isLiveActive && slides.length > 0) {
      prevSlide();
      return;
    }
    window.dispatchEvent(
      new CustomEvent<"next" | "prev">("himnario:local-visor-nav", {
        detail: "prev",
        cancelable: true,
      })
    );
  };

  const handleBarNext = () => {
    if (hasMediaOverlay && mediaOverlay) {
      if (mediaOverlay.kind === "video") {
        updateMediaOverlay({
          currentTime: (mediaOverlay.currentTime || 0) + 10,
          seekVersion: Date.now(),
        });
      }
      return;
    }
    if (isLiveActive && slides.length > 0) {
      nextSlide();
      return;
    }
    window.dispatchEvent(
      new CustomEvent<"next" | "prev">("himnario:local-visor-nav", {
        detail: "next",
        cancelable: true,
      })
    );
  };

  const handleBarRestart = () => {
    if (hasMediaOverlay) {
      updateMediaOverlay({ currentTime: 0, seekVersion: Date.now(), playing: true });
      return;
    }
    if (slides.length > 0) {
      goToSlide(0);
    }
  };

  const handleBarPlayPause = () => {
    if (hasMediaOverlay && mediaOverlay) {
      updateMediaOverlay({ playing: !mediaOverlay.playing });
      return;
    }
    if (isLiveActive && source === "song" && slides.length > 0) {
      setAutoplayActive(!autoplayActive);
      return;
    }
    if (activeTab === "hymnal" && selectedSongUuid) {
      window.dispatchEvent(new Event("himnario:toggle-autoplay"));
    }
  };

  const handleJumpToLiveSource = () => {
    if (source === "song") setActiveTab("hymnal");
    else if (source === "bible") setActiveTab("bible");
    else if (source === "alert") setActiveTab("alerts");
  };

  const activeRoleLabel = !activeUser
    ? ""
    : activeUser.isChurchAccount
      ? t("shell.roleChurchViewer")
      : activeUser.role === "Administrator"
        ? t("auth.roleAdmin")
        : activeUser.role === "Editor"
          ? t("auth.roleEditor")
          : t("auth.roleViewer");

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
        t("shell.weakPasswordTitle"),
        t("shell.weakPasswordDesc")
      );
      return;
    }
    if (accountPassword && accountPassword !== accountPasswordConfirm) {
      showErrorDialog(t("shell.passwordsMismatchTitle"), t("shell.passwordsMismatchDesc"));
      return;
    }
    const confirmed = await confirmAction({
      title: t("shell.saveAccountConfirmTitle"),
      description: accountPassword
        ? t("shell.saveAccountConfirmDescWithPass")
        : t("shell.saveAccountConfirmDescNameOnly"),
      confirmLabel: t("common.save"),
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
      notifySuccess(t("shell.accountUpdatedTitle"), t("shell.accountUpdatedDesc"));
    } catch (err) {
      setAccountError(String(err));
      showErrorDialog(t("shell.accountUpdateErrorTitle"), err);
    } finally {
      setAccountSaving(false);
    }
  };

  return (
    <div
      className={`h-screen w-screen flex flex-col overflow-hidden text-foreground transition-colors duration-200 ${
        navSolidBackground ? "bg-chrome" : "bg-background"
      }`}
    >
      {/* Skip link for keyboard & screen-reader users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground focus:shadow-lg"
      >
        {t("shell.skipToMain")}
      </a>

      {/* Polite live region announcing active projection slides & panic modes */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveScreenReaderAnnouncement}
      </div>

      {/* FIXED TOP HEADER (compact h-12 = 48px, seamlessly unified with left sidebar) */}
      <header
        className="h-12 pr-2.5 pl-0 grid grid-cols-[1fr_minmax(220px,380px)_1fr] items-center gap-3 shrink-0 bg-transparent transition-colors duration-200"
      >
        {/* Left: Clickable app icon + bold uppercase title + separator + Back/Forward history controls */}
        <div className="flex items-center min-w-0">
          <button
            type="button"
            onClick={() => setActiveTab("dashboard")}
            title={t("header.goHome")}
            className="flex items-center min-w-0 pr-3 h-12 cursor-pointer hover:opacity-85 transition-opacity focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <div className="w-14 h-12 flex items-center justify-center shrink-0">
              <img
                src={screensaverLogo?.dataUrl || "/logo.png"}
                alt={screensaverLogo?.dataUrl ? t("shell.churchLogoAlt") : "Himnario"}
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
                <RoundIconButton
                  disabled={!canGoBack}
                  onClick={goBack}
                  aria-label={t("header.back")}
                >
                  <ChevronLeft className="h-4 w-4" />
                </RoundIconButton>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-2">
                <span>{prevTab ? `${t("header.back")}: ${TAB_LABELS[prevTab]}` : t("header.back")}</span>
                <ShortcutKbd combo="Alt+ArrowLeft" />
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <RoundIconButton
                  disabled={!canGoForward}
                  onClick={goForward}
                  aria-label={t("header.forward")}
                >
                  <ChevronRight className="h-4 w-4" />
                </RoundIconButton>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-2">
                <span>{nextTab ? `${t("header.forward")}: ${TAB_LABELS[nextTab]}` : t("header.forward")}</span>
                <ShortcutKbd combo="Alt+ArrowRight" />
              </TooltipContent>
            </Tooltip>
          </div>

          <div className="h-5 w-px bg-border/80 mx-1.5 shrink-0" />

          <Tooltip>
            <TooltipTrigger asChild>
              <RoundIconButton
                aria-label={t("header.changeTheme")}
                onClick={() => {
                  const next: "system" | "light" | "dark" =
                    uiTheme === "system" ? "light" : uiTheme === "light" ? "dark" : "system";
                  setUiTheme(next);
                  const updated = { ...preferences, uiTheme: next };
                  setPreferences(updated);
                  void api.savePreferences(updated, false).catch(() => {});
                }}
              >
                {uiTheme === "system" ? (
                  <Laptop className="h-4 w-4" />
                ) : uiTheme === "dark" ? (
                  <Moon className="h-4 w-4" />
                ) : (
                  <Sun className="h-4 w-4" />
                )}
              </RoundIconButton>
            </TooltipTrigger>
            <TooltipContent>
              {uiTheme === "system"
                ? t("header.themeSystem")
                : uiTheme === "light"
                  ? t("header.themeLight")
                  : t("header.themeDark")}
            </TooltipContent>
          </Tooltip>
        </div>

        {/* Center: Centered Global Search Bar (opens Command Palette on click or typing) */}
        <div className="flex items-center justify-center min-w-0">
          <div
            data-tour="command-palette"
            onClick={() => {
              setCommandPaletteSeedQuery("");
              setCommandPaletteOpen(true);
            }}
            className="w-full max-w-[360px] h-8 rounded-full border border-border/75 bg-background/70 hover:bg-background/95 hover:border-border px-3 flex items-center gap-2 cursor-text transition-all shadow-sm"
          >
            <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <input
              type="text"
              value=""
              aria-label={t("header.quickSearch")}
              placeholder={t("header.searchPlaceholder")}
              onChange={(e) => {
                const typed = e.target.value;
                setCommandPaletteSeedQuery(typed);
                setCommandPaletteOpen(true);
              }}
              className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:text-muted-foreground cursor-text"
            />
            <ShortcutKbd combo="Mod+K" className="shrink-0" />
          </div>
        </div>

        {/* Right: Uniform RoundIconButtons + Concentric Profile pill */}
        <div className="flex items-center justify-end gap-1">
          <div data-tour="live-tools" className="flex items-center gap-1">
          {/* Lower Third (Non-intrusive Banner) */}
          <Popover
            open={lowerThirdOpen}
            onOpenChange={(open) => {
              setLowerThirdOpen(open);
              if (open) {
                setStageMessageOpen(false);
                setCountdownOpen(false);
              }
            }}
            align="end"
            className="w-[340px]"
            trigger={
              <Tooltip>
                <TooltipTrigger asChild>
                  <RoundIconButton
                    aria-label={t("header.lowerThird")}
                    active={Boolean(lowerThird?.active) || lowerThirdOpen}
                    tone="amber"
                    onClick={() => {
                      setStageMessageOpen(false);
                      setCountdownOpen(false);
                      setLowerThirdOpen((prev) => !prev);
                    }}
                  >
                    <Megaphone className="h-4 w-4" />
                    {lowerThird?.active && (
                      <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-background" />
                    )}
                  </RoundIconButton>
                </TooltipTrigger>
                <TooltipContent>
                  {lowerThird?.active
                    ? t("header.lowerThirdActive")
                    : t("header.lowerThird")}
                </TooltipContent>
              </Tooltip>
            }
          >
            <LowerThirdPopoverContent onClose={() => setLowerThirdOpen(false)} />
          </Popover>

          {/* Private Stage Message (Operator -> Stage / Musicians ONLY) */}
          <Popover
            open={stageMessageOpen}
            onOpenChange={(open) => {
              setStageMessageOpen(open);
              if (open) {
                setLowerThirdOpen(false);
                setCountdownOpen(false);
              }
            }}
            align="end"
            className="w-[340px]"
            trigger={
              <Tooltip>
                <TooltipTrigger asChild>
                  <RoundIconButton
                    aria-label={t("header.stageMessage")}
                    active={Boolean(stageMessage?.active) || stageMessageOpen}
                    tone="primary"
                    onClick={() => {
                      setLowerThirdOpen(false);
                      setCountdownOpen(false);
                      setStageMessageOpen((prev) => !prev);
                    }}
                  >
                    <MessageSquareText className="h-4 w-4" />
                    {stageMessage?.active && (
                      <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-background" />
                    )}
                  </RoundIconButton>
                </TooltipTrigger>
                <TooltipContent>
                  {stageMessage?.active
                    ? t("header.stageMessageActive")
                    : t("header.stageMessage")}
                </TooltipContent>
              </Tooltip>
            }
          >
            <StageMessagePopoverContent onClose={() => setStageMessageOpen(false)} />
          </Popover>

          {/* Screensaver Countdown Timer */}
          <Popover
            open={countdownOpen}
            onOpenChange={(open) => {
              setCountdownOpen(open);
              if (open) {
                setLowerThirdOpen(false);
                setStageMessageOpen(false);
              }
            }}
            align="end"
            className="w-[330px]"
            trigger={
              <Tooltip>
                <TooltipTrigger asChild>
                  <RoundIconButton
                    aria-label={t("header.countdown")}
                    active={Boolean(countdown?.active) || countdownOpen}
                    tone="sky"
                    onClick={() => {
                      setLowerThirdOpen(false);
                      setStageMessageOpen(false);
                      setCountdownOpen((prev) => !prev);
                    }}
                  >
                    <Timer className="h-4 w-4" />
                    {countdown?.active && (
                      <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-sky-500 ring-2 ring-background" />
                    )}
                  </RoundIconButton>
                </TooltipTrigger>
                <TooltipContent>
                  {countdown?.active
                    ? t("header.countdownActive")
                    : t("header.countdown")}
                </TooltipContent>
              </Tooltip>
            }
          >
            <CountdownPopoverContent onClose={() => setCountdownOpen(false)} />
          </Popover>
          </div>

          {/* Cloud Sync Button — ONLY rendered when compiled with feature flag `cloud-sync` */}
          {cloudSyncEnabled && (
            <Button size="sm" variant="outline" className="mr-1 h-8">
              <Cloud className="h-4 w-4" /> {t("shell.syncButton")}
            </Button>
          )}

          <div className="h-5 w-px bg-border/80 mx-1 shrink-0" />

          <div data-tour="displays" className="flex items-center gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <RoundIconButton
                aria-label={projectorOpen ? t("header.projectorOpen") : t("header.projectorClosed")}
                active={projectorOpen}
                tone="primary"
                onClick={handleToggleProjector}
              >
                <Monitor className="h-4 w-4" />
              </RoundIconButton>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>{projectorOpen ? t("header.projectorOpen") : t("header.projectorClosed")}</span>
              <ShortcutKbd combo={shortcuts.toggle_projector} />
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <RoundIconButton
                aria-label={t("header.stage")}
                active={stageOpen}
                tone="primary"
                onClick={handleToggleStage}
              >
                <Tv className="h-4 w-4" />
              </RoundIconButton>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>{stageOpen ? t("header.stageOpen") : t("header.stageClosed")}</span>
              <ShortcutKbd combo={shortcuts.toggle_stage} />
            </TooltipContent>
          </Tooltip>
          </div>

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
                  <span>{t("header.myProfile")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setActiveTab("settings")} className="justify-between">
                  <span className="inline-flex items-center gap-2">
                    <Settings className="h-4 w-4 text-muted-foreground" />
                    <span>{t("nav.settings")}</span>
                  </span>
                  <ShortcutKbd combo={shortcuts.nav_settings} />
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setShortcutsGuideOpen(true)} className="justify-between">
                  <span className="inline-flex items-center gap-2">
                    <Keyboard className="h-4 w-4 text-muted-foreground" />
                    <span>{t("header.shortcutsGuide")}</span>
                  </span>
                  <ShortcutKbd combo="F1" />
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setTourOpen(true)}>
                  <Compass className="h-4 w-4 text-muted-foreground" />
                  <span>{t("header.welcomeTour")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setAboutLegalOpen(true)}>
                  <Info className="h-4 w-4 text-muted-foreground" />
                  <span>{t("header.aboutLegal")}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={async () => {
                    const guard = useAppStore.getState().navigationGuard;
                    if (guard) {
                      guard(() => {
                        useAppStore.getState().setNavigationGuard(null);
                        onLockSession();
                      });
                      return;
                    }
                    const confirmed = await confirmAction({
                      title: `${t("header.signOut")}?`,
                      description: t("header.signOutConfirmDesc"),
                      confirmLabel: t("header.signOut"),
                      variant: "destructive",
                    });
                    if (confirmed) onLockSession();
                  }}
                  className="text-destructive focus:text-destructive focus:bg-destructive/10"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{t("header.signOut")}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={async () => {
                    const confirmed = await confirmAction({
                      title: t("header.exitAppConfirmTitle"),
                      description: t("header.exitAppConfirmDesc"),
                      confirmLabel: t("header.exitApp"),
                      variant: "destructive",
                    });
                    if (!confirmed) return;
                    try {
                      await api.exitApp();
                    } catch {
                      window.close();
                    }
                  }}
                  className="text-destructive focus:text-destructive focus:bg-destructive/10"
                >
                  <Power className="h-4 w-4" />
                  <span>{t("header.exitApp")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      {/* BODY: Unified L-shaped Sidebar + Rounded Top-Left Main Workspace */}
      <div className="relative flex-1 min-h-0 flex overflow-hidden bg-transparent transition-colors duration-200">
        <aside
          data-tour="sidebar"
          aria-label={t("shell.sidebarNavAria")}
          className={`${
            sidebarOpen ? "w-48" : "w-14"
          } bg-transparent flex flex-col pt-2.5 ${
            liveBarDock ? "pb-3" : "pb-[74px]"
          } px-2 gap-1.5 shrink-0 transition-[width,background-color,padding] duration-200 overflow-hidden`}
        >
          <nav aria-label={t("shell.mainModulesAria")} className="flex flex-col gap-1.5 overflow-y-auto">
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
                      aria-current={active ? "page" : undefined}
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
                          aria-label={t("shell.liveOnExternalAria")}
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
                        {t("header.liveBadge")}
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

            <div className="my-1.5 border-t border-border/70" />
            {utilityNavItems.map((item) => {
              const active = activeTab === item.id;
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
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="flex items-center gap-2">
                    <span>{item.label}</span>
                    {item.shortcutId && <ShortcutKbd combo={shortcuts[item.shortcutId]} />}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </nav>

          <div className="mt-auto pt-2 border-t border-border/60">
            <button
              type="button"
              onClick={toggleSidebar}
              title={sidebarOpen ? t("nav.collapseMenu") : t("nav.expandMenu")}
              aria-label={sidebarOpen ? t("nav.collapseMenu") : t("nav.expandMenu")}
              className={`w-full h-10 rounded-lg flex items-center text-muted-foreground hover:bg-black/[0.08] dark:hover:bg-white/[0.10] hover:text-foreground transition-all duration-200 ease-out ${
                sidebarOpen ? "px-3 gap-2.5 justify-start" : "justify-center px-0"
              }`}
            >
              <Menu className="h-4 w-4 shrink-0" />
              {sidebarOpen && <span className="text-xs font-medium truncate">{t("nav.collapseMenu")}</span>}
            </button>
          </div>
        </aside>

        <main
          id="main-content"
          tabIndex={-1}
          aria-label={t("shell.mainContentAria")}
          className={`flex-1 h-full overflow-hidden relative flex flex-col bg-shell-gradient transition-all duration-200 focus:outline-none ${
            navSolidBackground
              ? "bg-background rounded-tl-2xl border-t border-l border-border/80 shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)]"
              : "bg-[hsl(var(--workspace-surface))] bg-workspace-surface rounded-tl-3xl border-t border-l border-border/50"
          }`}
        >
          {/* Responsive shadcn/ui Breadcrumb bar across all screens */}
          <div className="shrink-0 px-6 pt-3.5 pb-0.5">
            <PageContainer>
              {(() => {
                const isCatalogTab = [
                  "authors",
                  "tags",
                  "languages",
                  "songTypes",
                  "musicGenres",
                  "sources",
                ].includes(activeTab);
                const subLabel =
                  breadcrumbSubLabel && breadcrumbSubLabel.tab === activeTab
                    ? breadcrumbSubLabel.label
                    : null;
                const currentTabLabel =
                  activeTab === "alerts" ? t("alerts.title") : TAB_LABELS[activeTab];

                return (
                  <Breadcrumb>
                    <BreadcrumbList>
                      <BreadcrumbItem>
                        {activeTab === "dashboard" ? (
                          <BreadcrumbPage className="inline-flex items-center gap-1.5">
                            <Home className="h-3.5 w-3.5 text-primary shrink-0" />
                            <span>{t("nav.dashboard")}</span>
                          </BreadcrumbPage>
                        ) : (
                          <BreadcrumbLink onClick={() => setActiveTab("dashboard")}>
                            <Home className="h-3.5 w-3.5 shrink-0" />
                            <span>{t("nav.dashboard")}</span>
                          </BreadcrumbLink>
                        )}
                      </BreadcrumbItem>

                      {activeTab !== "dashboard" && isCatalogTab && (
                        <>
                          <BreadcrumbSeparator />
                          <BreadcrumbItem className="hidden sm:inline-flex">
                            <span className="text-muted-foreground">{t("nav.catalogs")}</span>
                          </BreadcrumbItem>
                          <BreadcrumbItem className="sm:hidden">
                            <BreadcrumbEllipsis />
                          </BreadcrumbItem>
                          <BreadcrumbSeparator />
                          <BreadcrumbItem>
                            <BreadcrumbPage>{currentTabLabel}</BreadcrumbPage>
                          </BreadcrumbItem>
                        </>
                      )}

                      {activeTab !== "dashboard" && !isCatalogTab && (
                        <>
                          <BreadcrumbSeparator />
                          {subLabel ? (
                            <>
                              <BreadcrumbItem className="hidden sm:inline-flex">
                                <span className="text-muted-foreground">{currentTabLabel}</span>
                              </BreadcrumbItem>
                              <BreadcrumbItem className="sm:hidden">
                                <BreadcrumbEllipsis />
                              </BreadcrumbItem>
                              <BreadcrumbSeparator />
                              <BreadcrumbItem>
                                <BreadcrumbPage>{subLabel}</BreadcrumbPage>
                              </BreadcrumbItem>
                            </>
                          ) : (
                            <BreadcrumbItem>
                              <BreadcrumbPage>{currentTabLabel}</BreadcrumbPage>
                            </BreadcrumbItem>
                          )}
                        </>
                      )}
                    </BreadcrumbList>
                  </Breadcrumb>
                );
              })()}
            </PageContainer>
          </div>

          {battery.onBattery && !lowPowerMode && !batteryPromptDismissed && (
            <div className="shrink-0 pt-2">
              <PageContainer>
                <div
                  role="status"
                  className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <BatteryMedium className="h-4 w-4 text-amber-500 shrink-0" />
                    <span className="text-foreground/90 leading-snug">
                      {battery.level != null
                        ? t("shell.batteryLowPowerBannerWithLevel", { level: battery.level })
                        : t("shell.batteryLowPowerBanner")}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 px-2.5 text-[11px]"
                      onClick={handleEnableLowPowerFromBattery}
                    >
                      {t("shell.batteryLowPowerEnable")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                      onClick={dismissBatteryPrompt}
                    >
                      {t("shell.batteryLowPowerDismiss")}
                    </Button>
                  </div>
                </div>
              </PageContainer>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-hidden">
          {activeTab === "dashboard" && (
            <DashboardWorkspace
              onToggleProjector={() => void handleToggleProjector()}
              onToggleStage={() => void handleToggleStage()}
            />
          )}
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
          <Suspense fallback={<div className="h-full w-full" />}>
            {activeTab === "setlists" && <SetlistsWorkspace />}
            {activeTab === "styles" && <StylesWorkspace />}
            {activeTab === "stats" && <StatsWorkspace />}
            {activeTab === "authors" && canManageCatalogs && <CatalogWorkspace kind="authors" />}
            {activeTab === "tags" && canManageCatalogs && <CatalogWorkspace kind="tags" />}
            {activeTab === "languages" && canManageCatalogs && <CatalogWorkspace kind="languages" />}
            {activeTab === "songTypes" && canManageCatalogs && <CatalogWorkspace kind="songTypes" />}
            {activeTab === "musicGenres" && canManageCatalogs && <CatalogWorkspace kind="musicGenres" />}
            {activeTab === "sources" && isAdmin && <SourcesWorkspace />}
            {activeTab === "settings" && <SettingsWorkspace />}
          </Suspense>
          </div>
        </main>

        {/* BOTTOM LIVE PLAYER BAR (Full-width or Floating Dock) */}
        <footer
          data-tour="live-bar"
          aria-label={t("shell.liveBarAria")}
          className={`absolute z-30 flex items-center justify-between gap-4 shrink-0 overflow-hidden transition-all duration-300 ${
            liveBarDock
              ? "bottom-3 left-1/2 -translate-x-1/2 w-[min(calc(100%-3rem),940px)] h-14 px-4 rounded-2xl border border-white/25 shadow-2xl"
              : "inset-x-0 bottom-0 h-16 px-4"
          } ${liveBarGlass ? liveBarStyle.barClass : liveBarStyle.solidBarClass}`}
        >
        {/* Subtle mirror top highlight sheen (only in Glass mode) */}
        {liveBarGlass && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent" />
        )}
        {/* Slide completion progress bar along the very top edge */}
        {activeProgress && (
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-white/20"
            title={t("shell.progressTooltip", {
              current: activeProgress.current,
              total: activeProgress.total,
              pct: progressPct,
            })}
          >
            <div
              className="h-full bg-white/95 shadow-[0_0_8px_rgba(255,255,255,0.65)] transition-all duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        {/* LEFT: Now Playing / On-Air Info (click to jump to active module) */}
        <div className="flex items-center gap-3 min-w-0 flex-1 max-w-[34%]">
          <button
            type="button"
            onClick={handleJumpToLiveSource}
            disabled={!isLiveActive && !hasMediaOverlay}
            title={
              isLiveActive || hasMediaOverlay
                ? t("liveBar.jumpToSource")
                : t("liveBar.noActiveBroadcast")
            }
            className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-xl px-1.5 py-1 -mx-1.5 transition-colors enabled:hover:bg-white/10 disabled:cursor-default"
          >
            {!hasMediaOverlay && isLiveActive && source === "song" ? (
              <SongAvatar
                title={songTitle || currentSlide?.title || "C"}
                color={songTypeColor}
                isMix={songIsMix}
                size="md"
                className="h-10 w-10 rounded-xl border border-white/25 shadow-md"
              />
            ) : (
              <div
                className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border border-white/20 ${
                  (isLiveActive || hasMediaOverlay) && panicMode === "normal"
                    ? "bg-white/20 shadow-inner"
                    : "bg-white/10"
                }`}
              >
                {hasMediaOverlay ? (
                  mediaOverlay?.kind === "youtube" ? (
                    <Youtube className="h-5 w-5" />
                  ) : (
                    <Film className="h-5 w-5" />
                  )
                ) : !isLiveActive ? (
                  <MonitorOff className="h-5 w-5 opacity-70" />
                ) : source === "alert" ? (
                  <Bell className="h-5 w-5" />
                ) : source === "bible" ? (
                  <BookOpen className="h-5 w-5" />
                ) : (
                  <Music className="h-5 w-5" />
                )}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    (isLiveActive || hasMediaOverlay) && panicMode === "normal"
                      ? "bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)] animate-pulse"
                      : panicMode === "blackout" || panicMode === "clear_text"
                        ? "bg-amber-300"
                        : "bg-current opacity-40"
                  }`}
                />
                <span className="text-xs font-bold truncate">
                  {hasMediaOverlay
                    ? mediaOverlay?.label || t("shell.mediaVideo")
                    : !isLiveActive
                      ? t("liveBar.noActiveBroadcast")
                      : songTitle || currentSlide?.title || t("header.liveBadge")}
                </span>
                {panicMode !== "normal" && (
                  <span className="rounded-full bg-black/30 border border-white/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide shrink-0 text-white">
                    {panicMode === "blackout"
                      ? t("liveBar.badgeBlackout")
                      : panicMode === "clear_text"
                        ? t("liveBar.badgeClearText")
                        : t("liveBar.badgeStandby")}
                  </span>
                )}
              </div>
              <div className="text-[11px] opacity-80 truncate mt-0.5 flex items-center gap-1.5">
                {hasMediaOverlay ? (
                  <span>
                    {mediaOverlay?.kind === "youtube" ? "YouTube" : t("shell.mediaVideo")} •{" "}
                    {mediaOverlay?.playing ? t("shell.mediaPlaying") : t("shell.mediaPaused")}
                    {mediaOverlay?.muted ? t("shell.mediaMutedSuffix") : ""}
                  </span>
                ) : !isLiveActive ? (
                  <span>{t("liveBar.selectToProject")}</span>
                ) : (
                  <>
                    <span className="truncate">
                      {currentSlide?.section ||
                        (source === "alert"
                          ? t("shell.slideFallbackAlert")
                          : source === "bible"
                            ? t("shell.slideFallbackBible")
                            : t("shell.slideFallbackSlide"))}
                    </span>
                    {slides.length > 0 && (
                      <span className="font-mono font-semibold tabular-nums shrink-0">
                        • {slideIndex + 1}/{slides.length}
                      </span>
                    )}
                    {autoplayActive && autoplayRemainingSeconds != null && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-1.5 py-0 text-[10px] font-mono font-semibold tabular-nums shrink-0">
                        Auto {autoplayRemainingSeconds}s
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          </button>

          {setlistPlayback && isLiveActive && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setActiveTab("setlists")}
                  className="hidden xl:inline-flex items-center gap-1 rounded-full bg-black/20 hover:bg-black/30 border border-white/20 px-2.5 py-1 text-[10px] font-semibold shrink-0 transition-colors"
                >
                  <ListMusic className="h-3 w-3 shrink-0" />
                  <span className="tabular-nums">
                    {setlistPlayback.activeIndex + 1}/{setlistPlayback.items.length}
                  </span>
                </button>
              </TooltipTrigger>
              <TooltipContent>
                {t("shell.setlistPillTooltip", { name: setlistPlayback.setlistName })}
              </TooltipContent>
            </Tooltip>
          )}
        </div>

        {/* CENTER: Player Transport + Media Sync + Live Output Panic Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleBarRestart}
                disabled={!isLiveActive && !hasMediaOverlay}
                aria-label={hasMediaOverlay ? t("shell.restartVideo") : t("shell.backToStart")}
                className="h-8 w-8 rounded-full flex items-center justify-center bg-black/15 hover:bg-black/25 disabled:opacity-35 transition-all"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>
              {hasMediaOverlay ? t("shell.restartVideo") : t("shell.backToFirstSlide")}
            </TooltipContent>
          </Tooltip>

          <div className="h-6 w-px bg-current/20 mx-1" />

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleBarPrev}
                disabled={
                  hasMediaOverlay
                    ? mediaOverlay?.kind !== "video"
                    : !isLiveActive &&
                      activeTab !== "hymnal" &&
                      activeTab !== "bible" &&
                      activeTab !== "alerts"
                }
                aria-label={hasMediaOverlay ? t("shell.rewind10sFull") : t("liveBar.previousSlide")}
                className="h-8 w-8 rounded-full flex items-center justify-center bg-black/15 hover:bg-black/25 disabled:opacity-35 transition-all"
              >
                <SkipBack className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>{hasMediaOverlay ? t("shell.rewind10s") : t("liveBar.previousSlide")}</span>
              {!hasMediaOverlay && <ShortcutKbd combo={shortcuts.prev_slide} />}
            </TooltipContent>
          </Tooltip>

          {(hasMediaOverlay ||
            (isLiveActive && source === "song") ||
            (activeTab === "hymnal" && Boolean(selectedSongUuid))) && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleBarPlayPause}
                  aria-label={
                    hasMediaOverlay
                      ? mediaOverlay?.playing
                        ? t("shell.pauseVideo")
                        : t("shell.playVideo")
                      : autoplayActive
                        ? t("shell.pauseAutoplay")
                        : t("shell.startAutoplay")
                  }
                  className="h-10 w-10 rounded-full flex items-center justify-center bg-white text-slate-900 hover:scale-105 active:scale-95 disabled:opacity-40 shadow-md transition-all"
                >
                  {(hasMediaOverlay ? mediaOverlay?.playing : autoplayActive) ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current ml-0.5" />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-2">
                <span>
                  {hasMediaOverlay
                    ? mediaOverlay?.playing
                      ? t("shell.pauseVideo")
                      : t("shell.playVideo")
                    : autoplayActive
                      ? t("shell.pauseAutoplay")
                      : t("shell.startAutoplay")}
                </span>
                {!hasMediaOverlay && <ShortcutKbd combo={shortcuts.toggle_autoplay} />}
              </TooltipContent>
            </Tooltip>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleBarNext}
                disabled={
                  hasMediaOverlay
                    ? mediaOverlay?.kind !== "video"
                    : !isLiveActive &&
                      activeTab !== "hymnal" &&
                      activeTab !== "bible" &&
                      activeTab !== "alerts"
                }
                aria-label={hasMediaOverlay ? t("shell.forward10sFull") : t("liveBar.nextSlide")}
                className="h-8 w-8 rounded-full flex items-center justify-center bg-black/15 hover:bg-black/25 disabled:opacity-35 transition-all"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>{hasMediaOverlay ? t("shell.forward10s") : t("liveBar.nextSlide")}</span>
              {!hasMediaOverlay && <ShortcutKbd combo={shortcuts.next_slide} />}
            </TooltipContent>
          </Tooltip>

          {hasMediaOverlay && mediaOverlay && (
            <>
              <div className="h-6 w-px bg-current/20 mx-1" />
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => updateMediaOverlay({ muted: !mediaOverlay.muted })}
                    aria-label={mediaOverlay.muted ? t("shell.unmuteVideo") : t("shell.muteVideo")}
                    aria-pressed={mediaOverlay.muted}
                    className="h-8 w-8 rounded-full flex items-center justify-center bg-black/15 hover:bg-black/25 transition-all"
                  >
                    {mediaOverlay.muted ? (
                      <VolumeX className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  {mediaOverlay.muted ? t("shell.unmuteVideo") : t("shell.muteVideo")}
                </TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={clearMediaOverlay}
                    aria-label={t("shell.closeVideoAria")}
                    className="h-8 w-8 rounded-full flex items-center justify-center bg-black/15 hover:bg-red-500/80 hover:text-white transition-all"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>{t("shell.stopVideoTooltip")}</TooltipContent>
              </Tooltip>
            </>
          )}

          <div className="h-6 w-px bg-current/20 mx-1.5" />

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={t("shell.blackoutAria")}
                aria-pressed={panicMode === "blackout"}
                onClick={() => togglePanicMode("blackout")}
                className={`h-8 w-8 rounded-full border flex items-center justify-center transition-all ${
                  panicMode === "blackout"
                    ? "bg-red-500 border-red-300 text-white shadow-sm"
                    : "bg-black/15 border-white/20 hover:bg-black/25"
                }`}
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>{t("shell.blackoutTooltip")}</span>
              <ShortcutKbd combo={shortcuts.toggle_blackout} />
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={t("shell.clearTextAria")}
                aria-pressed={panicMode === "clear_text"}
                onClick={() => togglePanicMode("clear_text")}
                className={`h-8 w-8 rounded-full border flex items-center justify-center transition-all ${
                  panicMode === "clear_text"
                    ? "bg-amber-500 border-amber-300 text-white shadow-sm"
                    : "bg-black/15 border-white/20 hover:bg-black/25"
                }`}
              >
                <EyeOff className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>{t("shell.clearTextTooltip")}</span>
              <ShortcutKbd combo={shortcuts.toggle_clear_text} />
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={t("shell.clearScreenAria")}
                aria-pressed={panicMode === "screensaver"}
                onClick={clearScreen}
                className={`h-8 w-8 rounded-full border flex items-center justify-center transition-all ${
                  panicMode === "screensaver"
                    ? "bg-black/30 border-white/40"
                    : "bg-black/15 border-white/20 hover:bg-black/25"
                }`}
              >
                <MonitorOff className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>{t("shell.clearScreenTooltip")}</span>
              <ShortcutKbd combo={shortcuts.clear_screen} />
            </TooltipContent>
          </Tooltip>
        </div>

        {/* RIGHT: Independent Compact Song Audio & Video Pills (only if song has them) + Monitor Selector + Displays */}
        <div className="flex items-center justify-end gap-1.5 flex-1 max-w-[36%]">
          {songAudioState && (
            <div
              className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-black/25 px-1.5 py-0.5 text-white shrink-0"
              title={t("shell.songAudioTitle", { filename: songAudioState.filename })}
            >
              <Music className="h-3 w-3 opacity-80 ml-0.5 shrink-0" />
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={songAudioState.playing ? t("shell.pauseAudio") : t("shell.playAudio")}
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent("himnario:song-audio-cmd", { detail: "toggle_play" })
                      )
                    }
                    className={`h-6 w-6 rounded-full flex items-center justify-center transition-all ${
                      songAudioState.playing
                        ? "bg-emerald-400 text-slate-950 shadow-sm"
                        : "bg-white/15 hover:bg-white/25 text-white"
                    }`}
                  >
                    {songAudioState.playing ? (
                      <Pause className="h-3 w-3 fill-current" />
                    ) : (
                      <Play className="h-3 w-3 fill-current ml-0.5" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent className="flex items-center gap-2">
                  <span>
                    {t("shell.songAudioTooltip", {
                      action: songAudioState.playing ? t("shell.pauseAudio") : t("shell.playAudio"),
                      filename: songAudioState.filename,
                      output: audioOutputInfo
                        ? t("shell.audioOutputSuffix", { name: audioOutputInfo.name })
                        : "",
                    })}
                  </span>
                  <ShortcutKbd combo={shortcuts.toggle_song_audio} />
                </TooltipContent>
              </Tooltip>

              <span className="hidden 2xl:inline text-[10px] font-mono tabular-nums opacity-90 px-0.5 select-none">
                {formatMediaTime(songAudioState.currentTime)}
                {songAudioState.duration > 0 ? `/${formatMediaTime(songAudioState.duration)}` : ""}
              </span>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={songAudioState.muted ? t("shell.unmuteAudio") : t("shell.muteAudio")}
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent("himnario:song-audio-cmd", { detail: "toggle_mute" })
                      )
                    }
                    className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-white/20 transition-colors"
                  >
                    {songAudioState.muted ? (
                      <VolumeX className="h-3 w-3 opacity-75" />
                    ) : (
                      <Volume2 className="h-3 w-3" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  {songAudioState.muted ? t("shell.unmuteAudio") : t("shell.muteAudio")}
                </TooltipContent>
              </Tooltip>
            </div>
          )}

          {songVideoState && (
            <div
              className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-black/25 px-1.5 py-0.5 text-white shrink-0"
              title={t("shell.songVideoTitle", {
                kind: songVideoState.kind === "youtube" ? "YouTube" : t("shell.mediaVideo"),
                label: songVideoState.label,
              })}
            >
              {songVideoState.kind === "youtube" ? (
                <Youtube className="h-3 w-3 text-red-400 ml-0.5 shrink-0" />
              ) : (
                <Film className="h-3 w-3 opacity-80 ml-0.5 shrink-0" />
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={
                      songVideoState.playing
                        ? t("shell.pauseVideo")
                        : songVideoState.active
                          ? t("shell.resumeVideo")
                          : t("shell.playVideo")
                    }
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent("himnario:song-video-cmd", { detail: "toggle_play" })
                      )
                    }
                    className={`h-6 w-6 rounded-full flex items-center justify-center transition-all ${
                      songVideoState.playing
                        ? "bg-sky-400 text-slate-950 shadow-sm"
                        : "bg-white/15 hover:bg-white/25 text-white"
                    }`}
                  >
                    {songVideoState.playing ? (
                      <Pause className="h-3 w-3 fill-current" />
                    ) : (
                      <Play className="h-3 w-3 fill-current ml-0.5" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent className="flex items-center gap-2">
                  <span>
                    {t("shell.songVideoTooltip", {
                      action: songVideoState.playing
                        ? t("shell.pauseVideo")
                        : songVideoState.active
                          ? t("shell.resumeVideo")
                          : t("shell.playVideo"),
                      label: songVideoState.label,
                      output: audioOutputInfo
                        ? t("shell.audioOutputSuffix", { name: audioOutputInfo.name })
                        : "",
                    })}
                  </span>
                  <ShortcutKbd combo={shortcuts.toggle_song_video} />
                </TooltipContent>
              </Tooltip>

              {songVideoState.active && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={songVideoState.muted ? t("shell.unmuteVideo") : t("shell.muteVideo")}
                      onClick={() =>
                        window.dispatchEvent(
                          new CustomEvent("himnario:song-video-cmd", { detail: "toggle_mute" })
                        )
                      }
                      className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-white/20 transition-colors"
                    >
                      {songVideoState.muted ? (
                        <VolumeX className="h-3 w-3 opacity-75" />
                      ) : (
                        <Volume2 className="h-3 w-3" />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {songVideoState.muted ? t("shell.unmuteVideo") : t("shell.muteVideo")}
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          )}

          {monitors.length > 1 && (
            <select
              title={t("shell.monitorSelectTitle")}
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
                {t("shell.monitorSecondaryAuto")}
              </option>
              {monitors.map((m) => (
                <option key={m.name} value={m.name} className="text-foreground bg-background">
                  {m.name} {m.isPrimary ? t("shell.monitorPrimaryTag") : t("shell.monitorExternalTag")}
                </option>
              ))}
            </select>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleToggleProjector}
                aria-label={t("shell.toggleProjectorAria")}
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
                  ? t("shell.projectorActiveTooltip")
                  : t("shell.projectorClosedTooltip")}
              </span>
              <ShortcutKbd combo={shortcuts.toggle_projector} />
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={handleToggleStage}
                aria-label={t("shell.toggleStageAria")}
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
                  ? t("shell.stageActiveTooltip")
                  : t("shell.stageClosedTooltip")}
              </span>
              <ShortcutKbd combo={shortcuts.toggle_stage} />
            </TooltipContent>
          </Tooltip>
        </div>
        </footer>
      </div>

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
                    <SheetTitle>{t("shell.editMyAccount")}</SheetTitle>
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
                      {t("shell.sharedAccountNoticePart1")}
                      <strong>{t("shell.sharedAccountName")}</strong>
                      {t("shell.sharedAccountNoticePart2")}
                      <strong>{t("shell.sharedAccountSettingsPath")}</strong>.
                    </div>
                  </SheetBody>
                  <SheetFooter>
                    <Button variant="outline" size="sm" onClick={() => setAccountModalOpen(false)}>
                      {t("common.close")}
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
                      <Label htmlFor="account-display-name">{t("shell.displayNameRequired")}</Label>
                      <Input
                        id="account-display-name"
                        leftIcon={<UserIcon />}
                        maxLength={80}
                        value={accountDisplayName}
                        onChange={(e) => setAccountDisplayName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-3 pt-3 border-t">
                      <div>
                        <div className="text-xs font-semibold">{t("shell.changePasswordTitle")}</div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {t("shell.changePasswordDesc")}
                        </p>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="account-current-pw">
                          {t("shell.currentPasswordLabel")} {accountPassword.length > 0 ? "*" : ""}
                        </Label>
                        <Input
                          id="account-current-pw"
                          leftIcon={<ShieldCheck />}
                          type="password"
                          maxLength={128}
                          value={accountCurrentPassword}
                          onChange={(e) => setAccountCurrentPassword(e.target.value)}
                          required={accountPassword.length > 0}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="account-new-pw">{t("shell.newPasswordLabel")}</Label>
                        <Input
                          id="account-new-pw"
                          leftIcon={<Lock />}
                          type="password"
                          maxLength={128}
                          value={accountPassword}
                          onChange={(e) => setAccountPassword(e.target.value)}
                        />
                      </div>
                      <PasswordStrengthMeter password={accountPassword} />
                      <div className="space-y-1.5">
                        <Label htmlFor="account-confirm-pw">
                          {t("shell.confirmNewPasswordLabel")} {accountPassword.length > 0 ? "*" : ""}
                        </Label>
                        <Input
                          id="account-confirm-pw"
                          leftIcon={<KeyRound />}
                          type="password"
                          maxLength={128}
                          value={accountPasswordConfirm}
                          onChange={(e) => setAccountPasswordConfirm(e.target.value)}
                          required={accountPassword.length > 0}
                        />
                        {accountPasswordConfirm && accountPassword !== accountPasswordConfirm && (
                          <p className="text-[11px] text-destructive">{t("auth.passwordsMismatch")}</p>
                        )}
                      </div>
                    </div>
                  </SheetBody>
                  <SheetFooter>
                    <Button type="button" variant="outline" size="sm" onClick={() => setAccountModalOpen(false)}>
                      {t("common.cancel")}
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
                      {accountSaving ? t("common.saving") : t("shell.saveChanges")}
                    </Button>
                  </SheetFooter>
                </form>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>
      <GlobalCommandPalette
        open={commandPaletteOpen}
        onOpenChange={(open) => {
          setCommandPaletteOpen(open);
          if (!open) setCommandPaletteSeedQuery("");
        }}
        initialQuery={commandPaletteSeedQuery}
        onOpenLowerThird={() => {
          setStageMessageOpen(false);
          setCountdownOpen(false);
          setLowerThirdOpen(true);
        }}
        onOpenStageMessage={() => {
          setLowerThirdOpen(false);
          setCountdownOpen(false);
          setStageMessageOpen(true);
        }}
        onOpenCountdown={() => {
          setLowerThirdOpen(false);
          setStageMessageOpen(false);
          setCountdownOpen(true);
        }}
        onOpenShortcutsGuide={() => setShortcutsGuideOpen(true)}
      />
      <Suspense fallback={null}>
        {shortcutsGuideOpen && (
          <ShortcutsGuideDialog
            open={shortcutsGuideOpen}
            onOpenChange={setShortcutsGuideOpen}
            onOpenShortcutsSettings={() => openSettingsSection("shortcuts")}
          />
        )}
        {aboutLegalOpen && (
          <AboutLegalDialog open={aboutLegalOpen} onOpenChange={setAboutLegalOpen} />
        )}
      </Suspense>
      <OnboardingTour
        open={tourOpen}
        userName={activeUser?.displayName}
        onFinish={() => {
          markTourCompleted(activeUser?.uuid);
          setTourOpen(false);
        }}
      />
      <GlobalContextMenuHost />
    </div>
  );
};
