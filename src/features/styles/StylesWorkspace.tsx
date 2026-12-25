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

const SAMPLE_SONG_SLIDE = {
  id: "preview-song-1",
  kind: "lyric" as const,
  section: "Coro",
  title: "Cuán Grande es Él",
  text: "// Mi corazón entona la canción,\n¡Cuán grande es Él! ¡Cuán grande es Él! //",
  chordText: "[G]// Mi corazón en[C]tona la canción,\n¡Cuán grande es [G]Él! [D]¡Cuán grande es [G]Él! //",
  tone: "G",
  footerCredits: "Stuart K. Hine • CCLI #14181",
  licenseRequired: true,
};

const SAMPLE_NEXT_SLIDE = {
  id: "preview-song-2",
  kind: "lyric" as const,
  section: "Estrofa 2",
  title: "Cuán Grande es Él",
  text: "Cuando recuerdo del amor divino\nQue desde el cielo al Salvador envió",
};

const SAMPLE_BIBLE_SLIDE = {
  id: "preview-bible-1",
  kind: "bible" as const,
  section: "Juan 3:16",
  title: "Juan 3:16",
  subtitle: "De tal manera amó Dios al mundo",
  bibleCode: "RV1960",
  isSectionStart: true,
  text: "Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.",
  footerCredits: "Reina-Valera 1960 • Licencia de uso local",
  licenseRequired: true,
};

const SAMPLE_ALERT_SLIDE = {
  id: "preview-alert-1",
  kind: "alert" as const,
  section: "Silenciar teléfonos",
  title: "Silenciar teléfonos",
  text: "Por favor, pon tu teléfono celular en silencio o modo vibración durante el culto.",
};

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

const MODULE_META: {
  id: StyleModule;
  label: string;
  description: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: "hymnal",
    label: "Himnario",
    description: "Canciones, letras y acordes",
    icon: Music,
  },
  {
    id: "bible",
    label: "Biblia",
    description: "Lecturas y versículos",
    icon: BookOpen,
  },
  {
    id: "alerts",
    label: "Alertas",
    description: "Avisos y anuncios en pantalla",
    icon: Bell,
  },
  {
    id: "screensaver",
    label: "Salvapantallas",
    description: "Fondo en espera para todos los visores",
    icon: Sparkles,
  },
];

const TARGET_META: Record<
  VisorTarget,
  { label: string; shortLabel: string; icon: React.FC<{ className?: string }> }
> = {
  internal: { label: "Visor Interno", shortLabel: "Interno", icon: LayoutGrid },
  projector: { label: "Visor Externo", shortLabel: "Externo", icon: Monitor },
  stage: { label: "Visor Retorno", shortLabel: "Retorno", icon: Radio },
};

const BG_MODE_META: Record<
  BackgroundMode,
  { label: string; icon: React.FC<{ className?: string }> }
> = {
  solid: { label: "Sólido", icon: LayoutGrid },
  gradient: { label: "Degradado", icon: Blend },
  image: { label: "Imagen", icon: ImageIcon },
  video: { label: "Video", icon: Film },
};

