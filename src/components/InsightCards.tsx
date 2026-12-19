"use client";

import type {
  CameraMode,
  DemoEvent,
  DemoStats,
  ModelStatus,
} from "@/hooks/useVisionDemo";
import type { FeatureId } from "@/lib/features";

const CARD =
  "rounded-[12px] border border-[#E3E7E1] bg-white p-5 shadow-[0_1px_2px_rgba(20,28,20,0.04)]";

function isStatsReady(
  activeFeature: FeatureId,
  cameraMode: CameraMode,
  modelStatus: ModelStatus,
  stats: DemoStats,
) {
  return (
    cameraMode === "live" &&
    modelStatus === "ready" &&
    stats.feature === activeFeature
  );
}

function waitingLabel(cameraMode: CameraMode, modelStatus: ModelStatus) {
  if (cameraMode === "error") return "Camera unavailable";
  if (cameraMode === "requesting") return "Waiting for camera";
  if (modelStatus === "loading") return "Loading vision model";
  if (modelStatus === "error") return "Model unavailable";
  return "Analyzing frame";
}

export function LiveDetectionsCard({
  activeFeature,
  cameraMode,
  modelStatus,
  stats,
}: {
  activeFeature: FeatureId;
  cameraMode: CameraMode;
  modelStatus: ModelStatus;
  stats: DemoStats;
}) {
  const ready = isStatsReady(activeFeature, cameraMode, modelStatus, stats);
  const count = ready ? stats.count : null;

  let summary: string;
  if (!ready) {
    summary = waitingLabel(cameraMode, modelStatus);
  } else if (activeFeature === "face") {
    if (stats.count === 0) {
      summary = "No faces detected";
    } else {
      summary = `${stats.count} ${stats.count === 1 ? "face" : "faces"} · ${stats.count * 6} landmarks`;
    }
  } else if (stats.count === 0) {
    summary = "No objects detected";
  } else {
    const people = stats.peopleCount;
    const objects = stats.count - people;
    const parts: string[] = [];
    if (people > 0) parts.push(`${people} ${people === 1 ? "person" : "people"}`);
    if (objects > 0) parts.push(`${objects} ${objects === 1 ? "object" : "objects"}`);
    summary = parts.join(" · ");
  }

  const total = ready ? stats.count : 0;
  const segments = [
    { value: stats.high, color: "#63BE36", name: "high" },
    { value: stats.medium, color: "#84D25C", name: "medium" },
    { value: stats.low, color: "#A6DE86", name: "low" },
  ];
  const mixLabel =
    total > 0
      ? `Confidence mix: ${stats.high} high, ${stats.medium} medium, ${stats.low} low`
      : "No confidence data yet";

  return (
    <section aria-label="Live detections" className={CARD}>
      <h2 className="text-[15px] font-semibold leading-none tracking-[-0.01em] text-[#1B1F1B]">
        Live detections
      </h2>
      <p className="mt-3.5 text-[36px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-[#1A1D1A]">
        {count ?? "—"}
      </p>
      <p className="mt-2 text-[13px] text-[#6B726B]">{summary}</p>

      <div
        className="mt-4 flex gap-1.5"
        role="img"
        aria-label={mixLabel}
        title={mixLabel}
      >
        {segments.map((segment) => (
          <div
            key={segment.name}
            className="h-2 flex-1 overflow-hidden rounded-full bg-[#E9ECE7]"
          >
            <div
              className="h-full origin-left rounded-full transition-transform duration-300 ease-out"
              style={{
                backgroundColor: segment.color,
                transform: `scaleX(${total > 0 ? segment.value / total : 0})`,
              }}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

export function RecentEventsCard({ events }: { events: DemoEvent[] }) {
  const visible = events.slice(0, 4);

  return (
    <section aria-label="Recent events" className={`${CARD} flex min-h-[200px] flex-1 flex-col`}>
      <h2 className="text-[15px] font-semibold leading-none tracking-[-0.01em] text-[#1B1F1B]">
        Recent events
      </h2>

      {visible.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-6 text-center">
          <p className="max-w-[220px] text-[13px] leading-relaxed text-[#878E87]">
            Events appear here as the camera detects activity
          </p>
        </div>
      ) : (
        <ul className="mt-2 flex-1">
          {visible.map((event, index) => (
            <li
              key={event.id}
              className={`flex min-h-[44px] items-center gap-3 py-2.5 ${
                index < visible.length - 1 ? "border-b border-[#EEF1ED]" : ""
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-[10px] w-[10px] shrink-0 rounded-[3px] ${
                  event.tone === "amber" ? "bg-[#F3B63F]" : "bg-[#69C43A]"
                }`}
              />
              <span className="min-w-0 flex-1 truncate text-[13.5px] text-[#2B302B]">
                {event.text}
              </span>
              <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-[#858C85]">
                {event.time}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function FrameCountCard({
  activeFeature,
  cameraMode,
  modelStatus,
  stats,
}: {
  activeFeature: FeatureId;
  cameraMode: CameraMode;
  modelStatus: ModelStatus;
  stats: DemoStats;
}) {
  const ready = isStatsReady(activeFeature, cameraMode, modelStatus, stats);
  const isFace = activeFeature === "face";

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
    subtitle = waitingLabel(cameraMode, modelStatus);
  } else if (isFace) {
    subtitle =
      stats.count === 0
        ? "No faces detected yet"
        : "Landmarks mapped on every face";
  } else if (stats.count === 0) {
    subtitle = "No people detected yet";
  } else {
    const people = stats.peopleCount;
    subtitle = `${people} of ${stats.count} ${stats.count === 1 ? "detection" : "detections"} ${
      stats.count === 1 ? "is" : "are"
    } ${people === 1 ? "a person" : "people"}`;
  }

  return (
    <section aria-label={isFace ? "Face count" : "People count"} className={`${CARD} flex flex-col`}>
      <h2 className="text-[15px] font-semibold leading-none tracking-[-0.01em] text-[#1B1F1B]">
        {isFace ? "Face count" : "People count"}
      </h2>

      <p className="mt-4 text-[34px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-[#1A1D1A]">
        {value ?? "—"}
        {!isFace ? (
          <span className="ml-1.5 text-[18px] font-medium tracking-normal text-[#8A918A]">
            / {total}
          </span>
        ) : null}
      </p>

      <div
        className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#E9ECE7]"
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

      <p className="mt-2.5 text-[13px] leading-[1.45] text-[#6B726B]">
        {subtitle}
      </p>
    </section>
  );
}

export function ConfidenceCard({
  activeFeature,
  cameraMode,
  modelStatus,
  stats,
}: {
  activeFeature: FeatureId;
  cameraMode: CameraMode;
  modelStatus: ModelStatus;
  stats: DemoStats;
}) {
  const ready = isStatsReady(activeFeature, cameraMode, modelStatus, stats);
  const total = ready ? stats.count : 0;
  const hasValues = total > 0;
  const percent = hasValues ? Math.round(stats.avgConfidence * 100) : 0;

  let subtitle: string;
  if (!ready) {
    subtitle = waitingLabel(cameraMode, modelStatus);
  } else if (!hasValues) {
    subtitle = "No detections yet";
  } else {
    subtitle = `Across ${total} ${total === 1 ? "detection" : "detections"}`;
  }

  return (
    <section aria-label="Average confidence" className={`${CARD} flex flex-col`}>
      <h2 className="text-[15px] font-semibold leading-none tracking-[-0.01em] text-[#1B1F1B]">
        Average confidence
      </h2>

      <div className="mt-auto flex flex-col items-center pt-3">
        <div
          className="relative h-[98px] w-[148px]"
          role="img"
          aria-label={
            hasValues ? `Average confidence ${percent}%` : "No confidence score yet"
          }
        >
          <svg
            viewBox="0 0 140 92"
            className="h-full w-full"
            aria-hidden="true"
          >
            <path
              d="M 30.16 85 A 46 46 0 1 1 109.84 85"
              fill="none"
              stroke="#E9ECE7"
              strokeWidth="10"
              strokeLinecap="round"
            />
            {hasValues ? (
              <path
                d="M 30.16 85 A 46 46 0 1 1 109.84 85"
                fill="none"
                stroke="#67C23A"
                strokeWidth="10"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={`${percent} 100`}
              />
            ) : null}
          </svg>
          <span className="absolute inset-x-0 bottom-[3px] text-center text-[25px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-[#1A1D1A]">
            {hasValues ? `${percent}%` : "—"}
          </span>
        </div>

        <p className="mt-2 text-center text-[13px] leading-[1.45] text-[#6B726B]">
          {subtitle}
        </p>
      </div>
    </section>
  );
}

export function ModelEngineCard({
  activeFeature,
  cameraMode,
  modelStatus,
  stats,
}: {
  activeFeature: FeatureId;
  cameraMode: CameraMode;
  modelStatus: ModelStatus;
  stats: DemoStats;
}) {
  const ready = isStatsReady(activeFeature, cameraMode, modelStatus, stats);
  const latency = ready && stats.latency > 0 ? Math.max(1, Math.round(stats.latency)) : null;

  return (
    <section aria-label="Model and engine" className={CARD}>
      <h2 className="text-[15px] font-semibold leading-none tracking-[-0.01em] text-[#1B1F1B]">
        Model &amp; engine
      </h2>

      <dl className="mt-2.5 divide-y divide-[#EEF1ED] text-[14px] text-[#2B302B]">
        <div className="py-3.5">
          <dt className="sr-only">Models</dt>
          <dd>EfficientDet-Lite0 + BlazeFace</dd>
        </div>
        <div className="py-3.5">
          <dt className="sr-only">Inference latency</dt>
          <dd className="tabular-nums">
            {latency !== null ? `${latency} ms latency` : "Measuring latency…"}
          </dd>
        </div>
        <div className="py-3.5">
          <dt className="sr-only">Processing location</dt>
          <dd>On-device processing</dd>
        </div>
      </dl>
    </section>
  );
}
