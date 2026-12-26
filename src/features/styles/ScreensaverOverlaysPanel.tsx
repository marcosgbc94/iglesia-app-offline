import React, { useState } from "react";
import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
import { useT } from "@/i18n";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  FolderOpen,
  Image as ImageIcon,
  RotateCcw,
  Type,
  X,
} from "lucide-react";
import {
  PROJECTION_FONTS,
  type VisorStyleConfig,
} from "@/lib/visorStyles";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";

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

type SubTab = "text" | "style" | "position";

interface PositionPreset {
  id: string;
  x: number;
  y: number;
}

const TITLE_POS_PRESETS: PositionPreset[] = [
  { id: "top", x: 50, y: 15 },
  { id: "center", x: 50, y: 50 },
  { id: "bottom", x: 50, y: 85 },
  { id: "top-left", x: 10, y: 12 },
  { id: "top-right", x: 90, y: 12 },
  { id: "bottom-left", x: 10, y: 88 },
  { id: "bottom-right", x: 90, y: 88 },
];

const SUBTITLE_POS_PRESETS: PositionPreset[] = [
  { id: "top", x: 50, y: 24 },
  { id: "center", x: 50, y: 64 },
  { id: "bottom", x: 50, y: 88 },
  { id: "top-left", x: 10, y: 20 },
  { id: "top-right", x: 90, y: 20 },
  { id: "bottom-left", x: 10, y: 90 },
  { id: "bottom-right", x: 90, y: 90 },
];

const IMAGE_POS_PRESETS: PositionPreset[] = [
  { id: "top", x: 50, y: 25 },
  { id: "center", x: 50, y: 50 },
  { id: "bottom", x: 50, y: 82 },
  { id: "top-left", x: 10, y: 12 },
  { id: "top-right", x: 90, y: 12 },
  { id: "bottom-left", x: 10, y: 88 },
  { id: "bottom-right", x: 90, y: 88 },
];

interface ResettableSliderFieldProps {
  label: string;
  value: number;
  defaultValue: number;
  displayValue: string;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
  onReset: () => void;
}

const ResettableSliderField: React.FC<ResettableSliderFieldProps> = ({
  label,
  value,
  defaultValue,
  displayValue,
  min,
  max,
  step,
  onChange,
  onReset,
}) => {
  const { t } = useT();
  const isModified = Math.abs(value - defaultValue) > 0.001;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-1.5 text-[11px]">
        <span className="text-muted-foreground font-medium">{label}</span>
        <div className="flex items-center gap-1">
          <span className="font-mono text-[10.5px] text-foreground/85 tabular-nums">
            {displayValue}
          </span>
          {isModified && (
            <button
              type="button"
              title={t("screensaverOverlays.resetFieldTitle", { field: label.toLowerCase() })}
              onClick={onReset}
              className="h-4 w-4 rounded-full inline-flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
            >
              <RotateCcw className="h-2.5 w-2.5" />
            </button>
          )}
        </div>
      </div>
      <Slider
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={([v]) => onChange(v)}
      />
    </div>
  );
};

interface PositionPickerBlockProps {
  presets: PositionPreset[];
  posX: number;
  posY: number;
  defaultX: number;
  defaultY: number;
  onChangePos: (x: number, y: number, immediate?: boolean) => void;
}

const PositionPickerBlock: React.FC<PositionPickerBlockProps> = ({
  presets,
  posX,
  posY,
  defaultX,
  defaultY,
  onChangePos,
}) => {
  const { t } = useT();
  const activePreset = presets.find((p) => p.x === posX && p.y === posY)?.id ?? "custom";
  const getPresetLabel = (id: string) => {
    switch (id) {
      case "top":
        return t("screensaverOverlays.pos_top");
      case "center":
        return t("screensaverOverlays.pos_center");
      case "bottom":
        return t("screensaverOverlays.pos_bottom");
      case "top-left":
        return t("screensaverOverlays.pos_top-left");
      case "top-right":
        return t("screensaverOverlays.pos_top-right");
      case "bottom-left":
        return t("screensaverOverlays.pos_bottom-left");
      case "bottom-right":
        return t("screensaverOverlays.pos_bottom-right");
      default:
        return id;
    }
  };
  return (
    <div className="space-y-2.5">
      <div className="space-y-1">
        <Label className="text-[11px]">{t("screensaverOverlays.screenPosition")}</Label>
        <Select
          value={activePreset}
          onValueChange={(val) => {
            const found = presets.find((p) => p.id === val);
            if (found) onChangePos(found.x, found.y, true);
          }}
        >
          <SelectTrigger className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {presets.map((p) => (
              <SelectItem key={p.id} value={p.id} className="text-xs">
                {getPresetLabel(p.id)}
              </SelectItem>
            ))}
            {activePreset === "custom" && (
              <SelectItem value="custom" className="text-xs">
                {t("screensaverOverlays.customPosition", { x: posX, y: posY })}
              </SelectItem>
            )}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <ResettableSliderField
          label={t("screensaverOverlays.horizontalX")}
          value={posX}
          defaultValue={defaultX}
          displayValue={`${posX}%`}
          min={5}
          max={95}
          step={1}
          onChange={(v) => onChangePos(v, posY)}
          onReset={() => onChangePos(defaultX, posY, true)}
        />
        <ResettableSliderField
          label={t("screensaverOverlays.verticalY")}
          value={posY}
          defaultValue={defaultY}
          displayValue={`${posY}%`}
          min={5}
          max={95}
          step={1}
          onChange={(v) => onChangePos(posX, v)}
          onReset={() => onChangePos(posX, defaultY, true)}
        />
      </div>
    </div>
  );
};

