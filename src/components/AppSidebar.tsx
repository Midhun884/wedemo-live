"use client";

import {
  Armchair,
  BoundingBox,
  CalendarCheck,
  CaretDoubleLeft,
  HardHat,
  Package,
  Path,
  Pause,
  PersonSimpleWalk,
  Play,
  Prohibit,
  ScanSmiley,
  Selection,
  ShieldWarning,
  Timer,
  UserMinus,
  Users,
  UsersFour,
  UsersThree,
  VideoCamera,
  Waveform,
  Webcam,
} from "@phosphor-icons/react";

import type {
  CameraMode,
  DemoStats,
  HealthStatus,
  ModelStatus,
} from "@/hooks/useVisionDemo";
import {
  FEATURES,
  PLANNED_FEATURES,
  kindForFeature,
  modelIdForFeature,
  type FeatureId,
  type ModelId,
  type PlannedIcon,
  type RoiModel,
} from "@/lib/features";

interface AppSidebarProps {
  activeFeature: FeatureId;
  query: string;
  modelStatus: Record<ModelId, ModelStatus>;
  roiModel: RoiModel;
  healthStatus: HealthStatus;
  seatAlert: boolean;
  blacklistAlert: boolean;
  intrusionAlert: boolean;
  staffAlert: boolean;
  cameraMode: CameraMode;
  stats: DemoStats;
  paused: boolean;
  onSelect: (feature: FeatureId) => void;
  onTogglePause: () => void;
  onCollapse: () => void;
}

const FEATURE_ICONS: Record<FeatureId, typeof VideoCamera> = {
  live: VideoCamera,
  object: BoundingBox,
  face: ScanSmiley,
  roi: Selection,
  health: Webcam,
  heatmap: Waveform,
  seat: Armchair,
  waiting: Timer,
  headcount: UsersFour,
  deepsort: Path,
  blacklist: Prohibit,
  intrusion: ShieldWarning,
  staff: UserMinus,
};

const PLANNED_ICONS: Record<PlannedIcon, typeof Timer> = {
  timer: Timer,
  armchair: Armchair,
  walk: PersonSimpleWalk,
  usersThree: UsersThree,
  shield: ShieldWarning,
  package: Package,
  visitors: Users,
  waveform: Waveform,
  usersFour: UsersFour,
  userMinus: UserMinus,
  calendar: CalendarCheck,
  path: Path,
  prohibit: Prohibit,
  hardHat: HardHat,
};

