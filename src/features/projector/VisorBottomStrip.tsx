import React, { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Megaphone,
  MessageSquareText,
  Sparkles,
  Timer,
} from "lucide-react";
import { useT } from "@/i18n";
import { stripChords } from "@/lib/chordpro";
import { useProjectionStore } from "@/stores/useProjectionStore";
import { Popover } from "@/components/ui/popover";
import {
  CountdownPopoverContent,
  LowerThirdPopoverContent,
  ReactionPopoverContent,
  StageMessagePopoverContent,
} from "@/components/live/LiveToolsOverlay";

export interface SlideNeighborItem {
  badge?: string | null;
  text: string;
}

interface SlideNeighborsStripProps {
  prev: SlideNeighborItem | null;
  next: SlideNeighborItem | null;
  onPrev: () => void;
  onNext: () => void;
  /** Tighter vertical spacing when SongMediaBar (audio/video) is also rendered below. */
  compact?: boolean;
}

function cleanPreviewText(raw: string): string {
  return stripChords(raw)
    .replace(/\r?\n+/g, " · ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export const SlideNeighborsStrip: React.FC<SlideNeighborsStripProps> = ({
  prev,
  next,
  onPrev,
  onNext,
  compact = false,
}) => {
  const { t } = useT();
  const prevPreview = prev ? cleanPreviewText(prev.text) : "";
  const nextPreview = next ? cleanPreviewText(next.text) : "";

  const cardPadding = compact ? "px-3 py-2" : "px-3.5 py-2.5";
  const clampClass = compact ? "line-clamp-1" : "line-clamp-2";

  return (
    <div
      className={`relative z-10 px-3.5 ${compact ? "pt-2" : "pt-3 pb-3"} grid grid-cols-2 gap-3 shrink-0`}
    >
      {/* Left: Previous slide / verse */}
      <button
        type="button"
        disabled={!prev}
        onClick={onPrev}
        title={prev ? t("localVisor.prevSlide") : t("localVisor.noPrevSlide")}
        className={`group relative overflow-hidden rounded-2xl border text-left transition-all duration-200 flex flex-col gap-1.5 min-w-0 ${cardPadding} ${
          prev
            ? "border-border/70 bg-card/65 dark:bg-white/[0.025] hover:bg-card hover:border-foreground/25 hover:shadow-sm active:scale-[0.99] cursor-pointer"
            : "border-dashed border-border/45 bg-muted/15 opacity-55 cursor-default"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 w-full">
          <span
            className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 transition-all duration-200 ${
              prev
                ? "bg-muted/80 text-muted-foreground group-hover:bg-primary/15 group-hover:text-primary group-hover:-translate-x-0.5"
                : "bg-muted/50 text-muted-foreground/60"
            }`}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground group-hover:text-foreground transition-colors truncate">
            {t("localVisor.prevLabel")}
          </span>
          {prev?.badge && (
            <span className="ml-auto rounded-full bg-muted/75 border border-border/60 px-2 py-0.5 text-[9.5px] font-semibold text-muted-foreground truncate max-w-[120px] shrink-0">
              {prev.badge}
            </span>
          )}
        </div>
        <p
          className={`text-[11.5px] leading-relaxed ${clampClass} ${
            prev ? "text-foreground/75 group-hover:text-foreground/95 transition-colors" : "text-muted-foreground/70 italic"
          }`}
        >
          {prev ? prevPreview || "—" : t("localVisor.noPrevSlide")}
        </p>
      </button>

      {/* Right: Next slide / verse (highlighted as upcoming cue) */}
      <button
        type="button"
        disabled={!next}
        onClick={onNext}
        title={next ? t("localVisor.nextSlide") : t("localVisor.noNextSlide")}
        className={`group relative overflow-hidden rounded-2xl border text-left transition-all duration-200 flex flex-col gap-1.5 min-w-0 ${cardPadding} ${
          next
            ? "border-primary/25 bg-gradient-to-br from-primary/[0.06] via-card/75 to-card/65 dark:from-primary/[0.09] dark:via-white/[0.03] dark:to-white/[0.02] hover:border-primary/55 hover:from-primary/[0.11] hover:shadow-sm active:scale-[0.99] cursor-pointer"
            : "border-dashed border-border/45 bg-muted/15 opacity-55 cursor-default"
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 w-full">
          {next?.badge && (
            <span className="rounded-full bg-primary/12 border border-primary/25 px-2 py-0.5 text-[9.5px] font-semibold text-primary truncate max-w-[120px] shrink-0">
              {next.badge}
            </span>
          )}
          <span
            className={`ml-auto text-[10px] font-bold uppercase tracking-wider transition-colors truncate ${
              next ? "text-primary/85 group-hover:text-primary" : "text-muted-foreground"
            }`}
          >
            {t("localVisor.nextLabel")}
          </span>
          <span
            className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 transition-all duration-200 ${
              next
                ? "bg-primary/15 text-primary group-hover:bg-primary group-hover:text-primary-foreground group-hover:translate-x-0.5"
                : "bg-muted/50 text-muted-foreground/60"
            }`}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </span>
        </div>
        <p
          className={`text-[11.5px] leading-relaxed ${clampClass} ${
            next ? "text-foreground/90 font-medium" : "text-muted-foreground/70 italic"
          }`}
        >
          {next ? nextPreview || "—" : t("localVisor.noNextSlide")}
        </p>
      </button>
    </div>
  );
};

