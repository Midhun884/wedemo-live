/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

import type { BoundingBox, Detection } from "@mediapipe/tasks-vision";

export interface TrackedDetection extends Detection {
  trackId: number;
  isNew?: boolean;
}

interface DetectionMeasurement {
  index: number;
  detection: Detection;
  label: string;
  score: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
  x: number;
  y: number;
}

interface Track {
  id: number;
  label: string;
  // Corrected state from the last associated frame (pixels).
  cx: number;
  cy: number;
  w: number;
  h: number;
  // Constant-velocity motion model (pixels per second).
  vx: number;
  vy: number;
  vw: number;
  vh: number;
  // Predicted state for the current frame.
  predCx: number;
  predCy: number;
  predW: number;
  predH: number;
  hits: number;
  timeSinceUpdate: number;
  createdFrame: number;
}

const HIGH_SCORE_THRESHOLD = 0.55;
const MAX_MISS_SECONDS = 0.7;
const MAX_SPEED = 1400;
const MAX_SIZE_SPEED = 900;
const DUMMY_COST = 1;
const FORBIDDEN_COST = 1_000_000;

export function formatTrackId(id: number): string {
  return String(id).padStart(2, "0");
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function iou(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): number {
  const left = Math.max(a.x, b.x);
  const top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.w, b.x + b.w);
  const bottom = Math.min(a.y + a.h, b.y + b.h);
  const intersection = Math.max(0, right - left) * Math.max(0, bottom - top);
  if (intersection <= 0) return 0;
  const union = a.w * a.h + b.w * b.h - intersection;
  return union > 0 ? intersection / union : 0;
}

/**
 * Rectangular Hungarian assignment (rows <= cols). Returns the assigned column
 * for each row, or -1 when a row was not assigned.
 */
function linearAssignment(cost: number[][]): number[] {
  const rows = cost.length;
  if (rows === 0) return [];
  const cols = cost[0].length;
  const u = new Array<number>(rows + 1).fill(0);
  const v = new Array<number>(cols + 1).fill(0);
  const p = new Array<number>(cols + 1).fill(0);
  const way = new Array<number>(cols + 1).fill(0);

  for (let i = 1; i <= rows; i += 1) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array<number>(cols + 1).fill(Number.POSITIVE_INFINITY);
    const used = new Array<boolean>(cols + 1).fill(false);

    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Number.POSITIVE_INFINITY;
      let j1 = 0;

      for (let j = 1; j <= cols; j += 1) {
        if (used[j]) continue;
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }

      for (let j = 0; j <= cols; j += 1) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const assignment = new Array<number>(rows).fill(-1);
  for (let j = 1; j <= cols; j += 1) {
    if (p[j] > 0 && p[j] <= rows) {
      assignment[p[j] - 1] = j - 1;
    }
  }
  return assignment;
}

/**
 * A lightweight BoT-SORT-style tracker that runs entirely in code:
 * - constant-velocity motion prediction (Kalman-style alpha-beta update)
 * - class-aware association (an ID never changes class)
 * - two-stage matching: confident detections first, lower-confidence detections
 *   second to keep tracks alive through partial occlusion
 * - IoU + center distance + size similarity cost, solved with Hungarian
 *   linear assignment
 * - a short miss buffer so brief dropouts keep the same ID
 *
 * It uses no additional ML model; tracking is computed from the detector output.
 */
export class BotSortTracker {
  private tracks: Track[] = [];
  private nextId = 1;
  private lastTimestamp: number | null = null;
  private frame = 0;

  reset(): void {
    this.tracks = [];
    this.lastTimestamp = null;
  }

  /** Drop tracks whose class has been disabled in the class filter. */
  pruneClasses(allowed: Set<string>): void {
    this.tracks = this.tracks.filter((track) => allowed.has(track.label));
  }