export const StylesWorkspace: React.FC = () => {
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
    () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    []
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
        showErrorDialog("Error al guardar estilo", err);
      });
    } else {
      saveTimerRef.current = window.setTimeout(() => {
        const latest = useProjectionStore.getState().preferences;
        void api.savePreferences(latest, false).catch((err) => {
          showErrorDialog("Error al guardar estilo", err);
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
          ? [{ name: "Imágenes", extensions: ["png", "jpg", "jpeg", "webp", "gif"] }]
          : [{ name: "Videos", extensions: ["mp4", "webm", "mov", "mkv"] }],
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
          ? [{ name: "Imágenes", extensions: ["png", "jpg", "jpeg", "webp", "gif"] }]
          : [{ name: "Videos", extensions: ["mp4", "webm", "mov", "mkv"] }],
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
        "Falta archivo multimedia",
        `Selecciona o sube ${themeFormBgType === "video" ? "un video" : "una imagen"} para este tema.`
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
          a.name.localeCompare(b.name, "es")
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
        editingThemeUuid ? "Tema actualizado" : "Tema guardado",
        `"${saved.name}" quedó disponible en tus temas.`
      );
    } catch (err) {
      showErrorDialog("No se pudo guardar el tema", err);
    } finally {
      savingStyleRef.current = false;
      setSavingStyle(false);
    }
  };

  const handleDeleteCustomStyle = async (style: ProjectorStylePreset) => {
    const ok = await confirmAction({
      title: `¿Eliminar tema "${style.name}"?`,
      description: "Este tema de colores personalizado se eliminará permanentemente de tu cuenta.",
      confirmLabel: "Eliminar",
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await api.deleteProjectorStyle(style.uuid);
      setCustomStyles(customStyles.filter((s) => s.uuid !== style.uuid));
      notifySuccess("Tema eliminado", `"${style.name}" fue eliminado.`);
    } catch (err) {
      showErrorDialog("No se pudo eliminar el tema", err);
    }
  };

  const handleResetProfile = async () => {
    const moduleLabel = MODULE_META.find((m) => m.id === module)?.label ?? "";
    const targetLabel = TARGET_META[effectiveTarget].label;
    const ok = await confirmAction({
      title: `¿Restablecer ${moduleLabel} · ${targetLabel}?`,
      description: `Solo el perfil de ${moduleLabel} para ${targetLabel} volverá al tema Noche predeterminado. Los demás visores y módulos no se verán afectados.`,
      confirmLabel: "Restablecer",
    });
    if (!ok) return;
    try {
      await runWithLoading(
        "Restableciendo estilo...",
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
        "Estilo restablecido",
        `${moduleLabel} (${targetLabel}) volvió al tema Noche.`
      );
    } catch (err) {
      showErrorDialog("Error al restablecer estilo", err);
    }
  };

  const previewPayload: LiveProjectionPayload = useMemo(() => {
    const isScreensaver = module === "screensaver";
    const isBible = module === "bible";
    const isAlert = module === "alerts";
    const baseSlide = isScreensaver
      ? null
      : isBible
        ? SAMPLE_BIBLE_SLIDE
        : isAlert
          ? SAMPLE_ALERT_SLIDE
          : SAMPLE_SONG_SLIDE;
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
            : SAMPLE_NEXT_SLIDE,
      slideIndex: 0,
      totalSlides: isScreensaver ? 0 : isAlert ? Math.max(1, formattedSlides.length) : Math.max(4, formattedSlides.length),
      transposeSemitones: 0,
      songTitle: isBible ? "Juan 3:16" : isAlert ? "Silenciar teléfonos" : "Cuán Grande es Él",
      songTone: isBible || isAlert ? null : "G",
      maxCharsPerLine,
      maxLinesPerSlide,
      screensaverLogo,
      preferences,
    };
  }, [
    preferences,
    screensaverLogo,
    module,
    currentStyle.enforceMaxCharsPerLine,
    currentStyle.splitLongSlides,
    maxCharsPerLine,
    maxLinesPerSlide,
  ]);

  const activeModuleMeta = MODULE_META.find((m) => m.id === module)!;
  const handleExportStylesJson = async () => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const outPath = await saveFileDialog({
        defaultPath: `himnario-estilos-${today}.json`,
        filters: [{ name: "Estilos Himnario (.json)", extensions: ["json"] }],
      });
      if (typeof outPath !== "string" || !outPath) return;
      await runWithLoading(
        "Exportando estilos...",
        async () => {
          const bundle = buildExportedStylesBundle(preferences, {
            slideTransition,
            customPresets: customStyles,
          });
          await writeTextFile(outPath, JSON.stringify(bundle, null, 2));
        },
        "Guardando archivo JSON de estilos."
      );
      notifySuccess(
        "Estilos exportados",
        `Se exportaron los 10 perfiles (Himnario, Biblia, Alertas y Salvapantallas en todos los visores)${
          customStyles.length > 0 ? ` y ${customStyles.length} tema(s) personalizado(s)` : ""
        }.`
      );
    } catch (err) {
      showErrorDialog("Error al exportar estilos", err);
    }
  };

  const handleImportStylesJson = async () => {
    try {
      const selected = await openFileDialog({
        multiple: false,
        filters: [{ name: "Estilos Himnario (.json)", extensions: ["json"] }],
      });
      if (typeof selected !== "string" || !selected) return;
      const raw = await readTextFile(selected);
      const result = parseAndApplyImportedStylesBundle(raw, preferences);

      const ok = await confirmAction({
        title: "¿Importar estilos desde JSON?",
        description: `Se aplicarán ${result.importedProfileCount} perfil(es) de estilo para Himnario, Biblia, Alertas y Salvapantallas en sus visores${
          result.customPresets.length > 0
            ? `, más ${result.customPresets.length} tema(s) personalizado(s)`
            : ""
        }. Esto reemplazará tus estilos actuales.`,
        confirmLabel: "Importar estilos",
      });
      if (!ok) return;

      await runWithLoading(
        "Importando estilos...",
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
        "Aplicando perfiles y temas importados."
      );

      notifySuccess(
        "Estilos importados",
        `Se aplicaron ${result.importedProfileCount} perfiles de estilo correctamente.`
      );
    } catch (err) {
      showErrorDialog("Error al importar estilos", err);
    }
  };

  const activeTargetMeta = TARGET_META[effectiveTarget];
  const isScreensaver = module === "screensaver";

  return (
    <div className="page-shell">
      <PageContainer className="flex-1 min-h-0 flex flex-col gap-5 overflow-hidden">
      <PageHeader
        icon={<Palette className="h-5 w-5" />}
        title="Administrador de Estilos"
        subtitle="Configura en tiempo real la apariencia independiente de Himnario, Biblia, Alertas y Salvapantallas por visor"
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
              Importar JSON
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => void handleExportStylesJson()}
            >
              <Download className="h-3.5 w-3.5" />
              Exportar JSON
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
              <CardTitle className="truncate">Vista Previa en Vivo</CardTitle>
              <Badge variant="secondary" className="shrink-0">
                {activeModuleMeta.label} · {activeTargetMeta.shortLabel}
              </Badge>
            </div>

            {/* Sub-selector: Visor Interno / Externo / Retorno (no Retorno for Bible) */}
            <div className="inline-flex rounded-lg border bg-muted/70 dark:bg-black/35 p-0.5 gap-0.5 shrink-0">
              {allowedTargets.map((t) => {
                const meta = TARGET_META[t];
                const Icon = meta.icon;
                const active = effectiveTarget === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTarget(t)}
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
                  <StageCanvas payload={previewPayload} clock={clock} compact />
                ) : (
                  <ProjectionCanvas payload={previewPayload} visorTarget={effectiveTarget} />
                )}
              </div>
            </div>

            <div className="text-center text-[11px] text-muted-foreground shrink-0 pb-1">
              Editando <span className="font-semibold text-foreground">{activeModuleMeta.label}</span>{" "}
              para <span className="font-semibold text-foreground">{activeTargetMeta.label}</span> ·
              cambios aplicados en tiempo real.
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
              <RotateCcw className="h-3 w-3" /> Restablecer
            </Button>
          </CardHeader>

          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 text-xs space-y-3">
            {screensaverLogo?.dataUrl && (
              <div className="rounded-xl border border-primary/25 bg-primary/5 px-3 py-2.5 flex items-start gap-2.5 text-[11px] leading-snug">
                <Info className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 text-muted-foreground">
                  La posición del logo de la iglesia en el salvapantallas se cambia en{" "}
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => openSettingsSection("church")}
                      className="font-semibold text-primary hover:underline"
                    >
                      Configuración → Mi Iglesia
                    </button>
                  ) : (
                    <strong className="text-foreground">Configuración → Mi Iglesia</strong>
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
                  <span>{isScreensaver ? "Fondo del Salvapantallas" : "Fondo y Temas"}</span>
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
                        ? "sólidos"
                        : activeMode === "gradient"
                          ? "degradados"
                          : activeMode === "image"
                            ? "de imagen"
                            : "de video";

                    return (
                      <div className="space-y-1.5 pt-1 border-t border-border/60">
                        <div className="flex items-center justify-between gap-2">
                          <Label className="text-[11px]">Temas {modeLabelPlural}</Label>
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
                            <SlidersHorizontal className="h-3 w-3" /> Administrar
                          </Button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Select value={activePresetId} onValueChange={handleSelectPreset}>
                            <SelectTrigger className="h-8 flex-1 text-xs">
                              <SelectValue placeholder={`Elegir tema ${modeLabelPlural}`} />
                            </SelectTrigger>
                            <SelectContent>
                              {activePresetId === "custom" && (
                                <>
                                  <SelectItem value="custom" className="text-xs font-medium">
                                    Personalizado
                                  </SelectItem>
                                  <SelectSeparator />
                                </>
                              )}
                              <SelectGroup>
                                <SelectLabel className="text-[10px]">Predeterminados</SelectLabel>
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
                                      <span>{preset.label}</span>
                                    </span>
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                              {modeCustoms.length > 0 && (
                                <>
                                  <SelectSeparator />
                                  <SelectGroup>
                                    <SelectLabel className="text-[10px]">Mis temas</SelectLabel>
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
                              <Save className="h-3.5 w-3.5" /> Guardar
                            </Button>
                          )}

                          {matchedCustomStyle && (
                            <>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
                                title={`Editar tema "${matchedCustomStyle.name}"`}
                                onClick={() => openEditThemeDialog(matchedCustomStyle)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
                                title={`Eliminar tema "${matchedCustomStyle.name}"`}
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
                            title="Color inicial"
                          />
                          <span className="text-[11px] font-medium truncate">Color 1</span>
                        </label>
                        <label className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer hover:border-primary/50">
                          <RoundColorPicker
                            value={currentStyle.gradientEndColor}
                            onChange={(val) => updateCurrentStyle({ gradientEndColor: val })}
                            title="Color final"
                          />
                          <span className="text-[11px] font-medium truncate">Color 2</span>
                        </label>
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                          <span>Ángulo del degradado</span>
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
                            ? "Subir video"
                            : "Subir imagen"}
                        </Button>
                        {currentStyle.backgroundPath && (
                          <>
                            <span className="text-[10.5px] text-muted-foreground truncate flex-1 font-mono">
                              {BUILTIN_BACKGROUND_VIDEOS.find(
                                (v) => v.path === currentStyle.backgroundPath
                              )?.label ??
                                BUILTIN_BACKGROUND_IMAGES.find(
                                  (v) => v.path === currentStyle.backgroundPath
                                )?.label ??
                                currentStyle.backgroundPath.split(/[\\/]/).pop()}
                            </span>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-6 w-6 shrink-0"
                              title="Quitar archivo"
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
                            <span>Oscurecimiento</span>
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
                            <span>Desenfoque</span>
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
                            <div className="text-xs font-medium">Transición suave entre loops</div>
                            <p className="text-[10.5px] text-muted-foreground">
                              Aplica un fundido cruzado al reiniciar videos cortos.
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
                            title="Color sólido"
                          />
                          <span className="text-xs font-medium">Color sólido</span>
                        </label>
                      </div>
                    )
                  ) : (
                    <div className="pt-2 border-t border-border/60 space-y-1.5">
                      <Label className="text-[11px]">Colores</Label>
                      <div
                        className={`grid gap-2 ${
                          currentStyle.backgroundType === "solid" ? "grid-cols-3" : "grid-cols-2"
                        }`}
                      >
                        {currentStyle.backgroundType === "solid" && (
                          <label
                            className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors"
                            title={`Fondo: ${currentStyle.backgroundColor.toUpperCase()}`}
                          >
                            <RoundColorPicker
                              value={currentStyle.backgroundColor}
                              onChange={(val) => updateCurrentStyle({ backgroundColor: val })}
                              title="Fondo"
                            />
                            <span className="text-[11px] font-medium truncate">Fondo</span>
                          </label>
                        )}
                        <label
                          className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors"
                          title={`Texto: ${currentStyle.textColor.toUpperCase()}`}
                        >
                          <RoundColorPicker
                            value={currentStyle.textColor}
                            onChange={(val) => updateCurrentStyle({ textColor: val })}
                            title="Texto"
                          />
                          <span className="text-[11px] font-medium truncate">Texto</span>
                        </label>
                        <label
                          className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors"
                          title={`${effectiveTarget === "stage" ? "Acordes" : "Acento"}: ${currentStyle.accentColor.toUpperCase()}`}
                        >
                          <RoundColorPicker
                            value={currentStyle.accentColor}
                            onChange={(val) => updateCurrentStyle({ accentColor: val })}
                            title={effectiveTarget === "stage" ? "Acordes" : "Acento"}
                          />
                          <span className="text-[11px] font-medium truncate">
                            {effectiveTarget === "stage" ? "Acordes" : "Acento"}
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
                      <span>Tipografía y Efectos</span>
                    </AccordionTrigger>
                    <AccordionContent className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label className="text-[11px]">Fuente</Label>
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
                                  {f}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <Label className="text-[11px]">Tamaño de letra</Label>
                            <span className="font-mono text-primary font-semibold tabular-nums">
                              {currentStyle.fontSize}px
                            </span>
                          </div>
                          <Slider
                            min={effectiveTarget === "stage" ? 24 : module === "bible" ? 26 : 28}
                            max={effectiveTarget === "stage" ? 72 : module === "bible" ? 78 : 88}
                            step={1}
                            value={[currentStyle.fontSize]}
                            onValueChange={([val]) => updateCurrentStyle({ fontSize: val })}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center justify-between gap-1.5">
                          <span className="text-[11px] font-medium">Negrita</span>
                          <Switch
                            checked={currentStyle.bold}
                            onCheckedChange={(v) => updateCurrentStyle({ bold: v }, true)}
                          />
                        </div>

                        <div className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-[11px] font-medium truncate">Sombra</span>
                            {currentStyle.shadowEnabled && (
                              <RoundColorPicker
                                size="sm"
                                value={currentStyle.shadowColor}
                                onChange={(val) => updateCurrentStyle({ shadowColor: val })}
                                title="Color de sombra"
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
                            <span className="text-[11px] font-medium truncate">Borde</span>
                            {currentStyle.strokeEnabled && (
                              <RoundColorPicker
                                size="sm"
                                value={currentStyle.strokeColor}
                                onChange={(val) => updateCurrentStyle({ strokeColor: val })}
                                title="Color de borde"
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
                            <span className="font-medium">Grosor del borde</span>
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
                      <span>Ajuste y Rompimiento de Letra</span>
                    </AccordionTrigger>
                    <AccordionContent className="space-y-2.5">
                      <div
                        className="rounded-xl border bg-background/70 px-3 py-2 flex items-center justify-between gap-2"
                        title="Activado: reduce la fuente automáticamente desde tu máximo para que quepa todo sin scroll. Desactivado: mantiene el tamaño fijo y permite desplazar con ↑ / ↓."
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium truncate">Ajuste de línea</div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            Autoajustar tamaño (desactivado usa scroll con ↑ / ↓)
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
                          title={`Fuerza el salto de línea por palabra cuando una línea excede ${maxCharsPerLine} caracteres`}
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium truncate">
                              Forzar límite de caracteres
                            </div>
                            <div className="text-[10px] text-muted-foreground truncate">
                              Máx. {maxCharsPerLine} car./línea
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
                          title={`Divide automáticamente en partes las diapositivas con más de ${maxLinesPerSlide} líneas sin cortar palabras`}
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium truncate">
                              Dividir slides largos
                            </div>
                            <div className="text-[10px] text-muted-foreground truncate">
                              Si supera {maxLinesPerSlide} líneas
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
                      <span>Elementos del Visor</span>
                    </AccordionTrigger>
                    <AccordionContent className="space-y-2">
                      <p className="text-[10.5px] text-muted-foreground">
                        Elige qué elementos se muestran en{" "}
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
                                  label: "Paginación (contador 1/4)",
                                  desc: "Muestra el número de diapositiva actual y total",
                                },
                                {
                                  key: "showSectionHeader" as const,
                                  label: "Etiqueta de sección",
                                  desc: "Muestra Estrofa, Coro, Puente, etc.",
                                },
                                {
                                  key: "showStageTone" as const,
                                  label: "Tono y transposición",
                                  desc: "Insignia del tono actual en la barra superior",
                                },
                                {
                                  key: "showStageChords" as const,
                                  label: "Acordes sobre la letra",
                                  desc: "Muestra los acordes transpuestos encima de cada verso",
                                },
                                {
                                  key: "showStageClock" as const,
                                  label: "Reloj en vivo",
                                  desc: "Hora actual en la esquina superior derecha",
                                },
                                {
                                  key: "showStageNextSlide" as const,
                                  label: "Vista previa siguiente diapositiva",
                                  desc: "Franja inferior con la próxima estrofa",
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
                                  label: "Título al inicio del verso (Libro, Cap:Vers y Versión)",
                                  desc: "Muestra ej. Juan 3:16 · RV1960 al principio de cada versículo (todas las Biblias)",
                                },
                                {
                                  key: "showBibleSectionTitle" as const,
                                  label: "Subtítulo de sección al inicio del verso",
                                  desc: "Solo en Biblias con subtítulos (ej. RV1960). Por defecto solo aparece al cambiar de subtítulo",
                                },
                                {
                                  key: "showBibleSubtitleOnEverySlide" as const,
                                  label: "Repetir subtítulo en cada diapositiva",
                                  desc: "Si se desactiva, el subtítulo solo sale en el versículo donde cambia de sección",
                                  onlyWhenSubtitleOn: true,
                                },
                                {
                                  key: "showSlideCounter" as const,
                                  label: "Paginación (contador 1/2)",
                                  desc: "Muestra el número de parte/diapositiva en la esquina superior",
                                },
                                {
                                  key: "showBibleReference" as const,
                                  label: "Referencia en esquina superior",
                                  desc: "Ej. Juan 3:16 en la esquina superior izquierda",
                                },
                                {
                                  key: "showCredits" as const,
                                  label: "Versión / créditos al pie",
                                  desc: "Las licencias obligatorias siempre permanecen visibles",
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
                                  label: "Paginación (contador 1/2)",
                                  desc: "Muestra el contador cuando una alerta se divide en partes",
                                },
                                {
                                  key: "showSectionHeader" as const,
                                  label: "Título de la alerta",
                                  desc: "Muestra el título en la parte superior del visor",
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
                                  label: "Paginación (contador 1/4)",
                                  desc: "Muestra el indicador de diapositiva actual y total",
                                },
                                {
                                  key: "showSectionHeader" as const,
                                  label: "Encabezado de sección",
                                  desc: "Muestra Coro, Estrofa 1 o título de bloque en Mix",
                                },
                                {
                                  key: "showCredits" as const,
                                  label: "Créditos y autores al pie",
                                  desc: "Las licencias CCLI/copyright obligatorias siempre permanecen visibles",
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
            <DialogTitle>Administrar temas de fondo y colores</DialogTitle>
            <DialogDescription>
              Crea, edita o elimina tus temas personalizados de color sólido, degradado, imagen o
              video.
            </DialogDescription>
          </DialogHeader>

          {/* Filter pills by background mode */}
          <div className="flex items-center gap-1 flex-wrap">
            {(["all", "solid", "gradient", "image", "video"] as const).map((f) => {
              const active = manageFilter === f;
              const label = f === "all" ? "Todos" : BG_MODE_META[f].label;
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
                  : customStyles.filter((t) => t.backgroundType === manageFilter);
              if (filtered.length === 0) {
                return (
                  <div className="rounded-xl border border-dashed bg-muted/20 p-6 text-center space-y-2">
                    <p className="text-xs text-muted-foreground">
                      No tienes temas personalizados en esta categoría.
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
                      <Plus className="h-3.5 w-3.5" /> Crear tema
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
                                label: "Aplicar tema",
                                icon: <Sparkles />,
                                disabled: !canApplyHere,
                                onSelect: () => {
                                  handleSelectPreset(`custom:${theme.uuid}`);
                                  setManageThemesOpen(false);
                                },
                              },
                              {
                                label: "Editar tema",
                                icon: <Pencil />,
                                onSelect: () => openEditThemeDialog(theme),
                              },
                              { type: "separator" },
                              {
                                label: "Eliminar tema",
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
                                title={`Fondo: ${theme.backgroundColor}`}
                              />
                              {grad && (
                                <span
                                  className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                                  style={{ backgroundColor: grad.gradientEndColor }}
                                  title={`Color 2: ${grad.gradientEndColor}`}
                                />
                              )}
                              <span
                                className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                                style={{ backgroundColor: theme.textColor }}
                                title={`Texto: ${theme.textColor}`}
                              />
                              <span
                                className="h-3 w-3 rounded-full border border-black/20 shrink-0"
                                style={{ backgroundColor: theme.accentColor }}
                                title={`Acento: ${theme.accentColor}`}
                              />
                              {(theme.backgroundType === "image" ||
                                theme.backgroundType === "video") &&
                                theme.backgroundPath && (
                                  <span className="truncate font-mono ml-1">
                                    {BUILTIN_BACKGROUND_VIDEOS.find(
                                      (v) => v.path === theme.backgroundPath
                                    )?.label ??
                                      BUILTIN_BACKGROUND_IMAGES.find(
                                        (v) => v.path === theme.backgroundPath
                                      )?.label ??
                                      theme.backgroundPath.split(/[\\/]/).pop()}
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
                                ? "Aplicar a este visor"
                                : "Este tipo de fondo solo está disponible en Visor Externo o Salvapantallas"
                            }
                            onClick={() => {
                              handleSelectPreset(`custom:${theme.uuid}`);
                              setManageThemesOpen(false);
                            }}
                          >
                            {isActive ? "Activo" : "Aplicar"}
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            title="Editar tema"
                            onClick={() => openEditThemeDialog(theme)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            title="Eliminar tema"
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
              <Plus className="h-3.5 w-3.5" /> Nuevo tema
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setManageThemesOpen(false)}
            >
              Cerrar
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
              {editingThemeUuid ? "Editar tema" : "Nuevo tema de fondo y colores"}
            </DialogTitle>
            <DialogDescription>
              Configura el tipo de fondo (sólido, degradado, imagen o video) y los colores del
              tema sin alterar fuentes ni tamaños.
            </DialogDescription>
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
                  Coro
                </span>
                <span className="text-xs font-bold">
                  <span style={{ color: themeFormAccent }}>//</span> Aa{" "}
                  <span style={{ color: themeFormAccent }}>//</span>
                </span>
              </div>
              <div className="min-w-0 text-[11px] text-muted-foreground">
                <div className="font-semibold text-foreground truncate">
                  {themeFormName.trim() || "Vista previa del tema"}
                </div>
                <div className="truncate">
                  Fondo {BG_MODE_META[themeFormBgType].label.toLowerCase()} · Colores personalizados
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="styles-ws-name">Nombre del tema *</Label>
              <Input
                id="styles-ws-name"
                leftIcon={<Palette />}
                value={themeFormName}
                onChange={(e) => setThemeFormName(e.target.value)}
                placeholder="Ej. Culto Dominical, Jóvenes, Vigilia..."
                required
                autoFocus
              />
            </div>

            {/* Background mode selector */}
            <div className="space-y-1.5">
              <Label className="text-xs">Tipo de fondo</Label>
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
                      title="Color 1"
                    />
                    <span className="text-[11px] font-medium">Color 1</span>
                  </label>
                  <label className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer">
                    <RoundColorPicker
                      value={themeFormGradEnd}
                      onChange={setThemeFormGradEnd}
                      title="Color 2"
                    />
                    <span className="text-[11px] font-medium">Color 2</span>
                  </label>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                    <span>Ángulo</span>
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
                        <span>{item.label}</span>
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
                    {themeFormBgType === "video" ? "Subir video nuevo" : "Subir imagen nueva"}
                  </Button>
                  {themeFormMediaPath && (
                    <span className="text-[10.5px] text-muted-foreground truncate flex-1 font-mono">
                      {BUILTIN_BACKGROUND_VIDEOS.find((v) => v.path === themeFormMediaPath)
                        ?.label ??
                        BUILTIN_BACKGROUND_IMAGES.find((v) => v.path === themeFormMediaPath)
                          ?.label ??
                        themeFormMediaPath.split(/[\\/]/).pop()}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                      <span>Oscurecimiento</span>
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
                      <span>Desenfoque</span>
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
                <Label className="text-xs">Colores</Label>
                <div className={`grid gap-2 ${isScreensaver ? "grid-cols-1" : "grid-cols-3"}`}>
                  {themeFormBgType === "solid" && (
                    <label className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors">
                      <RoundColorPicker
                        value={themeFormBg}
                        onChange={setThemeFormBg}
                        title="Color de fondo"
                      />
                      <span className="text-[11px] font-medium truncate">Fondo</span>
                    </label>
                  )}
                  {!isScreensaver && (
                    <>
                      <label className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors">
                        <RoundColorPicker
                          value={themeFormText}
                          onChange={setThemeFormText}
                          title="Color de texto"
                        />
                        <span className="text-[11px] font-medium truncate">Texto</span>
                      </label>
                      <label className="rounded-xl border bg-background/70 px-2.5 py-2 flex items-center gap-2 cursor-pointer hover:border-primary/50 transition-colors">
                        <RoundColorPicker
                          value={themeFormAccent}
                          onChange={setThemeFormAccent}
                          title="Color de acento"
                        />
                        <span className="text-[11px] font-medium truncate">Acento</span>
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
                Cancelar
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={savingStyle || !themeFormName.trim()}
                onClick={() => void handleSaveCustomStyle()}
              >
                <Save className="h-3.5 w-3.5" />{" "}
                {savingStyle
                  ? "Guardando..."
                  : editingThemeUuid
                    ? "Guardar cambios"
                    : "Guardar tema"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      </PageContainer>
    </div>
  );
};
