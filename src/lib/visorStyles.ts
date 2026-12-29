import { convertFileSrc } from "@tauri-apps/api/core";
import { resourceDir } from "@tauri-apps/api/path";
import { tCurrent, type TranslationKey } from "@/i18n";
import type {
  ProjectorPreferences,
  ProjectorStyleInput,
  ProjectorStylePreset,
  SlideTransitionStyle,
} from "@/types/models";

export type StyleModule = "hymnal" | "bible" | "alerts" | "screensaver";
export type VisorTarget = "internal" | "projector" | "stage";
export type BackgroundMode = "solid" | "gradient" | "image" | "video";

export type StyleProfileKey =
  | "hymnal_internal"
  | "hymnal_projector"
  | "hymnal_stage"
  | "bible_internal"
  | "bible_projector"
  | "alerts_internal"
  | "alerts_projector"
  | "screensaver_internal"
  | "screensaver_projector"
  | "screensaver_stage";

export interface VisorStyleConfig {
  backgroundColor: string;
  gradientEndColor: string;
  gradientAngle: number;
  textColor: string;
  accentColor: string;
  fontFamily: string;
  fontSize: number;
  songBaseFontSize: number;
  bibleBaseFontSize: number;
  bold: boolean;
  shadowEnabled: boolean;
  shadowColor: string;
  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidth: number;
  overflowMode: "auto_fit" | "auto_paginate" | "scroll_sync";
  wordWrap: boolean;
  enforceMaxCharsPerLine: boolean;
  splitLongSlides: boolean;
  showSectionHeader: boolean;
  showSlideCounter: boolean;
  showSlideProgressBar: boolean;
  showAutoplayCountdown: boolean;
  showCredits: boolean;
  showBibleReference: boolean;
  showBibleInlineTitle: boolean;
  showBibleSectionTitle: boolean;
  showBibleSubtitleOnEverySlide: boolean;
  showStageTone: boolean;
  showStageChords: boolean;
  showStageClock: boolean;
  showStageNextSlide: boolean;
  backgroundType: BackgroundMode;
  backgroundPath: string | null;
  backgroundOverlayOpacity: number;
  backgroundBlur: number;
  backgroundVideoCrossfade: boolean;
  /** Loop transition type: "crossfade" (classic) or "trim" (skips faded edges of the clip). */
  backgroundVideoTransition: VideoLoopTransition;
  /** Permanent screensaver text (available ONLY for External Projector) */
  screensaverTextEnabled: boolean;
  screensaverTextHideOnCountdown: boolean;
  screensaverText: string;
  screensaverTextFontFamily: string;
  screensaverTextFontSize: number;
  screensaverTextLineHeight: number;
  screensaverTextColor: string;
  screensaverTextGradientEnabled: boolean;
  screensaverTextGradientEndColor: string;
  screensaverTextGradientAngle: number;
  screensaverTextCurve: number;
  screensaverTextRotation: number;
  screensaverTextBold: boolean;
  screensaverTextShadow: boolean;
  screensaverTextShadowColor: string;
  screensaverTextStrokeEnabled: boolean;
  screensaverTextStrokeColor: string;
  screensaverTextStrokeWidth: number;
  screensaverTextBgEnabled: boolean;
  screensaverTextAlign: "left" | "center" | "right";
  screensaverTextPosX: number;
  screensaverTextPosY: number;
  /** Permanent screensaver subtitle (available ONLY for External Projector) */
  screensaverSubtitleEnabled: boolean;
  screensaverSubtitleHideOnCountdown: boolean;
  screensaverSubtitle: string;
  screensaverSubtitleFontFamily: string;
  screensaverSubtitleFontSize: number;
  screensaverSubtitleLineHeight: number;
  screensaverSubtitleColor: string;
  screensaverSubtitleGradientEnabled: boolean;
  screensaverSubtitleGradientEndColor: string;
  screensaverSubtitleGradientAngle: number;
  screensaverSubtitleCurve: number;
  screensaverSubtitleBold: boolean;
  screensaverSubtitleShadow: boolean;
  screensaverSubtitleShadowColor: string;
  screensaverSubtitleStrokeEnabled: boolean;
  screensaverSubtitleStrokeColor: string;
  screensaverSubtitleStrokeWidth: number;
  screensaverSubtitleBgEnabled: boolean;
  screensaverSubtitleAlign: "left" | "center" | "right";
  screensaverSubtitlePosX: number;
  screensaverSubtitlePosY: number;
  /** Floating decorative image (available ONLY for External Projector) */
  screensaverImageEnabled: boolean;
  screensaverImageHideOnCountdown: boolean;
  screensaverImagePath: string | null;
  screensaverImageSize: number;
  screensaverImageOpacity: number;
  screensaverImagePosX: number;
  screensaverImagePosY: number;
  /** Built-in decorative PNG frame stretched edge-to-edge */
  frameEnabled: boolean;
  framePath: string | null;
  frameOpacity: number;
}

interface StoredStyleBundleV2 {
  version: 2;
  profiles: Partial<Record<StyleProfileKey, Partial<VisorStyleConfig>>>;
}

export type VideoLoopTransition = "crossfade" | "trim" | "cut";

/** Seconds skipped at the start/end of the clip in "trim" mode (avoids baked-in fades to black/white). */
export const VIDEO_LOOP_TRIM_SEC = 2;

export interface BuiltinBackgroundVideo {
  id: string;
  labelKey: TranslationKey;
  path: string;
}

export const BUILTIN_BACKGROUND_VIDEOS: BuiltinBackgroundVideo[] = [
  { id: "noche_esferica", labelKey: "visorStyles.bgVideo_noche_esferica", path: "/backgrounds/noche esferica.mp4" },
  { id: "nubes", labelKey: "visorStyles.bgVideo_nubes", path: "/backgrounds/nubes.mp4" },
  { id: "oro_fino", labelKey: "visorStyles.bgVideo_oro_fino", path: "/backgrounds/oro fino.mp4" },
  { id: "ventisca", labelKey: "visorStyles.bgVideo_ventisca", path: "/backgrounds/ventisca.mp4" },
  { id: "animado_5", labelKey: "visorStyles.bgVideo_animado_5", path: "/backgrounds/animado_5.mp4" },
  { id: "aguas", labelKey: "visorStyles.bgVideo_aguas", path: "/backgrounds/aguas.mp4" },
  { id: "aguas2", labelKey: "visorStyles.bgVideo_aguas2", path: "/backgrounds/aguas2.mp4" },
  { id: "oceanos", labelKey: "visorStyles.bgVideo_oceanos", path: "/backgrounds/oceanos.mp4" },
  { id: "ovejas", labelKey: "visorStyles.bgVideo_ovejas", path: "/backgrounds/ovejas.mp4" },
  { id: "viento", labelKey: "visorStyles.bgVideo_viento", path: "/backgrounds/viento.mp4" },
  { id: "flor", labelKey: "visorStyles.bgVideo_flor", path: "/backgrounds/flor.mp4" },
  { id: "flores", labelKey: "visorStyles.bgVideo_flores", path: "/backgrounds/flores.mp4" },
  { id: "playa", labelKey: "visorStyles.bgVideo_playa", path: "/backgrounds/playa.mp4" },
  { id: "rayos", labelKey: "visorStyles.bgVideo_rayos", path: "/backgrounds/rayos.mp4" },
];

export const BUILTIN_BACKGROUND_IMAGES: BuiltinBackgroundVideo[] = [
  { id: "img_amanecer", labelKey: "visorStyles.bgImg_amanecer", path: "/backgrounds/images/amanecer.jpg" },
  { id: "img_montanas", labelKey: "visorStyles.bgImg_montanas", path: "/backgrounds/images/montanas.jpg" },
  { id: "img_cielo_estrellado", labelKey: "visorStyles.bgImg_cielo_estrellado", path: "/backgrounds/images/cielo_estrellado.jpg" },
  { id: "img_aguas", labelKey: "visorStyles.bgImg_aguas", path: "/backgrounds/images/aguas_tranquilas.jpg" },
  { id: "img_luz_dorada", labelKey: "visorStyles.bgImg_luz_dorada", path: "/backgrounds/images/luz_dorada.jpg" },
  { id: "img_nubes", labelKey: "visorStyles.bgImg_nubes", path: "/backgrounds/images/nubes.jpg" },
  { id: "img_particulas", labelKey: "visorStyles.bgImg_particulas", path: "/backgrounds/images/particulas.jpg" },
  { id: "img_particulas_2", labelKey: "visorStyles.bgImg_particulas_2", path: "/backgrounds/images/particulas_2.png" },
  { id: "img_particulas_3", labelKey: "visorStyles.bgImg_particulas_3", path: "/backgrounds/images/particulas_3.jpg" },
  { id: "img_vibras", labelKey: "visorStyles.bgImg_vibras", path: "/backgrounds/images/vibras.jpg" },
];

export const BUILTIN_FRAMES: BuiltinBackgroundVideo[] = [
  { id: "frame_cuadro_normal", labelKey: "visorStyles.frame_cuadro_normal", path: "/frames/cuadro_normal.png" },
  { id: "frame_cuadro_oro", labelKey: "visorStyles.frame_cuadro_oro", path: "/frames/cuadro_oro.png" },
  { id: "frame_dorado_clasico", labelKey: "visorStyles.frame_dorado_clasico", path: "/frames/dorado_clasico.png" },
  { id: "frame_minimalista_blanco", labelKey: "visorStyles.frame_minimalista_blanco", path: "/frames/minimalista_blanco.png" },
  { id: "frame_esquinas_elegantes", labelKey: "visorStyles.frame_esquinas_elegantes", path: "/frames/esquinas_elegantes.png" },
  { id: "frame_doble_linea_moderna", labelKey: "visorStyles.frame_doble_linea_moderna", path: "/frames/doble_linea_moderna.png" },
  { id: "frame_pergamino_calido", labelKey: "visorStyles.frame_pergamino_calido", path: "/frames/pergamino_calido.png" },
  { id: "frame_luz_celestial", labelKey: "visorStyles.frame_luz_celestial", path: "/frames/luz_celestial.png" },
];

export const PROJECTION_FONTS = [
  "Montserrat",
  "Plus Jakarta Sans",
  "Lato",
  "Lora",
  "Outfit",
  "Dancing Script",
  "Changa One",
  "Mea Culpa",
  "Sistema",
];

export interface BuiltinStylePreset {
  id: string;
  labelKey: TranslationKey;
  backgroundType: BackgroundMode;
  backgroundColor: string;
  gradientEndColor: string;
  gradientAngle: number;
  backgroundPath?: string | null;
  backgroundOverlayOpacity?: number;
  backgroundBlur?: number;
  textColor: string;
  accentColor: string;
  fontFamily?: string;
  bold?: boolean;
  shadowEnabled: boolean;
  shadowColor?: string;
  strokeEnabled: boolean;
}

