/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

import type { RoiRect } from "./detection";

/** How often the marked object box is re-checked against the reference. */
export const MISSING_OBJECT_INTERVAL_MS = 160;

/** The box must stop matching this long before the alert fires. */
export const MISSING_OBJECT_GRACE_MS = 550;

/** Patch size used for template comparison (32 x 32 luminance samples). */
export const OBJECT_PATCH_SIZE = 32;

/**
 * Mean absolute difference thresholds on zero-mean luminance (0..1).
 * A higher value means the box no longer looks like the reference. The gap
 * between the two thresholds gives hysteresis so an alert does not flicker.
 */
export const OBJECT_ALERT_DIFF = 0.12;
export const OBJECT_RESTORE_DIFF = 0.075;

/** Minimum drag size in normalized display coordinates. */
export const MIN_MISSING_SIZE = 0.045;

export interface ObjectPatch {
  /** Zero-mean luminance samples in 0..1, length = size * size. */
  values: Float32Array;
  /** Mean luminance of the patch in 0..1. */
  mean: number;
}

export interface SourceRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface MissingReference {
  patch: ObjectPatch;
  /** Small JPEG data URL of the marked box, shown in the card. */
  thumbnail: string | null;
}

/** Convert RGBA pixels into a zero-mean luminance patch. */
export function createObjectPatch(pixels: Uint8ClampedArray): ObjectPatch {
  const count = Math.floor(pixels.length / 4);
  const values = new Float32Array(count);
  let sum = 0;
  for (let index = 0; index < count; index += 1) {
    const offset = index * 4;
    const luminance =
      (0.299 * pixels[offset] +
        0.587 * pixels[offset + 1] +
        0.114 * pixels[offset + 2]) /
      255;
    values[index] = luminance;
    sum += luminance;
  }
  const mean = count > 0 ? sum / count : 0;
  for (let index = 0; index < count; index += 1) {
    values[index] -= mean;
  }
  return { values, mean };
}

/**
 * Difference between two patches. Zero-mean structure is compared directly;
 * the brightness shift is weighted lower so lighting changes alone do not
 * trigger the alert as strongly as the object actually disappearing.
 */
export function objectPatchDifference(
  reference: ObjectPatch,
  current: ObjectPatch,
): number {
  const count = Math.min(reference.values.length, current.values.length);
  if (count === 0) return 0;
  let sum = 0;
  for (let index = 0; index < count; index += 1) {
    sum += Math.abs(reference.values[index] - current.values[index]);
  }
  const structural = sum / count;
  const brightness = Math.abs(reference.mean - current.mean);
  return structural + brightness * 0.35;
}

/** Friendly 0..100 match score derived from the patch difference. */
export function objectMatchPercent(diff: number): number {
  const percent = (1 - diff / 0.35) * 100;
  return Math.max(0, Math.min(100, Math.round(percent)));
}

/**
 * Map a display-normalized rectangle (the drawn box on the feed, with its
 * object-cover crop and optional mirroring) back to source video pixels.
 */
export function displayRectToSourceRect(
  area: Pick<RoiRect, "x" | "y" | "w" | "h">,
  displayWidth: number,
  displayHeight: number,
  sourceWidth: number,
  sourceHeight: number,
  mirrored: boolean,
): SourceRect | null {
  if (
    displayWidth <= 0 ||
    displayHeight <= 0 ||
    sourceWidth <= 0 ||
    sourceHeight <= 0
  ) {
    return null;
  }
  const scale = Math.max(displayWidth / sourceWidth, displayHeight / sourceHeight);
  const offsetX = (displayWidth - sourceWidth * scale) / 2;
  const offsetY = (displayHeight - sourceHeight * scale) / 2;

  const x0 = area.x * displayWidth;
  const x1 = (area.x + area.w) * displayWidth;
  const y0 = area.y * displayHeight;
  const y1 = (area.y + area.h) * displayHeight;
  const sceneX0 = mirrored ? displayWidth - x1 : x0;
  const sceneX1 = mirrored ? displayWidth - x0 : x1;

  const sx = Math.max(0, Math.min(sourceWidth, (sceneX0 - offsetX) / scale));
  const sx2 = Math.max(0, Math.min(sourceWidth, (sceneX1 - offsetX) / scale));
  const sy = Math.max(0, Math.min(sourceHeight, (y0 - offsetY) / scale));
  const sy2 = Math.max(0, Math.min(sourceHeight, (y1 - offsetY) / scale));
  const sw = sx2 - sx;
  const sh = sy2 - sy;
  if (sw < 4 || sh < 4) return null;
  return { sx, sy, sw, sh };
}

