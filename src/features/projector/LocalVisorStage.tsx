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
import { getContrastingTextColor } from "@/components/songs/SongAvatar";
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

export const LocalVisorStage: React.FC<LocalVisorStageProps> = React.memo(({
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
  const songAudioState = useProjectionStore((s) =>
    mode === "hymnal" ? s.songAudioState : null
  );
  const songVideoState = useProjectionStore((s) =>
    mode === "hymnal" ? s.songVideoState : null
  );
  const songYoutubeState = useProjectionStore((s) =>
    mode === "hymnal" ? s.songYoutubeState : null
  );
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

  const inlineDockTheme = useMemo(() => {
    if (payload.panicMode === "blackout") {
      return {
        isLight: false,
        style: {
          backgroundColor: "rgba(9, 13, 22, 0.82)",
        } as React.CSSProperties,
      };
    }
    const effectiveMod = payload.panicMode === "screensaver" ? "screensaver" : mode;
    const style = resolveModuleStyle(payload.preferences, effectiveMod, "internal");
    const baseHex =
      style.backgroundType === "gradient"
        ? style.gradientEndColor
        : style.backgroundColor;
    const isLight = getContrastingTextColor(baseHex) === "#0f172a";
    return {
      isLight,
      style: {
        backgroundColor: `color-mix(in srgb, ${baseHex} 78%, transparent)`,
      } as React.CSSProperties,
    };
  }, [payload.panicMode, payload.preferences, mode]);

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

  const renderControlsBar = (isLarge: boolean) => {
    const useLightInk = !isLarge && inlineDockTheme.isLight;
    const btnHover = useLightInk ? "hover:bg-black/10" : "hover:bg-white/15";
    const dividerClass = useLightInk ? "bg-black/15" : "bg-white/20";
    const mutedInk = useLightInk ? "text-slate-700" : "text-white/80";
    const iconInk = useLightInk ? "text-slate-800" : "text-white/90";
    const pillGroupClass = useLightInk
      ? "inline-flex items-center gap-0.5 rounded-full border border-black/15 bg-black/[0.05] p-0.5"
      : "inline-flex items-center gap-0.5 rounded-full border border-white/15 bg-white/[0.08] p-0.5";

    return (
    <div
      style={!isLarge ? inlineDockTheme.style : undefined}
      className={
        isLarge
          ? "pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center px-3 z-40 transition-opacity duration-200 opacity-95"
          : `flex items-center justify-center px-3 py-1.5 rounded-b-[15px] border-t backdrop-blur-md backdrop-saturate-150 transition-colors duration-300 shrink-0 ${
              useLightInk
                ? "border-black/10 text-slate-800"
                : "border-white/15 text-white"
            }`
      }
    >
      <div
        className={
          isLarge
            ? "pointer-events-auto inline-flex items-center gap-0.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 px-1.5 py-1 text-white shadow-xl"
            : "inline-flex items-center gap-0.5"
        }
      >
        <div className={pillGroupClass}>
          <button
            type="button"
            disabled={!canPrev}
            onClick={onPrev}
            title={t("localVisor.prevSlide")}
            aria-label={t("localVisor.prevSlide")}
            className={`h-6 w-6 rounded-full flex items-center justify-center ${btnHover} active:scale-95 transition disabled:opacity-35 disabled:pointer-events-none`}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={!canRestart}
            onClick={onRestart}
            title={t("localVisor.restart")}
            aria-label={t("localVisor.restart")}
            className={`h-6 w-6 rounded-full flex items-center justify-center ${btnHover} active:scale-95 transition disabled:opacity-35 disabled:pointer-events-none`}
          >
            <RotateCcw className="h-3 w-3" />
          </button>

          <button
            type="button"
            disabled={!canNext}
            onClick={onNext}
            title={t("localVisor.nextSlide")}
            aria-label={t("localVisor.nextSlide")}
            className={`h-6 w-6 rounded-full flex items-center justify-center ${btnHover} active:scale-95 transition disabled:opacity-35 disabled:pointer-events-none`}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {counterLabel && (
          <span className={`px-1.5 text-[10.5px] font-mono ${mutedInk} tabular-nums select-none`}>
            {counterLabel}
          </span>
        )}

        {mode === "hymnal" &&
          (onToggleAutoplay || (canRecordTimings && onToggleRecordTimings)) && (
          <>
            <span className={`h-4 w-px ${dividerClass} mx-1`} aria-hidden="true" />

            <div className={pillGroupClass}>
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
                  className={`h-6 w-6 rounded-full flex items-center justify-center active:scale-95 transition ${
                    autoplayActive
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : `${btnHover} ${iconInk}`
                  }`}
                >
                  {autoplayActive ? (
                    <Pause className="h-3 w-3 fill-current" />
                  ) : (
                    <Play className="h-3 w-3 fill-current ml-0.5" />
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
                  className={`h-6 w-6 rounded-full flex items-center justify-center active:scale-95 transition ${
                    recordingTimings
                      ? "bg-red-600 text-white shadow-sm ring-2 ring-red-400/60"
                      : `${btnHover} ${useLightInk ? "text-red-600" : "text-red-400"}`
                  }`}
                >
                  {recordingTimings ? (
                    <Square className="h-2.5 w-2.5 fill-current" />
                  ) : (
                    <Circle className="h-3 w-3 fill-current" />
                  )}
                </button>
              )}
            </div>
          </>
        )}

        {mode === "hymnal" && (songAudioState || songVideoState || songYoutubeState) && (
          <>
            <span className={`h-4 w-px ${dividerClass} mx-1`} aria-hidden="true" />

            <div className="inline-flex items-center gap-1">
              {songAudioState && (
                <div className={pillGroupClass}>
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
                    className={`h-6 w-6 rounded-full flex items-center justify-center active:scale-95 transition ${
                      songAudioState.playing
                        ? "bg-emerald-400 text-slate-950 shadow-sm"
                        : `${btnHover} ${iconInk}`
                    }`}
                  >
                    {songAudioState.playing ? (
                      <Pause className="h-3 w-3 fill-current" />
                    ) : (
                      <Music className="h-3 w-3" />
                    )}
                  </button>

                  {(songAudioState.playing || songAudioState.currentTime > 0) && (
                    <button
                      type="button"
                      onClick={() =>
                        window.dispatchEvent(
                          new CustomEvent("himnario:song-audio-cmd", { detail: "stop" })
                        )
                      }
                      title={t("songMedia.stopAudio")}
                      aria-label={t("songMedia.stopAudio")}
                      className="h-6 w-6 rounded-full flex items-center justify-center bg-rose-500/85 hover:bg-rose-500 text-white shadow-sm active:scale-95 transition"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" />
                    </button>
                  )}
                </div>
              )}

              {songVideoState && (
                <div className={pillGroupClass}>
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
                    className={`h-6 w-6 rounded-full flex items-center justify-center active:scale-95 transition ${
                      songVideoState.playing
                        ? "bg-sky-400 text-slate-950 shadow-sm"
                        : `${btnHover} ${iconInk}`
                    }`}
                  >
                    {songVideoState.playing ? (
                      <Pause className="h-3 w-3 fill-current" />
                    ) : (
                      <Film className="h-3 w-3" />
                    )}
                  </button>

                  {songVideoState.active && (
                    <button
                      type="button"
                      onClick={() =>
                        window.dispatchEvent(
                          new CustomEvent("himnario:song-video-cmd", { detail: "stop" })
                        )
                      }
                      title={t("songMedia.stopVideo")}
                      aria-label={t("songMedia.stopVideo")}
                      className="h-6 w-6 rounded-full flex items-center justify-center bg-rose-500/85 hover:bg-rose-500 text-white shadow-sm active:scale-95 transition"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" />
                    </button>
                  )}
                </div>
              )}

              {songYoutubeState && (
                <div className={pillGroupClass}>
                  <button
                    type="button"
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent("himnario:song-youtube-cmd", { detail: "toggle_play" })
                      )
                    }
                    title={t("localVisor.youtubeShortcutTitle", {
                      action: songYoutubeState.playing
                        ? t("localVisor.pauseYoutube")
                        : t("localVisor.playYoutube"),
                      label: songYoutubeState.label,
                    })}
                    aria-label={
                      songYoutubeState.playing
                        ? t("localVisor.pauseYoutube")
                        : t("localVisor.playYoutube")
                    }
                    className={`h-6 w-6 rounded-full flex items-center justify-center active:scale-95 transition ${
                      songYoutubeState.playing
                        ? "bg-red-500 text-white shadow-sm"
                        : `${btnHover} ${useLightInk ? "text-red-600" : "text-red-400"}`
                    }`}
                  >
                    {songYoutubeState.playing ? (
                      <Pause className="h-3 w-3 fill-current" />
                    ) : (
                      <Youtube className="h-3.5 w-3.5" />
                    )}
                  </button>

                  {songYoutubeState.active && (
                    <button
                      type="button"
                      onClick={() =>
                        window.dispatchEvent(
                          new CustomEvent("himnario:song-youtube-cmd", { detail: "stop" })
                        )
                      }
                      title={t("songMedia.stopYoutube")}
                      aria-label={t("songMedia.stopYoutube")}
                      className="h-6 w-6 rounded-full flex items-center justify-center bg-rose-500/85 hover:bg-rose-500 text-white shadow-sm active:scale-95 transition"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        <span className={`h-4 w-px ${dividerClass} mx-1`} aria-hidden="true" />

        <button
          type="button"
          disabled={!hasCopyableText}
          onClick={() => void handleCopySlide()}
          title={t("localVisor.copySlide")}
          aria-label={t("localVisor.copySlide")}
          className={`h-7 w-7 rounded-full flex items-center justify-center ${btnHover} active:scale-95 transition disabled:opacity-35 disabled:pointer-events-none`}
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-500" />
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
            className={`h-7 w-7 rounded-full flex items-center justify-center ${btnHover} active:scale-95 transition disabled:opacity-35 disabled:pointer-events-none`}
          >
            {mode === "hymnal" ? (
              <Heart
                className={`h-3.5 w-3.5 transition-colors ${
                  isFavorite ? "fill-rose-500 text-rose-500" : iconInk
                }`}
              />
            ) : (
              <Star
                className={`h-3.5 w-3.5 transition-colors ${
                  isFavorite ? "fill-amber-400 text-amber-400" : iconInk
                }`}
              />
            )}
          </button>
        )}

        <span className={`h-4 w-px ${dividerClass} mx-0.5`} aria-hidden="true" />

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          title={isLarge ? t("localVisor.exitFullscreenEsc") : t("localVisor.expandVisor")}
          aria-label={isLarge ? t("localVisor.exitFullscreen") : t("localVisor.expandVisor")}
          className={`h-7 w-7 rounded-full flex items-center justify-center ${btnHover} active:scale-95 transition`}
        >
          {isLarge ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
    );
  };

  const renderStatusBadges = () => (
    <>
      {recordingTimings && (
        <div className="pointer-events-none absolute top-2.5 left-2.5 z-40 inline-flex items-center gap-1.5 rounded-full bg-red-600/90 backdrop-blur-sm px-2.5 py-0.5 text-[10.5px] font-bold text-white shadow-md">
          <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
          {t("localVisor.recTimingsBadge")}
        </div>
      )}
      {autoplayActive && !recordingTimings && (
        <div className="pointer-events-none absolute top-2.5 left-2.5 z-40 inline-flex items-center gap-1.5 rounded-full bg-primary/90 backdrop-blur-sm px-2.5 py-0.5 text-[10.5px] font-semibold text-primary-foreground shadow-md tabular-nums">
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
      <div className="px-3.5 pt-2.5 shrink-0">
        <div className="relative">
          {/* YouTube-style Ambient Mode glow behind the internal visor */}
          {ambientGlowStyle && (
            <div
              aria-hidden="true"
              style={ambientGlowStyle}
              className="pointer-events-none absolute inset-0 rounded-2xl blur-lg saturate-125 opacity-30 dark:opacity-40 transition-all duration-500"
            />
          )}
          <div
            ref={inlineVisorRef}
            onContextMenu={handleVisorContextMenu}
            className="group/visor relative z-10 w-full overflow-hidden rounded-2xl border border-border/70 shadow-sm bg-transparent flex flex-col"
          >
            <div className="relative w-full aspect-video overflow-hidden bg-black">
              <ProjectionCanvas
                payload={payload}
                visorTarget="internal"
                scrollRatio={scrollRatio}
                onScrollRatioChange={onScrollRatioChange}
                interactiveScroll={interactiveScroll}
                videoPaused={expanded}
              />
              {renderStatusBadges()}
            </div>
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
            <button
              type="button"
              onClick={() => setExpanded(false)}
              title={t("localVisor.exitFullscreenEsc")}
              aria-label={t("localVisor.exitFullscreen")}
              className="absolute top-2.5 right-2.5 z-40 h-8 w-8 rounded-full bg-black/70 hover:bg-black/85 backdrop-blur-md border border-white/20 text-white flex items-center justify-center shadow-lg transition active:scale-95"
            >
              <Minimize2 className="h-4 w-4" />
            </button>
            {renderStatusBadges()}
            {renderControlsBar(true)}
          </div>
        </div>
      )}
    </>
  );
});
LocalVisorStage.displayName = "LocalVisorStage";
