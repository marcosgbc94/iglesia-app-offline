import { describe, expect, it } from "vitest";
import { useI18nStore } from "@/i18n";
import { formatUserFacingError, formatUserFacingErrorDetail } from "@/lib/errorFormatter";

describe("formatUserFacingError", () => {
  it("formats duplicate username errors cleanly in Spanish and English", () => {
    useI18nStore.getState().setTemporaryLocale("es");
    expect(formatUserFacingError("Validation error: ERR_USERNAME_TAKEN:marco")).toBe(
      'El usuario "@marco" ya existe. Elige otro nombre de usuario.'
    );
    expect(
      formatUserFacingError("Database error: UNIQUE constraint failed: usuarios.usuario")
    ).toBe("Ese nombre de usuario (@) ya está en uso. Elige otro distinto.");

    useI18nStore.getState().setTemporaryLocale("en");
    expect(formatUserFacingError("Validation error: ERR_USERNAME_TAKEN:marco")).toBe(
      'Username "@marco" is already taken. Choose a different username.'
    );
    expect(
      formatUserFacingError("Database error: UNIQUE constraint failed: usuarios.usuario")
    ).toBe("That username (@) is already in use. Choose a different one.");
  });

  it("formats common SQLite and auth errors without exposing raw technical prefixes", () => {
    useI18nStore.getState().setTemporaryLocale("es");
    expect(formatUserFacingError("Database error: FOREIGN KEY constraint failed")).toContain(
      "otros registros vinculados"
    );
    expect(formatUserFacingError("Database error: CHECK constraint failed: x")).toContain(
      "no es válido"
    );
    expect(formatUserFacingError("Database error: NOT NULL constraint failed: x")).toContain(
      "obligatorio"
    );
    expect(formatUserFacingError("Database error: SQLITE_BUSY")).toContain("ocupada");
    expect(formatUserFacingError("Unauthorized: Incorrect password.")).toBe(
      "La contraseña ingresada es incorrecta."
    );
    expect(formatUserFacingError("Validation error: Mensaje personalizado")).toBe(
      "Mensaje personalizado"
    );
  });

  it("formats structured domain error codes in Spanish and English", () => {
    useI18nStore.getState().setTemporaryLocale("es");
    expect(
      formatUserFacingError("Validation error: ERR_SPACE_NAME_TAKEN:Templo Principal")
    ).toBe('Ya existe un espacio llamado "Templo Principal". Usa un nombre distinto.');
    expect(formatUserFacingError("Validation error: ERR_PERSON_ALREADY_HAS_USER")).toContain(
      "ya tiene un usuario asignado"
    );
    expect(formatUserFacingError("Validation error: ERR_PERSON_IN_TRASH")).toContain(
      "Restáurala primero"
    );
    expect(formatUserFacingError("Validation error: ERR_CHURCH_SINGLE_ROLE")).toContain(
      "Mi Iglesia"
    );
    expect(formatUserFacingError("Validation error: ERR_ROLE_NOT_ASSIGNED")).toContain(
      "perfil de acceso"
    );

    useI18nStore.getState().setTemporaryLocale("en");
    expect(
      formatUserFacingError("Validation error: ERR_SPACE_NAME_TAKEN:Main Sanctuary")
    ).toBe('A space named "Main Sanctuary" already exists. Choose a different name.');
    expect(formatUserFacingError("Validation error: ERR_PERSON_ALREADY_HAS_USER")).toContain(
      "already has a user account"
    );
  });

  it("returns structured support codes and translates technical SQLite/OS/Network/JSON errors", () => {
    useI18nStore.getState().setTemporaryLocale("es");
    expect(
      formatUserFacingErrorDetail("Database error: table espacios_iglesia has no column named x")
    ).toEqual({
      code: "HD-DB-006",
      message:
        "La base de datos requiere actualizarse. Reinicia la aplicación e intenta nuevamente.",
    });
    expect(formatUserFacingErrorDetail("IO error: Access is denied. (os error 5)").code).toBe(
      "HD-FS-002"
    );
    expect(formatUserFacingErrorDetail("IO error: No such file or directory (os error 2)").code).toBe(
      "HD-FS-001"
    );
    expect(formatUserFacingErrorDetail("TypeError: Failed to fetch").code).toBe("HD-NET-001");
    expect(formatUserFacingErrorDetail("SyntaxError: Unexpected token < in JSON.parse").code).toBe(
      "HD-FMT-001"
    );
    expect(
      formatUserFacingErrorDetail("Validation error: ERR_SPACE_NAME_TAKEN:Salón 1").code
    ).toBe("HD-SPC-001");
  });
});
