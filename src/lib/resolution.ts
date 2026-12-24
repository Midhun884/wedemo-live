/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

export type ResolutionTier = "low" | "mid" | "max";

export interface ResolutionInfo {
  width: number;
  height: number;
  megapixels: number;
  tier: ResolutionTier;
  tierLabel: "Low" | "Mid" | "Max";
  tierIndex: 0 | 1 | 2;
  aspect: string;
}

export const RESOLUTION_TIERS: ReadonlyArray<{
  id: ResolutionTier;
  label: "Low" | "Mid" | "Max";
}> = [
  { id: "low", label: "Low" },
  { id: "mid", label: "Mid" },
  { id: "max", label: "Max" },
];

const TIER_LABELS: ReadonlyArray<"Low" | "Mid" | "Max"> = ["Low", "Mid", "Max"];

function formatAspect(width: number, height: number): string {
  if (width <= 0 || height <= 0) return "—";
  const ratio = width / height;
  const known: ReadonlyArray<[number, string]> = [
    [16 / 9, "16:9"],
    [16 / 10, "16:10"],
    [4 / 3, "4:3"],
    [21 / 9, "21:9"],
    [3 / 2, "3:2"],
    [1, "1:1"],
  ];
  for (const [value, label] of known) {
    if (Math.abs(ratio - value) < 0.035) return label;
  }
  return `${ratio.toFixed(2)}:1`;
}

/**
 * Group the actual camera stream resolution into three tiers:
 * Low (under 640×480), Mid (640×480 up to 1600×900) and Max (1600×900 and above,
 * e.g. 1920×1080).
 */
export function classifyResolution(
  width: number,
  height: number,
): ResolutionInfo {
  const safeWidth = Number.isFinite(width) ? Math.max(0, Math.round(width)) : 0;
  const safeHeight = Number.isFinite(height) ? Math.max(0, Math.round(height)) : 0;
  const pixels = safeWidth * safeHeight;
  const tierIndex: 0 | 1 | 2 =
    pixels >= 1600 * 900 ? 2 : pixels >= 640 * 480 ? 1 : 0;
  const tier: ResolutionTier = RESOLUTION_TIERS[tierIndex].id;
  return {
    width: safeWidth,
    height: safeHeight,
    megapixels: Math.round((pixels / 1_000_000) * 10) / 10,
    tier,
    tierLabel: TIER_LABELS[tierIndex],
    tierIndex,
    aspect: formatAspect(safeWidth, safeHeight),
  };
}
