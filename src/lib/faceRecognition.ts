/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

/**
 * Face recognition with face-api.js (@vladmandic/face-api): Tiny Face Detector,
 * 68-point landmarks and the 128-D face recognition descriptor. The script and
 * model weights load from jsDelivr and run locally in the browser.
 */
export const FACE_API_VERSION = "1.7.15";
const FACE_API_SCRIPT_URL = `https://cdn.jsdelivr.net/npm/@vladmandic/face-api@${FACE_API_VERSION}/dist/face-api.js`;
const FACE_API_MODEL_URL = `https://cdn.jsdelivr.net/npm/@vladmandic/face-api@${FACE_API_VERSION}/model/`;

/** Descriptor distance limit: below this two faces are treated as the same person. */
export const FACE_MATCH_DISTANCE = 0.55;
/** The same track must match the same person this many times before it is named. */
export const FACE_MATCH_HITS_REQUIRED = 3;

const LIVE_DETECT_OPTIONS = { inputSize: 416, scoreThreshold: 0.4 };
/**
 * The tiny detector works best when a face is not too tight in the frame, so
 * uploaded photos are re-framed on a padded square canvas and checked with a
 * few scales / input sizes. Boxes are mapped back to the original photo.
 */
const PHOTO_CANVAS_SIZE = 768;
const PHOTO_PASSES = [
  { fill: 0.62, inputSize: 416, scoreThreshold: 0.45 },
  { fill: 0.62, inputSize: 320, scoreThreshold: 0.4 },
  { fill: 0.5, inputSize: 416, scoreThreshold: 0.5 },
] as const;
const THUMB_SIZE = 128;

export interface FaceApiBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectedFace {
  box: FaceApiBox;
  score: number;
  /** 128-D face-api recognition descriptor. */
  descriptor: number[];
}

export interface FaceRecognitionSession {
  /** Detect faces with descriptors on a live video frame. */
  detect(input: HTMLVideoElement): Promise<DetectedFace[]>;
  /** Detect faces with descriptors in an uploaded photo (padded multi-pass). */
  detectPhoto(image: HTMLImageElement): Promise<DetectedFace[]>;
}

interface FaceApiDetectionLike {
  box: FaceApiBox;
  score: number;
}

interface FaceApiResultLike {
  detection: FaceApiDetectionLike;
  descriptor?: Float32Array | number[];
}

interface FaceApiNetLike {
  loadFromUri?: (uri: string) => Promise<void>;
  load?: (uri: string) => Promise<void>;
}

interface FaceApiNamespace {
  nets: {
    tinyFaceDetector: FaceApiNetLike;
    faceLandmark68Net: FaceApiNetLike;
    faceRecognitionNet: FaceApiNetLike;
  };
  TinyFaceDetectorOptions: new (options: {
    inputSize?: number;
    scoreThreshold?: number;
  }) => unknown;
  detectAllFaces(
    input: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
    options: unknown,
  ): {
    withFaceLandmarks(): {
      withFaceDescriptors(): Promise<FaceApiResultLike[]>;
    };
  };
  tf?: { ready(): Promise<void> };
}

declare global {
  interface Window {
    faceapi?: FaceApiNamespace;
  }
}

let faceApiPromise: Promise<FaceApiNamespace> | null = null;
let thumbCanvas: HTMLCanvasElement | null = null;
let thumbContext: CanvasRenderingContext2D | null = null;

function loadFaceApi(): Promise<FaceApiNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Face recognition needs a browser."));
  }
  if (window.faceapi) return Promise.resolve(window.faceapi);

  if (!faceApiPromise) {
    faceApiPromise = new Promise<FaceApiNamespace>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = FACE_API_SCRIPT_URL;
      script.async = true;
      script.dataset.ort = "face-api";
      script.addEventListener(
        "load",
        () => {
          if (window.faceapi) {
            resolve(window.faceapi);
          } else {
            faceApiPromise = null;
            reject(new Error("face-api.js did not initialise."));
          }
        },
        { once: true },
      );
      script.addEventListener(
        "error",
        () => {
          faceApiPromise = null;
          reject(new Error("Could not load face-api.js."));
        },
        { once: true },
      );
      document.head.appendChild(script);
    });
  }
  return faceApiPromise;
}

