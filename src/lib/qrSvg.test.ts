import { describe, expect, it } from "vitest";
import { buildQrMatrix, buildQrSvgDataUrl } from "./qrSvg";

describe("qrSvg", () => {
  it("builds valid QR matrices with finder patterns for LAN URLs", () => {
    const m = buildQrMatrix("http://192.168.1.50:8765/stage");
    expect(m.length).toBe(25); // Version 2 (30 bytes <= 32)
    // Top-left finder corners
    expect(m[0][0]).toBe(true);
    expect(m[0][6]).toBe(true);
    expect(m[3][3]).toBe(true);
    expect(m[1][1]).toBe(false);
  });

  it("generates an inline SVG data URL without external network dependencies", () => {
    const url = buildQrSvgDataUrl("http://192.168.1.50:8765");
    expect(url.startsWith("data:image/svg+xml;utf8,")).toBe(true);
    expect(url).toContain("viewBox");
  });
});
