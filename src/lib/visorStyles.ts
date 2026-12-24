import { convertFileSrc } from "@tauri-apps/api/core";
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
}

interface StoredStyleBundleV2 {
  version: 2;
  profiles: Partial<Record<StyleProfileKey, Partial<VisorStyleConfig>>>;
}

export interface BuiltinBackgroundVideo {
  id: string;
  label: string;
  path: string;
}

export const BUILTIN_BACKGROUND_VIDEOS: BuiltinBackgroundVideo[] = [
  { id: "noche_esferica", label: "Noche Esférica", path: "/backgrounds/noche esferica.mp4" },
  { id: "nubes", label: "Nubes", path: "/backgrounds/nubes.mp4" },
  { id: "oro_fino", label: "Oro Fino", path: "/backgrounds/oro fino.mp4" },
  { id: "ventisca", label: "Ventisca", path: "/backgrounds/ventisca.mp4" },
  { id: "animado_5", label: "Animado", path: "/backgrounds/animado_5.mp4" },
];

export const BUILTIN_BACKGROUND_IMAGES: BuiltinBackgroundVideo[] = [
  { id: "img_amanecer", label: "Amanecer", path: "/backgrounds/images/amanecer.jpg" },
  { id: "img_montanas", label: "Montañas", path: "/backgrounds/images/montanas.jpg" },
  { id: "img_cielo_estrellado", label: "Cielo Estrellado", path: "/backgrounds/images/cielo-estrellado.jpg" },
  { id: "img_aguas", label: "Aguas Tranquilas", path: "/backgrounds/images/aguas.jpg" },
  { id: "img_luz_dorada", label: "Luz Dorada", path: "/backgrounds/images/luz-dorada.jpg" },
];

export const PROJECTION_FONTS = [
  "Montserrat",
  "Plus Jakarta Sans",
  "Lato",
  "Lora",
  "Outfit",
  "Dancing Script",
  "Changa One",
  "Sistema",
];

export interface BuiltinStylePreset {
  id: string;
  label: string;
  backgroundType: BackgroundMode;
  backgroundColor: string;
  gradientEndColor: string;
  gradientAngle: number;
  backgroundPath?: string | null;
  backgroundOverlayOpacity?: number;
  backgroundBlur?: number;
  textColor: string;
  accentColor: string;
  shadowEnabled: boolean;
  strokeEnabled: boolean;
}

export const BUILTIN_STYLE_PRESETS: BuiltinStylePreset[] = [
  {
    id: "classic_night",
    label: "Noche",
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
    label: "Santuario",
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
    label: "Santidad",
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
    label: "Aguas",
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
    label: "Oro",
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
    label: "La Sangre",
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
    label: "Adoración",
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
    label: "Bosque",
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
    label: "Cielo Profundo",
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
    label: "Atardecer",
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
    label: "Aurora Real",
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
    label: "Bosque Vivo",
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
    label: "Luz Dorada",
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
    label: "Mar Sereno",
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
    label: "Amanecer",
    backgroundType: "image",
    backgroundPath: "/backgrounds/images/amanecer.jpg",
    backgroundColor: "#1e293b",
    gradientEndColor: "#0f172a",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.4,
    backgroundBlur: 0,
    textColor: "#ffffff",
    accentColor: "#fde047",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "img_theme_montanas",
    label: "Montañas",
    backgroundType: "image",
    backgroundPath: "/backgrounds/images/montanas.jpg",
    backgroundColor: "#0f172a",
    gradientEndColor: "#1e293b",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.45,
    backgroundBlur: 0,
    textColor: "#ffffff",
    accentColor: "#38bdf8",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "img_theme_cielo",
    label: "Cielo Estrellado",
    backgroundType: "image",
    backgroundPath: "/backgrounds/images/cielo-estrellado.jpg",
    backgroundColor: "#020617",
    gradientEndColor: "#0f172a",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.35,
    backgroundBlur: 0,
    textColor: "#f8fafc",
    accentColor: "#a5b4fc",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "img_theme_aguas",
    label: "Aguas Tranquilas",
    backgroundType: "image",
    backgroundPath: "/backgrounds/images/aguas.jpg",
    backgroundColor: "#082f49",
    gradientEndColor: "#0c4a6e",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.4,
    backgroundBlur: 0,
    textColor: "#ffffff",
    accentColor: "#7dd3fc",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "img_theme_luz",
    label: "Luz Dorada",
    backgroundType: "image",
    backgroundPath: "/backgrounds/images/luz-dorada.jpg",
    backgroundColor: "#451a03",
    gradientEndColor: "#78350f",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.35,
    backgroundBlur: 0,
    textColor: "#fffbeb",
    accentColor: "#fcd34d",
    shadowEnabled: true,
    strokeEnabled: false,
  },
];

