import { describe, expect, it } from "vitest";
import { confirmAction, useConfirmStore } from "@/stores/useConfirmStore";

describe("useConfirmStore", () => {
  it("resolves true when user confirms the dialog", async () => {
    const promise = confirmAction({
      title: "Dar de baja",
      description: "¿Seguro que deseas dar de baja este elemento?",
      variant: "destructive",
    });

    expect(useConfirmStore.getState().open).toBe(true);
    expect(useConfirmStore.getState().options?.title).toBe("Dar de baja");

    useConfirmStore.getState().resolveConfirm(true);
    await expect(promise).resolves.toBe(true);
    expect(useConfirmStore.getState().open).toBe(false);
  });

  it("resolves false when user cancels the dialog", async () => {
    const promise = confirmAction({
      title: "Guardar cambios",
      description: "¿Confirmas los cambios?",
    });

    useConfirmStore.getState().resolveConfirm(false);
    await expect(promise).resolves.toBe(false);
  });
});
