/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

import type { Detection } from "@mediapipe/tasks-vision";

/**
 * Head detection with the tinylens/head-detector-small int8 ONNX model
 * (D-FINE nano, Apache-2.0), run locally in the browser with ONNX Runtime Web.
 *
 * - Input: RGB in [0, 1], resized to 640x640 without keeping the aspect ratio.
 * - Outputs: scores (1, 300, 1) sigmoid probabilities and boxes (1, 300, 4)
 *   as centre x, centre y, width, height relative to the frame.
 */
export const HEAD_MODEL_URL =
  "https://huggingface.co/tinylens/head-detector-small/resolve/main/onnx/model_quantized.onnx";

const ORT_VERSION = "1.31.1";
const ORT_SCRIPT_URL = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/ort.min.js`;
const ORT_WASM_PATH = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;

const INPUT_SIZE = 640;
const SCORE_THRESHOLD = 0.4;
const MAX_HEADS = 24;

interface OrtTensorLike {
  data: Float32Array;
}

interface OrtSessionLike {
  inputNames: readonly string[];
  outputNames: readonly string[];
  run(
    feeds: Record<string, OrtTensorLike>,
  ): Promise<Record<string, OrtTensorLike>>;
}

interface OrtNamespace {
  env: {
    wasm: {
      wasmPaths?: string;
      numThreads?: number;
      proxy?: boolean;
    };
  };
  Tensor: new (
    type: "float32",
    data: Float32Array,
    dims: readonly number[],
  ) => OrtTensorLike;
  InferenceSession: {
    create(
      model: string,
      options?: Record<string, unknown>,
    ): Promise<OrtSessionLike>;
  };
}

declare global {
  interface Window {
    ort?: OrtNamespace;
  }
}

export interface HeadSession {
  /** Run head detection on the current video frame; boxes are in video pixels. */
  detect(video: HTMLVideoElement): Promise<Detection[]>;
}

let ortPromise: Promise<OrtNamespace> | null = null;

function configureOrt(ort: OrtNamespace): OrtNamespace {
  try {
    ort.env.wasm.wasmPaths = ORT_WASM_PATH;
    // Single-threaded WASM needs no SharedArrayBuffer or cross-origin workers,
    // so it works on plain static hosting such as GitHub Pages.
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
  } catch {
    // Older runtime builds may not expose every flag.
  }
  return ort;
}

function loadOrt(): Promise<OrtNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("ONNX Runtime needs a browser."));
  }
  if (window.ort) return Promise.resolve(configureOrt(window.ort));

  if (!ortPromise) {
    ortPromise = new Promise<OrtNamespace>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = ORT_SCRIPT_URL;
      script.async = true;
      script.dataset.ort = "onnxruntime-web";
      script.addEventListener(
        "load",
        () => {
          if (window.ort) {
            resolve(configureOrt(window.ort));
          } else {
            ortPromise = null;
            reject(new Error("ONNX Runtime did not initialise."));
          }
        },
        { once: true },
      );
      script.addEventListener(
        "error",
        () => {
          ortPromise = null;
          reject(new Error("Could not load ONNX Runtime."));
        },
        { once: true },
      );
      document.head.appendChild(script);
    });
  }
  return ortPromise;
}

export async function createHeadSession(): Promise<HeadSession> {
  const ort = await loadOrt();
  const session = await ort.InferenceSession.create(HEAD_MODEL_URL, {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  });

  const inputName = session.inputNames[0] ?? "pixel_values";
  const scoreName = session.outputNames.includes("scores")
    ? "scores"
    : session.outputNames[0];
  const boxName = session.outputNames.includes("boxes")
    ? "boxes"
    : session.outputNames[1];

  let canvas: HTMLCanvasElement | null = null;
  let context: CanvasRenderingContext2D | null = null;
  let input: Float32Array | null = null;

  return {
    async detect(video: HTMLVideoElement): Promise<Detection[]> {
      if (
        video.readyState < 2 ||
        video.videoWidth <= 0 ||
        video.videoHeight <= 0
      ) {
        return [];
      }

      if (!canvas) {
        canvas = document.createElement("canvas");
        canvas.width = INPUT_SIZE;
        canvas.height = INPUT_SIZE;
        context = canvas.getContext("2d", { willReadFrequently: true });
      }
      if (!context) return [];

      // Squash the frame into the square model input, then lay it out as RGB
      // planar float data in [0, 1].
      context.drawImage(video, 0, 0, INPUT_SIZE, INPUT_SIZE);
      const pixels = context.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE).data;
      const plane = INPUT_SIZE * INPUT_SIZE;
      if (!input) input = new Float32Array(plane * 3);
      for (let index = 0, pixel = 0; index < pixels.length; index += 4, pixel += 1) {
        input[pixel] = pixels[index] / 255;
        input[plane + pixel] = pixels[index + 1] / 255;
        input[plane * 2 + pixel] = pixels[index + 2] / 255;
      }

      const tensor = new ort.Tensor("float32", input, [
        1,
        3,
        INPUT_SIZE,
        INPUT_SIZE,
      ]);
      const outputs = await session.run({ [inputName]: tensor });
      const scoreData = outputs[scoreName]?.data;
      const boxData = outputs[boxName]?.data;
      if (!scoreData || !boxData) return [];

      const videoWidth = video.videoWidth;
      const videoHeight = video.videoHeight;
      const total = Math.min(scoreData.length, Math.floor(boxData.length / 4));
      const scored: Array<{ score: number; detection: Detection }> = [];

      for (let index = 0; index < total; index += 1) {
        const score = scoreData[index];
        if (!(score >= SCORE_THRESHOLD)) continue;
        const cx = boxData[index * 4];
        const cy = boxData[index * 4 + 1];
        const width = boxData[index * 4 + 2];
        const height = boxData[index * 4 + 3];
        if (
          !Number.isFinite(cx + cy + width + height) ||
          width <= 0 ||
          height <= 0
        ) {
          continue;
        }
        const boxWidth = width * videoWidth;
        const boxHeight = height * videoHeight;
        if (boxWidth < 3 || boxHeight < 3) continue;

        const detection = {
          boundingBox: {
            originX: (cx - width / 2) * videoWidth,
            originY: (cy - height / 2) * videoHeight,
            width: boxWidth,
            height: boxHeight,
            angle: 0,
          },
          categories: [
            {
              index: 0,
              score,
              categoryName: "head",
              displayName: "Head",
            },
          ],
          keypoints: [],
        } as unknown as Detection;

        scored.push({ score, detection });
      }

      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, MAX_HEADS).map((item) => item.detection);
    },
  };
}