export const BUILTIN_STYLE_PRESETS: BuiltinStylePreset[] = [
  {
    id: "classic_night",
    labelKey: "visorStyles.preset_classic_night",
    backgroundType: "solid",
    backgroundColor: "#090d16",
    gradientEndColor: "#1e293b",
    gradientAngle: 135,
    textColor: "#ffffff",
    accentColor: "#f59e0b",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "sanctuary_blue",
    labelKey: "visorStyles.preset_sanctuary_blue",
    backgroundType: "solid",
    backgroundColor: "#0b1d3a",
    gradientEndColor: "#1e3a8a",
    gradientAngle: 135,
    textColor: "#f8fafc",
    accentColor: "#38bdf8",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "clean_light",
    labelKey: "visorStyles.preset_clean_light",
    backgroundType: "solid",
    backgroundColor: "#f8fafc",
    gradientEndColor: "#e2e8f0",
    gradientAngle: 135,
    textColor: "#0f172a",
    accentColor: "#2563eb",
    shadowEnabled: false,
    strokeEnabled: false,
  },
  {
    id: "waters_blue",
    labelKey: "visorStyles.preset_waters_blue",
    backgroundType: "solid",
    backgroundColor: "#1d4ed8",
    gradientEndColor: "#0284c7",
    gradientAngle: 135,
    textColor: "#ffffff",
    accentColor: "#bae6fd",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "golden_yellow",
    labelKey: "visorStyles.preset_golden_yellow",
    backgroundType: "solid",
    backgroundColor: "#eab308",
    gradientEndColor: "#ca8a04",
    gradientAngle: 135,
    textColor: "#1c1917",
    accentColor: "#713f12",
    shadowEnabled: false,
    strokeEnabled: false,
  },
  {
    id: "crimson_blood",
    labelKey: "visorStyles.preset_crimson_blood",
    backgroundType: "solid",
    backgroundColor: "#b91c1c",
    gradientEndColor: "#7f1d1d",
    gradientAngle: 135,
    textColor: "#ffffff",
    accentColor: "#fecdd3",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "worship_purple",
    labelKey: "visorStyles.preset_worship_purple",
    backgroundType: "solid",
    backgroundColor: "#5b21b6",
    gradientEndColor: "#3b0764",
    gradientAngle: 135,
    textColor: "#ffffff",
    accentColor: "#e9d5ff",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "deep_emerald",
    labelKey: "visorStyles.preset_deep_emerald",
    backgroundType: "solid",
    backgroundColor: "#065f46",
    gradientEndColor: "#022c22",
    gradientAngle: 135,
    textColor: "#f0fdf4",
    accentColor: "#6ee7b7",
    shadowEnabled: true,
    strokeEnabled: false,
  },
];

export const BUILTIN_GRADIENT_THEMES: BuiltinStylePreset[] = [
  {
    id: "grad_cielo_profundo",
    labelKey: "visorStyles.preset_grad_cielo_profundo",
    backgroundType: "gradient",
    backgroundColor: "#0f172a",
    gradientEndColor: "#1e3a8a",
    gradientAngle: 135,
    textColor: "#ffffff",
    accentColor: "#38bdf8",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "grad_atardecer",
    labelKey: "visorStyles.preset_grad_atardecer",
    backgroundType: "gradient",
    backgroundColor: "#450a0a",
    gradientEndColor: "#b45309",
    gradientAngle: 135,
    textColor: "#fffbeb",
    accentColor: "#fcd34d",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "grad_aurora_real",
    labelKey: "visorStyles.preset_grad_aurora_real",
    backgroundType: "gradient",
    backgroundColor: "#312e81",
    gradientEndColor: "#7e22ce",
    gradientAngle: 135,
    textColor: "#ffffff",
    accentColor: "#e9d5ff",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "grad_bosque_vivo",
    labelKey: "visorStyles.preset_grad_bosque_vivo",
    backgroundType: "gradient",
    backgroundColor: "#022c22",
    gradientEndColor: "#047857",
    gradientAngle: 135,
    textColor: "#ecfdf5",
    accentColor: "#6ee7b7",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "grad_luz_dorada",
    labelKey: "visorStyles.preset_grad_luz_dorada",
    backgroundType: "gradient",
    backgroundColor: "#fef3c7",
    gradientEndColor: "#f59e0b",
    gradientAngle: 135,
    textColor: "#1c1917",
    accentColor: "#78350f",
    shadowEnabled: false,
    strokeEnabled: false,
  },
  {
    id: "grad_mar_sereno",
    labelKey: "visorStyles.preset_grad_mar_sereno",
    backgroundType: "gradient",
    backgroundColor: "#0c4a6e",
    gradientEndColor: "#0284c7",
    gradientAngle: 160,
    textColor: "#f0f9ff",
    accentColor: "#bae6fd",
    shadowEnabled: true,
    strokeEnabled: false,
  },
];

export const BUILTIN_IMAGE_THEMES: BuiltinStylePreset[] = [
  {
    id: "img_theme_amanecer",
    labelKey: "visorStyles.bgImg_amanecer",
    backgroundType: "image",
    backgroundPath: "/backgrounds/images/amanecer.jpg",
    backgroundColor: "#1e293b",
    gradientEndColor: "#0f172a",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.42,
    backgroundBlur: 0,
    textColor: "#ffffff",
    accentColor: "#fde047",
    fontFamily: "Montserrat",
    bold: true,
    shadowEnabled: true,
    shadowColor: "#000000",
    strokeEnabled: false,
  },
  {
    id: "img_theme_cielo",
    labelKey: "visorStyles.bgImg_cielo_estrellado",
    backgroundType: "image",
    backgroundPath: "/backgrounds/images/cielo_estrellado.jpg",
    backgroundColor: "#020617",
    gradientEndColor: "#0f172a",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.32,
    backgroundBlur: 0,
    textColor: "#f8fafc",
    accentColor: "#93c5fd",
    fontFamily: "Montserrat",
    bold: true,
    shadowEnabled: true,
    shadowColor: "#020617",
    strokeEnabled: false,
  },
  {
    id: "img_theme_aguas",
    labelKey: "visorStyles.bgImg_aguas",
    backgroundType: "image",
    backgroundPath: "/backgrounds/images/aguas_tranquilas.jpg",
    backgroundColor: "#082f49",
    gradientEndColor: "#0c4a6e",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.45,
    backgroundBlur: 0,
    textColor: "#ffffff",
    accentColor: "#7dd3fc",
    fontFamily: "Montserrat",
    bold: true,
    shadowEnabled: true,
    shadowColor: "#082f49",
    strokeEnabled: false,
  },
  {
    id: "img_theme_luz",
    labelKey: "visorStyles.bgImg_luz_dorada",
    backgroundType: "image",
    backgroundPath: "/backgrounds/images/luz_dorada.jpg",
    backgroundColor: "#451a03",
    gradientEndColor: "#78350f",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.48,
    backgroundBlur: 0,
    textColor: "#fffbeb",
    accentColor: "#fbbf24",
    fontFamily: "Montserrat",
    bold: true,
    shadowEnabled: true,
    shadowColor: "#1c1917",
    strokeEnabled: false,
  },
];

export const BUILTIN_VIDEO_THEMES: BuiltinStylePreset[] = [
  {
    id: "vid_theme_noche_esferica",
    labelKey: "visorStyles.bgVideo_noche_esferica",
    backgroundType: "video",
    backgroundPath: "/backgrounds/noche esferica.mp4",
    backgroundColor: "#090d16",
    gradientEndColor: "#1e293b",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.35,
    backgroundBlur: 0,
    textColor: "#ffffff",
    accentColor: "#38bdf8",
    fontFamily: "Montserrat",
    bold: true,
    shadowEnabled: true,
    shadowColor: "#020617",
    strokeEnabled: false,
  },
  {
    id: "vid_theme_nubes",
    labelKey: "visorStyles.bgVideo_nubes",
    backgroundType: "video",
    backgroundPath: "/backgrounds/nubes.mp4",
    backgroundColor: "#0c4a6e",
    gradientEndColor: "#1e3a8a",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.45,
    backgroundBlur: 0,
    textColor: "#ffffff",
    accentColor: "#bae6fd",
    fontFamily: "Montserrat",
    bold: true,
    shadowEnabled: true,
    shadowColor: "#0c4a6e",
    strokeEnabled: false,
  },
  {
    id: "vid_theme_oro_fino",
    labelKey: "visorStyles.bgVideo_oro_fino",
    backgroundType: "video",
    backgroundPath: "/backgrounds/oro fino.mp4",
    backgroundColor: "#451a03",
    gradientEndColor: "#78350f",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.44,
    backgroundBlur: 0,
    textColor: "#fffbeb",
    accentColor: "#fde047",
    fontFamily: "Montserrat",
    bold: true,
    shadowEnabled: true,
    shadowColor: "#1c1917",
    strokeEnabled: false,
  },
  {
    id: "vid_theme_aguas",
    labelKey: "visorStyles.bgVideo_aguas",
    backgroundType: "video",
    backgroundPath: "/backgrounds/aguas.mp4",
    backgroundColor: "#0c4a6e",
    gradientEndColor: "#0f172a",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.42,
    backgroundBlur: 0,
    textColor: "#ffffff",
    accentColor: "#67e8f9",
    fontFamily: "Montserrat",
    bold: true,
    shadowEnabled: true,
    shadowColor: "#082f49",
    strokeEnabled: false,
  },
];

export const ALL_BUILTIN_THEMES: BuiltinStylePreset[] = [
  ...BUILTIN_STYLE_PRESETS,
  ...BUILTIN_GRADIENT_THEMES,
  ...BUILTIN_IMAGE_THEMES,
  ...BUILTIN_VIDEO_THEMES,
];

export function encodeGradientPath(endColor: string, angle: number): string {
  return `gradient:${endColor}:${Math.round(angle)}`;
}

export function decodeGradientPath(path: string | null | undefined): {
  gradientEndColor: string;
  gradientAngle: number;
} {
  if (path && path.startsWith("gradient:")) {
    const [, endColor, angleStr] = path.split(":");
    return {
      gradientEndColor: endColor || "#1e293b",
      gradientAngle: Number.isFinite(Number(angleStr)) ? Number(angleStr) : 135,
    };
  }
  return { gradientEndColor: "#1e293b", gradientAngle: 135 };
}

export type CustomThemeScope = "projector" | "internal" | "stage" | "screensaver";

