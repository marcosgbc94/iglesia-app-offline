import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toIntlLocale, useT } from "@/i18n";
import { computeAutoFitFontSize, wrapTextByMaxChars } from "@/lib/slides";
import { stripChords } from "@/lib/chordpro";
import { MediaOverlayPlayer } from "@/components/media/MediaOverlayPlayer";
import { useLowPowerMode } from "@/lib/usePowerStatus";
import { resolveExternalOverlayLayout } from "@/lib/projectionLayout";
import {
  buildBackgroundCss,
  resolveMediaAssetUrl,
  resolveModuleStyle,
  resolveProjectionFontClass,
  type VisorTarget,
} from "@/lib/visorStyles";
import type { LiveProjectionPayload } from "@/types/models";

interface CrossfadeLoopVideoProps {
  src: string;
  blurPx: number;
  paused?: boolean;
}

/**
 * Single-decoder looping background video that automatically pauses when hidden
 * (e.g., inactive workspace tabs or minimized window) to preserve GPU/battery.
 */
export const SingleLoopVideo: React.FC<CrossfadeLoopVideoProps> = ({
  src,
  blurPx,
  paused = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (paused) {
      v.pause();
    } else {
      void v.play().catch(() => {});
    }
  }, [paused, src]);

  useEffect(() => {
    const v = videoRef.current;
    return () => {
      v?.pause();
    };
  }, [src]);

  return (
    <video
      ref={videoRef}
      src={src}
      autoPlay={!paused}
      loop
      muted
      playsInline
      preload={paused ? "none" : "auto"}
      className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      style={{
        filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
        transform: "translateZ(0)",
      }}
    />
  );
};

/**
 * Dual-video seamless crossfade looper for short ambient background videos.
 * Only one video decodes frames normally; the standby video starts right before
 * the active video ends so both smoothly crossfade instead of hard-jumping.
 * Automatically pauses both decoders when hidden (`paused = true`).
 */
