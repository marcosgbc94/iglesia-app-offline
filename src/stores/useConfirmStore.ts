import { create } from "zustand";

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "destructive";
}

interface ConfirmState {
  open: boolean;
  options: ConfirmOptions | null;
  resolver: ((confirmed: boolean) => void) | null;
  requestConfirm: (options: ConfirmOptions) => Promise<boolean>;
  resolveConfirm: (confirmed: boolean) => void;
}

export const useConfirmStore = create<ConfirmState>((set, get) => ({
  open: false,
  options: null,
  resolver: null,

  requestConfirm: (options) => {
    // Resolve any previous pending dialog as cancelled before opening a new one
    const prev = get().resolver;
    if (prev) prev(false);

    return new Promise<boolean>((resolve) => {
      set({
        open: true,
        options,
        resolver: resolve,
      });
    });
  },

  resolveConfirm: (confirmed) => {
    const resolver = get().resolver;
    set({ open: false, options: null, resolver: null });
    if (resolver) resolver(confirmed);
  },
}));

/**
 * Imperative helper to request user confirmation before executing any system action.
 */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  return useConfirmStore.getState().requestConfirm(options);
}
