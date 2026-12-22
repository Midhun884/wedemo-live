"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FaceDetector,
  FilesetResolver,
  ObjectDetector,
  type Detection,
} from "@mediapipe/tasks-vision";

import {
  detectionCenterInDisplay,
  detectionRectInDisplay,
  drawScene,
  formatLabel,
  type RoiOverlay,
  type RoiRect,
  type SceneSnapshot,
  type SeatOverlay,
  type WaitOverlay,
} from "@/lib/detection";
import {
  captureFaceSignature,
  computeFaceDescriptor,
  cosineSimilarity,
} from "@/lib/faceSignature";
import {
  ALL_CLASS_LABELS,
  kindForFeature,
  modeEventText,
  type ActiveMode,
  type DetectionKind,
  type FaceMode,
  type FeatureId,
  type ModelId,
  type ObjectMode,
  type RoiModel,
} from "@/lib/features";
import {
  HEALTH_HEIGHT,
  HEALTH_WIDTH,
  analyzeHealthPixels,
  compareHealthFrames,
  type HealthFrame,
  type HealthRawStatus,
} from "@/lib/health";
import {
  addPersonCentroidHeat,
  createHeatGrid,
  decayHeat,
  paintHeatmapOverlay,
} from "@/lib/heatmap";
import { createHeadSession, type HeadSession } from "@/lib/headDetector";
import { formatSeconds, type SeatRuleMode } from "@/lib/seat";
import {
  BotSortTracker,
  formatTrackId,
  type TrackedDetection,
} from "@/lib/tracker";
import { capturePersonThumbnail, formatWaitClock } from "@/lib/waiting";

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

const MAX_ROIS = 8;
const MIN_ROI_SIZE = 0.03;
const MAX_SEATS = 6;
const MIN_SEAT_SECONDS = 1;
const MAX_SEAT_SECONDS = 600;
/** Brief detection dropouts keep the same person seated and keep their timer. */
const SEAT_OCCUPANT_GRACE_SECONDS = 0.8;
/** Brief detection dropouts keep a person's wait timer running. */
const WAIT_GRACE_MS = 900;

const HEALTH_INTERVAL_MS = 250;
const HEALTH_ALERT_SUSTAIN = 3;
const HEALTH_RECOVER_SAMPLES = 2;

const REGISTERED_PEOPLE_KEY = "jezt-registered-people-v1";
const FACE_RECOGNITION_INTERVAL_MS = 160;
const FACE_MATCH_HITS_REQUIRED = 3;
const FACE_MATCH_THRESHOLD = 0.72;

export type CameraMode = "requesting" | "live" | "error";
export type ModelStatus = "loading" | "ready" | "error";
export type EventTone = "green" | "amber" | "red";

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
}

export interface DemoEvent {
  id: number;
  tone: EventTone;
  text: string;
  time: string;
}

export interface StreamInfo {
  width: number;
  height: number;
}

export interface RegisteredPerson {
  id: string;
  name: string;
  descriptor: number[];
  thumbnail: string;
}

export interface PendingFaceRegistration {
  id: number;
  descriptor: number[];
  thumbnail: string;
}

export interface LatestFace {
  trackId: number;
  detection: TrackedDetection;
  rect: { x: number; y: number; w: number; h: number };
}

export interface SeatStatus {
  id: number;
  occupied: boolean;
  trackId: number | null;
  elapsed: number;
  emptyElapsed: number;
  alert: boolean;
  alertMessage: string | null;
}

interface SeatRuntime {
  occupantTrackId: number | null;
  occupantElapsed: number;
  emptyElapsed: number;
  missingSeconds: number;
  alertFired: boolean;
  alertMessage: string | null;
}

function emptySeatRuntime(): SeatRuntime {
  return {
    occupantTrackId: null,
    occupantElapsed: 0,
    emptyElapsed: 0,
    missingSeconds: 0,
    alertFired: false,
    alertMessage: null,
  };
}

export interface WaiterInfo {
  trackId: number;
  elapsed: number;
  snapshot: string | null;
}

interface WaitRuntime {
  trackId: number;
  elapsed: number;
  lastSeenMs: number;
  snapshot: string | null;
}

interface HeadResult {
  seq: number;
  feature: FeatureId;
  detections: Detection[];
  latency: number;
}

/** Features whose detections come from the ONNX head detector. */
function usesHeadDetector(feature: FeatureId): boolean {
  return feature === "waiting" || feature === "headcount";
}

export type HealthStatus = "calibrating" | HealthRawStatus;

export interface HealthState {
  status: HealthStatus;
  edgeCount: number;
  baselineEdges: number;
  brightness: number;
  difference: number;
  hasBaseline: boolean;
}

const EMPTY_STATS: DemoStats = {
  feature: null,
  count: 0,
  labels: [],
  peopleCount: 0,
  latency: 0,
  fps: 0,
};

const EMPTY_HEALTH: HealthState = {
  status: "calibrating",
  edgeCount: 0,
  baselineEdges: 0,
  brightness: 0,
  difference: 0,
  hasBaseline: false,
};