export const CrossfadeLoopVideo: React.FC<CrossfadeLoopVideoProps> = ({
  src,
  blurPx,
  paused = false,
}) => {
  const videoARef = useRef<HTMLVideoElement | null>(null);
  const videoBRef = useRef<HTMLVideoElement | null>(null);
  const [activeSlot, setActiveSlot] = useState<0 | 1>(0);
  const [fadeMs, setFadeMs] = useState<number>(1000);
  const fadingRef = useRef(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const activeSlotRef = useRef<0 | 1>(0);
  activeSlotRef.current = activeSlot;
  const cleanupTimerRef = useRef<number | null>(null);

  useEffect(() => {
    fadingRef.current = false;
    setActiveSlot(0);
    activeSlotRef.current = 0;
    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }
    const vA = videoARef.current;
    const vB = videoBRef.current;
    if (vB) {
      vB.pause();
      try {
        vB.currentTime = 0;
      } catch {
        // ignore if metadata not loaded yet
      }
    }
    if (vA) {
      try {
        vA.currentTime = 0;
      } catch {
        // ignore
      }
      if (pausedRef.current) {
        vA.pause();
      } else {
        void vA.play().catch(() => {});
      }
    }
    return () => {
      if (cleanupTimerRef.current !== null) {
        window.clearTimeout(cleanupTimerRef.current);
        cleanupTimerRef.current = null;
      }
      if (vA) {
        vA.pause();
      }
      if (vB) {
        vB.pause();
      }
    };
  }, [src]);

  useEffect(() => {
    const vA = videoARef.current;
    const vB = videoBRef.current;
    if (paused) {
      if (cleanupTimerRef.current !== null) {
        window.clearTimeout(cleanupTimerRef.current);
        cleanupTimerRef.current = null;
        fadingRef.current = false;
      }
      vA?.pause();
      vB?.pause();
      return;
    }
    const activeVideo = activeSlotRef.current === 0 ? vA : vB;
    const idleVideo = activeSlotRef.current === 0 ? vB : vA;
    idleVideo?.pause();
    void activeVideo?.play().catch(() => {});
  }, [paused]);

  const triggerCrossfade = (fromSlot: 0 | 1, durationSec: number) => {
    if (fadingRef.current || pausedRef.current) return;
    const nextSlot: 0 | 1 = fromSlot === 0 ? 1 : 0;
    const outgoing = fromSlot === 0 ? videoARef.current : videoBRef.current;
    const incoming = nextSlot === 0 ? videoARef.current : videoBRef.current;
    if (!incoming) return;

    fadingRef.current = true;
    const computedFadeSec = Math.min(1.2, Math.max(0.4, durationSec * 0.22));
    const computedFadeMs = Math.round(computedFadeSec * 1000);
    setFadeMs(computedFadeMs);

    try {
      incoming.currentTime = 0;
    } catch {
      // ignore
    }
    void incoming.play().catch(() => {});
    setActiveSlot(nextSlot);

    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
    }
    cleanupTimerRef.current = window.setTimeout(() => {
      if (outgoing) {
        outgoing.pause();
        try {
          outgoing.currentTime = 0;
        } catch {
          // ignore
        }
      }
      fadingRef.current = false;
      cleanupTimerRef.current = null;
    }, computedFadeMs + 100);
  };

  const handleTimeUpdate = (slot: 0 | 1, e: React.SyntheticEvent<HTMLVideoElement>) => {
    if (pausedRef.current || slot !== activeSlot || fadingRef.current) return;
    const v = e.currentTarget;
    const dur = v.duration;
    if (!Number.isFinite(dur) || dur <= 0.5) return;
    const fadeSec = Math.min(1.2, Math.max(0.4, dur * 0.22));
    if (dur - v.currentTime <= fadeSec) {
      triggerCrossfade(slot, dur);
    }
  };

  const handleEnded = (slot: 0 | 1, e: React.SyntheticEvent<HTMLVideoElement>) => {
    if (pausedRef.current || slot !== activeSlot) return;
    const dur = e.currentTarget.duration;
    triggerCrossfade(slot, Number.isFinite(dur) && dur > 0 ? dur : 4);
  };

  const blurStyle = blurPx > 0 ? `blur(${blurPx}px)` : undefined;

  return (
    <div className="absolute inset-0 z-0 pointer-events-none">
      <video
        ref={videoARef}
        src={src}
        autoPlay={!paused}
        muted
        playsInline
        preload={paused ? "none" : "auto"}
        onTimeUpdate={(e) => handleTimeUpdate(0, e)}
        onEnded={(e) => handleEnded(0, e)}
        className="absolute inset-0 w-full h-full object-cover transition-opacity ease-in-out"
        style={{
          filter: blurStyle,
          opacity: activeSlot === 0 ? 1 : 0,
          zIndex: activeSlot === 0 ? 1 : 0,
          transitionDuration: `${fadeMs}ms`,
          willChange: "opacity",
          transform: "translateZ(0)",
        }}
      />
      <video
        ref={videoBRef}
        src={src}
        muted
        playsInline
        preload={paused ? "none" : "metadata"}
        onTimeUpdate={(e) => handleTimeUpdate(1, e)}
        onEnded={(e) => handleEnded(1, e)}
        className="absolute inset-0 w-full h-full object-cover transition-opacity ease-in-out"
        style={{
          filter: blurStyle,
          opacity: activeSlot === 1 ? 1 : 0,
          zIndex: activeSlot === 1 ? 1 : 0,
          transitionDuration: `${fadeMs}ms`,
          willChange: "opacity",
          transform: "translateZ(0)",
        }}
      />
    </div>
  );
};

interface ScreensaverStyledTextProps {
  idPrefix: string;
  text: string;
  fontPx: number;
  lineHeight: number;
  color: string;
  gradientEnabled: boolean;
  gradientEndColor: string;
  gradientAngle: number;
  curve: number;
  bold: boolean;
  shadow: boolean;
  shadowColor: string;
  strokeEnabled: boolean;
  strokeColor: string;
  strokeWidthPx: number;
  align: "left" | "center" | "right";
  maxWidthPx: number;
}

