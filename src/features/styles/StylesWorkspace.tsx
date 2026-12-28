import React, { useEffect, useMemo, useRef, useState } from "react";
import { open as openFileDialog, save as saveFileDialog } from "@tauri-apps/plugin-dialog";
import { readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import {
  Bell,
  Blend,
  BookOpen,
  Download,
  Eye,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Info,
  LayoutGrid,
  Monitor,
  Music,
  Palette,
  Pencil,
  Plus,
  Radio,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Tv,
  Upload,
  X,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { toIntlLocale, useT } from "@/i18n";
import { applySlideLineFormatting } from "@/lib/slides";
import {
  ALL_BUILTIN_THEMES,
  BUILTIN_BACKGROUND_IMAGES,
  BUILTIN_BACKGROUND_VIDEOS,
  BUILTIN_GRADIENT_THEMES,
  BUILTIN_IMAGE_THEMES,
  BUILTIN_STYLE_PRESETS,
  BUILTIN_VIDEO_THEMES,
  PROJECTION_FONTS,
  applyModuleStyleToPreferences,
  buildExportedStylesBundle,
  decodeGradientPath,
  encodeGradientPath,
  getAllowedBackgroundModes,
  getAllowedTargetsForModule,
  isImageAssetPath,
  isVideoAssetPath,
  parseAndApplyImportedStylesBundle,
  resetModuleStyleInPreferences,
  resolveModuleStyle,
  styleMatchesBuiltinTheme,
  styleMatchesCustomPreset,
  type BackgroundMode,
  type StyleModule,
  type VisorStyleConfig,
  type VisorTarget,
} from "@/lib/visorStyles";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { runWithLoading } from "@/stores/useLoadingStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { ProjectionCanvas } from "@/features/projector/ProjectionCanvas";
import { StageCanvas } from "@/features/stage/StageCanvas";
import { ScreensaverOverlaysPanel } from "@/features/styles/ScreensaverOverlaysPanel";
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import { openContextMenu } from "@/components/ui/context-menu";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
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
import type { LiveProjectionPayload, ProjectorPreferences, ProjectorStylePreset } from "@/types/models";

const RoundColorPicker: React.FC<{
  value: string;
  onChange: (value: string) => void;
  title?: string;
  size?: "sm" | "md";
}> = ({ value, onChange, title, size = "md" }) => (
  <span
    className={`relative inline-block rounded-full border border-black/20 dark:border-white/25 shadow-sm overflow-hidden shrink-0 cursor-pointer ${
      size === "sm" ? "h-4 w-4" : "h-5 w-5"
    }`}
    style={{ backgroundColor: value }}
    title={title}
  >
    <input
      type="color"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
      aria-label={title}
    />
  </span>
);

export const StylesWorkspace: React.FC = () => {
  const { t, locale } = useT();
  const { activeUser, stylesInitialModule, stylesInitialTarget, openSettingsSection } = useAppStore();
  const isAdmin = activeUser?.role === "Administrator";
  const {
    preferences,
    setPreferences,
    customStyles,
    loadCustomStyles,
    setCustomStyles,
    maxCharsPerLine,
    maxLinesPerSlide,
    slideTransition,
    setSlideTransition,
    screensaverLogo,
  } = useProjectionStore();

  const MODULE_META = useMemo<
    {
      id: StyleModule;
      label: string;
      description: string;
      icon: React.FC<{ className?: string }>;
    }[]
  >(
    () => [
      {
        id: "hymnal",
        label: t("nav.hymnal"),
        description: t("stylesExtra.modHymnalDesc"),
        icon: Music,
      },
      {
        id: "bible",
        label: t("nav.bible"),
        description: t("stylesExtra.modBibleDesc"),
        icon: BookOpen,
      },
      {
        id: "alerts",
        label: t("nav.alerts"),
        description: t("stylesExtra.modAlertsDesc"),
        icon: Bell,
      },
      {
        id: "screensaver",
        label: t("styles.screensaver"),
        description: t("stylesExtra.modScreensaverDesc"),
        icon: Sparkles,
      },
    ],
    [t]
  );

  const TARGET_META = useMemo<
    Record<
      VisorTarget,
      { label: string; shortLabel: string; icon: React.FC<{ className?: string }> }
    >
  >(
    () => ({
      internal: {
        label: t("styles.internalVisor"),
        shortLabel: t("stylesExtra.targetInternalShort"),
        icon: LayoutGrid,
      },
      projector: {
        label: t("styles.externalVisor"),
        shortLabel: t("stylesExtra.targetExternalShort"),
        icon: Monitor,
      },
      stage: {
        label: t("stylesExtra.targetStageLabel"),
        shortLabel: t("stylesExtra.targetStageShort"),
        icon: Radio,
      },
    }),
    [t]
  );

  const BG_MODE_META = useMemo<
    Record<BackgroundMode, { label: string; icon: React.FC<{ className?: string }> }>
  >(
    () => ({
      solid: { label: t("stylesExtra.bgSolid"), icon: LayoutGrid },
      gradient: { label: t("stylesExtra.bgGradient"), icon: Blend },
      image: { label: t("stylesExtra.bgImage"), icon: ImageIcon },
      video: { label: t("stylesExtra.bgVideo"), icon: Film },
    }),
    [t]
  );

  const sampleSlides = useMemo(
    () => ({
      song: {
        id: "preview-song-1",
        kind: "lyric" as const,
        section: t("stylesExtra.sampleSongSection"),
        title: t("stylesExtra.sampleSongTitle"),
        text: t("stylesExtra.sampleSongText"),
        chordText: t("stylesExtra.sampleSongChordText"),
        tone: "G",
        footerCredits: "Stuart K. Hine • CCLI #14181",
        licenseRequired: false,
      },
      next: {
        id: "preview-song-2",
        kind: "lyric" as const,
        section: t("stylesExtra.sampleNextSection"),
        title: t("stylesExtra.sampleSongTitle"),
        text: t("stylesExtra.sampleNextText"),
      },
      bible: {
        id: "preview-bible-1",
        kind: "bible" as const,
        section: t("stylesExtra.sampleBibleTitle"),
        title: t("stylesExtra.sampleBibleTitle"),
        subtitle: t("stylesExtra.sampleBibleSubtitle"),
        bibleCode: t("stylesExtra.sampleBibleCode"),
        isSectionStart: true,
        text: t("stylesExtra.sampleBibleText"),
        footerCredits: t("stylesExtra.sampleBibleCredits"),
        licenseRequired: false,
      },
      alert: {
        id: "preview-alert-1",
        kind: "alert" as const,
        section: t("stylesExtra.sampleAlertTitle"),
        title: t("stylesExtra.sampleAlertTitle"),
        text: t("stylesExtra.sampleAlertText"),
      },
    }),
    [t]
  );

  const resolveBuiltinMediaLabel = (path: string) => {
    const vid = BUILTIN_BACKGROUND_VIDEOS.find((v) => v.path === path);
    if (vid) return t(vid.labelKey);
    const img = BUILTIN_BACKGROUND_IMAGES.find((v) => v.path === path);
    if (img) return t(img.labelKey);
    return path.split(/[\\/]/).pop();
  };

  const [module, setModule] = useState<StyleModule>(stylesInitialModule);
  const [target, setTarget] = useState<VisorTarget>(stylesInitialTarget);

  useEffect(() => {
    setModule(stylesInitialModule);
    setTarget(stylesInitialTarget);
  }, [stylesInitialModule, stylesInitialTarget]);
  const [manageThemesOpen, setManageThemesOpen] = useState(false);
  const [manageFilter, setManageFilter] = useState<"all" | BackgroundMode>("all");
  const [themeDialogOpen, setThemeDialogOpen] = useState(false);
  const [editingThemeUuid, setEditingThemeUuid] = useState<string | undefined>(undefined);
  const [themeFormName, setThemeFormName] = useState("");
  const [themeFormBgType, setThemeFormBgType] = useState<BackgroundMode>("solid");
  const [themeFormBg, setThemeFormBg] = useState("#090d16");
  const [themeFormGradEnd, setThemeFormGradEnd] = useState("#1e293b");
  const [themeFormGradAngle, setThemeFormGradAngle] = useState(135);
  const [themeFormMediaPath, setThemeFormMediaPath] = useState<string | null>(null);
  const [themeFormOverlay, setThemeFormOverlay] = useState(0.35);
  const [themeFormBlur, setThemeFormBlur] = useState(0);
  const [themeFormText, setThemeFormText] = useState("#ffffff");
  const [themeFormAccent, setThemeFormAccent] = useState("#f59e0b");
  const [savingStyle, setSavingStyle] = useState(false);
  const savingStyleRef = useRef(false);
  const reopenManageAfterThemeRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const clock = useMemo(
    () =>
      new Date().toLocaleTimeString(toIntlLocale(locale), {
        hour: "2-digit",
        minute: "2-digit",
      }),
    [locale]
  );

  useEffect(() => {
    void loadCustomStyles();
  }, [loadCustomStyles]);

  // Flush any pending debounced preference save on unmount so slider edits are never lost
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
        const latest = useProjectionStore.getState().preferences;
        void api.savePreferences(latest, false).catch(() => {});
      }
    };
  }, []);

  const allowedTargets = useMemo(() => getAllowedTargetsForModule(module), [module]);

  // If switching to Bible while on Stage, auto-switch to External Projector
  useEffect(() => {
    if (!allowedTargets.includes(target)) {
      setTarget("projector");
    }
  }, [allowedTargets, target]);

  const effectiveTarget: VisorTarget = allowedTargets.includes(target) ? target : "projector";
  const allowedBgModes = useMemo(
    () => getAllowedBackgroundModes(module, effectiveTarget),
    [module, effectiveTarget]
  );

  const currentStyle = useMemo(
    () => resolveModuleStyle(preferences, module, effectiveTarget),
    [preferences, module, effectiveTarget]
  );

  const persistPreferences = (next: ProjectorPreferences, immediate = false) => {
    setPreferences(next);
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (immediate) {
      void api.savePreferences(next, false).catch((err) => {
        showErrorDialog(t("stylesExtra.saveStyleError"), err);
      });
    } else {
      saveTimerRef.current = window.setTimeout(() => {
        const latest = useProjectionStore.getState().preferences;
        void api.savePreferences(latest, false).catch((err) => {
          showErrorDialog(t("stylesExtra.saveStyleError"), err);
        });
      }, 220);
    }
  };

  const updateCurrentStyle = (patch: Partial<VisorStyleConfig>, immediate = false) => {
    const latest = useProjectionStore.getState().preferences;
    const next = applyModuleStyleToPreferences(latest, module, effectiveTarget, patch);
    persistPreferences(next, immediate);
  };

  const allowedBuiltinThemes = useMemo(
    () => ALL_BUILTIN_THEMES.filter((t) => allowedBgModes.includes(t.backgroundType)),
    [allowedBgModes]
  );

  const allowedCustomThemes = useMemo(
    () => customStyles.filter((s) => allowedBgModes.includes(s.backgroundType)),
    [customStyles, allowedBgModes]
  );

  const matchedBuiltinPreset = allowedBuiltinThemes.find((p) =>
    styleMatchesBuiltinTheme(currentStyle, p, { ignoreTextColors: module === "screensaver" })
  );

  const matchedCustomStyle = !matchedBuiltinPreset
    ? allowedCustomThemes.find((s) =>
        styleMatchesCustomPreset(currentStyle, s, { ignoreTextColors: module === "screensaver" })
      )
    : undefined;

  const activePresetId = matchedBuiltinPreset
    ? matchedBuiltinPreset.id
    : matchedCustomStyle
      ? `custom:${matchedCustomStyle.uuid}`
      : "custom";

  const applyCustomThemeToCurrent = (saved: ProjectorStylePreset) => {
    const bgType = allowedBgModes.includes(saved.backgroundType) ? saved.backgroundType : "solid";
    if (bgType === "gradient") {
      const { gradientEndColor, gradientAngle } = decodeGradientPath(saved.backgroundPath);
      updateCurrentStyle(
        {
          backgroundType: "gradient",
          backgroundPath: null,
          backgroundColor: saved.backgroundColor,
          gradientEndColor,
          gradientAngle,
          textColor: saved.textColor,
          accentColor: saved.accentColor,
        },
        true
      );
      return;
    }
    updateCurrentStyle(
      {
        backgroundType: bgType,
        backgroundPath:
          bgType === "image" || bgType === "video" ? (saved.backgroundPath ?? null) : null,
        backgroundColor: saved.backgroundColor,
        backgroundOverlayOpacity: saved.backgroundOverlayOpacity,
        backgroundBlur: saved.backgroundBlur,
        textColor: saved.textColor,
        accentColor: saved.accentColor,
      },
      true
    );
  };

  const handleSelectPreset = (presetId: string) => {
    if (presetId === "custom") return;
    if (presetId.startsWith("custom:")) {
      const uuid = presetId.slice(7);
      const saved = customStyles.find((s) => s.uuid === uuid);
      if (!saved) return;
      applyCustomThemeToCurrent(saved);
      return;
    }

    const preset = allowedBuiltinThemes.find((p) => p.id === presetId);
    if (!preset) return;
    updateCurrentStyle(
      {
        backgroundType: preset.backgroundType,
        backgroundPath:
          preset.backgroundType === "image" || preset.backgroundType === "video"
            ? (preset.backgroundPath ?? null)
            : null,
        backgroundColor: preset.backgroundColor,
        gradientEndColor: preset.gradientEndColor,
        gradientAngle: preset.gradientAngle,
        backgroundOverlayOpacity:
          preset.backgroundOverlayOpacity ?? currentStyle.backgroundOverlayOpacity,
        backgroundBlur: preset.backgroundBlur ?? 0,
        textColor: preset.textColor,
        accentColor: preset.accentColor,
      },
      true
    );
  };

  const openCreateThemeDialog = (useCurrentStyle = true, forcedType?: BackgroundMode) => {
    const bgType = forcedType ?? (useCurrentStyle ? currentStyle.backgroundType : "solid");
    setEditingThemeUuid(undefined);
    setThemeFormName("");
    setThemeFormBgType(bgType);
    setThemeFormBg(useCurrentStyle ? currentStyle.backgroundColor : "#090d16");
    setThemeFormGradEnd(useCurrentStyle ? currentStyle.gradientEndColor : "#1e3a8a");
    setThemeFormGradAngle(useCurrentStyle ? currentStyle.gradientAngle : 135);
    setThemeFormMediaPath(
      bgType === "image" || bgType === "video"
        ? useCurrentStyle && currentStyle.backgroundType === bgType
          ? currentStyle.backgroundPath
          : bgType === "video"
            ? BUILTIN_BACKGROUND_VIDEOS[0].path
            : BUILTIN_BACKGROUND_IMAGES[0].path
        : null
    );
    setThemeFormOverlay(useCurrentStyle ? currentStyle.backgroundOverlayOpacity : 0.35);
    setThemeFormBlur(useCurrentStyle ? currentStyle.backgroundBlur : 0);
    setThemeFormText(useCurrentStyle ? currentStyle.textColor : "#ffffff");
    setThemeFormAccent(useCurrentStyle ? currentStyle.accentColor : "#f59e0b");
    if (manageThemesOpen) {
      reopenManageAfterThemeRef.current = true;
      setManageThemesOpen(false);
    } else {
      reopenManageAfterThemeRef.current = false;
    }
    setThemeDialogOpen(true);
  };

  const openEditThemeDialog = (theme: ProjectorStylePreset) => {
    const grad =
      theme.backgroundType === "gradient"
        ? decodeGradientPath(theme.backgroundPath)
        : { gradientEndColor: "#1e3a8a", gradientAngle: 135 };
    setEditingThemeUuid(theme.uuid);
    setThemeFormName(theme.name);
    setThemeFormBgType(theme.backgroundType);
    setThemeFormBg(theme.backgroundColor);
    setThemeFormGradEnd(grad.gradientEndColor);
    setThemeFormGradAngle(grad.gradientAngle);
    setThemeFormMediaPath(
      theme.backgroundType === "image" || theme.backgroundType === "video"
        ? (theme.backgroundPath ?? null)
        : null
    );
    setThemeFormOverlay(theme.backgroundOverlayOpacity);
    setThemeFormBlur(theme.backgroundBlur);
    setThemeFormText(theme.textColor);
    setThemeFormAccent(theme.accentColor);
    if (manageThemesOpen) {
      reopenManageAfterThemeRef.current = true;
      setManageThemesOpen(false);
    } else {
      reopenManageAfterThemeRef.current = false;
    }
    setThemeDialogOpen(true);
  };

  const closeThemeDialog = () => {
    setThemeDialogOpen(false);
    setEditingThemeUuid(undefined);
    if (reopenManageAfterThemeRef.current) {
      reopenManageAfterThemeRef.current = false;
      window.setTimeout(() => setManageThemesOpen(true), 0);
    }
  };

  const handlePickThemeFormMedia = async (kind: "image" | "video") => {
    const selected = await openFileDialog({
      multiple: false,
      filters:
        kind === "image"
          ? [{ name: t("stylesExtra.imagesFilter"), extensions: ["png", "jpg", "jpeg", "webp", "gif"] }]
          : [{ name: t("stylesExtra.videosFilter"), extensions: ["mp4", "webm", "mov", "mkv"] }],
    });
    if (typeof selected === "string" && selected) {
      setThemeFormBgType(kind);
      setThemeFormMediaPath(selected);
    }
  };

  const handlePickMedia = async (kind: "image" | "video") => {
    const selected = await openFileDialog({
      multiple: false,
      filters:
        kind === "image"
          ? [{ name: t("stylesExtra.imagesFilter"), extensions: ["png", "jpg", "jpeg", "webp", "gif"] }]
          : [{ name: t("stylesExtra.videosFilter"), extensions: ["mp4", "webm", "mov", "mkv"] }],
    });
    if (typeof selected === "string" && selected) {
      updateCurrentStyle({ backgroundType: kind, backgroundPath: selected }, true);
    }
  };

  const handleSaveCustomStyle = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (savingStyleRef.current) return;
    const clean = themeFormName.trim();
    if (!clean) return;
    if (
      (themeFormBgType === "image" || themeFormBgType === "video") &&
      !themeFormMediaPath
    ) {
      showErrorDialog(
        t("stylesExtra.missingMediaTitle"),
        t("stylesExtra.missingMediaDesc", {
          mediaType:
            themeFormBgType === "video" ? t("stylesExtra.aVideo") : t("stylesExtra.anImage"),
        })
      );
      return;
    }
    const wasEditingActive = Boolean(
      editingThemeUuid && matchedCustomStyle?.uuid === editingThemeUuid
    );
    const storedPath =
      themeFormBgType === "gradient"
        ? encodeGradientPath(themeFormGradEnd, themeFormGradAngle)
        : themeFormBgType === "image" || themeFormBgType === "video"
          ? themeFormMediaPath
          : null;

    savingStyleRef.current = true;
    setSavingStyle(true);
    try {
      const saved = await api.saveProjectorStyle({
        uuid: editingThemeUuid,
        name: clean,
        backgroundColor: themeFormBg,
        textColor: themeFormText,
        accentColor: themeFormAccent,
        fontFamily: "Montserrat",
        songBaseFontSize: 56,
        bibleBaseFontSize: 46,
        bold: true,
        shadowEnabled: true,
        shadowColor: "#000000",
        strokeEnabled: false,
        strokeColor: "#000000",
        strokeWidth: 2,
        backgroundType: themeFormBgType,
        backgroundPath: storedPath,
        backgroundOverlayOpacity: themeFormOverlay,
        backgroundBlur: themeFormBlur,
      });
      setCustomStyles(
        [...customStyles.filter((s) => s.uuid !== saved.uuid), saved].sort((a, b) =>
          a.name.localeCompare(b.name, toIntlLocale(locale))
        )
      );
      if (
        (wasEditingActive || !editingThemeUuid) &&
        allowedBgModes.includes(saved.backgroundType)
      ) {
        applyCustomThemeToCurrent(saved);
      }
      setThemeFormName("");
      closeThemeDialog();
      notifySuccess(
        editingThemeUuid ? t("stylesExtra.themeUpdatedTitle") : t("stylesExtra.themeSavedTitle"),
        t("stylesExtra.themeSavedDesc", { name: saved.name })
      );
    } catch (err) {
      showErrorDialog(t("stylesExtra.saveThemeError"), err);
    } finally {
      savingStyleRef.current = false;
      setSavingStyle(false);
    }
  };

  const handleDeleteCustomStyle = async (style: ProjectorStylePreset) => {
    const ok = await confirmAction({
      title: t("stylesExtra.deleteThemeTitle", { name: style.name }),
      description: t("stylesExtra.deleteThemeDesc"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteProjectorStyle(style.uuid);
      setCustomStyles(customStyles.filter((s) => s.uuid !== style.uuid));
      notifySuccess(
        t("stylesExtra.themeDeletedTitle"),
        t("stylesExtra.themeDeletedDesc", { name: style.name })
      );
    } catch (err) {
      showErrorDialog(t("stylesExtra.deleteThemeError"), err);
    }
  };

  const handleResetProfile = async () => {
    const moduleLabel = MODULE_META.find((m) => m.id === module)?.label ?? "";
    const targetLabel = TARGET_META[effectiveTarget].label;
    const ok = await confirmAction({
      title: t("stylesExtra.resetProfileTitle", { module: moduleLabel, target: targetLabel }),
      description: t("stylesExtra.resetProfileDesc", { module: moduleLabel, target: targetLabel }),
      confirmLabel: t("common.reset"),
    });
    if (!ok) return;
    try {
      await runWithLoading(
        t("stylesExtra.resettingProfile"),
        async () => {
          if (saveTimerRef.current) {
            window.clearTimeout(saveTimerRef.current);
            saveTimerRef.current = null;
          }
          const latest = useProjectionStore.getState().preferences;
          const next = resetModuleStyleInPreferences(latest, module, effectiveTarget);
          setPreferences(next);
          await api.savePreferences(next, false);
        },
        `${moduleLabel} · ${targetLabel}`
      );
      notifySuccess(
        t("stylesExtra.resetProfileSuccessTitle"),
        t("stylesExtra.resetProfileSuccessDesc", { module: moduleLabel, target: targetLabel })
      );
    } catch (err) {
      showErrorDialog(t("stylesExtra.resetProfileError"), err);
    }
  };

  const previewPayload: LiveProjectionPayload = useMemo(() => {
    const isScreensaver = module === "screensaver";
    const isBible = module === "bible";
    const isAlert = module === "alerts";
    const baseSlide = isScreensaver
      ? null
      : isBible
        ? sampleSlides.bible
        : isAlert
          ? sampleSlides.alert
          : sampleSlides.song;
    const formattedSlides = baseSlide
      ? applySlideLineFormatting([baseSlide], {
          enforceMaxCharsPerLine: currentStyle.enforceMaxCharsPerLine,
          maxCharsPerLine,
          splitLongSlides: currentStyle.splitLongSlides,
          maxLinesPerSlide,
        })
      : [];

    return {
      source: isScreensaver ? "none" : isBible ? "bible" : isAlert ? "alert" : "song",
      panicMode: isScreensaver ? "screensaver" : "normal",
      currentSlide: formattedSlides[0] ?? null,
      nextSlide:
        formattedSlides.length > 1
          ? formattedSlides[1]
          : isScreensaver || isBible || isAlert
            ? null
            : sampleSlides.next,
      slideIndex: 0,
      totalSlides: isScreensaver ? 0 : isAlert ? Math.max(1, formattedSlides.length) : Math.max(4, formattedSlides.length),
      transposeSemitones: 0,
      songTitle: isBible
        ? t("stylesExtra.sampleBibleTitle")
        : isAlert
          ? t("stylesExtra.sampleAlertTitle")
          : t("stylesExtra.sampleSongTitle"),
      songTone: isBible || isAlert ? null : "G",
      maxCharsPerLine,
      maxLinesPerSlide,
      autoplayActive: module === "hymnal" && effectiveTarget === "projector" && currentStyle.showAutoplayCountdown,
      autoplayRemainingSeconds:
        module === "hymnal" && effectiveTarget === "projector" && currentStyle.showAutoplayCountdown
          ? 6
          : null,
      screensaverLogo,
      preferences,
    };
  }, [
    preferences,
    screensaverLogo,
    module,
    effectiveTarget,
    currentStyle.enforceMaxCharsPerLine,
    currentStyle.splitLongSlides,
    currentStyle.showAutoplayCountdown,
    maxCharsPerLine,
    maxLinesPerSlide,
    sampleSlides,
    t,
  ]);

  const activeModuleMeta = MODULE_META.find((m) => m.id === module)!;
  const handleExportStylesJson = async () => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const outPath = await saveFileDialog({
        defaultPath: `himnario-estilos-${today}.json`,
        filters: [{ name: t("stylesExtra.stylesJsonFilter"), extensions: ["json"] }],
      });
      if (typeof outPath !== "string" || !outPath) return;
      await runWithLoading(
        t("stylesExtra.exportingTitle"),
        async () => {
          const bundle = buildExportedStylesBundle(preferences, {
            slideTransition,
            customPresets: customStyles,
          });
          await writeTextFile(outPath, JSON.stringify(bundle, null, 2));
        },
        t("stylesExtra.exportingDesc")
      );
      notifySuccess(
        t("stylesExtra.exportedTitle"),
        customStyles.length > 0
          ? t("stylesExtra.exportedDescWithCustom", { count: customStyles.length })
          : t("stylesExtra.exportedDesc")
      );
    } catch (err) {
      showErrorDialog(t("stylesExtra.exportError"), err);
    }
  };

  const handleImportStylesJson = async () => {
    try {
      const selected = await openFileDialog({
        multiple: false,
        filters: [{ name: t("stylesExtra.stylesJsonFilter"), extensions: ["json"] }],
      });
      if (typeof selected !== "string" || !selected) return;
      const raw = await readTextFile(selected);
      const result = parseAndApplyImportedStylesBundle(raw, preferences);

      const ok = await confirmAction({
        title: t("stylesExtra.importConfirmTitle"),
        description:
          result.customPresets.length > 0
            ? t("stylesExtra.importConfirmDescWithCustom", {
                profiles: result.importedProfileCount,
                customCount: result.customPresets.length,
              })
            : t("stylesExtra.importConfirmDesc", { profiles: result.importedProfileCount }),
        confirmLabel: t("stylesExtra.importConfirmBtn"),
      });
      if (!ok) return;

      await runWithLoading(
        t("stylesExtra.importingTitle"),
        async () => {
          setPreferences(result.nextPreferences);
          await api.savePreferences(result.nextPreferences, false);

          if (result.slideTransition) {
            setSlideTransition(result.slideTransition);
          }

          if (result.customPresets.length > 0) {
            const existingNames = new Set(customStyles.map((s) => s.name.trim().toLowerCase()));
            let addedPresets = 0;
            for (const preset of result.customPresets) {
              if (!existingNames.has(preset.name.trim().toLowerCase())) {
                await api.saveProjectorStyle(preset).catch(() => {});
                existingNames.add(preset.name.trim().toLowerCase());
                addedPresets += 1;
              }
            }
            if (addedPresets > 0) {
              await loadCustomStyles(true);
            }
          }
        },
        t("stylesExtra.importingDesc")
      );

      notifySuccess(
        t("stylesExtra.importedTitle"),
        t("stylesExtra.importedDesc", { count: result.importedProfileCount })
      );
    } catch (err) {
      showErrorDialog(t("stylesExtra.importError"), err);
    }
  };

  const activeTargetMeta = TARGET_META[effectiveTarget];
  const isScreensaver = module === "screensaver";

  return (
    <div className="page-shell">
      <PageContainer className="flex-1 min-h-0 flex flex-col gap-5 overflow-hidden">
      <PageHeader
        icon={<Palette className="h-5 w-5" />}
        title={t("styles.title")}
        subtitle={t("styles.subtitle")}
        action={
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => void handleImportStylesJson()}
            >
              <Upload className="h-3.5 w-3.5" />
              {t("styles.importJson")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => void handleExportStylesJson()}
            >
              <Download className="h-3.5 w-3.5" />
              {t("styles.exportJson")}
            </Button>
          </div>
        }
      />

      <div className="flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)_clamp(390px,34vw,560px)] gap-5 overflow-hidden">
        {/* LEFT ISLAND: Primary Module Tabs (Himnario / Biblia / Salvapantallas) + Visor Sub-selector + Live 16:9 Preview */}
        <Card className="h-full min-h-0 flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2 min-w-0">
              <Tv className="h-4 w-4 text-primary shrink-0" />
              <CardTitle className="truncate">{t("stylesExtra.livePreview")}</CardTitle>
              <Badge variant="secondary" className="shrink-0">
                {activeModuleMeta.label} · {activeTargetMeta.shortLabel}
              </Badge>
            </div>

            {/* Sub-selector: Visor Interno / Externo / Retorno (no Retorno for Bible) */}
            <div className="inline-flex rounded-lg border bg-muted/70 dark:bg-black/35 p-0.5 gap-0.5 shrink-0">
              {allowedTargets.map((targetKey) => {
                const meta = TARGET_META[targetKey];
                const Icon = meta.icon;
                const active = effectiveTarget === targetKey;
                return (
                  <button
                    key={targetKey}
                    type="button"
                    onClick={() => setTarget(targetKey)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-all ${
                      active
                        ? "bg-primary text-primary-foreground font-semibold shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-3 w-3" /> {meta.label}
                  </button>
                );
              })}
            </div>
          </CardHeader>

          <div className="flex-1 min-h-0 overflow-y-auto p-5 flex flex-col gap-4 [@media(max-height:840px)]:p-3 [@media(max-height:840px)]:gap-2.5">
            {/* Primary Module Cards: Himnario / Biblia / Alertas / Salvapantallas */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
              {MODULE_META.map((item) => {
                const Icon = item.icon;
                const active = module === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.description}
                    onClick={() => setModule(item.id)}
                    className={`rounded-xl border p-3 text-left transition-all flex items-start gap-2.5 [@media(max-height:840px)]:p-2 [@media(max-height:840px)]:items-center [@media(max-height:840px)]:gap-2 ${
                      active
                        ? "border-primary bg-primary/10 ring-1 ring-primary/35 shadow-sm"
                        : "border-border/80 bg-background/60 hover:border-primary/40 hover:bg-accent/30"
                    }`}
                  >
                    <div
                      className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 [@media(max-height:840px)]:h-6 [@media(max-height:840px)]:w-6 ${
                        active
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      <Icon className="h-4 w-4 [@media(max-height:840px)]:h-3.5 [@media(max-height:840px)]:w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{item.label}</div>
                      <div className="text-[10.5px] text-muted-foreground leading-snug mt-0.5 line-clamp-2 [@media(max-height:840px)]:hidden">
                        {item.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Live 16:9 Stage / Projection Preview (keeps full 16:9 size and scrolls smoothly on short windows) */}
            <div className="my-auto py-1 w-full flex items-center justify-center shrink-0">
              <div className="w-full max-w-[660px] aspect-video rounded-2xl overflow-hidden border border-border shadow-xl bg-black">
                {effectiveTarget === "stage" ? (
                  <StageCanvas
                    payload={previewPayload}
                    clock={clock}
                    compact
                    disableVideoCrossfade
                  />
                ) : (
                  <ProjectionCanvas
                    payload={previewPayload}
                    visorTarget={effectiveTarget}
                    disableVideoCrossfade
                  />
                )}
              </div>
            </div>

            <div className="text-center text-[11px] text-muted-foreground shrink-0 pb-1">
              {t("stylesExtra.editingPrefix")}{" "}
              <span className="font-semibold text-foreground">{activeModuleMeta.label}</span>{" "}
              {t("stylesExtra.editingFor")}{" "}
              <span className="font-semibold text-foreground">{activeTargetMeta.label}</span> ·{" "}
              {t("stylesExtra.editingRealtimeSuffix")}
            </div>
          </div>
        </Card>

        {/* RIGHT ISLAND: Detailed Controls for active Module × Visor */}
        <Card className="h-full min-h-0 flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2 min-w-0">
              <Palette className="h-4 w-4 text-primary shrink-0" />
              <CardTitle className="truncate">
                {activeModuleMeta.label} · {activeTargetMeta.shortLabel}
              </CardTitle>
            </div>
            <Button
              size="sm"
              variant="outlinePrimary"
              className="h-7 px-2.5 text-[11px]"
              onClick={() => void handleResetProfile()}
            >
              <RotateCcw className="h-3 w-3" /> {t("common.reset")}
            </Button>
          </CardHeader>

          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 text-xs space-y-3">
            {screensaverLogo?.dataUrl && (
              <div className="rounded-xl border border-primary/25 bg-primary/5 px-3 py-2.5 flex items-start gap-2.5 text-[11px] leading-snug">
                <Info className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 text-muted-foreground">
                  {t("stylesExtra.logoPosInfoPrefix")}{" "}
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => openSettingsSection("church")}
                      className="font-semibold text-primary hover:underline"
                    >
                      {t("stylesExtra.logoPosInfoLink")}
                    </button>
                  ) : (
                    <strong className="text-foreground">
                      {t("stylesExtra.logoPosInfoLink")}
                    </strong>
                  )}
                  .
                </div>
              </div>
            )}
            <Accordion type="multiple" defaultValue={[]}>
              {/* 1. FONDO Y TEMAS (Tipo de fondo -> Temas de ese tipo -> Ajustes y colores) */}
              <AccordionItem value="background">
                <AccordionTrigger>
                  <Palette className="h-3.5 w-3.5 text-primary" />
                  <span>
                    {isScreensaver
                      ? t("stylesExtra.screensaverBgSection")
                      : t("stylesExtra.bgAndThemesSection")}
                  </span>
                </AccordionTrigger>
                <AccordionContent className="space-y-3">
                  {/* Step 1: Background Type Tabs */}
                  <div className="inline-flex w-full rounded-lg border bg-background p-0.5 gap-0.5">
                    {allowedBgModes.map((mode) => {
                      const meta = BG_MODE_META[mode];
                      const Icon = meta.icon;
                      const active = currentStyle.backgroundType === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => {
                            if (mode === "image") {
                              const nextPath =
                                currentStyle.backgroundPath &&
                                !isVideoAssetPath(currentStyle.backgroundPath)
                                  ? currentStyle.backgroundPath
                                  : BUILTIN_BACKGROUND_IMAGES[0].path;
                              updateCurrentStyle(
                                { backgroundType: "image", backgroundPath: nextPath },
                                true
                              );
                            } else if (mode === "video") {
                              const nextPath =
                                currentStyle.backgroundPath &&
                                !isImageAssetPath(currentStyle.backgroundPath)
                                  ? currentStyle.backgroundPath
                                  : BUILTIN_BACKGROUND_VIDEOS[0].path;
                              updateCurrentStyle(
                                { backgroundType: "video", backgroundPath: nextPath },
                                true
                              );
                            } else {
                              updateCurrentStyle(
                                { backgroundType: mode, backgroundPath: null },
                                true
                              );
                            }
                          }}
                          className={`flex-1 inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[10.5px] font-medium transition-colors ${
                            active
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <Icon className="h-3 w-3" /> {meta.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Step 2: Themes filtered to active background type */}
                  {(() => {
                    const activeMode = currentStyle.backgroundType;
                    const modeBuiltins =
                      activeMode === "solid"
                        ? BUILTIN_STYLE_PRESETS
                        : activeMode === "gradient"
                          ? BUILTIN_GRADIENT_THEMES
                          : activeMode === "image"
                            ? BUILTIN_IMAGE_THEMES
                            : BUILTIN_VIDEO_THEMES;
                    const modeCustoms = allowedCustomThemes.filter(
                      (s) => s.backgroundType === activeMode
                    );
                    const modeLabelPlural =
                      activeMode === "solid"
                        ? t("stylesExtra.themesSolid")
                        : activeMode === "gradient"
                          ? t("stylesExtra.themesGradient")
                          : activeMode === "image"
                            ? t("stylesExtra.themesImage")
                            : t("stylesExtra.themesVideo");

                    return (
                      <div className="space-y-1.5 pt-1 border-t border-border/60">
                        <div className="flex items-center justify-between gap-2">
                          <Label className="text-[11px]">
                            {t("stylesExtra.themesOfType", { type: modeLabelPlural })}
                          </Label>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-6 px-2 text-[10.5px] text-primary hover:text-primary shrink-0"
                            onClick={() => {
                              setManageFilter(activeMode);
                              setManageThemesOpen(true);
                            }}
                          >
                            <SlidersHorizontal className="h-3 w-3" /> {t("stylesExtra.manageBtn")}
                          </Button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Select value={activePresetId} onValueChange={handleSelectPreset}>
                            <SelectTrigger className="h-8 flex-1 text-xs">
                              <SelectValue
                                placeholder={t("stylesExtra.chooseThemePlaceholder", {
                                  type: modeLabelPlural,
                                })}
                              />
                            </SelectTrigger>
                            <SelectContent>
                              {activePresetId === "custom" && (
                                <>
                                  <SelectItem value="custom" className="text-xs font-medium">
                                    {t("stylesExtra.customTheme")}
                                  </SelectItem>
                                  <SelectSeparator />
                                </>
                              )}
                              <SelectGroup>
                                <SelectLabel className="text-[10px]">
                                  {t("stylesExtra.builtinGroup")}
                                </SelectLabel>
                                {modeBuiltins.map((preset) => (
                                  <SelectItem key={preset.id} value={preset.id} className="text-xs">
                                    <span className="inline-flex items-center gap-2">
                                      {preset.backgroundType === "video" ? (
                                        <Film className="h-3 w-3 text-muted-foreground shrink-0" />
                                      ) : preset.backgroundType === "image" ? (
                                        <ImageIcon className="h-3 w-3 text-muted-foreground shrink-0" />
                                      ) : (
                                        <span
                                          className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                                          style={
                                            preset.backgroundType === "gradient"
                                              ? {
                                                  backgroundImage: `linear-gradient(${preset.gradientAngle}deg, ${preset.backgroundColor}, ${preset.gradientEndColor})`,
                                                }
                                              : { backgroundColor: preset.backgroundColor }
                                          }
                                        />
                                      )}
                                      <span>{t(preset.labelKey)}</span>
                                    </span>
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                              {modeCustoms.length > 0 && (
                                <>
                                  <SelectSeparator />
                                  <SelectGroup>
                                    <SelectLabel className="text-[10px]">
                                      {t("stylesExtra.myThemesGroup")}
                                    </SelectLabel>
                                    {modeCustoms.map((style) => {
                                      const grad =
                                        style.backgroundType === "gradient"
                                          ? decodeGradientPath(style.backgroundPath)
                                          : null;
                                      return (
                                        <SelectItem
                                          key={style.uuid}
                                          value={`custom:${style.uuid}`}
                                          className="text-xs"
                                        >
                                          <span className="inline-flex items-center gap-2">
                                            {style.backgroundType === "video" ? (
                                              <Film className="h-3 w-3 text-primary shrink-0" />
                                            ) : style.backgroundType === "image" ? (
                                              <ImageIcon className="h-3 w-3 text-primary shrink-0" />
                                            ) : (
                                              <span
                                                className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                                                style={
                                                  grad
                                                    ? {
                                                        backgroundImage: `linear-gradient(${grad.gradientAngle}deg, ${style.backgroundColor}, ${grad.gradientEndColor})`,
                                                      }
                                                    : { backgroundColor: style.backgroundColor }
                                                }
                                              />
                                            )}
                                            <span>{style.name}</span>
                                          </span>
                                        </SelectItem>
                                      );
                                    })}
                                  </SelectGroup>
                                </>
                              )}
                            </SelectContent>
                          </Select>

                          {activePresetId === "custom" && (
                            <Button
                              type="button"
                              size="sm"
                              className="h-8 px-2.5 text-[11px] shrink-0"
                              onClick={() => openCreateThemeDialog(true)}
                            >
                              <Save className="h-3.5 w-3.5" /> {t("common.save")}
                            </Button>
                          )}

                          {matchedCustomStyle && (
                            <>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
                                title={t("stylesExtra.editThemeTitle", {
                                  name: matchedCustomStyle.name,
                                })}
                                onClick={() => openEditThemeDialog(matchedCustomStyle)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
                                title={t("stylesExtra.deleteThemeBtnTitle", {
                                  name: matchedCustomStyle.name,
                                })}
                                onClick={() => void handleDeleteCustomStyle(matchedCustomStyle)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Step 3: Fine-tuning controls for active background mode + colors */}
                  {currentStyle.backgroundType === "gradient" && (
                    <div className="space-y-2.5 pt-2 border-t border-border/60">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer hover:border-primary/50">
                          <RoundColorPicker
                            value={currentStyle.backgroundColor}
                            onChange={(val) => updateCurrentStyle({ backgroundColor: val })}
                            title={t("stylesExtra.startColorTitle")}
                          />
                          <span className="text-[11px] font-medium truncate">
                            {t("stylesExtra.color1")}
                          </span>
                        </label>
                        <label className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer hover:border-primary/50">
                          <RoundColorPicker
                            value={currentStyle.gradientEndColor}
                            onChange={(val) => updateCurrentStyle({ gradientEndColor: val })}
                            title={t("stylesExtra.endColorTitle")}
                          />
                          <span className="text-[11px] font-medium truncate">
                            {t("stylesExtra.color2")}
                          </span>
                        </label>
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                          <span>{t("stylesExtra.gradientAngle")}</span>
                          <span className="font-mono tabular-nums">
                            {currentStyle.gradientAngle}°
                          </span>
                        </div>
                        <Slider
                          min={0}
                          max={360}
                          step={15}
                          value={[currentStyle.gradientAngle]}
                          onValueChange={([val]) => updateCurrentStyle({ gradientAngle: val })}
                        />
                      </div>
                    </div>
                  )}

                  {(currentStyle.backgroundType === "image" ||
                    currentStyle.backgroundType === "video") && (
                    <div className="space-y-2.5 pt-2 border-t border-border/60">
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outlinePrimary"
                          className="h-7 text-[11px]"
                          onClick={() =>
                            void handlePickMedia(
                              currentStyle.backgroundType === "video" ? "video" : "image"
                            )
                          }
                        >
                          <FolderOpen className="h-3 w-3" />
                          {currentStyle.backgroundType === "video"
                            ? t("stylesExtra.uploadVideo")
                            : t("stylesExtra.uploadImage")}
                        </Button>
                        {currentStyle.backgroundPath && (
                          <>
                            <span className="text-[10.5px] text-muted-foreground truncate flex-1 font-mono">
                              {resolveBuiltinMediaLabel(currentStyle.backgroundPath)}
                            </span>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-6 w-6 shrink-0"
                              title={t("stylesExtra.removeFileTitle")}
                              onClick={() =>
                                updateCurrentStyle(
                                  { backgroundType: "solid", backgroundPath: null },
                                  true
                                )
                              }
                            >
                              <X className="h-3 w-3" />
                            </Button>
                          </>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                            <span>{t("stylesExtra.overlayDimming")}</span>
                            <span className="font-mono tabular-nums">
                              {Math.round(currentStyle.backgroundOverlayOpacity * 100)}%
                            </span>
                          </div>
                          <Slider
                            min={0}
                            max={90}
                            step={1}
                            value={[Math.round(currentStyle.backgroundOverlayOpacity * 100)]}
                            onValueChange={([val]) =>
                              updateCurrentStyle({ backgroundOverlayOpacity: val / 100 })
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                            <span>{t("stylesExtra.blur")}</span>
                            <span className="font-mono tabular-nums">
                              {currentStyle.backgroundBlur}px
                            </span>
                          </div>
                          <Slider
                            min={0}
                            max={24}
                            step={1}
                            value={[currentStyle.backgroundBlur]}
                            onValueChange={([val]) => updateCurrentStyle({ backgroundBlur: val })}
                          />
                        </div>
                      </div>

                      {currentStyle.backgroundType === "video" && (
                        <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/70 px-3 py-2">
                          <div className="min-w-0">
                            <div className="text-xs font-medium">
                              {t("stylesExtra.videoCrossfade")}
                            </div>
                            <p className="text-[10.5px] text-muted-foreground">
                              {t("stylesExtra.videoCrossfadeDesc")}
                            </p>
                          </div>
                          <Switch
                            checked={currentStyle.backgroundVideoCrossfade !== false}
                            onCheckedChange={(checked) =>
                              updateCurrentStyle({ backgroundVideoCrossfade: checked }, true)
                            }
                          />
                        </div>
                      )}

                      {currentStyle.backgroundType === "video" &&
                        currentStyle.backgroundVideoCrossfade !== false && (
                          <div className="inline-flex w-full rounded-lg border bg-background p-0.5 gap-0.5">
                            {(
                              [
                                { id: "crossfade", label: t("stylesExtra.videoTransitionCrossfade") },
                                { id: "trim", label: t("stylesExtra.videoTransitionTrim") },
                                { id: "cut", label: t("stylesExtra.videoTransitionCut") },
                              ] as const
                            ).map((opt) => {
                              const active =
                                (currentStyle.backgroundVideoTransition ?? "crossfade") === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  title={
                                    opt.id === "trim"
                                      ? t("stylesExtra.videoTransitionTrimDesc")
                                      : opt.id === "cut"
                                        ? t("stylesExtra.videoTransitionCutDesc")
                                        : undefined
                                  }
                                  onClick={() =>
                                    updateCurrentStyle({ backgroundVideoTransition: opt.id }, true)
                                  }
                                  className={`flex-1 rounded-md px-2 py-1.5 text-[10.5px] font-medium transition-colors ${
                                    active
                                      ? "bg-primary text-primary-foreground shadow-sm"
                                      : "text-muted-foreground hover:text-foreground"
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        )}
                    </div>
                  )}

                  {/* Colors (Solid background picker for Screensaver; Fondo/Texto/Acento for Hymnal & Bible) */}
                  {isScreensaver ? (
                    currentStyle.backgroundType === "solid" && (
                      <div className="pt-2 border-t border-border/60">
                        <label className="rounded-xl border bg-background/70 px-3 py-2 flex items-center gap-2.5 cursor-pointer hover:border-primary/50 transition-colors">
                          <RoundColorPicker
                            value={currentStyle.backgroundColor}
                            onChange={(val) => updateCurrentStyle({ backgroundColor: val })}
                            title={t("stylesExtra.solidColor")}
                          />
                          <span className="text-xs font-medium">{t("stylesExtra.solidColor")}</span>
                        </label>
                      </div>
                    )
                  ) : (
                    <div className="pt-2 border-t border-border/60 space-y-1.5">
                      <Label className="text-[11px]">{t("stylesExtra.colorsLabel")}</Label>
                      <div
                        className={`grid gap-2 ${
                          currentStyle.backgroundType === "solid" ? "grid-cols-3" : "grid-cols-2"
                        }`}
                      >
                        {currentStyle.backgroundType === "solid" && (
                          <label
                            className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors"
                            title={t("stylesExtra.bgColorTooltip", {
                              color: currentStyle.backgroundColor.toUpperCase(),
                            })}
                          >
                            <RoundColorPicker
                              value={currentStyle.backgroundColor}
                              onChange={(val) => updateCurrentStyle({ backgroundColor: val })}
                              title={t("stylesExtra.bgColorLabel")}
                            />
                            <span className="text-[11px] font-medium truncate">
                              {t("stylesExtra.bgColorLabel")}
                            </span>
                          </label>
                        )}
                        <label
                          className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors"
                          title={t("stylesExtra.textColorTooltip", {
                            color: currentStyle.textColor.toUpperCase(),
                          })}
                        >
                          <RoundColorPicker
                            value={currentStyle.textColor}
                            onChange={(val) => updateCurrentStyle({ textColor: val })}
                            title={t("stylesExtra.textColorLabel")}
                          />
                          <span className="text-[11px] font-medium truncate">
                            {t("stylesExtra.textColorLabel")}
                          </span>
                        </label>
                        <label
                          className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors"
                          title={t("stylesExtra.accentColorTooltip", {
                            label:
                              effectiveTarget === "stage"
                                ? t("stylesExtra.chordsLabel")
                                : t("stylesExtra.accentLabel"),
                            color: currentStyle.accentColor.toUpperCase(),
                          })}
                        >
                          <RoundColorPicker
                            value={currentStyle.accentColor}
                            onChange={(val) => updateCurrentStyle({ accentColor: val })}
                            title={
                              effectiveTarget === "stage"
                                ? t("stylesExtra.chordsLabel")
                                : t("stylesExtra.accentLabel")
                            }
                          />
                          <span className="text-[11px] font-medium truncate">
                            {effectiveTarget === "stage"
                              ? t("stylesExtra.chordsLabel")
                              : t("stylesExtra.accentLabel")}
                          </span>
                        </label>
                      </div>
                    </div>
                  )}
                </AccordionContent>
              </AccordionItem>

              {/* PERMANENT SCREENSAVER OVERLAYS: Title, Subtitle & Floating Image (External Projector ONLY) */}
              {isScreensaver && effectiveTarget === "projector" && (
                <ScreensaverOverlaysPanel
                  currentStyle={currentStyle}
                  updateCurrentStyle={updateCurrentStyle}
                />
              )}

              {/* 2 & 3: TYPOGRAPHY & WRAPPING (Hidden when Screensaver is selected) */}
              {!isScreensaver && (
                <>

                  <AccordionItem value="typography">
                    <AccordionTrigger>
                      <Sparkles className="h-3.5 w-3.5 text-primary" />
                      <span>{t("stylesExtra.typographySection")}</span>
                    </AccordionTrigger>
                    <AccordionContent className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label className="text-[11px]">{t("stylesExtra.fontLabel")}</Label>
                          <Select
                            value={currentStyle.fontFamily}
                            onValueChange={(val) => updateCurrentStyle({ fontFamily: val }, true)}
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {PROJECTION_FONTS.map((f) => (
                                <SelectItem key={f} value={f} className="text-xs">
                                  {f === "Sistema" ? t("stylesExtra.fontSystem") : f}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <Label className="text-[11px]">{t("stylesExtra.fontSizeLabel")}</Label>
                            <span className="font-mono text-primary font-semibold tabular-nums">
                              {currentStyle.fontSize}px
                            </span>
                          </div>
                          <Slider
                            min={effectiveTarget === "stage" ? 24 : module === "bible" ? 26 : 28}
                            max={effectiveTarget === "stage" ? 96 : 160}
                            step={1}
                            value={[currentStyle.fontSize]}
                            onValueChange={([val]) => updateCurrentStyle({ fontSize: val })}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center justify-between gap-1.5">
                          <span className="text-[11px] font-medium">
                            {t("stylesExtra.boldLabel")}
                          </span>
                          <Switch
                            checked={currentStyle.bold}
                            onCheckedChange={(v) => updateCurrentStyle({ bold: v }, true)}
                          />
                        </div>

                        <div className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-[11px] font-medium truncate">
                              {t("stylesExtra.shadowLabel")}
                            </span>
                            {currentStyle.shadowEnabled && (
                              <RoundColorPicker
                                size="sm"
                                value={currentStyle.shadowColor}
                                onChange={(val) => updateCurrentStyle({ shadowColor: val })}
                                title={t("stylesExtra.shadowColorTitle")}
                              />
                            )}
                          </div>
                          <Switch
                            checked={currentStyle.shadowEnabled}
                            onCheckedChange={(v) => updateCurrentStyle({ shadowEnabled: v }, true)}
                          />
                        </div>

                        <div className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-[11px] font-medium truncate">
                              {t("stylesExtra.strokeLabel")}
                            </span>
                            {currentStyle.strokeEnabled && (
                              <RoundColorPicker
                                size="sm"
                                value={currentStyle.strokeColor}
                                onChange={(val) => updateCurrentStyle({ strokeColor: val })}
                                title={t("stylesExtra.strokeColorTitle")}
                              />
                            )}
                          </div>
                          <Switch
                            checked={currentStyle.strokeEnabled}
                            onCheckedChange={(v) => updateCurrentStyle({ strokeEnabled: v }, true)}
                          />
                        </div>
                      </div>

                      {currentStyle.strokeEnabled && (
                        <div className="rounded-xl border bg-background/70 px-3 py-2 space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-medium">
                              {t("stylesExtra.strokeWidthLabel")}
                            </span>
                            <span className="font-mono text-primary font-semibold">
                              {currentStyle.strokeWidth}px
                            </span>
                          </div>
                          <Slider
                            min={1}
                            max={6}
                            step={1}
                            value={[currentStyle.strokeWidth]}
                            onValueChange={([val]) => updateCurrentStyle({ strokeWidth: val })}
                          />
                        </div>
                      )}
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="wrapping">
                    <AccordionTrigger>
                      <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
                      <span>{t("stylesExtra.wrappingSection")}</span>
                    </AccordionTrigger>
                    <AccordionContent className="space-y-2.5">
                      <div
                        className="rounded-xl border bg-background/70 px-3 py-2 flex items-center justify-between gap-2"
                        title={t("stylesExtra.wordWrapTooltip")}
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium truncate">
                            {t("stylesExtra.wordWrapLabel")}
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            {t("stylesExtra.wordWrapDesc")}
                          </div>
                        </div>
                        <Switch
                          checked={currentStyle.wordWrap}
                          onCheckedChange={(v) => updateCurrentStyle({ wordWrap: v }, true)}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div
                          className="rounded-xl border bg-background/70 px-3 py-2 flex items-center justify-between gap-2"
                          title={t("stylesExtra.maxCharsTooltip", { max: maxCharsPerLine })}
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium truncate">
                              {t("stylesExtra.maxCharsLabel")}
                            </div>
                            <div className="text-[10px] text-muted-foreground truncate">
                              {t("stylesExtra.maxCharsDesc", { max: maxCharsPerLine })}
                            </div>
                          </div>
                          <Switch
                            checked={currentStyle.enforceMaxCharsPerLine}
                            onCheckedChange={(v) =>
                              updateCurrentStyle({ enforceMaxCharsPerLine: v }, true)
                            }
                          />
                        </div>

                        <div
                          className="rounded-xl border bg-background/70 px-3 py-2 flex items-center justify-between gap-2"
                          title={t("stylesExtra.splitSlidesTooltip", { max: maxLinesPerSlide })}
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium truncate">
                              {t("stylesExtra.splitSlidesLabel")}
                            </div>
                            <div className="text-[10px] text-muted-foreground truncate">
                              {t("stylesExtra.splitSlidesDesc", { max: maxLinesPerSlide })}
                            </div>
                          </div>
                          <Switch
                            checked={currentStyle.splitLongSlides}
                            onCheckedChange={(v) =>
                              updateCurrentStyle({ splitLongSlides: v }, true)
                            }
                          />
                        </div>
                      </div>
                    </AccordionContent>
                  </AccordionItem>

                  {/* 4. ELEMENTOS DEL VISOR (Checkboxes por módulo × visor) */}
                  <AccordionItem value="elements">
                    <AccordionTrigger>
                      <Eye className="h-3.5 w-3.5 text-primary" />
                      <span>{t("stylesExtra.elementsSection")}</span>
                    </AccordionTrigger>
                    <AccordionContent className="space-y-2">
                      <p className="text-[10.5px] text-muted-foreground">
                        {t("stylesExtra.elementsDescPrefix")}{" "}
                        <span className="font-semibold text-foreground">
                          {activeModuleMeta.label} · {activeTargetMeta.shortLabel}
                        </span>
                        .
                      </p>

                      <div className="space-y-1.5">
                        {effectiveTarget === "stage" ? (
                          <>
                            {(
                              [
                                {
                                  key: "showSlideCounter" as const,
                                  label: t("stylesExtra.elStageCounterLabel"),
                                  desc: t("stylesExtra.elStageCounterDesc"),
                                },
                                {
                                  key: "showSectionHeader" as const,
                                  label: t("stylesExtra.elStageSectionLabel"),
                                  desc: t("stylesExtra.elStageSectionDesc"),
                                },
                                {
                                  key: "showStageTone" as const,
                                  label: t("stylesExtra.elStageToneLabel"),
                                  desc: t("stylesExtra.elStageToneDesc"),
                                },
                                {
                                  key: "showStageChords" as const,
                                  label: t("stylesExtra.elStageChordsLabel"),
                                  desc: t("stylesExtra.elStageChordsDesc"),
                                },
                                {
                                  key: "showStageClock" as const,
                                  label: t("stylesExtra.elStageClockLabel"),
                                  desc: t("stylesExtra.elStageClockDesc"),
                                },
                                {
                                  key: "showStageNextSlide" as const,
                                  label: t("stylesExtra.elStageNextLabel"),
                                  desc: t("stylesExtra.elStageNextDesc"),
                                },
                                {
                                  key: "showCredits" as const,
                                  label: t("stylesExtra.elHymnalCreditsLabel"),
                                  desc: t("stylesExtra.elHymnalCreditsDesc"),
                                },
                              ] as const
                            ).map((item) => (
                              <label
                                key={item.key}
                                className="rounded-xl border bg-background/70 px-3 py-2 flex items-start gap-2.5 cursor-pointer hover:border-primary/40 transition-colors"
                              >
                                <Checkbox
                                  checked={currentStyle[item.key]}
                                  onCheckedChange={(checked) =>
                                    updateCurrentStyle({ [item.key]: Boolean(checked) }, true)
                                  }
                                  className="mt-0.5"
                                />
                                <div className="min-w-0">
                                  <div className="text-[11px] font-medium leading-tight">
                                    {item.label}
                                  </div>
                                  <div className="text-[10px] text-muted-foreground leading-snug mt-0.5">
                                    {item.desc}
                                  </div>
                                </div>
                              </label>
                            ))}
                          </>
                        ) : module === "bible" ? (
                          <>
                            {(
                              [
                                {
                                  key: "showBibleInlineTitle" as const,
                                  label: t("stylesExtra.elBibleInlineTitleLabel"),
                                  desc: t("stylesExtra.elBibleInlineTitleDesc"),
                                },
                                {
                                  key: "showBibleSectionTitle" as const,
                                  label: t("stylesExtra.elBibleSectionTitleLabel"),
                                  desc: t("stylesExtra.elBibleSectionTitleDesc"),
                                },
                                {
                                  key: "showBibleSubtitleOnEverySlide" as const,
                                  label: t("stylesExtra.elBibleRepeatSubtitleLabel"),
                                  desc: t("stylesExtra.elBibleRepeatSubtitleDesc"),
                                  onlyWhenSubtitleOn: true,
                                },
                                {
                                  key: "showSlideCounter" as const,
                                  label: t("stylesExtra.elBibleCounterLabel"),
                                  desc: t("stylesExtra.elBibleCounterDesc"),
                                },
                                {
                                  key: "showBibleReference" as const,
                                  label: t("stylesExtra.elBibleReferenceLabel"),
                                  desc: t("stylesExtra.elBibleReferenceDesc"),
                                },
                                {
                                  key: "showCredits" as const,
                                  label: t("stylesExtra.elBibleCreditsLabel"),
                                  desc: t("stylesExtra.elBibleCreditsDesc"),
                                },
                              ] as const
                            )
                              .filter(
                                (item) =>
                                  !("onlyWhenSubtitleOn" in item && item.onlyWhenSubtitleOn) ||
                                  currentStyle.showBibleSectionTitle
                              )
                              .map((item) => (
                                <label
                                  key={item.key}
                                  className={`rounded-xl border bg-background/70 px-3 py-2 flex items-start gap-2.5 cursor-pointer hover:border-primary/40 transition-colors ${
                                    "onlyWhenSubtitleOn" in item && item.onlyWhenSubtitleOn
                                      ? "ml-4 border-dashed"
                                      : ""
                                  }`}
                                >
                                  <Checkbox
                                    checked={currentStyle[item.key]}
                                    onCheckedChange={(checked) =>
                                      updateCurrentStyle({ [item.key]: Boolean(checked) }, true)
                                    }
                                    className="mt-0.5"
                                  />
                                  <div className="min-w-0">
                                    <div className="text-[11px] font-medium leading-tight">
                                      {item.label}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground leading-snug mt-0.5">
                                      {item.desc}
                                    </div>
                                  </div>
                                </label>
                              ))}
                          </>
                        ) : module === "alerts" ? (
                          <>
                            {(
                              [
                                {
                                  key: "showSlideCounter" as const,
                                  label: t("stylesExtra.elAlertCounterLabel"),
                                  desc: t("stylesExtra.elAlertCounterDesc"),
                                },
                                {
                                  key: "showSectionHeader" as const,
                                  label: t("stylesExtra.elAlertHeaderLabel"),
                                  desc: t("stylesExtra.elAlertHeaderDesc"),
                                },
                              ] as const
                            ).map((item) => (
                              <label
                                key={item.key}
                                className="rounded-xl border bg-background/70 px-3 py-2 flex items-start gap-2.5 cursor-pointer hover:border-primary/40 transition-colors"
                              >
                                <Checkbox
                                  checked={currentStyle[item.key]}
                                  onCheckedChange={(checked) =>
                                    updateCurrentStyle({ [item.key]: Boolean(checked) }, true)
                                  }
                                  className="mt-0.5"
                                />
                                <div className="min-w-0">
                                  <div className="text-[11px] font-medium leading-tight">
                                    {item.label}
                                  </div>
                                  <div className="text-[10px] text-muted-foreground leading-snug mt-0.5">
                                    {item.desc}
                                  </div>
                                </div>
                              </label>
                            ))}
                          </>
                        ) : (
                          <>
                            {(
                              [
                                {
                                  key: "showSlideCounter" as const,
                                  label: t("stylesExtra.elHymnalCounterLabel"),
                                  desc: t("stylesExtra.elHymnalCounterDesc"),
                                },
                                {
                                  key: "showSectionHeader" as const,
                                  label: t("stylesExtra.elHymnalSectionLabel"),
                                  desc: t("stylesExtra.elHymnalSectionDesc"),
                                },
                                {
                                  key: "showCredits" as const,
                                  label: t("stylesExtra.elHymnalCreditsLabel"),
                                  desc: t("stylesExtra.elHymnalCreditsDesc"),
                                },
                              ] as const
                            ).map((item) => (
                              <label
                                key={item.key}
                                className="rounded-xl border bg-background/70 px-3 py-2 flex items-start gap-2.5 cursor-pointer hover:border-primary/40 transition-colors"
                              >
                                <Checkbox
                                  checked={currentStyle[item.key]}
                                  onCheckedChange={(checked) =>
                                    updateCurrentStyle({ [item.key]: Boolean(checked) }, true)
                                  }
                                  className="mt-0.5"
                                />
                                <div className="min-w-0">
                                  <div className="text-[11px] font-medium leading-tight">
                                    {item.label}
                                  </div>
                                  <div className="text-[10px] text-muted-foreground leading-snug mt-0.5">
                                    {item.desc}
                                  </div>
                                </div>
                              </label>
                            ))}
                          </>
                        )}

                        {effectiveTarget === "projector" && (
                          <label className="rounded-xl border bg-background/70 px-3 py-2 flex items-start gap-2.5 cursor-pointer hover:border-primary/40 transition-colors">
                            <Checkbox
                              checked={currentStyle.showSlideProgressBar}
                              onCheckedChange={(checked) =>
                                updateCurrentStyle(
                                  { showSlideProgressBar: Boolean(checked) },
                                  true
                                )
                              }
                              className="mt-0.5"
                            />
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium leading-tight">
                                {t("stylesExtra.elSlideProgressBarLabel")}
                              </div>
                              <div className="text-[10px] text-muted-foreground leading-snug mt-0.5">
                                {t("stylesExtra.elSlideProgressBarDesc")}
                              </div>
                            </div>
                          </label>
                        )}

                        {effectiveTarget === "projector" && module === "hymnal" && (
                          <label className="rounded-xl border bg-background/70 px-3 py-2 flex items-start gap-2.5 cursor-pointer hover:border-primary/40 transition-colors">
                            <Checkbox
                              checked={currentStyle.showAutoplayCountdown}
                              onCheckedChange={(checked) =>
                                updateCurrentStyle(
                                  { showAutoplayCountdown: Boolean(checked) },
                                  true
                                )
                              }
                              className="mt-0.5"
                            />
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium leading-tight">
                                {t("stylesExtra.elAutoplayCountdownLabel")}
                              </div>
                              <div className="text-[10px] text-muted-foreground leading-snug mt-0.5">
                                {t("stylesExtra.elAutoplayCountdownDesc")}
                              </div>
                            </div>
                          </label>
                        )}
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                </>
              )}
            </Accordion>
          </div>
        </Card>
      </div>

      {/* MANAGE THEMES MODAL (Solid / Gradient / Image / Video) */}
      <Dialog open={manageThemesOpen} onOpenChange={setManageThemesOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("stylesExtra.manageModalTitle")}</DialogTitle>
            <DialogDescription>
              {t("stylesExtra.manageModalDesc")}
            </DialogDescription>
          </DialogHeader>

          {/* Filter pills by background mode */}
          <div className="flex items-center gap-1 flex-wrap">
            {(["all", "solid", "gradient", "image", "video"] as const).map((f) => {
              const active = manageFilter === f;
              const label = f === "all" ? t("common.all") : BG_MODE_META[f].label;
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setManageFilter(f)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background hover:border-primary/40 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="space-y-3 max-h-[52vh] overflow-y-auto pr-1">
            {(() => {
              const filtered =
                manageFilter === "all"
                  ? customStyles
                  : customStyles.filter((item) => item.backgroundType === manageFilter);
              if (filtered.length === 0) {
                return (
                  <div className="rounded-xl border border-dashed bg-muted/20 p-6 text-center space-y-2">
                    <p className="text-xs text-muted-foreground">
                      {t("stylesExtra.noThemesInCategory")}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        openCreateThemeDialog(
                          true,
                          manageFilter === "all" ? undefined : manageFilter
                        )
                      }
                    >
                      <Plus className="h-3.5 w-3.5" /> {t("stylesExtra.createThemeBtn")}
                    </Button>
                  </div>
                );
              }
              return (
                <div className="space-y-2">
                  {filtered.map((theme) => {
                    const isActive = matchedCustomStyle?.uuid === theme.uuid;
                    const canApplyHere = allowedBgModes.includes(theme.backgroundType);
                    const grad =
                      theme.backgroundType === "gradient"
                        ? decodeGradientPath(theme.backgroundPath)
                        : null;
                    const modeMeta = BG_MODE_META[theme.backgroundType] ?? BG_MODE_META.solid;
                    const ModeIcon = modeMeta.icon;
                    return (
                      <div
                        key={theme.uuid}
                        onContextMenu={(e) =>
                          openContextMenu(
                            e,
                            [
                              {
                                label: t("stylesExtra.ctxApplyTheme"),
                                icon: <Sparkles />,
                                disabled: !canApplyHere,
                                onSelect: () => {
                                  handleSelectPreset(`custom:${theme.uuid}`);
                                  setManageThemesOpen(false);
                                },
                              },
                              {
                                label: t("stylesExtra.ctxEditTheme"),
                                icon: <Pencil />,
                                onSelect: () => openEditThemeDialog(theme),
                              },
                              { type: "separator" },
                              {
                                label: t("stylesExtra.ctxDeleteTheme"),
                                icon: <Trash2 />,
                                destructive: true,
                                onSelect: () => void handleDeleteCustomStyle(theme),
                              },
                            ],
                            theme.name
                          )
                        }
                        className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                          isActive ? "border-primary bg-primary/5" : "bg-background/70"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="h-9 w-16 rounded-lg border border-black/20 flex items-center justify-center gap-0.5 text-[11px] font-bold shrink-0 shadow-inner"
                            style={{
                              ...(grad
                                ? {
                                    backgroundImage: `linear-gradient(${grad.gradientAngle}deg, ${theme.backgroundColor}, ${grad.gradientEndColor})`,
                                  }
                                : { backgroundColor: theme.backgroundColor }),
                              color: theme.textColor,
                            }}
                          >
                            <span>Aa</span>
                            <span style={{ color: theme.accentColor }}>/</span>
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold truncate">{theme.name}</span>
                              <Badge variant="secondary" className="text-[9.5px] px-1.5 py-0 gap-1">
                                <ModeIcon className="h-2.5 w-2.5" /> {modeMeta.label}
                              </Badge>
                            </div>
                            <div className="flex items-center gap-1.5 mt-1 text-[10px] text-muted-foreground">
                              <span
                                className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                                style={{ backgroundColor: theme.backgroundColor }}
                                title={t("stylesExtra.bgColorTooltip", {
                                  color: theme.backgroundColor,
                                })}
                              />
                              {grad && (
                                <span
                                  className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                                  style={{ backgroundColor: grad.gradientEndColor }}
                                  title={`${t("stylesExtra.color2")}: ${grad.gradientEndColor}`}
                                />
                              )}
                              <span
                                className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                                style={{ backgroundColor: theme.textColor }}
                                title={t("stylesExtra.textColorTooltip", { color: theme.textColor })}
                              />
                              <span
                                className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                                style={{ backgroundColor: theme.accentColor }}
                                title={t("stylesExtra.accentColorTooltip", {
                                  label: t("stylesExtra.accentLabel"),
                                  color: theme.accentColor,
                                })}
                              />
                              {(theme.backgroundType === "image" ||
                                theme.backgroundType === "video") &&
                                theme.backgroundPath && (
                                  <span className="truncate font-mono ml-1">
                                    {resolveBuiltinMediaLabel(theme.backgroundPath)}
                                  </span>
                                )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant={isActive ? "secondary" : "outline"}
                            className="h-7 px-2.5 text-[11px]"
                            disabled={!canApplyHere}
                            title={
                              canApplyHere
                                ? t("stylesExtra.applyToVisorTitle")
                                : t("stylesExtra.applyDisabledTitle")
                            }
                            onClick={() => {
                              handleSelectPreset(`custom:${theme.uuid}`);
                              setManageThemesOpen(false);
                            }}
                          >
                            {isActive ? t("common.active") : t("stylesExtra.applyBtn")}
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            title={t("stylesExtra.ctxEditTheme")}
                            onClick={() => openEditThemeDialog(theme)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            title={t("stylesExtra.ctxDeleteTheme")}
                            onClick={() => void handleDeleteCustomStyle(theme)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          <DialogFooter className="justify-between sm:justify-between">
            <Button
              type="button"
              size="sm"
              variant="outlinePrimary"
              onClick={() =>
                openCreateThemeDialog(true, manageFilter === "all" ? undefined : manageFilter)
              }
            >
              <Plus className="h-3.5 w-3.5" /> {t("stylesExtra.newThemeBtn")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setManageThemesOpen(false)}
            >
              {t("common.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CREATE / EDIT THEME MODAL (Solid / Gradient / Image / Video) */}
      <Dialog
        open={themeDialogOpen}
        onOpenChange={(open) => {
          if (!open && !savingStyle) closeThemeDialog();
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingThemeUuid
                ? t("stylesExtra.editThemeModalTitle")
                : t("stylesExtra.newThemeModalTitle")}
            </DialogTitle>
            <DialogDescription>{t("stylesExtra.themeModalDesc")}</DialogDescription>
          </DialogHeader>

          <form className="space-y-4" onSubmit={handleSaveCustomStyle}>
            <div className="flex items-center gap-3 rounded-xl border bg-muted/30 p-3">
              <div
                className="h-12 w-24 rounded-lg border border-black/15 flex flex-col items-center justify-center leading-tight shrink-0 shadow-inner"
                style={{
                  ...(themeFormBgType === "gradient"
                    ? {
                        backgroundImage: `linear-gradient(${themeFormGradAngle}deg, ${themeFormBg}, ${themeFormGradEnd})`,
                      }
                    : { backgroundColor: themeFormBg }),
                  color: themeFormText,
                }}
              >
                <span className="text-[10px] font-semibold" style={{ color: themeFormAccent }}>
                  {t("stylesExtra.sampleSongSection")}
                </span>
                <span className="text-xs font-bold">
                  <span style={{ color: themeFormAccent }}>//</span> Aa{" "}
                  <span style={{ color: themeFormAccent }}>//</span>
                </span>
              </div>
              <div className="min-w-0 text-[11px] text-muted-foreground">
                <div className="font-semibold text-foreground truncate">
                  {themeFormName.trim() || t("stylesExtra.themePreviewDefaultName")}
                </div>
                <div className="truncate">
                  {t("stylesExtra.themePreviewSubtitle", {
                    mode: BG_MODE_META[themeFormBgType].label.toLowerCase(),
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="styles-ws-name">{t("stylesExtra.themeNameLabel")}</Label>
              <Input
                id="styles-ws-name"
                leftIcon={<Palette />}
                value={themeFormName}
                onChange={(e) => setThemeFormName(e.target.value)}
                placeholder={t("stylesExtra.themeNamePlaceholder")}
                required
                autoFocus
              />
            </div>

            {/* Background mode selector */}
            <div className="space-y-1.5">
              <Label className="text-xs">{t("stylesExtra.bgTypeLabel")}</Label>
              <div className="inline-flex w-full rounded-lg border bg-background p-0.5 gap-0.5">
                {(["solid", "gradient", "image", "video"] as BackgroundMode[]).map((mode) => {
                  const meta = BG_MODE_META[mode];
                  const Icon = meta.icon;
                  const active = themeFormBgType === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setThemeFormBgType(mode);
                        if (mode === "image") {
                          if (!themeFormMediaPath || isVideoAssetPath(themeFormMediaPath)) {
                            setThemeFormMediaPath(BUILTIN_BACKGROUND_IMAGES[0].path);
                          }
                        } else if (mode === "video") {
                          if (!themeFormMediaPath || isImageAssetPath(themeFormMediaPath)) {
                            setThemeFormMediaPath(BUILTIN_BACKGROUND_VIDEOS[0].path);
                          }
                        } else {
                          setThemeFormMediaPath(null);
                        }
                      }}
                      className={`flex-1 inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors ${
                        active
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-3 w-3" /> {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Gradient options */}
            {themeFormBgType === "gradient" && (
              <div className="space-y-2.5 rounded-xl border bg-muted/20 p-3">
                <div className="grid grid-cols-2 gap-2">
                  <label className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer">
                    <RoundColorPicker
                      value={themeFormBg}
                      onChange={setThemeFormBg}
                      title={t("stylesExtra.color1")}
                    />
                    <span className="text-[11px] font-medium">{t("stylesExtra.color1")}</span>
                  </label>
                  <label className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer">
                    <RoundColorPicker
                      value={themeFormGradEnd}
                      onChange={setThemeFormGradEnd}
                      title={t("stylesExtra.color2")}
                    />
                    <span className="text-[11px] font-medium">{t("stylesExtra.color2")}</span>
                  </label>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                    <span>{t("stylesExtra.angleLabel")}</span>
                    <span className="font-mono tabular-nums">{themeFormGradAngle}°</span>
                  </div>
                  <Slider
                    min={0}
                    max={360}
                    step={15}
                    value={[themeFormGradAngle]}
                    onValueChange={([v]) => setThemeFormGradAngle(v)}
                  />
                </div>
              </div>
            )}

            {/* Image / Video picker + upload */}
            {(themeFormBgType === "image" || themeFormBgType === "video") && (
              <div className="space-y-2.5 rounded-xl border bg-muted/20 p-3">
                <div className="flex flex-wrap gap-1.5">
                  {(themeFormBgType === "video"
                    ? BUILTIN_BACKGROUND_VIDEOS
                    : BUILTIN_BACKGROUND_IMAGES
                  ).map((item) => {
                    const selected = themeFormMediaPath === item.path;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setThemeFormMediaPath(item.path)}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-colors ${
                          selected
                            ? "border-primary bg-primary/15 text-primary ring-1 ring-primary/30"
                            : "border-border bg-background hover:border-primary/40"
                        }`}
                      >
                        {themeFormBgType === "video" ? (
                          <Film className="h-3 w-3 shrink-0" />
                        ) : (
                          <ImageIcon className="h-3 w-3 shrink-0" />
                        )}
                        <span>{t(item.labelKey)}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outlinePrimary"
                    className="h-7 text-[11px]"
                    onClick={() => void handlePickThemeFormMedia(themeFormBgType)}
                  >
                    <FolderOpen className="h-3 w-3" />{" "}
                    {themeFormBgType === "video"
                      ? t("stylesExtra.uploadNewVideo")
                      : t("stylesExtra.uploadNewImage")}
                  </Button>
                  {themeFormMediaPath && (
                    <span className="text-[10.5px] text-muted-foreground truncate flex-1 font-mono">
                      {resolveBuiltinMediaLabel(themeFormMediaPath)}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                      <span>{t("stylesExtra.overlayDimming")}</span>
                      <span className="font-mono">{Math.round(themeFormOverlay * 100)}%</span>
                    </div>
                    <Slider
                      min={0}
                      max={90}
                      step={1}
                      value={[Math.round(themeFormOverlay * 100)]}
                      onValueChange={([v]) => setThemeFormOverlay(v / 100)}
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                      <span>{t("stylesExtra.blur")}</span>
                      <span className="font-mono">{themeFormBlur}px</span>
                    </div>
                    <Slider
                      min={0}
                      max={24}
                      step={1}
                      value={[themeFormBlur]}
                      onValueChange={([v]) => setThemeFormBlur(v)}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Colors (for Screensaver, only show solid background color if solid mode) */}
            {(!isScreensaver || themeFormBgType === "solid") && (
              <div className="space-y-1.5">
                <Label className="text-xs">{t("stylesExtra.colorsLabel")}</Label>
                <div className={`grid gap-2 ${isScreensaver ? "grid-cols-1" : "grid-cols-3"}`}>
                  {themeFormBgType === "solid" && (
                    <label className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors">
                      <RoundColorPicker
                        value={themeFormBg}
                        onChange={setThemeFormBg}
                        title={t("stylesExtra.bgColorInputTitle")}
                      />
                      <span className="text-[11px] font-medium truncate">
                        {t("stylesExtra.bgColorLabel")}
                      </span>
                    </label>
                  )}
                  {!isScreensaver && (
                    <>
                      <label className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors">
                        <RoundColorPicker
                          value={themeFormText}
                          onChange={setThemeFormText}
                          title={t("stylesExtra.textColorInputTitle")}
                        />
                        <span className="text-[11px] font-medium truncate">
                          {t("stylesExtra.textColorLabel")}
                        </span>
                      </label>
                      <label className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors">
                        <RoundColorPicker
                          value={themeFormAccent}
                          onChange={setThemeFormAccent}
                          title={t("stylesExtra.accentColorInputTitle")}
                        />
                        <span className="text-[11px] font-medium truncate">
                          {t("stylesExtra.accentLabel")}
                        </span>
                      </label>
                    </>
                  )}
                </div>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={savingStyle}
                onClick={closeThemeDialog}
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={savingStyle || !themeFormName.trim()}
                onClick={() => void handleSaveCustomStyle()}
              >
                <Save className="h-3.5 w-3.5" />{" "}
                {savingStyle
                  ? t("common.saving")
                  : editingThemeUuid
                    ? t("stylesExtra.saveChangesBtn")
                    : t("stylesExtra.saveThemeBtn")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      </PageContainer>
    </div>
  );
};
