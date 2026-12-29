import type {
  LiveScreensaverLogo,
  ProjectionPanicMode,
  ScreensaverLogoPosition,
  SlideCounterPosition,
} from "@/types/models";
import type { VisorTarget } from "@/lib/visorStyles";

export type CornerPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right";

const COUNTER_FALLBACK_ORDER: CornerPosition[] = [
  "top-right",
  "bottom-right",
  "bottom-left",
  "top-left",
];

export function isCornerPosition(pos: ScreensaverLogoPosition | undefined): pos is CornerPosition {
  return (
    pos === "top-left" ||
    pos === "top-right" ||
    pos === "bottom-left" ||
    pos === "bottom-right"
  );
}

/**
 * Resolves the corner for the slide/page counter (`1 / N`) so it never collides
 * with an active corner church logo.
 */
export function resolveSlideCounterCorner(
  preferred: SlideCounterPosition | undefined,
  occupiedLogoCorner: CornerPosition | null
): CornerPosition {
  const desired: CornerPosition =
    preferred && preferred !== "auto" ? preferred : "top-right";

  if (!occupiedLogoCorner || desired !== occupiedLogoCorner) {
    return desired;
  }

  return (
    COUNTER_FALLBACK_ORDER.find((corner) => corner !== occupiedLogoCorner) ?? "bottom-right"
  );
}

export interface ExternalOverlayLayout {
  showLogo: boolean;
  logoMode: "screensaver" | "live";
  logoPosition: ScreensaverLogoPosition;
  logoCorner: CornerPosition | null;
  logoLiftedForLowerThird: boolean;
  slideCounterCorner: CornerPosition;
  slideCounterLiftedForLowerThird: boolean;
  headerInsetLeft: boolean;
  headerInsetRight: boolean;
  footerInsetSides: boolean;
}

export function resolveExternalOverlayLayout(params: {
  logo: LiveScreensaverLogo | null | undefined;
  panicMode: ProjectionPanicMode;
  visorTarget: VisorTarget;
  hasLowerThird: boolean;
}): ExternalOverlayLayout {
  const { logo, panicMode, visorTarget, hasLowerThird } = params;
  const hasLogoAsset = Boolean(logo?.dataUrl && logo.position !== "none");
  const logoPosition: ScreensaverLogoPosition = hasLogoAsset ? logo!.position : "none";
  const visibility = logo?.visibility ?? "screensaver";

  const isScreensaver = panicMode === "screensaver";
  const isLiveProjection = panicMode === "normal" || panicMode === "clear_text";

  const showLogo =
    hasLogoAsset &&
    panicMode !== "blackout" &&
    (isScreensaver ||
      (isLiveProjection && visorTarget === "projector" && visibility === "always"));

  const logoMode: "screensaver" | "live" = isScreensaver ? "screensaver" : "live";
  const logoCorner: CornerPosition | null =
    showLogo && isCornerPosition(logoPosition) ? logoPosition : null;

  const logoLiftedForLowerThird = Boolean(
    hasLowerThird && (logoCorner === "bottom-left" || logoCorner === "bottom-right")
  );

  const liveLogoCorner: CornerPosition | null =
    showLogo && logoMode === "live" ? logoCorner : null;

  const slideCounterCorner: CornerPosition =
    visorTarget === "projector"
      ? resolveSlideCounterCorner(logo?.slideCounterPosition, liveLogoCorner)
      : "top-right";

  const slideCounterLiftedForLowerThird = Boolean(
    hasLowerThird &&
      (slideCounterCorner === "bottom-left" || slideCounterCorner === "bottom-right")
  );

  const headerInsetLeft = liveLogoCorner === "top-left";
  const headerInsetRight = liveLogoCorner === "top-right";
  const footerInsetSides =
    liveLogoCorner === "bottom-left" ||
    liveLogoCorner === "bottom-right" ||
    slideCounterCorner === "bottom-left" ||
    slideCounterCorner === "bottom-right";

  return {
    showLogo,
    logoMode,
    logoPosition,
    logoCorner,
    logoLiftedForLowerThird,
    slideCounterCorner,
    slideCounterLiftedForLowerThird,
    headerInsetLeft,
    headerInsetRight,
    footerInsetSides,
  };
}

export type TopSlotItem = "logo" | "counter" | "header" | null;
export type BottomSlotItem = "logo" | "counter" | "credits" | null;

export interface ExternalBarSlots {
  top: {
    left: TopSlotItem;
    center: TopSlotItem;
    right: TopSlotItem;
  };
  bottom: {
    left: BottomSlotItem;
    center: BottomSlotItem;
    right: BottomSlotItem;
  };
  hasTopBar: boolean;
  hasBottomBar: boolean;
}

/**
 * Distributes live projection chrome (corner church logo, slide counter, header,
 * and footer credits) across a single 3-slot top container (left/center/right)
 * and a single 3-slot bottom container (left/center/right) so the central stage
 * gets maximum screen area with zero overlap.
 */
export function resolveExternalBarSlots(params: {
  liveLogoCorner: CornerPosition | null;
  slideCounterCorner: CornerPosition | null;
  hasHeader: boolean;
  hasCredits: boolean;
  /** "top-corner" pins the header to top-left (or top-right if top-left is taken) instead of centering when top-right is empty. */
  headerPlacement?: "balanced" | "top-corner";
}): ExternalBarSlots {
  const {
    liveLogoCorner,
    slideCounterCorner,
    hasHeader,
    hasCredits,
    headerPlacement = "balanced",
  } = params;

  const top: ExternalBarSlots["top"] = { left: null, center: null, right: null };
  const bottom: ExternalBarSlots["bottom"] = { left: null, center: null, right: null };

  // 1. Place corner-pinned live logo
  if (liveLogoCorner === "top-left") top.left = "logo";
  else if (liveLogoCorner === "top-right") top.right = "logo";
  else if (liveLogoCorner === "bottom-left") bottom.left = "logo";
  else if (liveLogoCorner === "bottom-right") bottom.right = "logo";

  // 2. Place corner-pinned slide counter (never overwrites logo)
  if (slideCounterCorner === "top-left" && top.left === null) top.left = "counter";
  else if (slideCounterCorner === "top-right" && top.right === null) top.right = "counter";
  else if (slideCounterCorner === "bottom-left" && bottom.left === null) bottom.left = "counter";
  else if (slideCounterCorner === "bottom-right" && bottom.right === null) bottom.right = "counter";

  // 3. Place top header in the most balanced available top slot (or pinned to a top corner for Bible reference)
  if (hasHeader) {
    if (headerPlacement === "top-corner") {
      if (top.left === null) {
        top.left = "header";
      } else if (top.right === null) {
        top.right = "header";
      } else {
        top.center = "header";
      }
    } else if (top.left === null && top.right !== null) {
      top.left = "header";
    } else {
      top.center = "header";
    }
  }

  // 4. Place footer credits in the center bottom slot
  if (hasCredits) {
    bottom.center = "credits";
  }

  return {
    top,
    bottom,
    hasTopBar: Boolean(top.left || top.center || top.right),
    hasBottomBar: Boolean(bottom.left || bottom.center || bottom.right),
  };
}
