/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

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
  drawMissingObjectOverlay,
  drawScene,
  formatLabel,
  type FaceTrackLabel,
  type NormalizedPoint,
  type PolygonOverlay,
  type RoiOverlay,
  type RoiRect,
  type SceneSnapshot,
  type SeatOverlay,
  type WaitOverlay,
} from "@/lib/detection";
import {
  FACE_MATCH_DISTANCE,
  FACE_MATCH_HITS_REQUIRED,
  accuracyFromDistance,
  boxIoU,
  captureFaceThumbnail,
  createFaceRecognitionSession,
  euclideanDistance,
  imageFromFile,
  largestFace,
  type DetectedFace,
  type FaceRecognitionSession,
} from "@/lib/faceRecognition";
import {
  ALL_CLASS_LABELS,
  kindForFeature,
  modeEventText,
  recognitionContextForFeature,
  type ActiveMode,
  type DetectionKind,
  type FaceMode,
  type FeatureId,
  type ModelId,
  type ObjectMode,
  type RecognitionContext,
  type RoiModel,
} from "@/lib/features";
import { BRAND_LOGO_COMPACT_SRC } from "@/lib/brand";
import { pointInPolygon } from "@/lib/polygon";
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
  fillCrowdHeat,
  paintHeatmapOverlay,
} from "@/lib/heatmap";
import { createHeadSession, type HeadSession } from "@/lib/headDetector";
import {
  CROWD_DEFAULT_LIMIT,
  CROWD_HEAT_MIN_PEOPLE,
  clampCrowdLimit,
  crowdAlertText,
} from "@/lib/crowd";
import {
  MIN_MISSING_SIZE,
  MISSING_OBJECT_GRACE_MS,
  MISSING_OBJECT_INTERVAL_MS,
  OBJECT_ALERT_DIFF,
  OBJECT_RESTORE_DIFF,
  captureObjectReference,
  objectMatchPercent,
  objectPatchDifference,
  sampleObjectPatch,
  type ObjectPatch,
} from "@/lib/missingObject";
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

const REGISTERED_PEOPLE_KEY = "jezt-registered-people-v2";
const BLACKLIST_KEY = "jezt-blacklist-v1";
/** Gap between face-api.js recognition passes on the live video. */
const FACE_API_INTERVAL_MS = 220;
const MAX_PHOTO_BYTES = 12 * 1024 * 1024;
/** DeepSORT capture gallery: one capture per track every few seconds. */
const CAPTURE_INTERVAL_MS = 3000;
const MAX_CAPTURES = 48;
/** Face-api match accuracy is compared once a track is named. */
const MIN_FACE_DESCRIPTOR_LENGTH = 128;
/** A person is checked out after being out of frame this long. */
const ATTENDANCE_CHECKOUT_GRACE_MS = 2500;

const MAX_INTRUSION_AREAS = 4;
const MAX_POLYGON_POINTS = 12;
const INTRUSION_CLEAR_GRACE_SECONDS = 0.6;
const MIN_STAFF_SECONDS = 1;
const MAX_STAFF_SECONDS = 600;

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

export interface CameraCapabilities {
  maxWidth: number | null;
  maxHeight: number | null;
}

export interface RegisteredPerson {
  id: string;
  name: string;
  descriptor: number[];
  thumbnail: string;
  source: "photo" | "feed";
}

export type FaceRecognitionStatus = "loading" | "ready" | "error";

export interface PendingFaceRegistration {
  id: number;
  descriptor: number[];
  thumbnail: string;
  source: "photo" | "feed";
  target: "people" | "blacklist";
  suggestedName?: string;
}

export interface BlacklistPerson {
  id: string;
  name: string;
  descriptor: number[];
  thumbnail: string;
}

export interface PersonPresence {
  personId: string;
  accuracy: number;
  trackId: number;
}

export interface BlacklistAlert {
  personId: string;
  name: string;
  thumbnail: string;
  accuracy: number;
  trackId: number;
}

export interface CaptureRecord {
  id: number;
  trackId: number;
  capturedAt: number;
  timeLabel: string;
  descriptor: number[];
  thumbnail: string;
}

export interface CaptureMatch {
  capture: CaptureRecord;
  accuracy: number;
}

export interface CaptureSearchState {
  status: "idle" | "processing" | "ready" | "error";
  thumbnail: string | null;
  error: string | null;
  matches: CaptureMatch[];
}

export interface AttendanceRow {
  personId: string;
  name: string;
  thumbnail: string;
  inside: boolean;
  firstSeen: number | null;
  lastSeen: number | null;
  durationSeconds: number;
  percent: number;
  sessions: number;
}

interface AttendanceRuntime {
  firstSeen: number | null;
  lastSeen: number | null;
  insideSince: number | null;
  insideMs: number;
  sessions: number;
  lastOut: number | null;
  lastActiveMs: number | null;
}

export interface RoiPolygon {
  id: number;
  /** Normalized to the displayed camera viewport (0..1). */
  points: NormalizedPoint[];
}

export interface IntrusionAreaAlert {
  areaId: number;
  trackIds: number[];
}

export interface StaffLastSeen {
  trackId: number;
  thumbnail: string | null;
  timeLabel: string;
}

export interface StaffStatus {
  hasArea: boolean;
  present: boolean;
  presentCount: number;
  missingSeconds: number;
  threshold: number;
  alert: boolean;
  lastSeen: StaffLastSeen | null;
  secondsSinceLastSeen: number | null;
}

interface IntrusionAreaRuntime {
  trackIds: number[];
  missingSeconds: number;
  announced: boolean;
}

interface StaffRuntime {
  presentTrackIds: number[];
  missingSeconds: number;
  alert: boolean;
  lastSeen: (StaffLastSeen & { seenAtMs: number }) | null;
}

const EMPTY_STAFF_STATUS: StaffStatus = {
  hasArea: false,
  present: false,
  presentCount: 0,
  missingSeconds: 0,
  threshold: 10,
  alert: false,
  lastSeen: null,
  secondsSinceLastSeen: null,
};

const EMPTY_CAPTURE_SEARCH: CaptureSearchState = {
  status: "idle",
  thumbnail: null,
  error: null,
  matches: [],
};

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

export interface CrowdStatus {
  count: number;
  limit: number;
  alert: boolean;
}

export interface MissingObjectStatus {
  status: "idle" | "watching" | "missing";
  matchPercent: number;
  thumbnail: string | null;
}

interface MissingRuntime {
  reference: ObjectPatch | null;
  thumbnail: string | null;
  edges: HTMLCanvasElement | null;
  matchPercent: number;
  alert: boolean;
  missingSinceMs: number | null;
}

const EMPTY_MISSING_STATUS: MissingObjectStatus = {
  status: "idle",
  matchPercent: 100,
  thumbnail: null,
};

