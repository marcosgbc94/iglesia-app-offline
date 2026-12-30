import { describe, expect, it } from "vitest";
import {
  eventToShortcutCombo,
  formatShortcutKeys,
  isBareNavigationCombo,
  isBareOverlayGuardCombo,
  matchesShortcutEvent,
} from "@/stores/useShortcutsStore";

describe("keyboard shortcuts helpers", () => {
  it("formats shortcut key caps for macOS and Windows", () => {
    expect(formatShortcutKeys("Mod+K", true)).toEqual(["⌘", "K"]);
    expect(formatShortcutKeys("Mod+K", false)).toEqual(["Ctrl", "K"]);
    expect(formatShortcutKeys("ArrowRight", true)).toEqual(["→"]);
    expect(formatShortcutKeys("B", false)).toEqual(["B"]);
  });

  it("matches KeyboardEvents against stored combinations on both Windows and macOS", () => {
    const cmdK = new KeyboardEvent("keydown", { key: "k", code: "KeyK", metaKey: true });
    expect(matchesShortcutEvent(cmdK, "Mod+K")).toBe(true);
    expect(matchesShortcutEvent(cmdK, "K")).toBe(false);

    const winCtrlK = new KeyboardEvent("keydown", { key: "k", code: "KeyK", ctrlKey: true });
    expect(matchesShortcutEvent(winCtrlK, "Mod+K")).toBe(true);

    const winAlt1 = new KeyboardEvent("keydown", { key: "1", code: "Digit1", altKey: true });
    expect(matchesShortcutEvent(winAlt1, "Alt+1")).toBe(true);

    // macOS Option+1 emits "¡" as e.key, resolved via e.code = "Digit1"
    const macOpt1 = new KeyboardEvent("keydown", { key: "¡", code: "Digit1", altKey: true });
    expect(matchesShortcutEvent(macOpt1, "Alt+1")).toBe(true);

    const plainB = new KeyboardEvent("keydown", { key: "b", code: "KeyB" });
    expect(matchesShortcutEvent(plainB, "B")).toBe(true);
    expect(matchesShortcutEvent(plainB, "Mod+B")).toBe(false);

    const arrowRight = new KeyboardEvent("keydown", { key: "ArrowRight", code: "ArrowRight" });
    expect(matchesShortcutEvent(arrowRight, "ArrowRight")).toBe(true);
  });

  it("captures KeyboardEvents into canonical shortcut strings", () => {
    expect(eventToShortcutCombo(new KeyboardEvent("keydown", { key: "p", ctrlKey: true }))).toBe("Mod+P");
    expect(eventToShortcutCombo(new KeyboardEvent("keydown", { key: "A", code: "KeyA", metaKey: true, shiftKey: true }))).toBe("Mod+Shift+A");
    expect(eventToShortcutCombo(new KeyboardEvent("keydown", { key: "A", code: "KeyA", ctrlKey: true, shiftKey: true }))).toBe("Mod+Shift+A");
    expect(eventToShortcutCombo(new KeyboardEvent("keydown", { key: "c" }))).toBe("C");
    expect(eventToShortcutCombo(new KeyboardEvent("keydown", { key: "Shift" }))).toBeNull();

    const macCmdShiftA = new KeyboardEvent("keydown", { key: "A", code: "KeyA", metaKey: true, shiftKey: true });
    const winCtrlShiftA = new KeyboardEvent("keydown", { key: "A", code: "KeyA", ctrlKey: true, shiftKey: true });
    expect(matchesShortcutEvent(macCmdShiftA, "Mod+Shift+A")).toBe(true);
    expect(matchesShortcutEvent(winCtrlShiftA, "Mod+Shift+A")).toBe(true);
    expect(matchesShortcutEvent(macCmdShiftA, "Mod+A")).toBe(false);
  });

  it("identifies bare navigation combos and overlay-guarded combos", () => {
    expect(isBareNavigationCombo("ArrowUp")).toBe(true);
    expect(isBareNavigationCombo("ArrowDown")).toBe(true);
    expect(isBareNavigationCombo("Space")).toBe(true);
    expect(isBareNavigationCombo("ArrowLeft")).toBe(false);
    expect(isBareNavigationCombo("Alt+ArrowUp")).toBe(false);
    expect(isBareNavigationCombo("Mod+ArrowDown")).toBe(false);

    expect(isBareOverlayGuardCombo("ArrowLeft")).toBe(true);
    expect(isBareOverlayGuardCombo("ArrowUp")).toBe(true);
    expect(isBareOverlayGuardCombo("Alt+ArrowUp")).toBe(false);
    expect(isBareOverlayGuardCombo("B")).toBe(false);
  });
});
