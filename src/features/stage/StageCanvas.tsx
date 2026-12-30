import React, { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/i18n";
import { formatSongTitle } from "@/lib/utils";
import { parseChordProLine, transposeChord } from "@/lib/chordpro";
import { MediaOverlayPlayer } from "@/components/media/MediaOverlayPlayer";
import { CrossfadeLoopVideo, SingleLoopVideo } from "@/features/projector/ProjectionCanvas";
import { useLowPowerMode } from "@/lib/usePowerStatus";
import {
  buildBackgroundCss,
  resolveMediaAssetUrl,
  resolveModuleStyle,
  resolveProjectionFontClass,
  VIDEO_LOOP_TRIM_SEC,
} from "@/lib/visorStyles";
import type { LiveProjectionPayload } from "@/types/models";

interface StageCanvasProps {
  payload: LiveProjectionPayload;
  clock: string;
  compact?: boolean;
  disableVideoCrossfade?: boolean;
  videoPaused?: boolean;
}

export const StageCanvas: React.FC<StageCanvasProps> = ({
  payload,
  clock,
  compact = false,
  disableVideoCrossfade = false,
  videoPaused = false,
}) => {
  const { t } = useT();
  const containerRef = useRef<HTMLDivElement>(null);
  const lowPowerMode = useLowPowerMode();
  const [isCanvasVisible, setIsCanvasVisible] = useState(true);
  const [isDocHidden, setIsDocHidden] = useState<boolean>(
    () => typeof document !== "undefined" && document.visibilityState === "hidden"
  );

  useEffect(() => {
    const onVisChange = () => {
      setIsDocHidden(document.visibilityState === "hidden");
    };
    document.addEventListener("visibilitychange", onVisChange);
    return () => document.removeEventListener("visibilitychange", onVisChange);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setIsCanvasVisible(rect.width >= 10 && rect.height >= 10);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const visible = entry.contentRect.width >= 10 && entry.contentRect.height >= 10;
        setIsCanvasVisible((prev) => (prev === visible ? prev : visible));
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const {
    currentSlide,
    nextSlide,
    slideIndex,
    totalSlides,
    transposeSemitones,
    songTone,
    songTitle,
    panicMode,
    preferences,
  } = payload;

  const isScreensaver = panicMode === "screensaver";
  const style = useMemo(
    () =>
      resolveModuleStyle(
        preferences,
        isScreensaver ? "screensaver" : "hymnal",
        "stage"
      ),
    [preferences, isScreensaver]
  );

  const isBibleLive = !isScreensaver && (payload.source === "bible" || currentSlide?.kind === "bible");
  const isAlertLive = !isScreensaver && (payload.source === "alert" || currentSlide?.kind === "alert");
  const isNonHymnalLive = isBibleLive || isAlertLive;
  const activeTone = isNonHymnalLive || isScreensaver ? null : currentSlide?.tone || songTone;
  const transposedTone = activeTone ? transposeChord(activeTone, transposeSemitones) : null;
  const chordSource =
    isNonHymnalLive || isScreensaver ? "" : currentSlide?.chordText || currentSlide?.text || "";

  const bgAssetUrl = useMemo(() => {
    if (style.backgroundType !== "image" && style.backgroundType !== "video") return null;
    return resolveMediaAssetUrl(style.backgroundPath);
  }, [style.backgroundType, style.backgroundPath]);

  const scale = compact ? 0.48 : 1;
  const lyricFontPx = Math.max(13, Math.round(style.fontSize * scale));
  const chordFontPx = Math.max(10, Math.round(lyricFontPx * 0.56));
  const nextFontPx = Math.max(11, Math.round(lyricFontPx * 0.52));

  const lyricStyle: React.CSSProperties = {
    color: style.textColor,
    fontSize: `${lyricFontPx}px`,
    fontWeight: style.bold ? 700 : 400,
    textShadow: style.shadowEnabled ? `0 2px 10px ${style.shadowColor}` : undefined,
    WebkitTextStroke: style.strokeEnabled
      ? `${Math.max(1, Math.round(style.strokeWidth * scale))}px ${style.strokeColor}`
      : undefined,
    whiteSpace: style.wordWrap ? "pre-wrap" : "pre",
  };

  const containerBgStyle: React.CSSProperties =
    panicMode === "blackout" ? { backgroundColor: "#000000" } : buildBackgroundCss(style);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full flex flex-col overflow-hidden ${
        compact ? "p-3 gap-2" : "p-6 gap-4"
      } ${resolveProjectionFontClass(style.fontFamily)}`}
      style={{ ...containerBgStyle, color: style.textColor }}
    >
      {/* Background Image / Video (used in Stage Screensaver) */}
      {panicMode !== "blackout" && style.backgroundType === "image" && bgAssetUrl && (
        <>
          <img
            src={bgAssetUrl}
            alt=""
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
            style={{
              filter: style.backgroundBlur > 0 ? `blur(${style.backgroundBlur}px)` : undefined,
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundColor: preferences.backgroundOverlayColor || "#000000",
              opacity: style.backgroundOverlayOpacity,
            }}
          />
        </>
      )}
      {panicMode !== "blackout" && style.backgroundType === "video" && bgAssetUrl && (
        <>
          {style.backgroundVideoCrossfade !== false &&
          !lowPowerMode &&
          !disableVideoCrossfade &&
          !compact ? (
            <CrossfadeLoopVideo
              key={bgAssetUrl}
              src={bgAssetUrl}
              blurPx={style.backgroundBlur}
              edgeTrimSec={style.backgroundVideoTransition === "crossfade" ? 0 : VIDEO_LOOP_TRIM_SEC}
              hardCut={style.backgroundVideoTransition === "cut"}
              paused={videoPaused || !isCanvasVisible || isDocHidden}
            />
          ) : (
            <SingleLoopVideo
              key={bgAssetUrl}
              src={bgAssetUrl}
              blurPx={!lowPowerMode ? style.backgroundBlur : 0}
              paused={videoPaused || !isCanvasVisible || isDocHidden}
            />
          )}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundColor: preferences.backgroundOverlayColor || "#000000",
              opacity: style.backgroundOverlayOpacity,
            }}
          />
        </>
      )}

      {!isScreensaver && panicMode !== "blackout" && (
        <>
          {/* Top Stage Header */}
          <div
            className={`relative z-10 flex items-center justify-between border-b border-white/15 ${
              compact ? "pb-1.5" : "pb-3"
            }`}
          >
            <div className={`flex items-center min-w-0 ${compact ? "gap-2" : "gap-4"}`}>
              <span
                className={`font-bold truncate ${compact ? "text-xs" : "text-lg"}`}
                style={{ color: style.accentColor }}
              >
                {isAlertLive
                  ? t("stageCanvas.alertOnScreen")
                  : isBibleLive
                    ? t("stageCanvas.bibleOnScreen")
                    : songTitle
                      ? formatSongTitle(songTitle)
                      : currentSlide?.title || t("stageCanvas.standby")}
              </span>
              {style.showStageTone && transposedTone && (
                <span
                  className={`rounded-md font-bold shrink-0 ${
                    compact ? "px-1.5 py-0.5 text-[10px]" : "px-3 py-1 text-base"
                  }`}
                  style={{
                    backgroundColor: `${style.accentColor}26`,
                    color: style.accentColor,
                  }}
                >
                  {t("common.keyPrefix", { tone: transposedTone })}
                  {transposeSemitones !== 0
                    ? ` (${transposeSemitones > 0 ? "+" : ""}${transposeSemitones})`
                    : ""}
                </span>
              )}
              {!isNonHymnalLive && style.showSectionHeader && currentSlide?.section && (
                <span
                  className={`rounded bg-white/10 shrink-0 ${
                    compact ? "px-1.5 py-0.5 text-[10px]" : "px-2.5 py-0.5 text-sm"
                  }`}
                  style={{ color: style.textColor, opacity: 0.85 }}
                >
                  {currentSlide.section}
                </span>
              )}
            </div>
            <div className={`flex items-center shrink-0 ${compact ? "gap-2.5" : "gap-6"}`}>
              {style.showSlideCounter && totalSlides > 0 && !isNonHymnalLive && (
                <span
                  className={`tabular-nums ${compact ? "text-[10px]" : "text-base"}`}
                  style={{ color: style.textColor, opacity: 0.7 }}
                >
                  {slideIndex + 1} / {totalSlides}
                </span>
              )}
              {style.showStageClock && (
                <span
                  className={`font-mono font-bold tabular-nums ${compact ? "text-xs" : "text-2xl"}`}
                  style={{ color: style.accentColor }}
                >
                  {clock}
                </span>
              )}
            </div>
          </div>

          {/* Current Slide with Transposed Chords (Hymnal only) */}
          <div
            className={`relative z-10 flex-1 flex flex-col justify-center overflow-y-auto overflow-x-hidden ${
              compact ? "px-1" : "px-4"
            }`}
          >
            {isNonHymnalLive ? (
              <div className="text-center space-y-1.5">
                <div
                  className={`font-semibold ${compact ? "text-xs" : "text-2xl"}`}
                  style={{ color: style.accentColor }}
                >
                  {isAlertLive ? t("stageCanvas.alertInProjection") : t("stageCanvas.bibleInProjection")}
                </div>
                <div
                  className={compact ? "text-[10.5px]" : "text-base"}
                  style={{ color: style.textColor, opacity: 0.6 }}
                >
                  {t("stageCanvas.stageOnlyHymnalHint")}
                </div>
              </div>
            ) : currentSlide ? (
              <div className={compact ? "space-y-1.5" : "space-y-3"}>
                {chordSource.split("\n").map((line, lineIdx) => {
                  const segments = parseChordProLine(line, transposeSemitones);
                  return (
                    <div key={lineIdx} className="flex flex-wrap items-end leading-tight max-w-full">
                      {segments.map((seg, segIdx) => (
                        <span key={segIdx} className="inline-flex flex-col mr-0.5 max-w-full">
                          {style.showStageChords && (
                            <span
                              className="font-bold min-h-[1.25em] pr-1"
                              style={{ color: style.accentColor, fontSize: `${chordFontPx}px` }}
                            >
                              {seg.chord ?? "\u00A0"}
                            </span>
                          )}
                          <span className="break-words" style={lyricStyle}>
                            {seg.lyric || " "}
                          </span>
                        </span>
                      ))}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                className={`text-center ${compact ? "text-xs" : "text-2xl"}`}
                style={{ color: style.textColor, opacity: 0.5 }}
              >
                {t("stageCanvas.waitingForSong")}
              </div>
            )}
          </div>

          {/* Next Slide Preview + Optional/Mandatory Credits Footer */}
          {(style.showStageNextSlide ||
            (!isNonHymnalLive &&
              currentSlide?.footerCredits &&
              (currentSlide.licenseRequired || style.showCredits))) && (
            <div
              className={`relative z-10 border-t border-white/15 ${
                compact ? "pt-1.5 min-h-[44px]" : "pt-3 min-h-[110px]"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-0.5">
                {style.showStageNextSlide ? (
                  <div
                    className={`uppercase tracking-wider ${compact ? "text-[9px]" : "text-xs"}`}
                    style={{ color: style.textColor, opacity: 0.55 }}
                  >
                    {t("stageCanvas.nextLabel")}{!isNonHymnalLive && nextSlide?.section ? ` — ${nextSlide.section}` : ""}
                  </div>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-3 min-w-0">
                  {payload.nextSetlistItem && (
                    <div
                      className={`inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-2 py-0.5 truncate ${
                        compact ? "text-[9px]" : "text-xs"
                      }`}
                      style={{ color: style.accentColor }}
                    >
                      <span className="opacity-75 uppercase tracking-wider">{t("stageCanvas.upNextPrefix")}</span>
                      <span className="font-semibold truncate">{payload.nextSetlistItem.title}</span>
                      {payload.nextSetlistItem.tone && (
                        <span className="font-mono font-bold shrink-0">
                          ({payload.nextSetlistItem.tone})
                        </span>
                      )}
                    </div>
                  )}
                  {!isNonHymnalLive &&
                    currentSlide?.footerCredits &&
                    (currentSlide.licenseRequired || style.showCredits) && (
                    <div
                      className={`truncate ${compact ? "text-[9px]" : "text-xs"}`}
                      style={{ color: style.textColor, opacity: 0.6 }}
                    >
                      {currentSlide.footerCredits}
                    </div>
                  )}
                </div>
              </div>
              {style.showStageNextSlide && (
                <div
                  className="whitespace-pre-line break-words line-clamp-2"
                  style={{ color: style.textColor, opacity: 0.72, fontSize: `${nextFontPx}px` }}
                >
                  {!isNonHymnalLive && nextSlide ? nextSlide.text : t("stageCanvas.endOfPresentation")}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Private Operator -> Stage Message Banner (NEVER shown on main Projector) */}
      {payload.stageMessage?.active && payload.stageMessage.text.trim() && (
        <div
          className={`relative z-30 rounded-xl border-2 border-emerald-400/75 bg-emerald-950/90 backdrop-blur-md text-white shadow-[0_6px_28px_rgba(16,185,129,0.35)] flex items-center gap-3 shrink-0 ${
            compact ? "px-2.5 py-1.5" : "px-5 py-3.5"
          }`}
        >
          <span
            className={`rounded-full bg-emerald-400 text-slate-950 font-extrabold uppercase tracking-wider shrink-0 ${
              compact ? "px-1.5 py-0.5 text-[8px]" : "px-2.5 py-1 text-xs"
            }`}
          >
            {t("stageCanvas.boothBadge")}
          </span>
          <p
            className={`font-bold leading-snug break-words flex-1 ${
              compact ? "text-[11px]" : "text-2xl"
            }`}
          >
            {payload.stageMessage.text}
          </p>
        </div>
      )}

      {/* Local Video / YouTube Media Overlay (always muted on Stage Monitor) */}
      {payload.mediaOverlay && panicMode === "normal" && (
        <MediaOverlayPlayer overlay={payload.mediaOverlay} visorTarget="stage" />
      )}
    </div>
  );
};