/** Features whose detections come from the ONNX head detector. */
function usesHeadDetector(feature: FeatureId): boolean {
  return feature === "waiting" || feature === "headcount" || feature === "crowd";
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

  faceApiStatus: FaceRecognitionStatus;
  photoProcessing: boolean;
  photoError: string | null;
  handleFacePhoto: (file: File, target: "people" | "blacklist") => void;
  clearPhotoError: () => void;
  activeRecognitions: PersonPresence[];

  blacklistPeople: BlacklistPerson[];
  blacklistAlerts: BlacklistAlert[];
  removeBlacklistPerson: (id: string) => void;

  captures: CaptureRecord[];
  captureSearch: CaptureSearchState;
  clearCaptures: () => void;
  searchCapturedFaces: (file: File) => void;
  clearCaptureSearch: () => void;

  attendanceRows: AttendanceRow[];
  handleAttendancePhotos: (files: File[]) => void;
  resetAttendance: () => void;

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

  crowdLimit: number;
  setCrowdLimit: (limit: number) => void;
  crowdStatus: CrowdStatus;

  missingArea: RoiRect | null;
  missingStatus: MissingObjectStatus;
  missingDrawing: boolean;
  toggleMissingDrawing: () => void;
  clearMissingObject: () => void;
  beginMissingDraft: (x: number, y: number) => void;
  updateMissingDraft: (x: number, y: number) => void;
  endMissingDraft: () => void;
  cancelMissingDraft: () => void;

  intrusionAreas: RoiPolygon[];
  removeIntrusionArea: (id: number) => void;
  intrusionAlerts: IntrusionAreaAlert[];
  staffArea: RoiPolygon | null;
  staffStatus: StaffStatus;
  staffSeconds: number;
  setStaffSeconds: (seconds: number) => void;

  polygonDrawing: boolean;
  polygonDraftCount: number;
  togglePolygonDrawing: () => void;
  addPolygonPoint: (x: number, y: number) => void;
  updatePolygonCursor: (x: number, y: number) => void;
  finishPolygon: () => void;
  undoPolygonPoint: () => void;
  clearPolygons: () => void;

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
  cameraCapabilities: CameraCapabilities | null;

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

  const [faceApiStatus, setFaceApiStatus] =
    useState<FaceRecognitionStatus>("loading");
  const [photoProcessing, setPhotoProcessing] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [activeRecognitions, setActiveRecognitions] = useState<
    PersonPresence[]
  >([]);
  const [blacklistPeople, setBlacklistPeople] = useState<BlacklistPerson[]>(
    [],
  );
  const [blacklistAlerts, setBlacklistAlerts] = useState<BlacklistAlert[]>([]);
  const [captures, setCaptures] = useState<CaptureRecord[]>([]);
  const [captureSearch, setCaptureSearch] =
    useState<CaptureSearchState>(EMPTY_CAPTURE_SEARCH);
  const [attendanceRows, setAttendanceRows] = useState<AttendanceRow[]>([]);

  const [intrusionAreas, setIntrusionAreas] = useState<RoiPolygon[]>([]);
  const [intrusionAlerts, setIntrusionAlerts] = useState<
    IntrusionAreaAlert[]
  >([]);
  const [staffArea, setStaffArea] = useState<RoiPolygon | null>(null);
  const [staffStatus, setStaffStatus] =
    useState<StaffStatus>(EMPTY_STAFF_STATUS);
  const [staffSeconds, setStaffSecondsState] = useState(10);

  const [polygonDrawing, setPolygonDrawingState] = useState(true);
  const [polygonDraftCount, setPolygonDraftCount] = useState(0);

  const [seatMode, setSeatModeState] = useState<SeatRuleMode>("empty");
  const [seatSeconds, setSeatSecondsState] = useState(10);
  const [seats, setSeats] = useState<RoiRect[]>([]);
  const [seatStatuses, setSeatStatuses] = useState<SeatStatus[]>([]);
  const [seatDrawing, setSeatDrawingState] = useState(true);

  const [waiters, setWaiters] = useState<WaiterInfo[]>([]);

  const [crowdLimit, setCrowdLimitState] = useState(CROWD_DEFAULT_LIMIT);
  const [crowdStatus, setCrowdStatus] = useState<CrowdStatus>({
    count: 0,
    limit: CROWD_DEFAULT_LIMIT,
    alert: false,
  });

  const [missingArea, setMissingArea] = useState<RoiRect | null>(null);
  const [missingStatus, setMissingStatus] =
    useState<MissingObjectStatus>(EMPTY_MISSING_STATUS);
  const [missingDrawing, setMissingDrawingState] = useState(true);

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
  const [cameraCapabilities, setCameraCapabilities] =
    useState<CameraCapabilities | null>(null);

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
  const faceApiRef = useRef<FaceRecognitionSession | null>(null);
  const faceApiResultRef = useRef<{
    seq: number;
    context: RecognitionContext;
    faces: DetectedFace[];
    latency: number;
  } | null>(null);
  const faceApiSeqRef = useRef(0);
  const faceApiEpochRef = useRef(0);
  const faceBindingsRef = useRef<
    Map<number, { personId: string; accuracy: number }>
  >(new Map());
  const faceMatchHitsRef = useRef<Map<string, number>>(new Map());
  const blacklistRef = useRef<BlacklistPerson[]>([]);
  const photoBusyRef = useRef(false);
  const capturesRef = useRef<CaptureRecord[]>([]);
  const captureSearchDescriptorRef = useRef<number[] | null>(null);
  const captureIdRef = useRef(0);
  const lastCaptureAtRef = useRef<Map<number, number>>(new Map());
  const attendanceRef = useRef<Map<string, AttendanceRuntime>>(new Map());

  const intrusionAreasRef = useRef<RoiPolygon[]>([]);
  const intrusionRuntimeRef = useRef<Map<number, IntrusionAreaRuntime>>(
    new Map(),
  );
  const intrusionTickRef = useRef(0);
  const staffAreaRef = useRef<RoiPolygon | null>(null);
  const staffRuntimeRef = useRef<StaffRuntime>({
    presentTrackIds: [],
    missingSeconds: 0,
    alert: false,
    lastSeen: null,
  });
  const staffSecondsRef = useRef(10);
  const staffTickRef = useRef(0);
  const polygonDraftRef = useRef<NormalizedPoint[]>([]);
  const polygonCursorRef = useRef<NormalizedPoint | null>(null);
  const polygonDrawingRef = useRef(true);
  const nextPolygonIdRef = useRef(1);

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

  const crowdLimitRef = useRef(CROWD_DEFAULT_LIMIT);
  const crowdAlertRef = useRef(false);
  const crowdCountRef = useRef(0);
  const crowdHeatGridRef = useRef<Float32Array>(createHeatGrid());

  const missingAreaRef = useRef<RoiRect | null>(null);
  const missingDrawingRef = useRef(true);
  const missingDraftRef = useRef<RoiRect | null>(null);
  const missingDraftStartRef = useRef<{ x: number; y: number } | null>(null);
  const nextMissingIdRef = useRef(1);
  const missingRuntimeRef = useRef<MissingRuntime>({
    reference: null,
    thumbnail: null,
    edges: null,
    matchPercent: 100,
    alert: false,
    missingSinceMs: null,
  });

  const streamRef = useRef<MediaStream | null>(null);
  const cameraAttemptRef = useRef(0);
  const cameraPromptTimerRef = useRef<number | null>(null);

  const objectDetectorRef = useRef<ObjectDetector | null>(null);
  const faceDetectorRef = useRef<FaceDetector | null>(null);

  const canvasSizeRef = useRef({ width: 0, height: 0 });
  const lastSceneRef = useRef<SceneSnapshot | null>(null);
  const paintRef = useRef<() => void>(() => undefined);
  const watermarkRef = useRef<HTMLImageElement | null>(null);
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
    faceBindingsRef.current.clear();
    faceMatchHitsRef.current.clear();
    lastCaptureAtRef.current.clear();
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

  const publishCrowdStatus = useCallback((count: number, alert: boolean) => {
    const limit = crowdLimitRef.current;
    setCrowdStatus((previous) =>
      previous.count === count &&
      previous.limit === limit &&
      previous.alert === alert
        ? previous
        : { count, limit, alert },
    );
  }, []);

  const resetCrowd = useCallback(() => {
    crowdAlertRef.current = false;
    crowdCountRef.current = 0;
    crowdHeatGridRef.current.fill(0);
    publishCrowdStatus(0, false);
  }, [publishCrowdStatus]);

  const publishMissingStatus = useCallback(() => {
    const area = missingAreaRef.current;
    const runtime = missingRuntimeRef.current;
    if (!area || !runtime.reference) {
      setMissingStatus(EMPTY_MISSING_STATUS);
      return;
    }
    setMissingStatus({
      status: runtime.alert ? "missing" : "watching",
      matchPercent: runtime.matchPercent,
      thumbnail: runtime.thumbnail,
    });
  }, []);

  /** Keep the marked box and reference, but re-arm the watch from scratch. */
  const resetMissingRuntime = useCallback(() => {
    const runtime = missingRuntimeRef.current;
    runtime.alert = false;
    runtime.missingSinceMs = null;
    runtime.matchPercent = 100;
    publishMissingStatus();
  }, [publishMissingStatus]);

  /** Drop the marked object, reference and draft completely. */
  const clearMissingState = useCallback(() => {
    missingAreaRef.current = null;
    missingDraftRef.current = null;
    missingDraftStartRef.current = null;
    missingRuntimeRef.current = {
      reference: null,
      thumbnail: null,
      edges: null,
      matchPercent: 100,
      alert: false,
      missingSinceMs: null,
    };
    missingDrawingRef.current = true;
    setMissingDrawingState(true);
    setMissingArea(null);
    setMissingStatus(EMPTY_MISSING_STATUS);
  }, []);

  const publishAttendance = useCallback(() => {
    const now = Date.now();
    const runtimes = attendanceRef.current;
    setAttendanceRows(
      registeredPeopleRef.current.map((person) => {
        const runtime = runtimes.get(person.id);
        const inside = runtime?.insideSince != null;
        const insideMs =
          (runtime?.insideMs ?? 0) +
          (runtime && runtime.insideSince !== null
            ? Math.max(0, now - runtime.insideSince)
            : 0);
        const firstSeen = runtime?.firstSeen ?? null;
        const percent =
          firstSeen !== null
            ? Math.max(
                0,
                Math.min(
                  100,
                  Math.round((insideMs / Math.max(1, now - firstSeen)) * 100),
                ),
              )
            : 0;
        return {
          personId: person.id,
          name: person.name,
          thumbnail: person.thumbnail,
          inside,
          firstSeen,
          lastSeen: runtime?.lastSeen ?? null,
          durationSeconds: insideMs / 1000,
          percent,
          sessions: runtime?.sessions ?? 0,
        };
      }),
    );
  }, []);

  const closeAttendanceSessions = useCallback(() => {
    const now = Date.now();
    let changed = false;
    for (const runtime of attendanceRef.current.values()) {
      if (runtime.insideSince !== null) {
        runtime.insideMs += Math.max(0, now - runtime.insideSince);
        runtime.lastOut = runtime.lastSeen ?? now;
        runtime.insideSince = null;
        runtime.lastActiveMs = null;
        changed = true;
      }
    }
    if (changed) publishAttendance();
  }, [publishAttendance]);

  const resetAttendance = useCallback(() => {
    attendanceRef.current.clear();
    publishAttendance();
    pushEvents([{ tone: "amber", text: "Attendance reset" }]);
  }, [publishAttendance, pushEvents]);

  const publishStaffStatus = useCallback(() => {
    const area = staffAreaRef.current;
    const runtime = staffRuntimeRef.current;
    const last = runtime.lastSeen;
    setStaffStatus({
      hasArea: area !== null,
      present: area !== null && runtime.presentTrackIds.length > 0,
      presentCount: runtime.presentTrackIds.length,
      missingSeconds: runtime.missingSeconds,
      threshold: staffSecondsRef.current,
      alert: area !== null && runtime.alert,
      lastSeen: last
        ? {
            trackId: last.trackId,
            thumbnail: last.thumbnail,
            timeLabel: last.timeLabel,
          }
        : null,
      secondsSinceLastSeen: last
        ? Math.max(0, (Date.now() - last.seenAtMs) / 1000)
        : null,
    });
  }, []);

  const publishIntrusionAlerts = useCallback(() => {
    setIntrusionAlerts(
      [...intrusionRuntimeRef.current.entries()]
        .filter(([, runtime]) => runtime.trackIds.length > 0)
        .map(([areaId, runtime]) => ({
          areaId,
          trackIds: [...runtime.trackIds],
        })),
    );
  }, []);

  const resetStaffTimer = useCallback(() => {
    const runtime = staffRuntimeRef.current;
    runtime.presentTrackIds = [];
    runtime.missingSeconds = 0;
    runtime.alert = false;
    staffTickRef.current = 0;
  }, []);

  const resetPolygonDraft = useCallback(() => {
    polygonDraftRef.current = [];
    polygonCursorRef.current = null;
    polygonDrawingRef.current = true;
    setPolygonDrawingState(true);
    setPolygonDraftCount(0);
  }, []);

  const resetVisualState = useCallback(() => {
    eventCooldownRef.current.clear();
    statsFeatureRef.current = null;
    lastSceneRef.current = null;
    fpsResetRef.current = true;
    objectTrackerRef.current?.reset();
    clearFaceTracking();
    faceApiResultRef.current = null;
    faceApiEpochRef.current += 1;
    heatGridRef.current.fill(0);
    heatTimeRef.current = 0;
    resetSeatRuntime();
    resetWaiting();
    resetCrowd();
    resetMissingRuntime();
    headResultRef.current = null;
    headEpochRef.current += 1;
    intrusionRuntimeRef.current.clear();
    intrusionTickRef.current = 0;
    setIntrusionAlerts([]);
    resetStaffTimer();
    resetPolygonDraft();
    setActiveRecognitions([]);
    setBlacklistAlerts([]);
    publishStaffStatus();
    paintRef.current();
    setStats(EMPTY_STATS);
  }, [
    clearFaceTracking,
    publishStaffStatus,
    resetCrowd,
    resetMissingRuntime,
    resetPolygonDraft,
    resetSeatRuntime,
    resetStaffTimer,
    resetWaiting,
  ]);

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
    faceApiResultRef.current = null;
    faceApiEpochRef.current += 1;
    heatGridRef.current.fill(0);
    heatTimeRef.current = 0;
    resetSeatRuntime();
    resetWaiting();
    resetCrowd();
    clearMissingState();
    headResultRef.current = null;
    headEpochRef.current += 1;
    intrusionRuntimeRef.current.clear();
    intrusionTickRef.current = 0;
    setIntrusionAlerts([]);
    resetStaffTimer();
    resetPolygonDraft();
    setActiveRecognitions([]);
    setBlacklistAlerts([]);
    publishStaffStatus();
    paintRef.current();
    setStats(EMPTY_STATS);
  }, [
    clearFaceTracking,
    clearMissingState,
    publishStaffStatus,
    resetCrowd,
    resetPolygonDraft,
    resetSeatRuntime,
    resetStaffTimer,
    resetWaiting,
  ]);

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
      setCameraCapabilities(null);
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
            // Ask for the best the camera can deliver; a camera reports its
            // actual stream size below, which drives the Low / Mid / Max tier.
            width: { ideal: 1920 },
            height: { ideal: 1080 },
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

        // Read the camera's own reported maximum resolution when available.
        try {
          const track = stream.getVideoTracks()[0];
          const caps = track?.getCapabilities?.() as
            | {
                width?: { max?: number };
                height?: { max?: number };
              }
            | undefined;
          const maxWidth =
            typeof caps?.width?.max === "number" ? caps.width.max : null;
          const maxHeight =
            typeof caps?.height?.max === "number" ? caps.height.max : null;
          setCameraCapabilities(
            maxWidth !== null || maxHeight !== null
              ? { maxWidth, maxHeight }
              : null,
          );
        } catch {
          setCameraCapabilities(null);
        }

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
        if (activeFeatureRef.current === "attendance") {
          closeAttendanceSessions();
        }
      } else {
        fpsResetRef.current = true;
        objectTrackerRef.current?.reset();
        clearFaceTracking();
        faceApiResultRef.current = null;
        faceApiEpochRef.current += 1;
        resetSeatRuntime();
        resetWaiting();
        resetCrowd();
        resetMissingRuntime();
        intrusionRuntimeRef.current.clear();
        intrusionTickRef.current = 0;
        setIntrusionAlerts([]);
        resetStaffTimer();
        publishStaffStatus();
        void video.play().catch(() => undefined);
      }
    }

    pushEvents([
      { tone: next ? "amber" : "green", text: next ? "Feed paused" : "Feed resumed" },
    ]);
  }, [
    clearFaceTracking,
    closeAttendanceSessions,
    publishStaffStatus,
    pushEvents,
    resetCrowd,
    resetMissingRuntime,
    resetSeatRuntime,
    resetStaffTimer,
    resetWaiting,
  ]);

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

      // Leaving Attendance closes any open check-in sessions so time paused on
      // other pages is not counted as time inside the premises.
      if (activeFeatureRef.current === "attendance") {
        closeAttendanceSessions();
      }

      // The webcam stream is shared by every capability, so switching features
      // only resets the canvas and swaps the model. getUserMedia is not called
      // again and the live feed keeps running.
      activeFeatureRef.current = feature;
      resetVisualState();
      setActiveFeature(feature);
      if (feature === "attendance") publishAttendance();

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

      faceEnrollingRef.current = false;
      setFaceEnrollingState(false);
      setPendingRegistration(null);
      setPhotoError(null);

      if (feature === "health") {
        healthPendingBaselineRef.current = true;
        healthCandidateRef.current = null;
        healthRef.current = EMPTY_HEALTH;
        setHealth(EMPTY_HEALTH);
      }

      if (feature === "missing") {
        // Marking is the entry step; an existing marked object can be re-marked
        // from the toolbar above the feed.
        const nextDrawing = missingAreaRef.current === null;
        missingDrawingRef.current = nextDrawing;
        setMissingDrawingState(nextDrawing);
      }
      missingDraftRef.current = null;
      missingDraftStartRef.current = null;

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
                      : feature === "crowd"
                        ? "Crowd Detection enabled"
                        : feature === "missing"
                          ? "Missing Object enabled"
                          : feature === "deepsort"
                        ? "DeepSORT Tracking enabled"
                        : feature === "blacklist"
                          ? "Blacklist enabled"
                          : feature === "intrusion"
                            ? "Intrusion enabled"
                            : feature === "staff"
                              ? "Staff Missing enabled"
                              : feature === "attendance"
                                ? "Attendance enabled"
                                : feature === "facerec"
                                  ? "Face Recognition enabled"
                                  : feature === "face"
                                    ? "Face Detection enabled"
                                    : "Object Detection enabled";
      pushEvents([{ tone: "amber", text }]);
    },
    [
      closeAttendanceSessions,
      publishAttendance,
      pushEvents,
      resetVisualState,
    ],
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

  const setCrowdLimit = useCallback(
    (limit: number) => {
      const next = clampCrowdLimit(limit);
      if (next === crowdLimitRef.current) return;
      crowdLimitRef.current = next;
      setCrowdLimitState(next);
      const count = crowdCountRef.current;
      const alert = count > next;
      // The next head result also fires the alert / cleared event when the
      // limit changes the state; update the published status right away.
      setCrowdStatus((previous) => ({ ...previous, limit: next, alert }));
      paintRef.current();
      pushEvents([{ tone: "amber", text: `Crowd limit set to ${next}` }]);
    },
    [pushEvents],
  );

  const toggleMissingDrawing = useCallback(() => {
    const next = !missingDrawingRef.current;
    missingDrawingRef.current = next;
    setMissingDrawingState(next);
    if (!next) {
      missingDraftRef.current = null;
      missingDraftStartRef.current = null;
      paintRef.current();
    }
  }, []);

  const beginMissingDraft = useCallback((x: number, y: number) => {
    if (
      activeFeatureRef.current !== "missing" ||
      !missingDrawingRef.current ||
      cameraModeRef.current !== "live"
    ) {
      return;
    }
    const sx = clamp01(x);
    const sy = clamp01(y);
    missingDraftStartRef.current = { x: sx, y: sy };
    missingDraftRef.current = { id: 0, x: sx, y: sy, w: 0, h: 0 };
    paintRef.current();
  }, []);

  const updateMissingDraft = useCallback((x: number, y: number) => {
    const start = missingDraftStartRef.current;
    if (!start || !missingDraftRef.current) return;
    const cx = clamp01(x);
    const cy = clamp01(y);
    missingDraftRef.current = {
      id: 0,
      x: Math.min(start.x, cx),
      y: Math.min(start.y, cy),
      w: Math.abs(cx - start.x),
      h: Math.abs(cy - start.y),
    };
    paintRef.current();
  }, []);

  const endMissingDraft = useCallback(() => {
    const draft = missingDraftRef.current;
    if (!draft) return;
    missingDraftRef.current = null;
    missingDraftStartRef.current = null;

    if (draft.w < MIN_MISSING_SIZE || draft.h < MIN_MISSING_SIZE) {
      paintRef.current();
      pushEvents([
        { tone: "amber", text: "Box too small — drag around the whole object" },
      ]);
      return;
    }

    const video = videoRef.current;
    const size = canvasSizeRef.current;
    const reference =
      video && size.width > 0 && size.height > 0
        ? captureObjectReference(
            video,
            draft,
            size.width,
            size.height,
            mirrorCameraRef.current,
          )
        : null;
    if (!reference) {
      paintRef.current();
      pushEvents([
        { tone: "amber", text: "Camera frame not ready — try marking again" },
      ]);
      return;
    }

    const id = nextMissingIdRef.current;
    nextMissingIdRef.current += 1;
    const area: RoiRect = {
      id,
      x: draft.x,
      y: draft.y,
      w: draft.w,
      h: draft.h,
    };
    missingAreaRef.current = area;
    missingRuntimeRef.current = {
      reference: reference.patch,
      thumbnail: reference.thumbnail,
      edges: reference.edges,
      matchPercent: 100,
      alert: false,
      missingSinceMs: null,
    };
    setMissingArea(area);
    setMissingStatus({
      status: "watching",
      matchPercent: 100,
      thumbnail: reference.thumbnail,
    });
    missingDrawingRef.current = false;
    setMissingDrawingState(false);
    paintRef.current();
    pushEvents([{ tone: "green", text: "Object marked · watching marked box" }]);
  }, [pushEvents]);

  const cancelMissingDraft = useCallback(() => {
    missingDraftRef.current = null;
    missingDraftStartRef.current = null;
    paintRef.current();
  }, []);

  const clearMissingObject = useCallback(() => {
    if (!missingAreaRef.current) return;
    clearMissingState();
    paintRef.current();
    pushEvents([{ tone: "amber", text: "Marked object cleared" }]);
  }, [clearMissingState, pushEvents]);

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

  const persistBlacklist = useCallback((people: BlacklistPerson[]) => {
    try {
      window.localStorage.setItem(BLACKLIST_KEY, JSON.stringify(people));
    } catch {
      // Ignore unavailable storage; the blacklist still works for this session.
    }
  }, []);

  // Load people and blacklisted faces saved in this browser, deferred so
  // hydration stays clean.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(REGISTERED_PEOPLE_KEY);
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const loaded: RegisteredPerson[] = [];
            for (const item of parsed) {
              if (!item || typeof item !== "object") continue;
              const record = item as Partial<RegisteredPerson>;
              if (
                typeof record.id !== "string" ||
                typeof record.name !== "string" ||
                typeof record.thumbnail !== "string" ||
                !Array.isArray(record.descriptor) ||
                record.descriptor.length < MIN_FACE_DESCRIPTOR_LENGTH ||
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
                source: record.source === "feed" ? "feed" : "photo",
              });
            }
            if (loaded.length > 0) {
              registeredPeopleRef.current = loaded;
              setRegisteredPeople(loaded);
            }
          }
        }

        const rawBlacklist = window.localStorage.getItem(BLACKLIST_KEY);
        if (rawBlacklist) {
          const parsed: unknown = JSON.parse(rawBlacklist);
          if (Array.isArray(parsed)) {
            const loaded: BlacklistPerson[] = [];
            for (const item of parsed) {
              if (!item || typeof item !== "object") continue;
              const record = item as Partial<BlacklistPerson>;
              if (
                typeof record.id !== "string" ||
                typeof record.name !== "string" ||
                typeof record.thumbnail !== "string" ||
                !Array.isArray(record.descriptor) ||
                record.descriptor.length < MIN_FACE_DESCRIPTOR_LENGTH ||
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
              blacklistRef.current = loaded;
              setBlacklistPeople(loaded);
            }
          }
        }
      } catch {
        // Ignore malformed or unavailable storage; the demo still works.
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const clearPhotoError = useCallback(() => {
    setPhotoError(null);
  }, []);

  const handleFacePhoto = useCallback(
    (file: File, target: "people" | "blacklist") => {
      if (photoBusyRef.current) return;
      const session = faceApiRef.current;
      if (!session) {
        setPhotoError("Face recognition isn't ready yet. Wait a moment and try again.");
        pushEvents([{ tone: "amber", text: "Face recognition is still loading" }]);
        return;
      }
      if (!file.type.startsWith("image/")) {
        setPhotoError("Choose an image file (JPG, PNG or WebP).");
        return;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        setPhotoError("That image is too large. Choose a photo under 12 MB.");
        return;
      }

      photoBusyRef.current = true;
      setPhotoProcessing(true);
      setPhotoError(null);
      setPendingRegistration(null);

      void (async () => {
        try {
          const image = await imageFromFile(file);
          try {
            const faces = await session.detectPhoto(image);
            const face = largestFace(faces);
            if (!face) {
              setPhotoError(
                "No face found in that photo. Try a clear, front-facing photo.",
              );
              pushEvents([
                { tone: "amber", text: `No face found in ${file.name}` },
              ]);
              return;
            }
            const thumbnail = captureFaceThumbnail(
              image,
              image.naturalWidth,
              image.naturalHeight,
              face.box,
              false,
            );
            if (!thumbnail) {
              setPhotoError("Couldn't read that photo. Try another image.");
              return;
            }
            pendingRegIdRef.current += 1;
            const suggested = file.name
              .replace(/\.[^.]+$/, "")
              .replace(/[_-]+/g, " ")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 24);
            setPendingRegistration({
              id: pendingRegIdRef.current,
              descriptor: face.descriptor,
              thumbnail,
              source: "photo",
              target,
              suggestedName: suggested || undefined,
            });
            faceEnrollingRef.current = false;
            setFaceEnrollingState(false);
            pushEvents([
              { tone: "amber", text: `Face found in ${file.name} — enter a name` },
            ]);
          } finally {
            URL.revokeObjectURL(image.src);
          }
        } catch (error) {
          console.error("Reading the uploaded photo failed.", error);
          setPhotoError("Couldn't process that photo. Try another image.");
        } finally {
          photoBusyRef.current = false;
          setPhotoProcessing(false);
        }
      })();
    },
    [pushEvents],
  );

  const handleAttendancePhotos = useCallback(
    (files: File[]) => {
      if (files.length === 0 || photoBusyRef.current) return;
      const session = faceApiRef.current;
      if (!session) {
        setPhotoError(
          "Face recognition isn't ready yet. Wait a moment and try again.",
        );
        pushEvents([{ tone: "amber", text: "Face recognition is still loading" }]);
        return;
      }

      photoBusyRef.current = true;
      setPhotoProcessing(true);
      setPhotoError(null);
      setPendingRegistration(null);

      void (async () => {
        const addedNames: string[] = [];
        const failed: string[] = [];
        try {
          for (const file of files) {
            if (!file.type.startsWith("image/")) {
              failed.push(`${file.name} (not an image)`);
              continue;
            }
            if (file.size > MAX_PHOTO_BYTES) {
              failed.push(`${file.name} (too large)`);
              continue;
            }
            try {
              const image = await imageFromFile(file);
              try {
                const faces = await session.detectPhoto(image);
                const face = largestFace(faces);
                if (!face) {
                  failed.push(`${file.name} (no face found)`);
                  continue;
                }
                const thumbnail = captureFaceThumbnail(
                  image,
                  image.naturalWidth,
                  image.naturalHeight,
                  face.box,
                  false,
                );
                if (!thumbnail) {
                  failed.push(`${file.name} (unreadable)`);
                  continue;
                }
                const cleaned = file.name
                  .replace(/\.[^.]+$/, "")
                  .replace(/[_\-.]+/g, " ")
                  .replace(/\s+/g, " ")
                  .trim()
                  .slice(0, 24);
                const name = cleaned
                  ? cleaned.replace(/\b\w/g, (char) => char.toUpperCase())
                  : `Person ${registeredPeopleRef.current.length + 1}`;

                const list = [...registeredPeopleRef.current];
                const existingIndex = list.findIndex(
                  (person) => person.name.toLowerCase() === name.toLowerCase(),
                );
                let targetId: string;
                if (existingIndex >= 0) {
                  list[existingIndex] = {
                    ...list[existingIndex],
                    name,
                    descriptor: face.descriptor,
                    thumbnail,
                    source: "photo",
                  };
                  targetId = list[existingIndex].id;
                } else {
                  personIdRef.current += 1;
                  targetId = `person-${Date.now().toString(36)}-${personIdRef.current}`;
                  list.push({
                    id: targetId,
                    name,
                    descriptor: face.descriptor,
                    thumbnail,
                    source: "photo",
                  });
                }
                registeredPeopleRef.current = list;
                setRegisteredPeople(list);
                for (const [trackId, binding] of [
                  ...faceBindingsRef.current.entries(),
                ]) {
                  if (binding.personId === targetId) {
                    faceBindingsRef.current.delete(trackId);
                  }
                }
                addedNames.push(name);
              } finally {
                URL.revokeObjectURL(image.src);
              }
            } catch (error) {
              console.error("Adding an attendance photo failed.", error);
              failed.push(`${file.name} (couldn't read)`);
            }
          }

          if (addedNames.length > 0) {
            persistPeople(registeredPeopleRef.current);
            faceMatchHitsRef.current.clear();
            publishAttendance();
            pushEvents(
              addedNames.slice(0, 4).map((name) => ({
                tone: "green" as const,
                text: `Added to attendance: ${name}`,
              })),
            );
          }
          if (failed.length > 0) {
            setPhotoError(
              `Couldn't add: ${failed.slice(0, 3).join(", ")}${
                failed.length > 3 ? ` (+${failed.length - 3} more)` : ""
              }`,
            );
          }
        } finally {
          photoBusyRef.current = false;
          setPhotoProcessing(false);
        }
      })();
    },
    [persistPeople, publishAttendance, pushEvents],
  );

  const startFaceEnrollment = useCallback(() => {
    const feature = activeFeatureRef.current;
    if (feature !== "facerec" && feature !== "blacklist") return;

    setPendingRegistration(null);
    setPhotoError(null);
    faceEnrollingRef.current = true;
    setFaceEnrollingState(true);
    pushEvents([{ tone: "amber", text: "Registration mode — click a face" }]);
  }, [pushEvents]);

  const cancelFaceEnrollment = useCallback(() => {
    faceEnrollingRef.current = false;
    setFaceEnrollingState(false);
  }, []);

  const captureFaceAt = useCallback(
    (nx: number, ny: number) => {
      const feature = activeFeatureRef.current;
      if (
        !faceEnrollingRef.current ||
        (feature !== "facerec" && feature !== "blacklist")
      ) {
        return;
      }

      const video = videoRef.current;
      const session = faceApiRef.current;
      const size = canvasSizeRef.current;
      if (!video || !session || size.width <= 0 || size.height <= 0) {
        pushEvents([
          { tone: "amber", text: "Face recognition is still loading — try again" },
        ]);
        return;
      }
      const target: "people" | "blacklist" =
        feature === "blacklist" ? "blacklist" : "people";

      void (async () => {
        try {
          const faces = await session.detect(video);
          if (faces.length === 0) {
            pushEvents([{ tone: "amber", text: "No face in frame — try again" }]);
            return;
          }

          let chosen: DetectedFace | null = null;
          let chosenInside = false;
          let chosenDistance = Number.POSITIVE_INFINITY;
          let bestRank = Number.POSITIVE_INFINITY;
          for (const face of faces) {
            const rect = detectionRectInDisplay(
              {
                originX: face.box.x,
                originY: face.box.y,
                width: face.box.width,
                height: face.box.height,
                angle: 0,
              },
              size.width,
              size.height,
              video.videoWidth,
              video.videoHeight,
              mirrorCameraRef.current,
            );
            const cx = rect.x + rect.w / 2;
            const cy = rect.y + rect.h / 2;
            const inside =
              nx >= rect.x &&
              nx <= rect.x + rect.w &&
              ny >= rect.y &&
              ny <= rect.y + rect.h;
            const distance = Math.hypot(nx - cx, ny - cy);
            const rank = inside ? distance : 1 + distance;
            if (rank < bestRank) {
              bestRank = rank;
              chosen = face;
              chosenInside = inside;
              chosenDistance = distance;
            }
          }

          if (!chosen || (!chosenInside && chosenDistance > 0.18)) {
            pushEvents([
              { tone: "amber", text: "Click directly on a face to capture it" },
            ]);
            return;
          }

          const thumbnail = captureFaceThumbnail(
            video,
            video.videoWidth,
            video.videoHeight,
            chosen.box,
            mirrorCameraRef.current,
          );
          if (!thumbnail) {
            pushEvents([
              { tone: "amber", text: "Could not capture that face — try again" },
            ]);
            return;
          }

          pendingRegIdRef.current += 1;
          setPendingRegistration({
            id: pendingRegIdRef.current,
            descriptor: chosen.descriptor,
            thumbnail,
            source: "feed",
            target,
          });
          faceEnrollingRef.current = false;
          setFaceEnrollingState(false);
          pushEvents([{ tone: "amber", text: "Face captured — enter a name" }]);
        } catch (error) {
          console.error("Capturing a face from the feed failed.", error);
          pushEvents([
            { tone: "amber", text: "Could not capture that face — try again" },
          ]);
        }
      })();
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

      setPendingRegistration(null);
      setFaceEnrollingState(false);
      faceEnrollingRef.current = false;
      faceMatchHitsRef.current.clear();

      if (pendingRegistration.target === "blacklist") {
        const list = [...blacklistRef.current];
        const existingIndex = list.findIndex(
          (person) => person.name.toLowerCase() === name.toLowerCase(),
        );
        let targetId: string;
        if (existingIndex >= 0) {
          list[existingIndex] = {
            ...list[existingIndex],
            name,
            descriptor: pendingRegistration.descriptor,
            thumbnail: pendingRegistration.thumbnail,
          };
          targetId = list[existingIndex].id;
        } else {
          personIdRef.current += 1;
          targetId = `blacklist-${Date.now().toString(36)}-${personIdRef.current}`;
          list.push({
            id: targetId,
            name,
            descriptor: pendingRegistration.descriptor,
            thumbnail: pendingRegistration.thumbnail,
          });
        }
        blacklistRef.current = list;
        setBlacklistPeople(list);
        persistBlacklist(list);
        for (const [trackId, binding] of [...faceBindingsRef.current.entries()]) {
          if (binding.personId === targetId) faceBindingsRef.current.delete(trackId);
        }
        pushEvents([
          {
            tone: "red",
            text:
              existingIndex >= 0
                ? `Blacklist updated: ${name}`
                : `Added to blacklist: ${name}`,
          },
        ]);
        return;
      }

      const list = [...registeredPeopleRef.current];
      const existingIndex = list.findIndex(
        (person) => person.name.toLowerCase() === name.toLowerCase(),
      );
      let targetId: string;
      if (existingIndex >= 0) {
        list[existingIndex] = {
          ...list[existingIndex],
          name,
          descriptor: pendingRegistration.descriptor,
          thumbnail: pendingRegistration.thumbnail,
          source: pendingRegistration.source,
        };
        targetId = list[existingIndex].id;
      } else {
        personIdRef.current += 1;
        targetId = `person-${Date.now().toString(36)}-${personIdRef.current}`;
        list.push({
          id: targetId,
          name,
          descriptor: pendingRegistration.descriptor,
          thumbnail: pendingRegistration.thumbnail,
          source: pendingRegistration.source,
        });
      }

      registeredPeopleRef.current = list;
      setRegisteredPeople(list);
      persistPeople(list);
      for (const [trackId, binding] of [...faceBindingsRef.current.entries()]) {
        if (binding.personId === targetId) faceBindingsRef.current.delete(trackId);
      }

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
    [pendingRegistration, persistBlacklist, persistPeople, pushEvents],
  );

  const removeRegisteredPerson = useCallback(
    (id: string) => {
      const person = registeredPeopleRef.current.find((item) => item.id === id);
      if (!person) return;

      const list = registeredPeopleRef.current.filter((item) => item.id !== id);
      registeredPeopleRef.current = list;
      setRegisteredPeople(list);
      persistPeople(list);

      for (const [trackId, binding] of [...faceBindingsRef.current.entries()]) {
        if (binding.personId === id) faceBindingsRef.current.delete(trackId);
      }
      faceMatchHitsRef.current.clear();
      attendanceRef.current.delete(id);
      publishAttendance();
      pushEvents([{ tone: "amber", text: `Person removed: ${person.name}` }]);
    },
    [persistPeople, publishAttendance, pushEvents],
  );

  const removeBlacklistPerson = useCallback(
    (id: string) => {
      const person = blacklistRef.current.find((item) => item.id === id);
      if (!person) return;
      const list = blacklistRef.current.filter((item) => item.id !== id);
      blacklistRef.current = list;
      setBlacklistPeople(list);
      persistBlacklist(list);

      for (const [trackId, binding] of [...faceBindingsRef.current.entries()]) {
        if (binding.personId === id) faceBindingsRef.current.delete(trackId);
      }
      faceMatchHitsRef.current.clear();
      setBlacklistAlerts((current) =>
        current.filter((item) => item.personId !== id),
      );
      pushEvents([{ tone: "amber", text: `Removed from blacklist: ${person.name}` }]);
    },
    [persistBlacklist, pushEvents],
  );

  // ----- DeepSORT capture search and polygon areas -----

  const applyCaptureSearch = useCallback((descriptor?: number[] | null) => {
    const active =
      descriptor === undefined ? captureSearchDescriptorRef.current : descriptor;
    if (!active) {
      setCaptureSearch((current) => ({ ...current, matches: [] }));
      return;
    }
    const matches: CaptureMatch[] = [];
    for (const capture of capturesRef.current) {
      const distance = euclideanDistance(active, capture.descriptor);
      if (distance <= FACE_MATCH_DISTANCE) {
        matches.push({ capture, accuracy: accuracyFromDistance(distance) });
      }
    }
    matches.sort((a, b) => b.capture.capturedAt - a.capture.capturedAt);
    setCaptureSearch((current) => ({ ...current, matches }));
  }, []);

  const clearCaptureSearch = useCallback(() => {
    captureSearchDescriptorRef.current = null;
    setCaptureSearch(EMPTY_CAPTURE_SEARCH);
  }, []);

  const clearCaptures = useCallback(() => {
    if (capturesRef.current.length === 0) return;
    capturesRef.current = [];
    setCaptures([]);
    setCaptureSearch((current) => ({ ...current, matches: [] }));
    pushEvents([{ tone: "amber", text: "Captured faces cleared" }]);
  }, [pushEvents]);

  const searchCapturedFaces = useCallback(
    (file: File) => {
      const session = faceApiRef.current;
      if (!session) {
        setCaptureSearch({
          status: "error",
          thumbnail: null,
          error: "Face recognition isn't ready yet. Try again in a moment.",
          matches: [],
        });
        return;
      }
      if (!file.type.startsWith("image/")) {
        setCaptureSearch({
          status: "error",
          thumbnail: null,
          error: "Choose an image file (JPG, PNG or WebP).",
          matches: [],
        });
        return;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        setCaptureSearch({
          status: "error",
          thumbnail: null,
          error: "That image is too large. Choose a photo under 12 MB.",
          matches: [],
        });
        return;
      }

      setCaptureSearch({
        status: "processing",
        thumbnail: null,
        error: null,
        matches: [],
      });

      void (async () => {
        try {
          const image = await imageFromFile(file);
          try {
            const faces = await session.detectPhoto(image);
            const face = largestFace(faces);
            if (!face) {
              captureSearchDescriptorRef.current = null;
              setCaptureSearch({
                status: "error",
                thumbnail: null,
                error:
                  "No face found in that photo. Try a clear, front-facing photo.",
                matches: [],
              });
              return;
            }
            const thumbnail = captureFaceThumbnail(
              image,
              image.naturalWidth,
              image.naturalHeight,
              face.box,
              false,
            );
            captureSearchDescriptorRef.current = face.descriptor;
            const matches: CaptureMatch[] = [];
            for (const capture of capturesRef.current) {
              const distance = euclideanDistance(face.descriptor, capture.descriptor);
              if (distance <= FACE_MATCH_DISTANCE) {
                matches.push({ capture, accuracy: accuracyFromDistance(distance) });
              }
            }
            matches.sort((a, b) => b.capture.capturedAt - a.capture.capturedAt);
            setCaptureSearch({
              status: "ready",
              thumbnail,
              error: null,
              matches,
            });
            pushEvents([
              {
                tone: "green",
                text: `Photo search: ${matches.length} ${matches.length === 1 ? "match" : "matches"} in captured faces`,
              },
            ]);
          } finally {
            URL.revokeObjectURL(image.src);
          }
        } catch (error) {
          console.error("Searching captured faces failed.", error);
          setCaptureSearch({
            status: "error",
            thumbnail: null,
            error: "Couldn't process that photo. Try another image.",
            matches: [],
          });
        }
      })();
    },
    [pushEvents],
  );

  const togglePolygonDrawing = useCallback(() => {
    const feature = activeFeatureRef.current;
    if (feature !== "intrusion" && feature !== "staff") return;
    const next = !polygonDrawingRef.current;
    polygonDrawingRef.current = next;
    setPolygonDrawingState(next);
    polygonDraftRef.current = [];
    polygonCursorRef.current = null;
    setPolygonDraftCount(0);
    paintRef.current();
  }, []);

  const addPolygonPoint = useCallback(
    (x: number, y: number) => {
      const feature = activeFeatureRef.current;
      if (feature !== "intrusion" && feature !== "staff") return;
      if (
        !polygonDrawingRef.current ||
        cameraModeRef.current !== "live" ||
        pausedRef.current
      ) {
        return;
      }
      const draft = polygonDraftRef.current;
      if (draft.length >= MAX_POLYGON_POINTS) {
        pushEvents([
          {
            tone: "amber",
            text: `Point limit reached (${MAX_POLYGON_POINTS}) — finish the area`,
          },
        ]);
        return;
      }
      draft.push({ x: clamp01(x), y: clamp01(y) });
      polygonCursorRef.current = draft[draft.length - 1];
      setPolygonDraftCount(draft.length);
      paintRef.current();
    },
    [pushEvents],
  );

  const updatePolygonCursor = useCallback((x: number, y: number) => {
    const feature = activeFeatureRef.current;
    if (feature !== "intrusion" && feature !== "staff") return;
    if (!polygonDrawingRef.current || polygonDraftRef.current.length === 0) {
      return;
    }
    polygonCursorRef.current = { x: clamp01(x), y: clamp01(y) };
    paintRef.current();
  }, []);

  const undoPolygonPoint = useCallback(() => {
    const draft = polygonDraftRef.current;
    if (draft.length === 0) return;
    draft.pop();
    polygonCursorRef.current = draft[draft.length - 1] ?? null;
    setPolygonDraftCount(draft.length);
    paintRef.current();
  }, []);

  const finishPolygon = useCallback(() => {
    const feature = activeFeatureRef.current;
    if (feature !== "intrusion" && feature !== "staff") return;
    const draft = polygonDraftRef.current;
    if (draft.length < 3) {
      pushEvents([
        { tone: "amber", text: "Add at least 3 points to mark the area" },
      ]);
      return;
    }
    if (
      feature === "intrusion" &&
      intrusionAreasRef.current.length >= MAX_INTRUSION_AREAS
    ) {
      pushEvents([
        { tone: "amber", text: `Area limit reached (${MAX_INTRUSION_AREAS})` },
      ]);
      return;
    }

    nextPolygonIdRef.current += 1;
    const area: RoiPolygon = {
      id: nextPolygonIdRef.current,
      points: draft.map((point) => ({ ...point })),
    };
    polygonDraftRef.current = [];
    polygonCursorRef.current = null;
    polygonDrawingRef.current = false;
    setPolygonDrawingState(false);
    setPolygonDraftCount(0);

    if (feature === "intrusion") {
      const next = [...intrusionAreasRef.current, area];
      intrusionAreasRef.current = next;
      setIntrusionAreas(next);
      intrusionRuntimeRef.current.set(area.id, {
        trackIds: [],
        missingSeconds: 0,
        announced: false,
      });
      intrusionTickRef.current = 0;
      pushEvents([
        { tone: "green", text: `Intrusion area ${next.length} marked` },
      ]);
    } else {
      staffAreaRef.current = area;
      setStaffArea(area);
      const runtime = staffRuntimeRef.current;
      runtime.presentTrackIds = [];
      runtime.missingSeconds = 0;
      runtime.alert = false;
      runtime.lastSeen = null;
      staffTickRef.current = 0;
      publishStaffStatus();
      pushEvents([{ tone: "green", text: "Designated area marked" }]);
    }
    paintRef.current();
  }, [publishStaffStatus, pushEvents]);

  const clearPolygons = useCallback(() => {
    const feature = activeFeatureRef.current;
    if (feature !== "intrusion" && feature !== "staff") return;
    polygonDraftRef.current = [];
    polygonCursorRef.current = null;
    polygonDrawingRef.current = true;
    setPolygonDrawingState(true);
    setPolygonDraftCount(0);

    if (feature === "intrusion") {
      if (intrusionAreasRef.current.length === 0) {
        paintRef.current();
        return;
      }
      intrusionAreasRef.current = [];
      setIntrusionAreas([]);
      intrusionRuntimeRef.current.clear();
      intrusionTickRef.current = 0;
      setIntrusionAlerts([]);
      pushEvents([{ tone: "amber", text: "All intrusion areas cleared" }]);
    } else {
      if (staffAreaRef.current === null) {
        paintRef.current();
        return;
      }
      staffAreaRef.current = null;
      setStaffArea(null);
      resetStaffTimer();
      publishStaffStatus();
      pushEvents([{ tone: "amber", text: "Designated area cleared" }]);
    }
    paintRef.current();
  }, [publishStaffStatus, pushEvents, resetStaffTimer]);

  const removeIntrusionArea = useCallback(
    (id: number) => {
      const existing = intrusionAreasRef.current;
      const next = existing.filter((area) => area.id !== id);
      if (next.length === existing.length) return;
      const index = existing.findIndex((area) => area.id === id);
      intrusionAreasRef.current = next;
      setIntrusionAreas(next);
      intrusionRuntimeRef.current.delete(id);
      intrusionTickRef.current = 0;
      setIntrusionAlerts((current) =>
        current.filter((item) => item.areaId !== id),
      );
      paintRef.current();
      pushEvents([
        { tone: "amber", text: `Intrusion area ${index + 1} removed` },
      ]);
    },
    [pushEvents],
  );

  const setStaffSeconds = useCallback(
    (seconds: number) => {
      if (!Number.isFinite(seconds)) return;
      const next = Math.max(
        MIN_STAFF_SECONDS,
        Math.min(MAX_STAFF_SECONDS, Math.round(seconds)),
      );
      if (next === staffSecondsRef.current) return;
      staffSecondsRef.current = next;
      setStaffSecondsState(next);
      const runtime = staffRuntimeRef.current;
      runtime.missingSeconds = 0;
      runtime.alert = false;
      staffTickRef.current = 0;
      publishStaffStatus();
      if (activeFeatureRef.current === "staff") paintRef.current();
    },
    [publishStaffStatus],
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
    setFaceApiStatus("loading");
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

    async function bootFaceApi(): Promise<boolean> {
      try {
        const session = await createFaceRecognitionSession();
        if (cancelled) return false;
        faceApiRef.current = session;
        setFaceApiStatus("ready");
        return true;
      } catch (error) {
        console.error("Failed to load face-api.js face recognition.", error);
        if (!cancelled) setFaceApiStatus("error");
        return false;
      }
    }

    async function bootModels() {
      const headPromise = bootHead();
      const faceApiPromise = bootFaceApi();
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
        const [headOk, faceApiOk] = await Promise.all([
          headPromise,
          faceApiPromise,
        ]);
        if ((headOk || faceApiOk) && !cancelled) {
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

      const [headOk, faceApiOk] = await Promise.all([
        headPromise,
        faceApiPromise,
      ]);
      if ((loadedAny || headOk || faceApiOk) && !cancelled) {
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
      faceApiRef.current = null;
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

  // face-api.js recognition loop: runs the Tiny Face Detector + 128-D
  // descriptor on live frames whenever a face feature needs matching.
  useEffect(() => {
    if (faceApiStatus !== "ready") return;
    let cancelled = false;
    let timer: number | null = null;
    let lastErrorLogAt = 0;

    const schedule = (delay: number) => {
      if (cancelled) return;
      timer = window.setTimeout(() => void step(), delay);
    };

    const step = async () => {
      if (cancelled) return;
      const feature = activeFeatureRef.current;
      const context = recognitionContextForFeature(feature);
      const session = faceApiRef.current;
      const video = videoRef.current;
      const wants =
        session !== null &&
        context !== null &&
        cameraModeRef.current === "live" &&
        !pausedRef.current;
      if (
        !wants ||
        !session ||
        !context ||
        !video ||
        video.readyState < 2 ||
        video.videoWidth === 0
      ) {
        schedule(140);
        return;
      }

      const epoch = faceApiEpochRef.current;
      const startedAt = performance.now();
      try {
        const faces = await session.detect(video);
        if (!cancelled && epoch === faceApiEpochRef.current) {
          faceApiSeqRef.current += 1;
          faceApiResultRef.current = {
            seq: faceApiSeqRef.current,
            context,
            faces,
            latency: performance.now() - startedAt,
          };
        }
      } catch (error) {
        if (startedAt - lastErrorLogAt > 4000) {
          lastErrorLogAt = startedAt;
          console.error("Face recognition failed for a frame.", error);
        }
      }
      const elapsed = performance.now() - startedAt;
      schedule(Math.max(20, FACE_API_INTERVAL_MS - elapsed));
    };

    schedule(0);
    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [faceApiStatus]);

  // Transparent JEZT watermark drawn straight onto the feed canvas, so it is
  // part of every painted frame even when the feed is cropped or captured.
  useEffect(() => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => {
      watermarkRef.current = image;
      paintRef.current();
    };
    image.src = BRAND_LOGO_COMPACT_SRC;
    return () => {
      image.onload = null;
    };
  }, []);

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
      if (usesHeadDetector(feature) && feature !== "crowd") {
        const timers: WaitOverlay["timers"] = {};
        for (const runtime of waitRuntimeRef.current.values()) {
          timers[runtime.trackId] = {
            text: formatWaitClock(runtime.elapsed),
            accent: "green",
          };
        }
        waitOverlay = { timers };
      }

      const crowdHeatUnderlay =
        feature === "crowd"
          ? (
              underlayContext: CanvasRenderingContext2D,
              width: number,
              height: number,
            ) => {
              paintHeatmapOverlay(
                underlayContext,
                width,
                height,
                crowdHeatGridRef.current,
              );
            }
          : null;

      let polygonOverlay: PolygonOverlay | null = null;
      if (feature === "intrusion") {
        const runtimes = intrusionRuntimeRef.current;
        polygonOverlay = {
          areas: intrusionAreasRef.current.map((area, index) => {
            const runtime = runtimes.get(area.id);
            const alert = (runtime?.trackIds.length ?? 0) > 0;
            return {
              id: area.id,
              points: area.points,
              tone: alert ? "red" : "amber",
              label: alert ? `Intrusion · Area ${index + 1}` : `Area ${index + 1}`,
            };
          }),
          draft: polygonDraftRef.current,
          cursor: polygonCursorRef.current,
        };
      } else if (feature === "staff") {
        const area = staffAreaRef.current;
        const runtime = staffRuntimeRef.current;
        const present = runtime.presentTrackIds.length > 0;
        polygonOverlay = {
          areas: area
            ? [
                {
                  id: area.id,
                  points: area.points,
                  tone: runtime.alert ? "red" : present ? "green" : "amber",
                  label: runtime.alert
                    ? "Staff missing"
                    : present
                      ? "Staff present"
                      : "Designated area",
                },
              ]
            : [],
          draft: polygonDraftRef.current,
          cursor: polygonCursorRef.current,
        };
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
        polygonOverlay,
        crowdHeatUnderlay,
      );

      if (activeFeatureRef.current === "heatmap") {
        paintHeatmapOverlay(
          context,
          size.width,
          size.height,
          heatGridRef.current,
        );
      }

      if (activeFeatureRef.current === "missing") {
        drawMissingObjectOverlay(
          context,
          size.width,
          size.height,
          missingAreaRef.current,
          missingDraftRef.current,
          missingRuntimeRef.current.edges,
          missingRuntimeRef.current.alert,
        );
      }

      // Transparent brand watermark in the bottom-right corner of the feed.
      // A soft white halo keeps the purple wordmark readable on dark video
      // without adding a background box.
      const watermark = watermarkRef.current;
      if (watermark && watermark.complete && watermark.naturalWidth > 0) {
        const compact = size.width < 520;
        const logoHeight = compact ? 18 : 23;
        const logoWidth =
          (watermark.naturalWidth / watermark.naturalHeight) * logoHeight;
        const pad = compact ? 10 : 16;
        const x = size.width - logoWidth - pad;
        const y = size.height - logoHeight - pad;
        context.save();
        context.globalAlpha = 0.92;
        context.shadowColor = "rgba(255,255,255,0.8)";
        context.shadowBlur = compact ? 6 : 9;
        context.shadowOffsetX = 0;
        context.shadowOffsetY = 0;
        context.drawImage(watermark, x, y, logoWidth, logoHeight);
        context.shadowColor = "transparent";
        context.shadowBlur = 0;
        context.drawImage(watermark, x, y, logoWidth, logoHeight);
        context.restore();

        // Larger, faint watermark centred on the feed as well.
        const centerWidth = Math.max(
          compact ? 108 : 150,
          Math.min(compact ? 190 : 300, size.width * (compact ? 0.34 : 0.36)),
        );
        const centerHeight =
          centerWidth * (watermark.naturalHeight / watermark.naturalWidth);
        const centerX = (size.width - centerWidth) / 2;
        const centerY = (size.height - centerHeight) / 2;
        context.save();
        context.globalAlpha = compact ? 0.3 : 0.34;
        context.shadowColor = "rgba(255,255,255,0.55)";
        context.shadowBlur = compact ? 8 : 14;
        context.shadowOffsetX = 0;
        context.shadowOffsetY = 0;
        context.drawImage(
          watermark,
          centerX,
          centerY,
          centerWidth,
          centerHeight,
        );
        context.restore();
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
    let lastMissingAt = 0;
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

    const updateCrowd = (
      tracked: TrackedDetection[],
      video: HTMLVideoElement,
    ) => {
      const count = tracked.length;
      const limit = crowdLimitRef.current;
      const alert = count > limit;

      // Rebuild the crowd density heat map fresh from the current head
      // positions on every head result, so clusters light up where people
      // gather. The heat map only appears once more than 2 people are in frame.
      if (count > CROWD_HEAT_MIN_PEOPLE) {
        const size = canvasSizeRef.current;
        const points: Array<{ x: number; y: number }> = [];
        if (size.width > 0 && size.height > 0) {
          for (const detection of tracked) {
            const bbox = detection.boundingBox;
            if (!bbox) continue;
            const center = detectionCenterInDisplay(
              bbox,
              size.width,
              size.height,
              video.videoWidth,
              video.videoHeight,
              mirrorCameraRef.current,
            );
            points.push({ x: center.x, y: center.y });
          }
        }
        fillCrowdHeat(crowdHeatGridRef.current, points);
      } else {
        crowdHeatGridRef.current.fill(0);
      }

      crowdCountRef.current = count;
      if (alert !== crowdAlertRef.current) {
        crowdAlertRef.current = alert;
        pushEvents([
          alert
            ? { tone: "red", text: crowdAlertText(count, limit) }
            : { tone: "green", text: `Crowd cleared · ${count} in frame` },
        ]);
      }
      publishCrowdStatus(count, alert);
    };

    const runMissingObjectCheck = (
      video: HTMLVideoElement,
      nowMs: number,
    ) => {
      const area = missingAreaRef.current;
      const runtime = missingRuntimeRef.current;
      const size = canvasSizeRef.current;
      if (!area || !runtime.reference || size.width <= 0 || size.height <= 0) {
        return;
      }
      const current = sampleObjectPatch(
        video,
        area,
        size.width,
        size.height,
        mirrorCameraRef.current,
      );
      if (!current) return;

      const diff = objectPatchDifference(runtime.reference, current);
      const percent = objectMatchPercent(diff);
      let statusChanged = false;

      if (runtime.alert) {
        if (diff <= OBJECT_RESTORE_DIFF) {
          runtime.alert = false;
          runtime.missingSinceMs = null;
          runtime.matchPercent = percent;
          statusChanged = true;
          pushEvents([
            {
              tone: "green",
              text: "Object back in place · Marked object detected again",
            },
          ]);
        }
      } else if (diff >= OBJECT_ALERT_DIFF) {
        if (runtime.missingSinceMs === null) runtime.missingSinceMs = nowMs;
        if (nowMs - runtime.missingSinceMs >= MISSING_OBJECT_GRACE_MS) {
          runtime.alert = true;
          runtime.missingSinceMs = null;
          runtime.matchPercent = percent;
          statusChanged = true;
          pushEvents([
            {
              tone: "red",
              text: "Object missing · Marked object removed from view",
            },
          ]);
        }
      } else {
        runtime.missingSinceMs = null;
      }

      if (statusChanged || Math.abs(percent - runtime.matchPercent) >= 2) {
        runtime.matchPercent = percent;
        publishMissingStatus();
      }
      paintRef.current();
    };

    const runIntrusion = (
      tracked: TrackedDetection[],
      video: HTMLVideoElement,
      nowMs: number,
    ): number[] => {
      const areas = intrusionAreasRef.current;
      const runtimes = intrusionRuntimeRef.current;
      const nowSeconds = nowMs / 1000;
      const previous = intrusionTickRef.current;
      const dt =
        previous > 0
          ? Math.max(0, Math.min(0.5, nowSeconds - previous))
          : 0;
      intrusionTickRef.current = nowSeconds;

      for (const id of [...runtimes.keys()]) {
        if (!areas.some((area) => area.id === id)) runtimes.delete(id);
      }
      if (areas.length === 0) return [];

      const size = canvasSizeRef.current;
      const alertTrackIds = new Set<number>();
      const events: Array<{ tone: EventTone; text: string }> = [];
      let changed = false;

      for (let index = 0; index < areas.length; index += 1) {
        const area = areas[index];
        let runtime = runtimes.get(area.id);
        if (!runtime) {
          runtime = { trackIds: [], missingSeconds: 0, announced: false };
          runtimes.set(area.id, runtime);
        }

        const inside: number[] = [];
        if (size.width > 0 && size.height > 0) {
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
            if (pointInPolygon(center.x, center.y, area.points)) {
              inside.push(detection.trackId);
            }
          }
        }

        const wasActive = runtime.trackIds.length > 0;
        if (inside.length > 0) {
          runtime.missingSeconds = 0;
          const known = new Set(runtime.trackIds);
          const added = inside.filter((id) => !known.has(id));
          runtime.trackIds = inside;
          if (added.length > 0) {
            for (const id of added) {
              events.push({
                tone: "red",
                text: `Intrusion detected · Person · ID ${formatTrackId(id)} · Area ${index + 1}`,
              });
            }
            changed = true;
          }
          runtime.announced = true;
          for (const id of inside) alertTrackIds.add(id);
        } else if (wasActive) {
          runtime.missingSeconds += dt;
          if (runtime.missingSeconds >= INTRUSION_CLEAR_GRACE_SECONDS) {
            runtime.trackIds = [];
            runtime.missingSeconds = 0;
            runtime.announced = false;
            changed = true;
            events.push({
              tone: "green",
              text: `Intrusion cleared · Area ${index + 1}`,
            });
          } else {
            for (const id of runtime.trackIds) alertTrackIds.add(id);
          }
        }
      }

      if (events.length > 0) pushEvents(events);
      if (changed) publishIntrusionAlerts();
      return [...alertTrackIds];
    };

    const runStaff = (
      tracked: TrackedDetection[],
      video: HTMLVideoElement,
      nowMs: number,
    ) => {
      const area = staffAreaRef.current;
      const runtime = staffRuntimeRef.current;
      const nowSeconds = nowMs / 1000;
      const previous = staffTickRef.current;
      const dt =
        previous > 0
          ? Math.max(0, Math.min(0.5, nowSeconds - previous))
          : 0;
      staffTickRef.current = nowSeconds;
      if (!area) return;

      const size = canvasSizeRef.current;
      const present: Array<{
        trackId: number;
        bbox: NonNullable<TrackedDetection["boundingBox"]>;
      }> = [];
      if (size.width > 0 && size.height > 0) {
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
          if (pointInPolygon(center.x, center.y, area.points)) {
            present.push({ trackId: detection.trackId, bbox });
          }
        }
      }

      const events: Array<{ tone: EventTone; text: string }> = [];
      if (present.length > 0) {
        runtime.missingSeconds = 0;
        const wasAlert = runtime.alert;
        runtime.alert = false;
        runtime.presentTrackIds = present.map((person) => person.trackId);
        const first = present[0];
        if (
          !runtime.lastSeen ||
          runtime.lastSeen.trackId !== first.trackId ||
          !runtime.lastSeen.thumbnail
        ) {
          runtime.lastSeen = {
            trackId: first.trackId,
            thumbnail: capturePersonThumbnail(
              video,
              first.bbox,
              mirrorCameraRef.current,
            ),
            timeLabel: formatClock(new Date()),
            seenAtMs: Date.now(),
          };
        } else {
          runtime.lastSeen.timeLabel = formatClock(new Date());
          runtime.lastSeen.seenAtMs = Date.now();
        }
        if (wasAlert) {
          events.push({
            tone: "green",
            text: "Staff present — missing alert cleared",
          });
        }
      } else {
        runtime.presentTrackIds = [];
        runtime.missingSeconds += dt;
        const threshold = staffSecondsRef.current;
        if (!runtime.alert && runtime.missingSeconds >= threshold) {
          runtime.alert = true;
          events.push({
            tone: "red",
            text: `Staff missing from designated area for ${formatSeconds(threshold)}`,
          });
        }
      }
      if (events.length > 0) pushEvents(events);
    };

    const updateAttendance = (trackedFaces: TrackedDetection[]) => {
      const now = Date.now();
      const bindings = faceBindingsRef.current;
      const active = new Map<string, { trackId: number; accuracy: number }>();
      for (const face of trackedFaces) {
        const binding = bindings.get(face.trackId);
        if (binding && !active.has(binding.personId)) {
          active.set(binding.personId, {
            trackId: face.trackId,
            accuracy: binding.accuracy,
          });
        }
      }

      const runtimes = attendanceRef.current;
      const people = registeredPeopleRef.current;
      for (const id of [...runtimes.keys()]) {
        if (!people.some((person) => person.id === id)) runtimes.delete(id);
      }

      const events: Array<{ tone: EventTone; text: string }> = [];
      for (const person of people) {
        let runtime = runtimes.get(person.id);
        if (!runtime) {
          runtime = {
            firstSeen: null,
            lastSeen: null,
            insideSince: null,
            insideMs: 0,
            sessions: 0,
            lastOut: null,
            lastActiveMs: null,
          };
          runtimes.set(person.id, runtime);
        }
        const hit = active.get(person.id);
        if (hit) {
          runtime.lastActiveMs = now;
          runtime.lastSeen = now;
          if (runtime.insideSince === null) {
            runtime.insideSince = now;
            runtime.sessions += 1;
            if (runtime.firstSeen === null) runtime.firstSeen = now;
            events.push({
              tone: "green",
              text: `Checked in: ${person.name} · ${formatClock(new Date(now))} · ${hit.accuracy}%`,
            });
          }
        } else if (
          runtime.insideSince !== null &&
          runtime.lastActiveMs !== null &&
          now - runtime.lastActiveMs >= ATTENDANCE_CHECKOUT_GRACE_MS
        ) {
          const durationMs = Math.max(0, now - runtime.insideSince);
          runtime.insideMs += durationMs;
          runtime.insideSince = null;
          runtime.lastOut = runtime.lastActiveMs;
          runtime.lastActiveMs = null;
          events.push({
            tone: "amber",
            text: `Checked out: ${person.name} · ${formatClock(new Date(now))} · ${formatSeconds(durationMs / 1000)}`,
          });
        }
      }
      if (events.length > 0) pushEvents(events);
    };

    let lastHeadSeq = -1;
    let lastFaceApiSeq = -1;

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

      // Missing Object needs no ML model: it compares the marked box with its
      // captured reference patch several times a second.
      if (feature === "missing") {
        if (now - lastMissingAt < MISSING_OBJECT_INTERVAL_MS) return;
        lastMissingAt = now;
        runMissingObjectCheck(video, now);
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
        // Person Waiting, Head Count and Crowd Detection use head detections
        // and give every head a stable track ID.
        const tracked = getTracker().update(allDetections, now / 1000);
        targets = tracked;
        newTrackEvents = collectNewTrackEvents(tracked);
      } else if (feature === "intrusion" || feature === "staff") {
        // Intrusion and Staff Missing track people only, ignoring the class filter.
        const persons = allDetections.filter(
          (detection) => detection.categories[0]?.categoryName === "person",
        );
        const tracked = getTracker().update(persons, now / 1000);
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

        lastSceneRef.current = null;
        paintRef.current();
      } else if (feature === "seat") {
        updateSeats(targets as TrackedDetection[], video, now);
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
        if (feature === "crowd") {
          updateCrowd(targets as TrackedDetection[], video);
        } else {
          updateWaiting(targets as TrackedDetection[], video, now);
        }
        lastSceneRef.current = {
          feature: "object",
          mode: "detect",
          detections: targets,
          sourceWidth: video.videoWidth,
          sourceHeight: video.videoHeight,
          mirrored: mirrorCameraRef.current,
        };
        paintRef.current();
      } else if (feature === "intrusion" || feature === "staff") {
        let alertTrackIds: number[] = [];
        if (feature === "intrusion") {
          alertTrackIds = runIntrusion(
            targets as TrackedDetection[],
            video,
            now,
          );
        } else {
          runStaff(targets as TrackedDetection[], video, now);
        }
        lastSceneRef.current = {
          feature: "object",
          mode: "detect",
          detections: targets,
          sourceWidth: video.videoWidth,
          sourceHeight: video.videoHeight,
          mirrored: mirrorCameraRef.current,
          alertTrackIds,
        };
        paintRef.current();
      } else {
        // Face tracks get stable IDs. face-api.js descriptors are compared
        // against registered people, blacklisted people, or used to fill the
        // DeepSORT capture gallery.
        let trackLabels: Record<number, FaceTrackLabel> | undefined;
        if (kind === "face") {
          const trackedFaces = getFaceTracker().update(targets, now / 1000);
          targets = trackedFaces;

          const context = recognitionContextForFeature(feature);
          const bindings = faceBindingsRef.current;
          const recognitionList: Array<{
            id: string;
            name: string;
            descriptor: number[];
          }> =
            context === "blacklist"
              ? blacklistRef.current
              : registeredPeopleRef.current;

          // Drop bindings whose person was removed from the relevant list.
          if (context !== "deepsort") {
            for (const [trackId, binding] of [...bindings.entries()]) {
              if (
                !recognitionList.some(
                  (person) => person.id === binding.personId,
                )
              ) {
                bindings.delete(trackId);
              }
            }
            if (recognitionList.length === 0) {
              bindings.clear();
              faceMatchHitsRef.current.clear();
            }
          }

          const result = faceApiResultRef.current;
          if (
            context &&
            result &&
            result.context === context &&
            result.seq !== lastFaceApiSeq
          ) {
            lastFaceApiSeq = result.seq;
            const claimed = new Set<number>();
            const events: Array<{ tone: EventTone; text: string }> = [];
            let capturesChanged = false;

            for (const face of trackedFaces) {
              const bbox = face.boundingBox;
              if (!bbox) continue;
              let bestIndex = -1;
              let bestOverlap = 0.2;
              for (let index = 0; index < result.faces.length; index += 1) {
                if (claimed.has(index)) continue;
                const overlap = boxIoU(
                  {
                    x: bbox.originX,
                    y: bbox.originY,
                    width: bbox.width,
                    height: bbox.height,
                  },
                  result.faces[index].box,
                );
                if (overlap > bestOverlap) {
                  bestOverlap = overlap;
                  bestIndex = index;
                }
              }
              if (bestIndex < 0) continue;
              claimed.add(bestIndex);
              const apiFace = result.faces[bestIndex];

              if (context === "deepsort") {
                // Capture every tracked face as a photo + embedding, at most
                // once every few seconds per track.
                const lastCapture =
                  lastCaptureAtRef.current.get(face.trackId) ?? 0;
                if (
                  lastCapture > 0 &&
                  now - lastCapture < CAPTURE_INTERVAL_MS
                ) {
                  continue;
                }
                lastCaptureAtRef.current.set(face.trackId, now);
                const thumbnail = captureFaceThumbnail(
                  video,
                  video.videoWidth,
                  video.videoHeight,
                  apiFace.box,
                  mirrorCameraRef.current,
                );
                if (!thumbnail) continue;
                captureIdRef.current += 1;
                const record: CaptureRecord = {
                  id: captureIdRef.current,
                  trackId: face.trackId,
                  capturedAt: Date.now(),
                  timeLabel: formatClock(new Date()),
                  descriptor: apiFace.descriptor,
                  thumbnail,
                };
                capturesRef.current = [record, ...capturesRef.current].slice(
                  0,
                  MAX_CAPTURES,
                );
                capturesChanged = true;
                continue;
              }

              if (recognitionList.length === 0) continue;
              let bestPerson: {
                id: string;
                name: string;
                descriptor: number[];
              } | null = null;
              let bestDistance = Number.POSITIVE_INFINITY;
              for (const person of recognitionList) {
                const distance = euclideanDistance(
                  apiFace.descriptor,
                  person.descriptor,
                );
                if (distance < bestDistance) {
                  bestDistance = distance;
                  bestPerson = person;
                }
              }
              if (!bestPerson || bestDistance > FACE_MATCH_DISTANCE) continue;

              const accuracy = accuracyFromDistance(bestDistance);
              const binding = bindings.get(face.trackId);
              if (binding) {
                if (binding.personId === bestPerson.id) {
                  binding.accuracy = accuracy;
                }
                continue;
              }

              // Three matching passes bind the whole track ID to the person.
              const key = `${face.trackId}:${bestPerson.id}`;
              const hits = (faceMatchHitsRef.current.get(key) ?? 0) + 1;
              faceMatchHitsRef.current.set(key, hits);
              if (hits >= FACE_MATCH_HITS_REQUIRED) {
                bindings.set(face.trackId, {
                  personId: bestPerson.id,
                  accuracy,
                });
                if (context === "blacklist") {
                  events.push({
                    tone: "red",
                    text: `Blacklisted person detected · ${bestPerson.name} · ${accuracy}%`,
                  });
                } else if (context === "people") {
                  events.push({
                    tone: "green",
                    text: `${bestPerson.name} recognized · ${accuracy}% · ID ${formatTrackId(face.trackId)}`,
                  });
                }
                // Attendance logs its own check-in event from the in/out tracker.
              }
            }

            if (capturesChanged) {
              setCaptures(capturesRef.current);
              applyCaptureSearch();
            }
            if (events.length > 0) pushEvents(events);
          }

          if (
            context &&
            context !== "deepsort" &&
            recognitionList.length > 0
          ) {
            const labels: Record<number, FaceTrackLabel> = {};
            const isBlacklist = context === "blacklist";
            for (const face of trackedFaces) {
              const binding = bindings.get(face.trackId);
              if (!binding) continue;
              const person = recognitionList.find(
                (item) => item.id === binding.personId,
              );
              if (!person) {
                bindings.delete(face.trackId);
                continue;
              }
              labels[face.trackId] = {
                text: `${person.name} · ${binding.accuracy}%`,
                alert: isBlacklist,
              };
            }
            if (Object.keys(labels).length > 0) trackLabels = labels;
          }

          if (feature === "attendance") {
            updateAttendance(trackedFaces);
          }
        }

        lastSceneRef.current = {
          feature: kind,
          mode,
          detections: targets,
          sourceWidth: video.videoWidth,
          sourceHeight: video.videoHeight,
          mirrored: mirrorCameraRef.current,
          trackLabels,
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
        if (usesHeadDetector(feature) && feature !== "crowd") publishWaiters();
        if (feature === "intrusion") publishIntrusionAlerts();
        if (feature === "staff") publishStaffStatus();
        if (feature === "attendance") publishAttendance();
        if (kind === "face") {
          const trackedFaces = targets as TrackedDetection[];
          const bindings = faceBindingsRef.current;
          const personRecognition = (
            list: Array<{ id: string; name: string; thumbnail: string }>,
          ) => {
            const found: Array<{
              personId: string;
              name: string;
              thumbnail: string;
              accuracy: number;
              trackId: number;
            }> = [];
            for (const face of trackedFaces) {
              const binding = bindings.get(face.trackId);
              if (!binding) continue;
              if (found.some((item) => item.personId === binding.personId)) {
                continue;
              }
              const person = list.find((item) => item.id === binding.personId);
              if (!person) continue;
              found.push({
                personId: person.id,
                name: person.name,
                thumbnail: person.thumbnail,
                accuracy: binding.accuracy,
                trackId: face.trackId,
              });
            }
            return found;
          };

          if (feature === "blacklist") {
            setBlacklistAlerts(
              personRecognition(blacklistRef.current).map((item) => ({
                personId: item.personId,
                name: item.name,
                thumbnail: item.thumbnail,
                accuracy: item.accuracy,
                trackId: item.trackId,
              })),
            );
          } else if (feature === "facerec") {
            setBlacklistAlerts([]);
            setActiveRecognitions(
              personRecognition(registeredPeopleRef.current).map((item) => ({
                personId: item.personId,
                accuracy: item.accuracy,
                trackId: item.trackId,
              })),
            );
          } else {
            setActiveRecognitions([]);
            setBlacklistAlerts([]);
          }
        }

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
  }, [
    applyCaptureSearch,
    publishAttendance,
    publishCrowdStatus,
    publishIntrusionAlerts,
    publishMissingStatus,
    publishSeatStatuses,
    publishStaffStatus,
    publishWaiters,
    pushEvents,
  ]);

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
    faceApiStatus,
    photoProcessing,
    photoError,
    handleFacePhoto,
    clearPhotoError,
    activeRecognitions,
    blacklistPeople,
    blacklistAlerts,
    removeBlacklistPerson,
    captures,
    captureSearch,
    clearCaptures,
    searchCapturedFaces,
    clearCaptureSearch,
    attendanceRows,
    handleAttendancePhotos,
    resetAttendance,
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
    crowdLimit,
    setCrowdLimit,
    crowdStatus,
    missingArea,
    missingStatus,
    missingDrawing,
    toggleMissingDrawing,
    clearMissingObject,
    beginMissingDraft,
    updateMissingDraft,
    endMissingDraft,
    cancelMissingDraft,
    intrusionAreas,
    removeIntrusionArea,
    intrusionAlerts,
    staffArea,
    staffStatus,
    staffSeconds,
    setStaffSeconds,
    polygonDrawing,
    polygonDraftCount,
    togglePolygonDrawing,
    addPolygonPoint,
    updatePolygonCursor,
    finishPolygon,
    undoPolygonPoint,
    clearPolygons,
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
    cameraCapabilities,
    enableCamera,
    retryModels,
  };
}
