import { create } from "zustand";
import { tCurrent } from "@/i18n";

interface LoadingState {
  open: boolean;
  title: string;
  description?: string;
  show: (title: string, description?: string) => void;
  hide: () => void;
}

export const useLoadingStore = create<LoadingState>((set) => ({
  open: false,
  title: tCurrent("common.loading"),
  description: undefined,
  show: (title, description) => set({ open: true, title, description }),
  hide: () => set({ open: false, description: undefined }),
}));

/**
 * Runs an async operation while displaying a centered loading dialog.
 * Yields one paint frame before executing `fn` so the indicator is guaranteed
 * to appear on screen, and keeps it visible for at least `minVisibleMs` so the
 * user gets clear visual feedback instead of an imperceptible 0ms flash.
 */
export async function runWithLoading<T>(
  title: string,
  fn: () => Promise<T>,
  description?: string,
  minVisibleMs = 280
): Promise<T> {
  const startedAt = Date.now();
  useLoadingStore.getState().show(title, description);
  // Allow the browser to paint the loading overlay before heavy synchronous/IPC work
  await new Promise<void>((resolve) =>
    window.requestAnimationFrame(() => window.setTimeout(resolve, 0))
  );
  try {
    return await fn();
  } finally {
    const elapsed = Date.now() - startedAt;
    if (elapsed < minVisibleMs) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, minVisibleMs - elapsed));
    }
    useLoadingStore.getState().hide();
  }
}
