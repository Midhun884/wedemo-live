/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

import type { NormalizedPoint } from "./detection";

/**
 * Ray-casting point-in-polygon test. Points and coordinates are normalized to
 * the displayed camera viewport.
 */
export function pointInPolygon(
  x: number,
  y: number,
  points: NormalizedPoint[],
): boolean {
  if (points.length < 3) return false;
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const xi = points[i].x;
    const yi = points[i].y;
    const xj = points[j].x;
    const yj = points[j].y;
    const intersects =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}
