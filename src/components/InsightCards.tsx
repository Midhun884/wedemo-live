/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

"use client";

import { useState } from "react";
import {
  ArrowCounterClockwise,
  Camera,
  Check,
  Minus,
  Plus,
  ScanSmiley,
  Selection,
  Trash,
  UploadSimple,
  User,
  WarningCircle,
  X,
} from "@phosphor-icons/react";

import type {
  AttendanceRow,
  BlacklistAlert,
  BlacklistPerson,
  CameraMode,
  CaptureRecord,
  CaptureSearchState,
  CrowdStatus,
  DemoEvent,
  DemoStats,
  EventTone,
  FaceRecognitionStatus,
  HealthState,
  IntrusionAreaAlert,
  MissingObjectStatus,
  ModelStatus,
  PendingFaceRegistration,
  PersonPresence,
  RegisteredPerson,
  RoiPolygon,
  SeatStatus,
  StaffStatus,
  StreamInfo,
  WaiterInfo,
} from "@/hooks/useVisionDemo";
import { formatSeconds, type SeatRuleMode } from "@/lib/seat";
import {
  CROWD_HEAT_MIN_PEOPLE,
  CROWD_MAX_LIMIT,
  CROWD_MIN_LIMIT,
  CROWD_PRESETS,
} from "@/lib/crowd";
import type { RoiRect } from "@/lib/detection";
import { formatTrackId } from "@/lib/tracker";
import { RESOLUTION_TIERS, classifyResolution } from "@/lib/resolution";
import { formatWaitClock, formatWaitWords } from "@/lib/waiting";
import {
  CLASS_OPTIONS,
  kindForFeature,
  modeMetaFor,
  type ActiveMode,
  type DetectionKind,
  type FeatureId,
  type ObjectMode,
  type RoiModel,
} from "@/lib/features";

const CARD = "glass-card rounded-[28px] p-5 sm:p-6";

function isReady(
  activeFeature: FeatureId,
  cameraMode: CameraMode,
  modelStatus: ModelStatus,
  stats: DemoStats,
) {
  if (cameraMode !== "live") return false;
  if (
    activeFeature === "live" ||
    activeFeature === "health" ||
    activeFeature === "missing"
  ) {
    return true;
  }
  return modelStatus === "ready" && stats.feature === activeFeature;
}

function waitingLabel(
  activeFeature: FeatureId,
  cameraMode: CameraMode,
  modelStatus: ModelStatus,
) {
  if (cameraMode === "error") return "Camera unavailable";
  if (cameraMode === "requesting") return "Waiting for camera";
  if (activeFeature === "live") return "Stream starting";
  if (activeFeature === "health" || activeFeature === "missing") {
    return "Waiting for camera";
  }
  if (modelStatus === "loading") return "Loading detection";
  if (modelStatus === "error") return "Detection unavailable";
  return "Analyzing frame";
}

function eventToneClass(tone: EventTone) {
  if (tone === "red") return "bg-[#E5484D]";
  if (tone === "amber") return "bg-[#F3B63F]";
  return "bg-[#69C43A]";
}

function summarizeObjectDetections(stats: DemoStats) {
  const people = stats.peopleCount;
  const objects = stats.count - people;
  const parts: string[] = [];
  if (people > 0) parts.push(`${people} ${people === 1 ? "person" : "people"}`);
  if (objects > 0) parts.push(`${objects} ${objects === 1 ? "object" : "objects"}`);
  return parts.join(" · ");
}

export function LiveDetectionsCard({
  activeFeature,
  activeMode,
  roiModel,
  roisCount,
  cameraMode,
  modelStatus,
  stats,
  enabledClassesCount,
  health,
  seatsCount,
  seatStatuses,
  waiters,
  blacklistAlerts,
  captures,
  intrusionAreasCount,
  intrusionAlerts,
  staffStatus,
  activeRecognitions,
  registeredPeople,
  attendanceRows,
  streamInfo,
  crowdStatus,
  missingStatus,
}: {
  activeFeature: FeatureId;
  activeMode: ActiveMode;
  roiModel: RoiModel;
  roisCount: number;
  cameraMode: CameraMode;
  modelStatus: ModelStatus;
  stats: DemoStats;
  enabledClassesCount: number;
  health: HealthState;
  seatsCount: number;
  seatStatuses: SeatStatus[];
  waiters: WaiterInfo[];
  blacklistAlerts: BlacklistAlert[];
  captures: CaptureRecord[];
  intrusionAreasCount: number;
  intrusionAlerts: IntrusionAreaAlert[];
  staffStatus: StaffStatus;
  activeRecognitions: PersonPresence[];
  registeredPeople: RegisteredPerson[];
  attendanceRows: AttendanceRow[];
  streamInfo: StreamInfo | null;
  crowdStatus: CrowdStatus;
  missingStatus: MissingObjectStatus;
}) {
  if (activeFeature === "live") {
    const ready = isReady(activeFeature, cameraMode, modelStatus, stats);
    const resolution =
      ready && streamInfo && streamInfo.width > 0 && streamInfo.height > 0
        ? classifyResolution(streamInfo.width, streamInfo.height)
        : null;
    return (
      <section aria-label="Live stream" className={CARD}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Live stream
        </h2>
        <p className="mt-3.5 flex flex-wrap items-baseline gap-x-2 gap-y-1 glass-stat text-[42px] leading-none tabular-nums text-[#0E0E11]">
          {resolution ? resolution.tierLabel : "Live"}
          {resolution ? (
            <span className="text-[18px] font-medium tracking-normal text-[#8a8a93]">
              / {resolution.width} × {resolution.height}
            </span>
          ) : null}
        </p>
        <div
          className="mt-3 flex items-center gap-1"
          role="img"
          aria-label={
            resolution
              ? `Resolution tier ${resolution.tierLabel}, ${resolution.width} by ${resolution.height}`
              : "Stream quality not ready"
          }
        >
          {RESOLUTION_TIERS.map((tier, index) => (
            <span
              key={tier.id}
              className={`h-1.5 flex-1 rounded-full ${
                resolution && index <= resolution.tierIndex
                  ? "bg-[#8FE06A]"
                  : "bg-white/15"
              }`}
            />
          ))}
        </div>
        <div className="mt-1.5 flex justify-between font-mono text-[9px] uppercase leading-none tracking-[0.14em] text-white/45">
          {RESOLUTION_TIERS.map((tier, index) => (
            <span
              key={tier.id}
              className={
                resolution && index === resolution.tierIndex
                  ? "font-semibold text-white/85"
                  : ""
              }
            >
              {tier.label}
            </span>
          ))}
        </div>
        <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
          {ready && resolution
            ? `Raw webcam feed, no detections · ${resolution.aspect} · ${resolution.megapixels} MP`
            : waitingLabel(activeFeature, cameraMode, modelStatus)}
        </p>
      </section>
    );
  }

  if (activeFeature === "waiting") {
    const ready = isReady(activeFeature, cameraMode, modelStatus, stats);
    const count = ready ? waiters.length : null;
    const longest =
      waiters.length > 0
        ? Math.max(...waiters.map((waiter) => waiter.elapsed))
        : 0;
    const summary = !ready
      ? waitingLabel(activeFeature, cameraMode, modelStatus)
      : waiters.length === 0
        ? "No one is waiting right now"
        : waiters.length === 1
          ? `1 person waiting for ${formatWaitWords(longest)}`
          : `${waiters.length} people waiting · longest ${formatWaitWords(longest)}`;

    return (
      <section aria-label="Waiting now" className={CARD}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Waiting now
        </h2>
        <p className="mt-3.5 glass-stat text-[42px] leading-none tabular-nums text-[#0E0E11]">
          {count ?? "—"}
        </p>
        <p className="mt-2 text-[13px] leading-[1.45] text-[#62626a]">
          {summary}
        </p>
      </section>
    );
  }

  if (activeFeature === "blacklist") {
    const ready = isReady(activeFeature, cameraMode, modelStatus, stats);
    const alertCount = ready ? blacklistAlerts.length : 0;
    const faceCount = ready ? stats.count : null;
    const summary = !ready
      ? waitingLabel(activeFeature, cameraMode, modelStatus)
      : alertCount > 0
        ? `${blacklistAlerts[0].name} · ${blacklistAlerts[0].accuracy}% accuracy${alertCount > 1 ? ` · +${alertCount - 1} more` : ""}`
        : faceCount === 0
          ? "No faces detected"
          : "No blacklisted people in frame";

    return (
      <section aria-label="Blacklist watch" className={CARD}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Blacklist watch
        </h2>
        <p
          className={`mt-3.5 glass-stat text-[42px] leading-none tabular-nums ${
            alertCount > 0 ? "text-[#B42318]" : "text-[#0E0E11]"
          }`}
        >
          {ready ? alertCount : "—"}
          {ready && faceCount !== null ? (
            <span className="ml-1.5 text-[18px] font-medium tracking-normal text-[#8a8a93]">
              / {faceCount} in frame
            </span>
          ) : null}
        </p>
        <p className="mt-2 text-[13px] leading-[1.45] text-[#62626a]">
          {summary}
        </p>
      </section>
    );
  }

  if (activeFeature === "deepsort") {
    const ready = isReady(activeFeature, cameraMode, modelStatus, stats);
    const faces = ready ? stats.count : null;
    const summary = !ready
      ? waitingLabel(activeFeature, cameraMode, modelStatus)
      : faces === 0
        ? "No faces in frame · captured photos stay stored"
        : `${faces} ${faces === 1 ? "face" : "faces"} tracked · ${captures.length} ${captures.length === 1 ? "capture" : "captures"} stored`;

    return (
      <section aria-label="Live tracked faces" className={CARD}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Live tracked faces
        </h2>
        <p className="mt-3.5 glass-stat text-[42px] leading-none tabular-nums text-[#0E0E11]">
          {faces ?? "—"}
        </p>
        <p className="mt-2 text-[13px] leading-[1.45] text-[#62626a]">
          {summary}
        </p>
      </section>
    );
  }

  if (activeFeature === "intrusion") {
    const ready = isReady(activeFeature, cameraMode, modelStatus, stats);
    const activeCount = ready
      ? intrusionAlerts.reduce((sum, alert) => sum + alert.trackIds.length, 0)
      : 0;
    const summary = !ready
      ? waitingLabel(activeFeature, cameraMode, modelStatus)
      : intrusionAreasCount === 0
        ? "Mark an area with multiple points to start monitoring"
        : activeCount > 0
          ? `Intrusion detected · ${activeCount} ${activeCount === 1 ? "person" : "people"} inside marked areas`
          : "No intrusion detected";

    return (
      <section aria-label="Intrusion alerts" className={CARD}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Intrusion alerts
        </h2>
        <p
          className={`mt-3.5 glass-stat text-[42px] leading-none tabular-nums ${
            activeCount > 0 ? "text-[#B42318]" : "text-[#0E0E11]"
          }`}
        >
          {ready ? activeCount : "—"}
        </p>
        <p className="mt-2 text-[13px] leading-[1.45] text-[#62626a]">
          {summary}
        </p>
      </section>
    );
  }

  if (activeFeature === "staff") {
    const ready = isReady(activeFeature, cameraMode, modelStatus, stats);
    const state = !ready
      ? waitingLabel(activeFeature, cameraMode, modelStatus)
      : !staffStatus.hasArea
        ? "No area marked"
        : staffStatus.alert
          ? "Missing"
          : staffStatus.present
            ? "Present"
            : "Watching";
    const summary = !ready
      ? waitingLabel(activeFeature, cameraMode, modelStatus)
      : !staffStatus.hasArea
        ? "Mark the designated area on the feed to start"
        : staffStatus.alert
          ? `No staff detected inside the designated area for ${formatSeconds(staffStatus.missingSeconds)}`
          : staffStatus.present
            ? `${staffStatus.presentCount} ${staffStatus.presentCount === 1 ? "person" : "people"} inside the designated area`
            : `No one inside · alert in ${formatSeconds(Math.max(0, staffStatus.threshold - staffStatus.missingSeconds))}`;

    return (
      <section aria-label="Staff coverage" className={CARD}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Staff coverage
        </h2>
        <p
          className={`mt-3.5 glass-stat text-[34px] leading-none ${
            ready && staffStatus.alert ? "text-[#B42318]" : "text-[#0E0E11]"
          }`}
        >
          {state}
        </p>
        <p className="mt-2 text-[13px] leading-[1.45] text-[#62626a]">
          {summary}
        </p>
      </section>
    );
  }

  if (activeFeature === "facerec") {
    const ready = isReady(activeFeature, cameraMode, modelStatus, stats);
    const recognized = ready ? activeRecognitions.length : null;
    const faces = ready ? stats.count : null;
    const recognizedNames = activeRecognitions
      .slice(0, 2)
      .map((item) => {
        const person = registeredPeople.find(
          (entry) => entry.id === item.personId,
        );
        return person ? `${person.name} · ${item.accuracy}%` : null;
      })
      .filter((item): item is string => Boolean(item));
    const summary = !ready
      ? waitingLabel(activeFeature, cameraMode, modelStatus)
      : activeRecognitions.length === 0
        ? faces === 0
          ? "No faces detected"
          : `${faces} ${faces === 1 ? "face" : "faces"} in frame · no registered match yet`
        : recognizedNames.join(" · ") ||
          `${activeRecognitions.length} recognized`;

    return (
      <section aria-label="Recognized people" className={CARD}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Recognized people
        </h2>
        <p className="glass-stat mt-3.5 text-[42px] leading-none tabular-nums text-[#0E0E11]">
          {recognized ?? "—"}
          {ready && faces !== null ? (
            <span className="ml-1.5 text-[18px] font-medium tracking-normal text-[#8a8a93]">
              / {faces} {faces === 1 ? "face" : "faces"}
            </span>
          ) : null}
        </p>
        <p className="mt-2 text-[13px] leading-[1.45] text-[#62626a]">
          {summary}
        </p>
      </section>
    );
  }

  if (activeFeature === "attendance") {
    const ready = isReady(activeFeature, cameraMode, modelStatus, stats);
    const total = ready ? attendanceRows.length : null;
    const insideRows = attendanceRows.filter((row) => row.inside);
    const insideCount = ready ? insideRows.length : 0;
    const insideNames = insideRows.slice(0, 2).map((row) => row.name);
    const summary = !ready
      ? waitingLabel(activeFeature, cameraMode, modelStatus)
      : total === 0
        ? "Add people photos to start attendance"
        : insideCount === 0
          ? "No one inside right now"
          : `${insideNames.join(", ")}${insideCount > 2 ? ` +${insideCount - 2} more` : ""} · checked in`;

    return (
      <section aria-label="Currently inside" className={CARD}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Currently inside
        </h2>
        <p className="glass-stat mt-3.5 text-[42px] leading-none tabular-nums text-[#0E0E11]">
          {ready ? insideCount : "—"}
          {ready && total !== null ? (
            <span className="ml-1.5 text-[18px] font-medium tracking-normal text-[#8a8a93]">
              / {total} {total === 1 ? "person" : "people"}
            </span>
          ) : null}
        </p>
        <p className="mt-2 text-[13px] leading-[1.45] text-[#62626a]">
          {summary}
        </p>
      </section>
    );
  }

  if (activeFeature === "headcount") {
    const ready = isReady(activeFeature, cameraMode, modelStatus, stats);
    const count = ready ? waiters.length : null;
    const summary = !ready
      ? waitingLabel(activeFeature, cameraMode, modelStatus)
      : waiters.length === 0
        ? "No heads detected"
        : `${waiters.length} ${waiters.length === 1 ? "head" : "heads"} detected · each has a stable ID`;

    return (
      <section aria-label="Head count" className={CARD}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Head count
        </h2>
        <p className="mt-3.5 glass-stat text-[42px] leading-none tabular-nums text-[#0E0E11]">
          {count ?? "—"}
        </p>
        <p className="mt-2 text-[13px] leading-[1.45] text-[#62626a]">
          {summary}
        </p>
      </section>
    );
  }

  if (activeFeature === "crowd") {
    const ready = isReady(activeFeature, cameraMode, modelStatus, stats);
    const count = ready ? crowdStatus.count : null;
    const alert = ready && crowdStatus.alert;
    const summary = !ready
      ? waitingLabel(activeFeature, cameraMode, modelStatus)
      : alert
        ? `Crowd alert · more than ${crowdStatus.limit} ${crowdStatus.limit === 1 ? "person" : "people"} in frame`
        : crowdStatus.count === 0
          ? `No heads detected · limit ${crowdStatus.limit}`
          : `${crowdStatus.count} ${crowdStatus.count === 1 ? "person" : "people"} in frame · limit ${crowdStatus.limit}`;

    return (
      <section aria-label="Crowd now" className={CARD}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Crowd now
        </h2>
        <p
          className={`mt-3.5 glass-stat text-[42px] leading-none tabular-nums ${
            alert ? "text-[#B42318]" : "text-[#0E0E11]"
          }`}
        >
          {count ?? "—"}
          {ready ? (
            <span className="ml-1.5 text-[18px] font-medium tracking-normal text-[#8a8a93]">
              / {crowdStatus.limit} limit
            </span>
          ) : null}
        </p>
        <p className="mt-2 text-[13px] leading-[1.45] text-[#62626a]">
          {summary}
        </p>
      </section>
    );
  }

  if (activeFeature === "missing") {
    const ready = isReady(activeFeature, cameraMode, modelStatus, stats);
    const marked = missingStatus.status !== "idle";
    const missing = missingStatus.status === "missing";
    const summary = !ready
      ? waitingLabel(activeFeature, cameraMode, modelStatus)
      : !marked
        ? "Keep the camera stable and mark an object to watch"
        : missing
          ? "Marked object removed from its box"
          : `Marked object in place · ${missingStatus.matchPercent}% match`;

    return (
      <section aria-label="Object watch" className={CARD}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Object watch
        </h2>
        <p
          className={`mt-3.5 glass-stat text-[42px] leading-none ${
            missing ? "text-[#B42318]" : "text-[#0E0E11]"
          }`}
        >
          {!ready ? "—" : !marked ? "Mark" : missing ? "Missing" : "In place"}
        </p>
        <p className="mt-2 text-[13px] leading-[1.45] text-[#62626a]">
          {summary}
        </p>
      </section>
    );
  }

  if (activeFeature === "heatmap") {
    const ready = isReady(activeFeature, cameraMode, modelStatus, stats);
    const count = ready ? stats.count : null;
    const summary = !ready
      ? waitingLabel(activeFeature, cameraMode, modelStatus)
      : stats.count === 0
        ? "No people in frame"
        : `${stats.count} ${stats.count === 1 ? "person" : "people"} in frame · heat builds with dwell time`;

    return (
      <section aria-label="Live heat map" className={CARD}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Live heat map
        </h2>
        <p className="mt-3.5 glass-stat text-[42px] leading-none tabular-nums text-[#0E0E11]">
          {count ?? "—"}
        </p>
        <p className="mt-2 text-[13px] leading-[1.45] text-[#62626a]">
          {summary}
        </p>
      </section>
    );
  }

  if (activeFeature === "seat") {
    const ready = isReady(activeFeature, cameraMode, modelStatus, stats);
    const hasSeats = seatsCount > 0;
    const occupiedCount = seatStatuses.filter((seat) => seat.occupied).length;
    const alertCount = seatStatuses.filter((seat) => seat.alert).length;
    const summary = !ready
      ? waitingLabel(activeFeature, cameraMode, modelStatus)
      : !hasSeats
        ? "Draw a seat to start monitoring"
        : alertCount > 0
          ? `${alertCount} seat ${alertCount === 1 ? "alert" : "alerts"} · ${occupiedCount} of ${seatsCount} occupied`
          : `${occupiedCount} of ${seatsCount} seats occupied`;

    return (
      <section aria-label="Seat occupancy" className={CARD}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Seat occupancy
        </h2>
        <p
          className={`mt-3.5 glass-stat text-[42px] leading-none tabular-nums ${
            ready && alertCount > 0 ? "text-[#B42318]" : "text-[#0E0E11]"
          }`}
        >
          {ready && hasSeats ? occupiedCount : "—"}
          {ready && hasSeats ? (
            <span className="ml-1.5 text-[18px] font-medium tracking-normal text-[#8a8a93]">
              / {seatsCount}
            </span>
          ) : null}
        </p>
        <p className="mt-2 text-[13px] leading-[1.45] text-[#62626a]">
          {summary}
        </p>
      </section>
    );
  }

  if (activeFeature === "health") {
    const statusLabel =
      health.status === "calibrating"
        ? "Calibrating"
        : health.status === "covered"
          ? "Covered"
          : health.status === "moved"
            ? "Moved"
            : "Normal";
    const statusSummary =
      health.status === "calibrating"
        ? "Capturing a camera baseline"
        : health.status === "covered"
          ? "View is blocked, dark or blurred"
          : health.status === "moved"
            ? "Camera position or scene changed"
            : "Scene matches baseline";
    return (
      <section aria-label="Camera health" className={CARD}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Camera health
        </h2>
        <p
          className={`mt-3.5 glass-stat text-[36px] leading-none ${
            health.status === "covered" || health.status === "moved"
              ? "text-[#B42318]"
              : "text-[#0E0E11]"
          }`}
        >
          {statusLabel}
        </p>
        <p className="mt-2 text-[13px] leading-[1.45] text-[#62626a]">
          {statusSummary}
        </p>
      </section>
    );
  }

  const ready = isReady(activeFeature, cameraMode, modelStatus, stats);
  const count = ready ? stats.count : null;

  let summary: string;
  if (!ready) {
    summary = waitingLabel(activeFeature, cameraMode, modelStatus);
  } else if (activeFeature === "roi") {
    if (roisCount === 0) {
      summary = "Draw a region to start detecting";
    } else if (roiModel === "face") {
      const faceWord = stats.count === 1 ? "face" : "faces";
      summary =
        stats.count === 0
          ? "No faces inside regions"
          : `${stats.count} ${faceWord} · ${stats.count * 6} landmarks`;
    } else if (enabledClassesCount === 0) {
      summary = "No classes enabled";
    } else {
      const parts = summarizeObjectDetections(stats);
      summary = parts || "No enabled objects inside regions";
    }
  } else if (activeFeature === "face") {
    const faceWord = stats.count === 1 ? "face" : "faces";
    if (stats.count === 0) {
      summary = "No faces detected";
    } else if (activeMode === "detect") {
      summary = `${stats.count} ${faceWord} · ${stats.count * 6} landmarks`;
    } else if (activeMode === "blur") {
      summary = `${stats.count} ${faceWord} blurred`;
    } else if (activeMode === "pixelate") {
      summary = `${stats.count} ${faceWord} pixelated`;
    } else {
      summary = `${stats.count} ${faceWord} counted`;
    }
  } else if (activeMode !== "detect") {
    const peopleWord = stats.count === 1 ? "person" : "people";
    if (stats.count === 0) {
      summary = "No people in frame";
    } else if (activeMode === "blur") {
      summary = `${stats.count} ${peopleWord} blurred`;
    } else if (activeMode === "pixelate") {
      summary = `${stats.count} ${peopleWord} pixelated`;
    } else {
      summary = `${stats.count} ${peopleWord} removed`;
    }
  } else if (enabledClassesCount === 0) {
    summary = "No classes enabled";
  } else if (stats.count === 0) {
    summary = "No enabled objects in frame";
  } else {
    summary = summarizeObjectDetections(stats);
  }

  return (
    <section aria-label="Live detections" className={CARD}>
      <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
        Live detections
      </h2>
      <p className="mt-3.5 glass-stat text-[42px] leading-none tabular-nums text-[#0E0E11]">
        {count ?? "—"}
      </p>
      <p className="mt-2 text-[13px] leading-[1.45] text-[#62626a]">{summary}</p>
    </section>
  );
}

