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
  LayoutGrid,
  Monitor,
  Music,
  Palette,
  Plus,
  Radio,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Tv,
  Upload,
} from "lucide-react";
import { api } from "@/lib/tauriApi";
import { toIntlLocale, useT } from "@/i18n";
import { applySlideLineFormatting } from "@/lib/slides";
import {
  ALL_BUILTIN_THEMES,
  BUILTIN_BACKGROUND_IMAGES,
  BUILTIN_BACKGROUND_VIDEOS,
  BUILTIN_FRAMES,
  PROJECTION_FONTS,
  applyModuleStyleToPreferences,
  buildExportedStylesBundle,
  buildPatchFromCustomTheme,
  decodeCustomThemeMeta,
  encodeCustomThemeMeta,
  extractScreensaverOverlays,
  getAllowedBackgroundModes,
  getAllowedBackgroundModesForScope,
  getAllowedTargetsForModule,
  getThemeScopeForProfile,
  isImageAssetPath,
  isVideoAssetPath,
  parseAndApplyImportedStylesBundle,
  resetModuleStyleInPreferences,
  resolveMediaAssetUrl,
  resolveModuleStyle,
  serializeThemeSnapshot,
  styleMatchesBuiltinTheme,
  styleMatchesCustomPreset,
  type BackgroundMode,
  type CustomThemeScope,
  type StyleModule,
  type VisorStyleConfig,
  type VisorTarget,
} from "@/lib/visorStyles";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { runWithLoading } from "@/stores/useLoadingStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import {
  BackgroundMediaSelect,
  DecorativeFrameControls,
  QuickThemeSaveDialog,
  RoundColorPicker,
  ScreensaverLogoInfoBanner,
  ThemePresetSelectContent,
  VideoTransitionSelect,
} from "@/features/projector/ProjectionStyleControls";
import { ProjectionCanvas } from "@/features/projector/ProjectionCanvas";
import { StageCanvas } from "@/features/stage/StageCanvas";
import { ScreensaverOverlaysPanel } from "@/features/styles/ScreensaverOverlaysPanel";
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import { SidePaneTabBar } from "@/components/ui/side-pane-tabs";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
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
import type {
  BackgroundAsset,
  LiveProjectionPayload,
  ProjectorPreferences,
  ProjectorStylePreset,
} from "@/types/models";