export type ScreensaverOverlaysSnapshot = Pick<
  VisorStyleConfig,
  | "screensaverTextEnabled"
  | "screensaverTextHideOnCountdown"
  | "screensaverText"
  | "screensaverTextFontFamily"
  | "screensaverTextFontSize"
  | "screensaverTextLineHeight"
  | "screensaverTextColor"
  | "screensaverTextGradientEnabled"
  | "screensaverTextGradientEndColor"
  | "screensaverTextGradientAngle"
  | "screensaverTextCurve"
  | "screensaverTextRotation"
  | "screensaverTextBold"
  | "screensaverTextShadow"
  | "screensaverTextShadowColor"
  | "screensaverTextStrokeEnabled"
  | "screensaverTextStrokeColor"
  | "screensaverTextStrokeWidth"
  | "screensaverTextBgEnabled"
  | "screensaverTextAlign"
  | "screensaverTextPosX"
  | "screensaverTextPosY"
  | "screensaverSubtitleEnabled"
  | "screensaverSubtitleHideOnCountdown"
  | "screensaverSubtitle"
  | "screensaverSubtitleFontFamily"
  | "screensaverSubtitleFontSize"
  | "screensaverSubtitleLineHeight"
  | "screensaverSubtitleColor"
  | "screensaverSubtitleGradientEnabled"
  | "screensaverSubtitleGradientEndColor"
  | "screensaverSubtitleGradientAngle"
  | "screensaverSubtitleCurve"
  | "screensaverSubtitleBold"
  | "screensaverSubtitleShadow"
  | "screensaverSubtitleShadowColor"
  | "screensaverSubtitleStrokeEnabled"
  | "screensaverSubtitleStrokeColor"
  | "screensaverSubtitleStrokeWidth"
  | "screensaverSubtitleBgEnabled"
  | "screensaverSubtitleAlign"
  | "screensaverSubtitlePosX"
  | "screensaverSubtitlePosY"
  | "screensaverImageEnabled"
  | "screensaverImageHideOnCountdown"
  | "screensaverImagePath"
  | "screensaverImageSize"
  | "screensaverImageOpacity"
  | "screensaverImagePosX"
  | "screensaverImagePosY"
>;

export function extractScreensaverOverlays(
  style: VisorStyleConfig
): ScreensaverOverlaysSnapshot {
  return {
    screensaverTextEnabled: style.screensaverTextEnabled,
    screensaverTextHideOnCountdown: style.screensaverTextHideOnCountdown,
    screensaverText: style.screensaverText,
    screensaverTextFontFamily: style.screensaverTextFontFamily,
    screensaverTextFontSize: style.screensaverTextFontSize,
    screensaverTextLineHeight: style.screensaverTextLineHeight,
    screensaverTextColor: style.screensaverTextColor,
    screensaverTextGradientEnabled: style.screensaverTextGradientEnabled,
    screensaverTextGradientEndColor: style.screensaverTextGradientEndColor,
    screensaverTextGradientAngle: style.screensaverTextGradientAngle,
    screensaverTextCurve: style.screensaverTextCurve,
    screensaverTextRotation: style.screensaverTextRotation,
    screensaverTextBold: style.screensaverTextBold,
    screensaverTextShadow: style.screensaverTextShadow,
    screensaverTextShadowColor: style.screensaverTextShadowColor,
    screensaverTextStrokeEnabled: style.screensaverTextStrokeEnabled,
    screensaverTextStrokeColor: style.screensaverTextStrokeColor,
    screensaverTextStrokeWidth: style.screensaverTextStrokeWidth,
    screensaverTextBgEnabled: style.screensaverTextBgEnabled,
    screensaverTextAlign: style.screensaverTextAlign,
    screensaverTextPosX: style.screensaverTextPosX,
    screensaverTextPosY: style.screensaverTextPosY,
    screensaverSubtitleEnabled: style.screensaverSubtitleEnabled,
    screensaverSubtitleHideOnCountdown: style.screensaverSubtitleHideOnCountdown,
    screensaverSubtitle: style.screensaverSubtitle,
    screensaverSubtitleFontFamily: style.screensaverSubtitleFontFamily,
    screensaverSubtitleFontSize: style.screensaverSubtitleFontSize,
    screensaverSubtitleLineHeight: style.screensaverSubtitleLineHeight,
    screensaverSubtitleColor: style.screensaverSubtitleColor,
    screensaverSubtitleGradientEnabled: style.screensaverSubtitleGradientEnabled,
    screensaverSubtitleGradientEndColor: style.screensaverSubtitleGradientEndColor,
    screensaverSubtitleGradientAngle: style.screensaverSubtitleGradientAngle,
    screensaverSubtitleCurve: style.screensaverSubtitleCurve,
    screensaverSubtitleBold: style.screensaverSubtitleBold,
    screensaverSubtitleShadow: style.screensaverSubtitleShadow,
    screensaverSubtitleShadowColor: style.screensaverSubtitleShadowColor,
    screensaverSubtitleStrokeEnabled: style.screensaverSubtitleStrokeEnabled,
    screensaverSubtitleStrokeColor: style.screensaverSubtitleStrokeColor,
    screensaverSubtitleStrokeWidth: style.screensaverSubtitleStrokeWidth,
    screensaverSubtitleBgEnabled: style.screensaverSubtitleBgEnabled,
    screensaverSubtitleAlign: style.screensaverSubtitleAlign,
    screensaverSubtitlePosX: style.screensaverSubtitlePosX,
    screensaverSubtitlePosY: style.screensaverSubtitlePosY,
    screensaverImageEnabled: style.screensaverImageEnabled,
    screensaverImageHideOnCountdown: style.screensaverImageHideOnCountdown,
    screensaverImagePath: style.screensaverImagePath,
    screensaverImageSize: style.screensaverImageSize,
    screensaverImageOpacity: style.screensaverImageOpacity,
    screensaverImagePosX: style.screensaverImagePosX,
    screensaverImagePosY: style.screensaverImagePosY,
  };
}

export interface CustomThemeMetadata {
  scope: CustomThemeScope;
  mediaPath: string | null;
  gradientEndColor: string;
  gradientAngle: number;
  frameEnabled: boolean;
  framePath: string | null;
  frameOpacity: number;
  screensaverOverlays?: ScreensaverOverlaysSnapshot | null;
}

const THEME_META_PREFIX = "themeMeta:";

export function getThemeScopeForProfile(
  module: StyleModule,
  target: VisorTarget
): CustomThemeScope {
  if (module === "screensaver") return "screensaver";
  if (target === "stage") return "stage";
  if (target === "internal") return "internal";
  return "projector";
}

export function getAllowedBackgroundModesForScope(scope: CustomThemeScope): BackgroundMode[] {
  if (scope === "projector" || scope === "screensaver") {
    return ["solid", "gradient", "image", "video"];
  }
  return ["solid", "gradient"];
}

export function encodeCustomThemeMeta(meta: CustomThemeMetadata): string {
  return `${THEME_META_PREFIX}${JSON.stringify({
    scope: meta.scope,
    mediaPath: meta.mediaPath ?? null,
    gradientEndColor: meta.gradientEndColor || "#1e293b",
    gradientAngle: Number.isFinite(meta.gradientAngle) ? Math.round(meta.gradientAngle) : 135,
    frameEnabled: Boolean(meta.frameEnabled),
    framePath: meta.framePath ?? null,
    frameOpacity: Number.isFinite(meta.frameOpacity)
      ? Math.max(0.1, Math.min(1, meta.frameOpacity))
      : 0.95,
    ...(meta.scope === "screensaver" && meta.screensaverOverlays
      ? { screensaverOverlays: meta.screensaverOverlays }
      : {}),
  })}`;
}

export function decodeCustomThemeMeta(
  preset: Pick<ProjectorStylePreset, "backgroundType" | "backgroundPath">
): CustomThemeMetadata {
  const raw = preset.backgroundPath ?? null;
  if (raw && raw.startsWith(THEME_META_PREFIX)) {
    try {
      const parsed = JSON.parse(raw.slice(THEME_META_PREFIX.length)) as Partial<CustomThemeMetadata>;
      const validScope: CustomThemeScope =
        parsed.scope === "projector" ||
        parsed.scope === "internal" ||
        parsed.scope === "stage" ||
        parsed.scope === "screensaver"
          ? parsed.scope
          : "projector";
      return {
        scope: validScope,
        mediaPath: typeof parsed.mediaPath === "string" && parsed.mediaPath ? parsed.mediaPath : null,
        gradientEndColor:
          typeof parsed.gradientEndColor === "string" && parsed.gradientEndColor
            ? parsed.gradientEndColor
            : "#1e293b",
        gradientAngle: Number.isFinite(parsed.gradientAngle) ? Number(parsed.gradientAngle) : 135,
        frameEnabled: Boolean(parsed.frameEnabled),
        framePath: typeof parsed.framePath === "string" && parsed.framePath ? parsed.framePath : null,
        frameOpacity: Number.isFinite(parsed.frameOpacity)
          ? Math.max(0.1, Math.min(1, Number(parsed.frameOpacity)))
          : 0.95,
        screensaverOverlays:
          validScope === "screensaver" &&
          parsed.screensaverOverlays &&
          typeof parsed.screensaverOverlays === "object"
            ? (parsed.screensaverOverlays as ScreensaverOverlaysSnapshot)
            : null,
      };
    } catch {
      // Fall through to legacy decoding
    }
  }

  const grad = decodeGradientPath(raw);
  return {
    scope: "projector",
    mediaPath:
      preset.backgroundType === "image" || preset.backgroundType === "video" ? raw : null,
    gradientEndColor: grad.gradientEndColor,
    gradientAngle: grad.gradientAngle,
    frameEnabled: false,
    framePath: null,
    frameOpacity: 0.95,
  };
}