const ScreensaverStyledText: React.FC<ScreensaverStyledTextProps> = ({
  idPrefix,
  text,
  fontPx,
  lineHeight,
  color,
  gradientEnabled,
  gradientEndColor,
  gradientAngle,
  curve,
  bold,
  shadow,
  shadowColor,
  strokeEnabled,
  strokeColor,
  strokeWidthPx,
  align,
  maxWidthPx,
}) => {
  const safeCurve = Math.max(-100, Math.min(100, curve || 0));
  const strokePx = Math.max(0.5, strokeWidthPx);
  const safeShadowColor = shadowColor || "#000000";

  if (safeCurve === 0) {
    if (gradientEnabled) {
      return (
        <div
          style={{
            filter: shadow ? `drop-shadow(0 3px 14px ${safeShadowColor})` : undefined,
          }}
        >
          <div
            style={{
              fontSize: `${fontPx}px`,
              fontWeight: bold ? 700 : 400,
              textAlign: align,
              lineHeight,
              whiteSpace: "pre-wrap",
              overflowWrap: "break-word",
              backgroundImage: `linear-gradient(${gradientAngle}deg, ${color}, ${gradientEndColor})`,
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
              WebkitTextFillColor: "transparent",
              WebkitTextStroke: strokeEnabled ? `${strokePx}px ${strokeColor}` : undefined,
              paintOrder: strokeEnabled ? "stroke fill" : undefined,
            }}
          >
            {text}
          </div>
        </div>
      );
    }

    return (
      <div
        style={{
          color,
          fontSize: `${fontPx}px`,
          fontWeight: bold ? 700 : 400,
          textAlign: align,
          textShadow: shadow ? `0 3px 16px ${safeShadowColor}` : undefined,
          WebkitTextStroke: strokeEnabled ? `${strokePx}px ${strokeColor}` : undefined,
          paintOrder: strokeEnabled ? "stroke fill" : undefined,
          lineHeight,
          whiteSpace: "pre-wrap",
          overflowWrap: "break-word",
        }}
      >
        {text}
      </div>
    );
  }

  // Curved text via inline SVG <textPath> (supports gradient + shadow + multiline)
  const lines = text.split("\n");
  const maxChars = Math.max(4, ...lines.map((l) => l.length));
  const svgWidth = Math.max(
    fontPx * 5,
    Math.min(maxWidthPx, Math.round(maxChars * fontPx * 0.68 + fontPx * 2.4))
  );
  const arcOffset = (safeCurve / 100) * Math.min(svgWidth * 0.3, fontPx * 3.2);
  const padX = Math.max(12, Math.round(fontPx * 0.4));
  const lineBoxH = Math.max(fontPx * 1.4, Math.abs(arcOffset) + fontPx * 1.55);
  const baseY = arcOffset >= 0 ? Math.abs(arcOffset) + fontPx * 1.05 : fontPx * 1.05;
  const ctrlY = baseY - arcOffset * 2;
  const textAnchor = align === "left" ? "start" : align === "right" ? "end" : "middle";
  const startOffset = align === "left" ? "3%" : align === "right" ? "97%" : "50%";
  const lineGapPx = Math.round((lineHeight - 1.25) * fontPx * 0.85);

  return (
    <div
      className="flex flex-col items-center"
      style={{
        gap: `${Math.max(-Math.round(fontPx * 0.35), lineGapPx)}px`,
        filter: shadow ? `drop-shadow(0 3px 12px ${safeShadowColor})` : undefined,
      }}
    >
      {lines.map((line, idx) => {
        const pathId = `${idPrefix}-arc-${idx}`;
        const gradId = `${idPrefix}-grad-${idx}`;
        return (
          <svg
            key={idx}
            width={svgWidth}
            height={Math.round(lineBoxH)}
            viewBox={`0 0 ${svgWidth} ${Math.round(lineBoxH)}`}
            overflow="visible"
            className="block max-w-full"
          >
            <defs>
              <path
                id={pathId}
                d={`M ${padX},${baseY} Q ${svgWidth / 2},${ctrlY} ${svgWidth - padX},${baseY}`}
                fill="none"
              />
              {gradientEnabled && (
                <linearGradient
                  id={gradId}
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="0%"
                  gradientTransform={`rotate(${gradientAngle - 90}, 0.5, 0.5)`}
                >
                  <stop offset="0%" stopColor={color} />
                  <stop offset="100%" stopColor={gradientEndColor} />
                </linearGradient>
              )}
            </defs>
            <text
              fill={gradientEnabled ? `url(#${gradId})` : color}
              stroke={strokeEnabled ? strokeColor : undefined}
              strokeWidth={strokeEnabled ? strokePx * 1.6 : undefined}
              strokeLinejoin="round"
              paintOrder="stroke"
              fontSize={fontPx}
              fontWeight={bold ? 700 : 400}
              textAnchor={textAnchor}
              style={{ fontFamily: "inherit" }}
            >
              <textPath href={`#${pathId}`} startOffset={startOffset}>
                {line || " "}
              </textPath>
            </text>
          </svg>
        );
      })}
    </div>
  );
};

