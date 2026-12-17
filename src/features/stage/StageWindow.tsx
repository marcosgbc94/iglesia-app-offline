import React, { useEffect, useState } from "react";
import { api } from "@/lib/tauriApi";
import { parseChordProLine, transposeChord } from "@/lib/chordpro";
import { DEFAULT_PREFERENCES } from "@/stores/useProjectionStore";
import type { LiveProjectionPayload } from "@/types/models";

const INITIAL_PAYLOAD: LiveProjectionPayload = {
  source: "none",
  panicMode: "screensaver",
  currentSlide: null,
  nextSlide: null,
  slideIndex: 0,
  totalSlides: 0,
  transposeSemitones: 0,
  songTitle: null,
  songTone: null,
  preferences: DEFAULT_PREFERENCES,
};

export const StageWindow: React.FC = () => {
  const [payload, setPayload] = useState<LiveProjectionPayload>(INITIAL_PAYLOAD);
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    api.listenProjectionState((next) => setPayload(next)).then((fn) => {
      unlisten = fn;
      void api.requestProjectionSync();
    });
    return () => unlisten?.();
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    }, 10000);
    return () => window.clearInterval(id);
  }, []);

  const { currentSlide, nextSlide, slideIndex, totalSlides, transposeSemitones, songTone, songTitle } = payload;
  const activeTone = currentSlide?.tone || songTone;
  const transposedTone = activeTone ? transposeChord(activeTone, transposeSemitones) : null;
  const chordSource = currentSlide?.chordText || currentSlide?.text || "";

  return (
    <div className="w-screen h-screen bg-zinc-950 text-zinc-100 flex flex-col p-6 gap-4 overflow-hidden">
      {/* Top Stage Header */}
      <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
        <div className="flex items-center gap-4">
          <span className="text-lg font-bold text-amber-400">
            {songTitle || currentSlide?.title || "En espera"}
          </span>
          {transposedTone && (
            <span className="px-3 py-1 rounded-md bg-amber-500/20 text-amber-300 font-bold text-base">
              Tono: {transposedTone}
              {transposeSemitones !== 0 ? ` (${transposeSemitones > 0 ? "+" : ""}${transposeSemitones})` : ""}
            </span>
          )}
          {currentSlide?.section && (
            <span className="px-2.5 py-0.5 rounded bg-zinc-800 text-zinc-300 text-sm">
              {currentSlide.section}
            </span>
          )}
        </div>
        <div className="flex items-center gap-6">
          {totalSlides > 0 && (
            <span className="text-base text-zinc-400 tabular-nums">
              Diapositiva {slideIndex + 1} / {totalSlides}
            </span>
          )}
          <span className="text-2xl font-mono font-bold text-emerald-400 tabular-nums">{clock}</span>
        </div>
      </div>

      {/* Current Slide with Transposed Chords */}
      <div className="flex-1 flex flex-col justify-center overflow-y-auto px-4">
        {currentSlide ? (
          <div className="space-y-3">
            {chordSource.split("\n").map((line, lineIdx) => {
              const segments = parseChordProLine(line, transposeSemitones);
              return (
                <div key={lineIdx} className="flex flex-wrap items-end leading-tight">
                  {segments.map((seg, segIdx) => (
                    <span key={segIdx} className="inline-flex flex-col mr-0.5">
                      <span className="text-xl font-bold text-amber-400 min-h-[1.3em] pr-1">
                        {seg.chord ?? "\u00A0"}
                      </span>
                      <span className="text-4xl font-semibold text-white whitespace-pre">
                        {seg.lyric || " "}
                      </span>
                    </span>
                  ))}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center text-zinc-500 text-2xl">
            Esperando proyección desde Operador...
          </div>
        )}
      </div>

      {/* Next Slide Preview */}
      <div className="border-t border-zinc-800 pt-3 min-h-[110px]">
        <div className="text-xs uppercase tracking-wider text-zinc-500 mb-1">
          Siguiente {nextSlide?.section ? `— ${nextSlide.section}` : ""}
        </div>
        <div className="text-xl text-zinc-400 whitespace-pre-line line-clamp-3">
          {nextSlide ? nextSlide.text : "Fin de la presentación"}
        </div>
      </div>
    </div>
  );
};
