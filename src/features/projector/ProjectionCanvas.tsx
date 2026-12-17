import React, { useEffect, useMemo, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { computeAutoFitFontSize } from "@/lib/slides";
import { stripChords } from "@/lib/chordpro";
import type { LiveProjectionPayload } from "@/types/models";

interface ProjectionCanvasProps {
  payload: LiveProjectionPayload;
  scrollRatio?: number;
  onScrollRatioChange?: (ratio: number) => void;
  interactiveScroll?: boolean;
  className?: string;
}

function resolveFontClass(fontFamily: string): string {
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

/**
 * Renders lyric text with `/` repetition slashes highlighted in the accent color.
 */
function renderAccentedText(text: string, accentColor: string): React.ReactNode {
  const clean = stripChords(text);
  const parts = clean.split(/(\/\/|\/)/g);
  return parts.map((part, idx) =>
    part === "/" || part === "//" ? (
      <span key={idx} style={{ color: accentColor }}>
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const ProjectionCanvas: React.FC<ProjectionCanvasProps> = ({
  payload,
  scrollRatio = 0,
  onScrollRatioChange,
  interactiveScroll = false,
  className = "",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ width: 960, height: 540 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setDims({
          width: Math.max(200, entry.contentRect.width),
          height: Math.max(120, entry.contentRect.height),
        });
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

  const isScrollMode =
    (source === "song" && preferences.hymnalOverflowMode === "scroll_sync") ||
    (source === "bible" && preferences.bibleOverflowMode === "scroll_sync");

  const computedFontSize = useMemo(() => {
    const scaleFactor = dims.width / 1280;
    if (!currentSlide) return Math.round(48 * scaleFactor);
    if (currentSlide.kind === "cover") {
      return Math.max(18, Math.round(preferences.songBaseFontSize * 1.15 * scaleFactor));
    }
    if (currentSlide.kind === "end") {
      return Math.max(22, Math.round(72 * scaleFactor));
    }
    if (source === "song" && preferences.hymnalOverflowMode === "auto_fit") {
      const fitted = computeAutoFitFontSize(
        currentSlide.text,
        dims.width,
        dims.height,
        Math.max(12, Math.round(18 * scaleFactor)),
        Math.max(20, Math.round(preferences.songBaseFontSize * scaleFactor))
      );
      return fitted;
    }
    const base = source === "bible" ? preferences.bibleBaseFontSize : preferences.songBaseFontSize;
    return Math.max(12, Math.round(base * scaleFactor));
  }, [currentSlide, dims.width, dims.height, preferences, source]);

  const textStyle: React.CSSProperties = {
    color: preferences.textColor,
    fontSize: `${computedFontSize}px`,
    fontWeight: preferences.bold ? 700 : 400,
    lineHeight: 1.3,
    textShadow: preferences.shadowEnabled
      ? `0 3px 12px ${preferences.shadowColor}, 0 1px 4px ${preferences.shadowColor}`
      : undefined,
    WebkitTextStroke: preferences.strokeEnabled
      ? `${preferences.strokeWidth}px ${preferences.strokeColor}`
      : undefined,
    whiteSpace: source === "song" && !preferences.hymnalWordWrap ? "pre" : "pre-wrap",
    wordBreak: "normal",
    overflowWrap: "break-word",
  };

  const bgAssetUrl = useMemo(() => {
    const path =
      panicMode === "screensaver" ? preferences.screensaverPath : preferences.backgroundPath;
    if (!path) return null;
    try {
      return convertFileSrc(path);
    } catch {
      return path;
    }
  }, [panicMode, preferences.backgroundPath, preferences.screensaverPath]);

  const bgType =
    panicMode === "screensaver" ? preferences.screensaverType : preferences.backgroundType;

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden flex items-center justify-center ${resolveFontClass(
        preferences.fontFamily
      )} ${className}`}
      style={{ backgroundColor: panicMode === "blackout" ? "#000000" : preferences.backgroundColor }}
    >
      {/* Background image/video (hidden on blackout) */}
      {panicMode !== "blackout" && bgType === "image" && bgAssetUrl && (
        <img
          src={bgAssetUrl}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
          style={{ filter: preferences.backgroundBlur > 0 ? `blur(${preferences.backgroundBlur}px)` : undefined }}
        />
      )}
      {panicMode !== "blackout" && bgType === "video" && bgAssetUrl && (
        <video
          src={bgAssetUrl}
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
          style={{ filter: preferences.backgroundBlur > 0 ? `blur(${preferences.backgroundBlur}px)` : undefined }}
        />
      )}

      {/* Overlay */}
      {panicMode !== "blackout" && bgType !== "solid" && (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: preferences.backgroundOverlayColor,
            opacity: preferences.backgroundOverlayOpacity,
          }}
        />
      )}

      {/* Foreground Content */}
      {panicMode === "normal" && currentSlide && (
        <div className="relative z-10 w-full h-full flex flex-col justify-between px-[6%] py-[5%]">
          {/* Header (Bible reference / Mix title / Section) */}
          <div className="flex items-center justify-between text-xs opacity-85 min-h-[1.5em]">
            <div style={{ color: preferences.accentColor, fontSize: `${Math.max(11, computedFontSize * 0.42)}px` }} className="font-semibold tracking-wide">
              {currentSlide.kind === "bible" && currentSlide.title}
              {currentSlide.kind === "lyric" && currentSlide.title && payload.songTitle !== currentSlide.title
                ? currentSlide.title
                : null}
              {currentSlide.subPageIndex && currentSlide.subPageTotal
                ? ` (${currentSlide.subPageIndex}/${currentSlide.subPageTotal})`
                : ""}
            </div>
            {preferences.showSlideCounter && totalSlides > 0 && currentSlide.kind !== "note" && (
              <div
                style={{ color: preferences.textColor, fontSize: `${Math.max(10, computedFontSize * 0.34)}px` }}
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
                <h1 style={{ ...textStyle, color: preferences.accentColor }}>{currentSlide.title}</h1>
                {currentSlide.subtitle && (
                  <p
                    style={{
                      color: preferences.textColor,
                      fontSize: `${Math.max(12, computedFontSize * 0.45)}px`,
                    }}
                    className="opacity-85"
                  >
                    {currentSlide.subtitle}
                  </p>
                )}
              </div>
            ) : currentSlide.kind === "end" ? (
              <div style={{ ...textStyle, color: preferences.accentColor }} className="tracking-widest">
                FIN
              </div>
            ) : (
              <div className="w-full max-w-[94%]">
                {currentSlide.kind === "bible" && currentSlide.subtitle && (
                  <div
                    style={{
                      color: preferences.accentColor,
                      fontSize: `${Math.max(11, computedFontSize * 0.45)}px`,
                    }}
                    className="mb-2 font-semibold"
                  >
                    {currentSlide.subtitle}
                  </div>
                )}
                <div style={textStyle}>{renderAccentedText(currentSlide.text, preferences.accentColor)}</div>
              </div>
            )}
          </div>

          {/* Footer Credits / CCLI */}
          <div className="min-h-[1.2em] text-center">
            {preferences.showCredits && currentSlide.footerCredits && currentSlide.kind !== "note" && (
              <p
                style={{
                  color: preferences.textColor,
                  fontSize: `${Math.max(9, computedFontSize * 0.28)}px`,
                }}
                className="opacity-70 truncate"
              >
                {currentSlide.footerCredits}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
