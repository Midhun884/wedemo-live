/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

"use client";

import {
  Armchair,
  BoundingBox,
  Briefcase,
  CalendarCheck,
  CaretDoubleLeft,
  Car,
  ChalkboardTeacher,
  ChartBar,
  ChatsCircle,
  ClockCountdown,
  Cube,
  HardHat,
  HourglassMedium,
  IdentificationCard,
  Lightbulb,
  Lightning,
  MagnifyingGlass,
  Monitor,
  Money,
  Package,
  Path,
  Pause,
  PersonSimple,
  PersonSimpleWalk,
  Play,
  Prohibit,
  Queue,
  Repeat,
  Robot,
  Scales,
  ScanSmiley,
  Selection,
  ShieldCheck,
  ShieldWarning,
  ShoppingBag,
  Siren,
  Student,
  Ticket,
  Timer,
  TrafficCone,
  UserCheck,
  UserFocus,
  UserMinus,
  UserPlus,
  Users,
  UsersFour,
  UsersThree,
  VideoCamera,
  Waveform,
  Webcam,
  Wind,
} from "@phosphor-icons/react";

import type {
  CameraMode,
  DemoStats,
  HealthStatus,
  ModelStatus,
} from "@/hooks/useVisionDemo";
import { AnimatedJeztLogo } from "./AnimatedJeztLogo";
import {
  FEATURE_GROUPS,
  PLANNED_FEATURES,
  getFeature,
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
  crowdAlert: boolean;
  missingAlert: boolean;
  cameraMode: CameraMode;
  stats: DemoStats;
  paused: boolean;
  onSelect: (feature: FeatureId) => void;
  onTogglePause: () => void;
  onCollapse: () => void;
}

export const FEATURE_ICONS: Record<FeatureId, typeof VideoCamera> = {
  live: VideoCamera,
  object: BoundingBox,
  face: ScanSmiley,
  facerec: UserFocus,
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
  attendance: CalendarCheck,
  crowd: UsersThree,
  missing: Package,
};