  update(detections: Detection[], timestampSeconds: number): TrackedDetection[] {
    const dt =
      this.lastTimestamp === null
        ? 1 / 30
        : clamp(timestampSeconds - this.lastTimestamp, 0.001, 0.12);
    this.lastTimestamp = timestampSeconds;
    this.frame += 1;

    // Predict every track forward with its constant-velocity model.
    for (const track of this.tracks) {
      track.predCx = track.cx + track.vx * dt;
      track.predCy = track.cy + track.vy * dt;
      track.predW = Math.max(8, track.w + track.vw * dt);
      track.predH = Math.max(8, track.h + track.vh * dt);
      track.timeSinceUpdate += dt;
    }

    const measurements: DetectionMeasurement[] = [];
    detections.forEach((detection, index) => {
      const bbox = detection.boundingBox;
      const category = detection.categories[0];
      if (!bbox || !category) return;
      measurements.push({
        index,
        detection,
        label: category.categoryName || "object",
        score: category.score,
        cx: bbox.originX + bbox.width / 2,
        cy: bbox.originY + bbox.height / 2,
        w: bbox.width,
        h: bbox.height,
        x: bbox.originX,
        y: bbox.originY,
      });
    });

    const assignedTrack = new Map<number, { track: Track; isNew: boolean }>();
    const usedTracks = new Set<Track>();
    const usedMeasurements = new Set<number>();

    const runStage = (
      candidates: DetectionMeasurement[],
      lowStage: boolean,
    ) => {
      const availableTracks = this.tracks.filter(
        (track) => !usedTracks.has(track),
      );
      if (availableTracks.length === 0 || candidates.length === 0) return;

      const trackCount = availableTracks.length;
      const measurementCount = candidates.length;
      const totalCols = measurementCount + trackCount;
      const matrix: number[][] = Array.from({ length: trackCount }, () =>
        new Array<number>(totalCols).fill(FORBIDDEN_COST),
      );

      for (let row = 0; row < trackCount; row += 1) {
        const track = availableTracks[row];
        for (let col = 0; col < measurementCount; col += 1) {
          const cost = pairCost(track, candidates[col], lowStage);
          if (cost !== null) matrix[row][col] = cost;
        }
        // Dummy columns let any track stay unmatched instead of taking a bad match.
        for (let col = measurementCount; col < totalCols; col += 1) {
          matrix[row][col] = DUMMY_COST;
        }
      }

      const assignment = linearAssignment(matrix);
      for (let row = 0; row < trackCount; row += 1) {
        const col = assignment[row];
        if (col < 0 || col >= measurementCount) continue;
        if (matrix[row][col] >= DUMMY_COST) continue;

        const track = availableTracks[row];
        const measurement = candidates[col];
        updateTrack(track, measurement, dt, lowStage ? 0.62 : 0.8);
        usedTracks.add(track);
        usedMeasurements.add(measurement.index);
        assignedTrack.set(measurement.index, { track, isNew: false });
      }
    };

    const highScore = measurements.filter((m) => m.score >= HIGH_SCORE_THRESHOLD);
    const lowScore = measurements.filter((m) => m.score < HIGH_SCORE_THRESHOLD);

    // Stage 1: confident detections against every active track.
    runStage(highScore, false);
    // Stage 2: remaining tracks against lower-confidence detections, stricter gate.
    runStage(
      lowScore.filter((m) => !usedMeasurements.has(m.index)),
      true,
    );

    // Coast unmatched tracks, then retire ones that have been missing too long.
    for (const track of this.tracks) {
      if (usedTracks.has(track)) continue;
      track.cx = track.predCx;
      track.cy = track.predCy;
      track.w = track.predW;
      track.h = track.predH;
      track.vx *= 0.96;
      track.vy *= 0.96;
    }
    this.tracks = this.tracks.filter(
      (track) => usedTracks.has(track) || track.timeSinceUpdate <= MAX_MISS_SECONDS,
    );

    // Any detection that was not matched starts a new track with a fresh ID.
    for (const measurement of measurements) {
      if (usedMeasurements.has(measurement.index)) continue;
      const track: Track = {
        id: this.nextId,
        label: measurement.label,
        cx: measurement.cx,
        cy: measurement.cy,
        w: measurement.w,
        h: measurement.h,
        vx: 0,
        vy: 0,
        vw: 0,
        vh: 0,
        predCx: measurement.cx,
        predCy: measurement.cy,
        predW: measurement.w,
        predH: measurement.h,
        hits: 1,
        timeSinceUpdate: 0,
        createdFrame: this.frame,
      };
      this.nextId += 1;
      this.tracks.push(track);
      usedTracks.add(track);
      usedMeasurements.add(measurement.index);
      assignedTrack.set(measurement.index, { track, isNew: true });
    }

    const tracked: TrackedDetection[] = [];
    for (const measurement of measurements) {
      const match = assignedTrack.get(measurement.index);
      if (!match) continue;
      const { track, isNew } = match;
      const bbox: BoundingBox = {
        originX: track.cx - track.w / 2,
        originY: track.cy - track.h / 2,
        width: track.w,
        height: track.h,
        angle: 0,
      };
      tracked.push({
        ...measurement.detection,
        boundingBox: bbox,
        trackId: track.id,
        isNew,
      });
    }
    return tracked;
  }
}

