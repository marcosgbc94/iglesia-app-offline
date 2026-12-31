import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Church,
  Compass,
  LayoutGrid,
  Megaphone,
  Monitor,
  Play,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useT } from "@/i18n";
import { Button } from "@/components/ui/button";

const TOUR_STORAGE_PREFIX = "himnario.tour.completed.";

export function hasCompletedTour(userUuid?: string | null): boolean {
  if (!userUuid) return true;
  try {
    return localStorage.getItem(`${TOUR_STORAGE_PREFIX}${userUuid}`) === "true";
  } catch {
    return true;
  }
}

export function markTourCompleted(userUuid?: string | null): void {
  if (!userUuid) return;
  try {
    localStorage.setItem(`${TOUR_STORAGE_PREFIX}${userUuid}`, "true");
  } catch {}
}

interface TourStep {
  id: string;
  selector?: string;
  title: string;
  description: string;
  tip?: string;
  icon: React.ReactNode;
  placement?: "center" | "right" | "bottom" | "top";
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface OnboardingTourProps {
  open: boolean;
  onFinish: () => void;
  userName?: string;
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
  open,
  onFinish,
  userName,
}) => {
  const { t } = useT();
  const tourSteps: TourStep[] = [
    {
      id: "welcome",
      title: t("tour.welcomeTitle"),
      description: t("tour.welcomeDesc"),
      tip: t("tour.welcomeTip"),
      icon: <Sparkles className="h-4 w-4 text-primary" />,
      placement: "center",
    },
    {
      id: "top-nav",
      selector: '[data-tour="top-nav"]',
      title: t("tour.topNavTitle"),
      description: t("tour.topNavDesc"),
      tip: t("tour.topNavTip"),
      icon: <Compass className="h-4 w-4 text-primary" />,
      placement: "bottom",
    },
    {
      id: "sidebar",
      selector: '[data-tour="sidebar"]',
      title: t("tour.sidebarTitle"),
      description: t("tour.sidebarDesc"),
      tip: t("tour.sidebarTip"),
      icon: <LayoutGrid className="h-4 w-4 text-primary" />,
      placement: "right",
    },
    {
      id: "command-palette",
      selector: '[data-tour="command-palette"]',
      title: t("tour.paletteTitle"),
      description: t("tour.paletteDesc"),
      icon: <Search className="h-4 w-4 text-primary" />,
      placement: "bottom",
    },
    {
      id: "live-bar",
      selector: '[data-tour="live-bar"]',
      title: t("tour.liveBarTitle"),
      description: t("tour.liveBarDesc"),
      tip: t("tour.liveBarTip"),
      icon: <Play className="h-4 w-4 text-emerald-500" />,
      placement: "top",
    },
    {
      id: "live-tools",
      selector: '[data-tour="live-tools"]',
      title: t("tour.liveToolsTitle"),
      description: t("tour.liveToolsDesc"),
      tip: t("tour.liveToolsTip"),
      icon: <Megaphone className="h-4 w-4 text-amber-500" />,
      placement: "top",
    },
    {
      id: "displays",
      selector: '[data-tour="displays"]',
      title: t("tour.displaysTitle"),
      description: t("tour.displaysDesc"),
      tip: t("tour.displaysTip"),
      icon: <Monitor className="h-4 w-4 text-sky-500" />,
      placement: "top",
    },
    {
      id: "profile-menu",
      selector: '[data-tour="profile-menu"]',
      title: t("tour.profileMenuTitle"),
      description: t("tour.profileMenuDesc"),
      tip: t("tour.profileMenuTip"),
      icon: <Church className="h-4 w-4 text-primary" />,
      placement: "bottom",
    },
  ];

  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<Rect | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setStepIdx(0);
    }
  }, [open]);

  const step = tourSteps[stepIdx] ?? tourSteps[0];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === tourSteps.length - 1;

  // Measure target element & keep updated on resize
  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      if (!step.selector) {
        setTargetRect(null);
        return;
      }
      const el = document.querySelector<HTMLElement>(step.selector);
      if (!el) {
        setTargetRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        setTargetRect(null);
        return;
      }
      setTargetRect({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height,
      });
    };

    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open, step.selector]);

  // Focus card & keyboard navigation for accessibility
  useEffect(() => {
    if (!open) return;
    cardRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onFinish();
      } else if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        if (isLast) onFinish();
        else setStepIdx((i) => Math.min(tourSteps.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, isLast, onFinish, tourSteps.length]);

  if (!open) return null;

  // Compute safe floating card position near spotlight (or centered)
  const CARD_W = 360;
  const CARD_H_EST = 240;
  const MARGIN = 16;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;

  let cardStyle: React.CSSProperties;
  if (!targetRect || step.placement === "center") {
    cardStyle = {
      top: "50%",
      left: "50%",
      transform: "translate(-50%, -50%)",
      width: `min(${CARD_W}px, calc(100vw - 2rem))`,
    };
  } else {
    let top = targetRect.top;
    let left = targetRect.left;

    if (step.placement === "top") {
      left = Math.max(
        MARGIN,
        Math.min(vw - CARD_W - MARGIN, targetRect.left + targetRect.width / 2 - CARD_W / 2)
      );
      const bottom = Math.max(MARGIN, vh - targetRect.top + 14);
      cardStyle = {
        bottom: `${Math.round(bottom)}px`,
        left: `${Math.round(left)}px`,
        width: `min(${CARD_W}px, calc(100vw - 2rem))`,
      };
    } else {
      if (step.placement === "right") {
        left = targetRect.left + targetRect.width + 16;
        top = targetRect.top + 24;
      } else if (step.placement === "bottom") {
        top = targetRect.top + targetRect.height + 14;
        left = targetRect.left + targetRect.width / 2 - CARD_W / 2;
      }

      // Clamp inside viewport
      left = Math.max(MARGIN, Math.min(vw - CARD_W - MARGIN, left));
      top = Math.max(MARGIN, Math.min(vh - CARD_H_EST - MARGIN, top));

      cardStyle = {
        top: `${Math.round(top)}px`,
        left: `${Math.round(left)}px`,
        width: `min(${CARD_W}px, calc(100vw - 2rem))`,
      };
    }
  }

  const titleText =
    step.id === "welcome" && userName ? t("tour.welcomeUserTitle", { name: userName }) : step.title;

  return (
    <div className="fixed inset-0 z-[90]" aria-live="polite">
      {/* Click-blocker backdrop */}
      {!targetRect ? (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-[2px] transition-opacity"
          onClick={onFinish}
        />
      ) : (
        <>
          <div className="fixed inset-0" onClick={onFinish} />
          {/* Cutout spotlight ring */}
          <div
            className="pointer-events-none fixed rounded-xl ring-2 ring-primary shadow-[0_0_0_9999px_rgba(0,0,0,0.6)] transition-all duration-300 ease-out"
            style={{
              top: `${Math.max(0, targetRect.top - 4)}px`,
              left: `${Math.max(0, targetRect.left - 4)}px`,
              width: `${targetRect.width + 8}px`,
              height: `${targetRect.height + 8}px`,
            }}
          />
        </>
      )}

      {/* Floating accessible tour dialog card */}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-tour-title"
        aria-describedby="onboarding-tour-desc"
        tabIndex={-1}
        style={cardStyle}
        className="fixed z-[95] rounded-2xl border border-border bg-popover text-popover-foreground p-5 shadow-2xl outline-none transition-all duration-300 ease-out space-y-3.5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-8 w-8 rounded-xl bg-primary/15 border border-primary/20 flex items-center justify-center shrink-0">
              {step.icon}
            </span>
            <div className="min-w-0">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-primary flex items-center gap-1">
                <Compass className="h-3 w-3" />
                <span>
                  {t("tour.stepCounter", { current: stepIdx + 1, total: tourSteps.length })}
                </span>
              </div>
              <h2
                id="onboarding-tour-title"
                className="text-sm font-bold leading-tight truncate"
              >
                {titleText}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onFinish}
            aria-label={t("tour.closeAria")}
            title={t("tour.skipTitle")}
            className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p
          id="onboarding-tour-desc"
          className="text-xs text-muted-foreground leading-relaxed"
        >
          {step.description}
        </p>

        {step.tip && (
          <div className="rounded-xl border border-border/70 bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground leading-snug">
            {step.tip}
          </div>
        )}

        {/* Progress dots */}
        <div className="flex items-center justify-center gap-1.5 pt-0.5" aria-hidden="true">
          {tourSteps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              tabIndex={-1}
              onClick={() => setStepIdx(idx)}
              className={`h-1.5 rounded-full transition-all ${
                idx === stepIdx
                  ? "w-5 bg-primary"
                  : idx < stepIdx
                    ? "w-1.5 bg-primary/50"
                    : "w-1.5 bg-muted-foreground/30"
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-xs text-muted-foreground"
            onClick={onFinish}
          >
            {t("tour.skip")}
          </Button>
          <div className="flex items-center gap-1.5">
            {!isFirst && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                {t("tour.previous")}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (isLast) onFinish();
                else setStepIdx((i) => Math.min(tourSteps.length - 1, i + 1));
              }}
            >
              {isLast ? t("tour.finish") : t("tour.next")}
              {!isLast && <ChevronRight className="h-3.5 w-3.5" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
