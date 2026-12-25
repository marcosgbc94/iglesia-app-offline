import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Film,
  Heart,
  Maximize2,
  Minimize2,
  Music,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Square,
  Star,
  Youtube,
} from "lucide-react";
import { ProjectionCanvas } from "@/features/projector/ProjectionCanvas";
import { stripChords } from "@/lib/chordpro";
import { getSavedVisorAmbientGlow } from "@/lib/theme";
import {
  buildBackgroundCss,
  resolveMediaAssetUrl,
  resolveModuleStyle,
} from "@/lib/visorStyles";
import { useAppStore } from "@/stores/useAppStore";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { formatShortcutKeys, useShortcutsStore } from "@/stores/useShortcutsStore";
import { notifySuccess, showErrorDialog } from "@/stores/useNotificationStore";
import { openContextMenu, type ContextMenuEntry } from "@/components/ui/context-menu";
import type { LiveProjectionPayload } from "@/types/models";

interface LocalVisorStageProps {
  mode: "hymnal" | "bible" | "alerts";
  payload: LiveProjectionPayload;
  scrollRatio?: number;
  onScrollRatioChange?: (ratio: number) => void;
  interactiveScroll?: boolean;
  canPrev: boolean;
  canNext: boolean;
  canRestart: boolean;
  onPrev: () => void;
  onRestart: () => void;
  onNext: () => void;
  copyText?: string | null;
  isFavorite: boolean;
  canFavorite?: boolean;
  onToggleFavorite: () => void;
  counterLabel?: string;
  autoplayActive?: boolean;
  autoplayRemainingSeconds?: number | null;
  onToggleAutoplay?: () => void;
  recordingTimings?: boolean;
  canRecordTimings?: boolean;
  onToggleRecordTimings?: () => void;
}

