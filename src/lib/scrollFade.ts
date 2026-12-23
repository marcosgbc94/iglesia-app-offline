const FADE_CLASSES = ["scroll-fade-top", "scroll-fade-bottom", "scroll-fade-both"] as const;

function updateElementScrollFade(el: HTMLElement): void {
  if (
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT" ||
    el.hasAttribute("data-no-scroll-fade")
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
  };

  const scheduleScan = () => {
    if (rafId !== null) return;
    rafId = window.requestAnimationFrame(scanAll);
  };

  const onScroll = (e: Event) => {
    const target = e.target;
    if (target instanceof HTMLElement && target.classList.contains("overflow-y-auto")) {
      updateElementScrollFade(target);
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
