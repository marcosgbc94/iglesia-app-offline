import React, { useEffect, useMemo, useRef } from "react";
import { Film, Monitor, Youtube } from "lucide-react";
import { buildYoutubeEmbedUrl } from "@/lib/mediaUrl";
import { useT } from "@/i18n";
import type { LiveMediaOverlay } from "@/types/models";
import type { VisorTarget } from "@/lib/visorStyles";

interface MediaOverlayPlayerProps {
  overlay: LiveMediaOverlay;
  visorTarget: VisorTarget;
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
export const MediaOverlayPlayer: React.FC<MediaOverlayPlayerProps> = ({
  overlay,
  visorTarget,
}) => {
  const { t } = useT();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const shouldRenderPlayer =
    overlay.kind === "image" ||
    visorTarget !== "internal" ||
    !overlay.externalProjectorOpen ||
    overlay.playOnAllVisors;

  const shouldPlayAudio =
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
    if (overlay.playing) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [overlay.kind, overlay.playing, overlay.volume, shouldPlayAudio, shouldRenderPlayer, overlay.url]);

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
          func: overlay.playing ? "playVideo" : "pauseVideo",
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
  }, [overlay.kind, overlay.playing, overlay.volume, shouldPlayAudio, shouldRenderPlayer]);

  const youtubeSrc = useMemo(() => {
    if (overlay.kind !== "youtube") return "";
    return buildYoutubeEmbedUrl(overlay.url, !shouldPlayAudio, overlay.playing);
  }, [overlay.kind, overlay.url, overlay.seekVersion]);

  if (!shouldRenderPlayer) {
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
      <div className="absolute inset-0 z-30 bg-black">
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
    return (
      <div className="absolute inset-0 z-30 bg-black flex items-center justify-center overflow-hidden">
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
    <div className="absolute inset-0 z-30 bg-black flex items-center justify-center overflow-hidden">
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
        autoPlay={overlay.playing}
      />
    </div>
  );
};