export const LocalVisorStage: React.FC<LocalVisorStageProps> = ({
  mode,
  payload,
  scrollRatio = 0,
  onScrollRatioChange,
  interactiveScroll = false,
  canPrev,
  canNext,
  canRestart,
  onPrev,
  onRestart,
  onNext,
  copyText,
  isFavorite,
  canFavorite = true,
  onToggleFavorite,
  counterLabel,
  autoplayActive = false,
  autoplayRemainingSeconds = null,
  onToggleAutoplay,
  recordingTimings = false,
  canRecordTimings = false,
  onToggleRecordTimings,
}) => {
  const inlineVisorRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const songAudioState = useProjectionStore((s) => s.songAudioState);
  const songVideoState = useProjectionStore((s) => s.songVideoState);
  const shortcuts = useShortcutsStore((s) => s.shortcuts);
  const [ambientGlowEnabled, setAmbientGlowEnabled] = useState<boolean>(() =>
    getSavedVisorAmbientGlow()
  );

  useEffect(() => {
    const onGlowChanged = (e: Event) => {
      setAmbientGlowEnabled(Boolean((e as CustomEvent<boolean>).detail));
    };
    window.addEventListener("himnario:visor-ambient-glow-changed", onGlowChanged);
    return () =>
      window.removeEventListener("himnario:visor-ambient-glow-changed", onGlowChanged);
  }, []);

  const ambientGlowStyle = useMemo<React.CSSProperties | null>(() => {
    if (!ambientGlowEnabled || payload.panicMode === "blackout") return null;
    const effectiveMod = payload.panicMode === "screensaver" ? "screensaver" : mode;
    const style = resolveModuleStyle(payload.preferences, effectiveMod, "internal");
    if (style.backgroundType === "gradient") {
      return buildBackgroundCss(style);
    }
    if (style.backgroundType === "image") {
      const url = resolveMediaAssetUrl(style.backgroundPath);
      if (url) {
        return {
          backgroundImage: `url("${url}")`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        };
      }
    }
    if (style.backgroundType === "video") {
      return {
        backgroundImage: `radial-gradient(circle at 50% 50%, ${style.accentColor}66 0%, ${style.backgroundColor} 70%)`,
      };
    }
    return { backgroundColor: style.backgroundColor };
  }, [ambientGlowEnabled, payload.panicMode, payload.preferences, mode]);

  // Respond to global next/prev slide shortcuts when this local visor is visible on screen
  useEffect(() => {
    const onGlobalVisorNav = (e: Event) => {
      const custom = e as CustomEvent<"next" | "prev">;
      const el = inlineVisorRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;

      e.preventDefault();
      if (custom.detail === "next" && canNext) {
        onNext();
      } else if (custom.detail === "prev" && canPrev) {
        onPrev();
      }
    };
    window.addEventListener("himnario:local-visor-nav", onGlobalVisorNav);
    return () => window.removeEventListener("himnario:local-visor-nav", onGlobalVisorNav);
  }, [canNext, canPrev, onNext, onPrev]);

  // Keyboard support while expanded (Escape closes, ArrowLeft/Right navigate, Space plays/pauses)
  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setExpanded(false);
      } else if (e.key === "ArrowLeft" && canPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === "ArrowRight" && canNext) {
        e.preventDefault();
        onNext();
      } else if (e.code === "Space" && onToggleAutoplay) {
        e.preventDefault();
        e.stopPropagation();
        onToggleAutoplay();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [expanded, canPrev, canNext, onPrev, onNext, onToggleAutoplay]);

  const handleCopySlide = async () => {
    const raw =
      copyText ??
      (payload.currentSlide?.text ? stripChords(payload.currentSlide.text).trim() : "");
    if (!raw) return;
    try {
      await navigator.clipboard.writeText(raw);
      setCopied(true);
      notifySuccess("Copiado al portapapeles", raw.slice(0, 70) + (raw.length > 70 ? "…" : ""));
      window.setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      showErrorDialog("No se pudo copiar al portapapeles", err);
    }
  };

  const hasCopyableText = Boolean(
    (copyText && copyText.trim().length > 0) ||
      (payload.currentSlide?.text && payload.currentSlide.text.trim().length > 0)
  );

  const renderControlsBar = (isLarge: boolean) => (
    <div
      className={`pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center px-3 z-20 transition-opacity duration-200 ${
        isLarge ? "opacity-95" : "opacity-85 group-hover/visor:opacity-100"
      }`}
    >
      <div className="pointer-events-auto inline-flex items-center gap-0.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 px-1.5 py-1 text-white shadow-xl">
        <button
          type="button"
          disabled={!canPrev}
          onClick={onPrev}
          title="Slide anterior"
          aria-label="Slide anterior"
          className="h-7 w-7 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-95 transition disabled:opacity-35 disabled:pointer-events-none"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <button
          type="button"
          disabled={!canRestart}
          onClick={onRestart}
          title="Reiniciar al inicio"
          aria-label="Reiniciar al inicio"
          className="h-7 w-7 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-95 transition disabled:opacity-35 disabled:pointer-events-none"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          disabled={!canNext}
          onClick={onNext}
          title="Slide siguiente"
          aria-label="Slide siguiente"
          className="h-7 w-7 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-95 transition disabled:opacity-35 disabled:pointer-events-none"
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        {counterLabel && (
          <span className="px-1.5 text-[10.5px] font-mono text-white/80 tabular-nums select-none">
            {counterLabel}
          </span>
        )}

        {mode === "hymnal" &&
          (onToggleAutoplay ||
            (canRecordTimings && onToggleRecordTimings) ||
            songAudioState ||
            songVideoState) && (
          <>
            <span className="h-4 w-px bg-white/20 mx-0.5" aria-hidden="true" />

            {onToggleAutoplay && (
              <button
                type="button"
                onClick={onToggleAutoplay}
                title={
                  autoplayActive
                    ? `Pausar modo automático (${formatShortcutKeys(shortcuts.toggle_autoplay).join("+")})`
                    : `Iniciar modo automático (${formatShortcutKeys(shortcuts.toggle_autoplay).join("+")})`
                }
                aria-label={autoplayActive ? "Pausar modo automático" : "Iniciar modo automático"}
                className={`h-7 w-7 rounded-full flex items-center justify-center active:scale-95 transition ${
                  autoplayActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "hover:bg-white/15 text-white"
                }`}
              >
                {autoplayActive ? (
                  <Pause className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                )}
              </button>
            )}

            {songAudioState && (
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent("himnario:song-audio-cmd", { detail: "toggle_play" })
                  )
                }
                title={`${
                  songAudioState.playing ? "Pausar audio" : "Reproducir audio"
                }: ${songAudioState.filename} (${formatShortcutKeys(shortcuts.toggle_song_audio).join("+")})`}
                aria-label={songAudioState.playing ? "Pausar audio de canción" : "Reproducir audio de canción"}
                className={`h-7 w-7 rounded-full flex items-center justify-center active:scale-95 transition ${
                  songAudioState.playing
                    ? "bg-emerald-400 text-slate-950 shadow-sm"
                    : "hover:bg-white/15 text-white"
                }`}
              >
                {songAudioState.playing ? (
                  <Pause className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Music className="h-3.5 w-3.5" />
                )}
              </button>
            )}

            {songVideoState && (
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent("himnario:song-video-cmd", { detail: "toggle_play" })
                  )
                }
                title={`${
                  songVideoState.playing
                    ? "Pausar video"
                    : songVideoState.active
                      ? "Reanudar video"
                      : "Reproducir video"
                }: ${songVideoState.label} (${formatShortcutKeys(shortcuts.toggle_song_video).join("+")})`}
                aria-label={songVideoState.playing ? "Pausar video de canción" : "Reproducir video de canción"}
                className={`h-7 w-7 rounded-full flex items-center justify-center active:scale-95 transition ${
                  songVideoState.playing
                    ? "bg-sky-400 text-slate-950 shadow-sm"
                    : "hover:bg-white/15 text-white"
                }`}
              >
                {songVideoState.playing ? (
                  <Pause className="h-3.5 w-3.5 fill-current" />
                ) : songVideoState.kind === "youtube" ? (
                  <Youtube className="h-3.5 w-3.5 text-red-400" />
                ) : (
                  <Film className="h-3.5 w-3.5" />
                )}
              </button>
            )}

            {canRecordTimings && onToggleRecordTimings && (
              <button
                type="button"
                onClick={onToggleRecordTimings}
                title={
                  recordingTimings
                    ? "Detener grabación y guardar tiempos"
                    : "Grabar tiempos por diapositiva"
                }
                aria-label={
                  recordingTimings
                    ? "Detener grabación y guardar tiempos"
                    : "Grabar tiempos por diapositiva"
                }
                className={`h-7 w-7 rounded-full flex items-center justify-center active:scale-95 transition ${
                  recordingTimings
                    ? "bg-red-600 text-white shadow-sm ring-2 ring-red-400/60"
                    : "hover:bg-white/15 text-red-400"
                }`}
              >
                {recordingTimings ? (
                  <Square className="h-3 w-3 fill-current" />
                ) : (
                  <Circle className="h-3.5 w-3.5 fill-current" />
                )}
              </button>
            )}
          </>
        )}

        <span className="h-4 w-px bg-white/20 mx-0.5" aria-hidden="true" />

        <button
          type="button"
          disabled={!hasCopyableText}
          onClick={() => void handleCopySlide()}
          title="Copiar slide al portapapeles"
          aria-label="Copiar slide al portapapeles"
          className="h-7 w-7 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-95 transition disabled:opacity-35 disabled:pointer-events-none"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>

        {mode !== "alerts" && (
          <button
            type="button"
            disabled={!canFavorite}
            onClick={onToggleFavorite}
            title={isFavorite ? "Quitar de favoritos" : "Marcar como favorito"}
            aria-label={isFavorite ? "Quitar de favoritos" : "Marcar como favorito"}
            className="h-7 w-7 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-95 transition disabled:opacity-35 disabled:pointer-events-none"
          >
            {mode === "hymnal" ? (
              <Heart
                className={`h-3.5 w-3.5 transition-colors ${
                  isFavorite ? "fill-rose-500 text-rose-500" : "text-white/90"
                }`}
              />
            ) : (
              <Star
                className={`h-3.5 w-3.5 transition-colors ${
                  isFavorite ? "fill-amber-400 text-amber-400" : "text-white/90"
                }`}
              />
            )}
          </button>
        )}

        <span className="h-4 w-px bg-white/20 mx-0.5" aria-hidden="true" />

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          title={isLarge ? "Salir de pantalla grande (Esc)" : "Agrandar visor local"}
          aria-label={isLarge ? "Salir de pantalla grande" : "Agrandar visor local"}
          className="h-7 w-7 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-95 transition"
        >
          {isLarge ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );

  const renderStatusBadges = () => (
    <>
      {recordingTimings && (
        <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 inline-flex items-center gap-1.5 rounded-full bg-red-600/90 backdrop-blur-sm px-2.5 py-0.5 text-[10.5px] font-bold text-white shadow-md">
          <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
          REC TIEMPOS
        </div>
      )}
      {autoplayActive && !recordingTimings && (
        <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 inline-flex items-center gap-1.5 rounded-full bg-primary/90 backdrop-blur-sm px-2.5 py-0.5 text-[10.5px] font-semibold text-primary-foreground shadow-md tabular-nums">
          <Play className="h-2.5 w-2.5 fill-current" />
          AUTO{autoplayRemainingSeconds != null ? ` • ${autoplayRemainingSeconds}s` : ""}
        </div>
      )}
    </>
  );

  const handleVisorContextMenu = (e: React.MouseEvent) => {
    const items: ContextMenuEntry[] = [
      {
        label: "Diapositiva anterior",
        icon: <ChevronLeft />,
        disabled: !canPrev,
        onSelect: onPrev,
      },
      {
        label: "Diapositiva siguiente",
        icon: <ChevronRight />,
        disabled: !canNext,
        onSelect: onNext,
      },
      {
        label: "Reiniciar al inicio",
        icon: <RotateCcw />,
        disabled: !canRestart,
        onSelect: onRestart,
      },
    ];
    if (onToggleAutoplay) {
      items.push(
        { type: "separator" },
        {
          label: autoplayActive ? "Pausar modo automático" : "Iniciar modo automático",
          icon: autoplayActive ? <Pause /> : <Play />,
          onSelect: onToggleAutoplay,
        }
      );
    }
    items.push(
      { type: "separator" },
      {
        label: "Copiar texto actual",
        icon: <Copy />,
        disabled: !hasCopyableText,
        onSelect: () => void handleCopySlide(),
      }
    );
    if (mode !== "alerts") {
      items.push({
        label: isFavorite ? "Quitar de favoritos" : "Agregar a favoritos",
        icon: mode === "hymnal" ? <Heart /> : <Star />,
        disabled: !canFavorite,
        onSelect: onToggleFavorite,
      });
    }
    items.push(
      { type: "separator" },
      {
        label: expanded ? "Salir de pantalla grande" : "Agrandar visor local",
        icon: expanded ? <Minimize2 /> : <Maximize2 />,
        onSelect: () => setExpanded((prev) => !prev),
      },
      {
        label: "Abrir estilos de este visor",
        icon: <Palette />,
        onSelect: () => useAppStore.getState().openStylesFor(mode, "internal"),
      }
    );
    openContextMenu(e, items, "Visor local");
  };

  return (
    <>
      {/* Inline padded & rounded 16:9 local visor */}
      <div className="px-3.5 pt-2.5 shrink-0">
        <div className="relative">
          {/* YouTube-style Ambient Mode glow behind the internal visor */}
          {ambientGlowStyle && (
            <div
              aria-hidden="true"
              style={ambientGlowStyle}
              className="pointer-events-none absolute -inset-3 rounded-2xl blur-2xl saturate-150 opacity-55 dark:opacity-70 scale-[1.03] transition-all duration-500"
            />
          )}
          <div
            ref={inlineVisorRef}
            onContextMenu={handleVisorContextMenu}
            className="group/visor relative z-10 w-full aspect-video overflow-hidden rounded-xl border border-border/70 shadow-sm bg-black"
          >
            <ProjectionCanvas
              payload={payload}
              visorTarget="internal"
              scrollRatio={scrollRatio}
              onScrollRatioChange={onScrollRatioChange}
              interactiveScroll={interactiveScroll}
            />
            {renderStatusBadges()}
            {renderControlsBar(false)}
          </div>
        </div>
      </div>

      {/* Expanded full-window local visor overlay */}
      {expanded && (
        <div
          data-visor-expanded="true"
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setExpanded(false);
          }}
        >
          <div
            onContextMenu={handleVisorContextMenu}
            className="group/visor relative w-full h-full max-w-[177.78vh] max-h-[56.25vw] rounded-2xl overflow-hidden border border-white/15 shadow-2xl bg-black"
          >
            <ProjectionCanvas
              payload={payload}
              visorTarget="internal"
              scrollRatio={scrollRatio}
              onScrollRatioChange={onScrollRatioChange}
              interactiveScroll={interactiveScroll}
            />
            {renderStatusBadges()}
            {renderControlsBar(true)}
          </div>
        </div>
      )}
    </>
  );
};