export const BUILTIN_VIDEO_THEMES: BuiltinStylePreset[] = [
  {
    id: "vid_theme_noche_esferica",
    label: "Noche Esférica",
    backgroundType: "video",
    backgroundPath: "/backgrounds/noche esferica.mp4",
    backgroundColor: "#090d16",
    gradientEndColor: "#1e293b",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.35,
    backgroundBlur: 0,
    textColor: "#ffffff",
    accentColor: "#38bdf8",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "vid_theme_nubes",
    label: "Nubes",
    backgroundType: "video",
    backgroundPath: "/backgrounds/nubes.mp4",
    backgroundColor: "#0c4a6e",
    gradientEndColor: "#1e3a8a",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.4,
    backgroundBlur: 0,
    textColor: "#ffffff",
    accentColor: "#bae6fd",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "vid_theme_oro_fino",
    label: "Oro Fino",
    backgroundType: "video",
    backgroundPath: "/backgrounds/oro fino.mp4",
    backgroundColor: "#451a03",
    gradientEndColor: "#78350f",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.35,
    backgroundBlur: 0,
    textColor: "#ffffff",
    accentColor: "#fde047",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "vid_theme_ventisca",
    label: "Ventisca",
    backgroundType: "video",
    backgroundPath: "/backgrounds/ventisca.mp4",
    backgroundColor: "#0f172a",
    gradientEndColor: "#334155",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.4,
    backgroundBlur: 0,
    textColor: "#ffffff",
    accentColor: "#e0f2fe",
    shadowEnabled: true,
    strokeEnabled: false,
  },
  {
    id: "vid_theme_animado",
    label: "Animado",
    backgroundType: "video",
    backgroundPath: "/backgrounds/animado_5.mp4",
    backgroundColor: "#1e1b4b",
    gradientEndColor: "#312e81",
    gradientAngle: 135,
    backgroundOverlayOpacity: 0.35,
    backgroundBlur: 0,
    textColor: "#ffffff",
    accentColor: "#f59e0b",
    shadowEnabled: true,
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

export function resolveMediaAssetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("/") || path.startsWith("http://") || path.startsWith("https://")) {
    return encodeURI(path);
  }
  try {
    return convertFileSrc(path);
  } catch {
    return path;
  }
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
  wordWrap: false,
  enforceMaxCharsPerLine: false,
  splitLongSlides: false,
  showSectionHeader: false,
  showSlideCounter: false,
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
  if (merged.backgroundType === "solid" || merged.backgroundType === "gradient") {
    merged.backgroundPath = null;
  }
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
  if (nextStyle.backgroundType === "solid" || nextStyle.backgroundType === "gradient") {
    nextStyle.backgroundPath = null;
  }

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
 * Resets ALL visors belonging to `module` (internal, projector, and stage when applicable)
 * back to factory Tema "Noche" with all options unchecked, without affecting other modules.
 */
export function resetModuleStyleInPreferences(
  prefs: ProjectorPreferences,
  module: StyleModule,
  _target?: VisorTarget
): ProjectorPreferences {
  const bundle = parseBundle(prefs.internalStyleJson);
  for (const t of getAllowedTargetsForModule(module)) {
    const key = makeProfileKey(module, t);
    delete bundle.profiles[key];
  }
  const factory = getDefaultProfileFor(prefs, module, "projector");

  const updated: ProjectorPreferences = {
    ...prefs,
    internalStyleJson: JSON.stringify(bundle),
  };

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
  >,
  preset: BuiltinStylePreset
): boolean {
  if (style.backgroundType !== preset.backgroundType) return false;
  if (
    style.textColor.toLowerCase() !== preset.textColor.toLowerCase() ||
    style.accentColor.toLowerCase() !== preset.accentColor.toLowerCase()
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
  style: Pick<
    VisorStyleConfig,
    | "backgroundType"
    | "backgroundColor"
    | "gradientEndColor"
    | "gradientAngle"
    | "backgroundPath"
    | "textColor"
    | "accentColor"
  >,
  preset: ProjectorStylePreset
): boolean {
  if (style.backgroundType !== preset.backgroundType) return false;
  if (
    style.textColor.toLowerCase() !== preset.textColor.toLowerCase() ||
    style.accentColor.toLowerCase() !== preset.accentColor.toLowerCase()
  ) {
    return false;
  }
  if (preset.backgroundType === "solid") {
    return style.backgroundColor.toLowerCase() === preset.backgroundColor.toLowerCase();
  }
  if (preset.backgroundType === "gradient") {
    const { gradientEndColor, gradientAngle } = decodeGradientPath(preset.backgroundPath);
    return (
      style.backgroundColor.toLowerCase() === preset.backgroundColor.toLowerCase() &&
      style.gradientEndColor.toLowerCase() === gradientEndColor.toLowerCase() &&
      style.gradientAngle === gradientAngle
    );
  }
  return (style.backgroundPath ?? null) === (preset.backgroundPath ?? null);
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
    };
  }

  const customPresets: Omit<ProjectorStyleInput, "uuid">[] | undefined =
    options?.customPresets && options.customPresets.length > 0
      ? options.customPresets.slice(0, MAX_IMPORTED_CUSTOM_PRESETS).map((p) => {
          const { backgroundType, backgroundPath } = sanitizePortableBackground(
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
    throw new Error("El archivo de estilos excede el tamaño máximo permitido (512 KB).");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("El archivo no contiene un JSON válido.");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("El archivo JSON no tiene una estructura de estilos válida.");
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format && obj.format !== "himnario-styles-bundle") {
    throw new Error("El archivo JSON no corresponde a un paquete de estilos de Himnario Desktop.");
  }

  const rawProfiles = obj.profiles;
  if (!rawProfiles || typeof rawProfiles !== "object" || Array.isArray(rawProfiles)) {
    throw new Error("El archivo JSON no contiene la sección 'profiles' con estilos.");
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
    throw new Error("No se encontró ningún perfil de estilo válido para importar en el archivo.");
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
          const { backgroundType, backgroundPath } = sanitizePortableBackground(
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