interface ProjectionCanvasProps {
  payload: LiveProjectionPayload;
  visorTarget?: VisorTarget;
  scrollRatio?: number;
  onScrollRatioChange?: (ratio: number) => void;
  interactiveScroll?: boolean;
  disableVideoCrossfade?: boolean;
  videoPaused?: boolean;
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
  disableVideoCrossfade = false,
  videoPaused = false,
  className = "",
}) => {
  const { t, locale } = useT();
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ width: 960, height: 540 });
  const [fittedFontPx, setFittedFontPx] = useState<number | null>(null);
  const [countdownNow, setCountdownNow] = useState(() => Date.now());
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
    const initialRect = el.getBoundingClientRect();
    setIsCanvasVisible(initialRect.width >= 10 && initialRect.height >= 10);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const rawW = entry.contentRect.width;
        const rawH = entry.contentRect.height;
        const visible = rawW >= 10 && rawH >= 10;
        setIsCanvasVisible((prev) => (prev === visible ? prev : visible));
        // Ignore hidden (display: none) 0x0 measurements when switching tabs
        if (!visible) continue;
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

  const hasLowerThird = Boolean(
    panicMode !== "blackout" &&
      payload.lowerThird?.active &&
      payload.lowerThird.text.trim()
  );

  const overlayLayout = resolveExternalOverlayLayout({
    logo: payload.screensaverLogo,
    panicMode,
    visorTarget,
    hasLowerThird,
  });

  const showSlideCounter = Boolean(
    panicMode === "normal" &&
      currentSlide &&
      style.showSlideCounter &&
      totalSlides > 0 &&
      currentSlide.kind !== "note"
  );

  const slideCounterText = showSlideCounter ? `${slideIndex + 1} / ${totalSlides}` : null;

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
        style.backgroundVideoCrossfade !== false && !lowPowerMode && !disableVideoCrossfade ? (
          <CrossfadeLoopVideo
            key={bgAssetUrl}
            src={bgAssetUrl}
            blurPx={style.backgroundBlur}
            paused={videoPaused || !isCanvasVisible || isDocHidden}
          />
        ) : (
          <SingleLoopVideo
            key={bgAssetUrl}
            src={bgAssetUrl}
            blurPx={!lowPowerMode ? style.backgroundBlur : 0}
            paused={videoPaused || !isCanvasVisible || isDocHidden}
          />
        )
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
          <div
            className={`flex items-center justify-between gap-3 text-xs opacity-85 min-h-[1.5em] ${
              overlayLayout.headerInsetLeft ? "pl-[16%]" : ""
            } ${overlayLayout.headerInsetRight ? "pr-[16%]" : ""}`}
          >
            <div className="flex items-center gap-3 min-w-0">
              {showSlideCounter && overlayLayout.slideCounterCorner === "top-left" && (
                <div
                  style={{
                    color: style.textColor,
                    fontSize: `${Math.max(10, computedFontSize * 0.34)}px`,
                  }}
                  className="opacity-70 tabular-nums shrink-0"
                >
                  {slideCounterText}
                </div>
              )}
              <div
                style={{
                  color: style.accentColor,
                  fontSize: `${Math.max(11, computedFontSize * 0.42)}px`,
                }}
                className="font-semibold tracking-wide truncate"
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
            </div>
            {showSlideCounter && overlayLayout.slideCounterCorner === "top-right" && (
              <div
                style={{
                  color: style.textColor,
                  fontSize: `${Math.max(10, computedFontSize * 0.34)}px`,
                }}
                className="opacity-70 tabular-nums shrink-0"
              >
                {slideCounterText}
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
                {t("common.endMarker")}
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
          <div
            className={`min-h-[1.2em] text-center ${
              overlayLayout.footerInsetSides ? "px-[16%]" : ""
            }`}
          >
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

      {/* Bottom-corner Slide / Page Counter (when positioned at bottom-left or bottom-right) */}
      {showSlideCounter &&
        (overlayLayout.slideCounterCorner === "bottom-left" ||
          overlayLayout.slideCounterCorner === "bottom-right") && (
          <div
            style={{
              color: style.textColor,
              fontSize: `${Math.max(10, computedFontSize * 0.34)}px`,
              bottom: overlayLayout.slideCounterLiftedForLowerThird ? "11%" : "4.2%",
              left: overlayLayout.slideCounterCorner === "bottom-left" ? "5%" : "auto",
              right: overlayLayout.slideCounterCorner === "bottom-right" ? "5%" : "auto",
            }}
            className="pointer-events-none absolute z-10 opacity-70 tabular-nums transition-[bottom] duration-200"
          >
            {slideCounterText}
          </div>
        )}

      {/* Church Logo (Screensaver and optional Live Projection) + Screensaver Overlays */}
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

        const cornerBottomOffset = overlayLayout.logoLiftedForLowerThird ? "11%" : "3.5%";

        return (
          <>
            {overlayLayout.showLogo && payload.screensaverLogo?.dataUrl && (
              overlayLayout.logoPosition === "center" ? (
                !(panicMode === "screensaver" && isCountdownVisible) && (
                  <img
                    src={payload.screensaverLogo.dataUrl}
                    alt={t("projectionCanvas.churchLogoAlt")}
                    className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 object-contain object-center projection-slide-fade ${
                      overlayLayout.logoMode === "screensaver"
                        ? "z-[5] max-h-[38%] max-w-[50%] opacity-60 drop-shadow-[0_6px_24px_rgba(0,0,0,0.55)]"
                        : "z-[2] max-h-[34%] max-w-[44%] opacity-15"
                    }`}
                  />
                )
              ) : (
                <img
                  key={`${overlayLayout.logoPosition}-${overlayLayout.logoMode}`}
                  src={payload.screensaverLogo.dataUrl}
                  alt={t("projectionCanvas.churchLogoAlt")}
                  style={
                    overlayLayout.logoPosition === "top-left"
                      ? {
                          top: "3.5%",
                          left: "3.5%",
                          right: "auto",
                          bottom: "auto",
                          objectPosition: "top left",
                        }
                      : overlayLayout.logoPosition === "top-right"
                        ? {
                            top: "3.5%",
                            right: "3.5%",
                            left: "auto",
                            bottom: "auto",
                            objectPosition: "top right",
                          }
                        : overlayLayout.logoPosition === "bottom-left"
                          ? {
                              bottom: cornerBottomOffset,
                              left: "3.5%",
                              top: "auto",
                              right: "auto",
                              objectPosition: "bottom left",
                            }
                          : {
                              bottom: cornerBottomOffset,
                              right: "3.5%",
                              top: "auto",
                              left: "auto",
                              objectPosition: "bottom right",
                            }
                  }
                  className={`pointer-events-none absolute z-10 object-contain drop-shadow-[0_4px_14px_rgba(0,0,0,0.5)] transition-[bottom] duration-200 projection-slide-fade ${
                    overlayLayout.logoMode === "screensaver"
                      ? "max-h-[16%] max-w-[22%] opacity-65"
                      : "max-h-[11%] max-w-[15%] opacity-75"
                  }`}
                />
              )
            )}

            {/* Floating Decorative Image (External Projector ONLY) */}
            {panicMode === "screensaver" &&
              visorTarget === "projector" &&
              style.screensaverImageEnabled &&
              style.screensaverImagePath &&
              !(style.screensaverImageHideOnCountdown && isCountdownVisible) && (() => {
                const imgUrl = resolveMediaAssetUrl(style.screensaverImagePath);
                if (!imgUrl) return null;
                const posX = Math.max(5, Math.min(95, style.screensaverImagePosX ?? 50));
                const posY = Math.max(5, Math.min(95, style.screensaverImagePosY ?? 25));
                const sizePct = Math.max(5, Math.min(60, style.screensaverImageSize ?? 22));
                const opacityPct = Math.max(10, Math.min(100, style.screensaverImageOpacity ?? 100));
                return (
                  <img
                    src={imgUrl}
                    alt={t("projectionCanvas.screensaverImageAlt")}
                    className="pointer-events-none absolute z-10 object-contain drop-shadow-[0_6px_20px_rgba(0,0,0,0.45)] projection-slide-fade"
                    style={{
                      left: `${posX}%`,
                      top: `${posY}%`,
                      transform: `translate(-${posX}%, -${posY}%)`,
                      height: `${sizePct}%`,
                      width: "auto",
                      maxWidth: "85%",
                      opacity: opacityPct / 100,
                    }}
                  />
                );
              })()}

            {/* Permanent Screensaver Text (External Projector ONLY) */}
            {panicMode === "screensaver" &&
              visorTarget === "projector" &&
              style.screensaverTextEnabled &&
              style.screensaverText.trim() &&
              !(style.screensaverTextHideOnCountdown && isCountdownVisible) && (() => {
                const scale = dims.width / 1280;
                const posX = Math.max(5, Math.min(95, style.screensaverTextPosX ?? 50));
                const posY = Math.max(5, Math.min(95, style.screensaverTextPosY ?? 50));
                const rot = Math.max(-180, Math.min(180, style.screensaverTextRotation ?? 0));
                const fontPx = Math.max(12, Math.round((style.screensaverTextFontSize || 48) * scale));
                return (
                  <div
                    className={`pointer-events-none absolute z-10 projection-slide-fade ${
                      style.screensaverTextBgEnabled
                        ? style.backgroundType === "video"
                          ? "rounded-2xl bg-black/60 border border-white/15 px-6 py-3 shadow-xl"
                          : "rounded-2xl bg-black/50 backdrop-blur-md border border-white/15 px-6 py-3 shadow-xl"
                        : "px-4"
                    } ${resolveProjectionFontClass(
                      style.screensaverTextFontFamily || style.fontFamily
                    )}`}
                    style={{
                      left: `${posX}%`,
                      top: `${posY}%`,
                      transform: `translate(-${posX}%, -${posY}%)${rot !== 0 ? ` rotate(${rot}deg)` : ""}`,
                      width: "max-content",
                      maxWidth: "90%",
                    }}
                  >
                    <ScreensaverStyledText
                      idPrefix="ss-title"
                      text={style.screensaverText}
                      fontPx={fontPx}
                      lineHeight={style.screensaverTextLineHeight || 1.25}
                      color={style.screensaverTextColor || "#ffffff"}
                      gradientEnabled={Boolean(style.screensaverTextGradientEnabled)}
                      gradientEndColor={style.screensaverTextGradientEndColor || "#38bdf8"}
                      gradientAngle={style.screensaverTextGradientAngle ?? 90}
                      curve={style.screensaverTextCurve ?? 0}
                      bold={Boolean(style.screensaverTextBold)}
                      shadow={Boolean(style.screensaverTextShadow)}
                      shadowColor={style.screensaverTextShadowColor || "#000000"}
                      strokeEnabled={Boolean(style.screensaverTextStrokeEnabled)}
                      strokeColor={style.screensaverTextStrokeColor || "#000000"}
                      strokeWidthPx={Math.max(1, (style.screensaverTextStrokeWidth ?? 2) * scale)}
                      align={style.screensaverTextAlign || "center"}
                      maxWidthPx={Math.round(dims.width * 0.88)}
                    />
                  </div>
                );
              })()}

            {/* Permanent Screensaver Subtitle (External Projector ONLY) */}
            {panicMode === "screensaver" &&
              visorTarget === "projector" &&
              style.screensaverSubtitleEnabled &&
              style.screensaverSubtitle.trim() &&
              !(style.screensaverSubtitleHideOnCountdown && isCountdownVisible) && (() => {
                const scale = dims.width / 1280;
                const posX = Math.max(5, Math.min(95, style.screensaverSubtitlePosX ?? 50));
                const posY = Math.max(5, Math.min(95, style.screensaverSubtitlePosY ?? 64));
                const fontPx = Math.max(10, Math.round((style.screensaverSubtitleFontSize || 30) * scale));
                return (
                  <div
                    className={`pointer-events-none absolute z-10 projection-slide-fade ${
                      style.screensaverSubtitleBgEnabled
                        ? style.backgroundType === "video"
                          ? "rounded-2xl bg-black/60 border border-white/15 px-5 py-2.5 shadow-xl"
                          : "rounded-2xl bg-black/50 backdrop-blur-md border border-white/15 px-5 py-2.5 shadow-xl"
                        : "px-4"
                    } ${resolveProjectionFontClass(
                      style.screensaverSubtitleFontFamily || style.fontFamily
                    )}`}
                    style={{
                      left: `${posX}%`,
                      top: `${posY}%`,
                      transform: `translate(-${posX}%, -${posY}%)`,
                      width: "max-content",
                      maxWidth: "90%",
                    }}
                  >
                    <ScreensaverStyledText
                      idPrefix="ss-sub"
                      text={style.screensaverSubtitle}
                      fontPx={fontPx}
                      lineHeight={style.screensaverSubtitleLineHeight || 1.3}
                      color={style.screensaverSubtitleColor || "#e2e8f0"}
                      gradientEnabled={Boolean(style.screensaverSubtitleGradientEnabled)}
                      gradientEndColor={style.screensaverSubtitleGradientEndColor || "#f59e0b"}
                      gradientAngle={style.screensaverSubtitleGradientAngle ?? 90}
                      curve={style.screensaverSubtitleCurve ?? 0}
                      bold={Boolean(style.screensaverSubtitleBold)}
                      shadow={Boolean(style.screensaverSubtitleShadow)}
                      shadowColor={style.screensaverSubtitleShadowColor || "#000000"}
                      strokeEnabled={Boolean(style.screensaverSubtitleStrokeEnabled)}
                      strokeColor={style.screensaverSubtitleStrokeColor || "#000000"}
                      strokeWidthPx={Math.max(1, (style.screensaverSubtitleStrokeWidth ?? 2) * scale)}
                      align={style.screensaverSubtitleAlign || "center"}
                      maxWidthPx={Math.round(dims.width * 0.88)}
                    />
                  </div>
                );
              })()}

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
                formatted = new Intl.DateTimeFormat(toIntlLocale(locale), {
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
              const cdPosX = Math.max(5, Math.min(95, cd.posX ?? 50));
              const cdPosY = Math.max(5, Math.min(95, cd.posY ?? 50));
              const cdTextColor = cd.textColor || style.textColor;
              const cdAccentColor = cd.accentColor || style.accentColor;
              return (
                <div
                  className={`pointer-events-none absolute z-20 flex flex-col items-center justify-center text-center projection-slide-fade ${
                    cd.showBackground
                      ? style.backgroundType === "video"
                        ? "rounded-3xl bg-black/60 border border-white/15 px-8 py-5 shadow-2xl"
                        : "rounded-3xl bg-black/50 backdrop-blur-md border border-white/15 px-8 py-5 shadow-2xl"
                      : "px-6"
                  }`}
                  style={{
                    left: `${cdPosX}%`,
                    top: `${cdPosY}%`,
                    transform: `translate(-${cdPosX}%, -${cdPosY}%)`,
                    width: "max-content",
                    maxWidth: "88%",
                  }}
                >
                  {payload.screensaverLogo?.dataUrl && payload.screensaverLogo.position === "center" && (
                    <img
                      src={payload.screensaverLogo.dataUrl}
                      alt={t("projectionCanvas.churchLogoAlt")}
                      className="max-h-[22vh] max-w-[32%] object-contain opacity-60 mb-3 drop-shadow-[0_4px_16px_rgba(0,0,0,0.55)]"
                    />
                  )}
                  {showFinishMessage ? (
                    <div
                      style={{
                        color: cdTextColor,
                        fontSize: `${Math.max(22, Math.round(64 * scale))}px`,
                        textShadow: "0 4px 20px rgba(0,0,0,0.65)",
                      }}
                      className="font-bold tracking-wide leading-tight"
                    >
                      {cd.finishMessage?.trim() || t("projectionCanvas.defaultFinishMessage")}
                    </div>
                  ) : (
                    <>
                      {cd.label.trim() && (
                        <div
                          style={{
                            color: cdAccentColor,
                            fontSize: `${Math.max(14, Math.round(36 * scale))}px`,
                          }}
                          className="font-semibold tracking-wide uppercase mb-2 drop-shadow-md"
                        >
                          {cd.label}
                        </div>
                      )}
                      <div
                        style={{
                          color: cdTextColor,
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
                              backgroundColor: cdAccentColor,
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
            className={`absolute inset-x-0 bottom-0 z-20 px-[4%] py-[2%] border-t border-white/15 flex items-center gap-3 projection-slide-fade ${
              style.backgroundType === "video" ? "bg-black/85" : "bg-black/80 backdrop-blur-md"
            }`}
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
