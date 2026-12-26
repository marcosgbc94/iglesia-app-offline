import React, { useEffect, useMemo, useRef } from "react";
import { ExternalLink, Palette, RotateCcw } from "lucide-react";
import { useT } from "@/i18n";
import { api } from "@/lib/tauriApi";
import {
  BUILTIN_GRADIENT_THEMES,
  BUILTIN_STYLE_PRESETS,
  applyModuleStyleToPreferences,
  decodeGradientPath,
  resetModuleStyleInPreferences,
  resolveModuleStyle,
  styleMatchesBuiltinTheme,
  styleMatchesCustomPreset,
  type VisorStyleConfig,
} from "@/lib/visorStyles";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { confirmAction } from "@/stores/useConfirmStore";
import { runWithLoading } from "@/stores/useLoadingStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { Button } from "@/components/ui/button";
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
import type { ProjectorPreferences } from "@/types/models";

interface ProjectionStyleControlsProps {
  context: "hymnal" | "bible" | "alerts";
  extraItems?: React.ReactNode;
}

export const ProjectionStyleControls: React.FC<ProjectionStyleControlsProps> = ({
  context,
  extraItems,
}) => {
  const { t } = useT();
  const { openStylesFor } = useAppStore();
  const {
    preferences,
    setPreferences,
    customStyles,
    loadCustomStyles,
    maxCharsPerLine,
    maxLinesPerSlide,
  } = useProjectionStore();
  const saveTimerRef = useRef<number | null>(null);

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

  const internalStyle = useMemo(
    () => resolveModuleStyle(preferences, context, "internal"),
    [preferences, context]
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

  const updateInternalStyle = (patch: Partial<VisorStyleConfig>, immediate = false) => {
    const latest = useProjectionStore.getState().preferences;
    const next = applyModuleStyleToPreferences(latest, context, "internal", patch);
    persistPrefs(next, immediate);
  };

  const handleResetInternal = async () => {
    const label =
      context === "hymnal"
        ? t("nav.hymnal")
        : context === "bible"
          ? t("nav.bible")
          : t("nav.alerts");
    const ok = await confirmAction({
      title: t("projectionControls.resetConfirmTitle", { module: label }),
      description: t("projectionControls.resetConfirmDesc", { module: label }),
      confirmLabel: t("common.reset"),
    });
    if (!ok) return;
    try {
      await runWithLoading(
        t("projectionControls.resettingLoading"),
        async () => {
          if (saveTimerRef.current) {
            window.clearTimeout(saveTimerRef.current);
            saveTimerRef.current = null;
          }
          const latest = useProjectionStore.getState().preferences;
          const next = resetModuleStyleInPreferences(latest, context, "internal");
          setPreferences(next);
          await api.savePreferences(next, false);
        },
        label
      );
      notifySuccess(
        t("projectionControls.resetSuccessTitle"),
        t("projectionControls.resetSuccessDesc", { module: label })
      );
    } catch (err) {
      showErrorDialog(t("projectionControls.resetErrorTitle"), err);
    }
  };

  const allowedInternalBuiltinThemes = useMemo(
    () => [...BUILTIN_STYLE_PRESETS, ...BUILTIN_GRADIENT_THEMES],
    []
  );

  const allowedCustomThemes = useMemo(
    () =>
      customStyles.filter(
        (s) => s.backgroundType === "solid" || s.backgroundType === "gradient"
      ),
    [customStyles]
  );

  const matchedBuiltinPreset = allowedInternalBuiltinThemes.find((p) =>
    styleMatchesBuiltinTheme(internalStyle, p)
  );

  const matchedCustomStyle = !matchedBuiltinPreset
    ? allowedCustomThemes.find((s) => styleMatchesCustomPreset(internalStyle, s))
    : undefined;

  const activePresetId = matchedBuiltinPreset
    ? matchedBuiltinPreset.id
    : matchedCustomStyle
      ? `custom:${matchedCustomStyle.uuid}`
      : "custom";

  const handleSelectPreset = (presetId: string) => {
    if (presetId === "custom") return;
    if (presetId.startsWith("custom:")) {
      const uuid = presetId.slice(7);
      const saved = allowedCustomThemes.find((s) => s.uuid === uuid);
      if (!saved) return;
      if (saved.backgroundType === "gradient") {
        const { gradientEndColor, gradientAngle } = decodeGradientPath(saved.backgroundPath);
        updateInternalStyle(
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
      } else {
        updateInternalStyle(
          {
            backgroundType: "solid",
            backgroundPath: null,
            backgroundColor: saved.backgroundColor,
            textColor: saved.textColor,
            accentColor: saved.accentColor,
          },
          true
        );
      }
      return;
    }

    const preset = allowedInternalBuiltinThemes.find((p) => p.id === presetId);
    if (!preset) return;
    updateInternalStyle(
      {
        backgroundType: preset.backgroundType,
        backgroundPath: null,
        backgroundColor: preset.backgroundColor,
        gradientEndColor: preset.gradientEndColor,
        gradientAngle: preset.gradientAngle,
        textColor: preset.textColor,
        accentColor: preset.accentColor,
      },
      true
    );
  };

  return (
    <Accordion type="multiple" defaultValue={[]}>
      <AccordionItem value="quick_style">
        <AccordionTrigger>
          <Palette className="h-3.5 w-3.5 text-primary" />
          <span>{t("projectionControls.quickSettings")}</span>
        </AccordionTrigger>

        <AccordionContent className="space-y-3">
          {/* Row 1: Theme Selector + Link to Styles + Reset */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <Select value={activePresetId} onValueChange={handleSelectPreset}>
              <SelectTrigger className="h-7 w-[160px] text-[11px] px-2.5">
                <SelectValue placeholder={t("projectionControls.colorThemePlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {activePresetId === "custom" && (
                  <>
                    <SelectItem value="custom" className="text-xs font-medium">
                      {t("projectionControls.customTheme")}
                    </SelectItem>
                    <SelectSeparator />
                  </>
                )}
                <SelectGroup>
                  <SelectLabel className="text-[10px]">
                    {t("projectionControls.solidsGroup")}
                  </SelectLabel>
                  {BUILTIN_STYLE_PRESETS.map((preset) => (
                    <SelectItem key={preset.id} value={preset.id} className="text-xs">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                          style={{ backgroundColor: preset.backgroundColor }}
                        />
                        <span>{t(preset.labelKey)}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectGroup>
                <SelectSeparator />
                <SelectGroup>
                  <SelectLabel className="text-[10px]">
                    {t("projectionControls.gradientsGroup")}
                  </SelectLabel>
                  {BUILTIN_GRADIENT_THEMES.map((preset) => (
                    <SelectItem key={preset.id} value={preset.id} className="text-xs">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                          style={{
                            backgroundImage: `linear-gradient(${preset.gradientAngle}deg, ${preset.backgroundColor}, ${preset.gradientEndColor})`,
                          }}
                        />
                        <span>{t(preset.labelKey)}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectGroup>
                {allowedCustomThemes.length > 0 && (
                  <>
                    <SelectSeparator />
                    <SelectGroup>
                      <SelectLabel className="text-[10px]">
                        {t("projectionControls.myThemesGroup")}
                      </SelectLabel>
                      {allowedCustomThemes.map((style) => {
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

            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
                title={t("projectionControls.openStylesManager")}
                onClick={() => openStylesFor(context, "internal")}
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>

              <Button
                size="sm"
                variant="outlinePrimary"
                className="h-7 px-2.5 text-[11px] shrink-0"
                onClick={() => void handleResetInternal()}
              >
                <RotateCcw className="h-3 w-3" /> {t("common.reset")}
              </Button>
            </div>
          </div>

          {/* Font Size */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <Label className="text-[11px]">{t("projectionControls.fontSize")}</Label>
              <span className="font-mono text-primary font-semibold tabular-nums">
                {internalStyle.fontSize}px
              </span>
            </div>
            <Slider
              min={context === "hymnal" ? 28 : 26}
              max={context === "hymnal" ? 88 : 78}
              step={1}
              value={[internalStyle.fontSize]}
              onValueChange={([val]) => updateInternalStyle({ fontSize: val })}
            />
          </div>

          {/* Line Fit + Enforce Max Chars + Split Long Slides */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div
              className="rounded-xl border bg-background/70 px-2.5 py-1.5 flex items-center justify-between gap-2 h-8"
              title={t("projectionControls.wordWrapTooltip")}
            >
              <span className="text-[11px] font-medium truncate">
                {t("projectionControls.wordWrap")}
              </span>
              <Switch
                checked={internalStyle.wordWrap}
                onCheckedChange={(v) => updateInternalStyle({ wordWrap: v }, true)}
              />
            </div>

            <div
              className="rounded-xl border bg-background/70 px-2.5 py-1.5 flex items-center justify-between gap-2 h-8"
              title={t("projectionControls.maxCharsTooltip", { max: maxCharsPerLine })}
            >
              <span className="text-[11px] font-medium truncate">
                {t("projectionControls.maxCharsLabel", { max: maxCharsPerLine })}
              </span>
              <Switch
                checked={internalStyle.enforceMaxCharsPerLine}
                onCheckedChange={(v) => updateInternalStyle({ enforceMaxCharsPerLine: v }, true)}
              />
            </div>

            <div
              className="rounded-xl border bg-background/70 px-2.5 py-1.5 flex items-center justify-between gap-2 h-8"
              title={t("projectionControls.splitSlidesTooltip", { max: maxLinesPerSlide })}
            >
              <span className="text-[11px] font-medium truncate">
                {t("projectionControls.splitSlidesLabel", { max: maxLinesPerSlide })}
              </span>
              <Switch
                checked={internalStyle.splitLongSlides}
                onCheckedChange={(v) => updateInternalStyle({ splitLongSlides: v }, true)}
              />
            </div>
          </div>
        </AccordionContent>
      </AccordionItem>

      {extraItems}
    </Accordion>
  );
};
