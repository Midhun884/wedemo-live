import type { BoundingBox, NormalizedKeypoint } from "@mediapipe/tasks-vision";

export interface FaceSignature {
  descriptor: number[];
  thumbnail: string;
}

const ALIGN_SIZE = 64;
const INNER_START = 8;
const INNER_END = 56;
const GRAY_GRID = 16;
const COLOR_GRID = 4;
const COLOR_WEIGHT = 0.5;

let alignCanvas: HTMLCanvasElement | null = null;
let alignContext: CanvasRenderingContext2D | null = null;

export function cosineSimilarity(a: number[], b: number[]): number {
  const length = Math.min(a.length, b.length);
  if (length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / Math.sqrt(normA * normB);
}

function round(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Align the face upright using the eye line, sample it to 64x64, then build a
 * compact appearance descriptor: a normalised 16x16 luminance map plus a coarse
 * 4x4 colour layout. Runs entirely in the browser with no extra model.
 */
function buildFaceSignature(
  video: HTMLVideoElement,
  bbox: BoundingBox,
  keypoints: NormalizedKeypoint[],
  withThumbnail: boolean,
): FaceSignature | null {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }

  const videoWidth = video.videoWidth;
  const videoHeight = video.videoHeight;
  const side = Math.max(bbox.width, bbox.height) * 0.94;
  if (!Number.isFinite(side) || side < 12) return null;

  const centerX = bbox.originX + bbox.width / 2;
  const centerY = bbox.originY + bbox.height / 2;

  let angle = 0;
  if (keypoints.length >= 2) {
    const eyeA = keypoints[0];
    const eyeB = keypoints[1];
    const ax = eyeA.x * videoWidth;
    const ay = eyeA.y * videoHeight;
    const bx = eyeB.x * videoWidth;
    const by = eyeB.y * videoHeight;
    if (Number.isFinite(ax + ay + bx + by)) {
      const raw = Math.atan2(by - ay, bx - ax);
      angle = Math.max(-0.7, Math.min(0.7, raw));
    }
  }

  if (!alignCanvas) {
    alignCanvas = document.createElement("canvas");
    alignCanvas.width = ALIGN_SIZE;
    alignCanvas.height = ALIGN_SIZE;
    alignContext = alignCanvas.getContext("2d", { willReadFrequently: true });
  }
  const context = alignContext;
  if (!alignCanvas || !context) return null;

  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = "#7a7a7a";
  context.fillRect(0, 0, ALIGN_SIZE, ALIGN_SIZE);
  context.translate(ALIGN_SIZE / 2, ALIGN_SIZE / 2);
  context.rotate(-angle);
  const scale = ALIGN_SIZE / side;
  context.scale(scale, scale);
  context.translate(-centerX, -centerY);
  context.drawImage(video, 0, 0, videoWidth, videoHeight);
  context.restore();

  const pixels = context.getImageData(0, 0, ALIGN_SIZE, ALIGN_SIZE).data;
  const innerSpan = INNER_END - INNER_START;

  // 1. Luminance map, one averaged sample per cell, normalised for lighting.
  const cellSize = innerSpan / GRAY_GRID;
  const gray: number[] = [];
  for (let gy = 0; gy < GRAY_GRID; gy += 1) {
    for (let gx = 0; gx < GRAY_GRID; gx += 1) {
      const x0 = Math.floor(INNER_START + gx * cellSize);
      const x1 = Math.floor(INNER_START + (gx + 1) * cellSize);
      const y0 = Math.floor(INNER_START + gy * cellSize);
      const y1 = Math.floor(INNER_START + (gy + 1) * cellSize);
      let sum = 0;
      let count = 0;
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const index = (y * ALIGN_SIZE + x) * 4;
          sum +=
            0.299 * pixels[index] +
            0.587 * pixels[index + 1] +
            0.114 * pixels[index + 2];
          count += 1;
        }
      }
      gray.push(sum / Math.max(1, count));
    }
  }

  const mean = gray.reduce((sum, value) => sum + value, 0) / gray.length;
  const variance =
    gray.reduce((sum, value) => sum + (value - mean) * (value - mean), 0) /
    gray.length;
  const std = Math.sqrt(variance) || 1;
  const grayNorm = Math.sqrt(gray.length);

  const descriptor: number[] = gray.map((value) =>
    round((value - mean) / std / grayNorm),
  );

  // 2. Coarse colour layout: 4x4 mean RGB cells, normalised to a fixed weight.
  const colorCell = innerSpan / COLOR_GRID;
  const color: number[] = [];
  for (let gy = 0; gy < COLOR_GRID; gy += 1) {
    for (let gx = 0; gx < COLOR_GRID; gx += 1) {
      const x0 = Math.floor(INNER_START + gx * colorCell);
      const x1 = Math.floor(INNER_START + (gx + 1) * colorCell);
      const y0 = Math.floor(INNER_START + gy * colorCell);
      const y1 = Math.floor(INNER_START + (gy + 1) * colorCell);
      const sums = [0, 0, 0];
      let count = 0;
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const index = (y * ALIGN_SIZE + x) * 4;
          sums[0] += pixels[index];
          sums[1] += pixels[index + 1];
          sums[2] += pixels[index + 2];
          count += 3;
        }
      }
      for (const sum of sums) {
        color.push(sum / Math.max(1, count) / 255 - 0.5);
      }
    }
  }
  const colorNorm =
    Math.sqrt(color.reduce((sum, value) => sum + value * value, 0)) || 1;
  for (const value of color) {
    descriptor.push(round((value / colorNorm) * COLOR_WEIGHT));
  }

  let thumbnail = "";
  if (withThumbnail) {
    thumbnail = alignCanvas.toDataURL("image/jpeg", 0.82);
  }

  return { descriptor, thumbnail };
}

export function computeFaceDescriptor(
  video: HTMLVideoElement,
  bbox: BoundingBox,
  keypoints: NormalizedKeypoint[],
): number[] | null {
  return buildFaceSignature(video, bbox, keypoints, false)?.descriptor ?? null;
}

export function captureFaceSignature(
  video: HTMLVideoElement,
  bbox: BoundingBox,
  keypoints: NormalizedKeypoint[],
): FaceSignature | null {
  const signature = buildFaceSignature(video, bbox, keypoints, true);
  if (!signature || !signature.thumbnail) return null;
  return signature;
}
