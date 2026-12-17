import { describe, expect, it } from "vitest";
import { formatRelativeTimeEs } from "@/lib/utils";

describe("formatRelativeTimeEs", () => {
  const base = Date.parse("2026-12-15T20:00:00Z");

  it("formats seconds, minutes, hours, and days in Spanish", () => {
    expect(formatRelativeTimeEs("2026-12-15T19:59:40Z", base)).toBe("hace unos segundos");
    expect(formatRelativeTimeEs("2026-12-15T19:55:00Z", base)).toBe("hace 5 minutos");
    expect(formatRelativeTimeEs("2026-12-15T17:00:00Z", base)).toBe("hace 3 horas");
    expect(formatRelativeTimeEs("2026-12-13T20:00:00Z", base)).toBe("hace 2 días");
  });
});
