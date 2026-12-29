const FADE_CLASSES = ["scroll-fade-top", "scroll-fade-bottom", "scroll-fade-both"] as const;
const FADE_X_CLASSES = ["scroll-fade-left", "scroll-fade-right", "scroll-fade-x-both"] as const;

function updateElementScrollFade(el: HTMLElement): void {
  const role = el.getAttribute("role");
  if (
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT" ||
    el.hasAttribute("data-no-scroll-fade") ||
    role === "menu" ||
    role === "dialog" ||
    role === "listbox"
  ) {
    return;
  }

  const maxScroll = el.scrollHeight - el.clientHeight;
  if (maxScroll <= 4) {
    el.classList.remove(...FADE_CLASSES);
    return;
  }

  const canScrollUp = el.scrollTop > 4;
  const canScrollDown = maxScroll - el.scrollTop > 4;

  const target =
    canScrollUp && canScrollDown
      ? "scroll-fade-both"
      : canScrollUp
        ? "scroll-fade-top"
        : canScrollDown
          ? "scroll-fade-bottom"
          : null;

  for (const cls of FADE_CLASSES) {
    if (cls === target) {
      if (!el.classList.contains(cls)) el.classList.add(cls);
    } else if (el.classList.contains(cls)) {
      el.classList.remove(cls);
    }
  }
}

function updateElementHorizontalScrollFade(el: HTMLElement): void {
  const maxScroll = el.scrollWidth - el.clientWidth;
  if (maxScroll <= 4) {
    el.classList.remove(...FADE_X_CLASSES);
    return;
  }

  const canScrollLeft = el.scrollLeft > 4;
  const canScrollRight = maxScroll - el.scrollLeft > 4;

  const target =
    canScrollLeft && canScrollRight
      ? "scroll-fade-x-both"
      : canScrollLeft
        ? "scroll-fade-left"
        : canScrollRight
          ? "scroll-fade-right"
          : null;

  for (const cls of FADE_X_CLASSES) {
    if (cls === target) {
      if (!el.classList.contains(cls)) el.classList.add(cls);
    } else if (el.classList.contains(cls)) {
      el.classList.remove(cls);
    }
  }
}

/**
 * Automatically applies subtle top/bottom alpha scroll-fade masks to all
 * `.overflow-y-auto` containers whenever they actually have content overflowing
 * above or below the viewport.
 */
export function initGlobalScrollFades(): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }

  let rafId: number | null = null;

  const scanAll = () => {
    rafId = null;
    const nodes = document.querySelectorAll<HTMLElement>(".overflow-y-auto");
    for (let i = 0; i < nodes.length; i++) {
      updateElementScrollFade(nodes[i]);
    }
    const xNodes = document.querySelectorAll<HTMLElement>("[data-scroll-fade-x]");
    for (let i = 0; i < xNodes.length; i++) {
      updateElementHorizontalScrollFade(xNodes[i]);
    }
  };

  const scheduleScan = () => {
    if (rafId !== null) return;
    rafId = window.requestAnimationFrame(scanAll);
  };

  const onScroll = (e: Event) => {
    const target = e.target;
    if (target instanceof HTMLElement) {
      if (target.classList.contains("overflow-y-auto")) {
        updateElementScrollFade(target);
      }
      if (target.hasAttribute("data-scroll-fade-x")) {
        updateElementHorizontalScrollFade(target);
      }
    }
  };

  window.addEventListener("scroll", onScroll, { capture: true, passive: true });
  window.addEventListener("resize", scheduleScan, { passive: true });

  const observer = new MutationObserver(scheduleScan);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
  });

  scheduleScan();

  return () => {
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", scheduleScan);
    observer.disconnect();
    if (rafId !== null) window.cancelAnimationFrame(rafId);
  };
}

/**
 * Scrolls the nearest scrollable list container with two-slide lookahead in both
 * directions: when moving down and the next slide (`activeIndex + 1`) reaches
 * the bottom edge, scrolls further down to reveal up to `activeIndex + 2`; when
 * moving up and the previous slide (`activeIndex - 1`) reaches the top edge,
 * scrolls further up to reveal up to `activeIndex - 2`. Always keeps the active
 * slide fully inside the viewport.
 */
export function scrollSlideIntoViewWithLookahead(
  attrName: string,
  activeIndex: number,
  block: ScrollLogicalPosition = "nearest"
): void {
  const activeEl = document.querySelector<HTMLElement>(`[${attrName}="${activeIndex}"]`);
  if (!activeEl) return;

  if (block === "center") {
    activeEl.scrollIntoView({ block: "center", behavior: "smooth" });
    return;
  }

  const container = activeEl.closest<HTMLElement>(".overflow-y-auto");
  if (!container) {
    activeEl.scrollIntoView({ block, behavior: "smooth" });
    return;
  }

  const getEl = (idx: number) =>
    idx >= 0 ? document.querySelector<HTMLElement>(`[${attrName}="${idx}"]`) : null;

  const containerRect = container.getBoundingClientRect();
  const relTop = (el: HTMLElement) =>
    el.getBoundingClientRect().top - containerRect.top + container.scrollTop;
  const relBottom = (el: HTMLElement) =>
    el.getBoundingClientRect().bottom - containerRect.top + container.scrollTop;

  const padding = 12;
  const activeTop = relTop(activeEl);
  const activeBottom = relBottom(activeEl);

  const prevEl = getEl(activeIndex - 1) ?? activeEl;
  const prev2El = getEl(activeIndex - 2) ?? prevEl;
  const nextEl = getEl(activeIndex + 1) ?? activeEl;
  const next2El = getEl(activeIndex + 2) ?? nextEl;

  const viewTop = container.scrollTop;
  const viewBottom = container.scrollTop + container.clientHeight;
  const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);

  const triggerTop = relTop(prevEl) - padding;
  const triggerBottom = relBottom(nextEl) + padding;

  const needsScrollUp = activeTop - padding < viewTop || triggerTop < viewTop;
  const needsScrollDown = activeBottom + padding > viewBottom || triggerBottom > viewBottom;

  if (needsScrollDown && !needsScrollUp) {
    const desiredBottom = relBottom(next2El) + padding;
    const rawTarget = desiredBottom - container.clientHeight;
    // Never push the active slide above the top edge of the container
    const clampedTarget = Math.min(rawTarget, activeTop - padding);
    container.scrollTo({
      top: Math.max(0, Math.min(maxScroll, clampedTarget)),
      behavior: "smooth",
    });
  } else if (needsScrollUp && !needsScrollDown) {
    const desiredTop = relTop(prev2El) - padding;
    // Never push the active slide below the bottom edge of the container
    const minVisibleTop = activeBottom + padding - container.clientHeight;
    const clampedTarget = Math.max(desiredTop, minVisibleTop);
    container.scrollTo({
      top: Math.max(0, Math.min(maxScroll, clampedTarget)),
      behavior: "smooth",
    });
  } else if (needsScrollUp && needsScrollDown) {
    // Active slide + neighbors exceed viewport height: anchor active slide cleanly near the top
    container.scrollTo({
      top: Math.max(0, Math.min(maxScroll, activeTop - padding)),
      behavior: "smooth",
    });
  }
}
