import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ExternalLink,
  Eye,
  Film,
  FolderOpen,
  Image as ImageIcon,
  LayoutGrid,
  Monitor,
  MoreVertical,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Tv,
  X,
} from "lucide-react";
import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
import { useT } from "@/i18n";
import { api } from "@/lib/tauriApi";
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
  decodeGradientPath,
  getAllowedBackgroundModes,
  getAllowedTargetsForModule,
  isImageAssetPath,
  isVideoAssetPath,
  resetModuleStyleInPreferences,
  resolveModuleStyle,
  styleMatchesBuiltinTheme,
  styleMatchesCustomPreset,
  type BackgroundMode,
  type VisorStyleConfig,
  type VisorTarget,
} from "@/lib/visorStyles";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { runWithLoading } from "@/stores/useLoadingStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Button, RoundIconButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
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
import type { ProjectorPreferences, ProjectorStylePreset } from "@/types/models";

const RoundColorPicker: React.FC<{
  value: string;
  onChange: (value: string) => void;
  size?: "sm" | "md";
  title?: string;
}> = ({ value, onChange, size = "md", title }) => (
  <span
    title={title ?? value}
    className={`relative inline-block rounded-full border border-black/20 dark:border-white/25 shadow-sm overflow-hidden shrink-0 cursor-pointer ${
      size === "sm" ? "h-4 w-4" : "h-5 w-5"
    }`}
    style={{ backgroundColor: value }}
  >
    <input
      type="color"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
    />
  </span>
);

export const VideoTransitionSelect: React.FC<{
  value: "crossfade" | "trim" | "cut";
  onChange: (value: "crossfade" | "trim" | "cut") => void;
}> = ({ value, onChange }) => {
  const { t } = useT();
  return (
    <Select
      value={value}
      onValueChange={(val) => onChange(val as "crossfade" | "trim" | "cut")}
    >
      <SelectTrigger className="h-8 w-full text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="crossfade" className="text-xs">
          {t("stylesExtra.videoTransitionCrossfade")}
        </SelectItem>
        <SelectItem value="trim" className="text-xs">
          {t("stylesExtra.videoTransitionTrim")}
        </SelectItem>
        <SelectItem value="cut" className="text-xs">
          {t("stylesExtra.videoTransitionCut")}
        </SelectItem>
      </SelectContent>
    </Select>
  );
};

export interface StyleTabActionsProps {
  context: "hymnal" | "bible" | "alerts";
  target: VisorTarget;
}

/**
 * Reusable header actions for the "Estilos" side-pane tab:
 * Reset current module × target style & open full Styles workspace.
 * Collapses into a single 3-dots menu on narrower viewports (< 1600px).
 */
export const StyleTabActions: React.FC<StyleTabActionsProps> = ({ context, target }) => {
  const { t } = useT();
  const { openStylesFor } = useAppStore();
  const { setPreferences } = useProjectionStore();

  const allowedTargets = useMemo(() => getAllowedTargetsForModule(context), [context]);
  const effectiveTarget: VisorTarget = allowedTargets.includes(target)
    ? target
    : (allowedTargets[0] ?? "internal");

  const moduleLabel =
    context === "hymnal"
      ? t("nav.hymnal")
      : context === "bible"
        ? t("nav.bible")
        : t("nav.alerts");

  const targetShortLabel =
    effectiveTarget === "internal"
      ? t("stylesExtra.targetInternalShort")
      : effectiveTarget === "projector"
        ? t("stylesExtra.targetExternalShort")
        : t("stylesExtra.targetStageShort");

  const handleResetTarget = async () => {
    const scopeLabel = `${moduleLabel} · ${targetShortLabel}`;
    const ok = await confirmAction({
      title: t("projectionControls.resetConfirmTitle", { module: scopeLabel }),
      description: t("projectionControls.resetConfirmDesc", { module: scopeLabel }),
      confirmLabel: t("common.reset"),
    });
    if (!ok) return;
    try {
      await runWithLoading(
        t("projectionControls.resettingLoading"),
        async () => {
          const latest = useProjectionStore.getState().preferences;
          const next = resetModuleStyleInPreferences(latest, context, effectiveTarget);
          setPreferences(next);
          await api.savePreferences(next, false);
        },
        scopeLabel
      );
      notifySuccess(
        t("projectionControls.resetSuccessTitle"),
        t("projectionControls.resetSuccessDesc", { module: scopeLabel })
      );
    } catch (err) {
      showErrorDialog(t("projectionControls.resetErrorTitle"), err);
    }
  };

  return (
    <>
      {/* Wide screens: show Reset + Open Styles Manager inline */}
      <div className="hidden min-[1600px]:flex items-center gap-1">
        <RoundIconButton
          size="sm"
          title={t("common.reset")}
          aria-label={t("common.reset")}
          onClick={() => void handleResetTarget()}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </RoundIconButton>
        <RoundIconButton
          size="sm"
          title={t("projectionControls.openStylesManager")}
          aria-label={t("projectionControls.openStylesManager")}
          onClick={() => openStylesFor(context, effectiveTarget)}
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </RoundIconButton>
      </div>

      {/* Compact right pane: collapse into single 3-dots menu */}
      <div className="min-[1600px]:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <RoundIconButton
              size="sm"
              title={t("nav.styles")}
              aria-label={t("nav.styles")}
            >
              <MoreVertical className="h-3.5 w-3.5" />
            </RoundIconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onSelect={() => void handleResetTarget()}>
              <RotateCcw className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{t("common.reset")}</span>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => openStylesFor(context, effectiveTarget)}>
              <ExternalLink className="h-3.5 w-3.5 text-primary" />
              <span>{t("projectionControls.openStylesManager")}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </>
  );
};

