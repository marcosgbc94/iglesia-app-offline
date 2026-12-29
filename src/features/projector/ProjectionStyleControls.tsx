import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CopyPlus,
  ExternalLink,
  Eye,
  Film,
  Image as ImageIcon,
  Info,
  LayoutGrid,
  Monitor,
  MoreVertical,
  Palette,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Tv,
} from "lucide-react";
import { toIntlLocale, useT } from "@/i18n";
import { api } from "@/lib/tauriApi";
import {
  ALL_BUILTIN_THEMES,
  BUILTIN_BACKGROUND_IMAGES,
  BUILTIN_BACKGROUND_VIDEOS,
  BUILTIN_FRAMES,
  PROJECTION_FONTS,
  applyModuleStyleToPreferences,
  buildPatchFromCustomTheme,
  decodeCustomThemeMeta,
  encodeCustomThemeMeta,
  getAllowedBackgroundModes,
  getAllowedBackgroundModesForScope,
  getAllowedTargetsForModule,
  getThemeScopeForProfile,
  isImageAssetPath,
  isVideoAssetPath,
  resetModuleStyleInPreferences,
  resolveMediaAssetUrl,
  resolveModuleStyle,
  serializeThemeSnapshot,
  styleMatchesBuiltinTheme,
  styleMatchesCustomPreset,
  type BackgroundMode,
  type BuiltinStylePreset,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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
import type { BackgroundAsset, ProjectorPreferences, ProjectorStylePreset } from "@/types/models";

export const RoundColorPicker: React.FC<{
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
      aria-label={title ?? value}
    />
  </span>
);

export const BackgroundMediaSelect: React.FC<{
  kind: "image" | "video";
  value: string;
  userAssets: BackgroundAsset[];
  onChange: (path: string) => void;
}> = React.memo(({ kind, value, userAssets, onChange }) => {
  const { t } = useT();
  const isVideo = kind === "video";
  const builtinList = isVideo ? BUILTIN_BACKGROUND_VIDEOS : BUILTIN_BACKGROUND_IMAGES;
  const label = isVideo
    ? t("stylesExtra.bgVideoSelectLabel")
    : t("stylesExtra.bgImageSelectLabel");

  return (
    <div className="space-y-1.5 pt-1 border-t border-border/60">
      <Label className="text-[11px]">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-8 w-full text-xs">
          <SelectValue placeholder={label} />
        </SelectTrigger>
        <SelectContent>
          {userAssets.length > 0 && (
            <>
              <SelectGroup>
                <SelectLabel className="text-[10px]">
                  {isVideo ? t("stylesExtra.myVideosGroup") : t("stylesExtra.myImagesGroup")}
                </SelectLabel>
                {userAssets.map((asset) => (
                  <SelectItem key={asset.uuid} value={asset.filePath} className="text-xs">
                    <span className="inline-flex items-center gap-2">
                      {isVideo ? (
                        <Film className="h-3 w-3 text-emerald-500 shrink-0" />
                      ) : (
                        <ImageIcon className="h-3 w-3 text-emerald-500 shrink-0" />
                      )}
                      <span>{asset.name}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectGroup>
              <SelectSeparator />
            </>
          )}
          <SelectGroup>
            <SelectLabel className="text-[10px]">
              {isVideo
                ? t("stylesExtra.builtinVideosGroup")
                : t("stylesExtra.builtinImagesGroup")}
            </SelectLabel>
            {builtinList.map((item) => (
              <SelectItem key={item.id} value={item.path} className="text-xs">
                <span className="inline-flex items-center gap-2">
                  {isVideo ? (
                    <Film className="h-3 w-3 text-muted-foreground shrink-0" />
                  ) : (
                    <ImageIcon className="h-3 w-3 text-muted-foreground shrink-0" />
                  )}
                  <span>{t(item.labelKey)}</span>
                </span>
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
});
BackgroundMediaSelect.displayName = "BackgroundMediaSelect";

export const ScreensaverLogoInfoBanner: React.FC = React.memo(() => {
  const { t } = useT();
  const screensaverLogo = useProjectionStore((s) => s.screensaverLogo);
  const activeUser = useAppStore((s) => s.activeUser);
  const openSettingsSection = useAppStore((s) => s.openSettingsSection);
  const isAdmin = activeUser?.role === "Administrator";

  if (!screensaverLogo?.dataUrl) return null;

  return (
    <div className="rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 flex items-start gap-2 text-[10.5px] leading-snug">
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
          <strong className="text-foreground">{t("stylesExtra.logoPosInfoLink")}</strong>
        )}
        .
      </div>
    </div>
  );
});
ScreensaverLogoInfoBanner.displayName = "ScreensaverLogoInfoBanner";

export const QuickThemeSaveDialog: React.FC<{
  mode: "create" | "update" | "save_as" | null;
  scopeLabel: string;
  name: string;
  saving: boolean;
  inputId: string;
  onNameChange: (val: string) => void;
  onClose: () => void;
  onSubmit: (e?: React.FormEvent) => void;
}> = ({ mode, scopeLabel, name, saving, inputId, onNameChange, onClose, onSubmit }) => {
  const { t } = useT();
  return (
    <Dialog
      open={mode !== null}
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {mode === "update"
              ? t("stylesExtra.updateThemeBtn")
              : mode === "save_as"
                ? t("stylesExtra.saveAsNewThemeBtn")
                : t("stylesExtra.saveThemeBtn")}
          </DialogTitle>
          <DialogDescription>
            {t("stylesExtra.quickThemeModalDesc", { scope: scopeLabel })}
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={onSubmit}>
          <div className="space-y-1.5">
            <Label htmlFor={inputId}>{t("stylesExtra.themeNameLabel")}</Label>
            <Input
              id={inputId}
              leftIcon={<Palette />}
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder={t("stylesExtra.themeNamePlaceholder")}
              required
              autoFocus
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" size="sm" disabled={saving} onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" size="sm" disabled={saving || !name.trim()}>
              <Save className="h-3.5 w-3.5" />{" "}
              {saving
                ? t("common.saving")
                : mode === "update"
                  ? t("stylesExtra.updateThemeBtn")
                  : t("stylesExtra.saveThemeBtn")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export const ThemePresetSelectContent: React.FC<{
  customThemes: ProjectorStylePreset[];
  builtinThemes: BuiltinStylePreset[];
}> = ({ customThemes, builtinThemes }) => {
  const { t } = useT();
  const modeGroups: { mode: BackgroundMode; label: string; items: BuiltinStylePreset[] }[] = (
    [
      { mode: "solid" as const, typeKey: "stylesExtra.themesSolid" as const },
      { mode: "gradient" as const, typeKey: "stylesExtra.themesGradient" as const },
      { mode: "image" as const, typeKey: "stylesExtra.themesImage" as const },
      { mode: "video" as const, typeKey: "stylesExtra.themesVideo" as const },
    ] as const
  )
    .map(({ mode, typeKey }) => ({
      mode,
      label: t("stylesExtra.themesOfType", { type: t(typeKey) }),
      items: builtinThemes.filter((p) => p.backgroundType === mode),
    }))
    .filter((g) => g.items.length > 0);

  return (
    <SelectContent>
      {customThemes.length > 0 && (
        <>
          <SelectGroup>
            <SelectLabel className="text-[10px]">{t("stylesExtra.myThemesGroup")}</SelectLabel>
            {customThemes.map((style) => {
              const meta = decodeCustomThemeMeta(style);
              const grad = style.backgroundType === "gradient" ? meta : null;
              return (
                <SelectItem key={style.uuid} value={`custom:${style.uuid}`} className="text-xs">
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
          {modeGroups.length > 0 && <SelectSeparator />}
        </>
      )}
      {modeGroups.map((group, idx) => (
        <React.Fragment key={group.mode}>
          {idx > 0 && <SelectSeparator />}
          <SelectGroup>
            <SelectLabel className="text-[10px]">{group.label}</SelectLabel>
            {group.items.map((preset) => (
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
        </React.Fragment>
      ))}
    </SelectContent>
  );
};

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

interface DecorativeFrameControlsProps {
  enabled: boolean;
  framePath: string | null;
  opacity: number;
  onChange: (patch: Partial<VisorStyleConfig>, immediate?: boolean) => void;
}

export const DecorativeFrameControls: React.FC<DecorativeFrameControlsProps> = ({
  enabled,
  framePath,
  opacity,
  onChange,
}) => {
  const { t } = useT();
  const activePath = framePath || BUILTIN_FRAMES[0].path;

  return (
    <div className="pt-2 border-t border-border/60 space-y-2">
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-background/70 px-2.5 py-2">
        <div className="min-w-0">
          <div className="text-[11px] font-medium">{t("stylesExtra.frameToggleTitle")}</div>
          <p className="text-[10px] text-muted-foreground leading-snug">
            {t("stylesExtra.frameToggleDesc")}
          </p>
        </div>
        <Switch
          checked={enabled}
          onCheckedChange={(checked) =>
            onChange(
              {
                frameEnabled: checked,
                framePath: activePath,
              },
              true
            )
          }
        />
      </div>

      {enabled && (
        <div className="space-y-2">
          <Label className="text-[10.5px] text-muted-foreground">
            {t("stylesExtra.framePresetLabel")}
          </Label>
          <div className="grid grid-cols-3 gap-1.5">
            {BUILTIN_FRAMES.map((frame) => {
              const selected = activePath === frame.path;
              const thumbSrc = resolveMediaAssetUrl(frame.path);
              return (
                <button
                  key={frame.id}
                  type="button"
                  onClick={() => onChange({ framePath: frame.path, frameEnabled: true }, true)}
                  className={`group rounded-xl border p-1.5 text-left transition-all cursor-pointer flex flex-col gap-1 ${
                    selected
                      ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                      : "border-border/70 bg-background/60 hover:border-primary/50"
                  }`}
                >
                  <div className="relative w-full aspect-video rounded-md overflow-hidden bg-slate-950">
                    {thumbSrc && (
                      <img
                        src={thumbSrc}
                        alt={t(frame.labelKey)}
                        decoding="async"
                        className="w-full h-full object-fill"
                      />
                    )}
                  </div>
                  <span className="text-[10px] font-medium truncate text-foreground/90 w-full text-center">
                    {t(frame.labelKey)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
              <span>{t("stylesExtra.frameOpacityLabel")}</span>
              <span className="font-mono tabular-nums">{Math.round(opacity * 100)}%</span>
            </div>
            <Slider
              min={10}
              max={100}
              step={5}
              value={[Math.round(opacity * 100)]}
              onValueChange={([val]) => onChange({ frameOpacity: val / 100 })}
            />
          </div>
        </div>
      )}
    </div>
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
  const { t, locale } = useT();
  const {
    preferences,
    setPreferences,
    customStyles,
    loadCustomStyles,
    setCustomStyles,
    backgroundAssets,
    loadBackgroundAssets,
    maxCharsPerLine,
    maxLinesPerSlide,
  } = useProjectionStore();

  const allowedTargets = useMemo(() => getAllowedTargetsForModule(context), [context]);
  const [uncontrolledTarget, setUncontrolledTarget] = useState<VisorTarget>("internal");
  const target = controlledTarget ?? uncontrolledTarget;
  const setTarget = onTargetChange ?? setUncontrolledTarget;
  const [selectedCustomThemeUuid, setSelectedCustomThemeUuid] = useState<string | null>(null);
  const [baselineThemeSnapshot, setBaselineThemeSnapshot] = useState<string | null>(null);
  const [quickThemeMode, setQuickThemeMode] = useState<"create" | "update" | "save_as" | null>(
    null
  );
  const [quickThemeName, setQuickThemeName] = useState("");
  const [savingQuickTheme, setSavingQuickTheme] = useState(false);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedCustomThemeUuid(null);
    setBaselineThemeSnapshot(null);
  }, [context, target]);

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

  const currentScope = useMemo(
    () => getThemeScopeForProfile(context, effectiveTarget),
    [context, effectiveTarget]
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
    const next = applyModuleStyleToPreferences(latest, context, effectiveTarget, patch);
    if (resetBaseline) {
      const nextStyle = resolveModuleStyle(next, context, effectiveTarget);
      setBaselineThemeSnapshot(serializeThemeSnapshot(nextStyle, currentScope));
    }
    persistPrefs(next, immediate);
  };

  const allowedBuiltinThemes = useMemo(
    () => ALL_BUILTIN_THEMES.filter((preset) => allowedBgModes.includes(preset.backgroundType)),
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
    const matchOpts = { ignoreFrame: effectiveTarget === "stage" };
    if (selectedCustomThemeUuid) {
      const explicit = allowedCustomThemes.find((s) => s.uuid === selectedCustomThemeUuid);
      if (explicit && styleMatchesCustomPreset(currentStyle, explicit, matchOpts)) {
        return explicit;
      }
    }
    return allowedCustomThemes.find((s) => styleMatchesCustomPreset(currentStyle, s, matchOpts));
  }, [allowedCustomThemes, selectedCustomThemeUuid, currentStyle, effectiveTarget]);

  const matchedBuiltinPreset = !matchedCustomStyle
    ? allowedBuiltinThemes.find((p) => styleMatchesBuiltinTheme(currentStyle, p))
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

  const scopeLabel =
    currentScope === "projector"
      ? t("stylesExtra.scopeProjectorLabel")
      : currentScope === "internal"
        ? t("stylesExtra.scopeInternalLabel")
        : currentScope === "stage"
          ? t("stylesExtra.scopeStageLabel")
          : t("stylesExtra.scopeScreensaverLabel");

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
        backgroundOverlayOpacity: preset.backgroundOverlayOpacity ?? 0.35,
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

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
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

      {/* TOP-LEVEL THEME SELECTOR (outside accordions) */}
      <div className="space-y-1.5 rounded-xl border border-border/75 bg-muted/25 p-2.5">
        <Label className="text-[11px] font-semibold flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
          <span>{t("stylesExtra.themeLabel")}</span>
        </Label>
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

      <Accordion type="multiple" defaultValue={["background"]}>
        {/* 1. BACKGROUND */}
        <AccordionItem value="background">
          <AccordionTrigger>
            <Palette className="h-3.5 w-3.5 text-primary" />
            <span>{t("stylesExtra.bgOnlySection")}</span>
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

            {/* Background Image / Video Selector (only in image or video mode) */}
            {(currentStyle.backgroundType === "image" ||
              currentStyle.backgroundType === "video") && (
              <BackgroundMediaSelect
                kind={currentStyle.backgroundType}
                value={currentStyle.backgroundPath ?? ""}
                userAssets={backgroundAssets.filter((a) => a.kind === currentStyle.backgroundType)}
                onChange={(path) =>
                  updateCurrentStyle(
                    { backgroundType: currentStyle.backgroundType, backgroundPath: path },
                    true
                  )
                }
              />
            )}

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

            {/* Image / Video fine-tuning (select from existing themes only; no uploads here) */}
            {(currentStyle.backgroundType === "image" ||
              currentStyle.backgroundType === "video") && (
              <div className="space-y-2.5 pt-2 border-t border-border/60">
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
                  className="rounded-xl border bg-background/70 px-2.5 py-1.5 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors"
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
              </div>
            )}
          </AccordionContent>
        </AccordionItem>

        {/* 2. TYPOGRAPHY & EFFECTS */}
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

            <div className="grid grid-cols-2 gap-1.5">
              <label
                className="rounded-xl border bg-background/70 px-2.5 py-1.5 flex items-center gap-1.5 cursor-pointer hover:border-primary/50 transition-colors"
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
                className="rounded-xl border bg-background/70 px-2.5 py-1.5 flex items-center gap-1.5 cursor-pointer hover:border-primary/50 transition-colors"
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

        <div className="pt-3 mt-1 border-t border-border/60">
          <div className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
            {t("stylesExtra.visorSettingsGroup")}
          </div>
        </div>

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

            <ScreensaverLogoInfoBanner />
          </AccordionContent>
        </AccordionItem>

        {extraItems}
      </Accordion>
      </div>

      {/* Pinned Footer matching the Project button height & alignment */}
      <div className="p-3 pt-2 shrink-0 border-t border-border/60 space-y-1.5">
        {activeUserTheme ? (
          <>
            <div className="text-[10.5px] text-muted-foreground truncate">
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
                size="icon"
                variant="outlinePrimary"
                disabled={!hasUnsavedThemeChanges}
                className="h-8 w-8 shrink-0"
                title={t("stylesExtra.saveAsNewThemeBtn")}
                aria-label={t("stylesExtra.saveAsNewThemeBtn")}
                onClick={() => openQuickThemeModal("save_as")}
              >
                <CopyPlus className="h-3.5 w-3.5" />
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

      {/* Quick Save / Update / Save As Theme Name Modal */}
      <QuickThemeSaveDialog
        mode={quickThemeMode}
        scopeLabel={scopeLabel}
        name={quickThemeName}
        saving={savingQuickTheme}
        inputId="module-quick-theme-name"
        onNameChange={setQuickThemeName}
        onClose={() => {
          setQuickThemeMode(null);
          setQuickThemeName("");
        }}
        onSubmit={handleSubmitQuickTheme}
      />
    </div>
  );
};
