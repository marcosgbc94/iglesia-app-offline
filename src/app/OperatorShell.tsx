import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  BarChart3,
  BatteryMedium,
  Bell,
  Bluetooth,
  BookMarked,
  BookOpen,
  Cable,
  CalendarDays,
  Church,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Compass,
  Disc3,
  EyeOff,
  Film,
  Globe,
  Headphones,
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
  MonitorSpeaker,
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
  Smartphone,
  Sparkles,
  Speaker,
  Square,
  Sun,
  Tags,
  Timer,
  Tv,
  User as UserIcon,
  UserCog,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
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
import { useOnlineStatus } from "@/lib/useOnlineStatus";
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
import { RemoteControlPopoverContent } from "@/components/live/RemoteControlPopover";

const SetlistsWorkspace = lazy(() =>
  import("@/features/setlists/SetlistsWorkspace").then((m) => ({ default: m.SetlistsWorkspace }))
);
const PlannerWorkspace = lazy(() =>
  import("@/features/planner/PlannerWorkspace").then((m) => ({ default: m.PlannerWorkspace }))
);
const StylesWorkspace = lazy(() =>
  import("@/features/styles/StylesWorkspace").then((m) => ({ default: m.StylesWorkspace }))
);
const StatsWorkspace = lazy(() =>
  import("@/features/stats/StatsWorkspace").then((m) => ({ default: m.StatsWorkspace }))
);
const ChurchWorkspace = lazy(() =>
  import("@/features/church/ChurchWorkspace").then((m) => ({ default: m.ChurchWorkspace }))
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
import { Button } from "@/components/ui/button";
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
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/primitives";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  PasswordStrengthMeter,
  isPasswordPolicyBlocked,
  useStrongPasswordRequired,
} from "@/components/ui/password-strength";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Popover } from "@/components/ui/popover";
import { GlobalContextMenuHost } from "@/components/ui/context-menu";
import {
  CountdownPopoverContent,
  GlobalCommandPalette,
  LowerThirdPopoverContent,
  ReactionPopoverContent,
  StageMessagePopoverContent,
} from "@/components/live/LiveToolsOverlay";
import {
  OnboardingTour,
  hasCompletedTour,
  markTourCompleted,
} from "@/components/live/OnboardingTour";
import { SongAvatar, getContrastingTextColor } from "@/components/songs/SongAvatar";
import { formatSongTitle } from "@/lib/utils";
import { ShortcutKbd } from "@/components/ui/kbd";
import {
  comboHasModifier,
  isBareOverlayGuardCombo,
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
import type { ChurchMinistry, MonitorDescriptor, Person } from "@/types/models";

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
    planner: t("nav.planner"),
    styles: t("nav.styles"),
    stats: t("nav.stats"),
    church: t("nav.church"),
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
    bibleColor,
    lowerThird,
    setLowerThird,
    stageMessage,
    countdown,
    reaction,
    screensaverLogo,
    songAudioState,
    songVideoState,
    songYoutubeState,
    audioOutputInfo,
    setAudioOutputInfo,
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
  const isOnline = useOnlineStatus();
  const requireStrongPassword = useStrongPasswordRequired();
  const [remoteOpen, setRemoteOpen] = useState(false);
  const [remoteRunning, setRemoteRunning] = useState(false);

  useEffect(() => {
    void api
      .getRemoteServerStatus()
      .then((s) => setRemoteRunning(s.running))
      .catch(() => {});
  }, []);

  const refreshAudioOutput = () => {
    void api
      .getDefaultAudioOutput()
      .then((info) => setAudioOutputInfo(info))
      .catch(() => {});
  };

  useEffect(() => {
    refreshAudioOutput();
    const onDeviceChange = () => refreshAudioOutput();
    navigator.mediaDevices?.addEventListener?.("devicechange", onDeviceChange);
    return () => {
      navigator.mediaDevices?.removeEventListener?.("devicechange", onDeviceChange);
    };
  }, []);

  const renderAudioOutputIcon = (kind?: string, className = "h-3.5 w-3.5") => {
    switch (kind) {
      case "hdmi":
        return <MonitorSpeaker className={`${className} text-sky-500 shrink-0`} />;
      case "bluetooth":
        return <Bluetooth className={`${className} text-indigo-500 shrink-0`} />;
      case "headphones":
        return <Headphones className={`${className} text-violet-500 shrink-0`} />;
      case "usb":
        return <Cable className={`${className} text-amber-500 shrink-0`} />;
      default:
        return <Speaker className={`${className} text-emerald-500 shrink-0`} />;
    }
  };

  const audioOutputKindLabel = (() => {
    switch (audioOutputInfo?.kind) {
      case "hdmi":
        return t("header.audioOutputKindHdmi");
      case "bluetooth":
        return t("header.audioOutputKindBluetooth");
      case "headphones":
        return t("header.audioOutputKindHeadphones");
      case "usb":
        return t("header.audioOutputKindUsb");
      default:
        return t("header.audioOutputKindSpeaker");
    }
  })();
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountDisplayName, setAccountDisplayName] = useState("");
  const [accountUsePersonName, setAccountUsePersonName] = useState(false);
  const [accountLinkedPerson, setAccountLinkedPerson] = useState<Person | null>(null);
  const [accountMinistries, setAccountMinistries] = useState<
    { ministry: ChurchMinistry; isLeader: boolean }[]
  >([]);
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
  const [reactionOpen, setReactionOpen] = useState(false);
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

  // Auto-dismiss timed/push lower-third banners when their countdown expires
  useEffect(() => {
    if (!lowerThird?.active || !lowerThird.expiresAtEpochMs) return;
    const remainingMs = lowerThird.expiresAtEpochMs - Date.now();
    if (remainingMs <= 0) {
      setLowerThird(null);
      return;
    }
    const timer = window.setTimeout(() => {
      const current = useProjectionStore.getState().lowerThird;
      if (current?.expiresAtEpochMs && Date.now() >= current.expiresAtEpochMs - 50) {
        setLowerThird(null);
      }
    }, remainingMs);
    return () => window.clearTimeout(timer);
  }, [lowerThird?.active, lowerThird?.expiresAtEpochMs, setLowerThird]);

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
      if (recordingShortcut || e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      const isTyping = Boolean(
        target &&
          (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)
      );
      const hasInteractiveOverlay = Boolean(
        document.querySelector(
          '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]'
        )
      );

      const canTrigger = (combo: string) => {
        if (!matchesShortcutEvent(e, combo)) return false;
        if (isTyping && !comboHasModifier(combo)) return false;
        if (hasInteractiveOverlay && isBareOverlayGuardCombo(combo)) return false;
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
        const st = useProjectionStore.getState();
        if (st.songYoutubeState?.active) {
          e.preventDefault();
          window.dispatchEvent(
            new CustomEvent("himnario:song-youtube-cmd", { detail: "toggle_play" })
          );
        } else if (st.songVideoState) {
          e.preventDefault();
          window.dispatchEvent(
            new CustomEvent("himnario:song-video-cmd", { detail: "toggle_play" })
          );
        } else if (st.songYoutubeState) {
          e.preventDefault();
          window.dispatchEvent(
            new CustomEvent("himnario:song-youtube-cmd", { detail: "toggle_play" })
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
      } else if (canTrigger(shortcuts.nav_planner)) {
        e.preventDefault();
        setActiveTab("planner");
      } else if (canTrigger(shortcuts.nav_styles)) {
        e.preventDefault();
        setActiveTab("styles");
      } else if (canTrigger(shortcuts.nav_stats)) {
        e.preventDefault();
        setActiveTab("stats");
      } else if (canTrigger(shortcuts.nav_church)) {
        e.preventDefault();
        setActiveTab("church");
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

  const topLiveNavItems: {
    id: ActiveNavTab;
    label: string;
    icon: React.ReactNode;
    shortcutId: ShortcutActionId;
  }[] = [
    { id: "hymnal", label: t("nav.hymnal"), icon: <Music className="h-3.5 w-3.5 shrink-0" />, shortcutId: "nav_hymnal" },
    { id: "bible", label: t("nav.bible"), icon: <BookOpen className="h-3.5 w-3.5 shrink-0" />, shortcutId: "nav_bible" },
    { id: "alerts", label: t("nav.alerts"), icon: <Bell className="h-3.5 w-3.5 shrink-0" />, shortcutId: "nav_alerts" },
  ];

  const mainNavItems: {
    id: ActiveNavTab;
    label: string;
    icon: React.ReactNode;
    shortcutId?: ShortcutActionId;
  }[] = [
    { id: "dashboard", label: t("nav.dashboard"), icon: <Home className="h-4 w-4 shrink-0" />, shortcutId: "nav_dashboard" },
    { id: "setlists", label: t("nav.setlists"), icon: <ListMusic className="h-4 w-4 shrink-0" />, shortcutId: "nav_setlists" },
    { id: "planner", label: t("nav.planner"), icon: <CalendarDays className="h-4 w-4 shrink-0" />, shortcutId: "nav_planner" },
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
  const hasSongMediaLive = Boolean(
    songAudioState?.playing ||
      songVideoState?.active ||
      songYoutubeState?.active
  );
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
    if (source === "song" || hasSongMediaLive) setActiveTab("hymnal");
    else if (source === "bible") setActiveTab("bible");
    else if (source === "alert" || (hasMediaOverlay && !mediaOverlay?.songUuid))
      setActiveTab("alerts");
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

  const getAccountPersonFullName = (
    u: { firstName?: string | null; lastName?: string | null; motherLastName?: string | null } | null
  ) =>
    u
      ? [u.firstName, u.lastName, u.motherLastName]
          .map((s) => (s ?? "").trim())
          .filter((s) => s.length > 0 && s !== "-")
          .join(" ")
      : "";

  const openAccountModal = () => {
    if (!activeUser) return;
    const personFull = getAccountPersonFullName(activeUser);
    setAccountDisplayName(activeUser.displayName);
    setAccountUsePersonName(
      Boolean(personFull) && activeUser.displayName.trim() === personFull
    );
    setAccountLinkedPerson(null);
    setAccountMinistries([]);
    setAccountCurrentPassword("");
    setAccountPassword("");
    setAccountPasswordConfirm("");
    setAccountError(null);
    setAccountModalOpen(true);
    if (activeUser.personUuid) {
      const targetPersonUuid = activeUser.personUuid;
      void Promise.all([
        api.listPeople(false).catch(() => []),
        api.listChurchMinistries().catch(() => []),
      ]).then(([peopleList, ministriesList]) => {
        const found = peopleList.find((p) => p.uuid === targetPersonUuid) ?? null;
        setAccountLinkedPerson(found);
        if (found) {
          const full = getAccountPersonFullName(found);
          setAccountUsePersonName(
            Boolean(full) && activeUser.displayName.trim() === full
          );
        }
        const matched = ministriesList
          .filter((m) => m.active)
          .flatMap((m) => {
            if ((m.leaders ?? []).some((p) => p.uuid === targetPersonUuid)) {
              return [{ ministry: m, isLeader: true }];
            }
            if ((m.members ?? []).some((p) => p.uuid === targetPersonUuid)) {
              return [{ ministry: m, isLeader: false }];
            }
            return [];
          });
        setAccountMinistries(matched);
      });
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (accountPassword && isPasswordPolicyBlocked(accountPassword, requireStrongPassword)) {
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

          <div className="inline-flex items-center gap-0.5 rounded-full border border-border/75 bg-muted/60 dark:bg-white/[0.06] p-0.5 shadow-sm shrink-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  disabled={!canGoBack}
                  onClick={goBack}
                  aria-label={t("header.back")}
                  className="h-7 w-7 rounded-full flex items-center justify-center transition-all text-muted-foreground hover:text-foreground hover:bg-black/[0.06] dark:hover:bg-white/[0.09] disabled:opacity-35 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-2">
                <span>{prevTab ? `${t("header.back")}: ${TAB_LABELS[prevTab]}` : t("header.back")}</span>
                <ShortcutKbd combo="Alt+ArrowLeft" />
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  disabled={!canGoForward}
                  onClick={goForward}
                  aria-label={t("header.forward")}
                  className="h-7 w-7 rounded-full flex items-center justify-center transition-all text-muted-foreground hover:text-foreground hover:bg-black/[0.06] dark:hover:bg-white/[0.09] disabled:opacity-35 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="flex items-center gap-2">
                <span>{nextTab ? `${t("header.forward")}: ${TAB_LABELS[nextTab]}` : t("header.forward")}</span>
                <ShortcutKbd combo="Alt+ArrowRight" />
              </TooltipContent>
            </Tooltip>
          </div>

          <div className="h-5 w-px bg-border/80 mx-1.5 shrink-0" />

          {/* System Status Icons (Audio Output + Internet) with Hover Cards */}
          <div className="inline-flex items-center gap-1 shrink-0">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={t("header.audioOutputLabel")}
                  onClick={refreshAudioOutput}
                  className="h-8 w-8 rounded-full border border-border/75 bg-muted/60 dark:bg-white/[0.06] hover:bg-background/95 hover:border-border flex items-center justify-center transition-all shadow-sm shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {renderAudioOutputIcon(audioOutputInfo?.kind)}
                </button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="start" className="w-64 p-3">
                <div className="flex items-start gap-2.5">
                  <span className="h-8 w-8 rounded-lg bg-muted/80 border border-border/60 flex items-center justify-center shrink-0">
                    {renderAudioOutputIcon(audioOutputInfo?.kind, "h-4 w-4")}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-foreground">
                        {t("header.audioOutputLabel")}
                      </span>
                      <span className="rounded-full bg-muted px-1.5 py-0.5 text-[9.5px] font-medium text-muted-foreground shrink-0">
                        {audioOutputKindLabel}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-foreground/90 mt-1 break-words leading-snug">
                      {audioOutputInfo?.name || t("header.audioOutputUnavailable")}
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-1.5">
                      {t("header.audioOutputClickRefresh")}
                    </p>
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  tabIndex={0}
                  role="status"
                  aria-label={isOnline ? t("common.online") : t("common.offline")}
                  className="h-8 w-8 rounded-full border border-border/75 bg-muted/60 dark:bg-white/[0.06] flex items-center justify-center transition-all shadow-sm shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {isOnline ? (
                    <Wifi className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <WifiOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                  )}
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="start" className="w-64 p-3">
                <div className="flex items-start gap-2.5">
                  <span
                    className={`h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 ${
                      isOnline
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {isOnline ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-foreground">
                        {t("header.networkStatusLabel")}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold shrink-0 ${
                          isOnline
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {isOnline ? t("common.online") : t("common.offline")}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                      {isOnline ? t("header.networkOnlineDesc") : t("header.networkOfflineDesc")}
                    </p>
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>

            <div className="h-4 w-px bg-border/80 mx-0.5 shrink-0" />

            <Popover
              open={remoteOpen}
              onOpenChange={setRemoteOpen}
              align="start"
              sideOffset={10}
              className="w-[348px]"
              trigger={
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("header.remoteControl")}
                      aria-pressed={remoteRunning || remoteOpen}
                      onClick={() => setRemoteOpen((prev) => !prev)}
                      className={`relative h-8 w-8 rounded-full border flex items-center justify-center transition-all shadow-sm shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                        remoteRunning
                          ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20"
                          : remoteOpen
                            ? "border-primary/50 bg-primary/15 text-primary"
                            : "border-border/75 bg-muted/60 dark:bg-white/[0.06] hover:bg-background/95 hover:border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      {remoteRunning && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.9)] animate-pulse"
                        />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" align="start">
                    {remoteRunning
                      ? t("header.remoteControlActive")
                      : t("header.remoteControl")}
                  </TooltipContent>
                </Tooltip>
              }
            >
              <RemoteControlPopoverContent
                onClose={() => setRemoteOpen(false)}
                onStatusChange={(running) => setRemoteRunning(running)}
              />
            </Popover>
          </div>
        </div>

        {/* Center: Primary Live Module Tabs (Hymnal, Bible, Alerts) */}
        <div className="flex items-center justify-center min-w-0">
          <nav
            data-tour="top-nav"
            aria-label={t("shell.mainModulesAria")}
            className="inline-flex items-center gap-0.5 rounded-full border border-border/75 bg-muted/60 dark:bg-white/[0.06] p-0.5 shadow-sm"
          >
            {topLiveNavItems.map((item) => {
              const active = activeTab === item.id;
              const isLiveOnProjector =
                projectorOpen &&
                panicMode === "normal" &&
                ((item.id === "hymnal" && (source === "song" || hasSongMediaLive)) ||
                  (item.id === "bible" && source === "bible") ||
                  (item.id === "alerts" &&
                    (source === "alert" || (hasMediaOverlay && !mediaOverlay?.songUuid))));
              return (
                <Tooltip key={item.id}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-current={active ? "page" : undefined}
                      onClick={() => setActiveTab(item.id)}
                      className={`relative h-7 rounded-full px-3.5 inline-flex items-center gap-1.5 text-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                        active
                          ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                          : "font-medium text-muted-foreground hover:text-foreground hover:bg-black/[0.05] dark:hover:bg-white/[0.08]"
                      }`}
                    >
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                      {isLiveOnProjector && (
                        <span
                          aria-label={t("shell.liveOnExternalAria")}
                          className={`h-1.5 w-1.5 rounded-full shrink-0 animate-pulse ${
                            active
                              ? "bg-emerald-200 shadow-[0_0_6px_rgba(167,243,208,0.95)]"
                              : "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.9)]"
                          }`}
                        />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="flex items-center gap-2">
                    <span>{item.label}</span>
                    {isLiveOnProjector && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 text-[10px] font-semibold">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                        {t("header.liveBadge")}
                      </span>
                    )}
                    <ShortcutKbd combo={shortcuts[item.shortcutId]} />
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </nav>
        </div>

        {/* Right: Cloud Sync (optional) + Global Search Icon + 3-Theme Pill + Concentric Profile pill */}
        <div className="flex items-center justify-end gap-1.5">
          {/* Cloud Sync Button — ONLY rendered when compiled with feature flag `cloud-sync` */}
          {cloudSyncEnabled && (
            <>
              <Button size="sm" variant="outline" className="mr-1 h-8">
                <Cloud className="h-4 w-4" /> {t("shell.syncButton")}
              </Button>
              <div className="h-5 w-px bg-border/80 mx-1 shrink-0" />
            </>
          )}

          {/* Global Search Icon Button (opens Command Palette) */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                data-tour="command-palette"
                aria-label={t("header.quickSearch")}
                onClick={() => {
                  setCommandPaletteSeedQuery("");
                  setCommandPaletteOpen(true);
                }}
                className="h-8 w-8 rounded-full border border-border/75 bg-muted/60 dark:bg-white/[0.06] hover:bg-background/95 hover:border-border text-muted-foreground hover:text-foreground flex items-center justify-center transition-all shadow-sm shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <Search className="h-3.5 w-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="flex items-center gap-2">
              <span>{t("header.quickSearch")}</span>
              <ShortcutKbd combo="Mod+K" />
            </TooltipContent>
          </Tooltip>

          {/* 3-Theme Switcher Pill (Light / Dark / System) */}
          <div
            role="group"
            aria-label={t("header.changeTheme")}
            className="inline-flex items-center gap-0.5 rounded-full border border-border/75 bg-muted/60 dark:bg-white/[0.06] p-0.5 shrink-0"
          >
            {(
              [
                { id: "light" as const, icon: Sun, label: t("header.themeLight") },
                { id: "dark" as const, icon: Moon, label: t("header.themeDark") },
                { id: "system" as const, icon: Laptop, label: t("header.themeSystem") },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = uiTheme === opt.id;
              return (
                <Tooltip key={opt.id}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={opt.label}
                      aria-pressed={active}
                      onClick={() => {
                        if (uiTheme === opt.id) return;
                        setUiTheme(opt.id);
                        const updated = { ...preferences, uiTheme: opt.id };
                        setPreferences(updated);
                        void api.savePreferences(updated, false).catch(() => {});
                      }}
                      className={`h-7 w-7 rounded-full flex items-center justify-center transition-all ${
                        active
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground hover:bg-black/[0.06] dark:hover:bg-white/[0.09]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>{opt.label}</TooltipContent>
                </Tooltip>
              );
            })}
          </div>

          {activeUser && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  data-tour="profile-menu"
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
              <DropdownMenuContent align="end" className="w-64 p-1.5">
                {/* Elevated Profile Header Card */}
                <div className="rounded-xl bg-gradient-to-br from-primary/15 via-primary/5 to-transparent p-2.5 mb-1.5 flex items-center gap-2.5">
                  <span className="h-10 w-10 rounded-full bg-primary text-primary-foreground shadow-sm ring-2 ring-primary/25 flex items-center justify-center shrink-0">
                    <UserIcon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate leading-tight">
                      {activeUser.displayName}
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                      @{activeUser.username}
                    </div>
                    <span className="mt-1 inline-flex items-center rounded-full bg-primary/15 text-primary px-2 py-0.5 text-[10px] font-semibold leading-none">
                      {activeRoleLabel}
                    </span>
                  </div>
                </div>

                {/* Switch active access profile when user has multiple roles */}
                {!activeUser.isChurchAccount &&
                  activeUser.roles &&
                  activeUser.roles.length > 1 && (
                    <>
                      <div className="px-2.5 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {t("settingsUsers.switchProfileSection")}
                      </div>
                      <div className="px-2 pb-1.5 flex items-center gap-1 flex-wrap">
                        {activeUser.roles.map((r) => {
                          const isCurrent = activeUser.role === r;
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
                              disabled={isCurrent}
                              onClick={async () => {
                                try {
                                  const updated = await api.switchActiveRole(r);
                                  setSession(updated, useAppStore.getState().church);
                                  notifySuccess(
                                    t("settingsUsers.switchProfileSuccessTitle"),
                                    t("settingsUsers.switchProfileSuccessDesc", { role: label })
                                  );
                                } catch (err) {
                                  showErrorDialog(t("settingsUsers.switchProfileError"), err);
                                }
                              }}
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border transition-colors ${
                                isCurrent
                                  ? "bg-primary text-primary-foreground border-primary cursor-default"
                                  : "bg-background/70 text-muted-foreground border-border/80 hover:text-foreground hover:bg-accent"
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                      <DropdownMenuSeparator className="my-1" />
                    </>
                  )}

                {/* Account & Settings */}
                <DropdownMenuItem onSelect={openAccountModal} className="rounded-lg py-1.5 gap-2.5">
                  <span className="h-6 w-6 rounded-md bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                    <UserCog className="h-3.5 w-3.5" />
                  </span>
                  <span className="font-medium">{t("header.myProfile")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => setActiveTab("church")}
                  className="rounded-lg py-1.5 justify-between gap-2"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <span className="h-6 w-6 rounded-md bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                      <Church className="h-3.5 w-3.5" />
                    </span>
                    <span className="font-medium">{t("nav.church")}</span>
                  </span>
                  <ShortcutKbd combo={shortcuts.nav_church} />
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => setActiveTab("settings")}
                  className="rounded-lg py-1.5 justify-between gap-2"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <span className="h-6 w-6 rounded-md bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                      <Settings className="h-3.5 w-3.5" />
                    </span>
                    <span className="font-medium">{t("nav.settings")}</span>
                  </span>
                  <ShortcutKbd combo={shortcuts.nav_settings} />
                </DropdownMenuItem>

                <DropdownMenuSeparator className="my-1.5" />

                {/* Help & Info */}
                <DropdownMenuItem
                  onSelect={() => setShortcutsGuideOpen(true)}
                  className="rounded-lg py-1.5 justify-between gap-2"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <span className="h-6 w-6 rounded-md bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                      <Keyboard className="h-3.5 w-3.5" />
                    </span>
                    <span>{t("header.shortcutsGuide")}</span>
                  </span>
                  <ShortcutKbd combo="F1" />
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setTourOpen(true)} className="rounded-lg py-1.5 gap-2.5">
                  <span className="h-6 w-6 rounded-md bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                    <Compass className="h-3.5 w-3.5" />
                  </span>
                  <span>{t("header.welcomeTour")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setAboutLegalOpen(true)} className="rounded-lg py-1.5 gap-2.5">
                  <span className="h-6 w-6 rounded-md bg-muted/80 text-muted-foreground flex items-center justify-center shrink-0">
                    <Info className="h-3.5 w-3.5" />
                  </span>
                  <span>{t("header.aboutLegal")}</span>
                </DropdownMenuItem>

                <DropdownMenuSeparator className="my-1.5" />

                {/* Session & Exit */}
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
                  className="rounded-lg py-1.5 gap-2.5"
                >
                  <span className="h-6 w-6 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <LogOut className="h-3.5 w-3.5" />
                  </span>
                  <span className="font-medium">{t("header.signOut")}</span>
                </DropdownMenuItem>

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
                  className="rounded-lg py-1.5 gap-2.5"
                >
                  <span className="h-6 w-6 rounded-md bg-destructive/15 text-destructive flex items-center justify-center shrink-0">
                    <Power className="h-3.5 w-3.5" />
                  </span>
                  <span className="font-medium">{t("header.exitApp")}</span>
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
                ((item.id === "hymnal" && (source === "song" || hasSongMediaLive)) ||
                  (item.id === "bible" && source === "bible") ||
                  (item.id === "alerts" &&
                    (source === "alert" || (hasMediaOverlay && !mediaOverlay?.songUuid))));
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
          {battery.onBattery && !lowPowerMode && !batteryPromptDismissed && (
            <div className="shrink-0 px-6 pt-2">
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

          {/* Unified Workspace Frame: keeps Breadcrumb glued directly above main content when vertically centered */}
          <div
            className={`flex-1 min-h-0 flex flex-col w-full overflow-hidden ${
              activeTab !== "dashboard" && activeTab !== "stats"
                ? "workspace-frame-capped"
                : ""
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
                const activeSub =
                  breadcrumbSubLabel && breadcrumbSubLabel.tab === activeTab
                    ? breadcrumbSubLabel
                    : null;
                const subLabel = activeSub?.label ?? null;
                const subParent = activeSub?.parent ?? null;
                const subTabClick = activeSub?.onTabClick;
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
                                {subTabClick ? (
                                  <BreadcrumbLink onClick={subTabClick}>
                                    {currentTabLabel}
                                  </BreadcrumbLink>
                                ) : (
                                  <span className="text-muted-foreground">{currentTabLabel}</span>
                                )}
                              </BreadcrumbItem>
                              <BreadcrumbItem className="sm:hidden">
                                <BreadcrumbEllipsis />
                              </BreadcrumbItem>
                              {subParent && (
                                <>
                                  <BreadcrumbSeparator />
                                  <BreadcrumbItem>
                                    <BreadcrumbLink onClick={subParent.onClick}>
                                      {subParent.label}
                                    </BreadcrumbLink>
                                  </BreadcrumbItem>
                                </>
                              )}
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
            {activeTab === "planner" && <PlannerWorkspace />}
            {activeTab === "styles" && <StylesWorkspace />}
            {activeTab === "stats" && <StatsWorkspace />}
            {activeTab === "church" && <ChurchWorkspace />}
            {activeTab === "authors" && canManageCatalogs && <CatalogWorkspace kind="authors" />}
            {activeTab === "tags" && canManageCatalogs && <CatalogWorkspace kind="tags" />}
            {activeTab === "languages" && canManageCatalogs && <CatalogWorkspace kind="languages" />}
            {activeTab === "songTypes" && canManageCatalogs && <CatalogWorkspace kind="songTypes" />}
            {activeTab === "musicGenres" && canManageCatalogs && <CatalogWorkspace kind="musicGenres" />}
            {activeTab === "sources" && isAdmin && <SourcesWorkspace />}
            {activeTab === "settings" && <SettingsWorkspace />}
          </Suspense>
          </div>
          </div>
        </main>

        {/* BOTTOM LIVE PLAYER BAR (Full-width Extended or Floating Dock) */}
        <footer
          data-tour="live-bar"
          aria-label={t("shell.liveBarAria")}
          className={`absolute z-30 grid grid-cols-[minmax(120px,0.72fr)_auto_minmax(max-content,1fr)] items-center shrink-0 overflow-hidden transition-all duration-300 ${
            liveBarDock
              ? "bottom-3 left-1/2 -translate-x-1/2 w-[min(calc(100%-2.5rem),1220px)] h-14 px-3 gap-2.5 rounded-2xl border border-white/25 shadow-2xl"
              : "inset-x-0 bottom-0 h-16 px-4 gap-3"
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
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={handleJumpToLiveSource}
            disabled={!isLiveActive && !hasMediaOverlay && !hasSongMediaLive}
            title={
              isLiveActive || hasMediaOverlay || hasSongMediaLive
                ? t("liveBar.jumpToSource")
                : t("liveBar.noActiveBroadcast")
            }
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-xl px-1.5 py-1 -mx-1.5 transition-colors enabled:hover:bg-white/10 disabled:cursor-default"
          >
            {!hasMediaOverlay && isLiveActive && source === "song" ? (
              <SongAvatar
                title={songTitle || currentSlide?.title || "C"}
                color={songTypeColor}
                isMix={songIsMix}
                size="md"
                className={`${liveBarDock ? "h-9 w-9" : "h-10 w-10"} rounded-xl border border-white/25 shadow-md`}
              />
            ) : !hasMediaOverlay && isLiveActive && source === "bible" && bibleColor?.trim() ? (
              <div
                className={`${liveBarDock ? "h-9 w-9" : "h-10 w-10"} rounded-xl flex items-center justify-center shrink-0 border border-white/25 shadow-md`}
                style={{
                  backgroundColor: bibleColor.trim(),
                  color: getContrastingTextColor(bibleColor.trim()),
                }}
              >
                <BookOpen className="h-4.5 w-4.5" />
              </div>
            ) : (
              <div
                className={`${liveBarDock ? "h-9 w-9" : "h-10 w-10"} rounded-xl flex items-center justify-center shrink-0 border border-white/20 ${
                  (isLiveActive || hasMediaOverlay || hasSongMediaLive) && panicMode === "normal"
                    ? "bg-white/20 shadow-inner"
                    : "bg-white/10"
                }`}
              >
                {hasMediaOverlay ? (
                  mediaOverlay?.kind === "youtube" ? (
                    <Youtube className="h-4.5 w-4.5" />
                  ) : (
                    <Film className="h-4.5 w-4.5" />
                  )
                ) : !isLiveActive && songAudioState?.playing ? (
                  <Music className="h-4.5 w-4.5" />
                ) : !isLiveActive ? (
                  <MonitorOff className="h-4.5 w-4.5 opacity-70" />
                ) : source === "alert" ? (
                  <Bell className="h-4.5 w-4.5" />
                ) : source === "bible" ? (
                  <BookOpen className="h-4.5 w-4.5" />
                ) : (
                  <Music className="h-4.5 w-4.5" />
                )}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    (isLiveActive || hasMediaOverlay || hasSongMediaLive) && panicMode === "normal"
                      ? "bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)] animate-pulse"
                      : panicMode === "blackout" || panicMode === "clear_text"
                        ? "bg-amber-300"
                        : "bg-current opacity-40"
                  }`}
                />
                <span className="text-xs font-bold truncate">
                  {hasMediaOverlay
                    ? mediaOverlay?.label || t("shell.mediaVideo")
                    : !isLiveActive && songAudioState?.playing
                      ? songAudioState.songTitle
                        ? formatSongTitle(songAudioState.songTitle)
                        : songAudioState.filename
                      : !isLiveActive
                        ? t("liveBar.noActiveBroadcast")
                        : source === "song"
                          ? formatSongTitle(songTitle || currentSlide?.title || t("header.liveBadge"))
                          : songTitle || currentSlide?.title || t("header.liveBadge")}
                </span>
                {panicMode !== "normal" && (
                  <span className="rounded-full bg-black/30 border border-white/20 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide shrink-0 text-white">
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
                ) : !isLiveActive && songAudioState?.playing ? (
                  <span>
                    {songAudioState.filename} • {t("shell.mediaPlaying")}
                    {songAudioState.muted ? t("shell.mediaMutedSuffix") : ""}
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

          {setlistPlayback && isLiveActive && !liveBarDock && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("setlists");
                    window.dispatchEvent(new CustomEvent("himnario:open-active-setlist"));
                  }}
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
        <div className="flex items-center justify-center gap-1.5 shrink-0">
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

          <div className="h-5 w-px bg-current/20 mx-0.5" />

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
            (!isLiveActive && activeTab === "hymnal" && Boolean(selectedSongUuid))) && (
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
                  className={`${
                    liveBarDock ? "h-9 w-9" : "h-10 w-10"
                  } rounded-full flex items-center justify-center bg-white text-slate-900 hover:scale-105 active:scale-95 disabled:opacity-40 shadow-md transition-all`}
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

          {hasMediaOverlay && mediaOverlay && !mediaOverlay.songUuid && (
            <>
              <div className="h-5 w-px bg-current/20 mx-0.5" />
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

          <div className="h-5 w-px bg-current/20 mx-1" />

          <div
            className={`inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/15 shrink-0 ${
              liveBarDock ? "p-0.5" : "p-1"
            }`}
          >
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={t("shell.blackoutAria")}
                  aria-pressed={panicMode === "blackout"}
                  onClick={() => togglePanicMode("blackout")}
                  className={`${
                    liveBarDock ? "h-7 w-7" : "h-8 w-8"
                  } rounded-full flex items-center justify-center transition-all ${
                    panicMode === "blackout"
                      ? "bg-red-500 text-white shadow-sm"
                      : "hover:bg-white/15"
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
                  className={`${
                    liveBarDock ? "h-7 w-7" : "h-8 w-8"
                  } rounded-full flex items-center justify-center transition-all ${
                    panicMode === "clear_text"
                      ? "bg-amber-500 text-white shadow-sm"
                      : "hover:bg-white/15"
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
                  className={`${
                    liveBarDock ? "h-7 w-7" : "h-8 w-8"
                  } rounded-full flex items-center justify-center transition-all ${
                    panicMode === "screensaver"
                      ? "bg-white/25 text-white shadow-sm"
                      : "hover:bg-white/15"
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
        </div>

        {/* RIGHT: Compact Song Audio & Video Controls + Live Tools (Lower Third, Stage Message, Countdown) */}
        <div className="flex items-center justify-end gap-1 min-w-0 shrink-0">
          {(() => {
            const isSongLive = isLiveActive && source === "song";
            const showSongAudioPill = Boolean(
              songAudioState &&
                (isSongLive ||
                  (!isLiveActive && activeTab === "hymnal") ||
                  songAudioState.playing ||
                  songAudioState.currentTime > 0)
            );
            const showSongVideoPill = Boolean(
              songVideoState &&
                (isSongLive ||
                  (!isLiveActive && activeTab === "hymnal") ||
                  songVideoState.active)
            );
            const showSongYoutubePill = Boolean(
              songYoutubeState &&
                (isSongLive ||
                  (!isLiveActive && activeTab === "hymnal") ||
                  songYoutubeState.active)
            );

            return (
              <>
                {showSongAudioPill && songAudioState && (
            <div
              className={`inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/15 text-white shrink-0 ${
                liveBarDock ? "p-0.5 pl-1.5" : "p-1 pl-2"
              }`}
              title={t("shell.songAudioTitle", { filename: songAudioState.filename })}
            >
              <Music className="h-3.5 w-3.5 opacity-80 shrink-0" />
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
                    className={`${
                      liveBarDock ? "h-7 w-7" : "h-8 w-8"
                    } rounded-full flex items-center justify-center transition-all ${
                      songAudioState.playing
                        ? "bg-emerald-400 text-slate-950 shadow-sm"
                        : "bg-white/15 hover:bg-white/25 text-white"
                    }`}
                  >
                    {songAudioState.playing ? (
                      <Pause className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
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
                    className={`${
                      liveBarDock ? "h-7 w-7" : "h-8 w-8"
                    } rounded-full flex items-center justify-center hover:bg-white/20 transition-colors`}
                  >
                    {songAudioState.muted ? (
                      <VolumeX className="h-3.5 w-3.5 opacity-75" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  {songAudioState.muted ? t("shell.unmuteAudio") : t("shell.muteAudio")}
                </TooltipContent>
              </Tooltip>

              {(songAudioState.playing || songAudioState.currentTime > 0) && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("songMedia.stopAudio")}
                      onClick={() =>
                        window.dispatchEvent(
                          new CustomEvent("himnario:song-audio-cmd", { detail: "stop" })
                        )
                      }
                      className={`${
                        liveBarDock ? "h-7 w-7" : "h-8 w-8"
                      } rounded-full flex items-center justify-center bg-rose-500/85 hover:bg-rose-500 text-white shadow-sm transition-colors`}
                    >
                      <Square className="h-3 w-3 fill-current" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>{t("songMedia.stopAudio")}</TooltipContent>
                </Tooltip>
              )}
            </div>
          )}

          {showSongVideoPill && songVideoState && (
            <div
              className={`inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/15 text-white shrink-0 ${
                liveBarDock ? "p-0.5 pl-1.5" : "p-1 pl-2"
              }`}
              title={t("shell.songVideoTitle", {
                kind: t("shell.mediaVideo"),
                label: songVideoState.label,
              })}
            >
              <Film className="h-3.5 w-3.5 opacity-80 shrink-0" />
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
                    className={`${
                      liveBarDock ? "h-7 w-7" : "h-8 w-8"
                    } rounded-full flex items-center justify-center transition-all ${
                      songVideoState.playing
                        ? "bg-sky-400 text-slate-950 shadow-sm"
                        : "bg-white/15 hover:bg-white/25 text-white"
                    }`}
                  >
                    {songVideoState.playing ? (
                      <Pause className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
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
                <>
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
                        className={`${
                          liveBarDock ? "h-7 w-7" : "h-8 w-8"
                        } rounded-full flex items-center justify-center hover:bg-white/20 transition-colors`}
                      >
                        {songVideoState.muted ? (
                          <VolumeX className="h-3.5 w-3.5 opacity-75" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {songVideoState.muted ? t("shell.unmuteVideo") : t("shell.muteVideo")}
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={t("songMedia.stopVideo")}
                        onClick={() =>
                          window.dispatchEvent(
                            new CustomEvent("himnario:song-video-cmd", { detail: "stop" })
                          )
                        }
                        className={`${
                          liveBarDock ? "h-7 w-7" : "h-8 w-8"
                        } rounded-full flex items-center justify-center bg-rose-500/85 hover:bg-rose-500 text-white shadow-sm transition-colors`}
                      >
                        <Square className="h-3 w-3 fill-current" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>{t("songMedia.stopVideo")}</TooltipContent>
                  </Tooltip>
                </>
              )}
            </div>
          )}

          {showSongYoutubePill && songYoutubeState && (
            <div
              className={`inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/15 text-white shrink-0 ${
                liveBarDock ? "p-0.5 pl-1.5" : "p-1 pl-2"
              }`}
              title={t("shell.songVideoTitle", {
                kind: "YouTube",
                label: songYoutubeState.label,
              })}
            >
              <Youtube className="h-3.5 w-3.5 text-red-400 shrink-0" />
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={
                      songYoutubeState.playing
                        ? t("shell.pauseYoutube")
                        : songYoutubeState.active
                          ? t("shell.resumeYoutube")
                          : t("shell.playYoutube")
                    }
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent("himnario:song-youtube-cmd", { detail: "toggle_play" })
                      )
                    }
                    className={`${
                      liveBarDock ? "h-7 w-7" : "h-8 w-8"
                    } rounded-full flex items-center justify-center transition-all ${
                      songYoutubeState.playing
                        ? "bg-red-500 text-white shadow-sm"
                        : "bg-white/15 hover:bg-white/25 text-white"
                    }`}
                  >
                    {songYoutubeState.playing ? (
                      <Pause className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent className="flex items-center gap-2">
                  <span>
                    {t("shell.songVideoTooltip", {
                      action: songYoutubeState.playing
                        ? t("shell.pauseYoutube")
                        : songYoutubeState.active
                          ? t("shell.resumeYoutube")
                          : t("shell.playYoutube"),
                      label: songYoutubeState.label,
                      output: audioOutputInfo
                        ? t("shell.audioOutputSuffix", { name: audioOutputInfo.name })
                        : "",
                    })}
                  </span>
                  {!songVideoState && <ShortcutKbd combo={shortcuts.toggle_song_video} />}
                </TooltipContent>
              </Tooltip>

              {songYoutubeState.active && (
                <>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={
                          songYoutubeState.muted
                            ? t("shell.unmuteYoutube")
                            : t("shell.muteYoutube")
                        }
                        onClick={() =>
                          window.dispatchEvent(
                            new CustomEvent("himnario:song-youtube-cmd", { detail: "toggle_mute" })
                          )
                        }
                        className={`${
                          liveBarDock ? "h-7 w-7" : "h-8 w-8"
                        } rounded-full flex items-center justify-center hover:bg-white/20 transition-colors`}
                      >
                        {songYoutubeState.muted ? (
                          <VolumeX className="h-3.5 w-3.5 opacity-75" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {songYoutubeState.muted
                        ? t("shell.unmuteYoutube")
                        : t("shell.muteYoutube")}
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={t("songMedia.stopYoutube")}
                        onClick={() =>
                          window.dispatchEvent(
                            new CustomEvent("himnario:song-youtube-cmd", { detail: "stop" })
                          )
                        }
                        className={`${
                          liveBarDock ? "h-7 w-7" : "h-8 w-8"
                        } rounded-full flex items-center justify-center bg-rose-500/85 hover:bg-rose-500 text-white shadow-sm transition-colors`}
                      >
                        <Square className="h-3 w-3 fill-current" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>{t("songMedia.stopYoutube")}</TooltipContent>
                  </Tooltip>
                </>
              )}
            </div>
          )}

          {(showSongAudioPill || showSongVideoPill || showSongYoutubePill) && (
            <div className="h-5 w-px bg-current/20 mx-0.5 shrink-0" />
          )}
              </>
            );
          })()}

          {!liveBarDock && monitors.length > 1 && (
            <select
              title={t("shell.monitorSelectTitle")}
              className="hidden 2xl:block h-8 max-w-[130px] rounded-full border border-white/20 bg-black/25 px-2.5 text-[11px] text-white outline-none hover:bg-black/35 transition-colors shrink-0"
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

          {/* Live Tools Pill: Lower Third (Aviso), Stage Message (Mensaje), Countdown (Cronómetro) */}
          <div
            data-tour="live-tools"
            className={`inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/15 shrink-0 ${
              liveBarDock ? "p-0.5" : "p-1"
            }`}
          >
            {/* Lower Third (Aviso / Cintillo) */}
            <Popover
              open={lowerThirdOpen}
              onOpenChange={(open) => {
                setLowerThirdOpen(open);
                if (open) {
                  setStageMessageOpen(false);
                  setCountdownOpen(false);
                  setReactionOpen(false);
                }
              }}
              align="end"
              sideOffset={liveBarDock ? 14 : 18}
              className="w-[340px]"
              trigger={
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("header.lowerThird")}
                      aria-pressed={Boolean(lowerThird?.active) || lowerThirdOpen}
                      onClick={() => {
                        setStageMessageOpen(false);
                        setCountdownOpen(false);
                        setReactionOpen(false);
                        setLowerThirdOpen((prev) => !prev);
                      }}
                      className={`relative ${
                        liveBarDock ? "h-7 w-7" : "h-8 w-8"
                      } rounded-full flex items-center justify-center transition-all ${
                        lowerThird?.active
                          ? "bg-amber-400 text-slate-950 shadow-sm"
                          : lowerThirdOpen
                            ? "bg-white/25 text-white"
                            : "hover:bg-white/15"
                      }`}
                    >
                      <Megaphone className="h-3.5 w-3.5" />
                    </button>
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

            {/* Private Stage Message (Mensaje a escenario) */}
            <Popover
              open={stageMessageOpen}
              onOpenChange={(open) => {
                setStageMessageOpen(open);
                if (open) {
                  setLowerThirdOpen(false);
                  setCountdownOpen(false);
                  setReactionOpen(false);
                }
              }}
              align="end"
              sideOffset={liveBarDock ? 14 : 18}
              className="w-[340px]"
              trigger={
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("header.stageMessage")}
                      aria-pressed={Boolean(stageMessage?.active) || stageMessageOpen}
                      onClick={() => {
                        setLowerThirdOpen(false);
                        setCountdownOpen(false);
                        setReactionOpen(false);
                        setStageMessageOpen((prev) => !prev);
                      }}
                      className={`relative ${
                        liveBarDock ? "h-7 w-7" : "h-8 w-8"
                      } rounded-full flex items-center justify-center transition-all ${
                        stageMessage?.active
                          ? "bg-emerald-400 text-slate-950 shadow-sm"
                          : stageMessageOpen
                            ? "bg-white/25 text-white"
                            : "hover:bg-white/15"
                      }`}
                    >
                      <MessageSquareText className="h-3.5 w-3.5" />
                    </button>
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

            {/* Screensaver Countdown Timer (Cronómetro) */}
            <Popover
              open={countdownOpen}
              onOpenChange={(open) => {
                setCountdownOpen(open);
                if (open) {
                  setLowerThirdOpen(false);
                  setStageMessageOpen(false);
                  setReactionOpen(false);
                }
              }}
              align="end"
              sideOffset={liveBarDock ? 14 : 18}
              className="w-[330px]"
              trigger={
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("header.countdown")}
                      aria-pressed={Boolean(countdown?.active) || countdownOpen}
                      onClick={() => {
                        setLowerThirdOpen(false);
                        setStageMessageOpen(false);
                        setReactionOpen(false);
                        setCountdownOpen((prev) => !prev);
                      }}
                      className={`relative ${
                        liveBarDock ? "h-7 w-7" : "h-8 w-8"
                      } rounded-full flex items-center justify-center transition-all ${
                        countdown?.active
                          ? "bg-sky-400 text-slate-950 shadow-sm"
                          : countdownOpen
                            ? "bg-white/25 text-white"
                            : "hover:bg-white/15"
                      }`}
                    >
                      <Timer className="h-3.5 w-3.5" />
                    </button>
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

            {/* Projector-only Reactions (Reacciones en vivo) */}
            <Popover
              open={reactionOpen}
              onOpenChange={(open) => {
                setReactionOpen(open);
                if (open) {
                  setLowerThirdOpen(false);
                  setStageMessageOpen(false);
                  setCountdownOpen(false);
                }
              }}
              align="end"
              sideOffset={liveBarDock ? 14 : 18}
              className="w-[336px]"
              trigger={
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("header.reactions")}
                      aria-pressed={Boolean(reaction) || reactionOpen}
                      onClick={() => {
                        setLowerThirdOpen(false);
                        setStageMessageOpen(false);
                        setCountdownOpen(false);
                        setReactionOpen((prev) => !prev);
                      }}
                      className={`relative ${
                        liveBarDock ? "h-7 w-7" : "h-8 w-8"
                      } rounded-full flex items-center justify-center transition-all ${
                        reaction
                          ? "bg-pink-400 text-slate-950 shadow-sm"
                          : reactionOpen
                            ? "bg-white/25 text-white"
                            : "hover:bg-white/15"
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {reaction
                      ? t("header.reactionsActive")
                      : t("header.reactions")}
                  </TooltipContent>
                </Tooltip>
              }
            >
              <ReactionPopoverContent onClose={() => setReactionOpen(false)} />
            </Popover>
          </div>

          {/* Displays Pill: External Projector & Stage Return */}
          <div
            data-tour="displays"
            className={`inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/15 shrink-0 ${
              liveBarDock ? "p-0.5" : "p-1"
            }`}
          >
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={handleToggleProjector}
                  aria-label={projectorOpen ? t("header.projectorOpen") : t("header.projectorClosed")}
                  aria-pressed={projectorOpen}
                  className={`relative ${
                    liveBarDock ? "h-7 w-7" : "h-8 w-8"
                  } rounded-full flex items-center justify-center transition-all ${
                    projectorOpen
                      ? "bg-primary text-primary-foreground shadow-sm ring-1 ring-white/35"
                      : "hover:bg-white/15"
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" />
                  {projectorOpen && (
                    <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-slate-900/70" />
                  )}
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
                  aria-label={t("header.stage")}
                  aria-pressed={stageOpen}
                  className={`relative ${
                    liveBarDock ? "h-7 w-7" : "h-8 w-8"
                  } rounded-full flex items-center justify-center transition-all ${
                    stageOpen
                      ? "bg-primary text-primary-foreground shadow-sm ring-1 ring-white/35"
                      : "hover:bg-white/15"
                  }`}
                >
                  <Tv className="h-3.5 w-3.5" />
                  {stageOpen && (
                    <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-slate-900/70" />
                  )}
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

                    {/* Linked Person Card (when user is linked to a person) */}
                    {(() => {
                      const personFull = accountLinkedPerson
                        ? getAccountPersonFullName(accountLinkedPerson)
                        : getAccountPersonFullName(activeUser);
                      if (!personFull) return null;
                      const ref =
                        accountLinkedPerson?.reference ?? activeUser.personReference ?? "hno";
                      const refText =
                        ref === "hna"
                          ? t("people.refHna")
                          : ref === "visita"
                            ? t("people.refVisita")
                            : t("people.refHno");
                      return (
                        <div className="rounded-xl border border-border/70 bg-muted/25 p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                              {t("people.personSectionLabel").replace(/\s*\*$/, "")}
                            </span>
                            <Badge variant="outline" className="text-[10px] px-2 py-0">
                              {refText}
                            </Badge>
                          </div>
                          <div className="text-xs font-bold">{personFull}</div>
                          {accountLinkedPerson && (
                            <div className="space-y-1 pt-1">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                {t("people.colRoles")}
                              </div>
                              {accountLinkedPerson.roles.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {accountLinkedPerson.roles.map((r) => (
                                    <Badge
                                      key={r.id}
                                      variant="secondary"
                                      className="text-[10px] px-2 py-0"
                                    >
                                      {ref === "hna" ? r.labelF : r.labelM}
                                    </Badge>
                                  ))}
                                </div>
                              ) : (
                                <div className="text-[10.5px] text-muted-foreground italic">
                                  {t("people.noRole")}
                                </div>
                              )}
                            </div>
                          )}
                          <div className="space-y-1.5 pt-1.5 border-t border-border/50">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                              {t("shell.myMinistriesLabel")}
                            </div>
                            {accountMinistries.length === 0 ? (
                              <div className="text-[10.5px] text-muted-foreground italic">
                                {t("shell.myMinistriesEmpty")}
                              </div>
                            ) : (
                              <div className="space-y-1">
                                {accountMinistries.map(({ ministry, isLeader }) => (
                                  <div
                                    key={ministry.uuid}
                                    className="flex items-center justify-between gap-2 rounded-lg bg-background/70 border border-border/60 px-2.5 py-1.5"
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="text-[11px] font-semibold truncate">
                                        {ministry.name}
                                      </span>
                                      <span className="text-[9.5px] text-muted-foreground shrink-0">
                                        ·{" "}
                                        {ministry.kind === "group"
                                          ? t("churchAdmin.kindGroup")
                                          : t("churchAdmin.kindMinistry")}
                                      </span>
                                    </div>
                                    <span
                                      className={`inline-flex items-center rounded-full px-2 py-0 text-[9.5px] font-semibold border shrink-0 ${
                                        isLeader
                                          ? "bg-primary/15 text-primary border-primary/30"
                                          : "bg-muted text-muted-foreground border-border/80"
                                      }`}
                                    >
                                      {isLeader
                                        ? t("shell.roleLeaderBadge")
                                        : t("shell.roleMemberBadge")}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/50">
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium">
                                {t("people.usePersonNameToggle")}
                              </div>
                              <div className="text-[10px] text-muted-foreground">
                                {t("people.usePersonNameToggleDesc")}
                              </div>
                            </div>
                            <Switch
                              checked={accountUsePersonName}
                              onCheckedChange={(checked) => {
                                setAccountUsePersonName(checked);
                                if (checked) {
                                  setAccountDisplayName(personFull);
                                }
                              }}
                            />
                          </div>
                        </div>
                      );
                    })()}

                    <div className="space-y-1.5">
                      <Label htmlFor="account-display-name">{t("shell.displayNameRequired")}</Label>
                      <Input
                        id="account-display-name"
                        leftIcon={<UserIcon />}
                        maxLength={80}
                        value={accountDisplayName}
                        onChange={(e) => {
                          setAccountUsePersonName(false);
                          setAccountDisplayName(e.target.value);
                        }}
                        disabled={accountUsePersonName}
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
                      <PasswordStrengthMeter
                        password={accountPassword}
                        requireStrong={requireStrongPassword}
                      />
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
                            isPasswordPolicyBlocked(accountPassword, requireStrongPassword) ||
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
