import { afterEach, describe, expect, it } from "vitest";
import { useI18nStore } from "@/i18n";
import { formatLocalDateTime, formatRelativeTime, formatRelativeTimeEs } from "@/lib/utils";

describe("formatRelativeTimeEs", () => {
  const base = Date.parse("2026-12-15T20:00:00Z");

  it("formats seconds, minutes, hours, and days in Spanish", () => {
    expect(formatRelativeTimeEs("2026-12-15T19:59:40Z", base)).toBe("hace unos segundos");
    expect(formatRelativeTimeEs("2026-12-15T19:55:00Z", base)).toBe("hace 5 minutos");
    expect(formatRelativeTimeEs("2026-12-15T17:00:00Z", base)).toBe("hace 3 horas");
    expect(formatRelativeTimeEs("2026-12-13T20:00:00Z", base)).toBe("hace 2 días");
  });
});

describe("locale-aware time & date formatters", () => {
  const base = Date.parse("2026-12-15T20:00:00Z");

  afterEach(() => {
    useI18nStore.getState().setLocale("es");
    window.localStorage?.clear?.();
  });

  it("formats relative time in English and Spanish according to active locale", () => {
    const cases: Array<{ iso: string | null; es: string; en: string }> = [
      { iso: null, es: "fecha desconocida", en: "unknown date" },
      { iso: "not-a-date", es: "fecha desconocida", en: "unknown date" },
      { iso: "2026-12-15T19:59:40Z", es: "hace unos segundos", en: "just now" },
      { iso: "2026-12-15T19:59:00Z", es: "hace 1 minuto", en: "1 minute ago" },
      { iso: "2026-12-15T19:55:00Z", es: "hace 5 minutos", en: "5 minutes ago" },
      { iso: "2026-12-15T19:00:00Z", es: "hace 1 hora", en: "1 hour ago" },
      { iso: "2026-12-15T17:00:00Z", es: "hace 3 horas", en: "3 hours ago" },
      { iso: "2026-12-14T20:00:00Z", es: "hace 1 día", en: "1 day ago" },
      { iso: "2026-12-13T20:00:00Z", es: "hace 2 días", en: "2 days ago" },
      { iso: "2026-11-15T20:00:00Z", es: "hace 1 mes", en: "1 month ago" },
      { iso: "2026-10-15T20:00:00Z", es: "hace 2 meses", en: "2 months ago" },
      { iso: "2025-12-15T20:00:00Z", es: "hace 1 año", en: "1 year ago" },
      { iso: "2024-12-15T20:00:00Z", es: "hace 2 años", en: "2 years ago" },
    ];

    useI18nStore.getState().setLocale("es");
    for (const c of cases) {
      expect(formatRelativeTime(c.iso, base)).toBe(c.es);
    }

    useI18nStore.getState().setLocale("en");
    for (const c of cases) {
      expect(formatRelativeTime(c.iso, base)).toBe(c.en);
    }
  });

  it("formats local date/time strings in Spanish and English", () => {
    const sampleIso = "2026-06-15T14:30:00Z";
    const expectedOptions: Intl.DateTimeFormatOptions = {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    };

    useI18nStore.getState().setLocale("es");
    expect(formatLocalDateTime(null)).toBe("Sin fecha registrada");
    expect(formatLocalDateTime("invalid-date")).toBe("invalid-date");
    expect(formatLocalDateTime(sampleIso)).toBe(new Date(sampleIso).toLocaleString("es", expectedOptions));

    useI18nStore.getState().setLocale("en");
    expect(formatLocalDateTime(null)).toBe("No date recorded");
    expect(formatLocalDateTime("invalid-date")).toBe("invalid-date");
    expect(formatLocalDateTime(sampleIso)).toBe(new Date(sampleIso).toLocaleString("en", expectedOptions));
  });
});
