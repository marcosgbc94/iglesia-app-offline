import { afterEach, describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { useI18nStore } from "@/i18n";
import { GlobalConfirmDialog } from "@/components/ui/confirm-dialog";
import { GlobalNotifications } from "@/components/ui/notifications";
import { TablePagination } from "@/components/ui/table-pagination";
import { PasswordStrengthMeter } from "@/components/ui/password-strength";
import { useConfirmStore } from "@/stores/useConfirmStore";
import { useNotificationStore } from "@/stores/useNotificationStore";

describe("M0 UI primitives localization (es <-> en)", () => {
  afterEach(() => {
    act(() => {
      useConfirmStore.setState({ open: false, options: null, resolver: null });
      useNotificationStore.setState({ toasts: [], errorDialog: null });
      useI18nStore.getState().setLocale("es");
    });
    window.localStorage?.clear?.();
  });

  it("renders GlobalConfirmDialog fallback buttons in English and Spanish", () => {
    useI18nStore.getState().setLocale("en");
    render(<GlobalConfirmDialog />);

    act(() => {
      void useConfirmStore.getState().requestConfirm({
        title: "Delete item?",
        description: "This action cannot be undone.",
      });
    });

    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm" })).toBeInTheDocument();

    act(() => {
      useI18nStore.getState().setLocale("es");
    });
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirmar" })).toBeInTheDocument();
  });

  it("renders GlobalNotifications toast close label and error dialog action in English and Spanish", () => {
    useI18nStore.getState().setLocale("en");
    render(<GlobalNotifications />);

    act(() => {
      useNotificationStore.getState().pushToast({ title: "Saved", variant: "success" }, 0);
      useNotificationStore.getState().openErrorDialog("Error", "Something failed");
    });

    expect(screen.getByRole("button", { name: "Close notification" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Got it" })).toBeInTheDocument();

    act(() => {
      useI18nStore.getState().setLocale("es");
    });
    expect(screen.getByRole("button", { name: "Cerrar notificación" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entendido" })).toBeInTheDocument();
  });

  it("renders TablePagination labels in English and Spanish", () => {
    useI18nStore.getState().setLocale("en");
    const { rerender } = render(
      <TablePagination
        totalItems={0}
        page={1}
        pageSize={10}
        onPageChange={() => {}}
        onPageSizeChange={() => {}}
      />
    );
    expect(screen.getByText("0 records")).toBeInTheDocument();
    expect(screen.getByText("Per page:")).toBeInTheDocument();
    expect(screen.getByTitle("Previous page")).toBeInTheDocument();
    expect(screen.getByTitle("Next page")).toBeInTheDocument();

    rerender(
      <TablePagination
        totalItems={25}
        page={2}
        pageSize={10}
        onPageChange={() => {}}
        onPageSizeChange={() => {}}
      />
    );
    expect(screen.getByText("Showing 11–20 of 25")).toBeInTheDocument();

    act(() => {
      useI18nStore.getState().setLocale("es");
    });
    expect(screen.getByText("Mostrando 11–20 de 25")).toBeInTheDocument();
    expect(screen.getByText("Por página:")).toBeInTheDocument();
    expect(screen.getByTitle("Página anterior")).toBeInTheDocument();
    expect(screen.getByTitle("Página siguiente")).toBeInTheDocument();
  });

  it("renders PasswordStrengthMeter labels in English and Spanish", () => {
    useI18nStore.getState().setLocale("en");
    render(<PasswordStrengthMeter password="123" />);
    expect(screen.getByText("Password strength")).toBeInTheDocument();
    expect(screen.getByText("Weak")).toBeInTheDocument();
    expect(screen.getByText(/Password is too weak/)).toBeInTheDocument();

    act(() => {
      useI18nStore.getState().setLocale("es");
    });
    expect(screen.getByText("Seguridad de la contraseña")).toBeInTheDocument();
    expect(screen.getByText("Débil")).toBeInTheDocument();
    expect(screen.getByText(/Contraseña demasiado débil/)).toBeInTheDocument();
  });
});
