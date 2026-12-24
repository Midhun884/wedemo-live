/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

export const HEAT_COLS = 96;
export const HEAT_ROWS = 64;

const HEAT_TIME_CONSTANT = 6; // seconds for a trail to cool by ~63%
const HEAT_ADD_RATE = 2.2; // heat added per second at a centroid peak
const HEAT_RADIUS_X = 0.05; // Gaussian radius in normalized display width
const HEAT_RADIUS_Y = 0.07; // Gaussian radius in normalized display height
const MAX_HEAT = 18;
const CROWD_HEAT_WEIGHT = 1.3; // seconds-equivalent per head for the crowd density map

const THERMAL_STOPS: Array<[number, number, number, number]> = [
  [0.0, 37, 99, 235],
  [0.25, 34, 197, 94],
  [0.5, 250, 204, 21],
  [0.72, 249, 115, 22],
  [0.9, 239, 68, 68],
  [1.0, 255, 241, 242],
];

let heatCanvas: HTMLCanvasElement | null = null;
let heatContext: CanvasRenderingContext2D | null = null;

export function createHeatGrid(): Float32Array {
  return new Float32Array(HEAT_COLS * HEAT_ROWS);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Existing heat cools exponentially so old positions fade over a few seconds. */
export function decayHeat(grid: Float32Array, dt: number): void {
  if (dt <= 0) return;
  const factor = Math.exp(-dt / HEAT_TIME_CONSTANT);
  for (let i = 0; i < grid.length; i += 1) {
    grid[i] *= factor;
  }
}

/**
 * Add Gaussian heat at each person centroid (normalized display coordinates).
 * A person who stays in one place accumulates heat; someone passing through
 * leaves only a faint trail that fades away.
 */
export function addPersonCentroidHeat(
  grid: Float32Array,
  points: Array<{ x: number; y: number }>,
  dt: number,
): void {
  if (dt <= 0 || points.length === 0) return;
  const weight = dt * HEAT_ADD_RATE;
  const radiusX = HEAT_RADIUS_X * (HEAT_COLS - 1);
  const radiusY = HEAT_RADIUS_Y * (HEAT_ROWS - 1);

  for (const point of points) {
    const cx = clamp(point.x, 0, 1) * (HEAT_COLS - 1);
    const cy = clamp(point.y, 0, 1) * (HEAT_ROWS - 1);
    const x0 = Math.max(0, Math.floor(cx - radiusX * 2.8));
    const x1 = Math.min(HEAT_COLS - 1, Math.ceil(cx + radiusX * 2.8));
    const y0 = Math.max(0, Math.floor(cy - radiusY * 2.8));
    const y1 = Math.min(HEAT_ROWS - 1, Math.ceil(cy + radiusY * 2.8));

    for (let y = y0; y <= y1; y += 1) {
      const dy = (y - cy) / radiusY;
      for (let x = x0; x <= x1; x += 1) {
        const dx = (x - cx) / radiusX;
        const value = Math.exp(-0.5 * (dx * dx + dy * dy));
        if (value < 0.015) continue;
        const index = y * HEAT_COLS + x;
        grid[index] = Math.min(MAX_HEAT, grid[index] + weight * value);
      }
    }
  }
}

/**
 * Rebuild the crowd density grid from scratch for the current head positions.
 * A single head shows as a mild orange spot; overlapping heads add up to deep
 * red and white, so clusters where many people gather stand out immediately.
 */
export function fillCrowdHeat(
  grid: Float32Array,
  points: Array<{ x: number; y: number }>,
): void {
  grid.fill(0);
  addPersonCentroidHeat(grid, points, CROWD_HEAT_WEIGHT);
}

function thermalColor(intensity: number): [number, number, number] {
  const t = clamp(intensity, 0, 1);
  for (let i = 1; i < THERMAL_STOPS.length; i += 1) {
    const [t1, r1, g1, b1] = THERMAL_STOPS[i];
    if (t <= t1) {
      const [t0, r0, g0, b0] = THERMAL_STOPS[i - 1];
      const span = Math.max(1e-6, t1 - t0);
      const f = (t - t0) / span;
      return [
        Math.round(r0 + (r1 - r0) * f),
        Math.round(g0 + (g1 - g0) * f),
        Math.round(b0 + (b1 - b0) * f),
      ];
    }
  }
  const last = THERMAL_STOPS[THERMAL_STOPS.length - 1];
  return [last[1], last[2], last[3]];
}

/**
 * Paint the heat grid over the existing canvas content. The 96x64 grid is
 * upscaled with smoothing, giving soft blobs without a heavy blur pass.
 */
export function paintHeatmapOverlay(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  grid: Float32Array,
): void {
  if (!heatCanvas) {
    heatCanvas = document.createElement("canvas");
    heatCanvas.width = HEAT_COLS;
    heatCanvas.height = HEAT_ROWS;
    heatContext = heatCanvas.getContext("2d");
  }
  if (!heatCanvas || !heatContext) return;

  const image = heatContext.createImageData(HEAT_COLS, HEAT_ROWS);
  const data = image.data;
  let any = false;

  for (let i = 0; i < grid.length; i += 1) {
    const heat = grid[i];
    if (heat < 0.02) continue;
    any = true;
    const intensity = 1 - Math.exp(-heat * 0.5);
    if (intensity < 0.02) continue;
    const [red, green, blue] = thermalColor(intensity);
    const alpha = Math.min(0.82, Math.pow(intensity, 0.85) * 0.82);
    const offset = i * 4;
    data[offset] = red;
    data[offset + 1] = green;
    data[offset + 2] = blue;
    data[offset + 3] = Math.round(alpha * 255);
  }

  if (!any) return;
  heatContext.putImageData(image, 0, 0);

  context.save();
  context.imageSmoothingEnabled = true;
  context.drawImage(
    heatCanvas,
    0,
    0,
    HEAT_COLS,
    HEAT_ROWS,
    0,
    0,
    canvasWidth,
    canvasHeight,
  );
  context.restore();
}
