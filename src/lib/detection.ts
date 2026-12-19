import type { BoundingBox, Detection } from "@mediapipe/tasks-vision";

import type { DetectionKind } from "./features";

export interface SceneSnapshot {
  feature: DetectionKind;
  detections: Detection[];
  sourceWidth: number;
  sourceHeight: number;
  mirrored: boolean;
}

const BOX_GREEN = "#6BC63B";
const LABEL_BG = "rgba(233, 247, 224, 0.97)";
const LABEL_TEXT = "#2D7A17";
const LABEL_RADIUS = 5;

let cachedFontFamily: string | null = null;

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
  context.fillStyle = LABEL_BG;
  context.fill();

  context.fillStyle = LABEL_TEXT;
  context.textBaseline = "middle";
  context.font = labelFont(fontPx);
  context.fillText(text, x + padX, y + height / 2 + 0.5);
  context.restore();
}

function boundingArea(detection: Detection): number {
  const box = detection.boundingBox;
  return box ? box.width * box.height : 0;
}

function drawObjectDetections(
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
      return [
        {
          rect: mapBox(bbox, canvasWidth, map, scene.mirrored),
          label: `${formatLabel(category.categoryName || "object")} ${Math.round(category.score * 100)}%`,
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
    context.strokeStyle = BOX_GREEN;
    context.lineWidth = 2;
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
    );
  }
}

function drawFaceDetections(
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
      const category = detection.categories[0];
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
      return [
        {
          rect: mapBox(bbox, canvasWidth, map, scene.mirrored),
          points,
          label: `Face ${Math.round((category?.score ?? 1) * 100)}%`,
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
    context.strokeStyle = BOX_GREEN;
    context.lineWidth = 2;
    context.lineJoin = "round";
    context.stroke();

    if (face.points.length < 2) continue;

    const scale = Math.max(0.7, Math.min(1.15, face.rect.width / 160));

    context.save();
    context.lineCap = "round";
    context.strokeStyle = "rgba(255, 255, 255, 0.9)";
    context.lineWidth = 1.75;
    context.beginPath();
    context.moveTo(face.points[0].x, face.points[0].y);
    context.lineTo(face.points[1].x, face.points[1].y);
    context.stroke();
    if (face.points.length >= 4) {
      context.beginPath();
      context.moveTo(face.points[2].x, face.points[2].y);
      context.lineTo(face.points[3].x, face.points[3].y);
      context.stroke();
    }
    context.restore();

    for (const [index, point] of face.points.entries()) {
      const isEye = index < 2;
      const outerRadius = (isEye ? 5.8 : 4.8) * scale;
      const innerRadius = (isEye ? 3.3 : 2.7) * scale;

      context.beginPath();
      context.arc(point.x, point.y, outerRadius, 0, Math.PI * 2);
      context.fillStyle = "#FFFFFF";
      context.fill();

      context.beginPath();
      context.arc(point.x, point.y, innerRadius, 0, Math.PI * 2);
      context.fillStyle = BOX_GREEN;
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
    );
  }
}

export function drawScene(
  context: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  scene: SceneSnapshot | null,
) {
  context.clearRect(0, 0, canvasWidth, canvasHeight);
  if (!scene || scene.sourceWidth <= 0 || scene.sourceHeight <= 0) return;

  const map = getCoverMap(
    canvasWidth,
    canvasHeight,
    scene.sourceWidth,
    scene.sourceHeight,
  );

  if (scene.feature === "face") {
    drawFaceDetections(context, canvasWidth, canvasHeight, map, scene);
  } else {
    drawObjectDetections(context, canvasWidth, canvasHeight, map, scene);
  }
}