export function buildPatchFromCustomTheme(
  preset: ProjectorStylePreset,
  targetScope: CustomThemeScope
): Partial<VisorStyleConfig> {
  const meta = decodeCustomThemeMeta(preset);
  const allowedModes = getAllowedBackgroundModesForScope(targetScope);
  const bgType = allowedModes.includes(preset.backgroundType) ? preset.backgroundType : "solid";
  const allowFrame = targetScope !== "stage";

  const base: Partial<VisorStyleConfig> = {
    backgroundType: bgType,
    backgroundColor: preset.backgroundColor,
    gradientEndColor: meta.gradientEndColor,
    gradientAngle: meta.gradientAngle,
    backgroundPath:
      bgType === "image" || bgType === "video" ? meta.mediaPath : null,
    backgroundOverlayOpacity: preset.backgroundOverlayOpacity,
    backgroundBlur: preset.backgroundBlur,
    ...(allowFrame
      ? {
          frameEnabled: meta.frameEnabled,
          framePath: meta.framePath,
          frameOpacity: meta.frameOpacity,
        }
      : {}),
  };

  if (targetScope === "screensaver") {
    return {
      ...base,
      ...(meta.screensaverOverlays ? meta.screensaverOverlays : {}),
    };
  }

  return {
    ...base,
    textColor: preset.textColor,
    accentColor: preset.accentColor,
    fontFamily: preset.fontFamily || "Montserrat",
    ...(preset.songBaseFontSize >= 24 && preset.songBaseFontSize <= 160
      ? { fontSize: preset.songBaseFontSize }
      : {}),
    bold: Boolean(preset.bold),
    shadowEnabled: Boolean(preset.shadowEnabled),
    shadowColor: preset.shadowColor || "#000000",
    strokeEnabled: Boolean(preset.strokeEnabled),
    strokeColor: preset.strokeColor || "#000000",
    strokeWidth: Math.max(1, Math.min(6, preset.strokeWidth || 2)),
  };
}

export function serializeThemeSnapshot(
  style: VisorStyleConfig,
  scope: CustomThemeScope
): string {
  const base: Record<string, unknown> = {
    bgType: style.backgroundType,
    bg: style.backgroundColor.toLowerCase(),
    gradEnd: style.backgroundType === "gradient" ? style.gradientEndColor.toLowerCase() : "",
    gradAngle: style.backgroundType === "gradient" ? style.gradientAngle : 0,
    media:
      style.backgroundType === "image" || style.backgroundType === "video"
        ? (style.backgroundPath ?? null)
        : null,
    overlay:
      style.backgroundType === "image" || style.backgroundType === "video"
        ? Math.round(style.backgroundOverlayOpacity * 100)
        : 0,
    blur:
      style.backgroundType === "image" || style.backgroundType === "video"
        ? style.backgroundBlur
        : 0,
    frame:
      scope !== "stage" && style.frameEnabled
        ? {
            path: style.framePath || BUILTIN_FRAMES[0].path,
            opacity: Math.round(style.frameOpacity * 100),
          }
        : null,
  };
  if (scope === "screensaver") {
    base.overlays = extractScreensaverOverlays(style);
  } else {
    base.text = style.textColor.toLowerCase();
    base.accent = style.accentColor.toLowerCase();
    base.font = style.fontFamily;
    base.fontSize = style.fontSize;
    base.bold = Boolean(style.bold);
    base.shadow = style.shadowEnabled ? style.shadowColor.toLowerCase() : null;
    base.stroke = style.strokeEnabled
      ? { color: style.strokeColor.toLowerCase(), width: style.strokeWidth }
      : null;
  }
  return JSON.stringify(base);
}

let builtinBackgroundsBaseDir: string | null = null;

/**
 * Strips Windows extended-length path prefixes (`\\?\C:\...` or `\\?\UNC\...`)
 * returned by Rust's canonicalized `resource_dir()` so `convertFileSrc` produces
 * a clean `asset://` URL that WebView2 and Tauri's asset scope resolve reliably.
 */
export function stripWindowsExtendedPrefix(rawPath: string): string {
  if (rawPath.startsWith("\\\\?\\UNC\\")) {
    return `\\\\${rawPath.slice("\\\\?\\UNC\\".length)}`;
  }
  if (rawPath.startsWith("\\\\?\\")) {
    return rawPath.slice("\\\\?\\".length);
  }
  return rawPath;
}

/**
 * Normalizes a Tauri `resourceDir()` value into the `backgrounds` base directory.
 */
export function computeBuiltinBackgroundsDir(rawResourceDir: string | null | undefined): string | null {
  if (!rawResourceDir || !rawResourceDir.trim()) return null;
  const normalized = stripWindowsExtendedPrefix(rawResourceDir.trim()).replace(/[\\/]+$/, "");
  if (!normalized) return null;
  const sep = normalized.includes("\\") ? "\\" : "/";
  return `${normalized}${sep}backgrounds`;
}

/** Test hook to override the resolved builtin backgrounds base directory. */
export function _setBuiltinBackgroundsBaseDirForTests(dir: string | null): void {
  builtinBackgroundsBaseDir = dir;
}

/**
 * Resolves Tauri's bundled `Resources/backgrounds` directory once at startup in production
 * so built-in videos and images stream directly from disk via `asset://` instead of
 * Brotli-decompressing from inside the executable.
 */
export async function initBuiltinBackgroundsDir(): Promise<void> {
  if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) return;
  try {
    const dir = await resourceDir();
    builtinBackgroundsBaseDir = computeBuiltinBackgroundsDir(dir);
  } catch {
    builtinBackgroundsBaseDir = null;
  }
}

export function resolveMediaAssetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("/backgrounds/")) {
    if (builtinBackgroundsBaseDir) {
      const rel = path.slice("/backgrounds/".length);
      const sep = builtinBackgroundsBaseDir.includes("\\") ? "\\" : "/";
      const normalizedRel = sep === "\\" ? rel.replace(/\//g, "\\") : rel;
      const fullPath = `${builtinBackgroundsBaseDir}${sep}${normalizedRel}`;
      try {
        return convertFileSrc(fullPath);
      } catch {
        return encodeURI(path);
      }
    }
    return encodeURI(path);
  }
  if (path.startsWith("/frames/")) {
    if (builtinBackgroundsBaseDir) {
      const rel = path.slice("/frames/".length);
      const sep = builtinBackgroundsBaseDir.includes("\\") ? "\\" : "/";
      const framesBase = builtinBackgroundsBaseDir.replace(/[\\/]backgrounds$/, `${sep}frames`);
      const normalizedRel = sep === "\\" ? rel.replace(/\//g, "\\") : rel;
      const fullPath = `${framesBase}${sep}${normalizedRel}`;
      try {
        return convertFileSrc(fullPath);
      } catch {
        return encodeURI(path);
      }
    }
    return encodeURI(path);
  }
  if (
    path.startsWith("http://") ||
    path.startsWith("https://") ||
    path.startsWith("data:") ||
    path.startsWith("blob:") ||
    path.startsWith("asset:")
  ) {
    return encodeURI(path);
  }
  try {
    return convertFileSrc(stripWindowsExtendedPrefix(path));
  } catch {
    return path;
  }
}

export function getHexLuminance(hex: string): number {
  const clean = (hex || "").trim().replace(/^#/, "");
  let r = 0;
  let g = 0;
  let b = 0;
  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16);
    g = parseInt(clean[1] + clean[1], 16);
    b = parseInt(clean[2] + clean[2], 16);
  } else if (clean.length === 6) {
    r = parseInt(clean.slice(0, 2), 16);
    g = parseInt(clean.slice(2, 4), 16);
    b = parseInt(clean.slice(4, 6), 16);
  } else {
    return 0;
  }
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return 0;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function resolveSlideProgressBarColors(
  style: Pick<
    VisorStyleConfig,
    "backgroundType" | "backgroundColor" | "gradientEndColor" | "textColor"
  >
): { isLightBackground: boolean; fill: string; track: string } {
  let isLightBackground = false;
  if (style.backgroundType === "solid") {
    isLightBackground = getHexLuminance(style.backgroundColor) > 0.6;
  } else if (style.backgroundType === "gradient") {
    const avg =
      (getHexLuminance(style.backgroundColor) + getHexLuminance(style.gradientEndColor)) / 2;
    isLightBackground = avg > 0.6;
  } else {
    // For image/video backgrounds, infer light vs dark from configured text color
    isLightBackground = getHexLuminance(style.textColor) < 0.45;
  }

  return isLightBackground
    ? {
        isLightBackground: true,
        fill: "rgba(0, 0, 0, 0.85)",
        track: "rgba(0, 0, 0, 0.14)",
      }
    : {
        isLightBackground: false,
        fill: "rgba(255, 255, 255, 0.9)",
        track: "rgba(255, 255, 255, 0.18)",
      };
}

export function resolveProjectionFontClass(fontFamily: string): string {
  switch (fontFamily) {
    case "Montserrat":
      return "font-projection-montserrat";
    case "Plus Jakarta Sans":
      return "font-projection-jakarta";
    case "Lato":
      return "font-projection-lato";
    case "Lora":
      return "font-projection-lora";
    case "Outfit":
      return "font-projection-outfit";
    case "Dancing Script":
      return "font-projection-dancing";
    case "Changa One":
      return "font-projection-changa";
    case "Mea Culpa":
      return "font-projection-mea-culpa";
    default:
      return "font-projection-system";
  }
}

export function getAllowedBackgroundModes(
  module: StyleModule,
  target: VisorTarget
): BackgroundMode[] {
  if (module === "screensaver") {
    return ["solid", "gradient", "image", "video"];
  }
  if (target === "projector") {
    return ["solid", "gradient", "image", "video"];
  }
  // Internal & Stage for Hymnal/Bible: solid & gradient only (no image/video)
  return ["solid", "gradient"];
}

export function getAllowedTargetsForModule(module: StyleModule): VisorTarget[] {
  if (module === "bible" || module === "alerts") {
    return ["internal", "projector"];
  }
  return ["internal", "projector", "stage"];
}

export function makeProfileKey(module: StyleModule, target: VisorTarget): StyleProfileKey {
  if ((module === "bible" || module === "alerts") && target === "stage") {
    return `${module}_projector` as StyleProfileKey;
  }
  return `${module}_${target}` as StyleProfileKey;
}

export function buildBackgroundCss(style: {
  backgroundType: BackgroundMode;
  backgroundColor: string;
  gradientEndColor?: string;
  gradientAngle?: number;
}): React.CSSProperties {
  if (style.backgroundType === "gradient") {
    const end = style.gradientEndColor || "#1e293b";
    const angle = Number.isFinite(style.gradientAngle) ? style.gradientAngle : 135;
    return {
      backgroundImage: `linear-gradient(${angle}deg, ${style.backgroundColor}, ${end})`,
      backgroundColor: style.backgroundColor,
    };
  }
  return { backgroundColor: style.backgroundColor };
}

function parseBundle(raw: string | null | undefined): StoredStyleBundleV2 {
  if (!raw) return { version: 2, profiles: {} };
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed && parsed.version === 2 && parsed.profiles && typeof parsed.profiles === "object") {
      return parsed as unknown as StoredStyleBundleV2;
    }
    // Legacy v1 flat internal style -> migrate gracefully into hymnal_internal & bible_internal
    return {
      version: 2,
      profiles: {
        hymnal_internal: parsed as Partial<VisorStyleConfig>,
        bible_internal: parsed as Partial<VisorStyleConfig>,
      },
    };
  } catch {
    return { version: 2, profiles: {} };
  }
}