type QuickToolKey = "lowerThird" | "stageMessage" | "countdown" | "reactions";

export const AlertsLiveToolsStrip: React.FC = () => {
  const { t } = useT();
  const lowerThird = useProjectionStore((s) => s.lowerThird);
  const stageMessage = useProjectionStore((s) => s.stageMessage);
  const countdown = useProjectionStore((s) => s.countdown);
  const reaction = useProjectionStore((s) => s.reaction);

  const [openTool, setOpenTool] = useState<QuickToolKey | null>(null);

  const isLowerThirdActive = Boolean(lowerThird?.active);
  const isStageMsgActive = Boolean(stageMessage?.active);
  const isCountdownActive = Boolean(countdown?.active);
  const isReactionActive = Boolean(reaction);
  const isClockMode = countdown?.mode === "clock";

  return (
    <div className="alerts-tools-container relative z-10 px-3.5 pt-2.5 pb-2.5 shrink-0">
      <div className="alerts-tools-grid">
      {/* 1. Lower Third / Cintillo */}
      <Popover
        open={openTool === "lowerThird"}
        onOpenChange={(open) => setOpenTool(open ? "lowerThird" : null)}
        align="start"
        className="w-80 p-3.5"
        trigger={
          <button
            type="button"
            onClick={() =>
              setOpenTool((prev) => (prev === "lowerThird" ? null : "lowerThird"))
            }
            className={`group w-full rounded-xl border px-3 py-2 text-left transition-all flex items-center gap-2.5 min-w-0 cursor-pointer active:scale-[0.99] ${
              isLowerThirdActive
                ? "border-amber-500/45 bg-amber-500/[0.08] hover:bg-amber-500/[0.12]"
                : "border-border/70 bg-muted/30 hover:bg-muted/55 hover:border-amber-500/40"
            }`}
          >
            <div
              className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                isLowerThirdActive
                  ? "bg-amber-500/20 text-amber-500"
                  : "bg-background/80 border border-border/60 text-amber-500/85 group-hover:text-amber-500"
              }`}
            >
              <Megaphone className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[11px] font-semibold text-foreground truncate">
                  {t("localVisor.quickLowerThird")}
                </span>
                {isLowerThirdActive && (
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
                )}
              </div>
              <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                {isLowerThirdActive
                  ? lowerThird?.text || t("localVisor.toolActive")
                  : t("localVisor.toolReady")}
              </p>
            </div>
          </button>
        }
      >
        <LowerThirdPopoverContent onClose={() => setOpenTool(null)} />
      </Popover>

      {/* 2. Stage Message / Mensaje a Retorno */}
      <Popover
        open={openTool === "stageMessage"}
        onOpenChange={(open) => setOpenTool(open ? "stageMessage" : null)}
        align="center"
        className="w-80 p-3.5"
        trigger={
          <button
            type="button"
            onClick={() =>
              setOpenTool((prev) => (prev === "stageMessage" ? null : "stageMessage"))
            }
            className={`group w-full rounded-xl border px-3 py-2 text-left transition-all flex items-center gap-2.5 min-w-0 cursor-pointer active:scale-[0.99] ${
              isStageMsgActive
                ? "border-violet-500/45 bg-violet-500/[0.08] hover:bg-violet-500/[0.12]"
                : "border-border/70 bg-muted/30 hover:bg-muted/55 hover:border-violet-500/40"
            }`}
          >
            <div
              className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                isStageMsgActive
                  ? "bg-violet-500/20 text-violet-500"
                  : "bg-background/80 border border-border/60 text-violet-500/85 group-hover:text-violet-500"
              }`}
            >
              <MessageSquareText className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[11px] font-semibold text-foreground truncate">
                  {t("localVisor.quickStageMessage")}
                </span>
                {isStageMsgActive && (
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-500 animate-pulse shrink-0" />
                )}
              </div>
              <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                {isStageMsgActive
                  ? stageMessage?.text || t("localVisor.toolActive")
                  : t("localVisor.toolReady")}
              </p>
            </div>
          </button>
        }
      >
        <StageMessagePopoverContent onClose={() => setOpenTool(null)} />
      </Popover>

      {/* 3. Countdown / Clock */}
      <Popover
        open={openTool === "countdown"}
        onOpenChange={(open) => setOpenTool(open ? "countdown" : null)}
        align="end"
        className="w-80 p-3.5"
        trigger={
          <button
            type="button"
            onClick={() =>
              setOpenTool((prev) => (prev === "countdown" ? null : "countdown"))
            }
            className={`group w-full rounded-xl border px-3 py-2 text-left transition-all flex items-center gap-2.5 min-w-0 cursor-pointer active:scale-[0.99] ${
              isCountdownActive
                ? "border-sky-500/45 bg-sky-500/[0.08] hover:bg-sky-500/[0.12]"
                : "border-border/70 bg-muted/30 hover:bg-muted/55 hover:border-sky-500/40"
            }`}
          >
            <div
              className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                isCountdownActive
                  ? "bg-sky-500/20 text-sky-500"
                  : "bg-background/80 border border-border/60 text-sky-500/85 group-hover:text-sky-500"
              }`}
            >
              {isCountdownActive && isClockMode ? (
                <Clock className="h-3.5 w-3.5" />
              ) : (
                <Timer className="h-3.5 w-3.5" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[11px] font-semibold text-foreground truncate">
                  {t("localVisor.quickCountdown")}
                </span>
                {isCountdownActive && (
                  <span className="h-1.5 w-1.5 rounded-full bg-sky-500 animate-pulse shrink-0" />
                )}
              </div>
              <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                {isCountdownActive
                  ? countdown?.label || t("localVisor.toolActive")
                  : t("localVisor.toolReady")}
              </p>
            </div>
          </button>
        }
      >
        <CountdownPopoverContent onClose={() => setOpenTool(null)} />
      </Popover>

      {/* 4. Reactions (External Projector only) */}
      <Popover
        open={openTool === "reactions"}
        onOpenChange={(open) => setOpenTool(open ? "reactions" : null)}
        align="end"
        className="w-[336px] p-3.5"
        trigger={
          <button
            type="button"
            onClick={() =>
              setOpenTool((prev) => (prev === "reactions" ? null : "reactions"))
            }
            className={`group w-full rounded-xl border px-3 py-2 text-left transition-all flex items-center gap-2.5 min-w-0 cursor-pointer active:scale-[0.99] ${
              isReactionActive
                ? "border-pink-500/45 bg-pink-500/[0.08] hover:bg-pink-500/[0.12]"
                : "border-border/70 bg-muted/30 hover:bg-muted/55 hover:border-pink-500/40"
            }`}
          >
            <div
              className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                isReactionActive
                  ? "bg-pink-500/20 text-pink-500"
                  : "bg-background/80 border border-border/60 text-pink-500/85 group-hover:text-pink-500"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[11px] font-semibold text-foreground truncate">
                  {t("localVisor.quickReactions")}
                </span>
                {isReactionActive && (
                  <span className="h-1.5 w-1.5 rounded-full bg-pink-500 animate-pulse shrink-0" />
                )}
              </div>
              <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                {isReactionActive ? t("localVisor.toolActive") : t("localVisor.toolReady")}
              </p>
            </div>
          </button>
        }
      >
        <ReactionPopoverContent onClose={() => setOpenTool(null)} />
      </Popover>
      </div>
    </div>
  );
};