async function loadNet(net: FaceApiNetLike, uri: string): Promise<void> {
  if (typeof net.loadFromUri === "function") {
    await net.loadFromUri(uri);
    return;
  }
  if (typeof net.load === "function") {
    await net.load(uri);
    return;
  }
  throw new Error("face-api.js model loader is unavailable.");
}

async function runFaceModel(
  faceapi: FaceApiNamespace,
  options: unknown,
  input: HTMLVideoElement | HTMLCanvasElement,
): Promise<DetectedFace[]> {
  const results = await faceapi
    .detectAllFaces(input, options)
    .withFaceLandmarks()
    .withFaceDescriptors();

  return results.flatMap((result) => {
    const descriptor = result.descriptor;
    const box = result.detection?.box;
    if (!descriptor || !box || box.width <= 0 || box.height <= 0) {
      return [];
    }
    return [
      {
        box: {
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
        },
        score: result.detection.score,
        descriptor: Array.from(descriptor),
      },
    ];
  });
}

/** Keep the highest scoring box when two passes find the same face. */
function dedupeFaces(faces: DetectedFace[]): DetectedFace[] {
  const sorted = [...faces].sort((a, b) => b.score - a.score);
  const kept: DetectedFace[] = [];
  for (const face of sorted) {
    if (kept.some((other) => boxIoU(face.box, other.box) > 0.45)) continue;
    kept.push(face);
  }
  return kept;
}

export async function createFaceRecognitionSession(): Promise<FaceRecognitionSession> {
  const faceapi = await loadFaceApi();

  if (faceapi.tf) {
    try {
      await faceapi.tf.ready();
    } catch {
      // TensorFlow.js falls back to an available backend on its own.
    }
  }

  await loadNet(faceapi.nets.tinyFaceDetector, FACE_API_MODEL_URL);
  await loadNet(faceapi.nets.faceLandmark68Net, FACE_API_MODEL_URL);
  await loadNet(faceapi.nets.faceRecognitionNet, FACE_API_MODEL_URL);

  const liveOptions = new faceapi.TinyFaceDetectorOptions(
    LIVE_DETECT_OPTIONS,
  );
  const photoPasses = PHOTO_PASSES.map((pass) => ({
    fill: pass.fill,
    options: new faceapi.TinyFaceDetectorOptions({
      inputSize: pass.inputSize,
      scoreThreshold: pass.scoreThreshold,
    }),
  }));

  let photoCanvas: HTMLCanvasElement | null = null;

  return {
    async detect(input) {
      return dedupeFaces(await runFaceModel(faceapi, liveOptions, input));
    },

    async detectPhoto(image) {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (width <= 0 || height <= 0) return [];

      if (!photoCanvas) {
        photoCanvas = document.createElement("canvas");
        photoCanvas.width = PHOTO_CANVAS_SIZE;
        photoCanvas.height = PHOTO_CANVAS_SIZE;
      }
      const context = photoCanvas.getContext("2d");
      if (!context) return [];

      const found: DetectedFace[] = [];
      for (const pass of photoPasses) {
        context.fillStyle = "#8c8c8c";
        context.fillRect(0, 0, PHOTO_CANVAS_SIZE, PHOTO_CANVAS_SIZE);
        const scale = Math.min(
          (PHOTO_CANVAS_SIZE * pass.fill) / width,
          (PHOTO_CANVAS_SIZE * pass.fill) / height,
        );
        const drawWidth = width * scale;
        const drawHeight = height * scale;
        const offsetX = (PHOTO_CANVAS_SIZE - drawWidth) / 2;
        const offsetY = (PHOTO_CANVAS_SIZE - drawHeight) / 2;
        context.drawImage(image, offsetX, offsetY, drawWidth, drawHeight);

        const raw = await runFaceModel(faceapi, pass.options, photoCanvas);
        for (const face of raw) {
          const x = (face.box.x - offsetX) / scale;
          const y = (face.box.y - offsetY) / scale;
          const boxWidth = face.box.width / scale;
          const boxHeight = face.box.height / scale;
          const centerX = x + boxWidth / 2;
          const centerY = y + boxHeight / 2;
          if (
            centerX < 0 ||
            centerY < 0 ||
            centerX > width ||
            centerY > height
          ) {
            continue;
          }
          found.push({
            box: { x, y, width: boxWidth, height: boxHeight },
            score: face.score,
            descriptor: face.descriptor,
          });
        }
      }
      return dedupeFaces(found);
    },
  };
}