const BASE_DEFAULTS: VisorStyleConfig = {
  backgroundColor: "#090d16",
  gradientEndColor: "#1e293b",
  gradientAngle: 135,
  textColor: "#ffffff",
  accentColor: "#f59e0b",
  fontFamily: "Montserrat",
  fontSize: 56,
  songBaseFontSize: 56,
  bibleBaseFontSize: 46,
  bold: false,
  shadowEnabled: false,
  shadowColor: "#000000",
  strokeEnabled: false,
  strokeColor: "#000000",
  strokeWidth: 2,
  overflowMode: "auto_fit",
  wordWrap: true,
  enforceMaxCharsPerLine: false,
  splitLongSlides: false,
  showSectionHeader: false,
  showSlideCounter: false,
  showSlideProgressBar: false,
  showAutoplayCountdown: false,
  showCredits: false,
  showBibleReference: false,
  showBibleInlineTitle: false,
  showBibleSectionTitle: false,
  showBibleSubtitleOnEverySlide: false,
  showStageTone: false,
  showStageChords: false,
  showStageClock: false,
  showStageNextSlide: false,
  backgroundType: "solid",
  backgroundPath: null,
  backgroundOverlayOpacity: 0.35,
  backgroundBlur: 0,
  backgroundVideoCrossfade: true,
  backgroundVideoTransition: "crossfade",
  screensaverTextEnabled: false,
  screensaverText: "",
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
  screensaverTextHideOnCountdown: false,
  screensaverSubtitleEnabled: false,
  screensaverSubtitleHideOnCountdown: false,
  screensaverSubtitle: "",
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
  screensaverImageEnabled: false,
  screensaverImageHideOnCountdown: false,
  screensaverImagePath: null,
  screensaverImageSize: 22,
  screensaverImageOpacity: 100,
  screensaverImagePosX: 50,
  screensaverImagePosY: 25,
  frameEnabled: false,
  framePath: BUILTIN_FRAMES[0].path,
  frameOpacity: 1,
};

/**
 * Factory default style for every Module × Visor profile:
 * Tema "Noche" (#090d16, texto blanco, acento ámbar) with all switches & checkboxes unchecked.
 */
const FACTORY_PROFILE_DEFAULTS: Record<StyleProfileKey, Partial<VisorStyleConfig>> = {
  hymnal_internal: { fontSize: 56, songBaseFontSize: 56 },
  hymnal_projector: { fontSize: 56, songBaseFontSize: 56 },
  hymnal_stage: { fontSize: 42, songBaseFontSize: 42 },
  bible_internal: { fontSize: 46, bibleBaseFontSize: 46 },
  bible_projector: { fontSize: 46, bibleBaseFontSize: 46 },
  alerts_internal: { fontSize: 52, songBaseFontSize: 52 },
  alerts_projector: { fontSize: 52, songBaseFontSize: 52 },
  screensaver_internal: {},
  screensaver_projector: {},
  screensaver_stage: {},
};

function getDefaultProfileFor(
  _prefs: ProjectorPreferences,
  module: StyleModule,
  target: VisorTarget
): VisorStyleConfig {
  const key = makeProfileKey(module, target);
  const specific = FACTORY_PROFILE_DEFAULTS[key] ?? {};
  const allowed = getAllowedBackgroundModes(module, target);
  const bgType = specific.backgroundType ?? BASE_DEFAULTS.backgroundType;
  const clampedBgType: BackgroundMode = allowed.includes(bgType) ? bgType : "solid";

  return {
    ...BASE_DEFAULTS,
    ...specific,
    backgroundType: clampedBgType,
    backgroundPath:
      clampedBgType === "image" || clampedBgType === "video"
        ? (specific.backgroundPath ?? null)
        : null,
  };
}

const VIDEO_EXT_RE = /\.(mp4|webm|mov|mkv|m4v)(\?.*)?$/i;
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|svg|avif|bmp)(\?.*)?$/i;

export function isVideoAssetPath(path: string | null | undefined): boolean {
  return typeof path === "string" && VIDEO_EXT_RE.test(path.trim());
}

export function isImageAssetPath(path: string | null | undefined): boolean {
  return typeof path === "string" && IMAGE_EXT_RE.test(path.trim());
}

function sanitizeMediaPathForMode(
  mode: BackgroundMode,
  path: string | null | undefined
): string | null {
  if (mode === "solid" || mode === "gradient") return null;
  if (!path || typeof path !== "string") return null;
  const trimmed = path.trim();
  if (!trimmed || trimmed.startsWith("gradient:")) return null;
  if (mode === "image" && isVideoAssetPath(trimmed)) return null;
  if (mode === "video" && isImageAssetPath(trimmed)) return null;
  return trimmed;
}

export function resolveModuleStyle(
  prefs: ProjectorPreferences,
  module: StyleModule,
  target: VisorTarget
): VisorStyleConfig {
  const defaults = getDefaultProfileFor(prefs, module, target);
  const bundle = parseBundle(prefs.internalStyleJson);
  const key = makeProfileKey(module, target);
  const saved = bundle.profiles[key];
  if (!saved) return defaults;

  const allowed = getAllowedBackgroundModes(module, target);
  const merged: VisorStyleConfig = {
    ...defaults,
    ...saved,
    backgroundPath:
      saved.backgroundPath !== undefined ? saved.backgroundPath : defaults.backgroundPath,
  };
  if (!allowed.includes(merged.backgroundType)) {
    merged.backgroundType = "solid";
  }
  merged.backgroundPath = sanitizeMediaPathForMode(merged.backgroundType, merged.backgroundPath);
  // Keep fontSize / songBaseFontSize / bibleBaseFontSize in sync
  if (module === "bible") {
    merged.fontSize = saved.fontSize ?? saved.bibleBaseFontSize ?? defaults.fontSize;
    merged.bibleBaseFontSize = merged.fontSize;
  } else {
    merged.fontSize = saved.fontSize ?? saved.songBaseFontSize ?? defaults.fontSize;
    merged.songBaseFontSize = merged.fontSize;
  }
  return merged;
}

export function applyModuleStyleToPreferences(
  prefs: ProjectorPreferences,
  module: StyleModule,
  target: VisorTarget,
  patch: Partial<VisorStyleConfig>
): ProjectorPreferences {
  const allowed = getAllowedBackgroundModes(module, target);
  const current = resolveModuleStyle(prefs, module, target);
  const nextStyle: VisorStyleConfig = {
    ...current,
    ...patch,
  };

  if (patch.fontSize !== undefined) {
    if (module === "bible") nextStyle.bibleBaseFontSize = patch.fontSize;
    else nextStyle.songBaseFontSize = patch.fontSize;
  } else if (patch.songBaseFontSize !== undefined && module !== "bible") {
    nextStyle.fontSize = patch.songBaseFontSize;
  } else if (patch.bibleBaseFontSize !== undefined && module === "bible") {
    nextStyle.fontSize = patch.bibleBaseFontSize;
  }

  if (!allowed.includes(nextStyle.backgroundType)) {
    nextStyle.backgroundType = "solid";
  }
  nextStyle.backgroundPath = sanitizeMediaPathForMode(
    nextStyle.backgroundType,
    nextStyle.backgroundPath
  );

  const bundle = parseBundle(prefs.internalStyleJson);
  const key = makeProfileKey(module, target);
  bundle.profiles[key] = nextStyle;

  const updated: ProjectorPreferences = {
    ...prefs,
    internalStyleJson: JSON.stringify(bundle),
  };

  // Mirror projector primary fields for backward compatibility with SQLite columns
  if (module === "hymnal" && target === "projector") {
    updated.backgroundColor = nextStyle.backgroundColor;
    updated.textColor = nextStyle.textColor;
    updated.accentColor = nextStyle.accentColor;
    updated.fontFamily = nextStyle.fontFamily;
    updated.songBaseFontSize = nextStyle.fontSize;
    updated.bold = nextStyle.bold;
    updated.shadowEnabled = nextStyle.shadowEnabled;
    updated.shadowColor = nextStyle.shadowColor;
    updated.strokeEnabled = nextStyle.strokeEnabled;
    updated.strokeColor = nextStyle.strokeColor;
    updated.strokeWidth = nextStyle.strokeWidth;
    updated.hymnalOverflowMode = nextStyle.overflowMode;
    updated.hymnalWordWrap = nextStyle.wordWrap;
    updated.backgroundType = nextStyle.backgroundType === "gradient" ? "solid" : nextStyle.backgroundType;
    updated.backgroundPath = nextStyle.backgroundPath;
    updated.backgroundOverlayOpacity = nextStyle.backgroundOverlayOpacity;
    updated.backgroundBlur = nextStyle.backgroundBlur;
  } else if (module === "bible" && target === "projector") {
    updated.bibleBaseFontSize = nextStyle.fontSize;
    updated.bibleOverflowMode =
      nextStyle.overflowMode === "scroll_sync" ? "scroll_sync" : "auto_paginate";
  } else if (module === "screensaver" && target === "projector") {
    updated.screensaverType =
      nextStyle.backgroundType === "gradient" ? "solid" : nextStyle.backgroundType;
    updated.screensaverPath = nextStyle.backgroundPath;
  }

  return updated;
}

/**
 * Resets a single visor (`target`) of `module` when `target` is provided,
 * or ALL visors belonging to `module` when `target` is omitted.
 * Never affects other modules or sibling visors when `target` is specified.
 */
export function resetModuleStyleInPreferences(
  prefs: ProjectorPreferences,
  module: StyleModule,
  target?: VisorTarget
): ProjectorPreferences {
  const bundle = parseBundle(prefs.internalStyleJson);
  const targetsToReset: VisorTarget[] = target
    ? [target]
    : getAllowedTargetsForModule(module);

  for (const t of targetsToReset) {
    const key = makeProfileKey(module, t);
    delete bundle.profiles[key];
  }
  const factory = getDefaultProfileFor(prefs, module, target ?? "projector");

  const updated: ProjectorPreferences = {
    ...prefs,
    internalStyleJson: JSON.stringify(bundle),
  };

  // Only mirror SQLite legacy projector columns when resetting the projector visor (or all)
  const touchesProjector = targetsToReset.includes("projector");
  if (touchesProjector) {
    if (module === "hymnal") {
      updated.backgroundColor = factory.backgroundColor;
      updated.textColor = factory.textColor;
      updated.accentColor = factory.accentColor;
      updated.fontFamily = factory.fontFamily;
      updated.songBaseFontSize = factory.fontSize;
      updated.bold = factory.bold;
      updated.shadowEnabled = factory.shadowEnabled;
      updated.strokeEnabled = factory.strokeEnabled;
      updated.hymnalWordWrap = factory.wordWrap;
      updated.backgroundType = "solid";
      updated.backgroundPath = null;
    } else if (module === "bible") {
      updated.bibleBaseFontSize = factory.fontSize;
    } else if (module === "screensaver") {
      updated.screensaverType = "solid";
      updated.screensaverPath = null;
    }
  }

  return updated;
}

