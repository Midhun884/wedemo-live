"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FaceDetector,
  FilesetResolver,
  ObjectDetector,
  type Detection,
} from "@mediapipe/tasks-vision";

import { drawScene, formatLabel, type SceneSnapshot } from "@/lib/detection";
import {
  getFeature,
  kindForFeature,
  type DetectionKind,
  type FeatureId,
} from "@/lib/features";

const MP_VERSION = "1.5.0";
const MP_WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
const MP_MODELS = "https://storage.googleapis.com/mediapipe-models";
const OBJECT_MODEL_URL = `${MP_MODELS}/object_detector/efficientdet_lite0/float16/latest/efficientdet_lite0.tflite`;
const FACE_MODEL_URL = `${MP_MODELS}/face_detector/blaze_face_short_range/float16/latest/blaze_face_short_range.tflite`;

const LIVE_FRAME_INTERVAL_MS = 1000 / 30;
const STATS_INTERVAL_MS = 380;
const MAX_CANVAS_DPR = 2;
const CAMERA_WAITING_HINT_MS = 4000;
const EVENT_COOLDOWN_MS = 12000;

export type CameraMode = "requesting" | "live" | "error";
export type ModelStatus = "loading" | "ready" | "error";
export type EventTone = "green" | "amber";

export interface DetectionLabel {
  label: string;
  count: number;
}

export interface DemoStats {
  feature: FeatureId | null;
  count: number;
  labels: DetectionLabel[];
  peopleCount: number;
  latency: number;
  fps: number;
  avgConfidence: number;
  high: number;
  medium: number;
  low: number;
}

export interface DemoEvent {
  id: number;
  tone: EventTone;
  text: string;
  time: string;
}

const EMPTY_STATS: DemoStats = {
  feature: null,
  count: 0,
  labels: [],
  peopleCount: 0,
  latency: 0,
  fps: 0,
  avgConfidence: 0,
  high: 0,
  medium: 0,
  low: 0,
};

export function formatClock(date: Date): string {
  return date.toTimeString().slice(0, 8);
}