export function euclideanDistance(a: number[], b: number[]): number {
  const length = Math.min(a.length, b.length);
  if (length === 0) return 0;
  let sum = 0;
  for (let index = 0; index < length; index += 1) {
    const delta = a[index] - b[index];
    sum += delta * delta;
  }
  return Math.sqrt(sum);
}

export function boxIoU(a: FaceApiBox, b: FaceApiBox): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const overlapWidth = Math.max(0, x2 - x1);
  const overlapHeight = Math.max(0, y2 - y1);
  const intersection = overlapWidth * overlapHeight;
  if (intersection <= 0) return 0;
  const union =
    a.width * a.height + b.width * b.height - intersection;
  return union > 0 ? intersection / union : 0;
}

/**
 * Turn a descriptor distance into a match accuracy. The match threshold sits
 * at 50% and an identical face (distance 0) is 100%.
 */
export function accuracyFromDistance(distance: number): number {
  const ratio = 1 - distance / (2 * FACE_MATCH_DISTANCE);
  return Math.round(Math.max(0, Math.min(1, ratio)) * 100);
}

export function largestFace(faces: DetectedFace[]): DetectedFace | null {
  if (faces.length === 0) return null;
  return faces.reduce((best, face) =>
    face.box.width * face.box.height > best.box.width * best.box.height
      ? face
      : best,
  );
}

/**
 * Square face thumbnail cropped from a video frame or uploaded photo, mirrored
 * when the live feed is mirrored so the photo matches what is on screen.
 */
export function captureFaceThumbnail(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  box: FaceApiBox,
  mirrored = false,
): string | null {
  if (sourceWidth <= 0 || sourceHeight <= 0) return null;
  if (!Number.isFinite(box.x + box.y + box.width + box.height)) return null;

  const wantedSide = Math.max(24, Math.max(box.width, box.height) * 1.45);
  const side = Math.min(Math.min(sourceWidth, sourceHeight), wantedSide);
  if (side < 4) return null;

  const centerX = Math.max(
    side / 2,
    Math.min(sourceWidth - side / 2, box.x + box.width / 2),
  );
  const centerY = Math.max(
    side / 2,
    Math.min(sourceHeight - side / 2, box.y + box.height / 2),
  );

  if (!thumbCanvas) {
    thumbCanvas = document.createElement("canvas");
    thumbCanvas.width = THUMB_SIZE;
    thumbCanvas.height = THUMB_SIZE;
    thumbContext = thumbCanvas.getContext("2d");
  }
  if (!thumbCanvas || !thumbContext) return null;

  const context = thumbContext;
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = "#E9ECE7";
  context.fillRect(0, 0, THUMB_SIZE, THUMB_SIZE);
  if (mirrored) {
    context.translate(THUMB_SIZE, 0);
    context.scale(-1, 1);
  }
  context.drawImage(
    source,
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

/** Decode a user-selected image file into an HTMLImageElement. */
export async function imageFromFile(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    return image;
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}
