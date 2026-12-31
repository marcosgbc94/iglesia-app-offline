import { beforeEach, describe, expect, it } from "vitest";
import {
  notifySuccess,
  showErrorDialog,
  useNotificationStore,
} from "@/stores/useNotificationStore";

describe("useNotificationStore", () => {
  beforeEach(() => {
    useNotificationStore.setState({ toasts: [], errorDialog: null });
  });

  it("pushes and dismisses success toast notifications", () => {
    notifySuccess("Registro guardado", "Se agregó correctamente al catálogo.");
    const state = useNotificationStore.getState();
    expect(state.toasts).toHaveLength(1);
    expect(state.toasts[0].variant).toBe("success");
    expect(state.toasts[0].title).toBe("Registro guardado");

    state.dismissToast(state.toasts[0].id);
    expect(useNotificationStore.getState().toasts).toHaveLength(0);
  });

  it("opens and closes the critical error dialog", () => {
    showErrorDialog("Error al guardar", new Error("SQLite constraint failed"));
    const state = useNotificationStore.getState();
    expect(state.errorDialog).toEqual({
      title: "Error al guardar",
      description: "SQLite constraint failed",
      code: "HD-GEN-001",
    });

    state.closeErrorDialog();
    expect(useNotificationStore.getState().errorDialog).toBeNull();
  });
});