export function formatClock(date: Date): string {
  return date.toTimeString().slice(0, 8);
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function buildStats(
  feature: FeatureId,
  kind: DetectionKind,
  detections: Detection[],
  latency: number,
  fps: number,
): DemoStats {
  const count = detections.length;

  let labels: DetectionLabel[] = [];
  if (kind === "object") {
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

  objectMode: ObjectMode;
  setObjectMode: (mode: ObjectMode) => void;
  faceMode: FaceMode;
  setFaceMode: (mode: FaceMode) => void;

  enabledClasses: string[];
  toggleClass: (label: string) => void;

  roiModel: RoiModel;
  setRoiModel: (model: RoiModel) => void;
  rois: RoiRect[];
  roiDrawing: boolean;
  toggleRoiDrawing: () => void;
  clearRois: () => void;
  removeRoi: (id: number) => void;
  beginRoiDraft: (x: number, y: number) => void;
  updateRoiDraft: (x: number, y: number) => void;
  endRoiDraft: () => void;
  cancelRoiDraft: () => void;

  health: HealthState;
  resetHealthBaseline: () => void;
  resetHeatmap: () => void;

  registeredPeople: RegisteredPerson[];
  faceEnrolling: boolean;
  pendingRegistration: PendingFaceRegistration | null;
  startFaceEnrollment: () => void;
  cancelFaceEnrollment: () => void;
  captureFaceAt: (nx: number, ny: number) => void;
  savePendingPerson: (name: string) => void;
  cancelPendingRegistration: () => void;
  removeRegisteredPerson: (id: string) => void;

  seatMode: SeatRuleMode;
  setSeatMode: (mode: SeatRuleMode) => void;
  seatSeconds: number;
  setSeatSeconds: (seconds: number) => void;
  seats: RoiRect[];
  seatStatuses: SeatStatus[];
  seatDrawing: boolean;
  toggleSeatDrawing: () => void;
  clearSeats: () => void;
  removeSeat: (id: number) => void;
  beginSeatDraft: (x: number, y: number) => void;
  updateSeatDraft: (x: number, y: number) => void;
  endSeatDraft: () => void;
  cancelSeatDraft: () => void;

  waiters: WaiterInfo[];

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

  modelStatus: Record<ModelId, ModelStatus>;
  stats: DemoStats;
  events: DemoEvent[];
  streamInfo: StreamInfo | null;

  enableCamera: () => void;
  retryModels: () => void;
}

export function useVisionDemo(): VisionDemoController {
  const [activeFeature, setActiveFeature] = useState<FeatureId>("live");
  const [objectMode, setObjectModeState] = useState<ObjectMode>("detect");
  const [faceMode, setFaceModeState] = useState<FaceMode>("detect");
  const [roiModel, setRoiModelState] = useState<RoiModel>("object");
  const [rois, setRois] = useState<RoiRect[]>([]);
  const [roiDrawing, setRoiDrawingState] = useState(true);
  const [health, setHealth] = useState<HealthState>(EMPTY_HEALTH);
  const [enabledClasses, setEnabledClasses] = useState<string[]>([
    ...ALL_CLASS_LABELS,
  ]);
  const [registeredPeople, setRegisteredPeople] = useState<RegisteredPerson[]>(
    [],
  );
  const [faceEnrolling, setFaceEnrollingState] = useState(false);
  const [pendingRegistration, setPendingRegistration] =
    useState<PendingFaceRegistration | null>(null);

  const [seatMode, setSeatModeState] = useState<SeatRuleMode>("empty");
  const [seatSeconds, setSeatSecondsState] = useState(10);
  const [seats, setSeats] = useState<RoiRect[]>([]);
  const [seatStatuses, setSeatStatuses] = useState<SeatStatus[]>([]);
  const [seatDrawing, setSeatDrawingState] = useState(true);

  const [waiters, setWaiters] = useState<WaiterInfo[]>([]);

  const [cameraMode, setCameraMode] = useState<CameraMode>("requesting");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraWaitingLong, setCameraWaitingLong] = useState(false);
  const [mirrorCameraState, setMirrorCameraState] = useState(true);
  const [pausedState, setPausedState] = useState(false);
  const [modelStatus, setModelStatus] = useState<Record<ModelId, ModelStatus>>({
    object: "loading",
    face: "loading",
    head: "loading",
  });
  const [modelAttempt, setModelAttempt] = useState(0);
  const [stats, setStats] = useState<DemoStats>(EMPTY_STATS);
  const [events, setEvents] = useState<DemoEvent[]>([]);
  const [streamInfo, setStreamInfo] = useState<StreamInfo | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const activeFeatureRef = useRef<FeatureId>("live");
  const objectModeRef = useRef<ObjectMode>("detect");
  const faceModeRef = useRef<FaceMode>("detect");
  const roiModelRef = useRef<RoiModel>("object");
  const roisRef = useRef<RoiRect[]>([]);
  const roiDrawingRef = useRef(true);
  const roiDraftRef = useRef<RoiRect | null>(null);
  const roiDraftStartRef = useRef<{ x: number; y: number } | null>(null);
  const nextRoiIdRef = useRef(1);

  const healthRef = useRef<HealthState>(EMPTY_HEALTH);
  const healthBaselineRef = useRef<HealthFrame | null>(null);
  const healthPendingBaselineRef = useRef(false);
  const healthCandidateRef = useRef<{
    status: HealthRawStatus;
    count: number;
  } | null>(null);
  const healthEverCapturedRef = useRef(false);

  const enabledClassesRef = useRef<Set<string>>(new Set(ALL_CLASS_LABELS));
  const cameraModeRef = useRef<CameraMode>("requesting");
  const mirrorCameraRef = useRef(true);
  const pausedRef = useRef(false);
  const fpsResetRef = useRef(false);
  const streamInfoRef = useRef<StreamInfo | null>(null);
  const objectTrackerRef = useRef<BotSortTracker | null>(null);
  const faceTrackerRef = useRef<BotSortTracker | null>(null);

  const registeredPeopleRef = useRef<RegisteredPerson[]>([]);
  const faceEnrollingRef = useRef(false);
  const pendingRegIdRef = useRef(0);
  const personIdRef = useRef(0);
  const faceIdentityRef = useRef<Map<number, string>>(new Map());
  const faceMatchHitsRef = useRef<Map<string, number>>(new Map());
  const lastFaceEvalRef = useRef<Map<number, number>>(new Map());
  const latestFacesRef = useRef<LatestFace[]>([]);
  const heatGridRef = useRef<Float32Array>(createHeatGrid());
  const heatTimeRef = useRef(0);

  const seatModeRef = useRef<SeatRuleMode>("empty");
  const seatSecondsRef = useRef(10);
  const seatsRef = useRef<RoiRect[]>([]);
  const seatDrawingRef = useRef(true);
  const seatDraftRef = useRef<RoiRect | null>(null);
  const seatDraftStartRef = useRef<{ x: number; y: number } | null>(null);
  const nextSeatIdRef = useRef(1);
  const seatRuntimeRef = useRef<Map<number, SeatRuntime>>(new Map());
  const seatTimeRef = useRef(0);

  const waitRuntimeRef = useRef<Map<number, WaitRuntime>>(new Map());
  const waitTimeRef = useRef(0);

  const headSessionRef = useRef<HeadSession | null>(null);
  const headResultRef = useRef<HeadResult | null>(null);
  const headSeqRef = useRef(0);
  const headEpochRef = useRef(0);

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

  const clearFaceTracking = useCallback(() => {
    faceTrackerRef.current?.reset();
    faceIdentityRef.current.clear();
    faceMatchHitsRef.current.clear();
    lastFaceEvalRef.current.clear();
    latestFacesRef.current = [];
  }, []);

  const publishSeatStatuses = useCallback(() => {
    const runtimes = seatRuntimeRef.current;
    setSeatStatuses(
      seatsRef.current.map((seat) => {
        const runtime = runtimes.get(seat.id);
        return {
          id: seat.id,
          occupied: runtime?.occupantTrackId != null,
          trackId: runtime?.occupantTrackId ?? null,
          elapsed: runtime?.occupantElapsed ?? 0,
          emptyElapsed: runtime?.emptyElapsed ?? 0,
          alert: runtime?.alertFired ?? false,
          alertMessage: runtime?.alertMessage ?? null,
        };
      }),
    );
  }, []);

  const resetSeatRuntime = useCallback(() => {
    const runtimes = seatRuntimeRef.current;
    runtimes.clear();
    for (const seat of seatsRef.current) {
      runtimes.set(seat.id, emptySeatRuntime());
    }
    seatTimeRef.current = 0;
    publishSeatStatuses();
  }, [publishSeatStatuses]);

  const publishWaiters = useCallback(() => {
    setWaiters(
      [...waitRuntimeRef.current.values()]
        .sort((a, b) => a.trackId - b.trackId)
        .map((runtime) => ({
          trackId: runtime.trackId,
          elapsed: runtime.elapsed,
          snapshot: runtime.snapshot,
        })),
    );
  }, []);

  const resetWaiting = useCallback(() => {
    waitRuntimeRef.current.clear();
    waitTimeRef.current = 0;
    setWaiters([]);
  }, []);

  const resetVisualState = useCallback(() => {
    eventCooldownRef.current.clear();
    statsFeatureRef.current = null;
    lastSceneRef.current = null;
    fpsResetRef.current = true;
    objectTrackerRef.current?.reset();
    clearFaceTracking();
    heatGridRef.current.fill(0);
    heatTimeRef.current = 0;
    resetSeatRuntime();
    resetWaiting();
    headResultRef.current = null;
    headEpochRef.current += 1;
    paintRef.current();
    setStats(EMPTY_STATS);
  }, [clearFaceTracking, resetSeatRuntime, resetWaiting]);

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
    objectTrackerRef.current?.reset();
    clearFaceTracking();
    heatGridRef.current.fill(0);
    heatTimeRef.current = 0;
    resetSeatRuntime();
    resetWaiting();
    headResultRef.current = null;
    headEpochRef.current += 1;
    paintRef.current();
    setStats(EMPTY_STATS);
  }, [clearFaceTracking, resetSeatRuntime, resetWaiting]);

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
      streamInfoRef.current = null;
      setStreamInfo(null);
      healthBaselineRef.current = null;
      healthPendingBaselineRef.current = false;
      healthCandidateRef.current = null;
      healthEverCapturedRef.current = false;
      healthRef.current = EMPTY_HEALTH;
      setHealth(EMPTY_HEALTH);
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
        objectTrackerRef.current?.reset();
        clearFaceTracking();
        resetSeatRuntime();
        resetWaiting();
        void video.play().catch(() => undefined);
      }
    }

    pushEvents([
      { tone: next ? "amber" : "green", text: next ? "Feed paused" : "Feed resumed" },
    ]);
  }, [clearFaceTracking, pushEvents, resetSeatRuntime, resetWaiting]);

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
      // only resets the canvas and swaps the model. getUserMedia is not called
      // again and the live feed keeps running.
      activeFeatureRef.current = feature;
      resetVisualState();
      setActiveFeature(feature);

      if (feature === "roi") {
        roiDraftRef.current = null;
        roiDraftStartRef.current = null;
      }

      if (feature === "seat") {
        seatDraftRef.current = null;
        seatDraftStartRef.current = null;
      } else {
        seatDraftRef.current = null;
        seatDraftStartRef.current = null;
      }

      if (feature !== "face") {
        faceEnrollingRef.current = false;
        setFaceEnrollingState(false);
        setPendingRegistration(null);
      }

      if (feature === "health") {
        healthPendingBaselineRef.current = true;
        healthCandidateRef.current = null;
        healthRef.current = EMPTY_HEALTH;
        setHealth(EMPTY_HEALTH);
      }

      const text =
        feature === "live"
          ? "Live Feed enabled"
          : feature === "roi"
            ? "ROI Detection enabled"
            : feature === "health"
              ? "Camera Health enabled"
              : feature === "heatmap"
                ? "Heat Map enabled"
                : feature === "seat"
                  ? "Seat Occupancy enabled"
                  : feature === "waiting"
                    ? "Person Waiting enabled"
                    : feature === "headcount"
                      ? "Head Count enabled"
                      : feature === "face"
                      ? "Face Detection enabled"
                      : "Object Detection enabled";
      pushEvents([{ tone: "amber", text }]);
    },
    [pushEvents, resetVisualState],
  );

  const setObjectMode = useCallback(
    (mode: ObjectMode) => {
      if (objectModeRef.current === mode) return;
      objectModeRef.current = mode;
      setObjectModeState(mode);
      if (activeFeatureRef.current === "object") {
        resetVisualState();
        pushEvents([{ tone: "amber", text: modeEventText("object", mode) }]);
      }
    },
    [pushEvents, resetVisualState],
  );

  const setFaceMode = useCallback(
    (mode: FaceMode) => {
      if (faceModeRef.current === mode) return;
      faceModeRef.current = mode;
      setFaceModeState(mode);
      if (activeFeatureRef.current === "face") {
        resetVisualState();
        pushEvents([{ tone: "amber", text: modeEventText("face", mode) }]);
      }
    },
    [pushEvents, resetVisualState],
  );

  const setRoiModel = useCallback(
    (model: RoiModel) => {
      if (roiModelRef.current === model) return;
      roiModelRef.current = model;
      setRoiModelState(model);
      if (activeFeatureRef.current === "roi") {
        resetVisualState();
        pushEvents([
          {
            tone: "amber",
            text: `ROI model: ${model === "face" ? "Face Detection" : "Object Detection"}`,
          },
        ]);
      }
    },
    [pushEvents, resetVisualState],
  );

  const toggleRoiDrawing = useCallback(() => {
    const next = !roiDrawingRef.current;
    roiDrawingRef.current = next;
    setRoiDrawingState(next);
    if (!next) {
      roiDraftRef.current = null;
      roiDraftStartRef.current = null;
      paintRef.current();
    }
  }, []);

  const beginRoiDraft = useCallback((x: number, y: number) => {
    if (
      activeFeatureRef.current !== "roi" ||
      !roiDrawingRef.current ||
      cameraModeRef.current !== "live"
    ) {
      return;
    }
    const sx = clamp01(x);
    const sy = clamp01(y);
    roiDraftStartRef.current = { x: sx, y: sy };
    roiDraftRef.current = { id: 0, x: sx, y: sy, w: 0, h: 0 };
    paintRef.current();
  }, []);

  const updateRoiDraft = useCallback((x: number, y: number) => {
    const start = roiDraftStartRef.current;
    if (!start || !roiDraftRef.current) return;
    const cx = clamp01(x);
    const cy = clamp01(y);
    roiDraftRef.current = {
      id: 0,
      x: Math.min(start.x, cx),
      y: Math.min(start.y, cy),
      w: Math.abs(cx - start.x),
      h: Math.abs(cy - start.y),
    };
    paintRef.current();
  }, []);

  const endRoiDraft = useCallback(() => {
    const draft = roiDraftRef.current;
    if (!draft) return;
    roiDraftRef.current = null;
    roiDraftStartRef.current = null;

    if (draft.w < MIN_ROI_SIZE || draft.h < MIN_ROI_SIZE) {
      paintRef.current();
      return;
    }

    if (roisRef.current.length >= MAX_ROIS) {
      paintRef.current();
      pushEvents([{ tone: "amber", text: `Region limit reached (${MAX_ROIS})` }]);
      return;
    }

    const id = nextRoiIdRef.current;
    nextRoiIdRef.current += 1;
    const next = [
      ...roisRef.current,
      { id, x: draft.x, y: draft.y, w: draft.w, h: draft.h },
    ];
    roisRef.current = next;
    setRois(next);
    eventCooldownRef.current.clear();
    statsFeatureRef.current = null;
    paintRef.current();
    pushEvents([{ tone: "green", text: `ROI ${id} added` }]);
  }, [pushEvents]);

  const cancelRoiDraft = useCallback(() => {
    roiDraftRef.current = null;
    roiDraftStartRef.current = null;
    paintRef.current();
  }, []);

  const removeRoi = useCallback(
    (id: number) => {
      const next = roisRef.current.filter((roi) => roi.id !== id);
      if (next.length === roisRef.current.length) return;
      roisRef.current = next;
      setRois(next);
      eventCooldownRef.current.clear();
      statsFeatureRef.current = null;
      paintRef.current();
      pushEvents([{ tone: "amber", text: `ROI ${id} removed` }]);
    },
    [pushEvents],
  );

  const clearRois = useCallback(() => {
    if (roisRef.current.length === 0) return;
    roisRef.current = [];
    setRois([]);
    roiDraftRef.current = null;
    roiDraftStartRef.current = null;
    nextRoiIdRef.current = 1;
    objectTrackerRef.current?.reset();
    clearFaceTracking();
    eventCooldownRef.current.clear();
    statsFeatureRef.current = null;
    paintRef.current();
    setStats(EMPTY_STATS);
    pushEvents([{ tone: "amber", text: "All ROIs cleared" }]);
  }, [clearFaceTracking, pushEvents]);

  const toggleSeatDrawing = useCallback(() => {
    const next = !seatDrawingRef.current;
    seatDrawingRef.current = next;
    setSeatDrawingState(next);
    if (!next) {
      seatDraftRef.current = null;
      seatDraftStartRef.current = null;
      paintRef.current();
    }
  }, []);

  const beginSeatDraft = useCallback((x: number, y: number) => {
    if (
      activeFeatureRef.current !== "seat" ||
      !seatDrawingRef.current ||
      cameraModeRef.current !== "live"
    ) {
      return;
    }
    const sx = clamp01(x);
    const sy = clamp01(y);
    seatDraftStartRef.current = { x: sx, y: sy };
    seatDraftRef.current = { id: 0, x: sx, y: sy, w: 0, h: 0 };
    paintRef.current();
  }, []);

  const updateSeatDraft = useCallback((x: number, y: number) => {
    const start = seatDraftStartRef.current;
    if (!start || !seatDraftRef.current) return;
    const cx = clamp01(x);
    const cy = clamp01(y);
    seatDraftRef.current = {
      id: 0,
      x: Math.min(start.x, cx),
      y: Math.min(start.y, cy),
      w: Math.abs(cx - start.x),
      h: Math.abs(cy - start.y),
    };
    paintRef.current();
  }, []);

  const endSeatDraft = useCallback(() => {
    const draft = seatDraftRef.current;
    if (!draft) return;
    seatDraftRef.current = null;
    seatDraftStartRef.current = null;

    if (draft.w < MIN_ROI_SIZE || draft.h < MIN_ROI_SIZE) {
      paintRef.current();
      return;
    }

    if (seatsRef.current.length >= MAX_SEATS) {
      paintRef.current();
      pushEvents([{ tone: "amber", text: `Seat limit reached (${MAX_SEATS})` }]);
      return;
    }

    const id = nextSeatIdRef.current;
    nextSeatIdRef.current += 1;
    const next = [
      ...seatsRef.current,
      { id, x: draft.x, y: draft.y, w: draft.w, h: draft.h },
    ];
    seatsRef.current = next;
    setSeats(next);
    seatRuntimeRef.current.set(id, emptySeatRuntime());
    seatTimeRef.current = 0;
    publishSeatStatuses();
    paintRef.current();
    pushEvents([{ tone: "green", text: `Seat ${id} added` }]);
  }, [publishSeatStatuses, pushEvents]);

  const cancelSeatDraft = useCallback(() => {
    seatDraftRef.current = null;
    seatDraftStartRef.current = null;
    paintRef.current();
  }, []);

  const removeSeat = useCallback(
    (id: number) => {
      const existing = seatsRef.current;
      const next = existing.filter((seat) => seat.id !== id);
      if (next.length === existing.length) return;
      seatsRef.current = next;
      setSeats(next);
      seatRuntimeRef.current.delete(id);
      seatTimeRef.current = 0;
      publishSeatStatuses();
      paintRef.current();
      pushEvents([{ tone: "amber", text: `Seat ${id} removed` }]);
    },
    [publishSeatStatuses, pushEvents],
  );

  const clearSeats = useCallback(() => {
    if (seatsRef.current.length === 0) return;
    seatsRef.current = [];
    setSeats([]);
    seatRuntimeRef.current.clear();
    seatDraftRef.current = null;
    seatDraftStartRef.current = null;
    nextSeatIdRef.current = 1;
    seatTimeRef.current = 0;
    publishSeatStatuses();
    paintRef.current();
    pushEvents([{ tone: "amber", text: "All seats cleared" }]);
  }, [publishSeatStatuses, pushEvents]);

  const setSeatMode = useCallback(
    (mode: SeatRuleMode) => {
      if (seatModeRef.current === mode) return;
      seatModeRef.current = mode;
      setSeatModeState(mode);
      resetSeatRuntime();
      paintRef.current();
      pushEvents([
        {
          tone: "amber",
          text:
            mode === "occupied"
              ? "Seat rule: alert when occupied"
              : "Seat rule: alert when empty",
        },
      ]);
    },
    [pushEvents, resetSeatRuntime],
  );

  const setSeatSeconds = useCallback(
    (seconds: number) => {
      if (!Number.isFinite(seconds)) return;
      const next = Math.max(
        MIN_SEAT_SECONDS,
        Math.min(MAX_SEAT_SECONDS, Math.round(seconds)),
      );
      if (next === seatSecondsRef.current) return;
      seatSecondsRef.current = next;
      setSeatSecondsState(next);
      resetSeatRuntime();
      paintRef.current();
    },
    [resetSeatRuntime],
  );

  const resetHealthBaseline = useCallback(() => {
    healthPendingBaselineRef.current = true;
    healthCandidateRef.current = null;
    healthRef.current = EMPTY_HEALTH;
    setHealth(EMPTY_HEALTH);
  }, []);

  const resetHeatmap = useCallback(() => {
    heatGridRef.current.fill(0);
    heatTimeRef.current = 0;
    paintRef.current();
    pushEvents([{ tone: "amber", text: "Heat map cleared" }]);
  }, [pushEvents]);

  const persistPeople = useCallback((people: RegisteredPerson[]) => {
    try {
      window.localStorage.setItem(REGISTERED_PEOPLE_KEY, JSON.stringify(people));
    } catch {
      // Storage can be unavailable in private modes; registration still works
      // for this session.
    }
  }, []);

  // Load people registered in this browser, deferred so hydration stays clean.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(REGISTERED_PEOPLE_KEY);
        if (!raw) return;
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return;
        const loaded: RegisteredPerson[] = [];
        for (const item of parsed) {
          if (!item || typeof item !== "object") continue;
          const record = item as Partial<RegisteredPerson>;
          if (
            typeof record.id !== "string" ||
            typeof record.name !== "string" ||
            typeof record.thumbnail !== "string" ||
            !Array.isArray(record.descriptor)
          ) {
            continue;
          }
          if (
            !record.descriptor.every(
              (value) => typeof value === "number" && Number.isFinite(value),
            )
          ) {
            continue;
          }
          loaded.push({
            id: record.id,
            name: record.name,
            descriptor: record.descriptor,
            thumbnail: record.thumbnail,
          });
        }
        if (loaded.length > 0) {
          registeredPeopleRef.current = loaded;
          setRegisteredPeople(loaded);
        }
      } catch {
        // Ignore malformed or unavailable storage; the demo still works.
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const startFaceEnrollment = useCallback(() => {
    if (activeFeatureRef.current !== "face") return;

    setPendingRegistration(null);
    if (faceModeRef.current !== "detect") {
      faceModeRef.current = "detect";
      setFaceModeState("detect");
      resetVisualState();
    }

    faceEnrollingRef.current = true;
    setFaceEnrollingState(true);
    pushEvents([{ tone: "amber", text: "Registration mode — click a face" }]);
  }, [pushEvents, resetVisualState]);

  const cancelFaceEnrollment = useCallback(() => {
    faceEnrollingRef.current = false;
    setFaceEnrollingState(false);
  }, []);

  const captureFaceAt = useCallback(
    (nx: number, ny: number) => {
      if (!faceEnrollingRef.current || activeFeatureRef.current !== "face") {
        return;
      }

      const faces = latestFacesRef.current;
      if (faces.length === 0) {
        pushEvents([{ tone: "amber", text: "No face in frame — try again" }]);
        return;
      }

      let chosen = faces.find(
        (face) =>
          nx >= face.rect.x &&
          nx <= face.rect.x + face.rect.w &&
          ny >= face.rect.y &&
          ny <= face.rect.y + face.rect.h,
      );

      if (!chosen) {
        let bestDistance = Number.POSITIVE_INFINITY;
        for (const face of faces) {
          const dx = Math.max(
            face.rect.x - nx,
            0,
            nx - (face.rect.x + face.rect.w),
          );
          const dy = Math.max(
            face.rect.y - ny,
            0,
            ny - (face.rect.y + face.rect.h),
          );
          const distance = Math.hypot(dx, dy);
          if (distance < bestDistance) {
            bestDistance = distance;
            chosen = face;
          }
        }
        if (bestDistance > 0.08) chosen = undefined;
      }

      if (!chosen) {
        pushEvents([
          { tone: "amber", text: "Click directly on a face to register" },
        ]);
        return;
      }

      const video = videoRef.current;
      const bbox = chosen.detection.boundingBox;
      if (!video || !bbox) return;

      const signature = captureFaceSignature(
        video,
        bbox,
        chosen.detection.keypoints,
      );
      if (!signature) {
        pushEvents([
          { tone: "amber", text: "Could not capture that face — try again" },
        ]);
        return;
      }

      pendingRegIdRef.current += 1;
      setPendingRegistration({
        id: pendingRegIdRef.current,
        descriptor: signature.descriptor,
        thumbnail: signature.thumbnail,
      });
      faceEnrollingRef.current = false;
      setFaceEnrollingState(false);
      pushEvents([{ tone: "amber", text: "Face captured — enter a name" }]);
    },
    [pushEvents],
  );

  const cancelPendingRegistration = useCallback(() => {
    setPendingRegistration(null);
  }, []);

  const savePendingPerson = useCallback(
    (rawName: string) => {
      if (!pendingRegistration) return;
      const name = rawName.trim().replace(/\s+/g, " ").slice(0, 24);
      if (!name) return;

      const list = [...registeredPeopleRef.current];
      const existingIndex = list.findIndex(
        (person) => person.name.toLowerCase() === name.toLowerCase(),
      );
      if (existingIndex >= 0) {
        list[existingIndex] = {
          ...list[existingIndex],
          name,
          descriptor: pendingRegistration.descriptor,
          thumbnail: pendingRegistration.thumbnail,
        };
      } else {
        personIdRef.current += 1;
        list.push({
          id: `person-${Date.now().toString(36)}-${personIdRef.current}`,
          name,
          descriptor: pendingRegistration.descriptor,
          thumbnail: pendingRegistration.thumbnail,
        });
      }

      registeredPeopleRef.current = list;
      setRegisteredPeople(list);
      persistPeople(list);
      faceMatchHitsRef.current.clear();
      setPendingRegistration(null);
      setFaceEnrollingState(false);
      faceEnrollingRef.current = false;

      pushEvents([
        {
          tone: "green",
          text:
            existingIndex >= 0
              ? `Face updated: ${name}`
              : `Face registered: ${name}`,
        },
      ]);
    },
    [pendingRegistration, persistPeople, pushEvents],
  );

  const removeRegisteredPerson = useCallback(
    (id: string) => {
      const person = registeredPeopleRef.current.find((item) => item.id === id);
      if (!person) return;

      const list = registeredPeopleRef.current.filter((item) => item.id !== id);
      registeredPeopleRef.current = list;
      setRegisteredPeople(list);
      persistPeople(list);

      for (const [trackId, personId] of [...faceIdentityRef.current.entries()]) {
        if (personId === id) faceIdentityRef.current.delete(trackId);
      }
      faceMatchHitsRef.current.clear();
      pushEvents([{ tone: "amber", text: `Person removed: ${person.name}` }]);
    },
    [persistPeople, pushEvents],
  );

  const toggleClass = useCallback((label: string) => {
    const next = new Set(enabledClassesRef.current);
    if (next.has(label)) next.delete(label);
    else next.add(label);
    enabledClassesRef.current = next;
    setEnabledClasses(ALL_CLASS_LABELS.filter((item) => next.has(item)));

    const affectsActiveView =
      (activeFeatureRef.current === "object" &&
        objectModeRef.current === "detect") ||
      (activeFeatureRef.current === "roi" && roiModelRef.current === "object");

    if (affectsActiveView) {
      objectTrackerRef.current?.pruneClasses(next);
      statsFeatureRef.current = null;
      lastSceneRef.current = null;
      fpsResetRef.current = true;
      paintRef.current();
      setStats(EMPTY_STATS);
    }
  }, []);

  const retryModels = useCallback(() => {
    setModelStatus({ object: "loading", face: "loading", head: "loading" });
    setStats(EMPTY_STATS);
    statsFeatureRef.current = null;
    pushEvents([{ tone: "amber", text: "Reloading detection" }]);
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
  // runtime and model weights are loaded from public CDNs. The head detector
  // (ONNX Runtime Web + tinylens/head-detector-small) loads in parallel with
  // the MediaPipe object and face detectors.
  useEffect(() => {
    let cancelled = false;
    const created: Array<{ close: () => void }> = [];

    async function bootHead(): Promise<boolean> {
      try {
        const session = await createHeadSession();
        if (cancelled) return false;
        headSessionRef.current = session;
        setModelStatus((current) => ({ ...current, head: "ready" }));
        return true;
      } catch (error) {
        console.error("Failed to load the head detection model.", error);
        if (!cancelled) {
          setModelStatus((current) => ({ ...current, head: "error" }));
        }
        return false;
      }
    }

    async function bootModels() {
      const headPromise = bootHead();
      let loadedAny = false;
      let vision;
      try {
        vision = await FilesetResolver.forVisionTasks(MP_WASM_URL);
      } catch (error) {
        console.error("Failed to initialise MediaPipe Vision.", error);
        if (!cancelled) {
          setModelStatus((current) => ({
            ...current,
            object: "error",
            face: "error",
          }));
        }
        const headOk = await headPromise;
        if (headOk && !cancelled) {
          pushEvents([{ tone: "green", text: "Detection ready" }]);
        }
        return;
      }

      if (cancelled) return;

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
        setModelStatus((current) => ({ ...current, object: "ready" }));
      } catch (error) {
        console.error("Failed to load the object detection model.", error);
        if (!cancelled) {
          setModelStatus((current) => ({ ...current, object: "error" }));
        }
      }

      if (cancelled) return;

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

      const headOk = await headPromise;
      if ((loadedAny || headOk) && !cancelled) {
        pushEvents([{ tone: "green", text: "Detection ready" }]);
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
      headSessionRef.current = null;
    };
  }, [modelAttempt, pushEvents]);

  // Head detection loop: runs the ONNX head model whenever Person Waiting or
  // Head Count is active and stores the latest result for the render loop.
  useEffect(() => {
    if (modelStatus.head !== "ready") return;
    let cancelled = false;
    let timer: number | null = null;
    let lastErrorLogAt = 0;

    const schedule = (delay: number) => {
      if (cancelled) return;
      timer = window.setTimeout(() => {
        void step();
      }, delay);
    };

    const step = async () => {
      if (cancelled) return;
      const feature = activeFeatureRef.current;
      const session = headSessionRef.current;
      const video = videoRef.current;
      const wants =
        session !== null &&
        usesHeadDetector(feature) &&
        cameraModeRef.current === "live" &&
        !pausedRef.current;

      if (!wants || !session || !video || video.readyState < 2 || video.videoWidth === 0) {
        schedule(120);
        return;
      }

      const epoch = headEpochRef.current;
      const startedAt = performance.now();
      try {
        const detections = await session.detect(video);
        if (!cancelled && epoch === headEpochRef.current) {
          headSeqRef.current += 1;
          headResultRef.current = {
            seq: headSeqRef.current,
            feature,
            detections,
            latency: performance.now() - startedAt,
          };
        }
      } catch (error) {
        if (startedAt - lastErrorLogAt > 4000) {
          lastErrorLogAt = startedAt;
          console.error("Head detection failed for a frame.", error);
        }
      }
      schedule(0);
    };

    schedule(0);
    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [modelStatus.head]);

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

      const feature = activeFeatureRef.current;
      const roiOverlay: RoiOverlay | null =
        feature === "roi"
          ? {
              rois: roisRef.current,
              draft: roiDraftRef.current,
              accent: roiModelRef.current === "face" ? "blue" : "green",
            }
          : null;

      let seatOverlay: SeatOverlay | null = null;
      if (feature === "seat") {
        const runtimes = seatRuntimeRef.current;
        const personTimers: Record<number, { seconds: number; alert: boolean }> =
          {};
        for (const runtime of runtimes.values()) {
          if (runtime.occupantTrackId !== null) {
            personTimers[runtime.occupantTrackId] = {
              seconds: runtime.occupantElapsed,
              alert: runtime.alertFired,
            };
          }
        }
        seatOverlay = {
          seats: seatsRef.current.map((seat) => {
            const runtime = runtimes.get(seat.id);
            return {
              ...seat,
              alert: runtime?.alertFired ?? false,
              occupied: runtime?.occupantTrackId != null,
              occupantTrackId: runtime?.occupantTrackId ?? null,
              elapsedSeconds: runtime?.occupantElapsed ?? 0,
              emptyElapsed: runtime?.emptyElapsed ?? 0,
            };
          }),
          draft: seatDraftRef.current,
          mode: seatModeRef.current,
          personTimers,
        };
      }

      let waitOverlay: WaitOverlay | null = null;
      if (usesHeadDetector(feature)) {
        const timers: WaitOverlay["timers"] = {};
        for (const runtime of waitRuntimeRef.current.values()) {
          timers[runtime.trackId] = {
            text: formatWaitClock(runtime.elapsed),
            accent: "green",
          };
        }
        waitOverlay = { timers };
      }

      drawScene(
        context,
        size.width,
        size.height,
        lastSceneRef.current,
        videoRef.current,
        roiOverlay,
        seatOverlay,
        waitOverlay,
      );

      if (activeFeatureRef.current === "heatmap") {
        paintHeatmapOverlay(
          context,
          size.width,
          size.height,
          heatGridRef.current,
        );
      }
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

  // One requestAnimationFrame loop handles detection, ROI filtering, tracking
  // and the model-free camera-health checks. Inference is capped near 30 fps;
  // health sampling runs at 4 Hz.
  useEffect(() => {
    let animationFrame = 0;
    let cancelled = false;
    let lastProcessedAt = 0;
    let lastTimestamp = 0;
    let lastStatsAt = 0;
    let lastHealthAt = 0;
    let framesInWindow = 0;
    let windowStart = performance.now();
    let currentFps = 0;
    let lastErrorLogAt = 0;

    const analysisCanvas = document.createElement("canvas");
    analysisCanvas.width = HEALTH_WIDTH;
    analysisCanvas.height = HEALTH_HEIGHT;
    const analysisContext = analysisCanvas.getContext("2d", {
      willReadFrequently: true,
    });

    const getTracker = () => {
      if (!objectTrackerRef.current) {
        objectTrackerRef.current = new BotSortTracker();
      }
      return objectTrackerRef.current;
    };

    const getFaceTracker = () => {
      if (!faceTrackerRef.current) {
        faceTrackerRef.current = new BotSortTracker();
      }
      return faceTrackerRef.current;
    };

    const ensureStreamInfo = (video: HTMLVideoElement) => {
      const known = streamInfoRef.current;
      if (
        known &&
        known.width === video.videoWidth &&
        known.height === video.videoHeight
      ) {
        return;
      }
      const nextInfo = { width: video.videoWidth, height: video.videoHeight };
      streamInfoRef.current = nextInfo;
      setStreamInfo(nextInfo);
    };

    const runHealthSample = (video: HTMLVideoElement) => {
      if (!analysisContext) return;
      analysisContext.drawImage(video, 0, 0, HEALTH_WIDTH, HEALTH_HEIGHT);
      const image = analysisContext.getImageData(
        0,
        0,
        HEALTH_WIDTH,
        HEALTH_HEIGHT,
      );
      const frame = analyzeHealthPixels(image.data, HEALTH_WIDTH, HEALTH_HEIGHT);
      const baseline = healthBaselineRef.current;

      if (!baseline || healthPendingBaselineRef.current) {
        healthBaselineRef.current = frame;
        healthPendingBaselineRef.current = false;
        healthCandidateRef.current = null;
        const next: HealthState = {
          status: "normal",
          edgeCount: frame.edgeCount,
          baselineEdges: frame.edgeCount,
          brightness: frame.brightness,
          difference: 0,
          hasBaseline: true,
        };
        healthRef.current = next;
        setHealth(next);
        pushEvents([
          {
            tone: "green",
            text: healthEverCapturedRef.current
              ? "Camera baseline reset"
              : "Camera baseline captured",
          },
        ]);
        healthEverCapturedRef.current = true;
        return;
      }

      const comparison = compareHealthFrames(
        baseline,
        frame,
        HEALTH_WIDTH,
        HEALTH_HEIGHT,
      );
      const current = healthRef.current;
      let status = current.status;
      const raw = comparison.rawStatus;

      if (raw === status) {
        healthCandidateRef.current = null;
      } else {
        const candidate = healthCandidateRef.current;
        if (candidate && candidate.status === raw) candidate.count += 1;
        else healthCandidateRef.current = { status: raw, count: 1 };

        const needed =
          raw === "normal" ? HEALTH_RECOVER_SAMPLES : HEALTH_ALERT_SUSTAIN;
        if ((healthCandidateRef.current?.count ?? 0) >= needed) {
          const previous = status;
          status = raw;
          healthCandidateRef.current = null;
          if (raw === "covered") {
            pushEvents([{ tone: "red", text: "Camera covered" }]);
          } else if (raw === "moved") {
            pushEvents([{ tone: "red", text: "Camera moved" }]);
          } else if (previous !== "normal" && previous !== "calibrating") {
            pushEvents([{ tone: "green", text: "Camera view restored" }]);
          }
        }
      }

      const next: HealthState = {
        status,
        edgeCount: frame.edgeCount,
        baselineEdges: baseline.edgeCount,
        brightness: frame.brightness,
        difference: comparison.difference,
        hasBaseline: true,
      };
      healthRef.current = next;
      setHealth(next);
    };

    const collectNewTrackEvents = (tracked: TrackedDetection[]) => {
      const fresh: Array<{ tone: EventTone; text: string }> = [];
      for (const detection of tracked) {
        if (!detection.isNew) continue;
        const label = detection.categories[0]?.categoryName ?? "object";
        fresh.push({
          tone: "green",
          text: `${formatLabel(label)} tracked · ID ${formatTrackId(detection.trackId)}`,
        });
        if (fresh.length >= 2) break;
      }
      return fresh;
    };

    const updateSeats = (
      tracked: TrackedDetection[],
      video: HTMLVideoElement,
      nowMs: number,
    ) => {
      const seatsNow = seatsRef.current;
      const nowSeconds = nowMs / 1000;
      const previous = seatTimeRef.current;
      if (seatsNow.length === 0) {
        seatTimeRef.current = nowSeconds;
        return;
      }
      const dt =
        previous > 0
          ? Math.max(0, Math.min(0.25, nowSeconds - previous))
          : 0;
      seatTimeRef.current = nowSeconds;

      const size = canvasSizeRef.current;
      const mode = seatModeRef.current;
      const threshold = seatSecondsRef.current;
      const runtimes = seatRuntimeRef.current;
      const events: Array<{ tone: EventTone; text: string }> = [];
      let alertsChanged = false;

      for (const id of [...runtimes.keys()]) {
        if (!seatsNow.some((seat) => seat.id === id)) runtimes.delete(id);
      }

      for (const seat of seatsNow) {
        let runtime = runtimes.get(seat.id);
        if (!runtime) {
          runtime = emptySeatRuntime();
          runtimes.set(seat.id, runtime);
        }

        // A person counts as sitting in a seat when their box centre is inside
        // it. The current occupant keeps the seat while their own track ID is
        // still inside, so overlapping passers-by cannot steal the timer.
        let occupant: { trackId: number; distance: number } | null = null;
        if (size.width > 0 && size.height > 0) {
          const currentId = runtime.occupantTrackId;
          for (const detection of tracked) {
            const bbox = detection.boundingBox;
            if (!bbox || detection.trackId === undefined) continue;
            const center = detectionCenterInDisplay(
              bbox,
              size.width,
              size.height,
              video.videoWidth,
              video.videoHeight,
              mirrorCameraRef.current,
            );
            if (
              center.x < seat.x ||
              center.x > seat.x + seat.w ||
              center.y < seat.y ||
              center.y > seat.y + seat.h
            ) {
              continue;
            }
            if (detection.trackId === currentId) {
              occupant = { trackId: detection.trackId, distance: 0 };
              break;
            }
            const distance = Math.hypot(
              center.x - (seat.x + seat.w / 2),
              center.y - (seat.y + seat.h / 2),
            );
            if (!occupant || distance < occupant.distance) {
              occupant = { trackId: detection.trackId, distance };
            }
          }
        }

        if (mode === "occupied") {
          runtime.emptyElapsed = 0;
          if (occupant) {
            runtime.missingSeconds = 0;
            if (runtime.occupantTrackId !== occupant.trackId) {
              const hadAlert = runtime.alertFired;
              runtime.occupantTrackId = occupant.trackId;
              runtime.occupantElapsed = 0;
              runtime.alertFired = false;
              runtime.alertMessage = null;
              if (hadAlert) {
                alertsChanged = true;
                events.push({ tone: "green", text: `Seat ${seat.id} cleared` });
              }
              events.push({
                tone: "green",
                text: `Seat ${seat.id} occupied · ID ${formatTrackId(occupant.trackId)}`,
              });
            }
            runtime.occupantElapsed += dt;
            if (!runtime.alertFired && runtime.occupantElapsed >= threshold) {
              runtime.alertFired = true;
              runtime.alertMessage = `Seat ${seat.id} occupied ${formatSeconds(threshold)}`;
              alertsChanged = true;
              events.push({
                tone: "red",
                text: `Seat ${seat.id} occupied for ${formatSeconds(threshold)} · ID ${formatTrackId(occupant.trackId)}`,
              });
            }
          } else if (runtime.occupantTrackId !== null) {
            // Keep the same occupant through short detection dropouts.
            runtime.missingSeconds += dt;
            if (runtime.missingSeconds >= SEAT_OCCUPANT_GRACE_SECONDS) {
              const hadAlert = runtime.alertFired;
              runtime.occupantTrackId = null;
              runtime.occupantElapsed = 0;
              runtime.missingSeconds = 0;
              runtime.alertFired = false;
              runtime.alertMessage = null;
              if (hadAlert) {
                alertsChanged = true;
                events.push({ tone: "green", text: `Seat ${seat.id} cleared` });
              }
            }
          }
        } else if (occupant) {
          // Empty mode: a seated person clears the alert and starts their counter.
          runtime.missingSeconds = 0;
          if (runtime.occupantTrackId !== occupant.trackId) {
            runtime.occupantTrackId = occupant.trackId;
            runtime.occupantElapsed = 0;
            runtime.emptyElapsed = 0;
            if (runtime.alertFired) {
              runtime.alertFired = false;
              runtime.alertMessage = null;
              alertsChanged = true;
              events.push({
                tone: "green",
                text: `Seat ${seat.id} occupied — alert cleared`,
              });
            } else {
              events.push({
                tone: "green",
                text: `Seat ${seat.id} occupied · ID ${formatTrackId(occupant.trackId)}`,
              });
            }
          }
          runtime.occupantElapsed += dt;
          runtime.emptyElapsed = 0;
        } else {
          if (runtime.occupantTrackId !== null) {
            // Keep the same occupant through short detection dropouts so the
            // empty timer does not start on a single missed frame.
            runtime.missingSeconds += dt;
            if (runtime.missingSeconds < SEAT_OCCUPANT_GRACE_SECONDS) {
              continue;
            }
            runtime.occupantTrackId = null;
            runtime.occupantElapsed = 0;
            runtime.missingSeconds = 0;
          }
          runtime.emptyElapsed += dt;
          if (!runtime.alertFired && runtime.emptyElapsed >= threshold) {
            runtime.alertFired = true;
            runtime.alertMessage = `Seat ${seat.id} empty ${formatSeconds(threshold)}`;
            alertsChanged = true;
            events.push({
              tone: "red",
              text: `Seat ${seat.id} empty for ${formatSeconds(threshold)}`,
            });
          }
        }
      }

      if (events.length > 0) pushEvents(events);
      if (alertsChanged) publishSeatStatuses();
    };

    const updateWaiting = (
      tracked: TrackedDetection[],
      video: HTMLVideoElement,
      nowMs: number,
    ) => {
      const nowSeconds = nowMs / 1000;
      const previous = waitTimeRef.current;
      // Head detection runs slower than a video feed, so allow larger steps to
      // keep the wait clock accurate in real time.
      const dt =
        previous > 0
          ? Math.max(0, Math.min(2, nowSeconds - previous))
          : 0;
      waitTimeRef.current = nowSeconds;

      const runtimes = waitRuntimeRef.current;
      const seen = new Set<number>();
      const events: Array<{ tone: EventTone; text: string }> = [];
      let changed = false;

      for (const detection of tracked) {
        const trackId = detection.trackId;
        const bbox = detection.boundingBox;
        if (trackId === undefined || !bbox) continue;
        seen.add(trackId);
        let runtime = runtimes.get(trackId);
        if (!runtime) {
          // First frame for this track: take its snapshot and start the clock.
          runtime = {
            trackId,
            elapsed: 0,
            lastSeenMs: nowMs,
            snapshot: capturePersonThumbnail(
              video,
              bbox,
              mirrorCameraRef.current,
            ),
          };
          runtimes.set(trackId, runtime);
          changed = true;
        } else {
          runtime.lastSeenMs = nowMs;
        }
        runtime.elapsed += dt;
      }

      for (const [trackId, runtime] of [...runtimes.entries()]) {
        if (seen.has(trackId)) continue;
        // Brief detection dropouts keep the same timer running.
        if (nowMs - runtime.lastSeenMs < WAIT_GRACE_MS) continue;
        runtimes.delete(trackId);
        changed = true;
        const leftText =
          activeFeatureRef.current === "headcount"
            ? "Head left"
            : "Waiting ended";
        events.push({
          tone: "amber",
          text: `${leftText} · ID ${formatTrackId(trackId)} after ${formatWaitClock(runtime.elapsed)}`,
        });
      }

      if (events.length > 0) pushEvents(events);
      if (changed) publishWaiters();
    };

    let lastHeadSeq = -1;

    const tick = (now: number) => {
      if (cancelled) return;
      animationFrame = requestAnimationFrame(tick);
      if (cameraModeRef.current !== "live" || pausedRef.current) return;

      const feature = activeFeatureRef.current;
      const video = videoRef.current;

      // Camera Health: no ML models, only edge count and frame comparison.
      if (feature === "health") {
        if (now - lastHealthAt < HEALTH_INTERVAL_MS) return;
        if (!video || video.readyState < 2 || video.videoWidth === 0) return;
        ensureStreamInfo(video);
        lastHealthAt = now;
        runHealthSample(video);
        return;
      }

      if (now - lastProcessedAt < LIVE_FRAME_INTERVAL_MS) return;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;
      ensureStreamInfo(video);

      // Live Feed is a clean pass-through: no model runs and no overlays draw.
      if (feature === "live") {
        lastProcessedAt = now;
        return;
      }

      const roiModelNow = roiModelRef.current;
      const kind = kindForFeature(feature, roiModelNow);
      if (!kind) return;

      let mode: ActiveMode = "detect";
      if (feature === "object") mode = objectModeRef.current;
      else if (feature === "face") mode = faceModeRef.current;

      let allDetections: Detection[];
      let latency = 0;

      if (usesHeadDetector(feature)) {
        // Wait for the next fresh result from the ONNX head detection loop.
        const result = headResultRef.current;
        if (
          !result ||
          result.feature !== feature ||
          result.seq === lastHeadSeq
        ) {
          return;
        }
        lastHeadSeq = result.seq;
        allDetections = result.detections;
        latency = result.latency;
      } else {
        const detector =
          kind === "face" ? faceDetectorRef.current : objectDetectorRef.current;
        if (!detector) return;

        lastTimestamp = Math.max(now, lastTimestamp + 1);
        const startedAt = performance.now();
        try {
          const result = detector.detectForVideo(video, lastTimestamp);
          allDetections = result.detections;
        } catch (error) {
          if (now - lastErrorLogAt > 4000) {
            lastErrorLogAt = now;
            console.error("Vision inference failed for a frame.", error);
          }
          return;
        }
        latency = performance.now() - startedAt;
      }

      if (fpsResetRef.current) {
        fpsResetRef.current = false;
        framesInWindow = 0;
        windowStart = now;
        currentFps = 0;
      }

      lastProcessedAt = now;

      // Pick the detections this feature/mode should keep.
      let targets: Array<Detection & { trackId?: number }> = [];
      let newTrackEvents: Array<{ tone: EventTone; text: string }> = [];

      if (feature === "heatmap") {
        // Heat Map uses the object detector, but only person centroids count.
        targets = allDetections.filter(
          (detection) => detection.categories[0]?.categoryName === "person",
        );
      } else if (feature === "seat") {
        // Seat Occupancy tracks people only, so each seat stays bound to one ID.
        const persons = allDetections.filter(
          (detection) => detection.categories[0]?.categoryName === "person",
        );
        const tracked = getTracker().update(persons, now / 1000);
        targets = tracked;
        newTrackEvents = collectNewTrackEvents(tracked);
      } else if (usesHeadDetector(feature)) {
        // Person Waiting and Head Count use head detections and give every
        // head a stable track ID.
        const tracked = getTracker().update(allDetections, now / 1000);
        targets = tracked;
        newTrackEvents = collectNewTrackEvents(tracked);
      } else if (feature === "roi") {
        const activeRois = roisRef.current;
        const size = canvasSizeRef.current;
        if (activeRois.length > 0 && size.width > 0 && size.height > 0) {
          const inRegions = allDetections.filter((detection) => {
            const bbox = detection.boundingBox;
            if (!bbox) return false;
            if (
              kind === "object" &&
              !enabledClassesRef.current.has(
                detection.categories[0]?.categoryName ?? "",
              )
            ) {
              return false;
            }
            const center = detectionCenterInDisplay(
              bbox,
              size.width,
              size.height,
              video.videoWidth,
              video.videoHeight,
              mirrorCameraRef.current,
            );
            return activeRois.some(
              (roi) =>
                center.x >= roi.x &&
                center.x <= roi.x + roi.w &&
                center.y >= roi.y &&
                center.y <= roi.y + roi.h,
            );
          });

          if (kind === "object") {
            const tracked = getTracker().update(inRegions, now / 1000);
            targets = tracked;
            newTrackEvents = collectNewTrackEvents(tracked);
          } else {
            targets = inRegions;
          }
        }
      } else if (kind === "object") {
        let filtered: Detection[];
        if (mode === "detect") {
          const enabled = enabledClassesRef.current;
          filtered = allDetections.filter((detection) =>
            enabled.has(detection.categories[0]?.categoryName ?? ""),
          );
        } else {
          filtered = allDetections.filter(
            (detection) => detection.categories[0]?.categoryName === "person",
          );
        }

        const tracked = getTracker().update(filtered, now / 1000);
        targets = tracked;
        if (mode === "detect") {
          newTrackEvents = collectNewTrackEvents(tracked);
        }
      } else {
        targets = allDetections;
      }

      // Heat Map: accumulate person-centroid heat, then paint only the thermal
      // overlay over the live video (no boxes or labels).
      if (feature === "heatmap") {
        const nowSeconds = now / 1000;
        const previous = heatTimeRef.current;
        const dt =
          previous > 0
            ? Math.max(0, Math.min(0.25, nowSeconds - previous))
            : 0;
        heatTimeRef.current = nowSeconds;

        decayHeat(heatGridRef.current, dt);

        const size = canvasSizeRef.current;
        if (size.width > 0 && size.height > 0 && dt > 0) {
          const centroids = targets.flatMap((detection) => {
            const bbox = detection.boundingBox;
            if (!bbox) return [];
            const center = detectionCenterInDisplay(
              bbox,
              size.width,
              size.height,
              video.videoWidth,
              video.videoHeight,
              mirrorCameraRef.current,
            );
            return [{ x: center.x, y: center.y }];
          });
          addPersonCentroidHeat(heatGridRef.current, centroids, dt);
        }

        latestFacesRef.current = [];
        lastSceneRef.current = null;
        paintRef.current();
      } else if (feature === "seat") {
        updateSeats(targets as TrackedDetection[], video, now);
        latestFacesRef.current = [];
        lastSceneRef.current = {
          feature: "object",
          mode: "detect",
          detections: targets,
          sourceWidth: video.videoWidth,
          sourceHeight: video.videoHeight,
          mirrored: mirrorCameraRef.current,
        };
        paintRef.current();
      } else if (usesHeadDetector(feature)) {
        updateWaiting(targets as TrackedDetection[], video, now);
        latestFacesRef.current = [];
        lastSceneRef.current = {
          feature: "object",
          mode: "detect",
          detections: targets,
          sourceWidth: video.videoWidth,
          sourceHeight: video.videoHeight,
          mirrored: mirrorCameraRef.current,
        };
        paintRef.current();
      } else {
        // Face tracks get stable IDs. A track is matched against registered
        // people a few times per second; after three hits the whole track ID is
        // bound to that name for the rest of its life.
        let trackNames: Record<number, string> | undefined;
        if (kind === "face") {
        const trackedFaces = getFaceTracker().update(targets, now / 1000);
        targets = trackedFaces;

        const people = registeredPeopleRef.current;
        const identities = faceIdentityRef.current;
        for (const [trackId, personId] of [...identities.entries()]) {
          if (!people.some((person) => person.id === personId)) {
            identities.delete(trackId);
          }
        }
        if (people.length === 0) {
          identities.clear();
          faceMatchHitsRef.current.clear();
        }

        const names: Record<number, string> = {};
        for (const face of trackedFaces) {
          const assigned = identities.get(face.trackId);
          if (assigned) {
            const person = people.find((item) => item.id === assigned);
            if (person) {
              names[face.trackId] = person.name;
              continue;
            }
            identities.delete(face.trackId);
          }

          if (people.length === 0 || !face.boundingBox) continue;
          const lastEval = lastFaceEvalRef.current.get(face.trackId) ?? 0;
          if (now - lastEval < FACE_RECOGNITION_INTERVAL_MS) continue;
          lastFaceEvalRef.current.set(face.trackId, now);

          const descriptor = computeFaceDescriptor(
            video,
            face.boundingBox,
            face.keypoints,
          );
          if (!descriptor) continue;

          let bestPerson: RegisteredPerson | null = null;
          let bestScore = Number.NEGATIVE_INFINITY;
          for (const person of people) {
            const score = cosineSimilarity(descriptor, person.descriptor);
            if (score > bestScore) {
              bestScore = score;
              bestPerson = person;
            }
          }

          if (bestPerson && bestScore >= FACE_MATCH_THRESHOLD) {
            const key = `${face.trackId}:${bestPerson.id}`;
            const hits = (faceMatchHitsRef.current.get(key) ?? 0) + 1;
            faceMatchHitsRef.current.set(key, hits);
            if (hits >= FACE_MATCH_HITS_REQUIRED) {
              identities.set(face.trackId, bestPerson.id);
              names[face.trackId] = bestPerson.name;
              pushEvents([
                {
                  tone: "green",
                  text: `${bestPerson.name} recognized · ID ${formatTrackId(face.trackId)}`,
                },
              ]);
            }
          }
        }
        if (Object.keys(names).length > 0) trackNames = names;

        const size = canvasSizeRef.current;
        latestFacesRef.current =
          size.width > 0 && size.height > 0
            ? trackedFaces.flatMap((face) => {
                const bbox = face.boundingBox;
                if (!bbox) return [];
                return [
                  {
                    trackId: face.trackId,
                    detection: face,
                    rect: detectionRectInDisplay(
                      bbox,
                      size.width,
                      size.height,
                      video.videoWidth,
                      video.videoHeight,
                      mirrorCameraRef.current,
                    ),
                  },
                ];
              })
            : [];
      } else {
        latestFacesRef.current = [];
      }

      lastSceneRef.current = {
        feature: kind,
        mode,
        detections: targets,
        sourceWidth: video.videoWidth,
        sourceHeight: video.videoHeight,
        mirrored: mirrorCameraRef.current,
        trackNames,
      };
      paintRef.current();
      }

      if (newTrackEvents.length > 0) pushEvents(newTrackEvents);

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
        const nextStats = buildStats(feature, kind, targets, latency, currentFps);
        setStats(nextStats);
        if (feature === "seat") publishSeatStatuses();
        if (usesHeadDetector(feature)) publishWaiters();

        // Event feed for aggregate / face detections. Object Detect and ROI
        // object tracking publish "tracked · ID" events when new tracks appear.
        const cooldowns = eventCooldownRef.current;
        const fresh: Array<{ tone: EventTone; text: string }> = [];

        if (kind === "face") {
          if (targets.length > 0) {
            const limit = Math.min(targets.length, 2);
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
        } else if (feature === "object" && mode !== "detect") {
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
        }

        if (fresh.length > 0) pushEvents(fresh);
      }
    };

    animationFrame = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(animationFrame);
    };
  }, [publishSeatStatuses, publishWaiters, pushEvents]);

  return {
    activeFeature,
    selectFeature,
    objectMode,
    setObjectMode,
    faceMode,
    setFaceMode,
    enabledClasses,
    toggleClass,
    roiModel,
    setRoiModel,
    rois,
    roiDrawing,
    toggleRoiDrawing,
    clearRois,
    removeRoi,
    beginRoiDraft,
    updateRoiDraft,
    endRoiDraft,
    cancelRoiDraft,
    resetHeatmap,
    registeredPeople,
    faceEnrolling,
    pendingRegistration,
    startFaceEnrollment,
    cancelFaceEnrollment,
    captureFaceAt,
    savePendingPerson,
    cancelPendingRegistration,
    removeRegisteredPerson,
    seatMode,
    setSeatMode,
    seatSeconds,
    setSeatSeconds,
    seats,
    seatStatuses,
    seatDrawing,
    toggleSeatDrawing,
    clearSeats,
    removeSeat,
    beginSeatDraft,
    updateSeatDraft,
    endSeatDraft,
    cancelSeatDraft,
    waiters,
    health,
    resetHealthBaseline,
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
    streamInfo,
    enableCamera,
    retryModels,
  };
}