function buildStats(
  feature: FeatureId,
  detections: Detection[],
  latency: number,
  fps: number,
): DemoStats {
  const count = detections.length;
  const scores = detections.map((detection) => detection.categories[0]?.score ?? 0);
  const avgConfidence =
    count > 0 ? scores.reduce((sum, score) => sum + score, 0) / count : 0;

  let high = 0;
  let medium = 0;
  let low = 0;
  for (const score of scores) {
    if (score >= 0.65) high += 1;
    else if (score >= 0.5) medium += 1;
    else low += 1;
  }

  let labels: DetectionLabel[] = [];
  if (feature === "live") {
    const counts = new Map<string, number>();
    for (const detection of detections) {
      const label = detection.categories[0]?.categoryName;
      if (!label) continue;
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    labels = [...counts.entries()]
      .map(([label, labelCount]) => ({ label, count: labelCount }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }

  const peopleCount =
    labels.find((item) => item.label === "person")?.count ?? 0;

  return {
    feature,
    count,
    labels,
    peopleCount,
    latency,
    fps,
    avgConfidence,
    high,
    medium,
    low,
  };
}

export function cameraErrorMessage(error: unknown): string {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    switch (error.name) {
      case "NotAllowedError":
      case "PermissionDeniedError":
      case "SecurityError":
        return "Camera permission was blocked. Allow camera access from the icon in your browser’s address bar, then try again.";
      case "NotFoundError":
      case "DevicesNotFoundError":
        return "No camera was found on this device. Connect a webcam and try again.";
      case "NotReadableError":
      case "TrackStartError":
        return "Your camera is busy in another app. Close that app and try again.";
      case "OverconstrainedError":
        return "This camera could not match the requested video settings. Try again or choose another webcam.";
      default:
        return "The camera couldn’t be started. Check your browser permissions and try again.";
    }
  }
  return "The camera couldn’t be started. Check your browser permissions and try again.";
}

type Delegate = "GPU" | "CPU";

async function createWithFallback<T>(
  create: (delegate: Delegate) => Promise<T>,
): Promise<T> {
  try {
    return await create("GPU");
  } catch (gpuError) {
    console.warn(
      "MediaPipe GPU delegate was unavailable; retrying with the CPU delegate.",
      gpuError,
    );
    return create("CPU");
  }
}

export interface VisionDemoController {
  activeFeature: FeatureId;
  selectFeature: (feature: FeatureId) => void;

  stageRef: React.RefObject<HTMLDivElement | null>;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;

  cameraMode: CameraMode;
  cameraError: string | null;
  cameraWaitingLong: boolean;
  mirrorCamera: boolean;
  setMirrorCamera: (value: boolean) => void;
  paused: boolean;
  togglePaused: () => void;

  modelStatus: Record<FeatureId, ModelStatus>;
  stats: DemoStats;
  events: DemoEvent[];

  enableCamera: () => void;
  retryModels: () => void;
}

export function useVisionDemo(): VisionDemoController {
  const [activeFeature, setActiveFeature] = useState<FeatureId>("live");
  const [cameraMode, setCameraMode] = useState<CameraMode>("requesting");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraWaitingLong, setCameraWaitingLong] = useState(false);
  const [mirrorCameraState, setMirrorCameraState] = useState(true);
  const [pausedState, setPausedState] = useState(false);
  const [modelStatus, setModelStatus] = useState<Record<FeatureId, ModelStatus>>({
    live: "loading",
    face: "loading",
  });
  const [modelAttempt, setModelAttempt] = useState(0);
  const [stats, setStats] = useState<DemoStats>(EMPTY_STATS);
  const [events, setEvents] = useState<DemoEvent[]>([]);

  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const activeFeatureRef = useRef<FeatureId>("live");
  const cameraModeRef = useRef<CameraMode>("requesting");
  const mirrorCameraRef = useRef(true);
  const pausedRef = useRef(false);
  const fpsResetRef = useRef(false);

  const streamRef = useRef<MediaStream | null>(null);
  const cameraAttemptRef = useRef(0);
  const cameraPromptTimerRef = useRef<number | null>(null);

  const objectDetectorRef = useRef<ObjectDetector | null>(null);
  const faceDetectorRef = useRef<FaceDetector | null>(null);

  const canvasSizeRef = useRef({ width: 0, height: 0 });
  const lastSceneRef = useRef<SceneSnapshot | null>(null);
  const paintRef = useRef<() => void>(() => undefined);
  const statsFeatureRef = useRef<FeatureId | null>(null);
  const eventIdRef = useRef(0);
  const eventCooldownRef = useRef<Map<string, number>>(new Map());

  const pushEvents = useCallback(
    (items: Array<{ tone: EventTone; text: string }>) => {
      if (items.length === 0) return;
      const time = formatClock(new Date());
      setEvents((previous) => {
        const incoming: DemoEvent[] = items.map((item) => {
          eventIdRef.current += 1;
          return {
            id: eventIdRef.current,
            tone: item.tone,
            text: item.text,
            time,
          };
        });
        return [...incoming, ...previous].slice(0, 8);
      });
    },
    [],
  );

  const stopStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      streamRef.current = null;
    }
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
    }
  }, []);

  const clearPromptTimer = useCallback(() => {
    if (cameraPromptTimerRef.current !== null) {
      window.clearTimeout(cameraPromptTimerRef.current);
      cameraPromptTimerRef.current = null;
    }
  }, []);

  const clearVisualOutput = useCallback(() => {
    lastSceneRef.current = null;
    statsFeatureRef.current = null;
    paintRef.current();
    setStats(EMPTY_STATS);
  }, []);

  const enableCamera = useCallback(() => {
    const attempt = ++cameraAttemptRef.current;

    async function start() {
      // Yield once so the initial camera boot (started from an effect) never
      // performs a synchronous state update before the first paint.
      await Promise.resolve();
      if (attempt !== cameraAttemptRef.current) return;

      stopStream();
      clearPromptTimer();
      clearVisualOutput();
      pausedRef.current = false;
      setPausedState(false);
      cameraModeRef.current = "requesting";
      setCameraMode("requesting");
      setCameraError(null);
      setCameraWaitingLong(false);

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        cameraModeRef.current = "error";
        setCameraError(
          "Camera access isn’t available in this browser. Open this page over HTTPS in a recent browser and try again.",
        );
        setCameraMode("error");
        return;
      }

      cameraPromptTimerRef.current = window.setTimeout(() => {
        cameraPromptTimerRef.current = null;
        if (attempt !== cameraAttemptRef.current) return;
        if (cameraModeRef.current === "requesting") {
          setCameraWaitingLong(true);
        }
      }, CAMERA_WAITING_HINT_MS);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "user" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });

        if (attempt !== cameraAttemptRef.current) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }

        const video = videoRef.current;
        if (!video) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }

        streamRef.current = stream;
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          // The stream can still render as soon as the browser allows playback.
        }

        if (attempt !== cameraAttemptRef.current) return;

        clearPromptTimer();
        setCameraWaitingLong(false);
        cameraModeRef.current = "live";
        setCameraMode("live");
        setCameraError(null);
        eventCooldownRef.current.clear();
        pushEvents([{ tone: "green", text: "Live feed started" }]);
      } catch (error) {
        if (attempt !== cameraAttemptRef.current) return;
        clearPromptTimer();
        setCameraWaitingLong(false);
        pausedRef.current = false;
        setPausedState(false);
        cameraModeRef.current = "error";
        setCameraError(cameraErrorMessage(error));
        setCameraMode("error");
      }
    }

    void start();
  }, [clearPromptTimer, clearVisualOutput, pushEvents, stopStream]);

  const togglePaused = useCallback(() => {
    if (cameraModeRef.current !== "live") return;
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPausedState(next);

    const video = videoRef.current;
    if (video) {
      if (next) {
        video.pause();
      } else {
        fpsResetRef.current = true;
        void video.play().catch(() => undefined);
      }
    }

    pushEvents([
      { tone: next ? "amber" : "green", text: next ? "Feed paused" : "Feed resumed" },
    ]);
  }, [pushEvents]);

  const setMirrorCamera = useCallback((value: boolean) => {
    mirrorCameraRef.current = value;
    setMirrorCameraState(value);
    if (lastSceneRef.current) {
      lastSceneRef.current = { ...lastSceneRef.current, mirrored: value };
      paintRef.current();
    }
  }, []);

  const selectFeature = useCallback(
    (feature: FeatureId) => {
      if (activeFeatureRef.current === feature) return;

      // The webcam stream is shared by every capability, so switching features
      // only clears the overlay and swaps the model. getUserMedia is not called
      // again and the live feed keeps running.
      activeFeatureRef.current = feature;
      statsFeatureRef.current = null;
      lastSceneRef.current = null;
      paintRef.current();
      setActiveFeature(feature);
      setStats(EMPTY_STATS);
      pushEvents([
        { tone: "amber", text: `${getFeature(feature).detectionLabel} enabled` },
      ]);
    },
    [pushEvents],
  );

  const retryModels = useCallback(() => {
    setModelStatus({ live: "loading", face: "loading" });
    setStats(EMPTY_STATS);
    statsFeatureRef.current = null;
    pushEvents([{ tone: "amber", text: "Reloading vision models" }]);
    setModelAttempt((attempt) => attempt + 1);
  }, [pushEvents]);

  // Camera boot + teardown. This is the only place getUserMedia is requested.
  useEffect(() => {
    enableCamera();
    return () => {
      cameraAttemptRef.current += 1;
      clearPromptTimer();
      stopStream();
    };
  }, [clearPromptTimer, enableCamera, stopStream]);

  // Shared on-device models: the JavaScript runtime is bundled, while the WASM
  // runtime and model weights are loaded from public CDNs.
  useEffect(() => {
    let cancelled = false;
    const created: Array<{ close: () => void }> = [];

    async function bootModels() {
      let vision;
      try {
        vision = await FilesetResolver.forVisionTasks(MP_WASM_URL);
      } catch (error) {
        console.error("Failed to initialise MediaPipe Vision.", error);
        if (!cancelled) {
          setModelStatus({ live: "error", face: "error" });
        }
        return;
      }

      if (cancelled) return;
      let loadedAny = false;

      // Object detection powers Live Feed, so load it first.
      try {
        const objectDetector = await createWithFallback((delegate) =>
          ObjectDetector.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: OBJECT_MODEL_URL,
              delegate,
            },
            runningMode: "VIDEO",
            scoreThreshold: 0.4,
            maxResults: 12,
          }),
        );

        if (cancelled) {
          objectDetector.close();
          return;
        }

        created.push(objectDetector);
        objectDetectorRef.current = objectDetector;
        loadedAny = true;
        setModelStatus((current) => ({ ...current, live: "ready" }));
      } catch (error) {
        console.error("Failed to load the object detection model.", error);
        if (!cancelled) {
          setModelStatus((current) => ({ ...current, live: "error" }));
        }
      }

      if (cancelled) return;

      // BlazeFace is small, so preload it for an instant switch later.
      try {
        const faceDetector = await createWithFallback((delegate) =>
          FaceDetector.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: FACE_MODEL_URL,
              delegate,
            },
            runningMode: "VIDEO",
            minDetectionConfidence: 0.5,
          }),
        );

        if (cancelled) {
          faceDetector.close();
          return;
        }

        created.push(faceDetector);
        faceDetectorRef.current = faceDetector;
        loadedAny = true;
        setModelStatus((current) => ({ ...current, face: "ready" }));
      } catch (error) {
        console.error("Failed to load the face detection model.", error);
        if (!cancelled) {
          setModelStatus((current) => ({ ...current, face: "error" }));
        }
      }

      if (loadedAny && !cancelled) {
        pushEvents([{ tone: "green", text: "Vision models loaded" }]);
      }
    }

    void bootModels();

    return () => {
      cancelled = true;
      for (const instance of created) {
        try {
          instance.close();
        } catch {
          // The detector may already have been released during teardown.
        }
      }
      objectDetectorRef.current = null;
      faceDetectorRef.current = null;
    };
  }, [modelAttempt, pushEvents]);

  // Canvas sizing, crisp DPR rendering and repaint on layout changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    const host = stageRef.current;
    if (!canvas || !host) return;

    let active = true;

    paintRef.current = () => {
      const size = canvasSizeRef.current;
      if (size.width <= 0 || size.height <= 0) return;
      const context = canvas.getContext("2d");
      if (!context) return;
      drawScene(context, size.width, size.height, lastSceneRef.current);
    };

    const resize = () => {
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, MAX_CANVAS_DPR);
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);

      const context = canvas.getContext("2d");
      if (context) context.setTransform(dpr, 0, 0, dpr, 0, 0);

      canvasSizeRef.current = { width, height };
      paintRef.current();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    // Canvas labels use the webfont, so redraw once it has finished loading.
    if (typeof document !== "undefined" && document.fonts) {
      void document.fonts.ready.then(() => {
        if (active) paintRef.current();
      });
    }

    return () => {
      active = false;
      observer.disconnect();
    };
  }, []);

  // One requestAnimationFrame loop analyses live webcam frames for whichever
  // capability is active. Work is capped at roughly 30 inferences per second.
  useEffect(() => {
    let animationFrame = 0;
    let cancelled = false;
    let lastProcessedAt = 0;
    let lastTimestamp = 0;
    let lastStatsAt = 0;
    let framesInWindow = 0;
    let windowStart = performance.now();
    let currentFps = 0;
    let lastErrorLogAt = 0;

    const tick = (now: number) => {
      if (cancelled) return;
      animationFrame = requestAnimationFrame(tick);

      if (cameraModeRef.current !== "live" || pausedRef.current) return;
      if (now - lastProcessedAt < LIVE_FRAME_INTERVAL_MS) return;

      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;

      const feature = activeFeatureRef.current;
      const kind: DetectionKind = kindForFeature(feature);
      const detector =
        kind === "face" ? faceDetectorRef.current : objectDetectorRef.current;
      if (!detector) return;

      if (fpsResetRef.current) {
        fpsResetRef.current = false;
        framesInWindow = 0;
        windowStart = now;
        currentFps = 0;
      }

      lastProcessedAt = now;
      lastTimestamp = Math.max(now, lastTimestamp + 1);

      const startedAt = performance.now();
      let detections: Detection[];
      try {
        const result = detector.detectForVideo(video, lastTimestamp);
        detections = result.detections;
      } catch (error) {
        if (now - lastErrorLogAt > 4000) {
          lastErrorLogAt = now;
          console.error("Vision inference failed for a frame.", error);
        }
        return;
      }
      const latency = performance.now() - startedAt;

      lastSceneRef.current = {
        feature: kind,
        detections,
        sourceWidth: video.videoWidth,
        sourceHeight: video.videoHeight,
        mirrored: mirrorCameraRef.current,
      };
      paintRef.current();

      framesInWindow += 1;
      const elapsed = now - windowStart;
      if (elapsed >= 500) {
        currentFps = Math.round((framesInWindow * 1000) / elapsed);
        framesInWindow = 0;
        windowStart = now;
      }

      const featureChanged = statsFeatureRef.current !== feature;
      if (featureChanged || now - lastStatsAt >= STATS_INTERVAL_MS) {
        lastStatsAt = now;
        statsFeatureRef.current = feature;
        const nextStats = buildStats(feature, detections, latency, currentFps);
        setStats(nextStats);

        // Log a small, readable stream of events from what is actually on screen.
        const cooldowns = eventCooldownRef.current;
        const fresh: Array<{ tone: EventTone; text: string }> = [];
        if (kind === "object") {
          for (const item of nextStats.labels.slice(0, 2)) {
            const key = `object:${item.label}`;
            const lastSeen = cooldowns.get(key);
            if (lastSeen === undefined || now - lastSeen > EVENT_COOLDOWN_MS) {
              cooldowns.set(key, now);
              fresh.push({
                tone: "green",
                text: `${formatLabel(item.label)} detected${item.count > 1 ? ` ×${item.count}` : ""}`,
              });
            }
          }
        } else if (detections.length > 0) {
          const limit = Math.min(detections.length, 2);
          for (let index = 0; index < limit; index += 1) {
            const key = `face:${index}`;
            const lastSeen = cooldowns.get(key);
            if (lastSeen === undefined || now - lastSeen > EVENT_COOLDOWN_MS) {
              cooldowns.set(key, now);
              fresh.push({
                tone: "green",
                text: index === 0 ? "Face detected" : "Additional face detected",
              });
            }
          }
        }
        if (fresh.length > 0) pushEvents(fresh);
      }
    };

    animationFrame = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(animationFrame);
    };
  }, [pushEvents]);

  return {
    activeFeature,
    selectFeature,
    stageRef,
    videoRef,
    canvasRef,
    cameraMode,
    cameraError,
    cameraWaitingLong,
    mirrorCamera: mirrorCameraState,
    setMirrorCamera,
    paused: pausedState,
    togglePaused,
    modelStatus,
    stats,
    events,
    enableCamera,
    retryModels,
  };
}
