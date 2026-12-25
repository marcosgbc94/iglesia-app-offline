import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

interface PopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: React.ReactNode;
  children: React.ReactNode;
  align?: "start" | "center" | "end";
  sideOffset?: number;
  className?: string;
}

export const Popover: React.FC<PopoverProps> = ({
  open,
  onOpenChange,
  trigger,
  children,
  align = "end",
  sideOffset = 8,
  className,
}) => {
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  const updatePosition = () => {
    const triggerEl = triggerRef.current;
    const contentEl = contentRef.current;
    if (!triggerEl || !contentEl) return;

    const tr = triggerEl.getBoundingClientRect();
    const cr = contentEl.getBoundingClientRect();
    const margin = 10;

    let left = tr.left;
    if (align === "end") {
      left = tr.right - cr.width;
    } else if (align === "center") {
      left = tr.left + tr.width / 2 - cr.width / 2;
    }

    left = Math.max(margin, Math.min(left, window.innerWidth - cr.width - margin));

    let top = tr.bottom + sideOffset;
    if (top + cr.height > window.innerHeight - margin) {
      const above = tr.top - cr.height - sideOffset;
      if (above >= margin) {
        top = above;
      } else {
        top = Math.max(margin, window.innerHeight - cr.height - margin);
      }
    }

    setCoords({ top, left });
  };

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    updatePosition();
    const onResize = () => updatePosition();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
    };
  }, [open, align, sideOffset]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (contentRef.current?.contains(target)) return;
      if (
        target instanceof Element &&
        target.closest(
          "[data-radix-select-viewport], [role='listbox'], [data-radix-menu-content]"
        )
      ) {
        return;
      }
      // Capture-phase pointerdown fires BEFORE Radix Select unmounts its portal;
      // if a nested Select listbox is open, let this click close only the Select.
      if (document.querySelector("[data-radix-select-viewport], [role='listbox']")) {
        return;
      }
      onOpenChange(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (document.querySelector("[data-radix-select-viewport], [role='listbox']")) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        onOpenChange(false);
      }
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, onOpenChange]);

  return (
    <div ref={triggerRef} className="inline-flex">
      {trigger}
      {open &&
        createPortal(
          <div
            ref={contentRef}
            role="dialog"
            style={
              coords
                ? { top: coords.top, left: coords.left }
                : { top: -9999, left: -9999, visibility: "hidden" }
            }
            className={cn(
              "fixed z-50 w-80 rounded-2xl border border-border/80 bg-popover text-popover-foreground shadow-2xl p-4 outline-none",
              className
            )}
          >
            {children}
          </div>,
          document.body
        )}
    </div>
  );
};
