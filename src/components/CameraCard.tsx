/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

"use client";

import {
  useSyncExternalStore,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import {
  Armchair,
  ArrowClockwise,
  CircleNotch,
  Pause,
  Play,
  ScanSmiley,
  Selection,
  Trash,
  WarningCircle,
} from "@phosphor-icons/react";

import {
  formatClock,
  type CameraCapabilities,
  type CameraMode,
  type CrowdStatus,
  type DemoStats,
  type HealthState,
  type MissingObjectStatus,
  type ModelStatus,
  type StreamInfo,
} from "@/hooks/useVisionDemo";
import { CROWD_HEAT_MIN_PEOPLE } from "@/lib/crowd";
import { RESOLUTION_TIERS, classifyResolution } from "@/lib/resolution";
import {
  FACE_MODES,
  OBJECT_MODES,
  ROI_MODELS,
  getFeature,
  isProcessedMode,
  modeMetaFor,
  type ActiveMode,
  type DetectionKind,
  type FaceMode,
  type FeatureId,
  type ObjectMode,
  type RoiModel,
} from "@/lib/features";

interface CameraCardProps {
  activeFeature: FeatureId;
  activeKind: DetectionKind | null;
  activeMode: ActiveMode;
  objectMode: ObjectMode;
  faceMode: FaceMode;
  roiModel: RoiModel;
  roiDrawing: boolean;
  roisCount: number;
  faceEnrolling: boolean;
  onCaptureFace: (nx: number, ny: number) => void;
  seatDrawing: boolean;
  seatsCount: number;
  seatAlertText: string | null;
  onToggleSeatDrawing: () => void;
  onClearSeats: () => void;
  beginSeatDraft: (x: number, y: number) => void;
  updateSeatDraft: (x: number, y: number) => void;
  endSeatDraft: () => void;
  cancelSeatDraft: () => void;
  polygonDrawing: boolean;
  polygonDraftCount: number;
  polygonAreasCount: number;
  blacklistAlert: {
    name: string;
    thumbnail: string;
    accuracy: number;
    count: number;
  } | null;
  polygonAlertText: string | null;
  onAddPolygonPoint: (x: number, y: number) => void;
  onUpdatePolygonCursor: (x: number, y: number) => void;
  onFinishPolygon: () => void;
  onUndoPolygonPoint: () => void;
  onTogglePolygonDrawing: () => void;
  onSelectObjectMode: (mode: ObjectMode) => void;
  onSelectFaceMode: (mode: FaceMode) => void;
  onSelectRoiModel: (model: RoiModel) => void;
  onToggleRoiDrawing: () => void;
  onClearRois: () => void;
  beginRoiDraft: (x: number, y: number) => void;
  updateRoiDraft: (x: number, y: number) => void;
  endRoiDraft: () => void;
  cancelRoiDraft: () => void;
  crowdStatus: CrowdStatus;
  missingStatus: MissingObjectStatus;
  missingDrawing: boolean;
  onToggleMissingDrawing: () => void;
  onClearMissingObject: () => void;
  beginMissingDraft: (x: number, y: number) => void;
  updateMissingDraft: (x: number, y: number) => void;
  endMissingDraft: () => void;
  cancelMissingDraft: () => void;
  stageRef: RefObject<HTMLDivElement | null>;
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  cameraMode: CameraMode;
  cameraError: string | null;
  cameraWaitingLong: boolean;
  mirrorCamera: boolean;
  paused: boolean;
  modelStatus: ModelStatus;
  stats: DemoStats;
  health: HealthState;
  streamInfo: StreamInfo | null;
  cameraCapabilities: CameraCapabilities | null;
  onEnableCamera: () => void;
  onRetryModels: () => void;
  onResume: () => void;
}

type OverlayKind =
  | "camera"
  | "cameraError"
  | "model"
  | "modelError"
  | "paused"
  | "analyzing"
  | null;

function subscribeToClock(callback: () => void) {
  const timer = window.setInterval(callback, 1000);
  return () => window.clearInterval(timer);
}

function getClientTime() {
  return formatClock(new Date());
}

function getServerTime() {
  return "--:--:--";
}

function LiveClock({ className }: { className?: string }) {
  const time = useSyncExternalStore(
    subscribeToClock,
    getClientTime,
    getServerTime,
  );
  return (
    <span className={className} suppressHydrationWarning>
      {time}
    </span>
  );
}

function ModeTabs({
  activeFeature,
  objectMode,
  faceMode,
  onSelectObjectMode,
  onSelectFaceMode,
}: {
  activeFeature: FeatureId;
  objectMode: ObjectMode;
  faceMode: FaceMode;
  onSelectObjectMode: (mode: ObjectMode) => void;
  onSelectFaceMode: (mode: FaceMode) => void;
}) {
  if (activeFeature !== "object" && activeFeature !== "face") return null;

  const modes = activeFeature === "face" ? FACE_MODES : OBJECT_MODES;
  const selectedMode = activeFeature === "face" ? faceMode : objectMode;

  return (
    <div
      role="group"
      aria-label={activeFeature === "face" ? "Face feed mode" : "Object feed mode"}
      className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-white/70 bg-black/[0.06] p-0.5"
    >
      {modes.map((mode) => {
        const selected = mode.id === selectedMode;
        return (
          <button
            key={mode.id}
            type="button"
            aria-pressed={selected}
            onClick={() => {
              if (activeFeature === "face") onSelectFaceMode(mode.id as FaceMode);
              else onSelectObjectMode(mode.id as ObjectMode);
            }}
            className={`inline-flex h-9 shrink-0 items-center rounded-[14px] px-3 text-[12.5px] transition-colors duration-150 sm:h-8 ${
              selected
                ? "bg-[#0B0B0C] font-medium text-white shadow-[0_10px_20px_-12px_rgba(0,0,0,0.7)]"
                : "text-[#62626a] hover:text-[#0E0E11]"
            }`}
          >
            {mode.label}
          </button>
        );
      })}
    </div>
  );
}

function pointInViewport(
  event: ReactPointerEvent<HTMLDivElement>,
  element: HTMLDivElement,
) {
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
  return {
    x: (event.clientX - rect.left) / rect.width,
    y: (event.clientY - rect.top) / rect.height,
  };
}

export function CameraCard({
  activeFeature,
  activeKind,
  activeMode,
  objectMode,
  faceMode,
  roiModel,
  roiDrawing,
  roisCount,
  faceEnrolling,
  onCaptureFace,
  seatDrawing,
  seatsCount,
  seatAlertText,
  onToggleSeatDrawing,
  onClearSeats,
  beginSeatDraft,
  updateSeatDraft,
  endSeatDraft,
  cancelSeatDraft,
  polygonDrawing,
  polygonDraftCount,
  polygonAreasCount,
  blacklistAlert,
  polygonAlertText,
  onAddPolygonPoint,
  onUpdatePolygonCursor,
  onFinishPolygon,
  onUndoPolygonPoint,
  onTogglePolygonDrawing,
  onSelectObjectMode,
  onSelectFaceMode,
  onSelectRoiModel,
  onToggleRoiDrawing,
  onClearRois,
  beginRoiDraft,
  updateRoiDraft,
  endRoiDraft,
  cancelRoiDraft,
  crowdStatus,
  missingStatus,
  missingDrawing,
  onToggleMissingDrawing,
  onClearMissingObject,
  beginMissingDraft,
  updateMissingDraft,
  endMissingDraft,
  cancelMissingDraft,
  stageRef,
  videoRef,
  canvasRef,
  cameraMode,
  cameraError,
  cameraWaitingLong,
  mirrorCamera,
  paused,
  modelStatus,
  stats,
  health,
  streamInfo,
  cameraCapabilities,
  onEnableCamera,
  onRetryModels,
  onResume,
}: CameraCardProps) {
  const feature = getFeature(activeFeature);
  const needsModel = activeKind !== null;
  const statsCurrent = stats.feature === activeFeature;
  const resultsReady =
    cameraMode === "live" &&
    !paused &&
    needsModel &&
    modelStatus === "ready" &&
    statsCurrent;
  const liveReady = cameraMode === "live" && !paused && !needsModel;
  const isLive = cameraMode === "live";
  const processed = isProcessedMode(activeKind, activeMode);
  const videoVisible = isLive && !processed;

  let overlay: OverlayKind = null;
  if (needsModel && modelStatus === "error") {
    overlay = "modelError";
  } else if (cameraMode === "error") {
    overlay = "cameraError";
  } else if (cameraMode === "requesting") {
    overlay = "camera";
  } else if (paused) {
    overlay = "paused";
  } else if (needsModel && modelStatus === "loading") {
    overlay = "model";
  } else if (needsModel && !statsCurrent) {
    overlay = "analyzing";
  }

  const statusWord =
    cameraMode === "error"
      ? "Camera off"
      : cameraMode === "requesting"
        ? "Starting"
        : paused
          ? "Paused"
          : "Live";

  const dotClass =
    cameraMode === "error"
      ? "bg-[#E08A5B]"
      : cameraMode === "requesting"
        ? "bg-[#B9C0B9]"
        : paused
          ? "bg-[#F0B340]"
          : "bg-[#67C23A]";

  const isErrorOverlay = overlay === "modelError" || overlay === "cameraError";

  let overlayTitle = "";
  let overlayBody = "";
  switch (overlay) {
    case "camera":
      overlayTitle = "Starting camera…";
      overlayBody = cameraWaitingLong
        ? "If no prompt appeared, check the camera icon in your browser’s address bar, then retry. The live demo runs on your webcam."
        : "Allow camera access in your browser. The live feed starts automatically.";
      break;
    case "cameraError":
      overlayTitle = "Camera access needed";
      overlayBody =
        cameraError ??
        "Allow camera access in your browser and try again to start the live demo.";
      break;
    case "model":
      overlayTitle = "Loading detection…";
      overlayBody = `${feature.detectionLabel} is getting ready to run on this device. The first load can take a few seconds.`;
      break;
    case "modelError":
      overlayTitle = "Detection couldn’t start";
      overlayBody =
        "Check your internet connection and try again. The required files are fetched on first use.";
      break;
    case "paused":
      overlayTitle = "Feed paused";
      overlayBody =
        "The live feed is on hold. Resume it to continue on-device processing.";
      break;
    case "analyzing":
      overlayTitle = "Analyzing frame…";
      overlayBody = `Running ${feature.detectionLabel} on the live feed.`;
      break;
    default:
      break;
  }

  const modeBadge =
    activeKind && resultsReady && overlay === null && processed
      ? `${modeMetaFor(activeKind, activeMode).title} active`
      : null;

  const roiInteractive =
    activeFeature === "roi" && roiDrawing && isLive && !paused && !overlay;
  const healthStatus = health.status;
  const healthAlert = healthStatus === "covered" || healthStatus === "moved";
  const showHealthHud =
    activeFeature === "health" && isLive && !paused && overlay === null;
  const showHeatHud =
    activeFeature === "heatmap" && isLive && !paused && overlay === null;
  const faceEnrollActive =
    (activeFeature === "facerec" || activeFeature === "blacklist") &&
    faceEnrolling &&
    isLive &&
    !paused &&
    overlay === null;
  const polygonFeature =
    activeFeature === "intrusion" || activeFeature === "staff";
  const polygonInteractive =
    polygonFeature &&
    polygonDrawing &&
    isLive &&
    !paused &&
    overlay === null;
  const showPolygonAlert =
    polygonFeature &&
    isLive &&
    !paused &&
    overlay === null &&
    Boolean(polygonAlertText);
  const showBlacklistAlert =
    activeFeature === "blacklist" &&
    isLive &&
    !paused &&
    overlay === null &&
    blacklistAlert !== null &&
    !faceEnrollActive;
  const liveResolution =
    streamInfo && streamInfo.width > 0 && streamInfo.height > 0
      ? classifyResolution(streamInfo.width, streamInfo.height)
      : null;
  const showLiveHud =
    activeFeature === "live" &&
    isLive &&
    !paused &&
    overlay === null &&
    liveResolution !== null;
  const seatInteractive =
    activeFeature === "seat" &&
    seatDrawing &&
    isLive &&
    !paused &&
    overlay === null;
  const showSeatAlert =
    activeFeature === "seat" &&
    isLive &&
    !paused &&
    overlay === null &&
    Boolean(seatAlertText);

  const missingMarked = missingStatus.status !== "idle";
  const missingAlert = missingStatus.status === "missing";
  const missingInteractive =
    activeFeature === "missing" &&
    missingDrawing &&
    isLive &&
    !paused &&
    overlay === null;
  const showMissingHud =
    activeFeature === "missing" && isLive && !paused && overlay === null;
  const showCrowdHud =
    activeFeature === "crowd" && isLive && !paused && overlay === null;
  const crowdAlert = showCrowdHud && crowdStatus.alert;

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!roiInteractive && !seatInteractive && !missingInteractive) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = pointInViewport(event, event.currentTarget);
    if (roiInteractive) beginRoiDraft(point.x, point.y);
    else if (seatInteractive) beginSeatDraft(point.x, point.y);
    else beginMissingDraft(point.x, point.y);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (polygonInteractive) {
      const point = pointInViewport(event, event.currentTarget);
      onUpdatePolygonCursor(point.x, point.y);
      return;
    }
    if (!roiInteractive && !seatInteractive && !missingInteractive) return;
    const point = pointInViewport(event, event.currentTarget);
    if (roiInteractive) updateRoiDraft(point.x, point.y);
    else if (seatInteractive) updateSeatDraft(point.x, point.y);
    else updateMissingDraft(point.x, point.y);
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!roiInteractive && !seatInteractive && !missingInteractive) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (roiInteractive) endRoiDraft();
    else if (seatInteractive) endSeatDraft();
    else endMissingDraft();
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!roiInteractive && !seatInteractive && !missingInteractive) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (roiInteractive) cancelRoiDraft();
    else if (seatInteractive) cancelSeatDraft();
    else cancelMissingDraft();
  };

  const handleStageClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!faceEnrollActive && !polygonInteractive) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (event.clientX - rect.left) / rect.width;
    const ny = (event.clientY - rect.top) / rect.height;
    if (polygonInteractive) {
      onAddPolygonPoint(nx, ny);
      return;
    }
    onCaptureFace(nx, ny);
  };

  const showRoiHint =
    activeFeature === "roi" &&
    roiInteractive &&
    roisCount === 0 &&
    !overlay;

  return (
    <section
      aria-label="Live camera"
      className="glass-card flex flex-col rounded-[30px] p-4 sm:p-6"
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 items-center gap-2 text-[15px] leading-none">
          <span
            aria-hidden="true"
            className={`h-[9px] w-[9px] shrink-0 rounded-full ${dotClass}`}
          />
          <span className="font-medium text-[#0E0E11]">{statusWord}</span>
          {activeFeature !== "live" ? (
            <>
              <span aria-hidden="true" className="text-[#b0b0b8]">
                ·
              </span>
              <span className="truncate text-[#2E332E]">
                {feature.detectionLabel}
              </span>
            </>
          ) : null}
          <span aria-hidden="true" className="hidden text-[#b0b0b8] sm:inline">
            ·
          </span>
          <span className="hidden whitespace-nowrap font-mono text-[12.5px] text-[#5a5a62] sm:inline">
            CAM 01
          </span>
          <span aria-hidden="true" className="text-[#b0b0b8]">
            ·
          </span>
          <LiveClock className="whitespace-nowrap font-mono text-[12.5px] tabular-nums text-[#2a2a30]" />
        </div>

        <ModeTabs
          activeFeature={activeFeature}
          objectMode={objectMode}
          faceMode={faceMode}
          onSelectObjectMode={onSelectObjectMode}
          onSelectFaceMode={onSelectFaceMode}
        />
      </header>

      {activeFeature === "roi" ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="ROI detection type"
            className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-white/70 bg-black/[0.06] p-0.5"
          >
            {ROI_MODELS.map((model) => {
              const selected = roiModel === model.id;
              return (
                <button
                  key={model.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectRoiModel(model.id)}
                  className={`inline-flex h-9 shrink-0 items-center rounded-[14px] px-3 text-[12.5px] transition-colors duration-150 sm:h-8 ${
                    selected
                      ? "bg-[#0B0B0C] font-medium text-white shadow-[0_10px_20px_-12px_rgba(0,0,0,0.7)]"
                      : "text-[#62626a] hover:text-[#0E0E11]"
                  }`}
                >
                  {model.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-pressed={roiDrawing}
              onClick={onToggleRoiDrawing}
              className={`inline-flex h-9 items-center gap-1.5 rounded-[18px] border px-3 text-[12.5px] font-medium transition-colors duration-150 ${
                roiDrawing
                  ? "border-[#0B0B0C] bg-[#0B0B0C] text-white hover:bg-[#232326]"
                  : "border-white/80 bg-white/70 text-[#111114] hover:bg-white/90"
              }`}
            >
              <Selection size={14} weight="bold" aria-hidden="true" />
              {roiDrawing ? "Done drawing" : "Draw region"}
            </button>
            <button
              type="button"
              onClick={onClearRois}
              disabled={roisCount === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-[18px] border border-white/80 bg-white/70 px-3 text-[12.5px] font-medium text-[#2A2A2F] transition-colors duration-150 hover:bg-white/90 disabled:cursor-default disabled:opacity-45"
            >
              <Trash size={14} aria-hidden="true" />
              Clear
            </button>
          </div>
        </div>
      ) : null}

      {activeFeature === "seat" ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="hidden text-[12.5px] leading-none text-[#62626a] sm:inline">
            Mark each seat on the feed, then set the rule in Seats
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              aria-pressed={seatDrawing}
              onClick={onToggleSeatDrawing}
              className={`inline-flex h-9 items-center gap-1.5 rounded-[18px] border px-3 text-[12.5px] font-medium transition-colors duration-150 ${
                seatDrawing
                  ? "border-[#0B0B0C] bg-[#0B0B0C] text-white hover:bg-[#232326]"
                  : "border-white/80 bg-white/70 text-[#111114] hover:bg-white/90"
              }`}
            >
              <Armchair size={14} weight="bold" aria-hidden="true" />
              {seatDrawing ? "Done drawing" : "Draw seat"}
            </button>
            <button
              type="button"
              onClick={onClearSeats}
              disabled={seatsCount === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-[18px] border border-white/80 bg-white/70 px-3 text-[12.5px] font-medium text-[#2A2A2F] transition-colors duration-150 hover:bg-white/90 disabled:cursor-default disabled:opacity-45"
            >
              <Trash size={14} aria-hidden="true" />
              Clear
            </button>
          </div>
        </div>
      ) : null}

      {activeFeature === "missing" ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="hidden text-[12.5px] leading-none text-[#62626a] sm:inline">
            {missingDrawing
              ? "Keep the camera stable, then drag a box around the object to watch"
              : "Object marked · keep the camera stable"}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              aria-pressed={missingDrawing}
              onClick={onToggleMissingDrawing}
              className={`inline-flex h-9 items-center gap-1.5 rounded-[18px] border px-3 text-[12.5px] font-medium transition-colors duration-150 ${
                missingDrawing
                  ? "border-[#0B0B0C] bg-[#0B0B0C] text-white hover:bg-[#232326]"
                  : "border-white/80 bg-white/70 text-[#111114] hover:bg-white/90"
              }`}
            >
              <Selection size={14} weight="bold" aria-hidden="true" />
              {missingDrawing
                ? "Done drawing"
                : missingMarked
                  ? "Re-mark object"
                  : "Mark object"}
            </button>
            <button
              type="button"
              onClick={onClearMissingObject}
              disabled={!missingMarked}
              className="inline-flex h-9 items-center gap-1.5 rounded-[18px] border border-white/80 bg-white/70 px-3 text-[12.5px] font-medium text-[#2A2A2F] transition-colors duration-150 hover:bg-white/90 disabled:cursor-default disabled:opacity-45"
            >
              <Trash size={14} aria-hidden="true" />
              Clear
            </button>
          </div>
        </div>
      ) : null}

      {polygonFeature ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="hidden text-[12.5px] leading-none text-[#62626a] sm:inline">
            {polygonDrawing
              ? polygonDraftCount > 0
                ? `${polygonDraftCount} ${polygonDraftCount === 1 ? "point" : "points"} placed · add more or finish the area`
                : activeFeature === "intrusion"
                  ? "Click the feed to add points around the area to watch"
                  : "Click the feed to add points around the designated area"
              : activeFeature === "intrusion"
                ? "Area marked · choose Mark area to add another"
                : "Designated area marked"}
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onUndoPolygonPoint}
              disabled={!polygonDrawing || polygonDraftCount === 0}
              className="inline-flex h-9 items-center rounded-[18px] border border-white/80 bg-white/70 px-3 text-[12.5px] font-medium text-[#2A2A2F] transition-colors duration-150 hover:bg-white/90 disabled:cursor-default disabled:opacity-45"
            >
              Undo point
            </button>
            <button
              type="button"
              onClick={onFinishPolygon}
              disabled={!polygonDrawing || polygonDraftCount < 3}
              className="inline-flex h-9 items-center gap-1.5 rounded-[18px] bg-[#0B0B0C] px-3 text-[12.5px] font-medium text-white transition-colors duration-150 hover:bg-[#232326] disabled:cursor-default disabled:bg-black/10 disabled:text-black/35"
            >
              Finish area
            </button>
            <button
              type="button"
              aria-pressed={polygonDrawing}
              onClick={onTogglePolygonDrawing}
              className={`inline-flex h-9 items-center gap-1.5 rounded-[18px] border px-3 text-[12.5px] font-medium transition-colors duration-150 ${
                polygonDrawing
                  ? "border-white/80 bg-white/70 text-[#2A2A2F] hover:bg-white/90"
                  : "border-white/80 bg-white/70 text-[#111114] hover:bg-white/90"
              }`}
            >
              {polygonDrawing ? "Cancel" : "Mark area"}
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-1 items-start pt-0.5">
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onClick={handleStageClick}
          style={
            roiInteractive || seatInteractive || missingInteractive
              ? { touchAction: "none" }
              : undefined
          }
          className={`relative w-full overflow-hidden rounded-[20px] bg-black/10 ${
            activeFeature === "object" ? "aspect-[4/3]" : "aspect-video"
          } ${
            roiInteractive ||
            seatInteractive ||
            missingInteractive ||
            faceEnrollActive ||
            polygonInteractive
              ? "cursor-crosshair select-none"
              : ""
          }`}
        >
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            aria-label="Live webcam preview"
            className={`absolute inset-0 z-0 h-full w-full object-cover transition-opacity duration-300 ${
              videoVisible ? "opacity-100" : "opacity-0"
            } ${mirrorCamera ? "-scale-x-100" : ""}`}
          />

          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 h-full w-full"
          />

          {modeBadge && overlay === null ? (
            <div className="pointer-events-none absolute left-3 top-3 z-20 inline-flex items-center gap-2 rounded-[18px] border border-[#CDE8BD] bg-[#F3FBEE]/95 px-3 py-1.5 text-[12.5px] font-medium leading-none text-[#2D5A24] shadow-[0_12px_26px_-14px_rgba(16,16,32,0.45)]">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-[#67C23A]"
              />
              {modeBadge}
            </div>
          ) : null}

          {showRoiHint ? (
            <div className="pointer-events-none absolute left-3 top-3 z-20 inline-flex items-center gap-2 rounded-[18px] border border-white/80 bg-white/95 px-3 py-1.5 text-[12px] font-medium leading-none text-[#2a2a30] shadow-[0_12px_26px_-14px_rgba(16,16,32,0.45)]">
              <Selection size={13} weight="bold" aria-hidden="true" />
              Drag on the feed to draw a region
            </div>
          ) : null}

          {faceEnrollActive ? (
            <div className="pointer-events-none absolute left-3 top-3 z-20 inline-flex items-center gap-2 rounded-[18px] border border-[#F1E0BC] bg-[#FEF8EA]/97 px-3 py-2 text-[12.5px] font-medium leading-none text-[#8A5A12] shadow-[0_12px_26px_-14px_rgba(16,16,32,0.45)]">
              <ScanSmiley size={14} weight="bold" aria-hidden="true" />
              {activeFeature === "blacklist"
                ? "Click a face in the feed to add to the blacklist"
                : "Click a face in the feed to register"}
            </div>
          ) : null}

          {polygonInteractive && polygonDraftCount === 0 && polygonAreasCount === 0 && !overlay ? (
            <div className="pointer-events-none absolute left-3 top-3 z-20 inline-flex items-center gap-2 rounded-[18px] border border-[#F1E0BC] bg-[#FEF8EA]/97 px-3 py-2 text-[12.5px] font-medium leading-none text-[#8A5A12] shadow-[0_12px_26px_-14px_rgba(16,16,32,0.45)]">
              <Selection size={14} weight="bold" aria-hidden="true" />
              Click on the feed to place the first point
            </div>
          ) : null}

          {showBlacklistAlert ||
          showPolygonAlert ||
          crowdAlert ||
          (showMissingHud && missingAlert) ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[15] bg-[#E5484D]/[0.08] shadow-[inset_0_0_0_2px_rgba(229,72,77,0.55)]"
            />
          ) : null}

          {showCrowdHud ? (
            <>
              {crowdAlert ? (
                <div
                  role="alert"
                  className="pointer-events-none absolute left-3 top-3 z-20 inline-flex max-w-[calc(100%-24px)] items-center gap-2 rounded-[18px] border border-[#F1C7C2] bg-[#FDF1EF]/97 px-3 py-2 text-[13px] font-semibold leading-none text-[#A1281D] shadow-[0_14px_28px_-14px_rgba(16,16,32,0.5)]"
                >
                  <WarningCircle size={16} weight="fill" aria-hidden="true" />
                  Crowd alert · {crowdStatus.count}{" "}
                  {crowdStatus.count === 1 ? "person" : "people"} in frame ·
                  Limit {crowdStatus.limit}
                </div>
              ) : (
                <div className="pointer-events-none absolute left-3 top-3 z-20 inline-flex max-w-[calc(100%-24px)] items-center gap-2 rounded-[18px] border border-[#CDE8BD] bg-[#F3FBEE]/95 px-3 py-2 text-[12.5px] font-medium leading-none text-[#2D5A24] shadow-[0_12px_26px_-14px_rgba(16,16,32,0.45)]">
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-[#67C23A]"
                  />
                  {crowdStatus.count} in frame · Limit {crowdStatus.limit}
                </div>
              )}
              {crowdStatus.count > CROWD_HEAT_MIN_PEOPLE ? (
                <div className="pointer-events-none absolute bottom-3 left-3 z-20 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[18px] bg-[#0B0D14]/70 px-2.5 py-2 font-mono text-[10.5px] uppercase leading-none tracking-[0.08em] text-white/90">
                  <span>Few</span>
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-24 rounded-full bg-[linear-gradient(90deg,#2563EB_0%,#22C55E_28%,#FACC15_52%,#F97316_74%,#EF4444_100%)]"
                  />
                  <span>Many people</span>
                  <span aria-hidden="true" className="text-white/35">
                    ·
                  </span>
                  <span>Heat map</span>
                </div>
              ) : (
                <div className="pointer-events-none absolute bottom-3 left-3 z-20 inline-flex items-center gap-2 rounded-[18px] bg-[#0B0D14]/70 px-2.5 py-2 font-mono text-[10.5px] uppercase leading-none tracking-[0.08em] text-white/80">
                  <span>
                    Heat map on above {CROWD_HEAT_MIN_PEOPLE} people
                  </span>
                </div>
              )}
            </>
          ) : null}

          {showMissingHud && missingAlert ? (
            <div
              role="alert"
              className="pointer-events-none absolute left-3 top-3 z-20 inline-flex max-w-[calc(100%-24px)] items-center gap-2 rounded-[18px] border border-[#F1C7C2] bg-[#FDF1EF]/97 px-3 py-2 text-[13px] font-semibold leading-none text-[#A1281D] shadow-[0_14px_28px_-14px_rgba(16,16,32,0.5)]"
            >
              <WarningCircle size={16} weight="fill" aria-hidden="true" />
              Object missing · Removed from the marked box
            </div>
          ) : showMissingHud && missingMarked && !missingInteractive ? (
            <div className="pointer-events-none absolute left-3 top-3 z-20 inline-flex max-w-[calc(100%-24px)] items-center gap-2 rounded-[18px] border border-[#CDE8BD] bg-[#F3FBEE]/95 px-3 py-2 text-[12.5px] font-medium leading-none text-[#2D5A24] shadow-[0_12px_26px_-14px_rgba(16,16,32,0.45)]">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-[#67C23A]"
              />
              Watching marked object · In place
            </div>
          ) : null}

          {missingInteractive && !overlay ? (
            <div className="pointer-events-none absolute left-3 top-3 z-20 inline-flex max-w-[calc(100%-24px)] items-center gap-2 rounded-[18px] border border-[#F1E0BC] bg-[#FEF8EA]/97 px-3 py-2 text-[12.5px] font-medium leading-none text-[#8A5A12] shadow-[0_12px_26px_-14px_rgba(16,16,32,0.45)]">
              <Selection size={14} weight="bold" aria-hidden="true" />
              {missingMarked
                ? "Drag a new box to replace the marked object"
                : "Keep the camera stable · Drag a box around the object to watch"}
            </div>
          ) : null}

          {showMissingHud && missingMarked ? (
            <div className="pointer-events-none absolute bottom-3 left-3 z-20 inline-flex items-center gap-2 rounded-[18px] bg-[#0B0D14]/70 px-2.5 py-2 font-mono text-[10.5px] uppercase leading-none tracking-[0.08em] text-white/90">
              <span>Object match</span>
              <span
                className={`font-semibold ${
                  missingAlert ? "text-[#FFB4AE]" : "text-white"
                }`}
              >
                {missingStatus.matchPercent}%
              </span>
              <span aria-hidden="true" className="text-white/35">
                ·
              </span>
              <span>{missingAlert ? "Missing" : "In place"}</span>
            </div>
          ) : null}

          {showBlacklistAlert && blacklistAlert ? (
            <div
              role="alert"
              className="pointer-events-none absolute left-3 top-3 z-20 flex max-w-[calc(100%-24px)] items-center gap-3 rounded-[20px] border border-[#F1C7C2] bg-[#FDF1EF]/97 p-2 pr-3.5 shadow-[0_18px_34px_-16px_rgba(16,16,32,0.5)]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={blacklistAlert.thumbnail}
                alt={`Blacklist photo of ${blacklistAlert.name}`}
                className="h-16 w-16 shrink-0 rounded-[18px] border border-[#E9B4AE] object-cover"
              />
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[12.5px] font-semibold leading-none text-[#A1281D]">
                  <WarningCircle size={15} weight="fill" aria-hidden="true" />
                  Blacklisted person detected
                </p>
                <p className="mt-1.5 truncate text-[16px] font-semibold leading-none tracking-[-0.01em] text-[#0E0E11]">
                  {blacklistAlert.name}
                </p>
                <p className="mt-1.5 text-[12px] leading-none text-[#8A3A32]">
                  {blacklistAlert.accuracy}% accuracy
                  {blacklistAlert.count > 1
                    ? ` · +${blacklistAlert.count - 1} more`
                    : ""}
                </p>
              </div>
            </div>
          ) : null}

          {showPolygonAlert && polygonAlertText ? (
            <div
              role="alert"
              className="pointer-events-none absolute left-3 top-3 z-20 inline-flex max-w-[calc(100%-24px)] items-center gap-2 rounded-[18px] border border-[#F1C7C2] bg-[#FDF1EF]/97 px-3 py-2 text-[13px] font-semibold leading-none text-[#A1281D] shadow-[0_14px_28px_-14px_rgba(16,16,32,0.5)]"
            >
              <WarningCircle size={16} weight="fill" aria-hidden="true" />
              {polygonAlertText}
            </div>
          ) : null}

          {seatInteractive && seatsCount === 0 && !overlay ? (
            <div className="pointer-events-none absolute left-3 top-3 z-20 inline-flex items-center gap-2 rounded-[18px] border border-[#F1E0BC] bg-[#FEF8EA]/97 px-3 py-2 text-[12.5px] font-medium leading-none text-[#8A5A12] shadow-[0_12px_26px_-14px_rgba(16,16,32,0.45)]">
              <Armchair size={14} weight="bold" aria-hidden="true" />
              Drag over a seat to mark it
            </div>
          ) : null}

          {showSeatAlert ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[15] bg-[#E5484D]/[0.07] shadow-[inset_0_0_0_2px_rgba(229,72,77,0.5)]"
            />
          ) : null}

          {showSeatAlert && seatAlertText ? (
            <div
              role="alert"
              className="pointer-events-none absolute left-3 top-3 z-20 inline-flex items-center gap-2 rounded-[18px] border border-[#F1C7C2] bg-[#FDF1EF]/97 px-3 py-2 text-[13px] font-semibold leading-none text-[#A1281D] shadow-[0_14px_28px_-14px_rgba(16,16,32,0.5)]"
            >
              <WarningCircle size={16} weight="fill" aria-hidden="true" />
              {seatAlertText}
            </div>
          ) : null}

          {showHeatHud ? (
            <>
              <div className="pointer-events-none absolute left-3 top-3 z-20 inline-flex items-center gap-2 rounded-[18px] border border-[#CDE8BD] bg-[#F3FBEE]/95 px-3 py-2 text-[12.5px] font-medium leading-none text-[#2D5A24] shadow-[0_12px_26px_-14px_rgba(16,16,32,0.45)]">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full bg-[#67C23A]"
                />
                Person heat map
              </div>

              <div className="pointer-events-none absolute bottom-3 left-3 z-20 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[18px] bg-[#0B0D14]/70 px-2.5 py-2 font-mono text-[10.5px] uppercase leading-none tracking-[0.08em] text-white/90">
                <span>Low</span>
                <span
                  aria-hidden="true"
                  className="h-1.5 w-24 rounded-full bg-[linear-gradient(90deg,#2563EB_0%,#22C55E_28%,#FACC15_52%,#F97316_74%,#EF4444_100%)]"
                />
                <span>High dwell</span>
                <span aria-hidden="true" className="text-white/35">
                  ·
                </span>
                <span>People only</span>
              </div>
            </>
          ) : null}

          {showLiveHud && liveResolution ? (
            <div className="pointer-events-none absolute bottom-3 left-3 z-20 max-w-[calc(100%-24px)] rounded-[16px] border border-white/15 bg-[#0B0D14]/75 px-3.5 py-2.5 text-white shadow-[0_18px_34px_-18px_rgba(0,0,0,0.8)] backdrop-blur-md">
              <p className="font-mono text-[9px] font-medium uppercase leading-none tracking-[0.18em] text-white/55">
                Direct from camera
              </p>
              <p className="mt-1.5 flex items-center gap-2">
                <span className="whitespace-nowrap font-display text-[20px] font-medium leading-none tracking-[-0.02em] tabular-nums">
                  {liveResolution.width} × {liveResolution.height}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold uppercase leading-none tracking-[0.1em] ${
                    liveResolution.tier === "max"
                      ? "bg-[#E1F2D7] text-[#2C7A16]"
                      : liveResolution.tier === "mid"
                        ? "bg-[#FEF3C7] text-[#92400E]"
                        : "bg-white/20 text-white/90"
                  }`}
                >
                  {liveResolution.tierLabel}
                </span>
              </p>
              <div className="mt-2 flex items-center gap-1">
                {RESOLUTION_TIERS.map((tier, index) => (
                  <span
                    key={tier.id}
                    className={`h-1.5 flex-1 rounded-full ${
                      index <= liveResolution.tierIndex
                        ? "bg-[#8FE06A]"
                        : "bg-white/15"
                    }`}
                  />
                ))}
              </div>
              <div className="mt-1 flex items-center justify-between gap-3 font-mono text-[8.5px] uppercase leading-none tracking-[0.14em] text-white/45">
                {RESOLUTION_TIERS.map((tier, index) => (
                  <span
                    key={tier.id}
                    className={
                      index === liveResolution.tierIndex ? "text-white/90" : ""
                    }
                  >
                    {tier.label}
                  </span>
                ))}
              </div>
              <p className="mt-1.5 font-mono text-[9.5px] leading-none text-white/55">
                {liveResolution.aspect} · {liveResolution.megapixels} MP
                {cameraCapabilities?.maxWidth && cameraCapabilities?.maxHeight
                  ? ` · camera max ${cameraCapabilities.maxWidth} × ${cameraCapabilities.maxHeight}`
                  : ""}
              </p>
            </div>
          ) : null}

          {showHealthHud ? (
            <>
              {healthAlert ? (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-[15] bg-[#E5484D]/[0.08] shadow-[inset_0_0_0_2px_rgba(229,72,77,0.5)]"
                />
              ) : null}

              <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-start justify-between gap-2">
                {healthAlert ? (
                  <div
                    role="alert"
                    className="inline-flex items-center gap-2 rounded-[18px] border border-[#F1C7C2] bg-[#FDF1EF]/97 px-3 py-2 text-[13px] font-semibold leading-none text-[#A1281D] shadow-[0_14px_28px_-14px_rgba(16,16,32,0.5)]"
                  >
                    <WarningCircle size={16} weight="fill" aria-hidden="true" />
                    {healthStatus === "covered"
                      ? "Camera covered — view blocked"
                      : "Camera moved — scene changed"}
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-2 rounded-[18px] border border-[#CDE8BD] bg-[#F3FBEE]/95 px-3 py-2 text-[12.5px] font-medium leading-none text-[#2D5A24] shadow-[0_12px_26px_-14px_rgba(16,16,32,0.45)]">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 rounded-full ${
                        healthStatus === "calibrating"
                          ? "bg-[#F3B63F]"
                          : "bg-[#67C23A]"
                      }`}
                    />
                    {healthStatus === "calibrating"
                      ? "Calibrating camera…"
                      : "Camera normal"}
                  </div>
                )}
              </div>

              {health.hasBaseline ? (
                <div className="pointer-events-none absolute bottom-3 left-3 z-20 inline-flex items-center gap-2 rounded-[18px] bg-[#0B0D14]/70 px-2.5 py-1.5 font-mono text-[11px] leading-none text-white/90">
                  <span>Score</span>
                  <span className="font-semibold text-white">
                    {Math.max(0, Math.min(100, 100 - health.difference))}
                  </span>
                  <span className="text-white/50">/ 100</span>
                </div>
              ) : null}
            </>
          ) : null}

          {overlay ? (
            <div
              role={isErrorOverlay ? "alert" : "status"}
              aria-live={isErrorOverlay ? "assertive" : "polite"}
              className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#F7F8F6]/93 px-6 text-center"
            >
              {isErrorOverlay ? (
                <span className="grid h-12 w-12 place-items-center rounded-full bg-[#FDF3DF] text-[#C58A20]">
                  <WarningCircle size={24} weight="regular" aria-hidden="true" />
                </span>
              ) : overlay === "paused" ? (
                <span className="grid h-12 w-12 place-items-center rounded-full bg-white/70 text-[#3A403A]">
                  <Pause size={20} weight="fill" aria-hidden="true" />
                </span>
              ) : (
                <span className="grid h-12 w-12 place-items-center rounded-full border border-[#E0E4DE] bg-white/70 text-[#5FAF37] shadow-[0_20px_44px_-28px_rgba(16,16,32,0.35)]">
                  <CircleNotch
                    size={22}
                    weight="bold"
                    className="animate-spin"
                    aria-hidden="true"
                  />
                </span>
              )}

              <h3 className="mt-4 text-[17px] font-semibold leading-tight tracking-[-0.01em] text-[#0E0E11]">
                {overlayTitle}
              </h3>
              <p className="mt-1.5 max-w-[380px] text-[13px] leading-[1.55] text-[#62626a]">
                {overlayBody}
              </p>

              {overlay === "cameraError" ? (
                <button
                  type="button"
                  onClick={onEnableCamera}
                  className="mt-4 inline-flex h-10 items-center gap-2 rounded-[18px] bg-[#0B0B0C] px-4 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[#232326] active:bg-black"
                >
                  <ArrowClockwise size={15} weight="bold" aria-hidden="true" />
                  Try camera again
                </button>
              ) : overlay === "modelError" ? (
                <button
                  type="button"
                  onClick={onRetryModels}
                  className="mt-4 inline-flex h-10 items-center gap-2 rounded-[18px] bg-[#0B0B0C] px-4 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[#232326] active:bg-black"
                >
                  <ArrowClockwise size={15} weight="bold" aria-hidden="true" />
                  Retry
                </button>
              ) : overlay === "paused" ? (
                <button
                  type="button"
                  onClick={onResume}
                  className="mt-4 inline-flex h-10 items-center gap-2 rounded-[18px] bg-[#0B0B0C] px-4 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[#232326] active:bg-black"
                >
                  <Play size={14} weight="fill" aria-hidden="true" />
                  Resume feed
                </button>
              ) : overlay === "camera" && cameraWaitingLong ? (
                <button
                  type="button"
                  onClick={onEnableCamera}
                  className="mt-4 inline-flex h-10 items-center gap-2 rounded-[18px] border border-white/80 bg-white/70 px-4 text-[13px] font-medium text-[#111114] transition-colors duration-150 hover:bg-white/90"
                >
                  <ArrowClockwise size={15} weight="bold" aria-hidden="true" />
                  Retry camera
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Status announcer for assistive tech, visually hidden. It only changes
          when the camera, model, feed mode or health alert changes. */}
      <span className="sr-only" role="status" aria-live="polite">
        {overlay
          ? overlayTitle
          : activeFeature === "health"
            ? healthStatus === "covered"
              ? "Camera covered"
              : healthStatus === "moved"
                ? "Camera moved"
                : "Camera monitoring active"
            : activeFeature === "roi"
              ? resultsReady
                ? `${roiModel === "face" ? "Face" : "Object"} ROI detection running`
                : ""
              : activeFeature === "waiting"
                ? resultsReady
                  ? "Person Waiting running"
                  : ""
                : activeFeature === "headcount"
                  ? resultsReady
                    ? "Head Count running"
                    : ""
                  : activeFeature === "crowd"
                    ? resultsReady
                      ? crowdStatus.alert
                        ? "Crowd alert — too many people in frame"
                        : "Crowd Detection running"
                      : ""
                    : activeFeature === "missing"
                      ? liveReady
                        ? missingStatus.status === "missing"
                          ? "Object missing"
                          : missingStatus.status === "watching"
                            ? "Watching marked object"
                            : "Missing Object ready"
                        : ""
                      : activeFeature === "attendance"
                    ? resultsReady
                      ? "Attendance monitoring active"
                      : ""
                    : activeFeature === "facerec"
                    ? resultsReady
                      ? "Face recognition running"
                      : ""
                    : activeFeature === "blacklist"
                    ? resultsReady
                      ? blacklistAlert
                        ? "Blacklisted person detected"
                        : "Blacklist monitoring active"
                      : ""
                    : activeFeature === "deepsort"
                      ? resultsReady
                        ? "Face capture and tracking active"
                        : ""
                      : activeFeature === "intrusion"
                        ? resultsReady
                          ? polygonAlertText
                            ? polygonAlertText
                            : "Intrusion monitoring active"
                          : ""
                        : activeFeature === "staff"
                          ? resultsReady
                            ? polygonAlertText
                              ? polygonAlertText
                              : "Staff monitoring active"
                            : ""
                          : liveReady
                    ? "Live Feed running"
                    : resultsReady && activeKind
                      ? `${modeMetaFor(activeKind, activeMode).title} running`
                      : ""}
      </span>
    </section>
  );
}
