import { useEffect, useState, type RefObject } from "react";

export interface UseHeaderActionsCollapseOptions {
  /** Number of inline icon buttons (e.g. RoundIconButton size="sm"). */
  buttonCount: number;
  /** Width of each inline button in px. Defaults to 28 (h-7 w-7). */
  buttonWidth?: number;
  /** Gap between inline buttons in px. Defaults to 4 (gap-1). */
  buttonGap?: number;
  /** Extra safety margin in px before collapsing. Defaults to 8. */
  buffer?: number;
  /** Re-measure when dynamic header text/badges/tabs change. */
  deps?: unknown[];
}

/**
 * Measures whether a CardHeader's left group (icon + untruncated title + badge)
 * and `buttonCount` inline icon buttons fit side-by-side without clipping.
 * Returns `true` only when the buttons do not fit and should collapse into a
 * single overflow menu trigger (three-dot DropdownMenu).
 */
export function useHeaderActionsCollapse(
  headerRef: RefObject<HTMLElement | null>,
  leftRef: RefObject<HTMLElement | null>,
  {
    buttonCount,
    buttonWidth = 28,
    buttonGap = 4,
    buffer = 8,
    deps = [],
  }: UseHeaderActionsCollapseOptions
): boolean {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (buttonCount <= 1) {
      setCollapsed(false);
      return;
    }

    const measure = () => {
      const headerEl = headerRef.current;
      const leftEl = leftRef.current;
      if (!headerEl || !leftEl) return;

      const headerWidth = headerEl.clientWidth;
      if (headerWidth <= 0) return;

      const cs = window.getComputedStyle(headerEl);
      const padL = parseFloat(cs.paddingLeft) || 0;
      const padR = parseFloat(cs.paddingRight) || 0;
      const gap = parseFloat(cs.columnGap) || parseFloat(cs.gap) || 16;

      let extraTruncated = 0;
      const truncatable = leftEl.querySelectorAll<HTMLElement>(".truncate");
      truncatable.forEach((el) => {
        const overflow = el.scrollWidth - el.clientWidth;
        if (overflow > 0) extraTruncated += overflow;
      });
      const leftIntrinsicWidth = leftEl.scrollWidth + extraTruncated;

      const inlineButtonsWidth =
        buttonCount * buttonWidth + Math.max(0, buttonCount - 1) * buttonGap;

      const available = headerWidth - padL - padR;
      const needed = leftIntrinsicWidth + gap + inlineButtonsWidth + buffer;
      const shouldCollapse = needed > available;
      setCollapsed((prev) => (prev === shouldCollapse ? prev : shouldCollapse));
    };

    measure();
    const rafId = window.requestAnimationFrame(measure);
    window.addEventListener("resize", measure);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(measure);
      if (headerRef.current) ro.observe(headerRef.current);
      if (leftRef.current) ro.observe(leftRef.current);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", measure);
      ro?.disconnect();
    };
  }, [headerRef, leftRef, buttonCount, buttonWidth, buttonGap, buffer, ...deps]);

  return collapsed;
}
