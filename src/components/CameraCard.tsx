"use client";

import { useSyncExternalStore, type RefObject } from "react";
import {
  ArrowClockwise,
  CircleNotch,
  Pause,
  Play,
  WarningCircle,
} from "@phosphor-icons/react";

import {
  formatClock,
  type CameraMode,
  type DemoStats,
  type ModelStatus,
} from "@/hooks/useVisionDemo";
import { getFeature, type FeatureId } from "@/lib/features";

interface CameraCardProps {
  activeFeature: FeatureId;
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

export function CameraCard({
  activeFeature,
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
  onEnableCamera,
  onRetryModels,
  onResume,
}: CameraCardProps) {
  const feature = getFeature(activeFeature);
  const statsCurrent = stats.feature === activeFeature;
  const resultsReady =
    cameraMode === "live" && modelStatus === "ready" && statsCurrent;
  const isLive = cameraMode === "live";

  let overlay: OverlayKind = null;
  if (modelStatus === "error") {
    overlay = "modelError";
  } else if (cameraMode === "error") {
    overlay = "cameraError";
  } else if (cameraMode === "requesting") {
    overlay = "camera";
  } else if (paused) {
    overlay = "paused";
  } else if (modelStatus === "loading") {
    overlay = "model";
  } else if (!statsCurrent) {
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

  let metrics = "";
  if (cameraMode === "live" && paused) {
    metrics = "Paused";
  } else if (resultsReady) {
    const parts: string[] = [];
    if (stats.latency > 0) parts.push(`${Math.max(1, Math.round(stats.latency))} ms`);
    if (stats.fps > 0) parts.push(`${stats.fps} fps`);
    metrics = parts.length > 0 ? parts.join(" · ") : "Starting…";
  } else if (cameraMode === "error") {
    metrics = "Camera offline";
  } else if (cameraMode === "requesting") {
    metrics = "Waiting for camera";
  } else if (modelStatus === "loading") {
    metrics = "Loading model…";
  } else if (modelStatus === "error") {
    metrics = "Model offline";
  } else if (isLive) {
    metrics = "Starting detection…";
  }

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
      overlayTitle = "Loading vision model…";
      overlayBody = `${feature.detectionLabel} is being prepared to run on this device. The first load can take a few seconds.`;
      break;
    case "modelError":
      overlayTitle = "Model couldn’t load";
      overlayBody =
        "Check your internet connection and try again. The model files are loaded from a CDN.";
      break;
    case "paused":
      overlayTitle = "Feed paused";
      overlayBody =
        "Detections are on hold. Resume the feed to continue on-device analysis.";
      break;
    case "analyzing":
      overlayTitle = "Analyzing frame…";
      overlayBody = `Running ${feature.detectionLabel} on the live feed.`;
      break;
    default:
      break;
  }

  return (
    <section
      aria-label="Live camera"
      className="flex flex-col rounded-[12px] border border-[#E3E7E1] bg-white p-4 shadow-[0_1px_2px_rgba(20,28,20,0.04)] sm:p-5"
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <div className="flex min-w-0 items-center gap-2 text-[15px] leading-none">
          <span
            aria-hidden="true"
            className={`h-[9px] w-[9px] shrink-0 rounded-full ${dotClass}`}
          />
          <span className="font-medium text-[#1B1F1B]">{statusWord}</span>
          <span aria-hidden="true" className="text-[#B4BAB4]">
            ·
          </span>
          <span className="truncate text-[#2E332E]">
            {feature.detectionLabel}
          </span>
          <span
            aria-hidden="true"
            className="hidden text-[#B4BAB4] sm:inline"
          >
            ·
          </span>
          <span className="hidden whitespace-nowrap font-mono text-[12.5px] text-[#646B64] sm:inline">
            CAM 01
          </span>
          <span aria-hidden="true" className="text-[#B4BAB4]">
            ·
          </span>
          <LiveClock className="whitespace-nowrap font-mono text-[12.5px] tabular-nums text-[#3F453F]" />
        </div>

        <span className="whitespace-nowrap font-mono text-[12.5px] tabular-nums text-[#646B64]">
          {metrics}
        </span>
      </header>

      <div
        ref={stageRef}
        className="relative aspect-video w-full overflow-hidden rounded-[10px] bg-[#E9ECE7]"
      >
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          aria-label="Live webcam preview"
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
            isLive ? "opacity-100" : "opacity-0"
          } ${mirrorCamera ? "-scale-x-100" : ""}`}
        />

        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
        />

        {overlay ? (
          <div
            role={isErrorOverlay ? "alert" : "status"}
            aria-live={isErrorOverlay ? "assertive" : "polite"}
            className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#F7F8F6]/93 px-6 text-center"
          >
            {isErrorOverlay ? (
              <span className="grid h-12 w-12 place-items-center rounded-full bg-[#FDF3DF] text-[#C58A20]">
                <WarningCircle size={24} weight="regular" aria-hidden="true" />
              </span>
            ) : overlay === "paused" ? (
              <span className="grid h-12 w-12 place-items-center rounded-full bg-[#ECEFEA] text-[#3A403A]">
                <Pause size={20} weight="fill" aria-hidden="true" />
              </span>
            ) : (
              <span className="grid h-12 w-12 place-items-center rounded-full border border-[#E0E4DE] bg-white text-[#5FAF37] shadow-[0_1px_2px_rgba(20,28,20,0.04)]">
                <CircleNotch
                  size={22}
                  weight="bold"
                  className="animate-spin"
                  aria-hidden="true"
                />
              </span>
            )}

            <h3 className="mt-4 text-[17px] font-semibold leading-tight tracking-[-0.01em] text-[#1B1F1B]">
              {overlayTitle}
            </h3>
            <p className="mt-1.5 max-w-[380px] text-[13px] leading-[1.55] text-[#6B726B]">
              {overlayBody}
            </p>

            {overlay === "cameraError" ? (
              <button
                type="button"
                onClick={onEnableCamera}
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-[8px] bg-[#1D201D] px-4 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[#2B2F2B] active:bg-[#141714]"
              >
                <ArrowClockwise size={15} weight="bold" aria-hidden="true" />
                Try camera again
              </button>
            ) : overlay === "modelError" ? (
              <button
                type="button"
                onClick={onRetryModels}
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-[8px] bg-[#1D201D] px-4 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[#2B2F2B] active:bg-[#141714]"
              >
                <ArrowClockwise size={15} weight="bold" aria-hidden="true" />
                Retry model load
              </button>
            ) : overlay === "paused" ? (
              <button
                type="button"
                onClick={onResume}
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-[8px] bg-[#1D201D] px-4 text-[13px] font-medium text-white transition-colors duration-150 hover:bg-[#2B2F2B] active:bg-[#141714]"
              >
                <Play size={14} weight="fill" aria-hidden="true" />
                Resume feed
              </button>
            ) : overlay === "camera" && cameraWaitingLong ? (
              <button
                type="button"
                onClick={onEnableCamera}
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-[8px] border border-[#DDE2DC] bg-white px-4 text-[13px] font-medium text-[#2A2F2A] transition-colors duration-150 hover:bg-[#F1F3EF]"
              >
                <ArrowClockwise size={15} weight="bold" aria-hidden="true" />
                Retry camera
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Status announcer for assistive tech, visually hidden. It only changes
          when the camera or model state changes, not on every detection frame. */}
      <span className="sr-only" role="status" aria-live="polite">
        {overlay
          ? overlayTitle
          : resultsReady
            ? `Live ${feature.detectionLabel} running`
            : ""}
      </span>
    </section>
  );
}
