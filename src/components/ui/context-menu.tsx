import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { cn } from "@/lib/utils";

export type ContextMenuEntry =
  | {
      type: "separator";
      id?: string;
    }
  | {
      type: "label";
      label: string;
      id?: string;
    }
  | {
      type?: "item";
      id?: string;
      label: string;
      icon?: React.ReactNode;
      shortcut?: string;
      destructive?: boolean;
      disabled?: boolean;
      onSelect: () => void | Promise<void>;
    };

interface ContextMenuState {
  open: boolean;
  seq: number;
  x: number;
  y: number;
  title?: string;
  items: ContextMenuEntry[];
  openMenu: (
    e: React.MouseEvent,
    items: ContextMenuEntry[],
    title?: string
  ) => void;
  closeMenu: () => void;
}

export const useContextMenuStore = create<ContextMenuState>((set) => ({
  open: false,
  seq: 0,
  x: 0,
  y: 0,
  title: undefined,
  items: [],
  openMenu: (e, items, title) => {
    e.preventDefault();
    e.stopPropagation();
    const cleaned = compactSeparators(items);
    if (cleaned.length === 0) return;
    set((state) => ({
      open: true,
      seq: state.seq + 1,
      x: e.clientX,
      y: e.clientY,
      title,
      items: cleaned,
    }));
  },
  closeMenu: () => set({ open: false, items: [], title: undefined }),
}));

export function openContextMenu(
  e: React.MouseEvent,
  items: ContextMenuEntry[],
  title?: string
) {
  useContextMenuStore.getState().openMenu(e, items, title);
}

function compactSeparators(items: ContextMenuEntry[]): ContextMenuEntry[] {
  const out: ContextMenuEntry[] = [];
  for (const item of items) {
    if (item.type === "separator") {
      if (out.length === 0 || out[out.length - 1].type === "separator") continue;
    }
    out.push(item);
  }
  while (out.length > 0 && out[out.length - 1].type === "separator") {
    out.pop();
  }
  return out;
}

interface ContextMenuPanelProps {
  x: number;
  y: number;
  title?: string;
  items: ContextMenuEntry[];
  closeMenu: () => void;
}

const ContextMenuPanel: React.FC<ContextMenuPanelProps> = ({
  x,
  y,
  title,
  items,
  closeMenu,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ left: x, top: y, ready: false });

  useLayoutEffect(() => {
    const el = menuRef.current;
    const pad = 8;
    const width = el?.offsetWidth ?? 220;
    const height = el?.offsetHeight ?? 240;
    const maxLeft = Math.max(pad, window.innerWidth - width - pad);
    const maxTop = Math.max(pad, window.innerHeight - height - pad);
    setPos({
      left: Math.min(Math.max(pad, x), maxLeft),
      top: Math.min(Math.max(pad, y), maxTop),
      ready: true,
    });
  }, [x, y]);

  useEffect(() => {
    const onPointerDown = (ev: PointerEvent) => {
      if (menuRef.current && menuRef.current.contains(ev.target as Node)) return;
      closeMenu();
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        closeMenu();
      }
    };
    const onScroll = () => closeMenu();
    const onBlur = () => closeMenu();

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [closeMenu]);

  return (
    <div
      ref={menuRef}
      role="menu"
      style={{
        left: `${pos.left}px`,
        top: `${pos.top}px`,
        opacity: pos.ready ? 1 : 0,
      }}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-[100] min-w-[215px] max-w-[280px] overflow-hidden rounded-xl border border-border/80 bg-popover p-1.5 text-popover-foreground shadow-xl transition-opacity duration-75"
    >
      {title && (
        <div className="px-2.5 py-1.5 text-[10.5px] font-semibold text-muted-foreground truncate border-b border-border/60 mb-1">
          {title}
        </div>
      )}
      {items.map((item, idx) => {
        if (item.type === "separator") {
          return (
            <div
              key={item.id ?? `sep-${idx}`}
              className="-mx-1 my-1 h-px bg-border"
              role="separator"
            />
          );
        }
        if (item.type === "label") {
          return (
            <div
              key={item.id ?? `lbl-${idx}`}
              className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              {item.label}
            </div>
          );
        }
        return (
          <button
            key={item.id ?? `item-${idx}`}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              closeMenu();
              void item.onSelect();
            }}
            className={cn(
              "relative flex w-full cursor-pointer select-none items-center justify-between gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium outline-none transition-colors disabled:pointer-events-none disabled:opacity-45",
              item.destructive
                ? "text-destructive hover:bg-destructive/10 focus:bg-destructive/10"
                : "text-popover-foreground hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
            )}
          >
            <span className="flex items-center gap-2 min-w-0">
              {item.icon && (
                <span className="h-3.5 w-3.5 shrink-0 flex items-center justify-center [&>svg]:h-3.5 [&>svg]:w-3.5">
                  {item.icon}
                </span>
              )}
              <span className="truncate">{item.label}</span>
            </span>
            {item.shortcut && (
              <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                {item.shortcut}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

export const GlobalContextMenuHost: React.FC = () => {
  const { open, seq, x, y, title, items, closeMenu } = useContextMenuStore();

  // Suppress native browser/WKWebView context menu outside editable text inputs
  useEffect(() => {
    const onGlobalContextMenu = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      ev.preventDefault();
    };
    window.addEventListener("contextmenu", onGlobalContextMenu);
    return () => window.removeEventListener("contextmenu", onGlobalContextMenu);
  }, []);

  if (!open || items.length === 0) return null;

  return createPortal(
    <ContextMenuPanel
      key={seq}
      x={x}
      y={y}
      title={title}
      items={items}
      closeMenu={closeMenu}
    />,
    document.body
  );
};