interface ProjectionStyleControlsProps {
  context: "hymnal" | "bible" | "alerts";
  target?: VisorTarget;
  onTargetChange?: (target: VisorTarget) => void;
  extraItems?: React.ReactNode;
}

export const ProjectionStyleControls: React.FC<ProjectionStyleControlsProps> = ({
  context,
  target: controlledTarget,
  onTargetChange,
  extraItems,
}) => {
  const { t } = useT();
  const {
    preferences,
    setPreferences,
    customStyles,
    loadCustomStyles,
    maxCharsPerLine,
    maxLinesPerSlide,
  } = useProjectionStore();

  const allowedTargets = useMemo(() => getAllowedTargetsForModule(context), [context]);
  const [uncontrolledTarget, setUncontrolledTarget] = useState<VisorTarget>("internal");
  const target = controlledTarget ?? uncontrolledTarget;
  const setTarget = onTargetChange ?? setUncontrolledTarget;
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!allowedTargets.includes(target)) {
      setTarget(allowedTargets[0] ?? "internal");
    }
  }, [allowedTargets, target]);

  const effectiveTarget: VisorTarget = allowedTargets.includes(target)
    ? target
    : (allowedTargets[0] ?? "internal");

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

  const TARGET_META = useMemo<
    Record<VisorTarget, { shortLabel: string; icon: React.FC<{ className?: string }> }>
  >(
    () => ({
      internal: { shortLabel: t("stylesExtra.targetInternalShort"), icon: LayoutGrid },
      projector: { shortLabel: t("stylesExtra.targetExternalShort"), icon: Monitor },
      stage: { shortLabel: t("stylesExtra.targetStageShort"), icon: Tv },
    }),
    [t]
  );

  const BG_MODE_META = useMemo<
    Record<BackgroundMode, { label: string; icon: React.FC<{ className?: string }> }>
  >(
    () => ({
      solid: { label: t("stylesExtra.bgSolid"), icon: LayoutGrid },
      gradient: { label: t("stylesExtra.bgGradient"), icon: Sparkles },
      image: { label: t("stylesExtra.bgImage"), icon: ImageIcon },
      video: { label: t("stylesExtra.bgVideo"), icon: Film },
    }),
    [t]
  );

  const allowedBgModes = useMemo(
    () => getAllowedBackgroundModes(context, effectiveTarget),
    [context, effectiveTarget]
  );

  const currentStyle = useMemo(
    () => resolveModuleStyle(preferences, context, effectiveTarget),
    [preferences, context, effectiveTarget]
  );

  const persistPrefs = (next: ProjectorPreferences, immediate = false) => {
    setPreferences(next);
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (immediate) {
      void api.savePreferences(next, false).catch((err) => {
        showErrorDialog(t("projectionControls.saveErrorTitle"), err);
      });
    } else {
      saveTimerRef.current = window.setTimeout(() => {
        const latest = useProjectionStore.getState().preferences;
        void api.savePreferences(latest, false).catch((err) => {
          showErrorDialog(t("projectionControls.saveErrorTitle"), err);
        });
      }, 220);
    }
  };

  const updateCurrentStyle = (patch: Partial<VisorStyleConfig>, immediate = false) => {
    const latest = useProjectionStore.getState().preferences;
    const next = applyModuleStyleToPreferences(latest, context, effectiveTarget, patch);
    persistPrefs(next, immediate);
  };

  const resolveBuiltinMediaLabel = (path: string): string => {
    const vid = BUILTIN_BACKGROUND_VIDEOS.find((v) => v.path === path);
    if (vid) return t(vid.labelKey);
    const img = BUILTIN_BACKGROUND_IMAGES.find((im) => im.path === path);
    if (img) return t(img.labelKey);
    return path.split(/[\\/]/).pop() ?? path;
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

  const allowedBuiltinThemes = useMemo(
    () => ALL_BUILTIN_THEMES.filter((preset) => allowedBgModes.includes(preset.backgroundType)),
    [allowedBgModes]
  );

  const allowedCustomThemes = useMemo(
    () => customStyles.filter((s) => allowedBgModes.includes(s.backgroundType)),
    [customStyles, allowedBgModes]
  );

  const matchedBuiltinPreset = allowedBuiltinThemes.find((p) =>
    styleMatchesBuiltinTheme(currentStyle, p)
  );

  const matchedCustomStyle = !matchedBuiltinPreset
    ? allowedCustomThemes.find((s) => styleMatchesCustomPreset(currentStyle, s))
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
        backgroundOverlayOpacity: preset.backgroundOverlayOpacity ?? 0.35,
        backgroundBlur: preset.backgroundBlur ?? 0,
        textColor: preset.textColor,
        accentColor: preset.accentColor,
      },
      true
    );
  };

  const activeMode = currentStyle.backgroundType;
  const modeBuiltins =
    activeMode === "solid"
      ? BUILTIN_STYLE_PRESETS
      : activeMode === "gradient"
        ? BUILTIN_GRADIENT_THEMES
        : activeMode === "image"
          ? BUILTIN_IMAGE_THEMES
          : BUILTIN_VIDEO_THEMES;
  const modeCustoms = allowedCustomThemes.filter((s) => s.backgroundType === activeMode);
  const modeLabelPlural =
    activeMode === "solid"
      ? t("stylesExtra.themesSolid")
      : activeMode === "gradient"
        ? t("stylesExtra.themesGradient")
        : activeMode === "image"
          ? t("stylesExtra.themesImage")
          : t("stylesExtra.themesVideo");

  return (
    <div className="space-y-3">
      {/* Full-width Target Selector (Visor Interno / Externo / Retorno) */}
      <div
        role="tablist"
        aria-label={t("nav.styles")}
        className="grid w-full rounded-lg border border-border/70 bg-background/80 p-0.5 gap-0.5"
        style={{ gridTemplateColumns: `repeat(${allowedTargets.length}, minmax(0, 1fr))` }}
      >
        {allowedTargets.map((tgt) => {
          const meta = TARGET_META[tgt];
          const Icon = meta.icon;
          const active = effectiveTarget === tgt;
          return (
            <button
              key={tgt}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTarget(tgt)}
              className={`min-w-0 inline-flex items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[10.5px] font-semibold transition-colors ${
                active
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3 w-3 shrink-0" />
              <span className="truncate">{meta.shortLabel}</span>
            </button>
          );
        })}
      </div>

      <Accordion type="multiple" defaultValue={["background"]}>
        {/* 1. BACKGROUND & THEMES */}
        <AccordionItem value="background">
          <AccordionTrigger>
            <Palette className="h-3.5 w-3.5 text-primary" />
            <span>{t("stylesExtra.bgAndThemesSection")}</span>
          </AccordionTrigger>
          <AccordionContent className="space-y-3">
            {/* Background Type Grid (compact sub-tabs, smaller than parent target tabs) */}
            <div className="grid grid-cols-2 w-full rounded-lg border border-border/70 bg-background/70 p-0.5 gap-0.5">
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
                        updateCurrentStyle({ backgroundType: mode, backgroundPath: null }, true);
                      }
                    }}
                    className={`min-w-0 inline-flex items-center justify-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-medium transition-colors ${
                      active
                        ? "bg-primary/15 text-primary font-semibold ring-1 ring-primary/30"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                    }`}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span className="truncate">{meta.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Theme Presets filtered to active background type */}
            <div className="space-y-1.5 pt-1 border-t border-border/60">
              <Label className="text-[11px]">
                {t("stylesExtra.themesOfType", { type: modeLabelPlural })}
              </Label>
              <Select value={activePresetId} onValueChange={handleSelectPreset}>
                <SelectTrigger className="h-8 w-full text-xs">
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
            </div>

            {/* Gradient fine-tuning */}
            {currentStyle.backgroundType === "gradient" && (
              <div className="space-y-2.5 pt-2 border-t border-border/60">
                <div className="grid grid-cols-2 gap-2">
                  <label className="rounded-xl border bg-background/70 px-2.5 py-1.5 flex items-center gap-2 cursor-pointer hover:border-primary/50">
                    <RoundColorPicker
                      value={currentStyle.backgroundColor}
                      onChange={(val) => updateCurrentStyle({ backgroundColor: val })}
                      title={t("stylesExtra.startColorTitle")}
                    />
                    <span className="text-[11px] font-medium truncate">
                      {t("stylesExtra.color1")}
                    </span>
                  </label>
                  <label className="rounded-xl border bg-background/70 px-2.5 py-1.5 flex items-center gap-2 cursor-pointer hover:border-primary/50">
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
                    <span className="font-mono tabular-nums">{currentStyle.gradientAngle}°</span>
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

            {/* Image / Video fine-tuning */}
            {(currentStyle.backgroundType === "image" ||
              currentStyle.backgroundType === "video") && (
              <div className="space-y-2.5 pt-2 border-t border-border/60">
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outlinePrimary"
                    className="h-7 text-[11px] shrink-0"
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

                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                      <span className="truncate">{t("stylesExtra.overlayDimming")}</span>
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
                      <span className="truncate">{t("stylesExtra.blur")}</span>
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
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/70 px-2.5 py-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium">
                        {t("stylesExtra.videoCrossfade")}
                      </div>
                      <p className="text-[10px] text-muted-foreground">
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

            {/* Colors (Fondo / Texto / Acento o Acordes) */}
            <div className="pt-2 border-t border-border/60 space-y-1.5">
              <Label className="text-[11px]">{t("stylesExtra.colorsLabel")}</Label>
              <div className="flex flex-wrap gap-1.5">
                {currentStyle.backgroundType === "solid" && (
                  <label
                    className="flex-1 min-w-[90px] rounded-xl border bg-background/70 px-2.5 py-1.5 flex items-center gap-1.5 cursor-pointer hover:border-primary/50 transition-colors"
                    title={t("stylesExtra.bgColorTooltip", {
                      color: currentStyle.backgroundColor.toUpperCase(),
                    })}
                  >
                    <RoundColorPicker
                      size="sm"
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
                  className="flex-1 min-w-[90px] rounded-xl border bg-background/70 px-2.5 py-1.5 flex items-center gap-1.5 cursor-pointer hover:border-primary/50 transition-colors"
                  title={t("stylesExtra.textColorTooltip", {
                    color: currentStyle.textColor.toUpperCase(),
                  })}
                >
                  <RoundColorPicker
                    size="sm"
                    value={currentStyle.textColor}
                    onChange={(val) => updateCurrentStyle({ textColor: val })}
                    title={t("stylesExtra.textColorLabel")}
                  />
                  <span className="text-[11px] font-medium truncate">
                    {t("stylesExtra.textColorLabel")}
                  </span>
                </label>
                <label
                  className="flex-1 min-w-[90px] rounded-xl border bg-background/70 px-2.5 py-1.5 flex items-center gap-1.5 cursor-pointer hover:border-primary/50 transition-colors"
                  title={t("stylesExtra.accentColorTooltip", {
                    label:
                      effectiveTarget === "stage"
                        ? t("stylesExtra.chordsLabel")
                        : t("stylesExtra.accentLabel"),
                    color: currentStyle.accentColor.toUpperCase(),
                  })}
                >
                  <RoundColorPicker
                    size="sm"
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
          </AccordionContent>
        </AccordionItem>

        {/* 2. TYPOGRAPHY */}
        <AccordionItem value="typography">
          <AccordionTrigger>
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            <span>{t("stylesExtra.typographySection")}</span>
          </AccordionTrigger>
          <AccordionContent className="space-y-2.5">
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
                min={effectiveTarget === "stage" ? 24 : context === "bible" ? 26 : 28}
                max={effectiveTarget === "stage" ? 96 : 160}
                step={1}
                value={[currentStyle.fontSize]}
                onValueChange={([val]) => updateCurrentStyle({ fontSize: val })}
              />
            </div>

            <div className="space-y-1.5">
              <div className="rounded-xl border bg-background/70 px-2.5 py-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium">{t("stylesExtra.boldLabel")}</span>
                <Switch
                  checked={currentStyle.bold}
                  onCheckedChange={(v) => updateCurrentStyle({ bold: v }, true)}
                />
              </div>

              <div className="rounded-xl border bg-background/70 px-2.5 py-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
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

              <div className="rounded-xl border bg-background/70 px-2.5 py-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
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
                  <span className="font-medium">{t("stylesExtra.strokeWidthLabel")}</span>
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

        {/* 3. LINE WRAPPING */}
        <AccordionItem value="wrapping">
          <AccordionTrigger>
            <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
            <span>{t("stylesExtra.wrappingSection")}</span>
          </AccordionTrigger>
          <AccordionContent className="space-y-2">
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
                onCheckedChange={(v) => updateCurrentStyle({ splitLongSlides: v }, true)}
              />
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* 4. VISOR ELEMENTS (scoped by module × target) */}
        <AccordionItem value="elements">
          <AccordionTrigger>
            <Eye className="h-3.5 w-3.5 text-primary" />
            <span>{t("stylesExtra.elementsSection")}</span>
          </AccordionTrigger>
          <AccordionContent className="space-y-1.5">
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
                    className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-start gap-2 cursor-pointer hover:border-primary/40 transition-colors"
                  >
                    <Checkbox
                      checked={currentStyle[item.key]}
                      onCheckedChange={(checked) =>
                        updateCurrentStyle({ [item.key]: Boolean(checked) }, true)
                      }
                      className="mt-0.5"
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium leading-tight">{item.label}</div>
                      <div className="text-[10px] text-muted-foreground leading-snug mt-0.5">
                        {item.desc}
                      </div>
                    </div>
                  </label>
                ))}
              </>
            ) : context === "bible" ? (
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
                      className={`rounded-xl border bg-background/70 px-2.5 py-2 flex items-start gap-2 cursor-pointer hover:border-primary/40 transition-colors ${
                        "onlyWhenSubtitleOn" in item && item.onlyWhenSubtitleOn
                          ? "ml-3 border-dashed"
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
                        <div className="text-[11px] font-medium leading-tight">{item.label}</div>
                        <div className="text-[10px] text-muted-foreground leading-snug mt-0.5">
                          {item.desc}
                        </div>
                      </div>
                    </label>
                  ))}
              </>
            ) : context === "alerts" ? (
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
                    className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-start gap-2 cursor-pointer hover:border-primary/40 transition-colors"
                  >
                    <Checkbox
                      checked={currentStyle[item.key]}
                      onCheckedChange={(checked) =>
                        updateCurrentStyle({ [item.key]: Boolean(checked) }, true)
                      }
                      className="mt-0.5"
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium leading-tight">{item.label}</div>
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
                    className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-start gap-2 cursor-pointer hover:border-primary/40 transition-colors"
                  >
                    <Checkbox
                      checked={currentStyle[item.key]}
                      onCheckedChange={(checked) =>
                        updateCurrentStyle({ [item.key]: Boolean(checked) }, true)
                      }
                      className="mt-0.5"
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium leading-tight">{item.label}</div>
                      <div className="text-[10px] text-muted-foreground leading-snug mt-0.5">
                        {item.desc}
                      </div>
                    </div>
                  </label>
                ))}
              </>
            )}

            {effectiveTarget === "projector" && (
              <label className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-start gap-2 cursor-pointer hover:border-primary/40 transition-colors">
                <Checkbox
                  checked={currentStyle.showSlideProgressBar}
                  onCheckedChange={(checked) =>
                    updateCurrentStyle({ showSlideProgressBar: Boolean(checked) }, true)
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

            {effectiveTarget === "projector" && context === "hymnal" && (
              <label className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-start gap-2 cursor-pointer hover:border-primary/40 transition-colors">
                <Checkbox
                  checked={currentStyle.showAutoplayCountdown}
                  onCheckedChange={(checked) =>
                    updateCurrentStyle({ showAutoplayCountdown: Boolean(checked) }, true)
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
          </AccordionContent>
        </AccordionItem>

        {extraItems}
      </Accordion>
    </div>
  );
};
