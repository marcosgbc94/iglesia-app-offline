import React, { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Input } from "@/components/ui/input";
import { useI18nStore } from "@/i18n";

const ControlledInputHarness: React.FC<{ initial?: string }> = ({ initial = "Hola mundo" }) => {
  const [val, setVal] = useState(initial);
  return <Input aria-label="Campo prueba" value={val} onChange={(e) => setVal(e.target.value)} />;
};

describe("Input clear button and Delete shortcut", () => {
  beforeEach(() => {
    useI18nStore.getState().setLocale("es");
  });

  it("clears content when clicking the inline X button", () => {
    render(<ControlledInputHarness initial="Alabanza" />);
    const input = screen.getByLabelText("Campo prueba") as HTMLInputElement;
    expect(input.value).toBe("Alabanza");

    const clearBtn = screen.getByRole("button", { name: "Borrar contenido" });
    fireEvent.click(clearBtn);
    expect(input.value).toBe("");
    expect(screen.queryByRole("button", { name: "Borrar contenido" })).toBeNull();
  });

  it("clears content on Delete key (Windows Supr / macOS Fn+Delete) and Cmd+Backspace", () => {
    render(<ControlledInputHarness initial="Salmos 23" />);
    const input = screen.getByLabelText("Campo prueba") as HTMLInputElement;

    fireEvent.keyDown(input, { key: "Delete" });
    expect(input.value).toBe("");

    fireEvent.change(input, { target: { value: "Juan 3:16" } });
    expect(input.value).toBe("Juan 3:16");

    fireEvent.keyDown(input, { key: "Backspace", metaKey: true });
    expect(input.value).toBe("");
  });
});
