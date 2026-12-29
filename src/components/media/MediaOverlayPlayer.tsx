import React, { useEffect, useMemo, useRef } from "react";
import { emit } from "@tauri-apps/api/event";
import { Film, Monitor, Youtube } from "lucide-react";
import { buildYoutubeEmbedUrl } from "@/lib/mediaUrl";
import { useT } from "@/i18n";
import type { LiveMediaOverlay } from "@/types/models";
import type { VisorTarget } from "@/lib/visorStyles";

interface MediaOverlayPlayerProps {
  overlay: LiveMediaOverlay;
  visorTarget: VisorTarget;
  /** Temporarily hides, pauses, and mutes the player (e.g. during blackout/clear_text or behind an expanded visor) without unmounting. */
  suspended?: boolean;
}

/**
 * Renders a local video or embedded YouTube video inside a visor (`internal`, `projector`, or `stage`).
 *
 * Performance & Audio rules:
 * - If external projector is open and `playOnAllVisors` is FALSE (default), the internal visor
 *   shows a lightweight status card instead of decoding a second video stream.
 * - Audio plays ONCE across all windows: only on `projector` when external projector is open,
 *   or only on `internal` when external projector is closed. `stage` is always muted.
 */
export const MediaOverlayPlayer: React.FC<MediaOverlayPlayerProps> = React.memo(({
  overlay,
  visorTarget,
  suspended = false,
}) => {
  const { t } = useT();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const lastProgressEmitRef = useRef<number>(0);

  const shouldRenderPlayer =
    overlay.kind === "image" ||
    visorTarget !== "internal" ||
    !overlay.externalProjectorOpen ||
    overlay.playOnAllVisors;

  const isProgressOwner =
    !suspended &&
    overlay.kind === "video" &&
    shouldRenderPlayer &&
    (overlay.externalProjectorOpen ? visorTarget === "projector" : visorTarget === "internal");

  const reportVideoProgress = (
    currentTime: number,
    duration: number,
    ended = false,
    force = false
  ) => {
    if (!isProgressOwner) return;
    const now = Date.now();
    if (!force && now - lastProgressEmitRef.current < 350) return;
    lastProgressEmitRef.current = now;
    const detail = {
      songUuid: overlay.songUuid ?? null,
      url: overlay.url,
      currentTime: Number.isFinite(currentTime) ? currentTime : 0,
      duration: Number.isFinite(duration) ? duration : 0,
      ended,
    };
    if (visorTarget === "internal") {
      window.dispatchEvent(new CustomEvent("himnario:local-video-progress", { detail }));
    } else if (visorTarget === "projector") {
      void emit("himnario:local-video-progress", detail).catch(() => {});
    }
  };

  const effectivePlaying = overlay.playing && !suspended;

  const shouldPlayAudio =
    !suspended &&
    !overlay.muted &&
    (overlay.externalProjectorOpen
      ? visorTarget === "projector"
      : visorTarget === "internal");

  // Sync local HTML5 video playback state, mute & volume
  useEffect(() => {
    if (overlay.kind !== "video" || !shouldRenderPlayer) return;
    const el = videoRef.current;
    if (!el) return;
    el.muted = !shouldPlayAudio;
    el.volume = Math.max(0, Math.min(1, overlay.volume ?? 1));
    if (effectivePlaying) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [overlay.kind, effectivePlaying, overlay.volume, shouldPlayAudio, shouldRenderPlayer, overlay.url]);

  useEffect(() => {
    if (overlay.kind !== "video" || !shouldRenderPlayer) return;
    const el = videoRef.current;
    if (!el) return;
    if (Math.abs(el.currentTime - overlay.currentTime) > 0.6) {
      try {
        el.currentTime = overlay.currentTime;
      } catch {}
    }
  }, [overlay.kind, overlay.seekVersion, overlay.currentTime, shouldRenderPlayer]);

  // Sync YouTube play/pause, mute & volume via YouTube iframe postMessage API
  useEffect(() => {
    if (overlay.kind !== "youtube" || !shouldRenderPlayer) return;
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(
        JSON.stringify({
          event: "command",
          func: effectivePlaying ? "playVideo" : "pauseVideo",
          args: [],
        }),
        "*"
      );
      win.postMessage(
        JSON.stringify({
          event: "command",
          func: shouldPlayAudio ? "unMute" : "mute",
          args: [],
        }),
        "*"
      );
      win.postMessage(
        JSON.stringify({
          event: "command",
          func: "setVolume",
          args: [Math.round(Math.max(0, Math.min(1, overlay.volume ?? 1)) * 100)],
        }),
        "*"
      );
    } catch {}
  }, [overlay.kind, effectivePlaying, overlay.volume, shouldPlayAudio, shouldRenderPlayer]);

  const youtubeSrc = useMemo(() => {
    if (overlay.kind !== "youtube") return "";
    return buildYoutubeEmbedUrl(overlay.url, !shouldPlayAudio, overlay.playing);
  }, [overlay.kind, overlay.url, overlay.seekVersion]);

  if (!shouldRenderPlayer) {
    if (suspended) return null;
    return (
      <div
        className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 text-white px-6 pb-14 pt-6 text-center"
        style={{ backgroundColor: "#090d16" }}
      >
        <div className="h-12 w-12 rounded-2xl bg-primary/20 border border-primary/40 text-primary flex items-center justify-center">
          {overlay.kind === "youtube" ? (
            <Youtube className="h-6 w-6" />
          ) : (
            <Film className="h-6 w-6" />
          )}
        </div>
        <div className="space-y-1 max-w-sm">
          <div className="text-sm font-semibold flex items-center justify-center gap-1.5">
            <Monitor className="h-4 w-4 text-emerald-400" />
            {overlay.playing ? t("ui.mediaPlayingExternal") : t("ui.mediaPausedExternal")}
          </div>
          <p className="text-xs text-white/70 truncate">{overlay.label}</p>
          <p className="text-[11px] text-white/50">
            {t("ui.mediaInternalPausedHint")}
          </p>
        </div>
      </div>
    );
  }

  if (overlay.kind === "youtube") {
    return (
      <div className={`absolute inset-0 z-30 bg-black ${suspended ? "hidden" : ""}`}>
        <iframe
          ref={iframeRef}
          key={`${overlay.url}-${overlay.seekVersion}`}
          src={youtubeSrc}
          title={overlay.label}
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
        />
      </div>
    );
  }

  const zoomScale = Math.max(1, Math.min(3, overlay.zoom ?? 1));
  const panX = zoomScale > 1.001 ? Math.max(-50, Math.min(50, overlay.panX ?? 0)) : 0;
  const panY = zoomScale > 1.001 ? Math.max(-50, Math.min(50, overlay.panY ?? 0)) : 0;
  const zoomStyle: React.CSSProperties | undefined =
    zoomScale > 1.001
      ? {
          transform: `translate(${panX}%, ${panY}%) scale(${zoomScale})`,
          transformOrigin: "center center",
        }
      : undefined;

  if (overlay.kind === "image") {
    if (suspended) return null;
    return (
      <div
        className="absolute inset-0 z-30 flex items-center justify-center overflow-hidden"
        style={{ backgroundColor: overlay.backgroundColor || "#000000" }}
      >
        <img
          src={overlay.url}
          alt={overlay.label}
          decoding="async"
          style={zoomStyle}
          className={`transition-transform duration-150 ${
            overlay.fit === "cover"
              ? "w-full h-full object-cover"
              : "w-full h-full object-contain"
          }`}
        />
      </div>
    );
  }

  return (
    <div
      className={`absolute inset-0 z-30 bg-black flex items-center justify-center overflow-hidden ${
        suspended ? "hidden" : ""
      }`}
    >
      <video
        ref={videoRef}
        src={overlay.url}
        style={zoomStyle}
        className={`transition-transform duration-150 ${
          overlay.fit === "cover"
            ? "w-full h-full object-cover"
            : "w-full h-full object-contain"
        }`}
        playsInline
        loop={Boolean(overlay.loop)}
        muted={!shouldPlayAudio}
        autoPlay={effectivePlaying}
        onLoadedMetadata={(e) =>
          reportVideoProgress(
            e.currentTarget.currentTime || 0,
            e.currentTarget.duration || 0,
            false,
            true
          )
        }
        onTimeUpdate={(e) =>
          reportVideoProgress(
            e.currentTarget.currentTime || 0,
            e.currentTarget.duration || 0,
            false,
            false
          )
        }
        onEnded={(e) =>
          reportVideoProgress(0, e.currentTarget.duration || 0, true, true)
        }
      />
    </div>
  );
});
MediaOverlayPlayer.displayName = "MediaOverlayPlayer";