function pairCost(
  track: Track,
  measurement: DetectionMeasurement,
  lowStage: boolean,
): number | null {
  // Class-aware: IDs are assigned per class and never migrate between classes.
  if (track.label !== measurement.label) return null;

  const predicted = {
    x: track.predCx - track.predW / 2,
    y: track.predCy - track.predH / 2,
    w: track.predW,
    h: track.predH,
  };
  const measured = {
    x: measurement.x,
    y: measurement.y,
    w: measurement.w,
    h: measurement.h,
  };

  const overlap = iou(predicted, measured);
  const centerDistance =
    Math.hypot(track.predCx - measurement.cx, track.predCy - measurement.cy) /
    Math.max(track.predW, track.predH, measurement.w, measurement.h, 1);
  const sizeDistance =
    (Math.abs(Math.log(track.predW / Math.max(measurement.w, 1))) +
      Math.abs(Math.log(track.predH / Math.max(measurement.h, 1)))) /
    2;

  if (lowStage) {
    if (overlap < 0.12 || centerDistance > 0.45) return null;
    return clamp(
      0.55 * (1 - overlap) +
        0.35 * centerDistance +
        0.1 * Math.min(sizeDistance, 1) +
        0.04,
      0,
      0.99,
    );
  }

  // Gate out pairs that are neither overlapping nor close to the prediction.
  if (overlap < 0.04 && centerDistance > 0.62) return null;

  return clamp(
    0.62 * (1 - overlap) +
      0.28 * Math.min(centerDistance, 1) +
      0.1 * Math.min(sizeDistance, 1),
    0,
    0.99,
  );
}

function updateTrack(
  track: Track,
  measurement: DetectionMeasurement,
  dt: number,
  alpha: number,
): void {
  const prevCx = track.cx;
  const prevCy = track.cy;
  const prevW = track.w;
  const prevH = track.h;

  const cx = track.predCx + alpha * (measurement.cx - track.predCx);
  const cy = track.predCy + alpha * (measurement.cy - track.predCy);
  const sizeAlpha = Math.min(0.62, alpha);
  const w = clamp(
    track.predW + sizeAlpha * (measurement.w - track.predW),
    8,
    8000,
  );
  const h = clamp(
    track.predH + sizeAlpha * (measurement.h - track.predH),
    8,
    8000,
  );

  // Blend the measured displacement into the velocity (alpha-beta filter).
  const measuredVx = (cx - prevCx) / dt;
  const measuredVy = (cy - prevCy) / dt;
  const measuredVw = (w - prevW) / dt;
  const measuredVh = (h - prevH) / dt;

  track.vx = clamp(0.6 * track.vx + 0.4 * measuredVx, -MAX_SPEED, MAX_SPEED);
  track.vy = clamp(0.6 * track.vy + 0.4 * measuredVy, -MAX_SPEED, MAX_SPEED);
  track.vw = clamp(
    0.8 * track.vw + 0.2 * measuredVw,
    -MAX_SIZE_SPEED,
    MAX_SIZE_SPEED,
  );
  track.vh = clamp(
    0.8 * track.vh + 0.2 * measuredVh,
    -MAX_SIZE_SPEED,
    MAX_SIZE_SPEED,
  );

  track.cx = cx;
  track.cy = cy;
  track.w = w;
  track.h = h;
  track.hits += 1;
  track.timeSinceUpdate = 0;
}