let patchCanvas: HTMLCanvasElement | null = null;
let patchContext: CanvasRenderingContext2D | null = null;
let thumbCanvas: HTMLCanvasElement | null = null;
let thumbContext: CanvasRenderingContext2D | null = null;

function getPatchContext(): CanvasRenderingContext2D | null {
  if (!patchCanvas) {
    patchCanvas = document.createElement("canvas");
    patchCanvas.width = OBJECT_PATCH_SIZE;
    patchCanvas.height = OBJECT_PATCH_SIZE;
    patchContext = patchCanvas.getContext("2d", { willReadFrequently: true });
  }
  return patchContext;
}

function getThumbContext(): CanvasRenderingContext2D | null {
  if (!thumbCanvas) {
    thumbCanvas = document.createElement("canvas");
    thumbContext = thumbCanvas.getContext("2d");
  }
  return thumbContext;
}

function samplePatch(
  video: HTMLVideoElement,
  rect: SourceRect,
): ObjectPatch | null {
  const context = getPatchContext();
  if (!context) return null;
  context.imageSmoothingEnabled = true;
  context.clearRect(0, 0, OBJECT_PATCH_SIZE, OBJECT_PATCH_SIZE);
  context.drawImage(
    video,
    rect.sx,
    rect.sy,
    rect.sw,
    rect.sh,
    0,
    0,
    OBJECT_PATCH_SIZE,
    OBJECT_PATCH_SIZE,
  );
  const pixels = context.getImageData(
    0,
    0,
    OBJECT_PATCH_SIZE,
    OBJECT_PATCH_SIZE,
  ).data;
  return createObjectPatch(pixels);
}

function captureThumbnail(
  video: HTMLVideoElement,
  rect: SourceRect,
): string | null {
  const context = getThumbContext();
  if (!context || !thumbCanvas) return null;
  const aspect = rect.sw / rect.sh;
  const maxSide = 180;
  const width =
    aspect >= 1 ? maxSide : Math.max(56, Math.round(maxSide * aspect));
  const height =
    aspect >= 1 ? Math.max(56, Math.round(maxSide / aspect)) : maxSide;
  thumbCanvas.width = width;
  thumbCanvas.height = height;
  context.clearRect(0, 0, width, height);
  context.drawImage(
    video,
    rect.sx,
    rect.sy,
    rect.sw,
    rect.sh,
    0,
    0,
    width,
    height,
  );
  try {
    return thumbCanvas.toDataURL("image/jpeg", 0.82);
  } catch {
    return null;
  }
}

/** Reference patch + thumbnail captured when the user marks the object. */
export function captureObjectReference(
  video: HTMLVideoElement,
  area: Pick<RoiRect, "x" | "y" | "w" | "h">,
  displayWidth: number,
  displayHeight: number,
  mirrored: boolean,
): MissingReference | null {
  if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
    return null;
  }
  const rect = displayRectToSourceRect(
    area,
    displayWidth,
    displayHeight,
    video.videoWidth,
    video.videoHeight,
    mirrored,
  );
  if (!rect) return null;
  const patch = samplePatch(video, rect);
  if (!patch) return null;
  return { patch, thumbnail: captureThumbnail(video, rect) };
}

/** Grab the current contents of the marked box for comparison. */
export function sampleObjectPatch(
  video: HTMLVideoElement,
  area: Pick<RoiRect, "x" | "y" | "w" | "h">,
  displayWidth: number,
  displayHeight: number,
  mirrored: boolean,
): ObjectPatch | null {
  if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) {
    return null;
  }
  const rect = displayRectToSourceRect(
    area,
    displayWidth,
    displayHeight,
    video.videoWidth,
    video.videoHeight,
    mirrored,
  );
  if (!rect) return null;
  return samplePatch(video, rect);
}
