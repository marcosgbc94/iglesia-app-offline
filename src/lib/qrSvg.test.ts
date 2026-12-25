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

  it("places all 15 ISO/IEC 18004 format bits in both copies including (n-7, 8)", () => {
    const m = buildQrMatrix("http://192.168.1.50:8765/stage");
    const n = m.length;
    const expected = 0x77c4; // ECC L, Mask 0

    // Dark module at (n - 8, 8)
    expect(m[n - 8][8]).toBe(true);

    // Copy 1 (top-left)
    const copy1Coords: [number, number][] = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    // Copy 2 (bottom-left + top-right)
    const copy2Coords: [number, number][] = [
      [n - 1, 8], [n - 2, 8], [n - 3, 8], [n - 4, 8], [n - 5, 8], [n - 6, 8], [n - 7, 8],
      [8, n - 8], [8, n - 7], [8, n - 6], [8, n - 5], [8, n - 4], [8, n - 3], [8, n - 2], [8, n - 1],
    ];

    for (let i = 0; i < 15; i++) {
      const bit = ((expected >> (14 - i)) & 1) === 1;
      const [r1, c1] = copy1Coords[i];
      const [r2, c2] = copy2Coords[i];
      expect(m[r1][c1]).toBe(bit);
      expect(m[r2][c2]).toBe(bit);
    }
  });
});