export function styleMatchesBuiltinTheme(
  style: Pick<
    VisorStyleConfig,
    | "backgroundType"
    | "backgroundColor"
    | "gradientEndColor"
    | "gradientAngle"
    | "backgroundPath"
    | "textColor"
    | "accentColor"
    | "frameEnabled"
  >,
  preset: BuiltinStylePreset,
  options?: { ignoreTextColors?: boolean }
): boolean {
  if (style.backgroundType !== preset.backgroundType) return false;
  if (style.frameEnabled) return false;
  if (
    !options?.ignoreTextColors &&
    (style.textColor.toLowerCase() !== preset.textColor.toLowerCase() ||
      style.accentColor.toLowerCase() !== preset.accentColor.toLowerCase())
  ) {
    return false;
  }
  if (preset.backgroundType === "solid") {
    return style.backgroundColor.toLowerCase() === preset.backgroundColor.toLowerCase();
  }
  if (preset.backgroundType === "gradient") {
    return (
      style.backgroundColor.toLowerCase() === preset.backgroundColor.toLowerCase() &&
      style.gradientEndColor.toLowerCase() === preset.gradientEndColor.toLowerCase() &&
      style.gradientAngle === preset.gradientAngle
    );
  }
  return (style.backgroundPath ?? null) === (preset.backgroundPath ?? null);
}

export function styleMatchesCustomPreset(
  style: VisorStyleConfig,
  preset: ProjectorStylePreset,
  options?: { ignoreTextColors?: boolean; ignoreFrame?: boolean }
): boolean {
  if (style.backgroundType !== preset.backgroundType) return false;
  const meta = decodeCustomThemeMeta(preset);

  if (meta.scope === "screensaver" && meta.screensaverOverlays) {
    if (
      JSON.stringify(extractScreensaverOverlays(style)) !==
      JSON.stringify(meta.screensaverOverlays)
    ) {
      return false;
    }
  }

  if (!options?.ignoreFrame) {
    const styleFrameOn = Boolean(style.frameEnabled);
    const metaFrameOn = Boolean(meta.frameEnabled);
    if (styleFrameOn !== metaFrameOn) return false;
    if (styleFrameOn) {
      const styleFramePath = style.framePath || BUILTIN_FRAMES[0].path;
      const metaFramePath = meta.framePath || BUILTIN_FRAMES[0].path;
      if (styleFramePath !== metaFramePath) return false;
      if (Math.round(style.frameOpacity * 100) !== Math.round(meta.frameOpacity * 100)) {
        return false;
      }
    }
  }

  if (!options?.ignoreTextColors) {
    if (
      style.textColor.toLowerCase() !== preset.textColor.toLowerCase() ||
      style.accentColor.toLowerCase() !== preset.accentColor.toLowerCase()
    ) {
      return false;
    }
    if ((style.fontFamily || "Montserrat") !== (preset.fontFamily || "Montserrat")) {
      return false;
    }
    if (
      preset.songBaseFontSize >= 24 &&
      preset.songBaseFontSize <= 160 &&
      style.fontSize !== preset.songBaseFontSize
    ) {
      return false;
    }
    if (Boolean(style.bold) !== Boolean(preset.bold)) return false;
    if (Boolean(style.shadowEnabled) !== Boolean(preset.shadowEnabled)) return false;
    if (
      style.shadowEnabled &&
      style.shadowColor.toLowerCase() !== (preset.shadowColor || "#000000").toLowerCase()
    ) {
      return false;
    }
    if (Boolean(style.strokeEnabled) !== Boolean(preset.strokeEnabled)) return false;
    if (
      style.strokeEnabled &&
      (style.strokeColor.toLowerCase() !== (preset.strokeColor || "#000000").toLowerCase() ||
        style.strokeWidth !== Math.max(1, Math.min(6, preset.strokeWidth || 2)))
    ) {
      return false;
    }
  }

  if (preset.backgroundType === "solid") {
    return style.backgroundColor.toLowerCase() === preset.backgroundColor.toLowerCase();
  }
  if (preset.backgroundType === "gradient") {
    return (
      style.backgroundColor.toLowerCase() === preset.backgroundColor.toLowerCase() &&
      style.gradientEndColor.toLowerCase() === meta.gradientEndColor.toLowerCase() &&
      style.gradientAngle === meta.gradientAngle
    );
  }
  return (
    (style.backgroundPath ?? null) === (meta.mediaPath ?? null) &&
    Math.round(style.backgroundOverlayOpacity * 100) ===
      Math.round(preset.backgroundOverlayOpacity * 100) &&
    style.backgroundBlur === preset.backgroundBlur
  );
}

export const ALL_STYLE_PROFILE_ENTRIES: {
  key: StyleProfileKey;
  module: StyleModule;
  target: VisorTarget;
}[] = [
  { key: "hymnal_internal", module: "hymnal", target: "internal" },
  { key: "hymnal_projector", module: "hymnal", target: "projector" },
  { key: "hymnal_stage", module: "hymnal", target: "stage" },
  { key: "bible_internal", module: "bible", target: "internal" },
  { key: "bible_projector", module: "bible", target: "projector" },
  { key: "alerts_internal", module: "alerts", target: "internal" },
  { key: "alerts_projector", module: "alerts", target: "projector" },
  { key: "screensaver_internal", module: "screensaver", target: "internal" },
  { key: "screensaver_projector", module: "screensaver", target: "projector" },
  { key: "screensaver_stage", module: "screensaver", target: "stage" },
];

export interface ExportedStylesBundle {
  format: "himnario-styles-bundle";
  version: 1;
  exportedAt: string;
  slideTransition?: SlideTransitionStyle;
  profiles: Record<StyleProfileKey, VisorStyleConfig>;
  customPresets?: Omit<ProjectorStyleInput, "uuid">[];
}

export const MAX_STYLES_IMPORT_BYTES = 512 * 1024;
const MAX_IMPORTED_CUSTOM_PRESETS = 50;
const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const SAFE_FONT_RE = /^[A-Za-z0-9\s\-_]{1,60}$/;

function sanitizeHexColor(val: unknown, fallback: string): string {
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (HEX_COLOR_RE.test(trimmed)) return trimmed;
  }
  return fallback;
}

function sanitizeNumber(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val === "number" && Number.isFinite(val)) {
    return Math.max(min, Math.min(max, val));
  }
  return fallback;
}

function sanitizeBoolean(val: unknown, fallback: boolean): boolean {
  return typeof val === "boolean" ? val : fallback;
}

function sanitizeFontFamily(val: unknown, fallback: string): string {
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (PROJECTION_FONTS.includes(trimmed) || SAFE_FONT_RE.test(trimmed)) {
      return trimmed;
    }
  }
  return fallback;
}

function sanitizeBackgroundMode(val: unknown, fallback: BackgroundMode): BackgroundMode {
  if (val === "solid" || val === "gradient" || val === "image" || val === "video") {
    return val;
  }
  return fallback;
}

function sanitizeOverflowMode(
  val: unknown,
  fallback: "auto_fit" | "auto_paginate" | "scroll_sync"
): "auto_fit" | "auto_paginate" | "scroll_sync" {
  if (val === "auto_fit" || val === "auto_paginate" || val === "scroll_sync") {
    return val;
  }
  return fallback;
}

/**
 * Only allows built-in `/backgrounds/...` assets or safe `gradient:...` encodings.
 * Strips private local filesystem paths (e.g. `/Users/...`, `C:\...`) and external URLs.
 */
