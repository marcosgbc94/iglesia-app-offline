import { describe, expect, it } from "vitest";
import {
  resolveExternalOverlayLayout,
  resolveSlideCounterCorner,
  type CornerPosition,
} from "./projectionLayout";
import type { LiveScreensaverLogo } from "@/types/models";

const BASE_LOGO: LiveScreensaverLogo = {
  dataUrl: "data:image/png;base64,iVBORw0KGgo=",
  position: "top-right",
  visibility: "always",
  slideCounterPosition: "auto",
};

describe("projectionLayout", () => {
  it("keeps logo hidden during live slides when visibility is screensaver-only", () => {
    const layout = resolveExternalOverlayLayout({
      logo: { ...BASE_LOGO, visibility: "screensaver" },
      panicMode: "normal",
      visorTarget: "projector",
      hasLowerThird: false,
    });

    expect(layout.showLogo).toBe(false);
    expect(layout.slideCounterCorner).toBe("top-right");
    expect(layout.headerInsetLeft).toBe(false);
    expect(layout.headerInsetRight).toBe(false);
  });

  it("shows corner logo during live slides when visibility is always and moves auto page counter away from top-right", () => {
    const layout = resolveExternalOverlayLayout({
      logo: { ...BASE_LOGO, position: "top-right", visibility: "always", slideCounterPosition: "auto" },
      panicMode: "normal",
      visorTarget: "projector",
      hasLowerThird: false,
    });

    expect(layout.showLogo).toBe(true);
    expect(layout.logoMode).toBe("live");
    expect(layout.logoCorner).toBe("top-right");
    expect(layout.slideCounterCorner).toBe("bottom-right");
    expect(layout.slideCounterCorner).not.toBe(layout.logoCorner);
    expect(layout.headerInsetRight).toBe(true);
    expect(layout.footerInsetSides).toBe(true);
  });

  it("never allows logo corner and slide counter corner to collide for any combination", () => {
    const corners: CornerPosition[] = ["top-left", "top-right", "bottom-left", "bottom-right"];
    for (const logoCorner of corners) {
      for (const counterPref of ["auto", ...corners] as const) {
        const resolved = resolveSlideCounterCorner(counterPref, logoCorner);
        expect(resolved).not.toBe(logoCorner);
      }
    }
  });

  it("insets header left when logo is at top-left during live projection", () => {
    const layout = resolveExternalOverlayLayout({
      logo: { ...BASE_LOGO, position: "top-left", visibility: "always", slideCounterPosition: "auto" },
      panicMode: "normal",
      visorTarget: "projector",
      hasLowerThird: false,
    });

    expect(layout.showLogo).toBe(true);
    expect(layout.headerInsetLeft).toBe(true);
    expect(layout.slideCounterCorner).toBe("top-right");
  });

  it("lifts bottom-corner logo and bottom-corner page counter above active lower third", () => {
    const layout = resolveExternalOverlayLayout({
      logo: { ...BASE_LOGO, position: "bottom-left", visibility: "always", slideCounterPosition: "bottom-right" },
      panicMode: "normal",
      visorTarget: "projector",
      hasLowerThird: true,
    });

    expect(layout.logoLiftedForLowerThird).toBe(true);
    expect(layout.slideCounterCorner).toBe("bottom-right");
    expect(layout.slideCounterLiftedForLowerThird).toBe(true);
    expect(layout.footerInsetSides).toBe(true);
  });

  it("renders centered logo as live watermark without colliding with top-right counter", () => {
    const layout = resolveExternalOverlayLayout({
      logo: { ...BASE_LOGO, position: "center", visibility: "always", slideCounterPosition: "auto" },
      panicMode: "normal",
      visorTarget: "projector",
      hasLowerThird: false,
    });

    expect(layout.showLogo).toBe(true);
    expect(layout.logoPosition).toBe("center");
    expect(layout.logoCorner).toBeNull();
    expect(layout.slideCounterCorner).toBe("top-right");
    expect(layout.headerInsetLeft).toBe(false);
    expect(layout.headerInsetRight).toBe(false);
  });

  it("hides logo on blackout regardless of visibility", () => {
    const layout = resolveExternalOverlayLayout({
      logo: { ...BASE_LOGO, visibility: "always" },
      panicMode: "blackout",
      visorTarget: "projector",
      hasLowerThird: false,
    });

    expect(layout.showLogo).toBe(false);
  });
});