const PLANNED_ICONS: Record<PlannedIcon, typeof Timer> = {
  queue: Queue,
  chatsCircle: ChatsCircle,
  clockCountdown: ClockCountdown,
  briefcase: Briefcase,
  hourglass: HourglassMedium,
  prohibit: Prohibit,
  walk: PersonSimpleWalk,
  shoppingBag: ShoppingBag,
  identificationCard: IdentificationCard,
  visitors: Users,
  userPlus: UserPlus,
  repeat: Repeat,
  chartBar: ChartBar,
  userCheck: UserCheck,
  hardHat: HardHat,
  lightbulb: Lightbulb,
  cube: Cube,
  chalkboardTeacher: ChalkboardTeacher,
  student: Student,
  armchair: Armchair,
  personSimple: PersonSimple,
  lightning: Lightning,
  siren: Siren,
  trafficCone: TrafficCone,
  money: Money,
  car: Car,
  scales: Scales,
  monitor: Monitor,
  ticket: Ticket,
  magnifyingGlass: MagnifyingGlass,
  shieldCheck: ShieldCheck,
  wind: Wind,
  robot: Robot,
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
  crowdAlert,
  missingAlert,
  cameraMode,
  stats,
  paused,
  onSelect,
  onTogglePause,
  onCollapse,
}: AppSidebarProps) {
  const normalizedQuery = query.trim().toLowerCase();
  const matchesQuery = (feature: { name: string; detectionLabel: string }) =>
    !normalizedQuery ||
    feature.name.toLowerCase().includes(normalizedQuery) ||
    feature.detectionLabel.toLowerCase().includes(normalizedQuery);
  const visibleGroups = FEATURE_GROUPS.map((group) => ({
    ...group,
    features: group.ids.map(getFeature).filter(matchesQuery),
  })).filter((group) => group.features.length > 0);
  const visiblePlanned = PLANNED_FEATURES.filter(
    (feature) =>
      !normalizedQuery || feature.name.toLowerCase().includes(normalizedQuery),
  );
  const nothingFound =
    visibleGroups.length === 0 && visiblePlanned.length === 0;

  const activeKind = kindForFeature(activeFeature, roiModel);
  const activeModelStatus =
    modelStatus[modelIdForFeature(activeFeature, roiModel)];
  const isHealth = activeFeature === "health";
  const isMissing = activeFeature === "missing";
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
      : isMissing
        ? "Watching locally"
        : "Streaming locally";
  if (paused) {
    engineStatus = needsModel
      ? "Paused · local processing"
      : isHealth
        ? "Paused · local analysis"
        : isMissing
          ? "Paused · object watch"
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
  } else if (isMissing) {
    engineStatus = missingAlert ? "Alert · object missing" : "Watching locally";
  } else if (needsModel && statsCurrent && stats.fps > 0) {
    engineStatus = `Processing locally · ${stats.fps} fps`;
  }

  const pauseDisabled = cameraMode !== "live";

  const renderFeatureButton = (feature: {
    id: FeatureId;
    name: string;
  }) => {
    const active = activeFeature === feature.id;
    const Icon = FEATURE_ICONS[feature.id];
    const featureKind = kindForFeature(feature.id, roiModel);
    const loading = featureKind
      ? modelStatus[modelIdForFeature(feature.id, roiModel)] === "loading"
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
                : feature.id === "crowd" && crowdAlert
                  ? "Crowd alert"
                  : feature.id === "missing" && missingAlert
                    ? "Missing object alert"
                    : null;

    return (
      <button
        key={feature.id}
        type="button"
        onClick={() => onSelect(feature.id)}
        aria-current={active ? "page" : undefined}
        className={`flex min-h-[40px] w-full items-center gap-2.5 rounded-full px-4 py-2 text-left text-[13px] transition-all duration-150 lg:min-h-[34px] lg:py-0.5 ${
          active
            ? "bg-[#0B0B0C] font-medium text-white shadow-[0_16px_30px_-16px_rgba(0,0,0,0.85)]"
            : "text-[#54545c] hover:bg-white/70 hover:text-[#0B0B0C]"
        }`}
      >
        <Icon
          size={18}
          weight="regular"
          aria-hidden="true"
          className={`shrink-0 ${active ? "text-white" : "text-[#70707a]"}`}
        />
        <span className="min-w-0 flex-1">{feature.name}</span>
        {alertLabel ? (
          <span
            aria-label={alertLabel}
            title={alertLabel}
            className="h-2 w-2 shrink-0 rounded-full bg-[#FF6B6F] shadow-[0_0_0_3px_rgba(255,107,111,0.25)]"
          />
        ) : active && loading ? (
          <span className="text-[10.5px] font-medium text-white/65">
            Loading
          </span>
        ) : null}
      </button>
    );
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      {/* Brand: animated JEZT Technologies vector logo, looping */}
      <div className="flex h-[64px] shrink-0 items-center px-5">
        <AnimatedJeztLogo className="w-full max-w-[192px] select-none" />
      </div>

      {/* Capabilities */}
      <nav
        aria-label="Capabilities"
        className="demo-sidebar-scroll min-h-0 flex-1 overflow-y-auto px-3.5 pb-3"
      >
        {nothingFound ? (
          <p className="px-3 py-4 text-[13px] leading-relaxed text-[#8a8a93]">
            No capabilities match “{query.trim()}”.
          </p>
        ) : null}

        {visibleGroups.map((group, groupIndex) => (
          <div key={group.id} className="mb-0.5">
            <div
              className={`mb-0.5 flex items-center gap-2 px-4 ${
                groupIndex === 0 ? "mt-0" : "mt-1"
              }`}
            >
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#8e8e97]">
                {group.label}
              </span>
              <span
                aria-hidden="true"
                className="h-px flex-1 bg-black/10"
              />
            </div>
            <div className="flex flex-col gap-0.5">
              {group.features.map((feature) =>
                renderFeatureButton(feature),
              )}
            </div>
          </div>
        ))}

        {visiblePlanned.length > 0 ? (
          <>
            <div className="mb-1.5 mt-2.5 flex items-center gap-2 px-4">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#8e8e97]">
                Later
              </span>
              <span className="rounded-full bg-black/[0.06] px-1.5 py-0.5 text-[9.5px] font-semibold leading-none tabular-nums text-[#8e8e97]">
                {visiblePlanned.length}
              </span>
              <span
                aria-hidden="true"
                className="h-px flex-1 bg-black/10"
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
                      className="flex min-h-[30px] w-full cursor-default items-start gap-3 rounded-full px-4 py-1.5 text-left text-[12.5px] leading-[1.25] text-[#9a9aa3]"
                    >
                      <Icon
                        size={17}
                        weight="regular"
                        aria-hidden="true"
                        className="mt-px shrink-0 text-[#b0b0b8]"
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

      {/* Local processing card + collapse + proprietary notice */}
      <div className="shrink-0 px-4 pb-2 pt-1">
        <div className="glass-card rounded-[24px] p-3">
          <p className="text-[14px] font-medium leading-none tracking-[-0.01em] text-[#0E0E11]">
            Local processing
          </p>
          <p className="mt-2 text-[12px] leading-[1.4] text-[#6a6a73]">
            {engineStatus}
          </p>
          <button
            type="button"
            onClick={onTogglePause}
            disabled={pauseDisabled}
            className="mt-2.5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[#0B0B0C] px-4 text-[13px] font-medium text-white shadow-[0_16px_28px_-16px_rgba(0,0,0,0.85)] transition-colors duration-150 hover:bg-[#232326] active:bg-black disabled:cursor-default disabled:bg-black/10 disabled:text-black/35 lg:h-9"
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
          className="mt-1.5 flex min-h-9 w-full items-center gap-2 rounded-full px-3 text-left text-[12.5px] text-[#62626a] transition-colors duration-150 hover:bg-white/70 hover:text-[#0B0B0C] lg:min-h-8"
        >
          <CaretDoubleLeft size={16} weight="bold" aria-hidden="true" />
          Collapse sidebar
        </button>

        <p className="mt-1.5 px-1 text-center text-[9.5px] leading-[1.35] tracking-[0.02em] text-[#8a8a93]">
          © JEZT Technologies · Proprietary demo · Do not copy or reuse
        </p>
      </div>
    </div>
  );
}
