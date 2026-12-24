/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

export const HEALTH_WIDTH = 80;
export const HEALTH_HEIGHT = 45;
export const HEALTH_EDGE_THRESHOLD = 90;
export const HEALTH_MOVED_SCORE = 32;

export type HealthRawStatus = "normal" | "covered" | "moved";

export interface HealthFrame {
  gray: Uint8Array;
  edges: Uint8Array;
  edgeCount: number;
  /** Mean luminance as a percentage of full scale. */
  brightness: number;
  /** Luminance standard deviation in 0..255 units. */
  contrast: number;
}

export interface HealthComparison {
  /** Fraction of baseline edge pixels that still have a nearby edge. */
  overlap: number;
  /** Mean absolute luminance difference in 0..255 units. */
  mad: number;
  /** Combined scene-change score from 0 to 100. */
  difference: number;
  covered: boolean;
  rawStatus: HealthRawStatus;
}

/**
 * Convert a low-resolution RGBA frame into luminance and a sparse edge map.
 * Model-free, deterministic and cheap enough to run a few times per second.
 */
export function analyzeHealthPixels(
  data: Uint8ClampedArray | Uint8Array,
  width = HEALTH_WIDTH,
  height = HEALTH_HEIGHT,
): HealthFrame {
  const total = width * height;
  const gray = new Uint8Array(total);
  let sum = 0;
  let sumSquares = 0;

  for (let i = 0; i < total; i += 1) {
    const offset = i * 4;
    const luminance =
      0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2];
    const value = Math.round(luminance);
    gray[i] = value;
    sum += value;
    sumSquares += value * value;
  }

  const mean = total > 0 ? sum / total : 0;
  const variance = total > 0 ? Math.max(0, sumSquares / total - mean * mean) : 0;

  const edges = new Uint8Array(total);
  let edgeCount = 0;

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = y * width + x;
      const gx = gray[index + 1] - gray[index - 1];
      const gy = gray[index + width] - gray[index - width];
      if (Math.abs(gx) + Math.abs(gy) > HEALTH_EDGE_THRESHOLD) {
        edges[index] = 1;
        edgeCount += 1;
      }
    }
  }

  return {
    gray,
    edges,
    edgeCount,
    brightness: Math.round((mean / 255) * 100),
    contrast: Math.sqrt(variance),
  };
}

/**
 * Compare the current frame with the camera baseline.
 * - covered: edges collapse (lens blocked / blurred / dark) or the image goes
 *   nearly black, nearly white or flat.
 * - moved: edge structure stops matching and the pixel field shifts while the
 *   frame still has detail (camera turned, bumped or repositioned).
 */
export function compareHealthFrames(
  baseline: HealthFrame,
  current: HealthFrame,
  width = HEALTH_WIDTH,
  height = HEALTH_HEIGHT,
): HealthComparison {
  const total = width * height;
  let madSum = 0;
  for (let i = 0; i < total; i += 1) {
    madSum += Math.abs(current.gray[i] - baseline.gray[i]);
  }
  const mad = total > 0 ? madSum / total : 0;

  let matchedEdges = 0;
  if (baseline.edgeCount > 0) {
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const index = y * width + x;
        if (!baseline.edges[index]) continue;

        let found = false;
        for (let dy = -1; dy <= 1 && !found; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            if (current.edges[index + dy * width + dx]) {
              found = true;
              break;
            }
          }
        }
        if (found) matchedEdges += 1;
      }
    }
  }

  const overlap = baseline.edgeCount > 0 ? matchedEdges / baseline.edgeCount : 1;
  const difference = Math.round(
    Math.max(
      0,
      Math.min(100, (1 - overlap) * 70 + Math.min(30, mad * 0.375)),
    ),
  );

  const covered =
    current.edgeCount < Math.max(28, Math.floor(baseline.edgeCount * 0.22)) ||
    current.brightness <= 6 ||
    current.brightness >= 96 ||
    current.contrast < 7;
  const rawStatus: HealthRawStatus = covered
    ? "covered"
    : difference >= HEALTH_MOVED_SCORE
      ? "moved"
      : "normal";

  return { overlap, mad, difference, covered, rawStatus };
}
