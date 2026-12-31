import { create } from "zustand";
import { api } from "@/lib/tauriApi";
import { formatUserFacingErrorDetail } from "@/lib/errorFormatter";

export type ToastVariant = "success" | "info" | "warning";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

export interface ErrorDialogState {
  title: string;
  description: string;
  code?: string;
}

interface NotificationState {
  toasts: ToastItem[];
  errorDialog: ErrorDialogState | null;
  pushToast: (toast: Omit<ToastItem, "id">, durationMs?: number) => string;
  dismissToast: (id: string) => void;
  openErrorDialog: (title: string, description: string, code?: string) => void;
  closeErrorDialog: () => void;
}

let toastSeq = 0;

export const useNotificationStore = create<NotificationState>((set, get) => ({
  toasts: [],
  errorDialog: null,

  pushToast: (toast, durationMs = 3500) => {
    toastSeq += 1;
    const id = `toast-${toastSeq}-${Date.now()}`;
    set((state) => ({
      toasts: [...state.toasts.slice(-4), { ...toast, id }],
    }));

    if (durationMs > 0) {
      window.setTimeout(() => {
        get().dismissToast(id);
      }, durationMs);
    }
    return id;
  },

  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),

  openErrorDialog: (title, description, code) =>
    set({ errorDialog: { title, description, code } }),

  closeErrorDialog: () => set({ errorDialog: null }),
}));

export function notifySuccess(title: string, description?: string): void {
  useNotificationStore.getState().pushToast({ title, description, variant: "success" });
}

export function notifyInfo(title: string, description?: string): void {
  useNotificationStore.getState().pushToast({ title, description, variant: "info" });
}

export function notifyWarning(title: string, description?: string): void {
  useNotificationStore.getState().pushToast({ title, description, variant: "warning" }, 4500);
}

export function showErrorDialog(title: string, err: unknown): void {
  const rawDescription = err instanceof Error ? err.message : String(err);
  const { code, message } = formatUserFacingErrorDetail(err);
  useNotificationStore.getState().openErrorDialog(title, message, code);
  // Silently persist the raw technical error and code to the daily log file for diagnostics
  void api.writeAppLog("ERROR", "ui", `[${code}] ${title}: ${rawDescription}`).catch(() => {});
}