export const StylesWorkspace: React.FC = () => {
  const { t, locale } = useT();
  const { stylesInitialModule, stylesInitialTarget } = useAppStore();
  const {
    preferences,
    setPreferences,
    customStyles,
    loadCustomStyles,
    setCustomStyles,
    backgroundAssets,
    loadBackgroundAssets,
    setBackgroundAssets,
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

  const THEME_SCOPE_META = useMemo<
    Record<
      CustomThemeScope,
      {
        label: string;
        shortLabel: string;
        description: string;
        icon: React.FC<{ className?: string }>;
      }
    >
  >(
    () => ({
      projector: {
        label: t("stylesExtra.scopeProjectorLabel"),
        shortLabel: t("stylesExtra.targetExternalShort"),
        description: t("stylesExtra.scopeProjectorDesc"),
        icon: Monitor,
      },
      internal: {
        label: t("stylesExtra.scopeInternalLabel"),
        shortLabel: t("stylesExtra.targetInternalShort"),
        description: t("stylesExtra.scopeInternalDesc"),
        icon: LayoutGrid,
      },
      stage: {
        label: t("stylesExtra.scopeStageLabel"),
        shortLabel: t("stylesExtra.targetStageShort"),
        description: t("stylesExtra.scopeStageDesc"),
        icon: Radio,
      },
      screensaver: {
        label: t("stylesExtra.scopeScreensaverLabel"),
        shortLabel: t("styles.screensaver"),
        description: t("stylesExtra.scopeScreensaverDesc"),
        icon: Sparkles,
      },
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

  const [module, setModule] = useState<StyleModule>(stylesInitialModule);
  const [target, setTarget] = useState<VisorTarget>(stylesInitialTarget);

  useEffect(() => {
    setModule(stylesInitialModule);
    setTarget(stylesInitialTarget);
  }, [stylesInitialModule, stylesInitialTarget]);
  const [selectedCustomThemeUuid, setSelectedCustomThemeUuid] = useState<string | null>(null);
  const [baselineThemeSnapshot, setBaselineThemeSnapshot] = useState<string | null>(null);
  const [quickThemeMode, setQuickThemeMode] = useState<"create" | "update" | "save_as" | null>(
    null
  );
  const [quickThemeName, setQuickThemeName] = useState("");
  const [savingQuickTheme, setSavingQuickTheme] = useState(false);
  const [manageAssetsOpen, setManageAssetsOpen] = useState(false);
  const [manageAssetFilter, setManageAssetFilter] = useState<"all" | "image" | "video">("all");
  const [assetDialogOpen, setAssetDialogOpen] = useState(false);
  const [assetFormName, setAssetFormName] = useState("");
  const [assetFormKind, setAssetFormKind] = useState<"image" | "video">("image");
  const [assetFormSourcePath, setAssetFormSourcePath] = useState<string | null>(null);
  const [savingAsset, setSavingAsset] = useState(false);
  const savingAssetRef = useRef(false);
  const reopenManageAfterAssetRef = useRef(false);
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
    void loadBackgroundAssets();
  }, [loadCustomStyles, loadBackgroundAssets]);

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

  useEffect(() => {
    setSelectedCustomThemeUuid(null);
    setBaselineThemeSnapshot(null);
  }, [module, target]);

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

  const currentScope = useMemo(
    () => getThemeScopeForProfile(module, effectiveTarget),
    [module, effectiveTarget]
  );

  const currentThemeSnapshot = useMemo(
    () => serializeThemeSnapshot(currentStyle, currentScope),
    [currentStyle, currentScope]
  );

  useEffect(() => {
    if (baselineThemeSnapshot === null) {
      setBaselineThemeSnapshot(currentThemeSnapshot);
    }
  }, [baselineThemeSnapshot, currentThemeSnapshot]);

  const hasUnsavedThemeChanges =
    baselineThemeSnapshot !== null && currentThemeSnapshot !== baselineThemeSnapshot;

  const updateCurrentStyle = (
    patch: Partial<VisorStyleConfig>,
    immediate = false,
    resetBaseline = false
  ) => {
    const latest = useProjectionStore.getState().preferences;
    const next = applyModuleStyleToPreferences(latest, module, effectiveTarget, patch);
    if (resetBaseline) {
      const nextStyle = resolveModuleStyle(next, module, effectiveTarget);
      setBaselineThemeSnapshot(serializeThemeSnapshot(nextStyle, currentScope));
    }
    persistPreferences(next, immediate);
  };

  const allowedBuiltinThemes = useMemo(
    () => ALL_BUILTIN_THEMES.filter((t) => allowedBgModes.includes(t.backgroundType)),
    [allowedBgModes]
  );

  const allowedCustomThemes = useMemo(
    () =>
      customStyles.filter(
        (s) =>
          decodeCustomThemeMeta(s).scope === currentScope &&
          allowedBgModes.includes(s.backgroundType)
      ),
    [customStyles, allowedBgModes, currentScope]
  );

  const matchedCustomStyle = useMemo(() => {
    const matchOpts = {
      ignoreTextColors: module === "screensaver",
      ignoreFrame: effectiveTarget === "stage",
    };
    if (selectedCustomThemeUuid) {
      const explicit = allowedCustomThemes.find((s) => s.uuid === selectedCustomThemeUuid);
      if (explicit && styleMatchesCustomPreset(currentStyle, explicit, matchOpts)) {
        return explicit;
      }
    }
    return allowedCustomThemes.find((s) => styleMatchesCustomPreset(currentStyle, s, matchOpts));
  }, [allowedCustomThemes, selectedCustomThemeUuid, currentStyle, module, effectiveTarget]);

  const matchedBuiltinPreset = !matchedCustomStyle
    ? allowedBuiltinThemes.find((p) =>
        styleMatchesBuiltinTheme(currentStyle, p, { ignoreTextColors: module === "screensaver" })
      )
    : undefined;

  const activePresetId = matchedCustomStyle
    ? `custom:${matchedCustomStyle.uuid}`
    : selectedCustomThemeUuid &&
        allowedCustomThemes.some((s) => s.uuid === selectedCustomThemeUuid)
      ? `custom:${selectedCustomThemeUuid}`
      : matchedBuiltinPreset
        ? matchedBuiltinPreset.id
        : "";

  const activeUserTheme = useMemo(() => {
    if (selectedCustomThemeUuid) {
      const found = customStyles.find(
        (s) => s.uuid === selectedCustomThemeUuid && decodeCustomThemeMeta(s).scope === currentScope
      );
      if (found) return found;
    }
    return matchedCustomStyle ?? null;
  }, [selectedCustomThemeUuid, customStyles, currentScope, matchedCustomStyle]);

  const applyCustomThemeToCurrent = (saved: ProjectorStylePreset) => {
    const meta = decodeCustomThemeMeta(saved);
    if (meta.scope !== currentScope) return;
    setSelectedCustomThemeUuid(saved.uuid);
    updateCurrentStyle(buildPatchFromCustomTheme(saved, currentScope), true, true);
  };

  const handleSelectPreset = (presetId: string) => {
    if (presetId === "custom") return;
    if (presetId.startsWith("asset:")) {
      const uuid = presetId.slice(6);
      const asset = backgroundAssets.find((a) => a.uuid === uuid);
      if (!asset || !allowedBgModes.includes(asset.kind)) return;
      setSelectedCustomThemeUuid(null);
      updateCurrentStyle({ backgroundType: asset.kind, backgroundPath: asset.filePath }, true);
      return;
    }
    if (presetId.startsWith("custom:")) {
      const uuid = presetId.slice(7);
      const saved = customStyles.find((s) => s.uuid === uuid);
      if (!saved) return;
      applyCustomThemeToCurrent(saved);
      return;
    }

    const preset = allowedBuiltinThemes.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedCustomThemeUuid(null);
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
        fontFamily: preset.fontFamily ?? "Montserrat",
        bold: preset.bold ?? true,
        shadowEnabled: preset.shadowEnabled,
        shadowColor: preset.shadowColor ?? "#000000",
        strokeEnabled: preset.strokeEnabled,
      },
      true,
      true
    );
  };

  const openCreateAssetDialog = (defaultKind?: "image" | "video") => {
    setAssetFormKind(defaultKind ?? "image");
    setAssetFormName("");
    setAssetFormSourcePath(null);
    if (manageAssetsOpen) {
      reopenManageAfterAssetRef.current = true;
      setManageAssetsOpen(false);
    } else {
      reopenManageAfterAssetRef.current = false;
    }
    setAssetDialogOpen(true);
  };

  const closeAssetDialog = () => {
    setAssetDialogOpen(false);
    if (reopenManageAfterAssetRef.current) {
      reopenManageAfterAssetRef.current = false;
      window.setTimeout(() => setManageAssetsOpen(true), 0);
    }
  };

  const handlePickAssetFile = async (kind: "image" | "video") => {
    const selected = await openFileDialog({
      multiple: false,
      filters:
        kind === "image"
          ? [{ name: t("stylesExtra.imagesFilter"), extensions: ["png", "jpg", "jpeg", "webp", "gif"] }]
          : [{ name: t("stylesExtra.videosFilter"), extensions: ["mp4", "webm", "mov", "mkv"] }],
    });
    if (typeof selected === "string" && selected) {
      setAssetFormKind(kind);
      setAssetFormSourcePath(selected);
      if (!assetFormName.trim()) {
        const base = selected.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, "") ?? "";
        if (base) setAssetFormName(base);
      }
    }
  };

  const handleSaveBackgroundAsset = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (savingAssetRef.current) return;
    const clean = assetFormName.trim();
    if (!clean || !assetFormSourcePath) return;
    savingAssetRef.current = true;
    setSavingAsset(true);
    try {
      const created = await api.createBackgroundAsset(clean, assetFormKind, assetFormSourcePath);
      setBackgroundAssets(
        [...backgroundAssets.filter((a) => a.uuid !== created.uuid), created].sort((a, b) =>
          a.name.localeCompare(b.name, toIntlLocale(locale))
        )
      );
      closeAssetDialog();
      notifySuccess(
        t("stylesExtra.assetSavedTitle"),
        t("stylesExtra.assetSavedDesc", { name: created.name })
      );
    } catch (err) {
      showErrorDialog(t("stylesExtra.assetSaveError"), err);
    } finally {
      savingAssetRef.current = false;
      setSavingAsset(false);
    }
  };

  const handleDeleteBackgroundAsset = async (asset: BackgroundAsset) => {
    if (asset.isSystem) return;
    const ok = await confirmAction({
      title: t("stylesExtra.deleteAssetTitle", { name: asset.name }),
      description: t("stylesExtra.deleteAssetDesc"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteBackgroundAsset(asset.uuid);
      setBackgroundAssets(backgroundAssets.filter((a) => a.uuid !== asset.uuid));
      notifySuccess(
        t("stylesExtra.assetDeletedTitle"),
        t("stylesExtra.assetDeletedDesc", { name: asset.name })
      );
    } catch (err) {
      showErrorDialog(t("stylesExtra.assetDeleteError"), err);
    }
  };

  const openQuickThemeModal = (mode: "create" | "update" | "save_as") => {
    setQuickThemeMode(mode);
    if (mode === "update" && activeUserTheme) {
      setQuickThemeName(activeUserTheme.name);
    } else {
      setQuickThemeName("");
    }
  };

  const handleSubmitQuickTheme = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (savingQuickTheme || !quickThemeMode) return;
    const clean = quickThemeName.trim();
    if (!clean) return;
    const scopeModes = getAllowedBackgroundModesForScope(currentScope);
    const finalBgType = scopeModes.includes(currentStyle.backgroundType)
      ? currentStyle.backgroundType
      : "solid";
    const allowFrame = currentScope !== "stage";
    const storedPath = encodeCustomThemeMeta({
      scope: currentScope,
      mediaPath:
        finalBgType === "image" || finalBgType === "video"
          ? (currentStyle.backgroundPath ?? null)
          : null,
      gradientEndColor: currentStyle.gradientEndColor,
      gradientAngle: currentStyle.gradientAngle,
      frameEnabled: allowFrame && currentStyle.frameEnabled,
      framePath:
        allowFrame && currentStyle.frameEnabled
          ? currentStyle.framePath || BUILTIN_FRAMES[0].path
          : null,
      frameOpacity: currentStyle.frameOpacity,
      ...(currentScope === "screensaver"
        ? { screensaverOverlays: extractScreensaverOverlays(currentStyle) }
        : {}),
    });

    setSavingQuickTheme(true);
    try {
      const isUpdate = quickThemeMode === "update" && Boolean(activeUserTheme);
      const saved = await api.saveProjectorStyle({
        uuid: isUpdate && activeUserTheme ? activeUserTheme.uuid : undefined,
        name: clean,
        backgroundColor: currentStyle.backgroundColor,
        textColor: currentStyle.textColor,
        accentColor: currentStyle.accentColor,
        fontFamily: currentStyle.fontFamily || "Montserrat",
        songBaseFontSize: currentStyle.fontSize || 56,
        bibleBaseFontSize: currentStyle.fontSize || 46,
        bold: currentStyle.bold,
        shadowEnabled: currentStyle.shadowEnabled,
        shadowColor: currentStyle.shadowColor || "#000000",
        strokeEnabled: currentStyle.strokeEnabled,
        strokeColor: currentStyle.strokeColor || "#000000",
        strokeWidth: currentStyle.strokeWidth || 2,
        backgroundType: finalBgType,
        backgroundPath: storedPath,
        backgroundOverlayOpacity: currentStyle.backgroundOverlayOpacity,
        backgroundBlur: currentStyle.backgroundBlur,
      });
      setCustomStyles(
        [...customStyles.filter((s) => s.uuid !== saved.uuid), saved].sort((a, b) =>
          a.name.localeCompare(b.name, toIntlLocale(locale))
        )
      );
      setSelectedCustomThemeUuid(saved.uuid);
      setBaselineThemeSnapshot(currentThemeSnapshot);
      setQuickThemeMode(null);
      setQuickThemeName("");
      notifySuccess(
        isUpdate ? t("stylesExtra.themeUpdatedTitle") : t("stylesExtra.themeSavedTitle"),
        t("stylesExtra.themeSavedDesc", { name: saved.name })
      );
    } catch (err) {
      showErrorDialog(t("stylesExtra.saveThemeError"), err);
    } finally {
      setSavingQuickTheme(false);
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
      if (selectedCustomThemeUuid === style.uuid) {
        setSelectedCustomThemeUuid(null);
      }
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
          setSelectedCustomThemeUuid(null);
          const nextStyle = resolveModuleStyle(next, module, effectiveTarget);
          setBaselineThemeSnapshot(serializeThemeSnapshot(nextStyle, currentScope));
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

          {/* Primary Module Underline Tabs: Himnario / Biblia / Alertas / Salvapantallas */}
          <SidePaneTabBar
            fullWidth
            activeTab={module}
            onTabChange={setModule}
            tabs={MODULE_META.map((item) => {
              const Icon = item.icon;
              return {
                id: item.id,
                label: item.label,
                icon: <Icon className="h-3.5 w-3.5 shrink-0" />,
              };
            })}
          />

          <div className="flex-1 min-h-0 overflow-y-auto p-5 flex flex-col gap-4 [@media(max-height:840px)]:p-3 [@media(max-height:840px)]:gap-2.5">
            {/* Live 16:9 Stage / Projection Preview (keeps full 16:9 size and scrolls smoothly on short windows) */}
            <div className="my-auto py-1 w-full flex items-center justify-center shrink-0">
              <div className="w-full max-w-[660px] aspect-video rounded-2xl border border-border shadow-xl bg-black overflow-hidden isolate">
                <div className="w-full h-full rounded-[inherit] overflow-hidden [clip-path:inset(0_round_15px)] [transform:translateZ(0)]">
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
            <div className="flex items-center gap-1.5 shrink-0">
              <RoundIconButton
                size="sm"
                title={t("stylesExtra.manageAssetsTitle")}
                aria-label={t("stylesExtra.manageAssetsTitle")}
                onClick={() => {
                  setManageAssetFilter("all");
                  setManageAssetsOpen(true);
                }}
              >
                <ImageIcon className="h-3.5 w-3.5" />
              </RoundIconButton>
              <Button
                size="sm"
                variant="outlinePrimary"
                className="h-7 px-2.5 text-[11px]"
                onClick={() => void handleResetProfile()}
              >
                <RotateCcw className="h-3 w-3" /> {t("common.reset")}
              </Button>
            </div>
          </CardHeader>

          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 text-xs space-y-3">
            {/* TOP-LEVEL THEME SELECTOR (applies full preset across background, colors, typography & frame) */}
            <div className="space-y-1.5 rounded-xl border border-border/75 bg-muted/25 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-[11px] font-semibold flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span>{t("stylesExtra.themeLabel")}</span>
                </Label>
                <span className="text-[10px] text-muted-foreground truncate">
                  {THEME_SCOPE_META[currentScope].shortLabel}
                </span>
              </div>
              <Select value={activePresetId} onValueChange={handleSelectPreset}>
                <SelectTrigger className="h-8 w-full text-xs bg-background">
                  <SelectValue placeholder={t("stylesExtra.chooseThemeAnyPlaceholder")} />
                </SelectTrigger>
                <ThemePresetSelectContent
                  customThemes={allowedCustomThemes}
                  builtinThemes={allowedBuiltinThemes}
                />
              </Select>
            </div>

            <div className="px-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
              {t("stylesExtra.themeSettingsGroup")}
            </div>

            <Accordion type="multiple" defaultValue={[]}>
              {/* 1. FONDO (Tipo de fondo -> Imagen/Video si aplica -> Ajustes, Marco y Colores) */}
              <AccordionItem value="background">
                <AccordionTrigger>
                  <Palette className="h-3.5 w-3.5 text-primary" />
                  <span>
                    {isScreensaver
                      ? t("stylesExtra.screensaverBgSection")
                      : t("stylesExtra.bgOnlySection")}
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

                  {/* Step 2: Background Image / Video Selector (only in image or video mode) */}
                  {(currentStyle.backgroundType === "image" ||
                    currentStyle.backgroundType === "video") && (
                    <BackgroundMediaSelect
                      kind={currentStyle.backgroundType}
                      value={currentStyle.backgroundPath ?? ""}
                      userAssets={backgroundAssets.filter(
                        (a) => a.kind === currentStyle.backgroundType
                      )}
                      onChange={(path) =>
                        updateCurrentStyle(
                          { backgroundType: currentStyle.backgroundType, backgroundPath: path },
                          true
                        )
                      }
                    />
                  )}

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
                          <VideoTransitionSelect
                            value={currentStyle.backgroundVideoTransition ?? "crossfade"}
                            onChange={(val) =>
                              updateCurrentStyle({ backgroundVideoTransition: val }, true)
                            }
                          />
                        )}
                    </div>
                  )}

                  {/* Decorative PNG Frame (built-in presets only) */}
                  <DecorativeFrameControls
                    enabled={currentStyle.frameEnabled}
                    framePath={currentStyle.framePath}
                    opacity={currentStyle.frameOpacity}
                    onChange={updateCurrentStyle}
                  />

                  {/* Solid background color */}
                  {currentStyle.backgroundType === "solid" && (
                    <div className="pt-2 border-t border-border/60">
                      <label
                        className="rounded-xl border bg-background/70 px-3 py-2 flex items-center gap-2.5 cursor-pointer hover:border-primary/50 transition-colors"
                        title={t("stylesExtra.bgColorTooltip", {
                          color: currentStyle.backgroundColor.toUpperCase(),
                        })}
                      >
                        <RoundColorPicker
                          value={currentStyle.backgroundColor}
                          onChange={(val) => updateCurrentStyle({ backgroundColor: val })}
                          title={t("stylesExtra.bgColorLabel")}
                        />
                        <span className="text-xs font-medium">
                          {isScreensaver ? t("stylesExtra.solidColor") : t("stylesExtra.bgColorLabel")}
                        </span>
                      </label>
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

                      <div className="grid grid-cols-2 gap-2">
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

                  <div className="pt-3 mt-1 border-t border-border/60">
                    <div className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                      {t("stylesExtra.visorSettingsGroup")}
                    </div>
                  </div>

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

                        <ScreensaverLogoInfoBanner />
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                </>
              )}
            </Accordion>

            {isScreensaver && <ScreensaverLogoInfoBanner />}
          </div>

          {/* Sticky Card Footer: Theme Save / Update / Save As / Delete Actions */}
          <div className="p-3 pt-2 shrink-0 border-t border-border/60 bg-card/95 space-y-1.5">
            {activeUserTheme ? (
              <>
                <div className="text-[11px] text-muted-foreground truncate">
                  {t("stylesExtra.activeUserThemeLabel", { name: activeUserTheme.name })}
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    disabled={!hasUnsavedThemeChanges}
                    className="flex-1 min-w-0 h-8 text-xs"
                    onClick={() => openQuickThemeModal("update")}
                  >
                    <Save className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{t("stylesExtra.updateThemeBtn")}</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outlinePrimary"
                    disabled={!hasUnsavedThemeChanges}
                    className="flex-1 min-w-0 h-8 text-xs"
                    title={t("stylesExtra.saveAsNewThemeBtn")}
                    onClick={() => openQuickThemeModal("save_as")}
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{t("stylesExtra.saveAsNewThemeBtn")}</span>
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="destructive"
                    className="h-8 w-8 shrink-0"
                    title={t("stylesExtra.deleteThemeBtn")}
                    aria-label={t("stylesExtra.deleteThemeBtn")}
                    onClick={() => void handleDeleteCustomStyle(activeUserTheme)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                disabled={!hasUnsavedThemeChanges}
                className="w-full h-8 text-xs"
                onClick={() => openQuickThemeModal("create")}
              >
                <Save className="h-3.5 w-3.5" /> {t("stylesExtra.saveThemeBtn")}
              </Button>
            )}
          </div>
        </Card>
      </div>

      {/* MANAGE BACKGROUND IMAGES & VIDEOS MODAL */}
      <Dialog open={manageAssetsOpen} onOpenChange={setManageAssetsOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("stylesExtra.manageAssetsTitle")}</DialogTitle>
            <DialogDescription>{t("stylesExtra.manageAssetsDesc")}</DialogDescription>
          </DialogHeader>

          <div className="flex items-center gap-1 flex-wrap">
            {(["all", "image", "video"] as const).map((f) => {
              const active = manageAssetFilter === f;
              const label =
                f === "all"
                  ? t("common.all")
                  : f === "image"
                    ? t("stylesExtra.bgImage")
                    : t("stylesExtra.bgVideo");
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setManageAssetFilter(f)}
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

          <div className="space-y-2.5 max-h-[52vh] overflow-y-auto pr-1">
            {(() => {
              const filteredAssets =
                manageAssetFilter === "all"
                  ? backgroundAssets
                  : backgroundAssets.filter((a) => a.kind === manageAssetFilter);
              if (filteredAssets.length === 0) {
                return (
                  <div className="rounded-xl border border-dashed bg-muted/20 p-6 text-center space-y-2">
                    <p className="text-xs text-muted-foreground">
                      {t("stylesExtra.noUserAssets")}
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() =>
                        openCreateAssetDialog(
                          manageAssetFilter === "video" ? "video" : "image"
                        )
                      }
                    >
                      <Upload className="h-3.5 w-3.5" /> {t("stylesExtra.newAssetBtn")}
                    </Button>
                  </div>
                );
              }
              return filteredAssets.map((asset) => {
                const mediaUrl = resolveMediaAssetUrl(asset.filePath);
                const canApplyAsset = allowedBgModes.includes(asset.kind);
                return (
                  <div
                    key={asset.uuid}
                    className="rounded-xl border bg-background/70 px-3 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative h-10 w-[72px] rounded-lg border border-black/20 bg-slate-950 overflow-hidden shrink-0 flex items-center justify-center">
                        {mediaUrl && asset.kind === "image" && (
                          <img
                            src={mediaUrl}
                            alt={asset.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                        {mediaUrl && asset.kind === "video" && (
                          <video
                            src={mediaUrl}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold truncate">{asset.name}</span>
                          <Badge variant="secondary" className="text-[9.5px] px-1.5 py-0 gap-1">
                            {asset.kind === "video" ? (
                              <Film className="h-2.5 w-2.5" />
                            ) : (
                              <ImageIcon className="h-2.5 w-2.5" />
                            )}
                            {asset.kind === "video"
                              ? t("stylesExtra.bgVideo")
                              : t("stylesExtra.bgImage")}
                          </Badge>
                        </div>
                        <div className="text-[10px] text-muted-foreground truncate mt-0.5 font-mono">
                          {asset.relativePath}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2.5 text-[11px]"
                        disabled={!canApplyAsset}
                        title={
                          canApplyAsset
                            ? t("stylesExtra.applyToVisorTitle")
                            : t("stylesExtra.applyDisabledTitle")
                        }
                        onClick={() => {
                          handleSelectPreset(`asset:${asset.uuid}`);
                          setManageAssetsOpen(false);
                        }}
                      >
                        {t("stylesExtra.applyBtn")}
                      </Button>
                      {!asset.isSystem && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          title={t("common.delete")}
                          onClick={() => void handleDeleteBackgroundAsset(asset)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              });
            })()}
          </div>

          <DialogFooter className="justify-between sm:justify-between">
            <Button
              type="button"
              size="sm"
              variant="outlinePrimary"
              onClick={() =>
                openCreateAssetDialog(
                  manageAssetFilter === "video" ? "video" : "image"
                )
              }
            >
              <Upload className="h-3.5 w-3.5" /> {t("stylesExtra.newAssetBtn")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setManageAssetsOpen(false)}
            >
              {t("common.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* QUICK SAVE / UPDATE / SAVE AS THEME NAME MODAL */}
      <QuickThemeSaveDialog
        mode={quickThemeMode}
        scopeLabel={THEME_SCOPE_META[currentScope].label}
        name={quickThemeName}
        saving={savingQuickTheme}
        inputId="quick-theme-name"
        onNameChange={setQuickThemeName}
        onClose={() => {
          setQuickThemeMode(null);
          setQuickThemeName("");
        }}
        onSubmit={handleSubmitQuickTheme}
      />

      {/* NEW USER BACKGROUND IMAGE / VIDEO MODAL */}
      <Dialog
        open={assetDialogOpen}
        onOpenChange={(open) => {
          if (!open && !savingAsset) closeAssetDialog();
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("stylesExtra.newAssetModalTitle")}</DialogTitle>
            <DialogDescription>{t("stylesExtra.newAssetModalDesc")}</DialogDescription>
          </DialogHeader>

          <form className="space-y-3.5" onSubmit={handleSaveBackgroundAsset}>
            {/* Type switcher: Image | Video */}
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/[0.06] dark:bg-black/35 p-1 border border-border/60">
              {(["image", "video"] as const).map((k) => {
                const active = assetFormKind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      if (assetFormKind !== k) {
                        setAssetFormKind(k);
                        setAssetFormSourcePath(null);
                      }
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-xs font-semibold transition-all ${
                      active
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {k === "video" ? (
                      <Film className="h-3.5 w-3.5" />
                    ) : (
                      <ImageIcon className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {k === "video" ? t("stylesExtra.bgVideo") : t("stylesExtra.bgImage")}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="asset-bg-name">{t("stylesExtra.assetNameLabel")}</Label>
              <Input
                id="asset-bg-name"
                value={assetFormName}
                onChange={(e) => setAssetFormName(e.target.value)}
                placeholder={t("stylesExtra.assetNamePlaceholder")}
                required
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs">{t("stylesExtra.assetFileLabel")}</Label>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outlinePrimary"
                  onClick={() => void handlePickAssetFile(assetFormKind)}
                >
                  <FolderOpen className="h-3.5 w-3.5" />{" "}
                  {assetFormKind === "video"
                    ? t("stylesExtra.uploadNewVideo")
                    : t("stylesExtra.uploadNewImage")}
                </Button>
                {assetFormSourcePath && (
                  <span className="text-[11px] text-muted-foreground truncate flex-1 font-mono">
                    {assetFormSourcePath.split(/[\\/]/).pop()}
                  </span>
                )}
              </div>

              {assetFormSourcePath && (() => {
                const previewSrc = resolveMediaAssetUrl(assetFormSourcePath);
                if (!previewSrc) return null;
                return (
                  <div className="w-full aspect-video rounded-xl overflow-hidden border border-border bg-black">
                    {assetFormKind === "video" ? (
                      <video
                        key={previewSrc}
                        src={previewSrc}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        src={previewSrc}
                        alt={assetFormName || ""}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                );
              })()}
            </div>

            <p className="text-[10.5px] text-muted-foreground leading-snug">
              {t("stylesExtra.assetStorageHint")}
            </p>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={savingAsset}
                onClick={() => closeAssetDialog()}
              >
                {t("common.cancel")}
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={savingAsset || !assetFormName.trim() || !assetFormSourcePath}
              >
                <Save className="h-3.5 w-3.5" />{" "}
                {savingAsset ? t("common.saving") : t("common.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      </PageContainer>
    </div>
  );
};
