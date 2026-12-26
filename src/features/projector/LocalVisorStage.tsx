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
import { useT } from "@/i18n";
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
  const { t } = useT();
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
      notifySuccess(t("localVisor.copiedTitle"), raw.slice(0, 70) + (raw.length > 70 ? "…" : ""));
      window.setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      showErrorDialog(t("localVisor.copyErrorTitle"), err);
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
          title={t("localVisor.prevSlide")}
          aria-label={t("localVisor.prevSlide")}
          className="h-7 w-7 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-95 transition disabled:opacity-35 disabled:pointer-events-none"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <button
          type="button"
          disabled={!canRestart}
          onClick={onRestart}
          title={t("localVisor.restart")}
          aria-label={t("localVisor.restart")}
          className="h-7 w-7 rounded-full flex items-center justify-center hover:bg-white/15 active:scale-95 transition disabled:opacity-35 disabled:pointer-events-none"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          disabled={!canNext}
          onClick={onNext}
          title={t("localVisor.nextSlide")}
          aria-label={t("localVisor.nextSlide")}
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
                    ? t("localVisor.pauseAutoplayWithShortcut", {
                        keys: formatShortcutKeys(shortcuts.toggle_autoplay).join("+"),
                      })
                    : t("localVisor.startAutoplayWithShortcut", {
                        keys: formatShortcutKeys(shortcuts.toggle_autoplay).join("+"),
                      })
                }
                aria-label={
                  autoplayActive ? t("localVisor.pauseAutoplay") : t("localVisor.startAutoplay")
                }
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
                title={t("localVisor.audioShortcutTitle", {
                  action: songAudioState.playing
                    ? t("localVisor.pauseAudio")
                    : t("localVisor.playAudio"),
                  filename: songAudioState.filename,
                  keys: formatShortcutKeys(shortcuts.toggle_song_audio).join("+"),
                })}
                aria-label={
                  songAudioState.playing
                    ? t("localVisor.pauseSongAudio")
                    : t("localVisor.playSongAudio")
                }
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
                title={t("localVisor.videoShortcutTitle", {
                  action: songVideoState.playing
                    ? t("localVisor.pauseVideo")
                    : songVideoState.active
                      ? t("localVisor.resumeVideo")
                      : t("localVisor.playVideo"),
                  label: songVideoState.label,
                  keys: formatShortcutKeys(shortcuts.toggle_song_video).join("+"),
                })}
                aria-label={
                  songVideoState.playing
                    ? t("localVisor.pauseSongVideo")
                    : t("localVisor.playSongVideo")
                }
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
                    ? t("localVisor.stopRecording")
                    : t("localVisor.startRecording")
                }
                aria-label={
                  recordingTimings
                    ? t("localVisor.stopRecording")
                    : t("localVisor.startRecording")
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
          title={t("localVisor.copySlide")}
          aria-label={t("localVisor.copySlide")}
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
            title={isFavorite ? t("localVisor.removeFavorite") : t("localVisor.addFavorite")}
            aria-label={isFavorite ? t("localVisor.removeFavorite") : t("localVisor.addFavorite")}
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
          title={isLarge ? t("localVisor.exitFullscreenEsc") : t("localVisor.expandVisor")}
          aria-label={isLarge ? t("localVisor.exitFullscreen") : t("localVisor.expandVisor")}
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
          {t("localVisor.recTimingsBadge")}
        </div>
      )}
      {autoplayActive && !recordingTimings && (
        <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 inline-flex items-center gap-1.5 rounded-full bg-primary/90 backdrop-blur-sm px-2.5 py-0.5 text-[10.5px] font-semibold text-primary-foreground shadow-md tabular-nums">
          <Play className="h-2.5 w-2.5 fill-current" />
          {t("localVisor.autoBadge")}{autoplayRemainingSeconds != null ? ` • ${autoplayRemainingSeconds}s` : ""}
        </div>
      )}
    </>
  );

  const handleVisorContextMenu = (e: React.MouseEvent) => {
    const items: ContextMenuEntry[] = [
      {
        label: t("liveBar.previousSlide"),
        icon: <ChevronLeft />,
        disabled: !canPrev,
        onSelect: onPrev,
      },
      {
        label: t("liveBar.nextSlide"),
        icon: <ChevronRight />,
        disabled: !canNext,
        onSelect: onNext,
      },
      {
        label: t("localVisor.restart"),
        icon: <RotateCcw />,
        disabled: !canRestart,
        onSelect: onRestart,
      },
    ];
    if (onToggleAutoplay) {
      items.push(
        { type: "separator" },
        {
          label: autoplayActive ? t("localVisor.pauseAutoplay") : t("localVisor.startAutoplay"),
          icon: autoplayActive ? <Pause /> : <Play />,
          onSelect: onToggleAutoplay,
        }
      );
    }
    items.push(
      { type: "separator" },
      {
        label: t("localVisor.copyCurrentText"),
        icon: <Copy />,
        disabled: !hasCopyableText,
        onSelect: () => void handleCopySlide(),
      }
    );
    if (mode !== "alerts") {
      items.push({
        label: isFavorite ? t("localVisor.removeFavorite") : t("localVisor.addToFavorites"),
        icon: mode === "hymnal" ? <Heart /> : <Star />,
        disabled: !canFavorite,
        onSelect: onToggleFavorite,
      });
    }
    items.push(
      { type: "separator" },
      {
        label: expanded ? t("localVisor.exitFullscreen") : t("localVisor.expandVisor"),
        icon: expanded ? <Minimize2 /> : <Maximize2 />,
        onSelect: () => setExpanded((prev) => !prev),
      },
      {
        label: t("localVisor.openVisorStyles"),
        icon: <Palette />,
        onSelect: () => useAppStore.getState().openStylesFor(mode, "internal"),
      }
    );
    openContextMenu(e, items, t("localVisor.contextTitle"));
  };

  return (
    <>
      {/* Inline padded & rounded 16:9 local visor */}
      <div className="px-3.5 pt-2.5 shrink-0 overflow-x-clip">
        <div className="relative">
          {/* YouTube-style Ambient Mode glow behind the internal visor */}
          {ambientGlowStyle && (
            <div
              aria-hidden="true"
              style={ambientGlowStyle}
              className="pointer-events-none absolute -inset-1.5 rounded-2xl blur-2xl saturate-150 opacity-55 dark:opacity-70 transition-all duration-500"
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
              videoPaused={expanded}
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