function sanitizePortableBackground(
  bgType: BackgroundMode,
  rawPath: unknown
): { backgroundType: BackgroundMode; backgroundPath: string | null } {
  if (bgType === "solid") {
    return { backgroundType: "solid", backgroundPath: null };
  }
  if (bgType === "gradient") {
    if (typeof rawPath === "string" && rawPath.startsWith("gradient:")) {
      const decoded = decodeGradientPath(rawPath);
      const safeEnd = sanitizeHexColor(decoded.gradientEndColor, "#1e293b");
      const safeAngle = sanitizeNumber(decoded.gradientAngle, 0, 360, 135);
      return {
        backgroundType: "gradient",
        backgroundPath: encodeGradientPath(safeEnd, safeAngle),
      };
    }
    return { backgroundType: "gradient", backgroundPath: null };
  }
  if (typeof rawPath === "string") {
    const trimmed = rawPath.trim();
    if (
      trimmed.startsWith("/backgrounds/") &&
      !trimmed.includes("..") &&
      !/["'()\\<>\r\n]/.test(trimmed)
    ) {
      return { backgroundType: bgType, backgroundPath: trimmed };
    }
  }
  // Private local disk path or external URL -> fall back safely to solid
  return { backgroundType: "solid", backgroundPath: null };
}

function sanitizePortableMediaPath(rawPath: unknown): string | null {
  if (typeof rawPath !== "string") return null;
  const trimmed = rawPath.trim();
  if (
    trimmed.startsWith("/backgrounds/") &&
    !trimmed.includes("..") &&
    !/["'()\\<>\r\n]/.test(trimmed)
  ) {
    return trimmed;
  }
  return null;
}

/**
 * Sanitizes a custom theme preset's backgroundType & backgroundPath (including `themeMeta:` JSON)
 * for portable JSON export/import: preserves scope, gradient, built-in frames, screensaver overlays,
 * and built-in `/backgrounds/...` media while stripping private local disk paths.
 */
function sanitizePortableCustomPresetBackground(
  bgType: BackgroundMode,
  rawPath: unknown
): { backgroundType: BackgroundMode; backgroundPath: string | null } {
  const pathStr = typeof rawPath === "string" ? rawPath : null;
  const meta = decodeCustomThemeMeta({ backgroundType: bgType, backgroundPath: pathStr });

  let finalBgType: BackgroundMode = bgType;
  let safeMediaPath: string | null = null;
  if (bgType === "image" || bgType === "video") {
    safeMediaPath = sanitizePortableMediaPath(meta.mediaPath);
    if (!safeMediaPath) {
      finalBgType = "solid";
    }
  }

  const safeFramePath =
    meta.frameEnabled &&
    meta.framePath &&
    BUILTIN_FRAMES.some((f) => f.path === meta.framePath)
      ? meta.framePath
      : null;

  let safeOverlays: ScreensaverOverlaysSnapshot | null = null;
  if (meta.scope === "screensaver" && meta.screensaverOverlays) {
    safeOverlays = {
      ...meta.screensaverOverlays,
      screensaverImagePath: sanitizePortableMediaPath(
        meta.screensaverOverlays.screensaverImagePath
      ),
    };
  }

  return {
    backgroundType: finalBgType,
    backgroundPath: encodeCustomThemeMeta({
      scope: meta.scope,
      mediaPath: safeMediaPath,
      gradientEndColor: sanitizeHexColor(meta.gradientEndColor, "#1e293b"),
      gradientAngle: sanitizeNumber(meta.gradientAngle, 0, 360, 135),
      frameEnabled: Boolean(meta.frameEnabled && safeFramePath),
      framePath: safeFramePath,
      frameOpacity: sanitizeNumber(meta.frameOpacity, 0.1, 1, 0.95),
      screensaverOverlays: safeOverlays,
    }),
  };
}

function sanitizeVisorStyleConfig(
  candidate: Record<string, unknown>,
  base: VisorStyleConfig
): VisorStyleConfig {
  const rawBgType = sanitizeBackgroundMode(candidate.backgroundType, base.backgroundType);
  const { backgroundType, backgroundPath } = sanitizePortableBackground(
    rawBgType,
    candidate.backgroundPath
  );

  return {
    backgroundColor: sanitizeHexColor(candidate.backgroundColor, base.backgroundColor),
    gradientEndColor: sanitizeHexColor(candidate.gradientEndColor, base.gradientEndColor),
    gradientAngle: sanitizeNumber(candidate.gradientAngle, 0, 360, base.gradientAngle),
    textColor: sanitizeHexColor(candidate.textColor, base.textColor),
    accentColor: sanitizeHexColor(candidate.accentColor, base.accentColor),
    fontFamily: sanitizeFontFamily(candidate.fontFamily, base.fontFamily),
    fontSize: sanitizeNumber(candidate.fontSize, 16, 160, base.fontSize),
    songBaseFontSize: sanitizeNumber(candidate.songBaseFontSize, 16, 160, base.songBaseFontSize),
    bibleBaseFontSize: sanitizeNumber(candidate.bibleBaseFontSize, 16, 160, base.bibleBaseFontSize),
    bold: sanitizeBoolean(candidate.bold, base.bold),
    shadowEnabled: sanitizeBoolean(candidate.shadowEnabled, base.shadowEnabled),
    shadowColor: sanitizeHexColor(candidate.shadowColor, base.shadowColor),
    strokeEnabled: sanitizeBoolean(candidate.strokeEnabled, base.strokeEnabled),
    strokeColor: sanitizeHexColor(candidate.strokeColor, base.strokeColor),
    strokeWidth: sanitizeNumber(candidate.strokeWidth, 0, 12, base.strokeWidth),
    overflowMode: sanitizeOverflowMode(candidate.overflowMode, base.overflowMode),
    wordWrap: sanitizeBoolean(candidate.wordWrap, base.wordWrap),
    enforceMaxCharsPerLine: sanitizeBoolean(
      candidate.enforceMaxCharsPerLine,
      base.enforceMaxCharsPerLine
    ),
    splitLongSlides: sanitizeBoolean(candidate.splitLongSlides, base.splitLongSlides),
    showSectionHeader: sanitizeBoolean(candidate.showSectionHeader, base.showSectionHeader),
    showSlideCounter: sanitizeBoolean(candidate.showSlideCounter, base.showSlideCounter),
    showSlideProgressBar: sanitizeBoolean(
      candidate.showSlideProgressBar,
      base.showSlideProgressBar
    ),
    showAutoplayCountdown: sanitizeBoolean(
      candidate.showAutoplayCountdown,
      base.showAutoplayCountdown
    ),
    showCredits: sanitizeBoolean(candidate.showCredits, base.showCredits),
    showBibleReference: sanitizeBoolean(candidate.showBibleReference, base.showBibleReference),
    showBibleInlineTitle: sanitizeBoolean(
      candidate.showBibleInlineTitle,
      base.showBibleInlineTitle
    ),
    showBibleSectionTitle: sanitizeBoolean(
      candidate.showBibleSectionTitle,
      base.showBibleSectionTitle
    ),
    showBibleSubtitleOnEverySlide: sanitizeBoolean(
      candidate.showBibleSubtitleOnEverySlide,
      base.showBibleSubtitleOnEverySlide
    ),
    showStageTone: sanitizeBoolean(candidate.showStageTone, base.showStageTone),
    showStageChords: sanitizeBoolean(candidate.showStageChords, base.showStageChords),
    showStageClock: sanitizeBoolean(candidate.showStageClock, base.showStageClock),
    showStageNextSlide: sanitizeBoolean(candidate.showStageNextSlide, base.showStageNextSlide),
    backgroundType,
    backgroundPath,
    backgroundOverlayOpacity: sanitizeNumber(
      candidate.backgroundOverlayOpacity,
      0,
      1,
      base.backgroundOverlayOpacity
    ),
    backgroundBlur: sanitizeNumber(candidate.backgroundBlur, 0, 30, base.backgroundBlur),
    backgroundVideoCrossfade: sanitizeBoolean(
      candidate.backgroundVideoCrossfade,
      base.backgroundVideoCrossfade
    ),
    backgroundVideoTransition:
      candidate.backgroundVideoTransition === "trim" ||
      candidate.backgroundVideoTransition === "cut" ||
      candidate.backgroundVideoTransition === "crossfade"
        ? candidate.backgroundVideoTransition
        : base.backgroundVideoTransition,
    screensaverTextEnabled: sanitizeBoolean(
      candidate.screensaverTextEnabled,
      base.screensaverTextEnabled
    ),
    screensaverTextHideOnCountdown: sanitizeBoolean(
      candidate.screensaverTextHideOnCountdown,
      base.screensaverTextHideOnCountdown
    ),
    screensaverText:
      typeof candidate.screensaverText === "string"
        ? candidate.screensaverText.slice(0, 500)
        : base.screensaverText,
    screensaverTextFontFamily: sanitizeFontFamily(
      candidate.screensaverTextFontFamily,
      base.screensaverTextFontFamily
    ),
    screensaverTextFontSize: sanitizeNumber(
      candidate.screensaverTextFontSize,
      16,
      140,
      base.screensaverTextFontSize
    ),
    screensaverTextLineHeight: sanitizeNumber(
      candidate.screensaverTextLineHeight,
      0.8,
      2.5,
      base.screensaverTextLineHeight
    ),
    screensaverTextColor: sanitizeHexColor(
      candidate.screensaverTextColor,
      base.screensaverTextColor
    ),
    screensaverTextGradientEnabled: sanitizeBoolean(
      candidate.screensaverTextGradientEnabled,
      base.screensaverTextGradientEnabled
    ),
    screensaverTextGradientEndColor: sanitizeHexColor(
      candidate.screensaverTextGradientEndColor,
      base.screensaverTextGradientEndColor
    ),
    screensaverTextGradientAngle: sanitizeNumber(
      candidate.screensaverTextGradientAngle,
      0,
      360,
      base.screensaverTextGradientAngle
    ),
    screensaverTextCurve: sanitizeNumber(
      candidate.screensaverTextCurve,
      -100,
      100,
      base.screensaverTextCurve
    ),
    screensaverTextRotation: sanitizeNumber(
      candidate.screensaverTextRotation,
      -180,
      180,
      base.screensaverTextRotation
    ),
    screensaverTextBold: sanitizeBoolean(
      candidate.screensaverTextBold,
      base.screensaverTextBold
    ),
    screensaverTextShadow: sanitizeBoolean(
      candidate.screensaverTextShadow,
      base.screensaverTextShadow
    ),
    screensaverTextShadowColor: sanitizeHexColor(
      candidate.screensaverTextShadowColor,
      base.screensaverTextShadowColor
    ),
    screensaverTextStrokeEnabled: sanitizeBoolean(
      candidate.screensaverTextStrokeEnabled,
      base.screensaverTextStrokeEnabled
    ),
    screensaverTextStrokeColor: sanitizeHexColor(
      candidate.screensaverTextStrokeColor,
      base.screensaverTextStrokeColor
    ),
    screensaverTextStrokeWidth: sanitizeNumber(
      candidate.screensaverTextStrokeWidth,
      1,
      10,
      base.screensaverTextStrokeWidth
    ),
    screensaverTextBgEnabled: sanitizeBoolean(
      candidate.screensaverTextBgEnabled,
      base.screensaverTextBgEnabled
    ),
    screensaverTextAlign:
      candidate.screensaverTextAlign === "left" ||
      candidate.screensaverTextAlign === "center" ||
      candidate.screensaverTextAlign === "right"
        ? candidate.screensaverTextAlign
        : base.screensaverTextAlign,
    screensaverTextPosX: sanitizeNumber(
      candidate.screensaverTextPosX,
      5,
      95,
      base.screensaverTextPosX
    ),
    screensaverTextPosY: sanitizeNumber(
      candidate.screensaverTextPosY,
      5,
      95,
      base.screensaverTextPosY
    ),
    screensaverSubtitleEnabled: sanitizeBoolean(
      candidate.screensaverSubtitleEnabled,
      base.screensaverSubtitleEnabled
    ),
    screensaverSubtitleHideOnCountdown: sanitizeBoolean(
      candidate.screensaverSubtitleHideOnCountdown,
      base.screensaverSubtitleHideOnCountdown
    ),
    screensaverSubtitle:
      typeof candidate.screensaverSubtitle === "string"
        ? candidate.screensaverSubtitle.slice(0, 500)
        : base.screensaverSubtitle,
    screensaverSubtitleFontFamily: sanitizeFontFamily(
      candidate.screensaverSubtitleFontFamily,
      base.screensaverSubtitleFontFamily
    ),
    screensaverSubtitleFontSize: sanitizeNumber(
      candidate.screensaverSubtitleFontSize,
      12,
      120,
      base.screensaverSubtitleFontSize
    ),
    screensaverSubtitleLineHeight: sanitizeNumber(
      candidate.screensaverSubtitleLineHeight,
      0.8,
      2.5,
      base.screensaverSubtitleLineHeight
    ),
    screensaverSubtitleColor: sanitizeHexColor(
      candidate.screensaverSubtitleColor,
      base.screensaverSubtitleColor
    ),
    screensaverSubtitleGradientEnabled: sanitizeBoolean(
      candidate.screensaverSubtitleGradientEnabled,
      base.screensaverSubtitleGradientEnabled
    ),
    screensaverSubtitleGradientEndColor: sanitizeHexColor(
      candidate.screensaverSubtitleGradientEndColor,
      base.screensaverSubtitleGradientEndColor
    ),
    screensaverSubtitleGradientAngle: sanitizeNumber(
      candidate.screensaverSubtitleGradientAngle,
      0,
      360,
      base.screensaverSubtitleGradientAngle
    ),
    screensaverSubtitleCurve: sanitizeNumber(
      candidate.screensaverSubtitleCurve,
      -100,
      100,
      base.screensaverSubtitleCurve
    ),
    screensaverSubtitleBold: sanitizeBoolean(
      candidate.screensaverSubtitleBold,
      base.screensaverSubtitleBold
    ),
    screensaverSubtitleShadow: sanitizeBoolean(
      candidate.screensaverSubtitleShadow,
      base.screensaverSubtitleShadow
    ),
    screensaverSubtitleShadowColor: sanitizeHexColor(
      candidate.screensaverSubtitleShadowColor,
      base.screensaverSubtitleShadowColor
    ),
    screensaverSubtitleStrokeEnabled: sanitizeBoolean(
      candidate.screensaverSubtitleStrokeEnabled,
      base.screensaverSubtitleStrokeEnabled
    ),
    screensaverSubtitleStrokeColor: sanitizeHexColor(
      candidate.screensaverSubtitleStrokeColor,
      base.screensaverSubtitleStrokeColor
    ),
    screensaverSubtitleStrokeWidth: sanitizeNumber(
      candidate.screensaverSubtitleStrokeWidth,
      1,
      10,
      base.screensaverSubtitleStrokeWidth
    ),
    screensaverSubtitleBgEnabled: sanitizeBoolean(
      candidate.screensaverSubtitleBgEnabled,
      base.screensaverSubtitleBgEnabled
    ),
    screensaverSubtitleAlign:
      candidate.screensaverSubtitleAlign === "left" ||
      candidate.screensaverSubtitleAlign === "center" ||
      candidate.screensaverSubtitleAlign === "right"
        ? candidate.screensaverSubtitleAlign
        : base.screensaverSubtitleAlign,
    screensaverSubtitlePosX: sanitizeNumber(
      candidate.screensaverSubtitlePosX,
      5,
      95,
      base.screensaverSubtitlePosX
    ),
    screensaverSubtitlePosY: sanitizeNumber(
      candidate.screensaverSubtitlePosY,
      5,
      95,
      base.screensaverSubtitlePosY
    ),
    screensaverImageEnabled: sanitizeBoolean(
      candidate.screensaverImageEnabled,
      base.screensaverImageEnabled
    ),
    screensaverImageHideOnCountdown: sanitizeBoolean(
      candidate.screensaverImageHideOnCountdown,
      base.screensaverImageHideOnCountdown
    ),
    screensaverImagePath:
      typeof candidate.screensaverImagePath === "string" &&
      candidate.screensaverImagePath.startsWith("/backgrounds/")
        ? candidate.screensaverImagePath
        : base.screensaverImagePath,
    screensaverImageSize: sanitizeNumber(
      candidate.screensaverImageSize,
      5,
      60,
      base.screensaverImageSize
    ),
    screensaverImageOpacity: sanitizeNumber(
      candidate.screensaverImageOpacity,
      10,
      100,
      base.screensaverImageOpacity
    ),
    screensaverImagePosX: sanitizeNumber(
      candidate.screensaverImagePosX,
      5,
      95,
      base.screensaverImagePosX
    ),
    screensaverImagePosY: sanitizeNumber(
      candidate.screensaverImagePosY,
      5,
      95,
      base.screensaverImagePosY
    ),
    frameEnabled: sanitizeBoolean(candidate.frameEnabled, base.frameEnabled),
    framePath:
      typeof candidate.framePath === "string" &&
      BUILTIN_FRAMES.some((f) => f.path === candidate.framePath)
        ? candidate.framePath
        : base.framePath,
    frameOpacity: sanitizeNumber(candidate.frameOpacity, 0.1, 1, base.frameOpacity),
  };
}

export function buildExportedStylesBundle(
  prefs: ProjectorPreferences,
  options?: {
    slideTransition?: SlideTransitionStyle;
    customPresets?: ProjectorStylePreset[];
  }
): ExportedStylesBundle {
  const profiles = {} as Record<StyleProfileKey, VisorStyleConfig>;
  for (const entry of ALL_STYLE_PROFILE_ENTRIES) {
    const resolved = resolveModuleStyle(prefs, entry.module, entry.target);
    const { backgroundType, backgroundPath } = sanitizePortableBackground(
      resolved.backgroundType,
      resolved.backgroundPath
    );
    profiles[entry.key] = {
      ...resolved,
      backgroundType,
      backgroundPath,
      screensaverImagePath:
        resolved.screensaverImagePath &&
        resolved.screensaverImagePath.startsWith("/backgrounds/")
          ? resolved.screensaverImagePath
          : null,
    };
  }

  const customPresets: Omit<ProjectorStyleInput, "uuid">[] | undefined =
    options?.customPresets && options.customPresets.length > 0
      ? options.customPresets.slice(0, MAX_IMPORTED_CUSTOM_PRESETS).map((p) => {
          const { backgroundType, backgroundPath } = sanitizePortableCustomPresetBackground(
            p.backgroundType,
            p.backgroundPath
          );
          return {
            name: p.name,
            isDefault: false,
            backgroundColor: p.backgroundColor,
            textColor: p.textColor,
            accentColor: p.accentColor,
            fontFamily: p.fontFamily,
            songBaseFontSize: p.songBaseFontSize,
            bibleBaseFontSize: p.bibleBaseFontSize,
            bold: p.bold,
            shadowEnabled: p.shadowEnabled,
            shadowColor: p.shadowColor,
            strokeEnabled: p.strokeEnabled,
            strokeColor: p.strokeColor,
            strokeWidth: p.strokeWidth,
            backgroundType,
            backgroundPath,
            backgroundOverlayOpacity: p.backgroundOverlayOpacity,
            backgroundBlur: p.backgroundBlur,
          };
        })
      : undefined;

  return {
    format: "himnario-styles-bundle",
    version: 1,
    exportedAt: new Date().toISOString(),
    ...(options?.slideTransition ? { slideTransition: options.slideTransition } : {}),
    profiles,
    ...(customPresets ? { customPresets } : {}),
  };
}

export interface ImportedStylesResult {
  nextPreferences: ProjectorPreferences;
  importedProfileCount: number;
  slideTransition?: SlideTransitionStyle;
  customPresets: Omit<ProjectorStyleInput, "uuid">[];
}

const VALID_SLIDE_TRANSITIONS: SlideTransitionStyle[] = [
  "fade",
  "slide-up",
  "zoom",
  "blur",
  "none",
];

export function parseAndApplyImportedStylesBundle(
  rawJson: string,
  currentPrefs: ProjectorPreferences
): ImportedStylesResult {
  if (rawJson.length > MAX_STYLES_IMPORT_BYTES) {
    throw new Error(tCurrent("visorStyles.importFileTooLarge"));
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error(tCurrent("visorStyles.importInvalidJson"));
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(tCurrent("visorStyles.importInvalidStructure"));
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format && obj.format !== "himnario-styles-bundle") {
    throw new Error(tCurrent("visorStyles.importInvalidFormat"));
  }

  const rawProfiles = obj.profiles;
  if (!rawProfiles || typeof rawProfiles !== "object" || Array.isArray(rawProfiles)) {
    throw new Error(tCurrent("visorStyles.importMissingProfiles"));
  }

  let nextPrefs = { ...currentPrefs };
  let importedProfileCount = 0;

  for (const entry of ALL_STYLE_PROFILE_ENTRIES) {
    const candidate = (rawProfiles as Record<string, unknown>)[entry.key];
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) continue;
    const base = resolveModuleStyle(nextPrefs, entry.module, entry.target);
    const sanitized = sanitizeVisorStyleConfig(candidate as Record<string, unknown>, base);
    nextPrefs = applyModuleStyleToPreferences(nextPrefs, entry.module, entry.target, sanitized);
    importedProfileCount += 1;
  }

  if (importedProfileCount === 0) {
    throw new Error(tCurrent("visorStyles.importNoValidProfiles"));
  }

  const slideTransition =
    typeof obj.slideTransition === "string" &&
    VALID_SLIDE_TRANSITIONS.includes(obj.slideTransition as SlideTransitionStyle)
      ? (obj.slideTransition as SlideTransitionStyle)
      : undefined;

  const customPresets: Omit<ProjectorStyleInput, "uuid">[] = Array.isArray(obj.customPresets)
    ? obj.customPresets
        .slice(0, MAX_IMPORTED_CUSTOM_PRESETS)
        .filter(
          (p): p is Record<string, unknown> =>
            Boolean(
              p &&
                typeof p === "object" &&
                !Array.isArray(p) &&
                typeof (p as Record<string, unknown>).name === "string"
            )
        )
        .map((p) => {
          const rawBgType = sanitizeBackgroundMode(p.backgroundType, "solid");
          const { backgroundType, backgroundPath } = sanitizePortableCustomPresetBackground(
            rawBgType,
            p.backgroundPath
          );
          return {
            name: String(p.name).trim().slice(0, 80),
            isDefault: false,
            backgroundColor: sanitizeHexColor(p.backgroundColor, "#090d16"),
            textColor: sanitizeHexColor(p.textColor, "#ffffff"),
            accentColor: sanitizeHexColor(p.accentColor, "#f59e0b"),
            fontFamily: sanitizeFontFamily(p.fontFamily, "Montserrat"),
            songBaseFontSize: sanitizeNumber(p.songBaseFontSize, 16, 160, 52),
            bibleBaseFontSize: sanitizeNumber(p.bibleBaseFontSize, 16, 160, 44),
            bold: sanitizeBoolean(p.bold, false),
            shadowEnabled: sanitizeBoolean(p.shadowEnabled, true),
            shadowColor: sanitizeHexColor(p.shadowColor, "#000000"),
            strokeEnabled: sanitizeBoolean(p.strokeEnabled, false),
            strokeColor: sanitizeHexColor(p.strokeColor, "#000000"),
            strokeWidth: sanitizeNumber(p.strokeWidth, 0, 12, 2),
            backgroundType,
            backgroundPath,
            backgroundOverlayOpacity: sanitizeNumber(p.backgroundOverlayOpacity, 0, 1, 0.35),
            backgroundBlur: sanitizeNumber(p.backgroundBlur, 0, 30, 0),
          };
        })
        .filter((p) => p.name.length > 0)
    : [];

  return {
    nextPreferences: nextPrefs,
    importedProfileCount,
    slideTransition,
    customPresets,
  };
}