interface ScreensaverOverlaysPanelProps {
  currentStyle: VisorStyleConfig;
  updateCurrentStyle: (patch: Partial<VisorStyleConfig>, immediate?: boolean) => void;
}

export const ScreensaverOverlaysPanel: React.FC<ScreensaverOverlaysPanelProps> = ({
  currentStyle,
  updateCurrentStyle,
}) => {
  const { t } = useT();
  const [titleTab, setTitleTab] = useState<SubTab>("text");
  const [subTab, setSubTab] = useState<SubTab>("text");

  const handlePickFloatingImage = async () => {
    const selected = await openFileDialog({
      multiple: false,
      filters: [{ name: t("screensaverOverlays.imagesFilter"), extensions: ["png", "jpg", "jpeg", "webp", "gif", "svg"] }],
    });
    if (typeof selected === "string" && selected) {
      updateCurrentStyle(
        {
          screensaverImageEnabled: true,
          screensaverImagePath: selected,
        },
        true
      );
    }
  };

  const renderSubTabs = (active: SubTab, onChange: (t: SubTab) => void) => (
    <div className="grid grid-cols-3 gap-1 rounded-lg border bg-background/80 p-0.5">
      {(
        [
          { id: "text", label: t("screensaverOverlays.tabText") },
          { id: "style", label: t("screensaverOverlays.tabStyle") },
          { id: "position", label: t("screensaverOverlays.tabPosition") },
        ] as const
      ).map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={`h-7 rounded-md text-[11px] font-medium transition-colors ${
            active === tab.id
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );

  return (
    <>
      {/* 1. TÍTULO PERMANENTE DEL SALVAPANTALLAS */}
      <AccordionItem value="screensaver_text">
        <AccordionTrigger>
          <Type className="h-3.5 w-3.5 text-primary" />
          <span>{t("screensaverOverlays.titleSection")}</span>
          {currentStyle.screensaverTextEnabled && (
            <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0 text-[10px] font-medium">
              {t("common.active")}
            </span>
          )}
        </AccordionTrigger>
        <AccordionContent className="space-y-3">
          {/* Master enable switch */}
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/70 px-3 py-2">
            <div className="min-w-0">
              <div className="text-xs font-medium">{t("screensaverOverlays.showTitleExternal")}</div>
              <p className="text-[10.5px] text-muted-foreground">
                {t("screensaverOverlays.showTitleExternalDesc")}
              </p>
            </div>
            <Switch
              checked={currentStyle.screensaverTextEnabled}
              onCheckedChange={(checked) =>
                updateCurrentStyle({ screensaverTextEnabled: checked }, true)
              }
            />
          </div>

          {renderSubTabs(titleTab, setTitleTab)}

          {titleTab === "text" && (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-[11px]">{t("screensaverOverlays.contentLabel")}</Label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={currentStyle.screensaverText}
                  onChange={(e) => updateCurrentStyle({ screensaverText: e.target.value })}
                  placeholder={t("screensaverOverlays.titlePlaceholder")}
                  className="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-xs leading-relaxed outline-none focus:ring-1 focus:ring-ring resize-y"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">{t("screensaverOverlays.fontLabel")}</Label>
                <Select
                  value={currentStyle.screensaverTextFontFamily || "Montserrat"}
                  onValueChange={(val) =>
                    updateCurrentStyle({ screensaverTextFontFamily: val }, true)
                  }
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROJECTION_FONTS.map((f) => (
                      <SelectItem key={f} value={f}>
                        {f === "Sistema" ? t("screensaverOverlays.fontSystem") : f}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <ResettableSliderField
                  label={t("screensaverOverlays.sizeLabel")}
                  value={currentStyle.screensaverTextFontSize}
                  defaultValue={48}
                  displayValue={`${currentStyle.screensaverTextFontSize}px`}
                  min={16}
                  max={140}
                  step={1}
                  onChange={(val) => updateCurrentStyle({ screensaverTextFontSize: val })}
                  onReset={() => updateCurrentStyle({ screensaverTextFontSize: 48 }, true)}
                />
                <ResettableSliderField
                  label={t("screensaverOverlays.lineHeightLabel")}
                  value={currentStyle.screensaverTextLineHeight ?? 1.25}
                  defaultValue={1.25}
                  displayValue={`${(currentStyle.screensaverTextLineHeight ?? 1.25).toFixed(2)}×`}
                  min={0.8}
                  max={2.5}
                  step={0.05}
                  onChange={(val) =>
                    updateCurrentStyle({ screensaverTextLineHeight: Number(val.toFixed(2)) })
                  }
                  onReset={() => updateCurrentStyle({ screensaverTextLineHeight: 1.25 }, true)}
                />
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/50 px-3 py-1.5">
                <span className="text-[11px] text-muted-foreground">
                  {t("screensaverOverlays.hideOnCountdown")}
                </span>
                <Switch
                  checked={currentStyle.screensaverTextHideOnCountdown}
                  onCheckedChange={(checked) =>
                    updateCurrentStyle({ screensaverTextHideOnCountdown: checked }, true)
                  }
                />
              </div>
            </div>
          )}

          {titleTab === "style" && (
            <div className="space-y-3">
              {/* Color / Gradient */}
              <div className="rounded-xl border border-border/70 bg-background/60 p-2.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium">
                    {t("screensaverOverlays.textColorLabel")}
                  </span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] text-muted-foreground">
                    <span>{t("screensaverOverlays.gradientLabel")}</span>
                    <Switch
                      checked={Boolean(currentStyle.screensaverTextGradientEnabled)}
                      onCheckedChange={(checked) =>
                        updateCurrentStyle({ screensaverTextGradientEnabled: checked }, true)
                      }
                    />
                  </label>
                </div>

                <div
                  className={`grid gap-2 ${
                    currentStyle.screensaverTextGradientEnabled ? "grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  <label className="rounded-lg border bg-background px-2.5 py-1.5 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors">
                    <RoundColorPicker
                      size="sm"
                      value={currentStyle.screensaverTextColor}
                      onChange={(val) => updateCurrentStyle({ screensaverTextColor: val })}
                      title={t("screensaverOverlays.primaryColorTitle")}
                    />
                    <span className="text-[11px] font-medium">
                      {currentStyle.screensaverTextGradientEnabled
                        ? t("screensaverOverlays.color1")
                        : t("screensaverOverlays.colorLabel")}
                    </span>
                  </label>
                  {currentStyle.screensaverTextGradientEnabled && (
                    <label className="rounded-lg border bg-background px-2.5 py-1.5 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors">
                      <RoundColorPicker
                        size="sm"
                        value={currentStyle.screensaverTextGradientEndColor || "#38bdf8"}
                        onChange={(val) =>
                          updateCurrentStyle({ screensaverTextGradientEndColor: val })
                        }
                        title={t("screensaverOverlays.color2")}
                      />
                      <span className="text-[11px] font-medium">
                        {t("screensaverOverlays.color2")}
                      </span>
                    </label>
                  )}
                </div>

                {currentStyle.screensaverTextGradientEnabled && (
                  <ResettableSliderField
                    label={t("screensaverOverlays.gradientAngle")}
                    value={currentStyle.screensaverTextGradientAngle ?? 90}
                    defaultValue={90}
                    displayValue={`${currentStyle.screensaverTextGradientAngle ?? 90}°`}
                    min={0}
                    max={360}
                    step={5}
                    onChange={(val) => updateCurrentStyle({ screensaverTextGradientAngle: val })}
                    onReset={() => updateCurrentStyle({ screensaverTextGradientAngle: 90 }, true)}
                  />
                )}
              </div>

              {/* Alignment + toggles */}
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1 rounded-lg border bg-background p-0.5">
                  {(
                    [
                      { id: "left", label: t("screensaverOverlays.alignLeft"), icon: AlignLeft },
                      { id: "center", label: t("screensaverOverlays.alignCenter"), icon: AlignCenter },
                      { id: "right", label: t("screensaverOverlays.alignRight"), icon: AlignRight },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = currentStyle.screensaverTextAlign === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.label}
                        onClick={() => updateCurrentStyle({ screensaverTextAlign: opt.id }, true)}
                        className={`h-7 rounded-md inline-flex items-center justify-center transition-colors ${
                          active
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <label className="rounded-lg border bg-background/70 px-2.5 py-1.5 flex items-center justify-between gap-1 cursor-pointer text-[11px]">
                    <span>{t("screensaverOverlays.bold")}</span>
                    <Switch
                      checked={currentStyle.screensaverTextBold}
                      onCheckedChange={(checked) =>
                        updateCurrentStyle({ screensaverTextBold: checked }, true)
                      }
                    />
                  </label>
                  <div className="rounded-lg border bg-background/70 px-2.5 py-1.5 flex items-center justify-between gap-1.5 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span>{t("screensaverOverlays.shadow")}</span>
                      {currentStyle.screensaverTextShadow && (
                        <RoundColorPicker
                          size="sm"
                          value={currentStyle.screensaverTextShadowColor || "#000000"}
                          onChange={(val) =>
                            updateCurrentStyle({ screensaverTextShadowColor: val })
                          }
                          title={t("screensaverOverlays.shadowColorTitle")}
                        />
                      )}
                    </div>
                    <Switch
                      checked={currentStyle.screensaverTextShadow}
                      onCheckedChange={(checked) =>
                        updateCurrentStyle({ screensaverTextShadow: checked }, true)
                      }
                    />
                  </div>
                  <div className="rounded-lg border bg-background/70 px-2.5 py-1.5 flex items-center justify-between gap-1.5 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span>{t("screensaverOverlays.stroke")}</span>
                      {currentStyle.screensaverTextStrokeEnabled && (
                        <RoundColorPicker
                          size="sm"
                          value={currentStyle.screensaverTextStrokeColor || "#000000"}
                          onChange={(val) =>
                            updateCurrentStyle({ screensaverTextStrokeColor: val })
                          }
                          title={t("screensaverOverlays.strokeColorTitle")}
                        />
                      )}
                    </div>
                    <Switch
                      checked={Boolean(currentStyle.screensaverTextStrokeEnabled)}
                      onCheckedChange={(checked) =>
                        updateCurrentStyle({ screensaverTextStrokeEnabled: checked }, true)
                      }
                    />
                  </div>
                  <label className="rounded-lg border bg-background/70 px-2.5 py-1.5 flex items-center justify-between gap-1 cursor-pointer text-[11px]">
                    <span>{t("screensaverOverlays.widgetBg")}</span>
                    <Switch
                      checked={currentStyle.screensaverTextBgEnabled}
                      onCheckedChange={(checked) =>
                        updateCurrentStyle({ screensaverTextBgEnabled: checked }, true)
                      }
                    />
                  </label>
                </div>

                {currentStyle.screensaverTextStrokeEnabled && (
                  <ResettableSliderField
                    label={t("screensaverOverlays.strokeWidth")}
                    value={currentStyle.screensaverTextStrokeWidth ?? 2}
                    defaultValue={2}
                    displayValue={`${currentStyle.screensaverTextStrokeWidth ?? 2}px`}
                    min={1}
                    max={10}
                    step={1}
                    onChange={(val) => updateCurrentStyle({ screensaverTextStrokeWidth: val })}
                    onReset={() => updateCurrentStyle({ screensaverTextStrokeWidth: 2 }, true)}
                  />
                )}
              </div>

              {/* Curvature + Rotation (Title ONLY has rotation) */}
              <div className="grid grid-cols-2 gap-3 pt-1 border-t border-border/60">
                <ResettableSliderField
                  label={t("screensaverOverlays.curvature")}
                  value={currentStyle.screensaverTextCurve ?? 0}
                  defaultValue={0}
                  displayValue={`${currentStyle.screensaverTextCurve ?? 0}`}
                  min={-100}
                  max={100}
                  step={1}
                  onChange={(val) => updateCurrentStyle({ screensaverTextCurve: val })}
                  onReset={() => updateCurrentStyle({ screensaverTextCurve: 0 }, true)}
                />
                <ResettableSliderField
                  label={t("screensaverOverlays.rotateTitle")}
                  value={currentStyle.screensaverTextRotation ?? 0}
                  defaultValue={0}
                  displayValue={`${currentStyle.screensaverTextRotation ?? 0}°`}
                  min={-180}
                  max={180}
                  step={1}
                  onChange={(val) => updateCurrentStyle({ screensaverTextRotation: val })}
                  onReset={() => updateCurrentStyle({ screensaverTextRotation: 0 }, true)}
                />
              </div>
            </div>
          )}

          {titleTab === "position" && (
            <div className="space-y-3">
              <PositionPickerBlock
                presets={TITLE_POS_PRESETS}
                posX={currentStyle.screensaverTextPosX}
                posY={currentStyle.screensaverTextPosY}
                defaultX={50}
                defaultY={50}
                onChangePos={(x, y, imm) =>
                  updateCurrentStyle({ screensaverTextPosX: x, screensaverTextPosY: y }, imm)
                }
              />

              <div className="flex justify-end pt-1 border-t border-border/60">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                  onClick={() =>
                    updateCurrentStyle(
                      {
                        screensaverTextFontFamily: "Montserrat",
                        screensaverTextFontSize: 48,
                        screensaverTextLineHeight: 1.25,
                        screensaverTextColor: "#ffffff",
                        screensaverTextGradientEnabled: false,
                        screensaverTextGradientEndColor: "#38bdf8",
                        screensaverTextGradientAngle: 90,
                        screensaverTextCurve: 0,
                        screensaverTextRotation: 0,
                        screensaverTextBold: true,
                        screensaverTextShadow: true,
                        screensaverTextShadowColor: "#000000",
                        screensaverTextStrokeEnabled: false,
                        screensaverTextStrokeColor: "#000000",
                        screensaverTextStrokeWidth: 2,
                        screensaverTextBgEnabled: false,
                        screensaverTextAlign: "center",
                        screensaverTextPosX: 50,
                        screensaverTextPosY: 50,
                      },
                      true
                    )
                  }
                >
                  <RotateCcw className="h-3 w-3" /> {t("screensaverOverlays.resetTitleStyle")}
                </Button>
              </div>
            </div>
          )}
        </AccordionContent>
      </AccordionItem>

      {/* 2. SUBTÍTULO PERMANENTE DEL SALVAPANTALLAS */}
      <AccordionItem value="screensaver_subtitle">
        <AccordionTrigger>
          <Type className="h-3.5 w-3.5 text-primary" />
          <span>{t("screensaverOverlays.subtitleSection")}</span>
          {currentStyle.screensaverSubtitleEnabled && (
            <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0 text-[10px] font-medium">
              {t("common.active")}
            </span>
          )}
        </AccordionTrigger>
        <AccordionContent className="space-y-3">
          {/* Master enable switch */}
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/70 px-3 py-2">
            <div className="min-w-0">
              <div className="text-xs font-medium">
                {t("screensaverOverlays.showSubtitleExternal")}
              </div>
              <p className="text-[10.5px] text-muted-foreground">
                {t("screensaverOverlays.showSubtitleExternalDesc")}
              </p>
            </div>
            <Switch
              checked={currentStyle.screensaverSubtitleEnabled}
              onCheckedChange={(checked) =>
                updateCurrentStyle({ screensaverSubtitleEnabled: checked }, true)
              }
            />
          </div>

          {renderSubTabs(subTab, setSubTab)}

          {subTab === "text" && (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-[11px]">{t("screensaverOverlays.contentLabel")}</Label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={currentStyle.screensaverSubtitle}
                  onChange={(e) => updateCurrentStyle({ screensaverSubtitle: e.target.value })}
                  placeholder={t("screensaverOverlays.subtitlePlaceholder")}
                  className="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-xs leading-relaxed outline-none focus:ring-1 focus:ring-ring resize-y"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[11px]">{t("screensaverOverlays.fontLabel")}</Label>
                <Select
                  value={currentStyle.screensaverSubtitleFontFamily || "Montserrat"}
                  onValueChange={(val) =>
                    updateCurrentStyle({ screensaverSubtitleFontFamily: val }, true)
                  }
                >
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROJECTION_FONTS.map((f) => (
                      <SelectItem key={f} value={f}>
                        {f === "Sistema" ? t("screensaverOverlays.fontSystem") : f}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <ResettableSliderField
                  label={t("screensaverOverlays.sizeLabel")}
                  value={currentStyle.screensaverSubtitleFontSize}
                  defaultValue={30}
                  displayValue={`${currentStyle.screensaverSubtitleFontSize}px`}
                  min={12}
                  max={120}
                  step={1}
                  onChange={(val) => updateCurrentStyle({ screensaverSubtitleFontSize: val })}
                  onReset={() => updateCurrentStyle({ screensaverSubtitleFontSize: 30 }, true)}
                />
                <ResettableSliderField
                  label={t("screensaverOverlays.lineHeightLabel")}
                  value={currentStyle.screensaverSubtitleLineHeight ?? 1.3}
                  defaultValue={1.3}
                  displayValue={`${(currentStyle.screensaverSubtitleLineHeight ?? 1.3).toFixed(2)}×`}
                  min={0.8}
                  max={2.5}
                  step={0.05}
                  onChange={(val) =>
                    updateCurrentStyle({ screensaverSubtitleLineHeight: Number(val.toFixed(2)) })
                  }
                  onReset={() => updateCurrentStyle({ screensaverSubtitleLineHeight: 1.3 }, true)}
                />
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/50 px-3 py-1.5">
                <span className="text-[11px] text-muted-foreground">
                  {t("screensaverOverlays.hideOnCountdown")}
                </span>
                <Switch
                  checked={currentStyle.screensaverSubtitleHideOnCountdown}
                  onCheckedChange={(checked) =>
                    updateCurrentStyle({ screensaverSubtitleHideOnCountdown: checked }, true)
                  }
                />
              </div>
            </div>
          )}

          {subTab === "style" && (
            <div className="space-y-3">
              {/* Color / Gradient */}
              <div className="rounded-xl border border-border/70 bg-background/60 p-2.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium">
                    {t("screensaverOverlays.textColorLabel")}
                  </span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] text-muted-foreground">
                    <span>{t("screensaverOverlays.gradientLabel")}</span>
                    <Switch
                      checked={Boolean(currentStyle.screensaverSubtitleGradientEnabled)}
                      onCheckedChange={(checked) =>
                        updateCurrentStyle({ screensaverSubtitleGradientEnabled: checked }, true)
                      }
                    />
                  </label>
                </div>

                <div
                  className={`grid gap-2 ${
                    currentStyle.screensaverSubtitleGradientEnabled ? "grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  <label className="rounded-lg border bg-background px-2.5 py-1.5 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors">
                    <RoundColorPicker
                      size="sm"
                      value={currentStyle.screensaverSubtitleColor}
                      onChange={(val) => updateCurrentStyle({ screensaverSubtitleColor: val })}
                      title={t("screensaverOverlays.primaryColorTitle")}
                    />
                    <span className="text-[11px] font-medium">
                      {currentStyle.screensaverSubtitleGradientEnabled
                        ? t("screensaverOverlays.color1")
                        : t("screensaverOverlays.colorLabel")}
                    </span>
                  </label>
                  {currentStyle.screensaverSubtitleGradientEnabled && (
                    <label className="rounded-lg border bg-background px-2.5 py-1.5 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors">
                      <RoundColorPicker
                        size="sm"
                        value={currentStyle.screensaverSubtitleGradientEndColor || "#f59e0b"}
                        onChange={(val) =>
                          updateCurrentStyle({ screensaverSubtitleGradientEndColor: val })
                        }
                        title={t("screensaverOverlays.color2")}
                      />
                      <span className="text-[11px] font-medium">
                        {t("screensaverOverlays.color2")}
                      </span>
                    </label>
                  )}
                </div>

                {currentStyle.screensaverSubtitleGradientEnabled && (
                  <ResettableSliderField
                    label={t("screensaverOverlays.gradientAngle")}
                    value={currentStyle.screensaverSubtitleGradientAngle ?? 90}
                    defaultValue={90}
                    displayValue={`${currentStyle.screensaverSubtitleGradientAngle ?? 90}°`}
                    min={0}
                    max={360}
                    step={5}
                    onChange={(val) =>
                      updateCurrentStyle({ screensaverSubtitleGradientAngle: val })
                    }
                    onReset={() =>
                      updateCurrentStyle({ screensaverSubtitleGradientAngle: 90 }, true)
                    }
                  />
                )}
              </div>

              {/* Alignment + toggles */}
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1 rounded-lg border bg-background p-0.5">
                  {(
                    [
                      { id: "left", label: t("screensaverOverlays.alignLeft"), icon: AlignLeft },
                      { id: "center", label: t("screensaverOverlays.alignCenter"), icon: AlignCenter },
                      { id: "right", label: t("screensaverOverlays.alignRight"), icon: AlignRight },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = currentStyle.screensaverSubtitleAlign === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.label}
                        onClick={() =>
                          updateCurrentStyle({ screensaverSubtitleAlign: opt.id }, true)
                        }
                        className={`h-7 rounded-md inline-flex items-center justify-center transition-colors ${
                          active
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <label className="rounded-lg border bg-background/70 px-2.5 py-1.5 flex items-center justify-between gap-1 cursor-pointer text-[11px]">
                    <span>{t("screensaverOverlays.bold")}</span>
                    <Switch
                      checked={currentStyle.screensaverSubtitleBold}
                      onCheckedChange={(checked) =>
                        updateCurrentStyle({ screensaverSubtitleBold: checked }, true)
                      }
                    />
                  </label>
                  <div className="rounded-lg border bg-background/70 px-2.5 py-1.5 flex items-center justify-between gap-1.5 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span>{t("screensaverOverlays.shadow")}</span>
                      {currentStyle.screensaverSubtitleShadow && (
                        <RoundColorPicker
                          size="sm"
                          value={currentStyle.screensaverSubtitleShadowColor || "#000000"}
                          onChange={(val) =>
                            updateCurrentStyle({ screensaverSubtitleShadowColor: val })
                          }
                          title={t("screensaverOverlays.shadowColorTitle")}
                        />
                      )}
                    </div>
                    <Switch
                      checked={currentStyle.screensaverSubtitleShadow}
                      onCheckedChange={(checked) =>
                        updateCurrentStyle({ screensaverSubtitleShadow: checked }, true)
                      }
                    />
                  </div>
                  <div className="rounded-lg border bg-background/70 px-2.5 py-1.5 flex items-center justify-between gap-1.5 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span>{t("screensaverOverlays.stroke")}</span>
                      {currentStyle.screensaverSubtitleStrokeEnabled && (
                        <RoundColorPicker
                          size="sm"
                          value={currentStyle.screensaverSubtitleStrokeColor || "#000000"}
                          onChange={(val) =>
                            updateCurrentStyle({ screensaverSubtitleStrokeColor: val })
                          }
                          title={t("screensaverOverlays.strokeColorTitle")}
                        />
                      )}
                    </div>
                    <Switch
                      checked={Boolean(currentStyle.screensaverSubtitleStrokeEnabled)}
                      onCheckedChange={(checked) =>
                        updateCurrentStyle({ screensaverSubtitleStrokeEnabled: checked }, true)
                      }
                    />
                  </div>
                  <label className="rounded-lg border bg-background/70 px-2.5 py-1.5 flex items-center justify-between gap-1 cursor-pointer text-[11px]">
                    <span>{t("screensaverOverlays.widgetBg")}</span>
                    <Switch
                      checked={currentStyle.screensaverSubtitleBgEnabled}
                      onCheckedChange={(checked) =>
                        updateCurrentStyle({ screensaverSubtitleBgEnabled: checked }, true)
                      }
                    />
                  </label>
                </div>

                {currentStyle.screensaverSubtitleStrokeEnabled && (
                  <ResettableSliderField
                    label={t("screensaverOverlays.strokeWidth")}
                    value={currentStyle.screensaverSubtitleStrokeWidth ?? 2}
                    defaultValue={2}
                    displayValue={`${currentStyle.screensaverSubtitleStrokeWidth ?? 2}px`}
                    min={1}
                    max={10}
                    step={1}
                    onChange={(val) =>
                      updateCurrentStyle({ screensaverSubtitleStrokeWidth: val })
                    }
                    onReset={() =>
                      updateCurrentStyle({ screensaverSubtitleStrokeWidth: 2 }, true)
                    }
                  />
                )}
              </div>

              {/* Curvature (no rotation on subtitle) */}
              <div className="pt-1 border-t border-border/60">
                <ResettableSliderField
                  label={t("screensaverOverlays.curvature")}
                  value={currentStyle.screensaverSubtitleCurve ?? 0}
                  defaultValue={0}
                  displayValue={`${currentStyle.screensaverSubtitleCurve ?? 0}`}
                  min={-100}
                  max={100}
                  step={1}
                  onChange={(val) => updateCurrentStyle({ screensaverSubtitleCurve: val })}
                  onReset={() => updateCurrentStyle({ screensaverSubtitleCurve: 0 }, true)}
                />
              </div>
            </div>
          )}

          {subTab === "position" && (
            <div className="space-y-3">
              <PositionPickerBlock
                presets={SUBTITLE_POS_PRESETS}
                posX={currentStyle.screensaverSubtitlePosX}
                posY={currentStyle.screensaverSubtitlePosY}
                defaultX={50}
                defaultY={64}
                onChangePos={(x, y, imm) =>
                  updateCurrentStyle(
                    { screensaverSubtitlePosX: x, screensaverSubtitlePosY: y },
                    imm
                  )
                }
              />

              <div className="flex justify-end pt-1 border-t border-border/60">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                  onClick={() =>
                    updateCurrentStyle(
                      {
                        screensaverSubtitleFontFamily: "Montserrat",
                        screensaverSubtitleFontSize: 30,
                        screensaverSubtitleLineHeight: 1.3,
                        screensaverSubtitleColor: "#e2e8f0",
                        screensaverSubtitleGradientEnabled: false,
                        screensaverSubtitleGradientEndColor: "#f59e0b",
                        screensaverSubtitleGradientAngle: 90,
                        screensaverSubtitleCurve: 0,
                        screensaverSubtitleBold: false,
                        screensaverSubtitleShadow: true,
                        screensaverSubtitleShadowColor: "#000000",
                        screensaverSubtitleStrokeEnabled: false,
                        screensaverSubtitleStrokeColor: "#000000",
                        screensaverSubtitleStrokeWidth: 2,
                        screensaverSubtitleBgEnabled: false,
                        screensaverSubtitleAlign: "center",
                        screensaverSubtitlePosX: 50,
                        screensaverSubtitlePosY: 64,
                      },
                      true
                    )
                  }
                >
                  <RotateCcw className="h-3 w-3" /> {t("screensaverOverlays.resetSubtitleStyle")}
                </Button>
              </div>
            </div>
          )}
        </AccordionContent>
      </AccordionItem>

      {/* 3. IMAGEN FLOTANTE DEL SALVAPANTALLAS */}
      <AccordionItem value="screensaver_image">
        <AccordionTrigger>
          <ImageIcon className="h-3.5 w-3.5 text-primary" />
          <span>{t("screensaverOverlays.imageSection")}</span>
          {currentStyle.screensaverImageEnabled && currentStyle.screensaverImagePath && (
            <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0 text-[10px] font-medium">
              {t("screensaverOverlays.activeFem")}
            </span>
          )}
        </AccordionTrigger>
        <AccordionContent className="space-y-3">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/70 px-3 py-2">
            <div className="min-w-0">
              <div className="text-xs font-medium">{t("screensaverOverlays.showImageExternal")}</div>
              <p className="text-[10.5px] text-muted-foreground">
                {t("screensaverOverlays.showImageExternalDesc")}
              </p>
            </div>
            <Switch
              checked={Boolean(currentStyle.screensaverImageEnabled)}
              onCheckedChange={(checked) =>
                updateCurrentStyle({ screensaverImageEnabled: checked }, true)
              }
            />
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outlinePrimary"
              className="h-7 text-[11px]"
              onClick={() => void handlePickFloatingImage()}
            >
              <FolderOpen className="h-3 w-3" />
              {currentStyle.screensaverImagePath
                ? t("screensaverOverlays.changeImage")
                : t("screensaverOverlays.uploadImage")}
            </Button>
            {currentStyle.screensaverImagePath && (
              <>
                <span className="text-[10.5px] text-muted-foreground truncate flex-1 font-mono">
                  {currentStyle.screensaverImagePath.split(/[\\/]/).pop()}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-6 w-6 shrink-0"
                  title={t("screensaverOverlays.removeImageTitle")}
                  onClick={() =>
                    updateCurrentStyle(
                      { screensaverImageEnabled: false, screensaverImagePath: null },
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
            <ResettableSliderField
              label={t("screensaverOverlays.sizeLabel")}
              value={currentStyle.screensaverImageSize ?? 22}
              defaultValue={22}
              displayValue={`${currentStyle.screensaverImageSize ?? 22}%`}
              min={5}
              max={60}
              step={1}
              onChange={(val) => updateCurrentStyle({ screensaverImageSize: val })}
              onReset={() => updateCurrentStyle({ screensaverImageSize: 22 }, true)}
            />
            <ResettableSliderField
              label={t("screensaverOverlays.opacityLabel")}
              value={currentStyle.screensaverImageOpacity ?? 100}
              defaultValue={100}
              displayValue={`${currentStyle.screensaverImageOpacity ?? 100}%`}
              min={10}
              max={100}
              step={1}
              onChange={(val) => updateCurrentStyle({ screensaverImageOpacity: val })}
              onReset={() => updateCurrentStyle({ screensaverImageOpacity: 100 }, true)}
            />
          </div>

          <div className="pt-2 border-t border-border/60 space-y-2.5">
            <PositionPickerBlock
              presets={IMAGE_POS_PRESETS}
              posX={currentStyle.screensaverImagePosX ?? 50}
              posY={currentStyle.screensaverImagePosY ?? 25}
              defaultX={50}
              defaultY={25}
              onChangePos={(x, y, imm) =>
                updateCurrentStyle({ screensaverImagePosX: x, screensaverImagePosY: y }, imm)
              }
            />

            <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/50 px-3 py-1.5">
              <span className="text-[11px] text-muted-foreground">
                {t("screensaverOverlays.hideOnCountdown")}
              </span>
              <Switch
                checked={Boolean(currentStyle.screensaverImageHideOnCountdown)}
                onCheckedChange={(checked) =>
                  updateCurrentStyle({ screensaverImageHideOnCountdown: checked }, true)
                }
              />
            </div>

            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                onClick={() =>
                  updateCurrentStyle(
                    {
                      screensaverImageSize: 22,
                      screensaverImageOpacity: 100,
                      screensaverImagePosX: 50,
                      screensaverImagePosY: 25,
                      screensaverImageHideOnCountdown: false,
                    },
                    true
                  )
                }
              >
                <RotateCcw className="h-3 w-3" /> {t("screensaverOverlays.resetImageStyle")}
              </Button>
            </div>
          </div>
        </AccordionContent>
      </AccordionItem>
    </>
  );
};
