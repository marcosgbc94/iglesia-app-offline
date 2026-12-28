import { describe, expect, it } from "vitest";
import { buildDailyActivityPdfBytes } from "./pdfReport";

describe("pdfReport", () => {
  it("builds a valid multi-section PDF with Spanish characters and exact trailer", () => {
    const bytes = buildDailyActivityPdfBytes({
      title: "Actividad del 27 dic 2026",
      subtitle: "Usuario: Pastor Marco",
      generatedLabel: "Generado el 27/12/2026",
      summarySongsLabel: "Canciones",
      summarySongsCount: 2,
      summaryChaptersLabel: "Capítulos bíblicos",
      summaryChaptersCount: 1,
      summaryVersesLabel: "Versículos proyectados",
      summaryVersesCount: 5,
      songsSectionTitle: "Canciones proyectadas",
      songsEmptyText: "Sin canciones",
      chaptersSectionTitle: "Capítulos bíblicos",
      chaptersEmptyText: "Sin capítulos",
      pageLabel: (p, total) => `Pág. ${p}/${total}`,
      songs: [
        { label: "Sublime Gracia — Coro Especial", countLabel: "2x" },
        { label: "Cuan Grande Es Él (Ñandú)", countLabel: "1x" },
      ],
      chapters: [
        { label: "Juan 3 (RV1909)", extra: "vv. 16-20", countLabel: "5 vers." },
      ],
    });

    expect(bytes.length).toBeGreaterThan(500);
    const text = Array.from(bytes)
      .map((b) => String.fromCharCode(b))
      .join("");
    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text).toContain("/WinAnsiEncoding");
    expect(text).toContain("Sublime Gracia");
    expect(text).toContain("Juan 3");
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
  });

  it("automatically paginates when a day has many songs", () => {
    const manySongs = Array.from({ length: 45 }, (_, i) => ({
      label: `Canción de adoración número ${i + 1}`,
      countLabel: "1x",
    }));

    const bytes = buildDailyActivityPdfBytes({
      title: "Actividad",
      subtitle: "Operador",
      generatedLabel: "Hoy",
      summarySongsLabel: "Canciones",
      summarySongsCount: 45,
      summaryChaptersLabel: "Capítulos",
      summaryChaptersCount: 0,
      summaryVersesLabel: "Versículos",
      summaryVersesCount: 0,
      songsSectionTitle: "Canciones",
      songsEmptyText: "Ninguna",
      chaptersSectionTitle: "Capítulos",
      chaptersEmptyText: "Ninguno",
      pageLabel: (p, total) => `${p}/${total}`,
      songs: manySongs,
      chapters: [],
    });

    const text = Array.from(bytes)
      .map((b) => String.fromCharCode(b))
      .join("");
    expect(text).toContain("/Count 2");
  });
});
