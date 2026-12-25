import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { computeAutoFitFontSize, wrapTextByMaxChars } from "@/lib/slides";
import { stripChords } from "@/lib/chordpro";
import { MediaOverlayPlayer } from "@/components/media/MediaOverlayPlayer";
import {
  buildBackgroundCss,
  resolveMediaAssetUrl,
  resolveModuleStyle,
  resolveProjectionFontClass,
  type VisorTarget,
} from "@/lib/visorStyles";
import type { LiveProjectionPayload } from "@/types/models";

interface ProjectionCanvasProps {
  payload: LiveProjectionPayload;
  visorTarget?: VisorTarget;
  scrollRatio?: number;
  onScrollRatioChange?: (ratio: number) => void;
  interactiveScroll?: boolean;
  className?: string;
}

/**
 * Renders lyric text with inline `[TÍTULO]` markers (without raw brackets) and `/` repetition slashes
 * highlighted in the user's configured accent color.
 */
export function renderAccentedText(text: string, accentColor: string): React.ReactNode {
  const clean = stripChords(text);
  const parts = clean.split(/(\[[^\]]+\]|\/+)/g);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith("[") && part.endsWith("]") && part.length > 2) {
      return (
        <span key={idx} style={{ color: accentColor }} className="font-bold">
          {part.slice(1, -1)}
        </span>
      );
    }
    if (/^\/+$/.test(part)) {
      return (
        <span key={idx} style={{ color: accentColor }}>
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const ProjectionCanvas: React.FC<ProjectionCanvasProps> = ({
  payload,
  visorTarget = "projector",
  scrollRatio = 0,
  onScrollRatioChange,
  interactiveScroll = false,
  className = "",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ width: 960, height: 540 });
  const [fittedFontPx, setFittedFontPx] = useState<number | null>(null);
  const [countdownNow, setCountdownNow] = useState(() => Date.now());

  // Tick every 500ms while countdown overlay is active on screensaver
  useEffect(() => {
    if (!payload.countdown?.active) return;
    setCountdownNow(Date.now());
    const id = window.setInterval(() => setCountdownNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [payload.countdown?.active, payload.countdown?.targetEpochMs]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const rawW = entry.contentRect.width;
        const rawH = entry.contentRect.height;
        // Ignore hidden (display: none) 0x0 measurements when switching tabs
        if (rawW < 10 || rawH < 10) continue;
        const nextW = Math.round(Math.max(200, rawW));
        const nextH = Math.round(Math.max(120, rawH));
        setDims((prev) =>
          prev.width === nextW && prev.height === nextH ? prev : { width: nextW, height: nextH }
        );
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Apply external scroll ratio sync
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll > 0) {
      el.scrollTop = Math.round(maxScroll * scrollRatio);
    }
  }, [scrollRatio, payload.currentSlide?.id]);

  const { preferences, panicMode, currentSlide, source, slideIndex, totalSlides } = payload;

  const activeModule =
    panicMode === "screensaver"
      ? "screensaver"
      : source === "alert" || currentSlide?.kind === "alert"
        ? "alerts"
        : source === "bible" || currentSlide?.kind === "bible"
          ? "bible"
          : "hymnal";

  const style = useMemo(
    () => resolveModuleStyle(preferences, activeModule, visorTarget),
    [preferences, activeModule, visorTarget]
  );

  const effectiveMaxChars = payload.maxCharsPerLine ?? 30;
  const displaySlideText = useMemo(() => {
    if (!currentSlide) return "";
    if (
      style.enforceMaxCharsPerLine &&
      currentSlide.kind !== "cover" &&
      currentSlide.kind !== "end"
    ) {
      return wrapTextByMaxChars(currentSlide.text, effectiveMaxChars);
    }
    return currentSlide.text;
  }, [currentSlide, style.enforceMaxCharsPerLine, effectiveMaxChars]);

  // When Ajuste de línea (wordWrap) is OFF, use vertical scroll at exact user font size.
  // When Ajuste de línea (wordWrap) is ON, never scroll: shrink font size from user max ONLY until all lines fit.
  const isScrollMode = !style.wordWrap;
  const shouldAutoShrinkToFit = style.wordWrap;

  const maxFontPx = useMemo(() => {
    const scaleFactor = dims.width / 1280;
    if (!currentSlide) return Math.round(48 * scaleFactor);
    if (currentSlide.kind === "cover") {
      return Math.max(18, Math.round(style.fontSize * 1.15 * scaleFactor));
    }
    if (currentSlide.kind === "end") {
      return Math.max(22, Math.round(72 * scaleFactor));
    }
    return Math.max(12, Math.round(style.fontSize * scaleFactor));
  }, [currentSlide, dims.width, style.fontSize]);

  const minFontPx = useMemo(
    () => Math.max(10, Math.round(14 * (dims.width / 1280))),
    [dims.width]
  );

  // Fast initial estimate before synchronous DOM measurement
  const estimatedFontSize = useMemo(() => {
    if (!currentSlide || !shouldAutoShrinkToFit) return maxFontPx;
    if (currentSlide.kind === "cover" || currentSlide.kind === "end") return maxFontPx;
    return computeAutoFitFontSize(
      displaySlideText,
      dims.width,
      dims.height,
      minFontPx,
      maxFontPx
    );
  }, [currentSlide, displaySlideText, shouldAutoShrinkToFit, dims.width, dims.height, minFontPx, maxFontPx]);

  // Synchronous pixel-accurate DOM fit algorithm:
  // Starts at user's chosen maxFontPx; if all lines fit, keeps maxFontPx untouched.
  // Otherwise binary-searches downward until scrollHeight <= clientHeight && scrollWidth <= clientWidth.
  useLayoutEffect(() => {
    if (!shouldAutoShrinkToFit || !currentSlide || currentSlide.kind === "cover" || currentSlide.kind === "end") {
      setFittedFontPx(null);
      return;
    }
    const bodyEl = scrollRef.current;
    const textEl = textRef.current;
    if (!bodyEl || !textEl) return;
    if (bodyEl.clientHeight < 20 || bodyEl.clientWidth < 20) return;

    const fitsAt = (px: number) => {
      textEl.style.fontSize = `${px}px`;
      return bodyEl.scrollHeight <= bodyEl.clientHeight + 1 && bodyEl.scrollWidth <= bodyEl.clientWidth + 1;
    };

    if (fitsAt(maxFontPx)) {
      setFittedFontPx(maxFontPx);
      return;
    }

    let lo = minFontPx;
    let hi = maxFontPx;
    let best = minFontPx;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (fitsAt(mid)) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    textEl.style.fontSize = `${best}px`;
    setFittedFontPx(best);
  }, [
    shouldAutoShrinkToFit,
    currentSlide?.id,
    displaySlideText,
    currentSlide?.kind,
    maxFontPx,
    minFontPx,
    dims.width,
    dims.height,
    style.fontFamily,
    style.bold,
    style.strokeEnabled,
    style.strokeWidth,
    style.showBibleInlineTitle,
    style.showBibleSectionTitle,
    style.showBibleSubtitleOnEverySlide,
  ]);

  const computedFontSize = shouldAutoShrinkToFit
    ? (fittedFontPx ?? estimatedFontSize)
    : maxFontPx;

  const textStyle: React.CSSProperties = {
    color: style.textColor,
    fontSize: `${computedFontSize}px`,
    fontWeight: style.bold ? 700 : 400,
    lineHeight: 1.3,
    textShadow: style.shadowEnabled
      ? `0 3px 12px ${style.shadowColor}, 0 1px 4px ${style.shadowColor}`
      : undefined,
    WebkitTextStroke: style.strokeEnabled
      ? `${style.strokeWidth}px ${style.strokeColor}`
      : undefined,
    whiteSpace: "pre-wrap",
    wordBreak: "normal",
    overflowWrap: "break-word",
  };

  const bgAssetUrl = useMemo(() => {
    if (style.backgroundType !== "image" && style.backgroundType !== "video") return null;
    return resolveMediaAssetUrl(style.backgroundPath);
  }, [style.backgroundType, style.backgroundPath]);

  const containerBgStyle: React.CSSProperties =
    panicMode === "blackout" ? { backgroundColor: "#000000" } : buildBackgroundCss(style);

  const shouldShowFooterCredits = Boolean(
    currentSlide?.footerCredits &&
      currentSlide.kind !== "note" &&
      (currentSlide.licenseRequired || style.showCredits)
  );

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden flex items-center justify-center ${resolveProjectionFontClass(
        style.fontFamily
      )} ${className}`}
      style={containerBgStyle}
    >
      {/* Background image/video (hidden on blackout) */}
      {panicMode !== "blackout" && style.backgroundType === "image" && bgAssetUrl && (
        <img
          src={bgAssetUrl}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
          style={{ filter: style.backgroundBlur > 0 ? `blur(${style.backgroundBlur}px)` : undefined }}
        />
      )}
      {panicMode !== "blackout" && style.backgroundType === "video" && bgAssetUrl && (
        <video
          key={bgAssetUrl}
          src={bgAssetUrl}
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
          style={{ filter: style.backgroundBlur > 0 ? `blur(${style.backgroundBlur}px)` : undefined }}
        />
      )}

      {/* Overlay (only when image/video is active) */}
      {panicMode !== "blackout" &&
        (style.backgroundType === "image" || style.backgroundType === "video") && (
          <div
            className="absolute inset-0"
            style={{
              backgroundColor: preferences.backgroundOverlayColor || "#000000",
              opacity: style.backgroundOverlayOpacity,
            }}
          />
        )}

      {/* Foreground Content */}
      {panicMode === "normal" && currentSlide && (
        <div className="relative z-10 w-full h-full flex flex-col justify-between px-[6%] py-[5%]">
          {/* Header (Bible reference / Mix title / Section) */}
          <div className="flex items-center justify-between text-xs opacity-85 min-h-[1.5em]">
            <div
              style={{
                color: style.accentColor,
                fontSize: `${Math.max(11, computedFontSize * 0.42)}px`,
              }}
              className="font-semibold tracking-wide"
            >
              {currentSlide.kind === "bible" && style.showBibleReference && currentSlide.title}
              {currentSlide.kind === "alert" && style.showSectionHeader && currentSlide.title}
              {currentSlide.kind === "lyric" &&
                style.showSectionHeader &&
                (currentSlide.title && payload.songTitle !== currentSlide.title
                  ? currentSlide.section
                    ? `${currentSlide.title} — ${currentSlide.section}`
                    : currentSlide.title
                  : currentSlide.section || null)}
              {style.showSlideCounter &&
              currentSlide.subPageIndex &&
              currentSlide.subPageTotal
                ? ` (${currentSlide.subPageIndex}/${currentSlide.subPageTotal})`
                : ""}
            </div>
            {style.showSlideCounter && totalSlides > 0 && currentSlide.kind !== "note" && (
              <div
                style={{
                  color: style.textColor,
                  fontSize: `${Math.max(10, computedFontSize * 0.34)}px`,
                }}
                className="opacity-70 tabular-nums"
              >
                {slideIndex + 1} / {totalSlides}
              </div>
            )}
          </div>

          {/* Center Stage Body */}
          <div
            ref={scrollRef}
            onScroll={(e) => {
              if (!interactiveScroll || !onScrollRatioChange) return;
              const el = e.currentTarget;
              const maxScroll = el.scrollHeight - el.clientHeight;
              if (maxScroll > 0) {
                onScrollRatioChange(el.scrollTop / maxScroll);
              }
            }}
            className={`flex-1 flex flex-col items-center ${
              isScrollMode ? "justify-start overflow-y-auto py-4" : "justify-center overflow-hidden"
            } text-center`}
          >
            {currentSlide.kind === "cover" ? (
              <div className="space-y-3">
                <h1 style={{ ...textStyle, color: style.accentColor }}>{currentSlide.title}</h1>
                {currentSlide.subtitle && (
                  <p
                    style={{
                      color: style.textColor,
                      fontSize: `${Math.max(12, computedFontSize * 0.45)}px`,
                    }}
                    className="opacity-85"
                  >
                    {currentSlide.subtitle}
                  </p>
                )}
              </div>
            ) : currentSlide.kind === "end" ? (
              <div style={{ ...textStyle, color: style.accentColor }} className="tracking-widest">
                FIN
              </div>
            ) : (
              <div className="w-full max-w-[94%]">
                {currentSlide.kind === "bible" && style.showBibleInlineTitle && currentSlide.title && (
                  <div
                    style={{
                      color: style.accentColor,
                      fontSize: `${Math.max(13, computedFontSize * 0.56)}px`,
                    }}
                    className="mb-1.5 font-bold tracking-wide"
                  >
                    {currentSlide.title}
                    {currentSlide.bibleCode ? ` · ${currentSlide.bibleCode}` : ""}
                  </div>
                )}
                {currentSlide.kind === "bible" &&
                  style.showBibleSectionTitle &&
                  currentSlide.subtitle &&
                  (style.showBibleSubtitleOnEverySlide ||
                    currentSlide.isSectionStart !== false) && (
                    <div
                      style={{
                        color: style.accentColor,
                        fontSize: `${Math.max(11, computedFontSize * 0.44)}px`,
                      }}
                      className="mb-2.5 font-semibold opacity-90 italic"
                    >
                      {currentSlide.subtitle}
                    </div>
                  )}
                <div
                  key={`${currentSlide.id}-${slideIndex}`}
                  ref={textRef}
                  style={textStyle}
                  className={`projection-transition-${payload.slideTransition ?? "fade"}`}
                >
                  {renderAccentedText(displaySlideText, style.accentColor)}
                </div>
              </div>
            )}
          </div>

          {/* Footer Credits / Mandatory License */}
          <div className="min-h-[1.2em] text-center">
            {shouldShowFooterCredits && (
              <p
                style={{
                  color: style.textColor,
                  fontSize: `${Math.max(9, computedFontSize * 0.28)}px`,
                }}
                className="opacity-75 truncate"
              >
                {currentSlide.footerCredits}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Screensaver Church Logo */}
      {(() => {
        const cd = payload.countdown;
        const cdRemaining =
          cd?.active && cd.mode !== "clock"
            ? Math.max(0, Math.ceil((cd.targetEpochMs - countdownNow) / 1000))
            : null;
        const isCountdownHiddenOnFinish =
          cd?.active &&
          cd.mode !== "clock" &&
          cdRemaining === 0 &&
          cd.finishAction === "hide_to_screensaver";
        const isCountdownVisible = Boolean(cd?.active && !isCountdownHiddenOnFinish);

        return (
          <>
            {panicMode === "screensaver" && payload.screensaverLogo?.dataUrl && (
              payload.screensaverLogo.position === "center" ? (
                !isCountdownVisible && (
                  <img
                    src={payload.screensaverLogo.dataUrl}
                    alt="Logo iglesia"
                    className="relative z-10 max-h-[38%] max-w-[50%] object-contain drop-shadow-[0_6px_24px_rgba(0,0,0,0.55)] projection-slide-fade"
                  />
                )
              ) : (
                <img
                  src={payload.screensaverLogo.dataUrl}
                  alt="Logo iglesia"
                  className={`absolute z-10 max-h-[16%] max-w-[22%] object-contain opacity-90 drop-shadow-[0_4px_14px_rgba(0,0,0,0.5)] ${
                    payload.screensaverLogo.position === "top-left"
                      ? "top-[4%] left-[4%]"
                      : "bottom-[4%] right-[4%]"
                  }`}
                />
              )
            )}

            {/* Screensaver Countdown Timer or Live Clock */}
            {panicMode === "screensaver" && isCountdownVisible && cd && (() => {
              const isClock = cd.mode === "clock";
              const remainingSec = isClock ? 1 : (cdRemaining ?? 0);
              const showFinishMessage =
                !isClock && remainingSec === 0 && cd.finishAction === "show_message";

              let formatted = "";
              if (isClock) {
                const nowDate = new Date(countdownNow);
                const showSecs = Boolean(cd.showSeconds);
                const use24h = cd.use24Hour !== false;
                formatted = new Intl.DateTimeFormat("es", {
                  hour: "2-digit",
                  minute: "2-digit",
                  ...(showSecs ? { second: "2-digit" } : {}),
                  hour12: !use24h,
                }).format(nowDate);
              } else {
                const hrs = Math.floor(remainingSec / 3600);
                const mins = Math.floor((remainingSec % 3600) / 60);
                const secs = remainingSec % 60;
                formatted =
                  hrs > 0
                    ? `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
                    : `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
              }

              const progressPct =
                !isClock && cd.totalDurationMs && cd.totalDurationMs > 0
                  ? Math.min(
                      100,
                      Math.max(
                        0,
                        Math.round(
                          ((cd.totalDurationMs - Math.max(0, cd.targetEpochMs - countdownNow)) /
                            cd.totalDurationMs) *
                            100
                        )
                      )
                    )
                  : null;

              const scale = dims.width / 1280;
              return (
                <div className="relative z-10 flex flex-col items-center justify-center text-center px-8 projection-slide-fade max-w-[85%]">
                  {payload.screensaverLogo?.dataUrl && payload.screensaverLogo.position === "center" && (
                    <img
                      src={payload.screensaverLogo.dataUrl}
                      alt="Logo iglesia"
                      className="max-h-[22vh] max-w-[32%] object-contain mb-3 drop-shadow-[0_4px_16px_rgba(0,0,0,0.55)]"
                    />
                  )}
                  {showFinishMessage ? (
                    <div
                      style={{
                        color: style.textColor,
                        fontSize: `${Math.max(22, Math.round(64 * scale))}px`,
                        textShadow: "0 4px 20px rgba(0,0,0,0.65)",
                      }}
                      className="font-bold tracking-wide leading-tight"
                    >
                      {cd.finishMessage?.trim() || "¡Bienvenidos!"}
                    </div>
                  ) : (
                    <>
                      {cd.label.trim() && (
                        <div
                          style={{
                            color: style.accentColor,
                            fontSize: `${Math.max(14, Math.round(36 * scale))}px`,
                          }}
                          className="font-semibold tracking-wide uppercase mb-2 drop-shadow-md"
                        >
                          {cd.label}
                        </div>
                      )}
                      <div
                        style={{
                          color: style.textColor,
                          fontSize: `${Math.max(28, Math.round(112 * scale))}px`,
                          textShadow: "0 4px 20px rgba(0,0,0,0.65)",
                        }}
                        className="font-bold tabular-nums tracking-wider leading-none"
                      >
                        {formatted}
                      </div>
                      {progressPct !== null && (
                        <div
                          className="mt-5 w-64 max-w-[60vw] h-1.5 rounded-full overflow-hidden bg-white/20"
                          style={{ minWidth: `${Math.max(96, Math.round(280 * scale))}px` }}
                        >
                          <div
                            className="h-full rounded-full transition-all duration-500 ease-linear"
                            style={{
                              width: `${progressPct}%`,
                              backgroundColor: style.accentColor,
                            }}
                          />
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })()}
          </>
        );
      })()}

      {/* Lower Third / Non-intrusive Announcement Banner */}
      {panicMode !== "blackout" &&
        payload.lowerThird?.active &&
        payload.lowerThird.text.trim() && (
          <div
            className="absolute inset-x-0 bottom-0 z-20 px-[4%] py-[2%] bg-black/80 backdrop-blur-md border-t border-white/15 flex items-center gap-3 projection-slide-fade"
          >
            <span
              className="self-stretch w-1.5 rounded-full shrink-0"
              style={{ backgroundColor: style.accentColor }}
            />
            <p
              style={{
                color: "#ffffff",
                fontSize: `${Math.max(11, Math.round(28 * (dims.width / 1280)))}px`,
              }}
              className="font-semibold leading-snug truncate"
            >
              {payload.lowerThird.text}
            </p>
          </div>
        )}

      {/* Local Video / YouTube Media Overlay */}
      {payload.mediaOverlay && panicMode === "normal" && (
        <MediaOverlayPlayer overlay={payload.mediaOverlay} visorTarget={visorTarget} />
      )}
    </div>
  );
};
