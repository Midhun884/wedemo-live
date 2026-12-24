/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

import type { BoundingBox, Detection } from "@mediapipe/tasks-vision";

import {
  isProcessedMode,
  type ActiveMode,
  type DetectionKind,
} from "./features";
import { formatSeconds, type SeatRuleMode } from "./seat";
import { formatTrackId, type TrackedDetection } from "./tracker";

export interface RoiRect {
  id: number;
  /** Normalized to the displayed camera viewport (0..1). */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RoiOverlay {
  rois: RoiRect[];
  draft: RoiRect | null;
  accent: "green" | "blue";
}

export interface SeatOverlayItem extends RoiRect {
  alert: boolean;
  occupied: boolean;
  occupantTrackId: number | null;
  elapsedSeconds: number;
  emptyElapsed: number;
}

export interface SeatOverlay {
  seats: SeatOverlayItem[];
  draft: RoiRect | null;
  mode: SeatRuleMode;
  /** Elapsed dwell time per occupant track ID, shown above that person's box. */
  personTimers: Record<number, { seconds: number; alert: boolean }>;
}

export interface TimerChip {
  text: string;
  alert?: boolean;
  accent: "amber" | "green";
}

export interface WaitOverlay {
  /** Wait clock per track ID, drawn above that person's box. */
  timers: Record<number, TimerChip>;
}

export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface PolygonAreaOverlay {
  id: number;
  points: NormalizedPoint[];
  tone: "amber" | "green" | "red";
  label: string;
}

export interface PolygonOverlay {
  areas: PolygonAreaOverlay[];
  /** Points placed so far while drawing, in display-normalized coordinates. */
  draft: NormalizedPoint[];
  cursor: NormalizedPoint | null;
}

export interface FaceTrackLabel {
  text: string;
  /** Red label, box and feed tint for blacklisted matches. */
  alert?: boolean;
}

export interface SceneSnapshot {
  feature: DetectionKind;
  mode: ActiveMode;
  detections: Array<Detection & { trackId?: number }>;
  sourceWidth: number;
  sourceHeight: number;
  mirrored: boolean;
  /** Optional labels for face track IDs: name + accuracy, or blacklist alert. */
  trackLabels?: Record<number, FaceTrackLabel>;
  /** Object track IDs drawn with red boxes and labels (intruders). */
  alertTrackIds?: number[];
}

const BOX_GREEN = "#6BC63B";
const LABEL_BG = "rgba(233, 247, 224, 0.97)";
const LABEL_TEXT = "#2D7A17";
const LABEL_RADIUS = 5;

// Face overlays use blue boxes with red landmark dots.
const FACE_BOX_BLUE = "#3B82F6";
const FACE_BOX_RED = "#E5484D";
const FACE_LABEL_BG = "rgba(228, 240, 255, 0.97)";
const FACE_LABEL_TEXT = "#1D5FBF";
const KNOWN_LABEL_BG = "rgba(29, 78, 216, 0.97)";
const KNOWN_LABEL_TEXT = "#FFFFFF";
const AMBER_LABEL_BG = "rgba(254, 243, 199, 0.97)";
const AMBER_LABEL_TEXT = "#92400E";
const RED_LABEL_BG = "rgba(254, 226, 226, 0.97)";
const RED_LABEL_TEXT = "#B42318";
const FACE_POINT_RED = "#EF4444";

const SEAT_AMBER = "#F59E0B";
const SEAT_ALERT_RED = "#E5484D";
const SEAT_FILL = "rgba(245, 158, 11, 0.08)";
const SEAT_ALERT_FILL = "rgba(229, 72, 77, 0.11)";

let cachedFontFamily: string | null = null;
let pixelBuffer: HTMLCanvasElement | null = null;

function labelFont(fontPx: number): string {
  if (!cachedFontFamily) {
    if (typeof window !== "undefined") {
      const value = getComputedStyle(document.documentElement)
        .getPropertyValue("--font-plex")
        .trim();
      cachedFontFamily = value || "system-ui, sans-serif";
    } else {
      cachedFontFamily = "system-ui, sans-serif";
    }
  }
  return `600 ${fontPx}px ${cachedFontFamily}`;
}

export function formatLabel(label: string): string {
  if (!label) return label;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

interface CoverMap {
  scale: number;
  offsetX: number;
  offsetY: number;
}

function getCoverMap(
  canvasWidth: number,
  canvasHeight: number,
  sourceWidth: number,
  sourceHeight: number,
): CoverMap {
  const scale = Math.max(canvasWidth / sourceWidth, canvasHeight / sourceHeight);
  return {
    scale,
    offsetX: (canvasWidth - sourceWidth * scale) / 2,
    offsetY: (canvasHeight - sourceHeight * scale) / 2,
  };
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function mapBox(
  bbox: BoundingBox,
  canvasWidth: number,
  map: CoverMap,
  mirrored: boolean,
): Rect {
  const startX = map.offsetX + bbox.originX * map.scale;
  const endX = map.offsetX + (bbox.originX + bbox.width) * map.scale;
  const y = map.offsetY + bbox.originY * map.scale;
  const height = bbox.height * map.scale;

  return {
    x: mirrored ? canvasWidth - endX : startX,
    y,
    width: endX - startX,
    height,
  };
}

/**
 * Map a detection's bounding-box centre into normalized display coordinates
 * (0..1 on each axis), matching the cover-fit and mirroring used on the canvas.
 * ROI filtering uses the same coordinate space as drawn ROI rectangles.
 */
export function detectionCenterInDisplay(
  bbox: BoundingBox,
  canvasWidth: number,
  canvasHeight: number,
  sourceWidth: number,
  sourceHeight: number,
  mirrored: boolean,
): { x: number; y: number } {
  const rect = detectionRectInDisplay(
    bbox,
    canvasWidth,
    canvasHeight,
    sourceWidth,
    sourceHeight,
    mirrored,
  );
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

/** Map a detection to a normalized (0..1) rectangle on the displayed feed. */
export function detectionRectInDisplay(
  bbox: BoundingBox,
  canvasWidth: number,
  canvasHeight: number,
  sourceWidth: number,
  sourceHeight: number,
  mirrored: boolean,
): { x: number; y: number; w: number; h: number } {
  if (
    canvasWidth <= 0 ||
    canvasHeight <= 0 ||
    sourceWidth <= 0 ||
    sourceHeight <= 0
  ) {
    return { x: 0, y: 0, w: 1, h: 1 };
  }
  const map = getCoverMap(canvasWidth, canvasHeight, sourceWidth, sourceHeight);
  const rect = mapBox(bbox, canvasWidth, map, mirrored);
  return {
    x: rect.x / canvasWidth,
    y: rect.y / canvasHeight,
    w: rect.width / canvasWidth,
    h: rect.height / canvasHeight,
  };
}

function mapPoint(
  x: number,
  y: number,
  canvasWidth: number,
  map: CoverMap,
  sourceWidth: number,
  sourceHeight: number,
  mirrored: boolean,
): { x: number; y: number } {
  const pixelX = map.offsetX + x * sourceWidth * map.scale;
  return {
    x: mirrored ? canvasWidth - pixelX : pixelX,
    y: map.offsetY + y * sourceHeight * map.scale,
  };
}

function roundedRectPath(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

function drawLabel(
  context: CanvasRenderingContext2D,
  text: string,
  anchorX: number,
  anchorY: number,
  canvasWidth: number,
  canvasHeight: number,
  palette: "green" | "blue" | "navy" | "amber" | "red" = "green",
) {
  // Shrink labels slightly on phone-sized feeds so dense scenes stay readable.
  const compact = canvasWidth < 520;
  const height = compact ? 21 : 24;
  const fontPx = compact ? 11 : 12;
  const padX = compact ? 6 : 8;
  const offset = compact ? 4 : 5;

  context.save();
  context.font = labelFont(fontPx);
  const textWidth = context.measureText(text).width;
  const pillWidth = Math.ceil(textWidth + padX * 2);
  const minX = 6;
  const maxX = Math.max(minX, canvasWidth - pillWidth - 6);
  const x = Math.max(minX, Math.min(anchorX, maxX));

  const above = anchorY - height - offset;
  const y =
    above >= 6
      ? above
      : Math.max(6, Math.min(anchorY + offset, canvasHeight - height - 6));

  roundedRectPath(context, x, y, pillWidth, height, LABEL_RADIUS);
  context.fillStyle =
    palette === "navy"
      ? KNOWN_LABEL_BG
      : palette === "amber"
        ? AMBER_LABEL_BG
        : palette === "red"
          ? RED_LABEL_BG
          : palette === "blue"
            ? FACE_LABEL_BG
            : LABEL_BG;
  context.fill();

  context.fillStyle =
    palette === "navy"
      ? KNOWN_LABEL_TEXT
      : palette === "amber"
        ? AMBER_LABEL_TEXT
        : palette === "red"
          ? RED_LABEL_TEXT
          : palette === "blue"
            ? FACE_LABEL_TEXT
            : LABEL_TEXT;
  context.textBaseline = "middle";
  context.font = labelFont(fontPx);
  context.fillText(text, x + padX, y + height / 2 + 0.5);
  context.restore();
}

function boundingArea(detection: Detection): number {
  const box = detection.boundingBox;
  return box ? box.width * box.height : 0;
}

function drawObjectOverlay(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  map: CoverMap,
  scene: SceneSnapshot,
) {
  const mapped = scene.detections
    .filter((detection) => detection.boundingBox && detection.categories.length > 0)
    .sort((a, b) => boundingArea(b) - boundingArea(a))
    .flatMap((detection) => {
      const bbox = detection.boundingBox;
      const category = detection.categories[0];
      if (!bbox || !category) return [];
      const trackId = (detection as TrackedDetection).trackId;
      const baseLabel = formatLabel(category.categoryName || "object");
      return [
        {
          rect: mapBox(bbox, canvasWidth, map, scene.mirrored),
          label:
            typeof trackId === "number"
              ? `${baseLabel} · ID ${formatTrackId(trackId)}`
              : baseLabel,
          alert:
            typeof trackId === "number" &&
            Boolean(scene.alertTrackIds?.includes(trackId)),
        },
      ];
    });

  for (const item of mapped) {
    if (item.rect.width < 4 || item.rect.height < 4) continue;
    roundedRectPath(
      context,
      item.rect.x,
      item.rect.y,
      item.rect.width,
      item.rect.height,
      6,
    );
    context.strokeStyle = item.alert ? SEAT_ALERT_RED : BOX_GREEN;
    context.lineWidth = item.alert ? 2.5 : 2;
    context.lineJoin = "round";
    context.stroke();
  }

  for (const item of [...mapped].reverse()) {
    if (item.rect.width < 4 || item.rect.height < 4) continue;
    drawLabel(
      context,
      item.label,
      item.rect.x,
      item.rect.y,
      canvasWidth,
      canvasHeight,
      item.alert ? "red" : "green",
    );
  }
}

function drawFaceOverlay(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  map: CoverMap,
  scene: SceneSnapshot,
) {
  const mapped = scene.detections
    .filter((detection) => detection.boundingBox)
    .sort((a, b) => boundingArea(a) - boundingArea(b))
    .flatMap((detection) => {
      const bbox = detection.boundingBox;
      if (!bbox) return [];
      const points = detection.keypoints
        .slice(0, 6)
        .map((keypoint) =>
          mapPoint(
            keypoint.x,
            keypoint.y,
            canvasWidth,
            map,
            scene.sourceWidth,
            scene.sourceHeight,
            scene.mirrored,
          ),
        );
      const trackId = (detection as TrackedDetection).trackId;
      const trackLabel =
        trackId !== undefined ? scene.trackLabels?.[trackId] : undefined;
      const label = trackLabel
        ? trackLabel.text
        : trackId !== undefined
          ? `Face · ID ${formatTrackId(trackId)}`
          : "Face";
      const palette: "blue" | "navy" | "red" = trackLabel
        ? trackLabel.alert
          ? "red"
          : "navy"
        : "blue";
      return [
        {
          rect: mapBox(bbox, canvasWidth, map, scene.mirrored),
          points,
          label,
          palette,
          alert: Boolean(trackLabel?.alert),
        },
      ];
    });

  for (const face of mapped) {
    if (face.rect.width < 4 || face.rect.height < 4) continue;

    roundedRectPath(
      context,
      face.rect.x,
      face.rect.y,
      face.rect.width,
      face.rect.height,
      12,
    );
    context.strokeStyle = face.alert ? FACE_BOX_RED : FACE_BOX_BLUE;
    context.lineWidth = face.alert ? 2.5 : 2;
    context.lineJoin = "round";
    context.stroke();

    if (face.points.length === 0) continue;

    const scale = Math.max(0.7, Math.min(1.15, face.rect.width / 160));

    // Keep the landmark dots, with no connecting lines.
    for (const [index, point] of face.points.entries()) {
      const isEye = index < 2;
      const outerRadius = (isEye ? 5.8 : 4.8) * scale;
      const innerRadius = (isEye ? 3.4 : 2.8) * scale;

      context.beginPath();
      context.arc(point.x, point.y, outerRadius, 0, Math.PI * 2);
      context.fillStyle = "#FFFFFF";
      context.fill();

      context.beginPath();
      context.arc(point.x, point.y, innerRadius, 0, Math.PI * 2);
      context.fillStyle = FACE_POINT_RED;
      context.fill();
    }
  }

  for (const face of [...mapped].reverse()) {
    if (face.rect.width < 4 || face.rect.height < 4) continue;
    drawLabel(
      context,
      face.label,
      face.rect.x,
      face.rect.y,
      canvasWidth,
      canvasHeight,
      face.palette,
    );
  }
}

// Count mode: one box per face, labelled with its track ID (or the name once
// that track has been matched to a registered person).
function drawNumberedFaceOverlay(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  map: CoverMap,
  scene: SceneSnapshot,
) {
  const mapped = scene.detections
    .filter((detection) => detection.boundingBox)
    .flatMap((detection) => {
      const bbox = detection.boundingBox;
      if (!bbox) return [];
      const trackId = (detection as TrackedDetection).trackId;
      const trackLabel =
        trackId !== undefined ? scene.trackLabels?.[trackId] : undefined;
      return [
        {
          rect: mapBox(bbox, canvasWidth, map, scene.mirrored),
          trackId,
          name: trackLabel?.text,
          alert: Boolean(trackLabel?.alert),
        },
      ];
    })
    .filter((face) => face.rect.width >= 4 && face.rect.height >= 4)
    .sort((a, b) => a.rect.x - b.rect.x || a.rect.y - b.rect.y);

  for (const face of mapped) {
    roundedRectPath(
      context,
      face.rect.x,
      face.rect.y,
      face.rect.width,
      face.rect.height,
      12,
    );
    context.strokeStyle = face.alert ? FACE_BOX_RED : FACE_BOX_BLUE;
    context.lineWidth = face.alert ? 2.5 : 2;
    context.lineJoin = "round";
    context.stroke();
  }

  // Labels are painted after every box so no stroke can cross a label.
  mapped.forEach((face, index) => {
    const label =
      face.name ??
      (face.trackId !== undefined ? String(face.trackId) : String(index + 1));
    drawLabel(
      context,
      label,
      face.rect.x,
      face.rect.y,
      canvasWidth,
      canvasHeight,
      face.alert ? "red" : face.name ? "navy" : "blue",
    );
  });
}

function expandRect(rect: Rect, padding: number): Rect {
  return {
    x: rect.x - padding,
    y: rect.y - padding,
    width: rect.width + padding * 2,
    height: rect.height + padding * 2,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function withSceneSpace(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  mirrored: boolean,
  draw: () => void,
) {
  context.save();
  if (mirrored) {
    context.translate(canvasWidth, 0);
    context.scale(-1, 1);
  }
  draw();
  context.restore();
}

function drawProcessedFrame(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  map: CoverMap,
  scene: SceneSnapshot,
  video: HTMLVideoElement,
) {
  // 1. Paint the current webcam frame onto the canvas in cover-fit space.
  withSceneSpace(context, canvasWidth, scene.mirrored, () => {
    context.drawImage(
      video,
      map.offsetX,
      map.offsetY,
      scene.sourceWidth * map.scale,
      scene.sourceHeight * map.scale,
    );
  });

  const regions = scene.detections
    .filter((detection) => detection.boundingBox)
    .sort((a, b) => boundingArea(b) - boundingArea(a))
    .flatMap((detection) => {
      const bbox = detection.boundingBox;
      if (!bbox) return [];
      return [mapBox(bbox, canvasWidth, map, false)];
    });

  for (const rect of regions) {
    if (rect.width < 6 || rect.height < 6) continue;
    if (scene.mode === "blur") {
      blurRegion(context, video, canvasWidth, map, scene, rect);
    } else if (scene.mode === "pixelate") {
      pixelateRegion(context, video, canvasWidth, map, scene, rect);
    } else if (scene.mode === "empty" && scene.feature === "object") {
      emptyRegion(context, video, canvasWidth, map, scene, rect);
    }
  }
}

// Draw a blurred copy of a nearby region over the detection box.
function blurRegion(
  context: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  canvasWidth: number,
  map: CoverMap,
  scene: SceneSnapshot,
  rawRect: Rect,
) {
  const rect = expandRect(rawRect, 2);
  const pad = Math.max(12, Math.min(34, Math.min(rect.width, rect.height) * 0.14));
  const expanded = expandRect(rect, pad);

  const sx = clamp((expanded.x - map.offsetX) / map.scale, 0, scene.sourceWidth);
  const sy = clamp((expanded.y - map.offsetY) / map.scale, 0, scene.sourceHeight);
  const sx2 = clamp(
    (expanded.x + expanded.width - map.offsetX) / map.scale,
    0,
    scene.sourceWidth,
  );
  const sy2 = clamp(
    (expanded.y + expanded.height - map.offsetY) / map.scale,
    0,
    scene.sourceHeight,
  );
  const sw = sx2 - sx;
  const sh = sy2 - sy;
  if (sw < 2 || sh < 2) return;

  const dx = map.offsetX + sx * map.scale;
  const dy = map.offsetY + sy * map.scale;
  const blurPx = Math.max(8, Math.min(24, Math.min(rect.width, rect.height) / 8));

  withSceneSpace(context, canvasWidth, scene.mirrored, () => {
    roundedRectPath(
      context,
      rect.x,
      rect.y,
      rect.width,
      rect.height,
      Math.min(16, rect.width * 0.14, rect.height * 0.14),
    );
    context.clip();
    context.filter = `blur(${blurPx}px)`;
    context.drawImage(
      video,
      sx,
      sy,
      sw,
      sh,
      dx,
      dy,
      sw * map.scale,
      sh * map.scale,
    );
  });
}

// Downsample the region into blocks, then paint it back without smoothing.
function pixelateRegion(
  context: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  canvasWidth: number,
  map: CoverMap,
  scene: SceneSnapshot,
  rawRect: Rect,
) {
  const rect = expandRect(rawRect, 3);

  const sx = clamp((rect.x - map.offsetX) / map.scale, 0, scene.sourceWidth);
  const sy = clamp((rect.y - map.offsetY) / map.scale, 0, scene.sourceHeight);
  const sx2 = clamp(
    (rect.x + rect.width - map.offsetX) / map.scale,
    0,
    scene.sourceWidth,
  );
  const sy2 = clamp(
    (rect.y + rect.height - map.offsetY) / map.scale,
    0,
    scene.sourceHeight,
  );
  const sw = sx2 - sx;
  const sh = sy2 - sy;
  if (sw < 2 || sh < 2) return;

  const block = Math.max(10, Math.min(18, Math.min(rect.width, rect.height) / 9));
  const thumbWidth = Math.max(2, Math.round(rect.width / block));
  const thumbHeight = Math.max(2, Math.round(rect.height / block));

  if (!pixelBuffer) pixelBuffer = document.createElement("canvas");
  pixelBuffer.width = thumbWidth;
  pixelBuffer.height = thumbHeight;
  const thumbContext = pixelBuffer.getContext("2d");
  if (!thumbContext) return;
  thumbContext.imageSmoothingEnabled = true;
  thumbContext.clearRect(0, 0, thumbWidth, thumbHeight);
  thumbContext.drawImage(video, sx, sy, sw, sh, 0, 0, thumbWidth, thumbHeight);

  withSceneSpace(context, canvasWidth, scene.mirrored, () => {
    roundedRectPath(
      context,
      rect.x,
      rect.y,
      rect.width,
      rect.height,
      Math.min(10, rect.width * 0.08, rect.height * 0.08),
    );
    context.clip();
    context.imageSmoothingEnabled = false;
    context.drawImage(
      pixelBuffer as HTMLCanvasElement,
      0,
      0,
      thumbWidth,
      thumbHeight,
      rect.x,
      rect.y,
      rect.width,
      rect.height,
    );
  });
}

// Replace the detection region with a softened strip of nearby background.
function emptyRegion(
  context: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  canvasWidth: number,
  map: CoverMap,
  scene: SceneSnapshot,
  rawRect: Rect,
) {
  const rect = expandRect(rawRect, 4);

  const sx = clamp((rect.x - map.offsetX) / map.scale, 0, scene.sourceWidth);
  const sy = clamp((rect.y - map.offsetY) / map.scale, 0, scene.sourceHeight);
  const sx2 = clamp(
    (rect.x + rect.width - map.offsetX) / map.scale,
    0,
    scene.sourceWidth,
  );
  const sy2 = clamp(
    (rect.y + rect.height - map.offsetY) / map.scale,
    0,
    scene.sourceHeight,
  );
  const sw = sx2 - sx;
  const sh = sy2 - sy;
  if (sw < 4 || sh < 4) return;

  let bgY: number;
  let bgHeight: number;
  if (sy >= sh * 0.55) {
    bgHeight = Math.min(sh, sy);
    bgY = sy - bgHeight;
  } else if (scene.sourceHeight - sy2 >= sh * 0.55) {
    bgHeight = Math.min(sh, scene.sourceHeight - sy2);
    bgY = sy2;
  } else {
    bgHeight = Math.min(sh, scene.sourceHeight);
    bgY = 0;
  }
  if (bgHeight < 3) return;

  // Keep the fill mostly sharp so Empty reads as background replacement rather
  // than another blur. A tiny soften takes the hard edge off the photo texture.
  const blurPx = Math.max(1.5, Math.min(4, rect.height / 70));

  withSceneSpace(context, canvasWidth, scene.mirrored, () => {
    roundedRectPath(
      context,
      rect.x,
      rect.y,
      rect.width,
      rect.height,
      Math.min(12, rect.width * 0.1, rect.height * 0.08),
    );
    context.clip();
    context.filter = `blur(${blurPx}px)`;
    // Draw slightly oversized so the edge soften never fades transparently.
    context.drawImage(
      video,
      sx,
      bgY,
      sw,
      bgHeight,
      rect.x - 8,
      rect.y - 8,
      rect.width + 16,
      rect.height + 16,
    );
  });
}

// ROI frames use the active overlay accent: green for objects, blue for faces.
function drawRoiOverlay(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  overlay: RoiOverlay,
) {
  const green = overlay.accent === "green";
  const stroke = green ? BOX_GREEN : FACE_BOX_BLUE;
  const fill = green ? "rgba(107, 198, 59, 0.09)" : "rgba(59, 130, 246, 0.09)";
  const draftFill = green
    ? "rgba(107, 198, 59, 0.14)"
    : "rgba(59, 130, 246, 0.14)";
  const palette = green ? "green" : "blue";

  const drawShape = (roi: RoiRect, draft: boolean) => {
    const x = roi.x * canvasWidth;
    const y = roi.y * canvasHeight;
    const w = roi.w * canvasWidth;
    const h = roi.h * canvasHeight;

    context.save();
    roundedRectPath(context, x, y, w, h, 10);
    context.fillStyle = draft ? draftFill : fill;
    context.fill();
    context.strokeStyle = stroke;
    context.globalAlpha = draft ? 0.8 : 1;
    context.lineWidth = 2;
    context.setLineDash(draft ? [5, 4] : [8, 5]);
    context.stroke();
    context.restore();

    if (!draft) {
      drawLabel(
        context,
        `ROI ${roi.id}`,
        x,
        y,
        canvasWidth,
        canvasHeight,
        palette,
      );
    }
  };

  for (const roi of overlay.rois) drawShape(roi, false);
  if (overlay.draft) drawShape(overlay.draft, true);
}

function drawSeatZones(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  overlay: SeatOverlay,
) {
  for (const seat of overlay.seats) {
    const x = seat.x * canvasWidth;
    const y = seat.y * canvasHeight;
    const w = seat.w * canvasWidth;
    const h = seat.h * canvasHeight;

    context.save();
    roundedRectPath(context, x, y, w, h, 12);
    context.fillStyle = seat.alert ? SEAT_ALERT_FILL : SEAT_FILL;
    context.fill();
    context.strokeStyle = seat.alert ? SEAT_ALERT_RED : SEAT_AMBER;
    context.lineWidth = 2;
    context.setLineDash([8, 5]);
    context.stroke();
    context.restore();
  }

  if (overlay.draft) {
    const x = overlay.draft.x * canvasWidth;
    const y = overlay.draft.y * canvasHeight;
    const w = overlay.draft.w * canvasWidth;
    const h = overlay.draft.h * canvasHeight;
    context.save();
    roundedRectPath(context, x, y, w, h, 12);
    context.fillStyle = "rgba(245, 158, 11, 0.14)";
    context.fill();
    context.strokeStyle = SEAT_AMBER;
    context.globalAlpha = 0.85;
    context.lineWidth = 2;
    context.setLineDash([5, 4]);
    context.stroke();
    context.restore();
  }

  // Labels sit above every seat shape so no stroke crosses them.
  for (const seat of overlay.seats) {
    const label = seat.alert
      ? `Seat ${seat.id} · Alert`
      : seat.occupied
        ? `Seat ${seat.id} · Occupied`
        : overlay.mode === "empty"
          ? `Seat ${seat.id} · Empty ${formatSeconds(seat.emptyElapsed)}`
          : `Seat ${seat.id} · Empty`;
    drawLabel(
      context,
      label,
      seat.x * canvasWidth,
      seat.y * canvasHeight,
      canvasWidth,
      canvasHeight,
      seat.alert ? "red" : "amber",
    );
  }
}

/**
 * Draw a small counter chip above each person's box (above their label, so it
 * sits on top of the head). Seat alerts switch the chip to red; plain wait
 * timers use a dark chip with a green accent.
 */
function drawPersonTimerChips(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  map: CoverMap,
  scene: SceneSnapshot,
  chips: Record<number, TimerChip>,
) {
  const compact = canvasWidth < 520;
  const chipHeight = compact ? 20 : 22;
  const chipFont = compact ? 10.5 : 11;
  const labelHeight = compact ? 21 : 24;
  const labelOffset = compact ? 4 : 5;
  const padX = 7;

  context.save();
  for (const detection of scene.detections) {
    const trackId = (detection as TrackedDetection).trackId;
    const bbox = detection.boundingBox;
    if (trackId === undefined || !bbox) continue;
    const chip = chips[trackId];
    if (!chip) continue;

    const rect = mapBox(bbox, canvasWidth, map, scene.mirrored);
    if (rect.width < 4 || rect.height < 4) continue;

    const alert = Boolean(chip.alert);
    context.font = labelFont(chipFont);
    const chipWidth = Math.ceil(context.measureText(chip.text).width + padX * 2);
    const chipX = Math.max(
      6,
      Math.min(rect.x, canvasWidth - chipWidth - 6),
    );

    const labelAbove = rect.y - labelHeight - labelOffset;
    const labelY =
      labelAbove >= 6
        ? labelAbove
        : Math.max(
            6,
            Math.min(rect.y + labelOffset, canvasHeight - labelHeight - 6),
          );

    let chipY = labelY - chipHeight - 4;
    if (chipY < 6) {
      chipY = Math.min(
        canvasHeight - chipHeight - 6,
        labelY + labelHeight + 4,
      );
    }

    roundedRectPath(context, chipX, chipY, chipWidth, chipHeight, 5);
    context.fillStyle = alert
      ? "rgba(229, 72, 77, 0.96)"
      : "rgba(8, 7, 18, 0.88)";
    context.fill();
    if (!alert) {
      context.strokeStyle =
        chip.accent === "amber"
          ? "rgba(245, 158, 11, 0.55)"
          : "rgba(107, 198, 59, 0.72)";
      context.lineWidth = 1;
      context.stroke();
    }

    context.fillStyle = alert
      ? "#FFFFFF"
      : chip.accent === "amber"
        ? "#FDE68A"
        : "#D9F7C5";
    context.textBaseline = "middle";
    context.font = labelFont(chipFont);
    context.fillText(chip.text, chipX + padX, chipY + chipHeight / 2 + 0.5);
  }
  context.restore();
}

/** Live dwell counters for seated people, with an ALERT prefix when fired. */
function drawSeatPersonTimers(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  map: CoverMap,
  scene: SceneSnapshot,
  overlay: SeatOverlay,
) {
  const chips: Record<number, TimerChip> = {};
  for (const [key, timer] of Object.entries(overlay.personTimers)) {
    chips[Number(key)] = {
      text: timer.alert
        ? `ALERT ${formatSeconds(timer.seconds)}`
        : formatSeconds(timer.seconds),
      alert: timer.alert,
      accent: "amber",
    };
  }
  drawPersonTimerChips(context, canvasWidth, canvasHeight, map, scene, chips);
}

const POLYGON_TONES = {
  amber: { stroke: "#F59E0B", fill: "rgba(245, 158, 11, 0.10)" },
  green: { stroke: "#6BC63B", fill: "rgba(107, 198, 59, 0.10)" },
  red: { stroke: "#E5484D", fill: "rgba(229, 72, 77, 0.14)" },
} as const;

function tracePolygonPath(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  points: NormalizedPoint[],
  close: boolean,
) {
  context.beginPath();
  points.forEach((point, index) => {
    const x = point.x * canvasWidth;
    const y = point.y * canvasHeight;
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  if (close) context.closePath();
}

/** Multi-point polygon areas for Intrusion and the Staff Missing designated area. */
function drawPolygonOverlay(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  overlay: PolygonOverlay,
) {
  context.save();
  for (const area of overlay.areas) {
    if (area.points.length < 3) continue;
    const tone = POLYGON_TONES[area.tone];
    tracePolygonPath(context, canvasWidth, canvasHeight, area.points, true);
    context.fillStyle = tone.fill;
    context.fill();
    context.strokeStyle = tone.stroke;
    context.lineWidth = 2;
    context.lineJoin = "round";
    context.setLineDash([8, 5]);
    context.stroke();
    context.setLineDash([]);
    for (const point of area.points) {
      context.beginPath();
      context.arc(
        point.x * canvasWidth,
        point.y * canvasHeight,
        3.5,
        0,
        Math.PI * 2,
      );
      context.fillStyle = tone.stroke;
      context.fill();
    }
  }

  // Draft area while placing points, with a rubber-band line to the pointer.
  const draft = overlay.draft;
  if (draft.length > 0) {
    const trail = overlay.cursor ? [...draft, overlay.cursor] : draft;
    if (draft.length >= 3) {
      tracePolygonPath(context, canvasWidth, canvasHeight, trail, true);
      context.fillStyle = "rgba(245, 158, 11, 0.10)";
      context.fill();
    }
    tracePolygonPath(context, canvasWidth, canvasHeight, trail, false);
    context.strokeStyle = "#F59E0B";
    context.lineWidth = 2;
    context.lineJoin = "round";
    context.setLineDash([5, 4]);
    context.stroke();
    context.setLineDash([]);
    for (const point of draft) {
      context.beginPath();
      context.arc(
        point.x * canvasWidth,
        point.y * canvasHeight,
        4,
        0,
        Math.PI * 2,
      );
      context.fillStyle = "#F59E0B";
      context.fill();
      context.strokeStyle = "#FFFFFF";
      context.lineWidth = 1.5;
      context.stroke();
    }
    if (overlay.cursor) {
      context.beginPath();
      context.arc(
        overlay.cursor.x * canvasWidth,
        overlay.cursor.y * canvasHeight,
        3,
        0,
        Math.PI * 2,
      );
      context.fillStyle = "#FFFFFF";
      context.fill();
      context.strokeStyle = "#F59E0B";
      context.lineWidth = 1.5;
      context.stroke();
    }
  }

  for (const area of overlay.areas) {
    if (area.points.length === 0) continue;
    const anchor = area.points.reduce((best, point) =>
      point.y < best.y || (point.y === best.y && point.x < best.x)
        ? point
        : best,
    );
    drawLabel(
      context,
      area.label,
      anchor.x * canvasWidth,
      anchor.y * canvasHeight,
      canvasWidth,
      canvasHeight,
      area.tone,
    );
  }
  context.restore();
}

/**
 * Marked-object box for Missing Object: amber dashed draft while dragging,
 * green while watching and red with a "Object missing" label on alert.
 */
export function drawMissingObjectOverlay(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  area: RoiRect | null,
  draft: RoiRect | null,
  edges: HTMLCanvasElement | null,
  alert: boolean,
) {
  if (draft) {
    const x = draft.x * canvasWidth;
    const y = draft.y * canvasHeight;
    const w = draft.w * canvasWidth;
    const h = draft.h * canvasHeight;
    context.save();
    roundedRectPath(context, x, y, w, h, 12);
    context.fillStyle = "rgba(245, 158, 11, 0.14)";
    context.fill();
    context.strokeStyle = SEAT_AMBER;
    context.globalAlpha = 0.88;
    context.lineWidth = 2;
    context.setLineDash([5, 4]);
    context.stroke();
    context.restore();
  }

  if (area) {
    const x = area.x * canvasWidth;
    const y = area.y * canvasHeight;
    const w = area.w * canvasWidth;
    const h = area.h * canvasHeight;
    context.save();
    roundedRectPath(context, x, y, w, h, 12);
    context.fillStyle = alert
      ? "rgba(229, 72, 77, 0.14)"
      : "rgba(107, 198, 59, 0.09)";
    context.fill();

    // Outline the strongest edges captured from the marked object (reference
    // edge map). It is hidden while the object is reported missing so the red
    // alert box is unambiguous.
    if (edges && !alert && w > 16 && h > 16) {
      context.save();
      roundedRectPath(context, x + 3, y + 3, w - 6, h - 6, 10);
      context.clip();
      context.globalAlpha = 0.92;
      context.imageSmoothingEnabled = true;
      context.shadowColor = "rgba(8, 12, 6, 0.65)";
      context.shadowBlur = 4;
      context.shadowOffsetX = 0;
      context.shadowOffsetY = 0;
      context.drawImage(edges, x, y, w, h);
      context.restore();
    }

    context.strokeStyle = alert ? SEAT_ALERT_RED : BOX_GREEN;
    context.lineWidth = alert ? 2.5 : 2;
    context.lineJoin = "round";
    context.setLineDash(alert ? [10, 5] : [8, 5]);
    context.stroke();
    context.restore();

    drawLabel(
      context,
      alert ? "Object missing" : "Watching object",
      x,
      y,
      canvasWidth,
      canvasHeight,
      alert ? "red" : "green",
    );
  }
}

export function drawScene(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  scene: SceneSnapshot | null,
  video: HTMLVideoElement | null,
  roiOverlay: RoiOverlay | null = null,
  seatOverlay: SeatOverlay | null = null,
  waitOverlay: WaitOverlay | null = null,
  polygonOverlay: PolygonOverlay | null = null,
  paintUnderlay:
    | ((context: CanvasRenderingContext2D, width: number, height: number) => void)
    | null = null,
) {
  context.clearRect(0, 0, canvasWidth, canvasHeight);
  if (!scene || scene.sourceWidth <= 0 || scene.sourceHeight <= 0) return;

  const map = getCoverMap(
    canvasWidth,
    canvasHeight,
    scene.sourceWidth,
    scene.sourceHeight,
  );

  if (isProcessedMode(scene.feature, scene.mode)) {
    if (!video || video.readyState < 2) return;
    drawProcessedFrame(context, canvasWidth, canvasHeight, map, scene, video);
    return;
  }

  // Optional underlay (e.g. the crowd density heat map) sits over the video
  // but under boxes and labels so heads stay readable.
  if (paintUnderlay) {
    context.save();
    paintUnderlay(context, canvasWidth, canvasHeight);
    context.restore();
  }

  // ROI, polygon and seat frames sit under the detection labels so boxes stay readable.
  if (roiOverlay) {
    drawRoiOverlay(context, canvasWidth, canvasHeight, roiOverlay);
  }
  if (polygonOverlay) {
    drawPolygonOverlay(context, canvasWidth, canvasHeight, polygonOverlay);
  }
  if (seatOverlay) {
    drawSeatZones(context, canvasWidth, canvasHeight, seatOverlay);
  }

  if (scene.feature === "face") {
    if (scene.mode === "count") {
      drawNumberedFaceOverlay(context, canvasWidth, canvasHeight, map, scene);
    } else {
      drawFaceOverlay(context, canvasWidth, canvasHeight, map, scene);
    }
  } else {
    drawObjectOverlay(context, canvasWidth, canvasHeight, map, scene);
  }

  // Dwell counters go on top of the seated person's label.
  if (seatOverlay) {
    drawSeatPersonTimers(
      context,
      canvasWidth,
      canvasHeight,
      map,
      scene,
      seatOverlay,
    );
  }

  // Person Waiting: one wait clock above every person's head.
  if (waitOverlay) {
    drawPersonTimerChips(
      context,
      canvasWidth,
      canvasHeight,
      map,
      scene,
      waitOverlay.timers,
    );
  }
}