export function RecentEventsCard({ events }: { events: DemoEvent[] }) {
  const visible = events.slice(0, 4);

  return (
    <section
      aria-label="Recent events"
      className={`${CARD} flex min-h-[200px] flex-1 flex-col`}
    >
      <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
        Recent events
      </h2>

      {visible.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-6 text-center">
          <p className="max-w-[220px] text-[13px] leading-relaxed text-[#8a8a93]">
            Events appear here as the camera detects activity
          </p>
        </div>
      ) : (
        <ul className="mt-2 flex-1">
          {visible.map((event, index) => (
            <li
              key={event.id}
              className={`flex min-h-[44px] items-center gap-3 py-2.5 ${
                index < visible.length - 1 ? "border-b border-white/60" : ""
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-[10px] w-[10px] shrink-0 rounded-[3px] ${eventToneClass(event.tone)}`}
              />
              <span className="min-w-0 flex-1 truncate text-[13.5px] text-[#1D1D21]">
                {event.text}
              </span>
              <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-[#8a8a93]">
                {event.time}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ClassesCard({
  enabledClasses,
  objectMode,
  onToggleClass,
}: {
  enabledClasses: string[];
  objectMode: ObjectMode;
  onToggleClass: (label: string) => void;
}) {
  const enabled = new Set(enabledClasses);

  return (
    <section aria-label="Object classes" className={`${CARD} flex flex-col`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Classes
        </h2>
        <span className="whitespace-nowrap text-[11.5px] text-[#8a8a93]">
          {objectMode === "detect"
            ? `${enabledClasses.length} of ${CLASS_OPTIONS.length} enabled`
            : "Detect mode only"}
        </span>
      </div>

      <div
        role="group"
        aria-label="Object classes to detect"
        className="mt-3.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-2"
      >
        {CLASS_OPTIONS.map((option) => {
          const checked = enabled.has(option.label);
          return (
            <button
              key={option.label}
              type="button"
              role="checkbox"
              aria-checked={checked}
              title={option.display}
              onClick={() => onToggleClass(option.label)}
              className={`inline-flex h-8 w-full min-w-0 items-center gap-2 rounded-[14px] border px-2 text-left text-[12px] transition-colors duration-150 xl:h-7 ${
                checked
                  ? "border-[#BFE3AE] bg-[#E9F6E1] font-medium text-[#2C7A16] hover:bg-[#E1F2D7]"
                  : "border-[#DFE4DD] bg-white/70 text-[#62626a] hover:border-[#C9D1C7] hover:text-[#0E0E11]"
              }`}
            >
              <span
                aria-hidden="true"
                className={`grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[3px] border ${
                  checked
                    ? "border-[#67C23A] bg-[#67C23A] text-white"
                    : "border-[#C9D1C7] bg-white/70"
                }`}
              >
                {checked ? <Check size={10} weight="bold" /> : null}
              </span>
              <span className="min-w-0 flex-1 truncate">{option.display}</span>
            </button>
          );
        })}
      </div>

      {objectMode !== "detect" ? (
        <p className="mt-3 text-[12px] leading-relaxed text-[#8a8a93]">
          Blur, Pixelate, and Empty always target detected people.
        </p>
      ) : null}
    </section>
  );
}

export function RegionsCard({
  rois,
  roiModel,
  roiDrawing,
  onRemoveRoi,
}: {
  rois: RoiRect[];
  roiModel: RoiModel;
  roiDrawing: boolean;
  onRemoveRoi: (id: number) => void;
}) {
  return (
    <section aria-label="Regions" className={`${CARD} flex flex-col`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Regions
        </h2>
        <span className="whitespace-nowrap text-[11.5px] text-[#8a8a93]">
          {rois.length} of 8
        </span>
      </div>

      {rois.length === 0 ? (
        <p className="mt-3 text-[13px] leading-[1.55] text-[#62626a]">
          {roiDrawing
            ? "No regions yet. Drag on the feed to draw one or more rectangles."
            : "No regions yet. Choose Draw region above the feed, then drag on the feed."}
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1.5">
          {rois.map((roi) => (
            <li
              key={roi.id}
              className="flex items-center gap-2 rounded-[18px] border border-white/70 bg-white/55 px-2.5 py-2"
            >
              <span
                aria-hidden="true"
                className={`h-2.5 w-2.5 shrink-0 rounded-[3px] ${
                  roiModel === "face" ? "bg-[#3B82F6]" : "bg-[#67C23A]"
                }`}
              />
              <span className="flex-1 text-[13px] font-medium text-[#1D1D21]">
                ROI {roi.id}
              </span>
              <span className="whitespace-nowrap font-mono text-[11px] tabular-nums text-[#8a8a93]">
                {Math.round(roi.w * 100)}% × {Math.round(roi.h * 100)}%
              </span>
              <button
                type="button"
                onClick={() => onRemoveRoi(roi.id)}
                aria-label={`Remove ROI ${roi.id}`}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[12px] text-[#62626a] transition-colors duration-150 hover:bg-white/70 hover:text-[#0E0E11]"
              >
                <X size={14} weight="bold" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-[12px] leading-relaxed text-[#8a8a93]">
        Only detections whose centre falls inside a region are kept.{" "}
        {roiModel === "object"
          ? "Object detection uses the classes enabled in Object Detection."
          : "Face detections draw blue boxes with red landmark dots."}
      </p>
    </section>
  );
}

export function SeatsCard({
  seats,
  seatStatuses,
  seatMode,
  seatSeconds,
  onSetMode,
  onSetSeconds,
  onRemoveSeat,
}: {
  seats: RoiRect[];
  seatStatuses: SeatStatus[];
  seatMode: SeatRuleMode;
  seatSeconds: number;
  onSetMode: (mode: SeatRuleMode) => void;
  onSetSeconds: (seconds: number) => void;
  onRemoveSeat: (id: number) => void;
}) {
  return (
    <section aria-label="Seats" className={`${CARD} flex flex-col`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Seats
        </h2>
        <span className="whitespace-nowrap text-[11.5px] text-[#8a8a93]">
          {seats.length} of 6
        </span>
      </div>

      <div className="mt-3">
        <span className="text-[12px] font-medium text-[#4C4C53]">
          Alert when
        </span>
        <div
          role="group"
          aria-label="Seat alert condition"
          className="mt-1.5 inline-flex w-full items-center gap-0.5 rounded-full border border-white/70 bg-black/[0.06] p-0.5"
        >
          {(["empty", "occupied"] as const).map((mode) => {
            const selected = seatMode === mode;
            return (
              <button
                key={mode}
                type="button"
                aria-pressed={selected}
                onClick={() => onSetMode(mode)}
                className={`inline-flex h-8 flex-1 items-center justify-center rounded-[14px] px-3 text-[12.5px] capitalize transition-colors duration-150 ${
                  selected
                    ? "bg-[#0B0B0C] font-medium text-white shadow-[0_10px_20px_-12px_rgba(0,0,0,0.7)]"
                    : "text-[#62626a] hover:text-[#0E0E11]"
                }`}
              >
                {mode}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[12px] leading-relaxed text-[#8a8a93]">
          {seatMode === "empty"
            ? "Alerts when no person is detected in a marked seat for the set time."
            : "Alerts when the same track ID stays in a marked seat for the set time."}
        </p>

        <label className="mt-3 flex items-center justify-between gap-3">
          <span className="text-[12px] font-medium text-[#4C4C53]">
            After
          </span>
          <span className="inline-flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={600}
              step={1}
              value={seatSeconds}
              onChange={(event) => onSetSeconds(Number(event.target.value))}
              aria-label="Seat alert seconds"
              className="h-9 w-20 rounded-[18px] border border-white/80 bg-white/70 text-center text-[13px] tabular-nums text-[#0E0E11] focus:border-black/20 focus:outline-none focus:ring-2 focus:ring-black/5"
            />
            <span className="text-[12.5px] text-[#62626a]">seconds</span>
          </span>
        </label>
      </div>

      {seats.length === 0 ? (
        <p className="mt-3 text-[13px] leading-[1.55] text-[#62626a]">
          No seats marked yet. Use Draw seat above the feed, then drag over
          each place a person can sit.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1.5">
          {seats.map((seat) => {
            const status = seatStatuses.find((item) => item.id === seat.id);
            const alert = status?.alert ?? false;
            const occupied = status?.occupied ?? false;
            const statusText = alert
              ? seatMode === "empty"
                ? `Alert · empty ${formatSeconds(status?.emptyElapsed ?? 0)}`
                : `Alert · seated ${formatSeconds(status?.elapsed ?? 0)}`
              : occupied
                ? `Occupied · ${formatSeconds(status?.elapsed ?? 0)}`
                : seatMode === "empty"
                  ? `Empty · ${formatSeconds(status?.emptyElapsed ?? 0)}`
                  : "Empty";
            return (
              <li
                key={seat.id}
                className={`flex items-center gap-2 rounded-[18px] border px-2.5 py-2 ${
                  alert
                    ? "border-[#F1C7C2] bg-[#FDF1EF]"
                    : "border-white/70 bg-white/55"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-2.5 w-2.5 shrink-0 rounded-[3px] ${
                    alert ? "bg-[#E5484D]" : "bg-[#F59E0B]"
                  }`}
                />
                <span className="text-[13px] font-medium text-[#1D1D21]">
                  Seat {seat.id}
                </span>
                <span
                  className={`ml-auto whitespace-nowrap text-[11.5px] tabular-nums ${
                    alert
                      ? "font-medium text-[#B42318]"
                      : "text-[#62626a]"
                  }`}
                >
                  {statusText}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveSeat(seat.id)}
                  aria-label={`Remove seat ${seat.id}`}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[12px] text-[#62626a] transition-colors duration-150 hover:bg-white/70 hover:text-[#0E0E11]"
                >
                  <X size={14} weight="bold" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-3 text-[12px] leading-relaxed text-[#8a8a93]">
        A person counts as sitting when their box centre is inside a marked
        seat. A live counter sits above each seated person&apos;s box and keeps
        running through brief detection dropouts.
      </p>
    </section>
  );
}

export function IntrusionCard({
  areas,
  alerts,
  onRemoveArea,
  onClear,
}: {
  areas: RoiPolygon[];
  alerts: IntrusionAreaAlert[];
  onRemoveArea: (id: number) => void;
  onClear: () => void;
}) {
  return (
    <section aria-label="Intrusion areas" className={`${CARD} flex flex-col`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Intrusion areas
        </h2>
        <span className="whitespace-nowrap text-[11.5px] text-[#8a8a93]">
          {areas.length} of 4
        </span>
      </div>

      {areas.length === 0 ? (
        <p className="mt-3 text-[13px] leading-[1.55] text-[#62626a]">
          No areas marked yet. Click points on the feed to outline an area, add
          as many points as you need, then choose Finish area.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1.5">
          {areas.map((area, index) => {
            const active = alerts.find((item) => item.areaId === area.id);
            const people = active?.trackIds.length ?? 0;
            return (
              <li
                key={area.id}
                className={`flex items-center gap-2 rounded-[18px] border px-2.5 py-2 ${
                  active
                    ? "border-[#F1C7C2] bg-[#FDF1EF]"
                    : "border-white/70 bg-white/55"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-2.5 w-2.5 shrink-0 rounded-[3px] ${
                    active ? "bg-[#E5484D]" : "bg-[#F59E0B]"
                  }`}
                />
                <span className="text-[13px] font-medium text-[#1D1D21]">
                  Area {index + 1}
                </span>
                <span
                  className={`ml-auto whitespace-nowrap text-[11.5px] tabular-nums ${
                    active ? "font-medium text-[#B42318]" : "text-[#62626a]"
                  }`}
                >
                  {active
                    ? `Intrusion · ${people} ${people === 1 ? "person" : "people"}`
                    : `${area.points.length} points`}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveArea(area.id)}
                  aria-label={`Remove intrusion area ${index + 1}`}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[12px] text-[#62626a] transition-colors duration-150 hover:bg-white/70 hover:text-[#0E0E11]"
                >
                  <X size={14} weight="bold" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {areas.length > 0 ? (
        <button
          type="button"
          onClick={onClear}
          className="mt-3 inline-flex h-9 items-center justify-center gap-1.5 self-start rounded-[18px] border border-white/80 bg-white/70 px-3 text-[12.5px] font-medium text-[#2A2A2F] transition-colors duration-150 hover:bg-white/90"
        >
          <Trash size={14} aria-hidden="true" />
          Clear areas
        </button>
      ) : null}

      <p className="mt-3 text-[12px] leading-relaxed text-[#8a8a93]">
        A person is inside an area when their box centre falls inside the
        polygon. Alerts fire as soon as a detected person enters and clear when
        the area is empty.
      </p>
    </section>
  );
}

export function StaffCard({
  area,
  status,
  seconds,
  onSetSeconds,
  onClear,
}: {
  area: RoiPolygon | null;
  status: StaffStatus;
  seconds: number;
  onSetSeconds: (seconds: number) => void;
  onClear: () => void;
}) {
  return (
    <section aria-label="Designated area" className={`${CARD} flex flex-col`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Designated area
        </h2>
        <span
          className={`whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-medium leading-none ${
            status.alert
              ? "bg-[#FDF1EF] text-[#B42318]"
              : status.present
                ? "bg-[#F3FBEE] text-[#2D5A24]"
                : "bg-white/45 text-[#62626a]"
          }`}
        >
          {!area
            ? "Not marked"
            : status.alert
              ? "Staff missing"
              : status.present
                ? "Staff present"
                : "Watching"}
        </span>
      </div>

      {!area ? (
        <p className="mt-3 text-[13px] leading-[1.55] text-[#62626a]">
          No designated area yet. Click points on the feed to outline where
          staff should be, add as many points as you need, then choose Finish
          area.
        </p>
      ) : (
        <p
          className={`mt-3 rounded-[20px] border px-3 py-2.5 text-[13px] leading-[1.5] ${
            status.alert
              ? "border-[#F1C7C2] bg-[#FDF1EF] text-[#8A1F16]"
              : "border-white/70 bg-white/55 text-[#1D1D21]"
          }`}
        >
          {status.alert
            ? `No staff detected inside for ${formatSeconds(status.missingSeconds)}.`
            : status.present
              ? `${status.presentCount} ${status.presentCount === 1 ? "staff member" : "staff members"} detected inside the area.`
              : `No one inside · alert in ${formatSeconds(Math.max(0, status.threshold - status.missingSeconds))}.`}
        </p>
      )}

      <label className="mt-3 flex items-center justify-between gap-3">
        <span className="text-[12px] font-medium text-[#4C4C53]">
          Alert after
        </span>
        <span className="inline-flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={600}
            step={1}
            value={seconds}
            onChange={(event) => onSetSeconds(Number(event.target.value))}
            aria-label="Staff alert seconds"
            className="h-9 w-20 rounded-[18px] border border-white/80 bg-white/70 text-center text-[13px] tabular-nums text-[#0E0E11] focus:border-black/20 focus:outline-none focus:ring-2 focus:ring-black/5"
          />
          <span className="text-[12.5px] text-[#62626a]">seconds</span>
        </span>
      </label>

      {area ? (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-[18px] border border-white/70 bg-white/55 px-2.5 py-2">
          <span className="text-[12.5px] text-[#4C4C53]">
            Area marked · {area.points.length} points
          </span>
          <button
            type="button"
            onClick={onClear}
            className="inline-flex h-7 items-center rounded-[12px] border border-white/80 bg-white/70 px-2 text-[11.5px] font-medium text-[#2A2A2F] transition-colors duration-150 hover:bg-white/90"
          >
            Clear area
          </button>
        </div>
      ) : null}

      {status.lastSeen ? (
        <div className="mt-3 flex items-center gap-2.5 rounded-[20px] border border-white/70 bg-white/55 p-2">
          {status.lastSeen.thumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={status.lastSeen.thumbnail}
              alt={`Last person seen in the area, ID ${formatTrackId(status.lastSeen.trackId)}`}
              className="h-11 w-11 shrink-0 rounded-[14px] border border-white/70 object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] border border-white/70 bg-white/70 text-[#8a8a93]"
            >
              <User size={18} aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-[12.5px] font-medium leading-tight text-[#1D1D21]">
              Last seen · Person · ID {formatTrackId(status.lastSeen.trackId)}
            </p>
            <p className="mt-1 text-[11.5px] leading-none text-[#8a8a93]">
              {status.present
                ? "Currently in the designated area"
                : `At ${status.lastSeen.timeLabel}${
                    status.secondsSinceLastSeen !== null
                      ? ` · ${formatSeconds(status.secondsSinceLastSeen)} ago`
                      : ""
                  }`}
            </p>
          </div>
        </div>
      ) : area ? (
        <p className="mt-3 text-[12px] leading-relaxed text-[#8a8a93]">
          No one has been seen inside the designated area yet.
        </p>
      ) : null}

      <p className="mt-3 text-[12px] leading-relaxed text-[#8a8a93]">
        Any tracked person inside the area keeps it covered. When nobody is
        detected inside for the set time, a staff missing alert fires.
      </p>
    </section>
  );
}

export function AttendanceCard({
  rows,
  faceApiStatus,
  photoProcessing,
  photoError,
  canRegister,
  onUploadPhotos,
  onRemovePerson,
  onReset,
}: {
  rows: AttendanceRow[];
  faceApiStatus: FaceRecognitionStatus;
  photoProcessing: boolean;
  photoError: string | null;
  canRegister: boolean;
  onUploadPhotos: (files: File[]) => void;
  onRemovePerson: (id: string) => void;
  onReset: () => void;
}) {
  const anySeen = rows.some((row) => row.firstSeen !== null);

  return (
    <section aria-label="Attendance" className={`${CARD} flex flex-col`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Attendance
        </h2>
        <span className="flex items-center gap-2 whitespace-nowrap text-[11.5px] text-[#8a8a93]">
          {rows.length} {rows.length === 1 ? "person" : "people"}
          {anySeen ? (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex h-6 items-center rounded-full border border-white/80 bg-white/70 px-2 text-[11px] font-medium text-[#2A2A2F] transition-colors duration-150 hover:bg-white"
            >
              Reset
            </button>
          ) : null}
        </span>
      </div>

      {rows.length === 0 ? (
        <p className="mt-3 text-[13px] leading-[1.55] text-[#62626a]">
          No people yet. Add one or more photos of people — each face is
          registered and tracked automatically for check-in and check-out.
        </p>
      ) : (
        <ul aria-label="Attendance people" className="mt-3 flex flex-col gap-1.5">
          {rows.map((row) => (
            <li
              key={row.personId}
              className={`flex items-center gap-2.5 rounded-[18px] border p-2 pr-2 ${
                row.inside
                  ? "border-[#BFE3AE] bg-[#F1FAEB]"
                  : "border-white/70 bg-white/55"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={row.thumbnail}
                alt={`${row.name} photo`}
                className="h-12 w-12 shrink-0 rounded-[12px] border border-white/70 object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-[13px] font-medium leading-tight text-[#1D1D21]">
                  <span className="truncate">{row.name}</span>
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold uppercase leading-none tracking-[0.08em] ${
                      row.inside
                        ? "bg-[#E1F2D7] text-[#2C7A16]"
                        : "bg-black/10 text-[#62626a]"
                    }`}
                  >
                    {row.inside ? "In" : "Out"}
                  </span>
                </p>
                <p className="mt-1.5 text-[11.5px] leading-none text-[#62626a]">
                  {row.firstSeen !== null
                    ? `First seen ${timeOfDay(row.firstSeen)} · Last seen ${timeOfDay(row.lastSeen)}`
                    : "Not seen yet"}
                </p>
                <p className="mt-1.5 text-[11px] leading-none text-[#8a8a93]">
                  {row.firstSeen !== null
                    ? `Inside ${formatSeconds(row.durationSeconds)} · ${row.percent}% presence`
                    : "Waiting for a match on the live feed"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRemovePerson(row.personId)}
                aria-label={`Remove ${row.name}`}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#62626a] transition-colors duration-150 hover:bg-white hover:text-[#0E0E11]"
              >
                <X size={14} weight="bold" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3">
        <PhotoUploadButton
          label="Add people photos"
          busyLabel="Adding photos…"
          ariaLabel="Add attendance photos"
          disabled={!canRegister || faceApiStatus !== "ready"}
          busy={photoProcessing}
          multiple
          onFiles={onUploadPhotos}
        />
      </div>

      {photoError ? (
        <p
          role="alert"
          className="mt-2 rounded-[12px] border border-[#F1C7C2] bg-[#FDF1EF] px-3 py-2 text-[12px] leading-[1.45] text-[#A1281D]"
        >
          {photoError}
        </p>
      ) : null}
      <RecognitionNote status={faceApiStatus} />

      <p className="mt-3 text-[12px] leading-relaxed text-[#8a8a93]">
        Select several photos at once; names come from the file names.
        Check-in and check-out are logged while Attendance is open. People are
        shared with Face Recognition.
      </p>
    </section>
  );
}

export function AttendanceChartCard({ rows }: { rows: AttendanceRow[] }) {
  const total = rows.length;
  const insideCount = rows.filter((row) => row.inside).length;
  const avgPercent =
    total > 0
      ? Math.round(
          rows.reduce((sum, row) => sum + row.percent, 0) / total,
        )
      : 0;
  const circumference = 2 * Math.PI * 40;
  const dash = (circumference * avgPercent) / 100;

  return (
    <section aria-label="Attendance chart" className={`${CARD} flex flex-col`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Attendance chart
        </h2>
        <span className="whitespace-nowrap text-[11.5px] text-[#8a8a93]">
          In / out · % of time inside
        </span>
      </div>

      {total === 0 ? (
        <p className="mt-3 text-[13px] leading-[1.55] text-[#62626a]">
          Charts appear once people are added. The ring shows average presence;
          the bars show each person&apos;s percentage and time inside.
        </p>
      ) : (
        <>
          <div className="mt-3 flex items-center gap-4">
            <div
              className="relative h-[104px] w-[104px] shrink-0"
              role="img"
              aria-label={`${avgPercent}% average presence, ${insideCount} of ${total} people inside now`}
            >
              <svg viewBox="0 0 96 96" className="h-full w-full -rotate-90">
                <defs>
                  <linearGradient
                    id="attendanceRing"
                    x1="0"
                    y1="0"
                    x2="1"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#7c6bf0" />
                    <stop offset="100%" stopColor="#3b57d6" />
                  </linearGradient>
                </defs>
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  fill="none"
                  stroke="rgba(15,15,25,0.08)"
                  strokeWidth="9"
                />
                <circle
                  cx="48"
                  cy="48"
                  r="40"
                  fill="none"
                  stroke="url(#attendanceRing)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={`${dash} ${Math.max(0, circumference - dash)}`}
                  className="transition-[stroke-dasharray] duration-500 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-[23px] font-semibold leading-none tracking-[-0.03em] text-[#0E0E11]">
                  {avgPercent}%
                </span>
                <span className="mt-1 text-[8.5px] font-semibold uppercase leading-none tracking-[0.08em] text-[#8a8a93]">
                  avg inside
                </span>
              </div>
            </div>
            <div className="min-w-0">
              <p className="text-[14px] font-medium leading-tight text-[#0E0E11]">
                {insideCount} of {total} inside now
              </p>
              <p className="mt-1.5 text-[12px] leading-[1.5] text-[#62626a]">
                Average share of time inside since each person was first seen.
              </p>
            </div>
          </div>

          <ul
            aria-label="Attendance percentages"
            className="mt-4 flex flex-col gap-2.5"
          >
            {rows.map((row) => (
              <li key={row.personId}>
                <div className="flex items-center justify-between gap-2 text-[12.5px]">
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        row.inside ? "bg-[#58c26a]" : "bg-[#7c6bf0]"
                      }`}
                    />
                    <span className="truncate font-medium text-[#1D1D21]">
                      {row.name}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums text-[#62626a]">
                    {row.percent}% · {formatSeconds(row.durationSeconds)}
                  </span>
                </div>
                <div
                  className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-black/10"
                  role="img"
                  aria-label={`${row.name}: ${row.percent}% presence, ${formatSeconds(row.durationSeconds)} inside`}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-500 ease-out"
                    style={{
                      width: `${Math.max(row.percent > 0 ? 4 : 0, row.percent)}%`,
                      backgroundImage: row.inside
                        ? "linear-gradient(90deg,#58c26a,#2f9e55)"
                        : "linear-gradient(90deg,#7c6bf0,#3b57d6)",
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="mt-3 text-[12px] leading-relaxed text-[#8a8a93]">
        Based on automatic in/out sessions from the live feed. Green bars are
        people currently inside.
      </p>
    </section>
  );
}

export function WaitingCard({
  waiters,
  cameraMode,
  paused,
  variant = "waiting",
}: {
  waiters: WaiterInfo[];
  cameraMode: CameraMode;
  paused: boolean;
  variant?: "waiting" | "count";
}) {
  const canSee = cameraMode === "live" && !paused;
  const isCount = variant === "count";
  const title = isCount ? "Heads in frame" : "People waiting";
  const rowLabel = (elapsed: number) =>
    isCount
      ? `In frame for ${formatWaitWords(elapsed)}`
      : `Waiting for ${formatWaitWords(elapsed)}`;

  return (
    <section aria-label={title} className={`${CARD} flex flex-col`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          {title}
        </h2>
        <span className="whitespace-nowrap text-[11.5px] text-[#8a8a93]">
          {waiters.length} in frame
        </span>
      </div>

      {waiters.length === 0 ? (
        <p className="mt-3 text-[13px] leading-[1.55] text-[#62626a]">
          {canSee
            ? isCount
              ? "No heads detected right now. Each head appears here with a snapshot, track ID and a live timer."
              : "No one is waiting right now. Each detected head appears here with a snapshot, track ID and live wait timer."
            : "Start or resume the feed to see the people in frame."}
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {waiters.map((waiter) => {
            const id = formatTrackId(waiter.trackId);
            return (
              <li
                key={waiter.trackId}
                className="flex items-center gap-2.5 rounded-[20px] border border-white/70 bg-white/55 p-2"
              >
                {waiter.snapshot ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={waiter.snapshot}
                    alt={`Snapshot of head ID ${id}`}
                    className="h-12 w-12 shrink-0 rounded-[18px] border border-white/80 object-cover"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-[18px] border border-white/80 bg-white/70 text-[#8a8a93]"
                  >
                    <User size={20} aria-hidden="true" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold leading-tight tracking-[-0.01em] text-[#0E0E11]">
                    Head · ID {id}
                  </p>
                  <p className="mt-1 text-[11.5px] leading-[1.35] text-[#62626a]">
                    {rowLabel(waiter.elapsed)}
                  </p>
                </div>
                <span
                  aria-label={`Timer ${formatWaitClock(waiter.elapsed)}`}
                  className="ml-auto shrink-0 rounded-[12px] bg-[#101210] px-2 py-1 font-mono text-[11.5px] font-semibold leading-none tabular-nums text-[#D9F7C5]"
                >
                  {formatWaitClock(waiter.elapsed)}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-3 text-[12px] leading-relaxed text-[#8a8a93]">
        {isCount
          ? "Each head keeps the same ID and timer while it stays in frame. A new timer starts if a head leaves and comes back."
          : "A person keeps the same timer while tracked; the counter above each head updates live. The timer starts again if they leave the frame."}
      </p>
    </section>
  );
}

export function CrowdCard({
  limit,
  status,
  cameraMode,
  paused,
  onSetLimit,
}: {
  limit: number;
  status: CrowdStatus;
  cameraMode: CameraMode;
  paused: boolean;
  onSetLimit: (limit: number) => void;
}) {
  const canSee = cameraMode === "live" && !paused;
  const alert = canSee && status.alert;

  return (
    <section aria-label="Crowd limit" className={`${CARD} flex flex-col`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Crowd limit
        </h2>
        <span
          className={`whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-medium leading-none ${
            alert
              ? "bg-[#FDF1EF] text-[#B42318]"
              : canSee
                ? "bg-[#F3FBEE] text-[#2D5A24]"
                : "bg-white/45 text-[#62626a]"
          }`}
        >
          {!canSee ? "Paused" : alert ? "Over limit" : "Within limit"}
        </span>
      </div>

      <p
        className={`mt-3 rounded-[20px] border px-3 py-2.5 text-[13px] leading-[1.5] ${
          alert
            ? "border-[#F1C7C2] bg-[#FDF1EF] text-[#8A1F16]"
            : "border-white/70 bg-white/55 text-[#1D1D21]"
        }`}
      >
        {!canSee
          ? "Start or resume the feed to count people."
          : alert
            ? `Crowd alert — ${status.count} people are in frame, over the limit of ${limit}.`
            : `${status.count} ${status.count === 1 ? "person" : "people"} in frame. Alert fires above ${limit}.`}
      </p>

      <div className="mt-3">
        <span className="text-[12px] font-medium text-[#4C4C53]">
          Alert when more than
        </span>
        <div className="mt-1.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSetLimit(limit - 1)}
            disabled={limit <= CROWD_MIN_LIMIT}
            aria-label="Decrease crowd limit"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/80 bg-white/70 text-[#2A2A2F] transition-colors duration-150 hover:bg-white/90 disabled:cursor-default disabled:opacity-40"
          >
            <Minus size={14} weight="bold" aria-hidden="true" />
          </button>
          <input
            type="number"
            min={CROWD_MIN_LIMIT}
            max={CROWD_MAX_LIMIT}
            step={1}
            value={limit}
            onChange={(event) => onSetLimit(Number(event.target.value))}
            aria-label="Crowd limit"
            className="h-9 w-20 rounded-[18px] border border-white/80 bg-white/70 text-center text-[13px] tabular-nums text-[#0E0E11] focus:border-black/20 focus:outline-none focus:ring-2 focus:ring-black/5"
          />
          <button
            type="button"
            onClick={() => onSetLimit(limit + 1)}
            disabled={limit >= CROWD_MAX_LIMIT}
            aria-label="Increase crowd limit"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/80 bg-white/70 text-[#2A2A2F] transition-colors duration-150 hover:bg-white/90 disabled:cursor-default disabled:opacity-40"
          >
            <Plus size={14} weight="bold" aria-hidden="true" />
          </button>
          <span className="text-[12.5px] text-[#62626a]">people</span>
        </div>

        <div
          role="group"
          aria-label="Crowd limit presets"
          className="mt-2.5 flex flex-wrap items-center gap-1.5"
        >
          {CROWD_PRESETS.map((preset) => {
            const selected = preset === limit;
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={selected}
                onClick={() => onSetLimit(preset)}
                className={`inline-flex h-8 min-w-10 items-center justify-center rounded-full border px-3 text-[12.5px] tabular-nums transition-colors duration-150 ${
                  selected
                    ? "border-[#0B0B0C] bg-[#0B0B0C] font-medium text-white"
                    : "border-white/80 bg-white/70 text-[#2A2A2F] hover:bg-white/90"
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[12px] leading-relaxed text-[#8a8a93]">
          The feed turns red and a crowd alert fires as soon as more people than
          this limit are in frame.
        </p>
      </div>

      <div className="mt-3">
        <div className="flex items-center gap-2 text-[11px] text-[#8a8a93]">
          <span>Few</span>
          <span
            aria-hidden="true"
            className="h-2 flex-1 rounded-full bg-[linear-gradient(90deg,#2563EB_0%,#22C55E_28%,#FACC15_52%,#F97316_74%,#EF4444_100%)]"
          />
          <span>Many people</span>
        </div>
        <p className="mt-2 text-[12px] leading-relaxed text-[#8a8a93]">
          The live heat map appears only when more than {CROWD_HEAT_MIN_PEOPLE}{" "}
          people are in frame, highlighting the places where heads cluster.
          {canSee && status.count <= CROWD_HEAT_MIN_PEOPLE
            ? ` It is off right now at ${status.count} ${status.count === 1 ? "person" : "people"}.`
            : ""}
        </p>
      </div>
    </section>
  );
}

export function MissingObjectCard({
  status,
  area,
  cameraMode,
  paused,
  onClear,
}: {
  status: MissingObjectStatus;
  area: RoiRect | null;
  cameraMode: CameraMode;
  paused: boolean;
  onClear: () => void;
}) {
  const canSee = cameraMode === "live" && !paused;
  const marked = area !== null && status.status !== "idle";
  const missing = status.status === "missing";

  return (
    <section aria-label="Missing object" className={`${CARD} flex flex-col`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Missing object
        </h2>
        <span
          className={`whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-medium leading-none ${
            missing
              ? "bg-[#FDF1EF] text-[#B42318]"
              : marked
                ? "bg-[#F3FBEE] text-[#2D5A24]"
                : "bg-white/45 text-[#62626a]"
          }`}
        >
          {!marked ? "Not marked" : missing ? "Object missing" : "Watching"}
        </span>
      </div>

      <div className="mt-3 rounded-[20px] border border-[#F1E0BC] bg-[#FEF8EA]/80 px-3 py-2.5">
        <p className="flex items-center gap-1.5 text-[12px] font-semibold leading-none text-[#8A5A12]">
          <Selection size={14} weight="bold" aria-hidden="true" />
          Keep the camera stable before marking
        </p>
        <ol className="mt-2 list-decimal space-y-1 pl-4 text-[12px] leading-[1.45] text-[#7A5320]">
          <li>Keep the camera steady — don&apos;t bump or move it.</li>
          <li>Drag a box around the object on the live feed.</li>
          <li>Leave the box clear; if the object disappears, an alert fires.</li>
        </ol>
      </div>

      {marked ? (
        <div
          className={`mt-3 flex items-center gap-2.5 rounded-[20px] border p-2 ${
            missing
              ? "border-[#F1C7C2] bg-[#FDF1EF]"
              : "border-white/70 bg-white/55"
          }`}
        >
          {status.thumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={status.thumbnail}
              alt="Reference photo of the marked object"
              className="h-14 w-14 shrink-0 rounded-[14px] border border-white/70 object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="grid h-14 w-14 shrink-0 place-items-center rounded-[14px] border border-white/70 bg-white/70 text-[#8a8a93]"
            >
              <Selection size={20} aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p
              className={`text-[12.5px] font-semibold leading-tight ${
                missing ? "text-[#A1281D]" : "text-[#1D1D21]"
              }`}
            >
              {missing ? "Object missing" : "Marked object"}
            </p>
            <p className="mt-1 text-[11.5px] leading-[1.35] text-[#62626a]">
              {!canSee
                ? "Start or resume the feed to keep watching."
                : missing
                  ? "Removed from the marked box."
                  : `In place · ${status.matchPercent}% match`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClear}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-white/80 bg-white/70 px-2.5 text-[11.5px] font-medium text-[#2A2A2F] transition-colors duration-150 hover:bg-white/90"
          >
            <Trash size={13} aria-hidden="true" />
            Clear
          </button>
        </div>
      ) : (
        <p className="mt-3 text-[13px] leading-[1.55] text-[#62626a]">
          No object marked yet. Keep the camera stable, then drag a box around
          the object you want to watch.
        </p>
      )}

      {missing && canSee ? (
        <p
          role="alert"
          className="mt-3 flex items-center gap-2 rounded-[18px] border border-[#F1C7C2] bg-[#FDF1EF] px-3 py-2 text-[12.5px] font-medium leading-[1.4] text-[#A1281D]"
        >
          <WarningCircle
            size={15}
            weight="fill"
            aria-hidden="true"
            className="shrink-0"
          />
          Object missing from the marked box.
        </p>
      ) : null}

      <p className="mt-3 text-[12px] leading-relaxed text-[#8a8a93]">
        The marked box is compared with its reference photo several times a
        second, and the marked object&apos;s edges are outlined on the feed
        while it is watched. If you move the camera, clear the object and mark
        it again.
      </p>
    </section>
  );
}

function PhotoUploadButton({
  label,
  busyLabel,
  ariaLabel,
  disabled,
  busy,
  onFile,
  onFiles,
  multiple = false,
  tone = "dark",
}: {
  label: string;
  busyLabel: string;
  ariaLabel: string;
  disabled: boolean;
  busy: boolean;
  onFile?: (file: File) => void;
  onFiles?: (files: File[]) => void;
  multiple?: boolean;
  tone?: "dark" | "light";
}) {
  const inactive = disabled || busy;
  return (
    <label
      className={`relative inline-flex h-9 w-full items-center justify-center gap-2 rounded-[18px] px-3 text-[12.5px] font-medium transition-colors duration-150 ${
        tone === "dark"
          ? "bg-[#0B0B0C] text-white hover:bg-[#232326]"
          : "border border-white/80 bg-white/70 text-[#111114] hover:bg-white/90"
      } ${inactive ? "cursor-default opacity-55" : "cursor-pointer"}`}
    >
      <UploadSimple size={15} weight="bold" aria-hidden="true" />
      {busy ? busyLabel : label}
      <input
        type="file"
        accept="image/*"
        multiple={multiple}
        aria-label={ariaLabel}
        disabled={inactive}
        className="sr-only"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length === 0) return;
          if (onFiles) onFiles(files);
          else if (onFile && files[0]) onFile(files[0]);
        }}
      />
    </label>
  );
}

function timeOfDay(ms: number | null): string {
  if (ms === null) return "—";
  return new Date(ms).toTimeString().slice(0, 8);
}

function RecognitionNote({
  status,
}: {
  status: FaceRecognitionStatus;
}) {
  if (status === "ready") return null;
  return (
    <p
      className={`mt-2 rounded-[18px] px-3 py-2 text-[12px] leading-[1.45] ${
        status === "loading"
          ? "border border-white/80 bg-white/55 text-[#62626a]"
          : "border border-[#F1C7C2] bg-[#FDF1EF] text-[#A1281D]"
      }`}
    >
      {status === "loading"
        ? "Face recognition is loading…"
        : "Face recognition couldn't start. Check your connection and retry from the camera overlay."}
    </p>
  );
}

function RegistrationForm({
  pending,
  onCreate,
  onCancel,
}: {
  pending: PendingFaceRegistration;
  onCreate: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(pending.suggestedName ?? "");

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) onCreate(name);
      }}
      className="mt-3 rounded-[20px] border border-white/80 bg-white/55 p-3"
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={pending.thumbnail}
          alt="Captured face preview"
          className="h-14 w-14 shrink-0 rounded-[18px] border border-white/70 object-cover"
        />
        <div className="min-w-0 flex-1">
          <span className="block text-[11px] font-medium uppercase tracking-[0.06em] text-[#8a8a93]">
            {pending.source === "photo" ? "From uploaded photo" : "From live feed"}
          </span>
          <label
            htmlFor="person-name"
            className="mt-1 block text-[12px] font-medium text-[#4C4C53]"
          >
            Name this person
          </label>
          <input
            id="person-name"
            name="person-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={24}
            placeholder="Enter name"
            autoComplete="off"
            className="mt-1.5 h-9 w-full rounded-[18px] border border-white/80 bg-white/70 px-2.5 text-[13px] text-[#0E0E11] placeholder:text-[#9a9aa3] focus:border-black/20 focus:outline-none focus:ring-2 focus:ring-black/5"
          />
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="submit"
          disabled={!name.trim()}
          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[18px] bg-[#0B0B0C] px-3 text-[12.5px] font-medium text-white transition-colors duration-150 hover:bg-[#232326] disabled:cursor-default disabled:bg-black/10 disabled:text-black/35"
        >
          <Check size={14} weight="bold" aria-hidden="true" />
          Save person
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-9 items-center rounded-[18px] border border-white/80 bg-white/70 px-3 text-[12.5px] font-medium text-[#2A2A2F] transition-colors duration-150 hover:bg-white/90"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function PeopleCard({
  registeredPeople,
  activeRecognitions,
  faceApiStatus,
  faceEnrolling,
  pendingRegistration,
  photoProcessing,
  photoError,
  canRegister,
  onStartEnrollment,
  onCancelEnrollment,
  onUploadPhoto,
  onSaveName,
  onCancelPending,
  onRemovePerson,
}: {
  registeredPeople: RegisteredPerson[];
  activeRecognitions: PersonPresence[];
  faceApiStatus: FaceRecognitionStatus;
  faceEnrolling: boolean;
  pendingRegistration: PendingFaceRegistration | null;
  photoProcessing: boolean;
  photoError: string | null;
  canRegister: boolean;
  onStartEnrollment: () => void;
  onCancelEnrollment: () => void;
  onUploadPhoto: (file: File) => void;
  onSaveName: (name: string) => void;
  onCancelPending: () => void;
  onRemovePerson: (id: string) => void;
}) {
  const peoplePending =
    pendingRegistration?.target === "people" ? pendingRegistration : null;

  return (
    <section aria-label="People" className={`${CARD} flex flex-col`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          People
        </h2>
        <span className="whitespace-nowrap text-[11.5px] text-[#8a8a93]">
          {registeredPeople.length} registered
        </span>
      </div>

      {registeredPeople.length === 0 ? (
        <p className="mt-3 text-[13px] leading-[1.55] text-[#62626a]">
          No one registered yet. Upload a photo of a person, or capture their
          face from the feed, and they will be shown with an accuracy score
          whenever they appear in the live feed.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1.5">
          {registeredPeople.map((person) => {
            const live = activeRecognitions.find(
              (item) => item.personId === person.id,
            );
            return (
              <li
                key={person.id}
                className={`flex items-center gap-2.5 rounded-[18px] border p-1.5 pr-2 ${
                  live
                    ? "border-[#BFE3AE] bg-[#F1FAEB]"
                    : "border-white/70 bg-white/55"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={person.thumbnail}
                  alt={`${person.name} photo`}
                  className="h-11 w-11 shrink-0 rounded-[12px] border border-white/70 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium leading-tight text-[#1D1D21]">
                    {person.name}
                  </p>
                  <p
                    className={`mt-1 flex items-center gap-1.5 text-[11.5px] leading-none ${
                      live ? "font-medium text-[#2C7A16]" : "text-[#8a8a93]"
                    }`}
                  >
                    {live ? (
                      <>
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 rounded-full bg-[#67C23A]"
                        />
                        In frame · {live.accuracy}% accuracy
                      </>
                    ) : (
                      "Not in frame"
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemovePerson(person.id)}
                  aria-label={`Remove ${person.name}`}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[12px] text-[#62626a] transition-colors duration-150 hover:bg-white/70 hover:text-[#0E0E11]"
                >
                  <X size={14} weight="bold" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {peoplePending ? (
        <RegistrationForm
          key={peoplePending.id}
          pending={peoplePending}
          onCreate={onSaveName}
          onCancel={onCancelPending}
        />
      ) : faceEnrolling && !photoProcessing ? (
        <div className="mt-3">
          <p className="rounded-[18px] border border-[#F1E0BC] bg-[#FEF8EA] px-3 py-2 text-[12.5px] leading-[1.45] text-[#8A5A12]">
            Click a face in the feed to capture it.
          </p>
          <button
            type="button"
            onClick={onCancelEnrollment}
            className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-[18px] border border-white/80 bg-white/70 px-3 text-[12.5px] font-medium text-[#2A2A2F] transition-colors duration-150 hover:bg-white/90"
          >
            Cancel registration
          </button>
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          <PhotoUploadButton
            label="Upload photo"
            busyLabel="Finding face in photo…"
            ariaLabel="Upload person photo"
            disabled={!canRegister || faceApiStatus !== "ready"}
            busy={photoProcessing}
            onFile={onUploadPhoto}
          />
          <button
            type="button"
            onClick={onStartEnrollment}
            disabled={!canRegister || faceApiStatus !== "ready" || photoProcessing}
            className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-[18px] border border-white/80 bg-white/70 px-3 text-[12.5px] font-medium text-[#111114] transition-colors duration-150 hover:bg-white/90 disabled:cursor-default disabled:opacity-50"
          >
            <ScanSmiley size={15} weight="bold" aria-hidden="true" />
            Register face from feed
          </button>
        </div>
      )}

      {photoError ? (
        <p
          role="alert"
          className="mt-2 rounded-[18px] border border-[#F1C7C2] bg-[#FDF1EF] px-3 py-2 text-[12px] leading-[1.45] text-[#A1281D]"
        >
          {photoError}
        </p>
      ) : null}
      <RecognitionNote status={faceApiStatus} />

      <p className="mt-3 text-[12px] leading-relaxed text-[#8a8a93]">
        Faces are matched locally with face-api.js descriptors; three matching
        frames name the track and show its accuracy. People and photos stay in
        this browser.
      </p>
    </section>
  );
}

export function BlacklistCard({
  people,
  alerts,
  faceApiStatus,
  faceEnrolling,
  pendingRegistration,
  photoProcessing,
  photoError,
  canRegister,
  onStartEnrollment,
  onCancelEnrollment,
  onUploadPhoto,
  onSaveName,
  onCancelPending,
  onRemovePerson,
}: {
  people: BlacklistPerson[];
  alerts: BlacklistAlert[];
  faceApiStatus: FaceRecognitionStatus;
  faceEnrolling: boolean;
  pendingRegistration: PendingFaceRegistration | null;
  photoProcessing: boolean;
  photoError: string | null;
  canRegister: boolean;
  onStartEnrollment: () => void;
  onCancelEnrollment: () => void;
  onUploadPhoto: (file: File) => void;
  onSaveName: (name: string) => void;
  onCancelPending: () => void;
  onRemovePerson: (id: string) => void;
}) {
  const blacklistPending =
    pendingRegistration?.target === "blacklist" ? pendingRegistration : null;

  return (
    <section aria-label="Blacklist" className={`${CARD} flex flex-col`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Blacklist
        </h2>
        <span className="whitespace-nowrap text-[11.5px] text-[#8a8a93]">
          {people.length} {people.length === 1 ? "person" : "people"}
        </span>
      </div>

      {people.length === 0 ? (
        <p className="mt-3 text-[13px] leading-[1.55] text-[#62626a]">
          No one blacklisted yet. Upload a photo of a person to watch for. If
          they appear in the live feed, a red alert shows their photo on the
          left of the feed.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-1.5">
          {people.map((person) => {
            const alert = alerts.find((item) => item.personId === person.id);
            return (
              <li
                key={person.id}
                className={`flex items-center gap-2.5 rounded-[18px] border p-1.5 pr-2 ${
                  alert
                    ? "border-[#F1C7C2] bg-[#FDF1EF]"
                    : "border-white/70 bg-white/55"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={person.thumbnail}
                  alt={`${person.name} blacklist photo`}
                  className="h-11 w-11 shrink-0 rounded-[12px] border border-white/70 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium leading-tight text-[#1D1D21]">
                    {person.name}
                  </p>
                  <p
                    className={`mt-1 flex items-center gap-1.5 text-[11.5px] leading-none ${
                      alert
                        ? "font-semibold text-[#B42318]"
                        : "text-[#8a8a93]"
                    }`}
                  >
                    {alert ? (
                      <>
                        <WarningCircle size={13} weight="fill" aria-hidden="true" />
                        Detected · {alert.accuracy}% accuracy
                      </>
                    ) : (
                      "Not in frame"
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemovePerson(person.id)}
                  aria-label={`Remove ${person.name} from blacklist`}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[12px] text-[#62626a] transition-colors duration-150 hover:bg-white/70 hover:text-[#0E0E11]"
                >
                  <X size={14} weight="bold" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {blacklistPending ? (
        <RegistrationForm
          key={blacklistPending.id}
          pending={blacklistPending}
          onCreate={onSaveName}
          onCancel={onCancelPending}
        />
      ) : faceEnrolling && !photoProcessing ? (
        <div className="mt-3">
          <p className="rounded-[18px] border border-[#F1E0BC] bg-[#FEF8EA] px-3 py-2 text-[12.5px] leading-[1.45] text-[#8A5A12]">
            Click a face in the feed to add that person to the blacklist.
          </p>
          <button
            type="button"
            onClick={onCancelEnrollment}
            className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-[18px] border border-white/80 bg-white/70 px-3 text-[12.5px] font-medium text-[#2A2A2F] transition-colors duration-150 hover:bg-white/90"
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          <PhotoUploadButton
            label="Upload photo to blacklist"
            busyLabel="Finding face in photo…"
            ariaLabel="Upload blacklist photo"
            disabled={!canRegister || faceApiStatus !== "ready"}
            busy={photoProcessing}
            onFile={onUploadPhoto}
          />
          <button
            type="button"
            onClick={onStartEnrollment}
            disabled={!canRegister || faceApiStatus !== "ready" || photoProcessing}
            className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-[18px] border border-white/80 bg-white/70 px-3 text-[12.5px] font-medium text-[#111114] transition-colors duration-150 hover:bg-white/90 disabled:cursor-default disabled:opacity-50"
          >
            <Camera size={15} weight="bold" aria-hidden="true" />
            Pick face from feed
          </button>
        </div>
      )}

      {photoError ? (
        <p
          role="alert"
          className="mt-2 rounded-[18px] border border-[#F1C7C2] bg-[#FDF1EF] px-3 py-2 text-[12px] leading-[1.45] text-[#A1281D]"
        >
          {photoError}
        </p>
      ) : null}
      <RecognitionNote status={faceApiStatus} />

      <p className="mt-3 text-[12px] leading-relaxed text-[#8a8a93]">
        A live face that matches a blacklisted photo on three frames triggers
        &ldquo;Blacklisted person detected&rdquo; with the uploaded photo and
        accuracy. The list stays in this browser.
      </p>
    </section>
  );
}

export function CapturedFacesCard({
  captures,
  onClear,
}: {
  captures: CaptureRecord[];
  onClear: () => void;
}) {
  return (
    <section aria-label="Captured faces" className={`${CARD} flex flex-col`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Captured faces
        </h2>
        <span className="flex items-center gap-2 whitespace-nowrap text-[11.5px] text-[#8a8a93]">
          {captures.length} saved
          {captures.length > 0 ? (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex h-6 items-center rounded-[12px] border border-white/80 bg-white/70 px-2 text-[11px] font-medium text-[#2A2A2F] transition-colors duration-150 hover:bg-white/90"
            >
              Clear
            </button>
          ) : null}
        </span>
      </div>

      {captures.length === 0 ? (
        <p className="mt-3 text-[13px] leading-[1.55] text-[#62626a]">
          No captured faces yet. Every tracked face is captured as a photo with
          its face embedding while DeepSORT Tracking is active.
        </p>
      ) : (
        <ul
          aria-label="Captured face photos"
          className="mt-3 grid grid-cols-3 gap-1.5"
        >
          {captures.map((capture) => (
            <li
              key={capture.id}
              className="relative overflow-hidden rounded-[18px] border border-white/70 bg-white/55"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={capture.thumbnail}
                alt={`Captured face ID ${formatTrackId(capture.trackId)} at ${capture.timeLabel}`}
                className="aspect-square w-full object-cover"
              />
              <span className="absolute left-1 top-1 rounded-[4px] bg-[#0B0D14]/75 px-1 py-0.5 font-mono text-[9.5px] leading-none text-white">
                ID {formatTrackId(capture.trackId)}
              </span>
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-1 pb-1 pt-3 font-mono text-[9.5px] leading-none text-white">
                {capture.timeLabel}
              </span>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-[12px] leading-relaxed text-[#8a8a93]">
        Newest first. Photos and embeddings are kept in memory for this
        session, up to 48 captures.
      </p>
    </section>
  );
}

export function CaptureSearchCard({
  search,
  capturesCount,
  onSearchFile,
  onClear,
}: {
  search: CaptureSearchState;
  capturesCount: number;
  onSearchFile: (file: File) => void;
  onClear: () => void;
}) {
  return (
    <section aria-label="Photo match results" className={`${CARD} flex flex-col`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
            Find a face in captured photos
          </h2>
          <p className="mt-1.5 text-[12.5px] leading-none text-[#62626a]">
            Upload a photo and matches appear here as photos, newest first.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <div className="w-[190px] max-w-full">
            <PhotoUploadButton
              label={
                search.status === "ready" || search.status === "error"
                  ? "Choose another photo"
                  : "Upload photo to search"
              }
              busyLabel="Finding face in photo…"
              ariaLabel="Upload photo to search captured faces"
              disabled={search.status === "processing"}
              busy={search.status === "processing"}
              onFile={onSearchFile}
              tone="light"
            />
          </div>
          {search.status === "ready" || search.status === "error" ? (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex h-9 items-center rounded-[18px] border border-white/80 bg-white/70 px-3 text-[12.5px] font-medium text-[#2A2A2F] transition-colors duration-150 hover:bg-white/90"
            >
              Clear search
            </button>
          ) : null}
        </div>
      </div>

      {search.status === "error" && search.error ? (
        <p
          role="alert"
          className="mt-3 rounded-[18px] border border-[#F1C7C2] bg-[#FDF1EF] px-3 py-2 text-[12.5px] leading-[1.45] text-[#A1281D]"
        >
          {search.error}
        </p>
      ) : null}

      {search.status === "ready" ? (
        <div className="mt-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {search.thumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={search.thumbnail}
                alt="Uploaded search photo face"
                className="h-14 w-14 shrink-0 rounded-[20px] border border-white/70 object-cover"
              />
            ) : null}
            <div>
              <p className="text-[14px] font-semibold leading-none text-[#0E0E11]">
                {search.matches.length}{" "}
                {search.matches.length === 1 ? "match" : "matches"} in{" "}
                {capturesCount} captured{" "}
                {capturesCount === 1 ? "photo" : "photos"}
              </p>
              <p className="mt-1.5 text-[12px] leading-none text-[#62626a]">
                Ordered by time · newest first · matches update as new faces
                are captured
              </p>
            </div>
          </div>

          {search.matches.length === 0 ? (
            <p className="rounded-[20px] border border-white/70 bg-white/55 px-3 py-3 text-[13px] leading-[1.5] text-[#62626a]">
              No matching faces in the captured photos yet. New captures are
              compared with the uploaded photo automatically.
            </p>
          ) : (
            <ul
              aria-label="Matched captured faces"
              className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6"
            >
              {search.matches.map((match) => (
                <li
                  key={match.capture.id}
                  className="relative overflow-hidden rounded-[20px] border border-white/70 bg-white/55"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={match.capture.thumbnail}
                    alt={`Match: face ID ${formatTrackId(match.capture.trackId)} at ${match.capture.timeLabel}, ${match.accuracy}% accuracy`}
                    className="aspect-square w-full object-cover"
                  />
                  <span className="absolute left-1.5 top-1.5 rounded-[5px] bg-[#0B0D14]/75 px-1.5 py-0.5 font-mono text-[10px] leading-none text-white">
                    ID {formatTrackId(match.capture.trackId)}
                  </span>
                  <span className="absolute right-1.5 top-1.5 rounded-[5px] bg-[#F3FBEE]/95 px-1.5 py-0.5 text-[10.5px] font-semibold leading-none text-[#2D5A24]">
                    {match.accuracy}%
                  </span>
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-1.5 pb-1.5 pt-4 font-mono text-[10px] leading-none text-white">
                    {match.capture.timeLabel}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : search.status === "processing" ? (
        <p className="mt-3 rounded-[20px] border border-white/70 bg-white/55 px-3 py-3 text-[13px] leading-[1.5] text-[#62626a]">
          Finding the face in that photo…
        </p>
      ) : search.status === "idle" ? (
        <p className="mt-3 rounded-[20px] border border-white/70 bg-white/55 px-3 py-3 text-[13px] leading-[1.5] text-[#62626a]">
          {capturesCount === 0
            ? "Captured photos will appear on the right as faces are tracked. Upload a photo here at any time to search them."
            : "Upload a clear, front-facing photo. Matches from the captured faces appear here as photos with time, ID and accuracy."}
        </p>
      ) : null}
    </section>
  );
}

export function FrameCountCard({
  activeFeature,
  activeMode,
  roiModel,
  roisCount,
  cameraMode,
  modelStatus,
  stats,
  streamInfo,
  health,
  seatMode,
  seatSeconds,
  waiters,
  blacklistAlerts,
  captures,
  captureSearch,
  intrusionAreasCount,
  intrusionAlerts,
  staffStatus,
  activeRecognitions,
  attendanceRows,
  crowdStatus,
  missingStatus,
}: {
  activeFeature: FeatureId;
  activeMode: ActiveMode;
  roiModel: RoiModel;
  roisCount: number;
  cameraMode: CameraMode;
  modelStatus: ModelStatus;
  stats: DemoStats;
  streamInfo: StreamInfo | null;
  health: HealthState;
  seatMode: SeatRuleMode;
  seatSeconds: number;
  waiters: WaiterInfo[];
  blacklistAlerts: BlacklistAlert[];
  captures: CaptureRecord[];
  captureSearch: CaptureSearchState;
  intrusionAreasCount: number;
  intrusionAlerts: IntrusionAreaAlert[];
  staffStatus: StaffStatus;
  activeRecognitions: PersonPresence[];
  attendanceRows: AttendanceRow[];
  crowdStatus: CrowdStatus;
  missingStatus: MissingObjectStatus;
}) {
  const ready = isReady(activeFeature, cameraMode, modelStatus, stats);

  if (activeFeature === "attendance") {
    const total = ready ? attendanceRows.length : 0;
    const insideCount = attendanceRows.filter((row) => row.inside).length;
    const avgPercent =
      total > 0
        ? Math.round(
            attendanceRows.reduce((sum, row) => sum + row.percent, 0) / total,
          )
        : 0;
    return (
      <section aria-label="Average presence" className={`${CARD} flex flex-col`}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Average presence
        </h2>
        <p className="glass-stat mt-4 text-[40px] leading-none tabular-nums text-[#0E0E11]">
          {ready && total > 0 ? `${avgPercent}%` : "—"}
        </p>
        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-black/10"
          role="img"
          aria-label={`${avgPercent}% average presence`}
        >
          <div
            className="h-full origin-left rounded-full bg-[#67C23A] transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${avgPercent / 100})` }}
          />
        </div>
        <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
          {!ready
            ? waitingLabel(activeFeature, cameraMode, modelStatus)
            : total === 0
              ? "No people added yet"
              : `${insideCount} of ${total} ${total === 1 ? "person" : "people"} inside right now`}
        </p>
      </section>
    );
  }

  if (activeFeature === "facerec") {
    const total = ready ? stats.count : null;
    const ratio = total && total > 0 ? 1 : 0;
    return (
      <section aria-label="Faces in frame" className={`${CARD} flex flex-col`}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Faces in frame
        </h2>
        <p className="glass-stat mt-4 text-[40px] leading-none tabular-nums text-[#0E0E11]">
          {total ?? "—"}
        </p>
        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-black/10"
          role="img"
          aria-label={`${total ?? 0} faces in frame`}
        >
          <div
            className="h-full origin-left rounded-full bg-[#67C23A] transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${ratio})` }}
          />
        </div>
        <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
          {!ready
            ? waitingLabel(activeFeature, cameraMode, modelStatus)
            : total === 0
              ? "No faces detected yet"
              : activeRecognitions.length > 0
                ? `${activeRecognitions.length} ${activeRecognitions.length === 1 ? "person" : "people"} recognized · ${total} ${total === 1 ? "face" : "faces"} in frame`
                : "No registered match yet"}
        </p>
      </section>
    );
  }

  if (activeFeature === "blacklist") {
    const count = ready ? stats.count : null;
    const ratio = count && count > 0 ? 1 : 0;
    return (
      <section aria-label="Faces in frame" className={`${CARD} flex flex-col`}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Faces in frame
        </h2>
        <p className="mt-4 glass-stat text-[40px] leading-none tabular-nums text-[#0E0E11]">
          {count ?? "—"}
        </p>
        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-black/10"
          role="img"
          aria-label={`${count ?? 0} faces in frame`}
        >
          <div
            className="h-full origin-left rounded-full bg-[#67C23A] transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${ratio})` }}
          />
        </div>
        <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
          {!ready
            ? waitingLabel(activeFeature, cameraMode, modelStatus)
            : count
              ? blacklistAlerts.length > 0
                ? `${blacklistAlerts.length} blacklisted ${blacklistAlerts.length === 1 ? "match" : "matches"} in frame`
                : "No blacklisted match in frame"
              : "No faces detected yet"}
        </p>
      </section>
    );
  }

  if (activeFeature === "deepsort") {
    const total = captures.length;
    const ratio = total > 0 ? 1 : 0;
    return (
      <section aria-label="Captures stored" className={`${CARD} flex flex-col`}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Captures stored
        </h2>
        <p className="mt-4 glass-stat text-[40px] leading-none tabular-nums text-[#0E0E11]">
          {total}
        </p>
        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-black/10"
          role="img"
          aria-label={`${total} captured faces stored`}
        >
          <div
            className="h-full origin-left rounded-full bg-[#67C23A] transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${ratio})` }}
          />
        </div>
        <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
          {!ready
            ? waitingLabel(activeFeature, cameraMode, modelStatus)
            : total === 0
              ? "Captures appear as tracked faces are detected"
              : captureSearch.status === "ready"
                ? `${captureSearch.matches.length} ${captureSearch.matches.length === 1 ? "match" : "matches"} for the uploaded photo`
                : "Faces are captured every few seconds"}
        </p>
      </section>
    );
  }

  if (activeFeature === "intrusion") {
    const activeCount = intrusionAlerts.reduce(
      (sum, alert) => sum + alert.trackIds.length,
      0,
    );
    return (
      <section aria-label="Monitored areas" className={`${CARD} flex flex-col`}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Monitored areas
        </h2>
        <p className="mt-4 glass-stat text-[40px] leading-none tabular-nums text-[#0E0E11]">
          {intrusionAreasCount}
        </p>
        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-black/10"
          role="img"
          aria-label={`${intrusionAreasCount} marked areas`}
        >
          <div
            className="h-full origin-left rounded-full bg-[#F59E0B] transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${intrusionAreasCount > 0 ? 1 : 0})` }}
          />
        </div>
        <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
          {!ready
            ? waitingLabel(activeFeature, cameraMode, modelStatus)
            : intrusionAreasCount === 0
              ? "No areas marked yet"
              : activeCount > 0
                ? `Intrusion in progress · ${activeCount} ${activeCount === 1 ? "person" : "people"} inside`
                : "All marked areas are clear"}
        </p>
      </section>
    );
  }

  if (activeFeature === "staff") {
    const threshold = staffStatus.threshold;
    const missing = staffStatus.hasArea ? staffStatus.missingSeconds : 0;
    const ratio = threshold > 0 ? Math.min(1, missing / threshold) : 0;
    return (
      <section
        aria-label="Time without staff"
        className={`${CARD} flex flex-col`}
      >
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Time without staff
        </h2>
        <p className="mt-4 glass-stat text-[40px] leading-none tabular-nums text-[#0E0E11]">
          {ready && staffStatus.hasArea ? formatSeconds(missing) : "—"}
        </p>
        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-black/10"
          role="img"
          aria-label={`${Math.round(ratio * 100)}% of the staff alert time elapsed`}
        >
          <div
            className="h-full origin-left rounded-full transition-transform duration-300 ease-out"
            style={{
              backgroundColor: staffStatus.alert
                ? "#E5484D"
                : staffStatus.present
                  ? "#67C23A"
                  : "#F3B63F",
              transform: `scaleX(${ratio})`,
            }}
          />
        </div>
        <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
          {!ready
            ? waitingLabel(activeFeature, cameraMode, modelStatus)
            : !staffStatus.hasArea
              ? "Mark the designated area to start"
              : staffStatus.alert
                ? `Alert threshold ${formatSeconds(threshold)} reached`
                : staffStatus.present
                  ? "Staff present in the designated area"
                  : `Alert after ${formatSeconds(Math.max(0, threshold - missing))} more without staff`}
        </p>
      </section>
    );
  }

  if (activeFeature === "waiting") {
    const longest =
      waiters.length > 0
        ? waiters.reduce((best, item) =>
            item.elapsed > best.elapsed ? item : best,
          )
        : null;

    return (
      <section aria-label="Longest wait" className={`${CARD} flex flex-col`}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Longest wait
        </h2>

        <p className="mt-4 glass-stat text-[40px] leading-none tabular-nums text-[#0E0E11]">
          {ready ? (longest ? formatWaitClock(longest.elapsed) : "0:00") : "—"}
        </p>

        <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
          {!ready
            ? waitingLabel(activeFeature, cameraMode, modelStatus)
            : longest
              ? `Person · ID ${formatTrackId(longest.trackId)} · waiting for ${formatWaitWords(longest.elapsed)}`
              : "No one is waiting yet"}
        </p>
      </section>
    );
  }

  if (activeFeature === "headcount") {
    const count = ready ? waiters.length : null;
    const ratio = count && count > 0 ? 1 : 0;
    return (
      <section aria-label="Heads in frame" className={`${CARD} flex flex-col`}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Heads in frame
        </h2>

        <p className="mt-4 glass-stat text-[40px] leading-none tabular-nums text-[#0E0E11]">
          {count ?? "—"}
        </p>

        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-black/10"
          role="img"
          aria-label={`${count ?? 0} heads detected`}
        >
          <div
            className="h-full origin-left rounded-full bg-[#67C23A] transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${ratio})` }}
          />
        </div>

        <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
          {!ready
            ? waitingLabel(activeFeature, cameraMode, modelStatus)
            : count
              ? "Each detected head is tracked with a stable ID"
              : "No heads detected yet"}
        </p>
      </section>
    );
  }

  if (activeFeature === "crowd") {
    const count = ready ? crowdStatus.count : null;
    const limit = crowdStatus.limit;
    const ratio =
      count !== null ? Math.min(1, count / Math.max(1, limit)) : 0;
    return (
      <section aria-label="Crowd level" className={`${CARD} flex flex-col`}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Crowd level
        </h2>

        <p className="mt-4 flex flex-wrap items-baseline gap-x-1.5 glass-stat text-[40px] leading-none tabular-nums text-[#0E0E11]">
          {count ?? "—"}
          <span className="text-[18px] font-medium tracking-normal text-[#8a8a93]">
            / {limit} limit
          </span>
        </p>

        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-black/10"
          role="img"
          aria-label={`${count ?? 0} people in frame, limit ${limit}`}
        >
          <div
            className="h-full origin-left rounded-full transition-transform duration-300 ease-out"
            style={{
              backgroundColor: crowdStatus.alert ? "#E5484D" : "#67C23A",
              transform: `scaleX(${ratio})`,
            }}
          />
        </div>

        <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
          {!ready
            ? waitingLabel(activeFeature, cameraMode, modelStatus)
            : crowdStatus.alert
              ? `Alert · more than ${limit} ${limit === 1 ? "person" : "people"} in frame`
              : `Heads are counted live · heat map shows where they cluster`}
        </p>
      </section>
    );
  }

  if (activeFeature === "missing") {
    const marked = missingStatus.status !== "idle";
    const missing = missingStatus.status === "missing";
    const percent = marked ? missingStatus.matchPercent : 0;
    return (
      <section aria-label="Object match" className={`${CARD} flex flex-col`}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Object match
        </h2>

        <p
          className={`mt-4 glass-stat text-[40px] leading-none tabular-nums ${
            missing ? "text-[#B42318]" : "text-[#0E0E11]"
          }`}
        >
          {ready && marked ? `${percent}%` : "—"}
        </p>

        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-black/10"
          role="img"
          aria-label={
            marked
              ? `Marked object match ${percent} percent`
              : "No object marked"
          }
        >
          <div
            className="h-full origin-left rounded-full transition-transform duration-300 ease-out"
            style={{
              backgroundColor: missing ? "#E5484D" : "#67C23A",
              transform: `scaleX(${percent / 100})`,
            }}
          />
        </div>

        <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
          {!ready
            ? waitingLabel(activeFeature, cameraMode, modelStatus)
            : !marked
              ? "Keep the camera stable and mark the object to watch"
              : missing
                ? "Object missing from the marked box"
                : "Marked object is in place"}
        </p>
      </section>
    );
  }

  if (activeFeature === "seat") {
    return (
      <section aria-label="Time rule" className={`${CARD} flex flex-col`}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Time rule
        </h2>

        <p className="mt-4 glass-stat text-[40px] leading-none tabular-nums text-[#0E0E11]">
          {formatSeconds(seatSeconds)}
        </p>

        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-black/10"
          role="img"
          aria-label={`Seat alert after ${formatSeconds(seatSeconds)}`}
        >
          <div
            className="h-full origin-left rounded-full bg-[#67C23A]"
            style={{ transform: "scaleX(1)" }}
          />
        </div>

        <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
          {seatMode === "occupied"
            ? "Alert when the same person stays this long"
            : "Alert when a seat stays empty this long"}
        </p>
      </section>
    );
  }

  if (activeFeature === "heatmap") {
    const count = ready ? stats.count : null;
    const ratio = count && count > 0 ? 1 : 0;
    return (
      <section aria-label="People in frame" className={`${CARD} flex flex-col`}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          People in frame
        </h2>

        <p className="mt-4 glass-stat text-[40px] leading-none tabular-nums text-[#0E0E11]">
          {count ?? "—"}
        </p>

        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-black/10"
          role="img"
          aria-label={`${count ?? 0} people feeding the heat map`}
        >
          <div
            className="h-full origin-left rounded-full bg-[#67C23A] transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${ratio})` }}
          />
        </div>

        <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
          {!ready
            ? waitingLabel(activeFeature, cameraMode, modelStatus)
            : count
              ? "Each person centroid adds heat where they stay"
              : "No people detected yet"}
        </p>
      </section>
    );
  }

  if (activeFeature === "live") {
    const hasStream =
      ready && streamInfo !== null && streamInfo.width > 0 && streamInfo.height > 0;
    const resolution = hasStream
      ? classifyResolution(streamInfo.width, streamInfo.height)
      : null;
    return (
      <section aria-label="Stream quality" className={`${CARD} flex flex-col`}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Stream quality
        </h2>

        <p className="mt-4 glass-stat text-[40px] leading-none tabular-nums text-[#0E0E11]">
          {resolution ? `${resolution.height}p` : "—"}
        </p>

        <div
          className="mt-4"
          role="img"
          aria-label={
            resolution
              ? `Resolution tier ${resolution.tierLabel}, stream resolution ${resolution.width} by ${resolution.height}`
              : "Stream not ready"
          }
        >
          <div className="flex items-center gap-1">
            {RESOLUTION_TIERS.map((tier, index) => (
              <span
                key={tier.id}
                className={`h-2 flex-1 rounded-full transition-colors duration-300 ${
                  resolution && index <= resolution.tierIndex
                    ? "bg-[#67C23A]"
                    : "bg-white/15"
                }`}
              />
            ))}
          </div>
          <div className="mt-1.5 flex justify-between font-mono text-[9.5px] uppercase leading-none tracking-[0.14em] text-white/45">
            {RESOLUTION_TIERS.map((tier, index) => (
              <span
                key={tier.id}
                className={
                  resolution && index === resolution.tierIndex
                    ? "font-semibold text-white/85"
                    : ""
                }
              >
                {tier.label}
              </span>
            ))}
          </div>
        </div>

        <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
          {hasStream && resolution
            ? `${resolution.width} × ${resolution.height} · ${resolution.tierLabel} resolution · ${resolution.aspect} · raw webcam feed`
            : waitingLabel(activeFeature, cameraMode, modelStatus)}
        </p>
      </section>
    );
  }

  if (activeFeature === "health") {
    const hasBaseline = health.hasBaseline;
    const score = hasBaseline
      ? Math.max(0, Math.min(100, 100 - health.difference))
      : null;
    const alert = health.status === "covered" || health.status === "moved";
    const barColor =
      health.status === "covered"
        ? "#E5484D"
        : health.status === "moved"
          ? "#F3B63F"
          : "#67C23A";
    const subtitle =
      !hasBaseline || health.status === "calibrating"
        ? waitingLabel(activeFeature, cameraMode, modelStatus)
        : health.status === "covered"
          ? "Score dropped — view blocked or unclear"
          : health.status === "moved"
            ? "Score dropped — scene changed"
            : "Score out of 100";

    return (
      <section aria-label="Health score" className={`${CARD} flex flex-col`}>
        <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
          Health score
        </h2>

        <p className="mt-4 glass-stat text-[40px] leading-none tabular-nums text-[#0E0E11]">
          {score ?? "—"}
        </p>

        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-black/10"
          role="img"
          aria-label={
            score !== null
              ? `Health score ${score} out of 100`
              : "Health score not ready"
          }
        >
          <div
            className="h-full origin-left rounded-full transition-transform duration-300 ease-out"
            style={{
              backgroundColor: alert ? barColor : "#67C23A",
              transform: `scaleX(${score !== null ? score / 100 : 0})`,
            }}
          />
        </div>

        <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
          {subtitle}
        </p>
      </section>
    );
  }

  const kind: DetectionKind =
    activeFeature === "face" || (activeFeature === "roi" && roiModel === "face")
      ? "face"
      : "object";
  const isFace = kind === "face";
  const value = ready ? (isFace ? stats.count : stats.peopleCount) : null;
  const total = ready ? stats.count : 0;
  const ratio = isFace
    ? value && value > 0
      ? 1
      : 0
    : total > 0
      ? stats.peopleCount / total
      : 0;

  let subtitle: string;
  if (!ready) {
    subtitle = waitingLabel(activeFeature, cameraMode, modelStatus);
  } else if (stats.count === 0 && activeFeature === "roi") {
    subtitle =
      roisCount === 0
        ? "Draw a region to start detecting"
        : "No detections inside regions";
  } else if (isFace) {
    if (stats.count === 0) {
      subtitle = "No faces detected yet";
    } else if (activeMode === "detect") {
      subtitle = "Landmarks mapped on every face";
    } else if (activeMode === "blur") {
      subtitle = "Faces blurred in frame";
    } else if (activeMode === "pixelate") {
      subtitle = "Faces pixelated in frame";
    } else {
      subtitle = "Faces counted in frame";
    }
  } else if (activeFeature === "object" && activeMode !== "detect") {
    if (stats.peopleCount === 0) {
      subtitle = "No people detected yet";
    } else {
      const action =
        activeMode === "blur"
          ? "blurring"
          : activeMode === "pixelate"
            ? "pixelation"
            : "removal";
      subtitle = `${stats.peopleCount} ${stats.peopleCount === 1 ? "person" : "people"} targeted for ${action}`;
    }
  } else if (stats.count === 0) {
    subtitle = "No detections yet";
  } else {
    const people = stats.peopleCount;
    subtitle = `${people} of ${stats.count} ${stats.count === 1 ? "detection" : "detections"} ${
      stats.count === 1 ? "is" : "are"
    } ${people === 1 ? "a person" : "people"}`;
  }

  return (
    <section
      aria-label={isFace ? "Face count" : "People count"}
      className={`${CARD} flex flex-col`}
    >
      <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
        {isFace ? "Face count" : "People count"}
      </h2>

      <p className="mt-4 glass-stat text-[40px] leading-none tabular-nums text-[#0E0E11]">
        {value ?? "—"}
        {!isFace ? (
          <span className="ml-1.5 text-[18px] font-medium tracking-normal text-[#8a8a93]">
            / {total}
          </span>
        ) : null}
      </p>

      <div
        className="mt-4 h-2 w-full overflow-hidden rounded-full bg-black/10"
        role="img"
        aria-label={
          isFace
            ? `${value ?? 0} faces detected`
            : `${value ?? 0} of ${total} detections are people`
        }
      >
        <div
          className="h-full origin-left rounded-full bg-[#67C23A] transition-transform duration-300 ease-out"
          style={{ transform: `scaleX(${ratio})` }}
        />
      </div>

      <p className="mt-2.5 text-[13px] leading-[1.45] text-[#62626a]">
        {subtitle}
      </p>
    </section>
  );
}

export function ActiveModeCard({
  activeFeature,
  activeMode,
  roiModel,
  seatMode,
  seatSeconds,
  onResetHeatmap,
}: {
  activeFeature: FeatureId;
  activeMode: ActiveMode;
  roiModel: RoiModel;
  seatMode?: SeatRuleMode;
  seatSeconds?: number;
  onResetHeatmap?: () => void;
}) {
  let title: string;
  let description: string;

  if (activeFeature === "live") {
    title = "Pass-through";
    description =
      "Live Feed shows the unmodified webcam stream with no detection, plus a live resolution readout from the camera: Low, Mid or Max.";
  } else if (activeFeature === "seat") {
    title = "Seat occupancy";
    description =
      seatMode === "empty"
        ? `Alerts when a marked seat has no person inside for ${formatSeconds(seatSeconds ?? 0)} or longer.`
        : `Alerts when the same track ID stays inside a marked seat for ${formatSeconds(seatSeconds ?? 0)} or longer.`;
  } else if (activeFeature === "waiting") {
    title = "Person waiting";
    description =
      "Detects heads, times each tracked head from the moment it appears, and shows a counter above it plus a snapshot, ID and wait time on the right.";
  } else if (activeFeature === "headcount") {
    title = "Head detection & count";
    description =
      "Detects every head, gives each one a stable ID and a live timer above it, and lists each head with a snapshot, ID and time in frame on the right.";
  } else if (activeFeature === "crowd") {
    title = "Crowd detection";
    description =
      "Counts heads in every frame and alerts when more people than the set limit are in frame. A live heat map highlights the places where heads cluster.";
  } else if (activeFeature === "missing") {
    title = "Missing object watch";
    description =
      "Keep the camera stable and drag a box around the object, then leave the box clear. Its edges are outlined on the feed while watched; the moment the object is removed, a red alert fires.";
  } else if (activeFeature === "attendance") {
    title = "Attendance";
    description =
      "Add people photos once, then check-ins and check-outs are logged automatically. First seen, last seen, time inside and presence percentage update live.";
  } else if (activeFeature === "facerec") {
    title = "Face recognition";
    description =
      "Detects faces, matches them against registered people with face-api.js and shows each person's name and accuracy on the live feed.";
  } else if (activeFeature === "blacklist") {
    title = "Blacklist watch";
    description =
      "Detects faces, matches them against blacklisted photos and shows a red alert with the person's photo on the left of the feed.";
  } else if (activeFeature === "deepsort") {
    title = "DeepSORT capture & search";
    description =
      "Tracks every face, captures photos and face embeddings continuously, and searches the captured gallery against an uploaded photo.";
  } else if (activeFeature === "intrusion") {
    title = "Intrusion detection";
    description =
      "Watches the marked multi-point areas and raises an alert whenever a detected person is inside one of them.";
  } else if (activeFeature === "staff") {
    title = "Staff missing";
    description =
      "Watches the designated area with multiple points and alerts when no person is detected inside for the set time.";
  } else if (activeFeature === "heatmap") {
    title = "Person heat map";
    description =
      "Every detected person adds heat at their centroid. Staying in one spot builds a bright hotspot; moving leaves a fading trail.";
  } else if (activeFeature === "roi") {
    if (roiModel === "face") {
      title = "Face detection in ROI";
      description =
        "Inside each region, draw a blue face box, six red landmark dots and a Face label.";
    } else {
      title = "Object detection in ROI";
      description =
        "Track enabled objects whose centre falls inside a drawn region, with a class name and a stable ID.";
    }
  } else {
    const kind = kindForFeature(activeFeature, roiModel) ?? "object";
    const meta = modeMetaFor(kind, activeMode);
    title = meta.title;
    description = meta.description;
  }

  return (
    <section aria-label="Active mode" className={`${CARD} flex flex-col`}>
      <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
        Active mode
      </h2>

      <p className="mt-4 text-[22px] font-semibold leading-[1.2] tracking-[-0.015em] text-[#0E0E11]">
        {title}
      </p>

      <p className="mt-2.5 max-w-[30ch] text-[13px] leading-[1.55] text-[#62626a]">
        {description}
      </p>

      {activeFeature === "heatmap" ? (
        <>
          <div className="mt-4 flex items-center gap-2 text-[11px] text-[#8a8a93]">
            <span>Low</span>
            <span
              aria-hidden="true"
              className="h-2 flex-1 rounded-full bg-[linear-gradient(90deg,#2563EB_0%,#22C55E_28%,#FACC15_52%,#F97316_74%,#EF4444_100%)]"
            />
            <span>High dwell</span>
          </div>
          {onResetHeatmap ? (
            <button
              type="button"
              onClick={onResetHeatmap}
              className="mt-4 inline-flex h-9 items-center gap-2 self-start rounded-[18px] border border-white/80 bg-white/70 px-3 text-[12.5px] font-medium text-[#111114] transition-colors duration-150 hover:bg-white/90"
            >
              <ArrowCounterClockwise size={14} weight="bold" aria-hidden="true" />
              Reset heat
            </button>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

export function HealthStatusCard({
  health,
  onReset,
}: {
  health: HealthState;
  onReset: () => void;
}) {
  let title: string;
  let description: string;
  let tone = "text-[#0E0E11]";

  if (health.status === "calibrating") {
    title = "Calibrating";
    description = "Capturing a reference frame from the live camera.";
  } else if (health.status === "covered") {
    title = "Camera covered";
    description =
      "The view no longer matches the baseline. The lens may be covered, blocked or blurred.";
    tone = "text-[#B42318]";
  } else if (health.status === "moved") {
    title = "Camera moved";
    description =
      "The view no longer matches the baseline. The camera may have been bumped or turned.";
    tone = "text-[#B42318]";
  } else {
    title = "View normal";
    description =
      "The live view matches the baseline. No cover or movement detected.";
  }

  return (
    <section aria-label="Camera health status" className={`${CARD} flex flex-col`}>
      <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
        Camera health
      </h2>

      <p
        className={`mt-4 text-[22px] font-semibold leading-[1.2] tracking-[-0.015em] ${tone}`}
      >
        {title}
      </p>

      <p className="mt-2.5 max-w-[31ch] text-[13px] leading-[1.55] text-[#62626a]">
        {description}
      </p>

      {health.hasBaseline ? (
        <p className="mt-3 text-[12px] leading-relaxed text-[#8a8a93]">
          Score {Math.max(0, Math.min(100, 100 - health.difference))} / 100
        </p>
      ) : null}

      <button
        type="button"
        onClick={onReset}
        className="mt-4 inline-flex h-9 items-center gap-2 self-start rounded-[18px] border border-white/80 bg-white/70 px-3 text-[12.5px] font-medium text-[#111114] transition-colors duration-150 hover:bg-white/90"
      >
        <ArrowCounterClockwise size={14} weight="bold" aria-hidden="true" />
        Reset baseline
      </button>
    </section>
  );
}

export function ModelEngineCard({
  activeFeature,
  activeKind,
  cameraMode,
  modelStatus,
  stats,
}: {
  activeFeature: FeatureId;
  activeKind: DetectionKind | null;
  cameraMode: CameraMode;
  modelStatus: ModelStatus;
  stats: DemoStats;
}) {
  const ready = isReady(activeFeature, cameraMode, modelStatus, stats);
  const latency =
    ready && stats.latency > 0 ? Math.max(1, Math.round(stats.latency)) : null;

  let rows: string[];
  if (activeFeature === "live") {
    rows = [
      "Raw webcam stream",
      "No processing applied",
      "Runs locally in this browser",
    ];
  } else if (activeFeature === "health") {
    rows = [
      "View comparison heuristics",
      "Heuristic analysis",
      "Runs locally in this browser",
    ];
  } else if (activeFeature === "heatmap") {
    const statusRow =
      latency !== null ? `${latency} ms latency` : "Measuring latency…";
    rows = [
      "On-device detection",
      statusRow,
      "Dwell heat accumulation",
      "Runs locally in this browser",
    ];
  } else if (activeFeature === "waiting") {
    const statusRow =
      latency !== null ? `${latency} ms latency` : "Measuring latency…";
    rows = [
      "Head detection",
      statusRow,
      "Wait timers + snapshots",
      "Runs locally in this browser",
    ];
  } else if (activeFeature === "headcount") {
    const statusRow =
      latency !== null ? `${latency} ms latency` : "Measuring latency…";
    rows = [
      "Head detection",
      statusRow,
      "Head IDs + timers + snapshots",
      "Runs locally in this browser",
    ];
  } else if (activeFeature === "crowd") {
    const statusRow =
      latency !== null ? `${latency} ms latency` : "Measuring latency…";
    rows = [
      "Head detection",
      statusRow,
      "Crowd limit + heat map",
      "Runs locally in this browser",
    ];
  } else if (activeFeature === "missing") {
    rows = [
      "View comparison heuristics",
      "Template match + edge outline",
      "Missing object alerts",
      "Runs locally in this browser",
    ];
  } else if (activeFeature === "attendance") {
    const statusRow =
      latency !== null ? `${latency} ms latency` : "Measuring latency…";
    rows = [
      "Face detection",
      statusRow,
      "Check-in / check-out tracking",
      "Runs locally in this browser",
    ];
  } else if (activeFeature === "facerec") {
    const statusRow =
      latency !== null ? `${latency} ms latency` : "Measuring latency…";
    rows = [
      "Face detection",
      statusRow,
      "face-api.js face matching",
      "Runs locally in this browser",
    ];
  } else if (activeFeature === "blacklist") {
    const statusRow =
      latency !== null ? `${latency} ms latency` : "Measuring latency…";
    rows = [
      "Face detection",
      statusRow,
      "Blacklist face matching",
      "Runs locally in this browser",
    ];
  } else if (activeFeature === "deepsort") {
    const statusRow =
      latency !== null ? `${latency} ms latency` : "Measuring latency…";
    rows = [
      "Face detection",
      statusRow,
      "Continuous capture + photo search",
      "Runs locally in this browser",
    ];
  } else if (activeFeature === "intrusion") {
    const statusRow =
      latency !== null ? `${latency} ms latency` : "Measuring latency…";
    rows = [
      "On-device detection",
      statusRow,
      "Polygon area checks",
      "Runs locally in this browser",
    ];
  } else if (activeFeature === "staff") {
    const statusRow =
      latency !== null ? `${latency} ms latency` : "Measuring latency…";
    rows = [
      "On-device detection",
      statusRow,
      "Area presence check",
      "Runs locally in this browser",
    ];
  } else {
    const statusRow =
      latency !== null ? `${latency} ms latency` : "Measuring latency…";
    rows =
      activeKind === "object"
        ? [
            "On-device detection",
            statusRow,
            "Stable ID tracking",
            "Runs locally in this browser",
          ]
        : ["On-device detection", statusRow, "Runs locally in this browser"];
  }

  return (
    <section aria-label="Processing" className={CARD}>
      <h2 className="font-display text-[15px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
        Processing
      </h2>

      <ul className="mt-2.5 divide-y divide-white/50 text-[14px] text-[#1D1D21]">
        {rows.map((row) => (
          <li key={row} className="py-3.5 tabular-nums">
            {row}
          </li>
        ))}
      </ul>
    </section>
  );
}