export function AppSidebar({
  activeFeature,
  query,
  modelStatus,
  roiModel,
  healthStatus,
  seatAlert,
  blacklistAlert,
  intrusionAlert,
  staffAlert,
  cameraMode,
  stats,
  paused,
  onSelect,
  onTogglePause,
  onCollapse,
}: AppSidebarProps) {
  const normalizedQuery = query.trim().toLowerCase();
  const visibleFeatures = FEATURES.filter((feature) => {
    if (!normalizedQuery) return true;
    return (
      feature.name.toLowerCase().includes(normalizedQuery) ||
      feature.detectionLabel.toLowerCase().includes(normalizedQuery)
    );
  });
  const visiblePlanned = PLANNED_FEATURES.filter(
    (feature) =>
      !normalizedQuery || feature.name.toLowerCase().includes(normalizedQuery),
  );
  const nothingFound =
    visibleFeatures.length === 0 && visiblePlanned.length === 0;

  const activeKind = kindForFeature(activeFeature, roiModel);
  const activeModelStatus =
    modelStatus[modelIdForFeature(activeFeature, roiModel)];
  const isHealth = activeFeature === "health";
  const needsModel = activeKind !== null;
  const statsCurrent =
    cameraMode === "live" &&
    stats.feature === activeFeature &&
    activeModelStatus === "ready";
  const healthAlert = healthStatus === "covered" || healthStatus === "moved";

  let engineStatus = needsModel
    ? "Processing locally"
    : isHealth
      ? "Monitoring locally"
      : "Streaming locally";
  if (paused) {
    engineStatus = needsModel
      ? "Paused · local processing"
      : isHealth
        ? "Paused · local analysis"
        : "Paused · local stream";
  } else if (cameraMode === "error") {
    engineStatus = "Camera offline";
  } else if (cameraMode === "requesting") {
    engineStatus = "Waiting for camera…";
  } else if (needsModel && activeModelStatus === "loading") {
    engineStatus = "Loading detection…";
  } else if (needsModel && activeModelStatus === "error") {
    engineStatus = "Detection unavailable";
  } else if (isHealth) {
    engineStatus =
      healthStatus === "covered"
        ? "Alert · camera covered"
        : healthStatus === "moved"
          ? "Alert · camera moved"
          : healthStatus === "calibrating"
            ? "Calibrating baseline…"
            : "Monitoring locally";
  } else if (needsModel && statsCurrent && stats.fps > 0) {
    engineStatus = `Processing locally · ${stats.fps} fps`;
  }

  const pauseDisabled = cameraMode !== "live";

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      {/* Brand */}
      <div className="flex h-16 shrink-0 items-center px-5">
        <span className="font-display text-[21px] font-semibold leading-none tracking-[-0.02em] text-[#1A1D1A]">
          JEZT AI
        </span>
        <span
          aria-hidden="true"
          className="ml-2 h-[9px] w-[9px] rounded-full bg-[#68C53A]"
        />
      </div>

      {/* Capabilities */}
      <nav
        aria-label="Capabilities"
        className="demo-sidebar-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-3"
      >
        {nothingFound ? (
          <p className="px-3 py-4 text-[13px] leading-relaxed text-[#8C938C]">
            No capabilities match “{query.trim()}”.
          </p>
        ) : null}

        {visibleFeatures.length > 0 ? (
          <div className="flex flex-col gap-1">
            {visibleFeatures.map((feature) => {
              const active = activeFeature === feature.id;
              const Icon = FEATURE_ICONS[feature.id];
              const featureKind = kindForFeature(feature.id, roiModel);
              const loading = featureKind
                ? modelStatus[modelIdForFeature(feature.id, roiModel)] ===
                  "loading"
                : false;
              const alertLabel =
                feature.id === "health" && healthAlert
                  ? "Camera alert"
                  : feature.id === "seat" && seatAlert
                    ? "Seat alert"
                    : feature.id === "blacklist" && blacklistAlert
                      ? "Blacklist alert"
                      : feature.id === "intrusion" && intrusionAlert
                        ? "Intrusion alert"
                        : feature.id === "staff" && staffAlert
                          ? "Staff missing alert"
                          : null;

              return (
                <button
                  key={feature.id}
                  type="button"
                  onClick={() => onSelect(feature.id)}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-[8px] px-3 py-2 text-left text-[14px] transition-colors duration-150 lg:min-h-[38px] lg:py-1.5 ${
                    active
                      ? "bg-[#ECEFEA] font-medium text-[#1B1F1B]"
                      : "text-[#6C736C] hover:bg-[#EFF1ED] hover:text-[#1B1F1B]"
                  }`}
                >
                  <Icon
                    size={20}
                    weight="regular"
                    aria-hidden="true"
                    className={`shrink-0 ${
                      active ? "text-[#1B1F1B]" : "text-[#7A817A]"
                    }`}
                  />
                  <span className="min-w-0 flex-1">{feature.name}</span>
                  {alertLabel ? (
                    <span
                      aria-label={alertLabel}
                      title={alertLabel}
                      className="h-2 w-2 shrink-0 rounded-full bg-[#E5484D]"
                    />
                  ) : active && loading ? (
                    <span className="text-[10.5px] font-medium text-[#8B928B]">
                      Loading
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}

        {visiblePlanned.length > 0 ? (
          <>
            <div className="mb-1.5 mt-3 flex items-center gap-2 px-3">
              <span className="text-[11px] font-medium text-[#959C95]">
                Later
              </span>
              <span
                aria-hidden="true"
                className="h-px flex-1 bg-[#E5E8E3]"
              />
            </div>

            <ul aria-label="Planned capabilities">
              {visiblePlanned.map((feature) => {
                const Icon = PLANNED_ICONS[feature.icon];
                return (
                  <li key={feature.name}>
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      title="Planned for a later phase"
                      className="flex min-h-[28px] w-full cursor-default items-start gap-3 rounded-[8px] px-3 py-1 text-left text-[13px] leading-[1.25] text-[#9CA39C]"
                    >
                      <Icon
                        size={18}
                        weight="regular"
                        aria-hidden="true"
                        className="mt-px shrink-0 text-[#ADB3AD]"
                      />
                      <span className="min-w-0 flex-1">{feature.name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
      </nav>

      {/* Local processing card + collapse */}
      <div className="shrink-0 px-4 pb-2.5 pt-1">
        <div className="rounded-[12px] border border-[#E3E7E1] bg-white p-3.5 shadow-[0_1px_2px_rgba(20,28,20,0.04)]">
          <p className="text-[14px] font-semibold leading-none tracking-[-0.01em] text-[#1B1F1B]">
            Local processing
          </p>
          <p className="mt-1.5 text-[12px] leading-[1.35] text-[#7A817A]">
            {engineStatus}
          </p>
          <button
            type="button"
            onClick={onTogglePause}
            disabled={pauseDisabled}
            className="mt-2.5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[8px] bg-[#1D201D] px-4 text-[13.5px] font-medium text-white transition-colors duration-150 hover:bg-[#2B2F2B] active:bg-[#141714] disabled:cursor-default disabled:bg-[#DDE1DC] disabled:text-[#8A918A] lg:h-10"
          >
            {paused ? (
              <Play size={14} weight="fill" aria-hidden="true" />
            ) : (
              <Pause size={14} weight="fill" aria-hidden="true" />
            )}
            {paused ? "Resume feed" : "Pause feed"}
          </button>
        </div>

        <button
          type="button"
          onClick={onCollapse}
          className="mt-1.5 flex min-h-10 w-full items-center gap-2 rounded-[8px] px-2 text-left text-[13px] text-[#6E756E] transition-colors duration-150 hover:bg-[#EFF1ED] hover:text-[#1B1F1B] lg:min-h-8"
        >
          <CaretDoubleLeft size={16} weight="bold" aria-hidden="true" />
          Collapse sidebar
        </button>
      </div>
    </div>
  );
}
