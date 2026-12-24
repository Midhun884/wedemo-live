/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

import type { BoundingBox } from "@mediapipe/tasks-vision";

const THUMB_SIZE = 128;

let thumbCanvas: HTMLCanvasElement | null = null;

/** Compact counter shown on the timer chip and in the waiting card: 0:07, 1:05, 12:30. */
export function formatWaitClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

/** Plain-language wait time: 42 seconds, 1 minute 5 seconds, 2 minutes. */
export function formatWaitWords(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  if (seconds < 60) {
    return `${seconds} ${seconds === 1 ? "second" : "seconds"}`;
  }
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  const minutePart = `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  if (remainder === 0) return minutePart;
  return `${minutePart} ${remainder} ${remainder === 1 ? "second" : "seconds"}`;
}

/**
 * Capture a small square snapshot of a detected person from the current video
 * frame. The crop favours the upper body (head and shoulders) and is mirrored
 * to match the on-screen feed when mirroring is enabled.
 */
export function capturePersonThumbnail(
  video: HTMLVideoElement,
  bbox: BoundingBox,
  mirrored: boolean,
): string | null {
  if (
    video.readyState < 2 ||
    video.videoWidth === 0 ||
    video.videoHeight === 0
  ) {
    return null;
  }

  const videoWidth = video.videoWidth;
  const videoHeight = video.videoHeight;
  const width = bbox.width;
  const height = bbox.height;
  if (
    !Number.isFinite(width + height + bbox.originX + bbox.originY) ||
    width < 8 ||
    height < 8
  ) {
    return null;
  }

  const wantedSide = Math.max(48, Math.min(width, height) * 1.1);
  const side = Math.min(Math.min(videoWidth, videoHeight), wantedSide);
  if (side < 8) return null;

  const centerX = Math.max(
    side / 2,
    Math.min(videoWidth - side / 2, bbox.originX + width / 2),
  );
  // Anchor the crop near the top of the box so the head and shoulders fill it.
  const centerY = Math.max(
    side / 2,
    Math.min(videoHeight - side / 2, bbox.originY + side * 0.52),
  );

  if (!thumbCanvas) {
    thumbCanvas = document.createElement("canvas");
    thumbCanvas.width = THUMB_SIZE;
    thumbCanvas.height = THUMB_SIZE;
  }
  const context = thumbCanvas.getContext("2d");
  if (!context) return null;

  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = "#E9ECE7";
  context.fillRect(0, 0, THUMB_SIZE, THUMB_SIZE);
  if (mirrored) {
    context.translate(THUMB_SIZE, 0);
    context.scale(-1, 1);
  }
  context.drawImage(
    video,
    centerX - side / 2,
    centerY - side / 2,
    side,
    side,
    0,
    0,
    THUMB_SIZE,
    THUMB_SIZE,
  );
  context.restore();

  try {
    return thumbCanvas.toDataURL("image/jpeg", 0.82);
  } catch {
    return null;
  }
}
