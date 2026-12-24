/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bell,
  GearSix,
  List,
  MagnifyingGlass,
  SidebarSimple,
  Sparkle,
  X,
} from "@phosphor-icons/react";

import {
  useVisionDemo,
  type ModelStatus,
} from "@/hooks/useVisionDemo";
import {
  FEATURE_GROUPS,
  getFeature,
  kindForFeature,
  modelIdForFeature,
  type ActiveMode,
  type FeatureId,
} from "@/lib/features";
import { BRAND_LOGO_COMPACT_SRC } from "@/lib/brand";
import { FEATURE_GUIDES } from "@/lib/guide";
import { formatSeconds } from "@/lib/seat";
import { formatTrackId } from "@/lib/tracker";
import { AppSidebar, FEATURE_ICONS } from "./AppSidebar";
import { CameraCard } from "./CameraCard";
import {
  ActiveModeCard,
  AttendanceCard,
  AttendanceChartCard,
  BlacklistCard,
  CapturedFacesCard,
  CaptureSearchCard,
  ClassesCard,
  CrowdCard,
  FrameCountCard,
  HealthStatusCard,
  IntrusionCard,
  LiveDetectionsCard,
  MissingObjectCard,
  ModelEngineCard,
  PeopleCard,
  RecentEventsCard,
  RegionsCard,
  SeatsCard,
  StaffCard,
  WaitingCard,
} from "./InsightCards";

type Popover = "notifications" | "settings" | null;

const ICON_BUTTON =
  "glass-chip inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#1b1b20] transition-all duration-150 hover:bg-white/90 hover:text-[#0B0B0C]";

export function JeztDemo() {
  const {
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
    health,
    resetHealthBaseline,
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
    stageRef,
    videoRef,
    canvasRef,
    cameraMode,
    cameraError,
    cameraWaitingLong,
    mirrorCamera,
    setMirrorCamera,
    paused,
    togglePaused,
    modelStatus,
    stats,
    events,
    streamInfo,
    cameraCapabilities,
    enableCamera,
    retryModels,
  } = useVisionDemo();

  const activeKind = kindForFeature(activeFeature, roiModel);
  const activeMode: ActiveMode =
    activeFeature === "object"
      ? objectMode
      : activeFeature === "face"
        ? faceMode
        : activeFeature === "roi" ||
            activeFeature === "heatmap" ||
            activeFeature === "facerec" ||
            activeFeature === "attendance" ||
            activeFeature === "seat" ||
            activeFeature === "waiting" ||
            activeFeature === "headcount" ||
            activeFeature === "crowd" ||
            activeFeature === "missing" ||
            activeFeature === "blacklist" ||
            activeFeature === "deepsort" ||
            activeFeature === "intrusion" ||
            activeFeature === "staff"
          ? "detect"
          : "pass";
  const activeModelStatus: ModelStatus =
    activeKind === null
      ? "ready"
      : modelStatus[modelIdForFeature(activeFeature, roiModel)];

  const seatAlerts = seatStatuses.filter((seat) => seat.alert);
  const seatAlertText =
    seatAlerts.length === 0
      ? null
      : seatAlerts.length === 1
        ? (seatAlerts[0].alertMessage ?? "Seat alert")
        : `${seatAlerts[0].alertMessage ?? "Seat alert"} (+${seatAlerts.length - 1} more)`;

  const blacklistAlertInfo =
    blacklistAlerts.length > 0
      ? {
          name: blacklistAlerts[0].name,
          thumbnail: blacklistAlerts[0].thumbnail,
          accuracy: blacklistAlerts[0].accuracy,
          count: blacklistAlerts.length,
        }
      : null;

  let intrusionAlertText: string | null = null;
  if (intrusionAlerts.length > 0) {
    const first = intrusionAlerts[0];
    const areaIndex = intrusionAreas.findIndex((area) => area.id === first.areaId);
    const who =
      first.trackIds.length === 1
        ? `Person · ID ${formatTrackId(first.trackIds[0])}`
        : `${first.trackIds.length} people`;
    const more =
      intrusionAlerts.length > 1
        ? ` (+${intrusionAlerts.length - 1} more ${intrusionAlerts.length - 1 === 1 ? "area" : "areas"})`
        : "";
    intrusionAlertText = `Intrusion detected · ${who} · Area ${areaIndex + 1}${more}`;
  }

  const staffAlertText = staffStatus.alert
    ? `Staff missing from designated area · ${formatSeconds(staffStatus.threshold)}`
    : null;

  const activeGuide = FEATURE_GUIDES[activeFeature];
  const guideGroup = FEATURE_GROUPS.find((group) =>
    group.ids.includes(activeFeature),
  );
  const GuideIcon = FEATURE_ICONS[activeFeature];

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [popover, setPopover] = useState<Popover>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!popover) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        popoverRef.current &&
        event.target instanceof Node &&
        !popoverRef.current.contains(event.target)
      ) {
        setPopover(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPopover(null);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [popover]);

  const handleSelect = (feature: FeatureId) => {
    selectFeature(feature);
    setMobileNavOpen(false);
    setPopover(null);
  };

  const handleCollapse = () => {
    setSidebarCollapsed(true);
    setMobileNavOpen(false);
  };

  return (
    <div className="glass-ui glass-backdrop flex h-dvh overflow-clip font-sans text-[#0E0E11] lg:gap-4 lg:p-4 xl:gap-5 xl:p-5">
      {/* Mobile drawer backdrop */}
      {mobileNavOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
          className="glass-round-none fixed inset-0 z-40 cursor-default bg-[#15151a]/30 backdrop-blur-sm lg:hidden"
        />
      ) : null}

      {/* Sidebar: glass drawer below lg, floating glass rail on desktop */}
      <aside
        id="app-sidebar"
        aria-label="Capabilities"
        data-mobile-open={mobileNavOpen ? "true" : "false"}
        data-collapsed={sidebarCollapsed ? "true" : "false"}
        className="app-sidebar glass-rail fixed inset-y-3 left-3 z-50 w-[284px] flex-col overflow-hidden rounded-[30px] lg:static lg:z-auto lg:h-full lg:w-[248px] lg:shrink-0 xl:w-[262px]"
      >
        <AppSidebar
          activeFeature={activeFeature}
          query={query}
          modelStatus={modelStatus}
          roiModel={roiModel}
          healthStatus={health.status}
          seatAlert={seatAlerts.length > 0}
          blacklistAlert={blacklistAlerts.length > 0}
          intrusionAlert={intrusionAlerts.length > 0}
          staffAlert={staffStatus.alert}
          crowdAlert={crowdStatus.alert}
          missingAlert={missingStatus.status === "missing"}
          cameraMode={cameraMode}
          stats={stats}
          paused={paused}
          onSelect={handleSelect}
          onTogglePause={togglePaused}
          onCollapse={handleCollapse}
        />
      </aside>

      <div className="glass-shell flex min-w-0 flex-1 flex-col overflow-clip">
        {/* Top bar */}
        <header className="relative z-30 flex h-16 shrink-0 items-center gap-3 px-4 sm:h-[72px] sm:px-6 lg:px-8">
          <div className="lg:hidden">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              aria-controls="app-sidebar"
              aria-expanded={mobileNavOpen}
              className={ICON_BUTTON}
            >
              <List size={20} weight="regular" aria-hidden="true" />
            </button>
          </div>

          {sidebarCollapsed ? (
            <div className="hidden lg:block">
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                aria-label="Expand sidebar"
                aria-controls="app-sidebar"
                aria-expanded={false}
                className={ICON_BUTTON}
              >
                <SidebarSimple size={20} weight="regular" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={BRAND_LOGO_COMPACT_SRC}
            alt="JEZT Technologies"
            draggable={false}
            className="h-[22px] w-auto shrink-0 select-none object-contain lg:hidden"
          />

          <div className="relative hidden min-w-0 w-full max-w-[360px] md:block">
            <MagnifyingGlass
              size={17}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#6f6f78]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search capabilities..."
              aria-label="Search capabilities"
              className="glass-chip h-11 w-full rounded-full pl-11 pr-10 text-[13.5px] text-[#0E0E11] placeholder:text-[#8a8a93] focus:bg-white/85 focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#6f6f78] transition-colors duration-150 hover:bg-white/70 hover:text-[#0B0B0C]"
              >
                <X size={14} weight="bold" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div
            ref={popoverRef}
            className="relative ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2"
          >
            <div className="hidden items-center gap-0.5 sm:flex">
              <button
                type="button"
                onClick={() =>
                  setPopover((current) =>
                    current === "notifications" ? null : "notifications",
                  )
                }
                aria-label="Open recent events"
                aria-haspopup="dialog"
                aria-expanded={popover === "notifications"}
                className={ICON_BUTTON}
              >
                <Bell size={19} weight="regular" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setPopover((current) =>
                    current === "settings" ? null : "settings",
                  )
                }
                aria-label="Open camera settings"
                aria-haspopup="dialog"
                aria-expanded={popover === "settings"}
                className={ICON_BUTTON}
              >
                <GearSix size={19} weight="regular" aria-hidden="true" />
              </button>
            </div>

            <span className="glass-chip hidden h-10 items-center gap-2 rounded-full px-4 text-[12.5px] font-medium text-[#1b1b20] lg:inline-flex">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-[#58c26a] shadow-[0_0_0_3px_rgba(88,194,106,0.22)]"
              />
              On-device · local
            </span>

            <a
              href="https://jezt.in"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#0B0B0C] px-4 text-[13px] font-medium text-white shadow-[0_14px_28px_-16px_rgba(0,0,0,0.75)] transition-colors duration-150 hover:bg-[#232326]"
            >
              jezt.in
              <ArrowUpRight size={13} weight="bold" aria-hidden="true" />
            </a>

            {popover === "notifications" ? (
              <div
                role="dialog"
                aria-label="Recent events"
                className="glass-card absolute right-0 top-[calc(100%+12px)] z-40 w-[320px] max-w-[calc(100vw-24px)] rounded-[26px] p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[14px] font-semibold text-[#0E0E11]">
                    Recent events
                  </p>
                  <button
                    type="button"
                    onClick={() => setPopover(null)}
                    aria-label="Close recent events"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[12px] text-[#62626a] transition-colors duration-150 hover:bg-white/70 hover:text-[#0E0E11]"
                  >
                    <X size={15} weight="bold" aria-hidden="true" />
                  </button>
                </div>

                {events.length === 0 ? (
                  <p className="mt-3 text-[13px] leading-relaxed text-[#6a6a73]">
                    No events yet. Activity from the live camera appears here.
                  </p>
                ) : (
                  <ul className="mt-2">
                    {events.slice(0, 5).map((event, index) => (
                      <li
                        key={event.id}
                        className={`flex items-center gap-2.5 py-2.5 ${
                          index < Math.min(events.length, 5) - 1
                            ? "border-b border-white/60"
                            : ""
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-[9px] w-[9px] shrink-0 rounded-[3px] ${
                            event.tone === "red"
                              ? "bg-[#E5484D]"
                              : event.tone === "amber"
                                ? "bg-[#F3B63F]"
                                : "bg-[#69C43A]"
                          }`}
                        />
                        <span className="min-w-0 flex-1 truncate text-[13px] text-[#1D1D21]">
                          {event.text}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#8a8a93]">
                          {event.time}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}

            {popover === "settings" ? (
              <div
                role="dialog"
                aria-label="Camera settings"
                className="glass-card absolute right-0 top-[calc(100%+12px)] z-40 w-[300px] max-w-[calc(100vw-24px)] rounded-[26px] p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[14px] font-semibold text-[#0E0E11]">
                    Camera settings
                  </p>
                  <button
                    type="button"
                    onClick={() => setPopover(null)}
                    aria-label="Close settings"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[12px] text-[#62626a] transition-colors duration-150 hover:bg-white/70 hover:text-[#0E0E11]"
                  >
                    <X size={15} weight="bold" aria-hidden="true" />
                  </button>
                </div>

                <div className="mt-3 flex items-center justify-between gap-4">
                  <div>
                    <p
                      id="mirror-camera-label"
                      className="text-[13.5px] font-medium text-[#0E0E11]"
                    >
                      Mirror camera
                    </p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[#6a6a73]">
                      Flip the webcam preview horizontally
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={mirrorCamera}
                    aria-labelledby="mirror-camera-label"
                    onClick={() => setMirrorCamera(!mirrorCamera)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 ${
                      mirrorCamera ? "bg-[#0B0B0C]" : "bg-black/15"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-block h-[18px] w-[18px] rounded-full bg-white/70 shadow-[0_2px_6px_rgba(0,0,0,0.25)] transition-transform duration-150 ${
                        mirrorCamera ? "translate-x-[23px]" : "translate-x-[3px]"
                      }`}
                    />
                  </button>
                </div>

                <p className="mt-3 border-t border-white/60 pt-3 text-[12px] leading-relaxed text-[#6a6a73]">
                  All processing happens in this browser. Frames are never
                  uploaded.
                </p>
              </div>
            ) : null}
          </div>
        </header>

        {/* Dashboard content */}
        <main className="demo-main-scroll min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1560px] px-4 pb-6 pt-1 sm:px-6 lg:px-8 lg:pb-8">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3 px-1">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#77777f]">
                  JEZT.IN · Local vision
                </p>
                <h1 className="mt-1.5 truncate font-display text-[30px] font-light leading-none tracking-[-0.035em] text-[#0c0c0f] sm:text-[38px]">
                  {getFeature(activeFeature).name}
                </h1>
              </div>
              <span className="glass-chip inline-flex h-9 items-center gap-2 rounded-full px-4 text-[12px] font-medium text-[#2a2a30]">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-[#0B0B0C]"
                />
                {activeFeature === "live" ? "Raw webcam" : "Local processing"} ·
                CAM 01
              </span>
            </div>

            <section
              key={activeFeature}
              aria-label="How to use this demo"
              className="feature-guide glass-card relative mb-5 flex items-start gap-4 overflow-hidden rounded-[26px] px-4 py-4 sm:items-center sm:px-5 sm:py-5"
            >
              <span className="feature-guide-icon relative grid h-12 w-12 shrink-0 place-items-center rounded-[18px] bg-[linear-gradient(135deg,#7c6bf0_0%,#3b57d6_100%)] text-white shadow-[0_16px_30px_-12px_rgba(84,70,220,0.8)] sm:h-14 sm:w-14 sm:rounded-[20px]">
                <GuideIcon
                  size={24}
                  weight="bold"
                  aria-hidden="true"
                  className="sm:hidden"
                />
                <GuideIcon
                  size={28}
                  weight="bold"
                  aria-hidden="true"
                  className="hidden sm:block"
                />
              </span>
              <div className="min-w-0 flex-1" aria-live="polite">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#5b4bd6]">
                  <span>Live AI camera demo</span>
                  <span aria-hidden="true" className="text-[#b7b0e8]">
                    ·
                  </span>
                  <span>{guideGroup?.label ?? "Feature guide"}</span>
                  <span className="ml-0.5 inline-flex items-center gap-1 rounded-full border border-[#d6ceff] bg-[#efeaff] px-2 py-0.5 text-[9.5px] font-semibold tracking-[0.14em] text-[#5342c8]">
                    <Sparkle size={10} weight="fill" aria-hidden="true" />
                    Feature guide
                  </span>
                </p>
                <h2 className="mt-1.5 font-display text-[19px] font-medium leading-tight tracking-[-0.02em] text-[#0E0E11] sm:text-[22px]">
                  {activeGuide.headline}
                </h2>
                <p className="mt-1.5 max-w-[96ch] text-[13px] leading-[1.6] text-[#4e4e58] sm:text-[13.5px]">
                  {activeGuide.description}
                </p>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_332px]">
              <CameraCard
                activeFeature={activeFeature}
                activeKind={activeKind}
                activeMode={activeMode}
                objectMode={objectMode}
                faceMode={faceMode}
                roiModel={roiModel}
                roiDrawing={roiDrawing}
                roisCount={rois.length}
                faceEnrolling={faceEnrolling}
                onCaptureFace={captureFaceAt}
                seatDrawing={seatDrawing}
                seatsCount={seats.length}
                seatAlertText={seatAlertText}
                onToggleSeatDrawing={toggleSeatDrawing}
                onClearSeats={clearSeats}
                beginSeatDraft={beginSeatDraft}
                updateSeatDraft={updateSeatDraft}
                endSeatDraft={endSeatDraft}
                cancelSeatDraft={cancelSeatDraft}
                polygonDrawing={polygonDrawing}
                polygonDraftCount={polygonDraftCount}
                polygonAreasCount={
                  activeFeature === "staff"
                    ? staffArea
                      ? 1
                      : 0
                    : intrusionAreas.length
                }
                blacklistAlert={blacklistAlertInfo}
                polygonAlertText={
                  activeFeature === "staff" ? staffAlertText : intrusionAlertText
                }
                onAddPolygonPoint={addPolygonPoint}
                onUpdatePolygonCursor={updatePolygonCursor}
                onFinishPolygon={finishPolygon}
                onUndoPolygonPoint={undoPolygonPoint}
                onTogglePolygonDrawing={togglePolygonDrawing}
                onSelectObjectMode={setObjectMode}
                onSelectFaceMode={setFaceMode}
                onSelectRoiModel={setRoiModel}
                onToggleRoiDrawing={toggleRoiDrawing}
                onClearRois={clearRois}
                beginRoiDraft={beginRoiDraft}
                updateRoiDraft={updateRoiDraft}
                endRoiDraft={endRoiDraft}
                cancelRoiDraft={cancelRoiDraft}
                crowdStatus={crowdStatus}
                missingStatus={missingStatus}
                missingDrawing={missingDrawing}
                onToggleMissingDrawing={toggleMissingDrawing}
                onClearMissingObject={clearMissingObject}
                beginMissingDraft={beginMissingDraft}
                updateMissingDraft={updateMissingDraft}
                endMissingDraft={endMissingDraft}
                cancelMissingDraft={cancelMissingDraft}
                stageRef={stageRef}
                videoRef={videoRef}
                canvasRef={canvasRef}
                cameraMode={cameraMode}
                cameraError={cameraError}
                cameraWaitingLong={cameraWaitingLong}
                mirrorCamera={mirrorCamera}
                paused={paused}
                modelStatus={activeModelStatus}
                stats={stats}
                health={health}
                streamInfo={streamInfo}
                cameraCapabilities={cameraCapabilities}
                onEnableCamera={enableCamera}
                onRetryModels={retryModels}
                onResume={togglePaused}
              />

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:flex xl:flex-col">
                <div className="glass-dark-scope">
                  <LiveDetectionsCard
                    activeFeature={activeFeature}
                    activeMode={activeMode}
                    roiModel={roiModel}
                    roisCount={rois.length}
                    cameraMode={cameraMode}
                    modelStatus={activeModelStatus}
                    stats={stats}
                    enabledClassesCount={enabledClasses.length}
                    health={health}
                    seatsCount={seats.length}
                    seatStatuses={seatStatuses}
                    waiters={waiters}
                    blacklistAlerts={blacklistAlerts}
                    captures={captures}
                    intrusionAreasCount={intrusionAreas.length}
                    intrusionAlerts={intrusionAlerts}
                    staffStatus={staffStatus}
                    activeRecognitions={activeRecognitions}
                    registeredPeople={registeredPeople}
                    attendanceRows={attendanceRows}
                    streamInfo={streamInfo}
                    crowdStatus={crowdStatus}
                    missingStatus={missingStatus}
                  />
                </div>
                <RecentEventsCard events={events} />
                {activeFeature === "object" ? (
                  <div className="sm:col-span-2 xl:col-span-1">
                    <ClassesCard
                      enabledClasses={enabledClasses}
                      objectMode={objectMode}
                      onToggleClass={toggleClass}
                    />
                  </div>
                ) : null}
                {activeFeature === "roi" ? (
                  <div className="sm:col-span-2 xl:col-span-1">
                    <RegionsCard
                      rois={rois}
                      roiModel={roiModel}
                      roiDrawing={roiDrawing}
                      onRemoveRoi={removeRoi}
                    />
                  </div>
                ) : null}
                {activeFeature === "facerec" ? (
                  <div className="sm:col-span-2 xl:col-span-1">
                    <PeopleCard
                      registeredPeople={registeredPeople}
                      activeRecognitions={activeRecognitions}
                      faceApiStatus={faceApiStatus}
                      faceEnrolling={faceEnrolling}
                      pendingRegistration={pendingRegistration}
                      photoProcessing={photoProcessing}
                      photoError={photoError}
                      canRegister={cameraMode === "live" && !paused}
                      onStartEnrollment={startFaceEnrollment}
                      onCancelEnrollment={cancelFaceEnrollment}
                      onUploadPhoto={(file) => handleFacePhoto(file, "people")}
                      onSaveName={savePendingPerson}
                      onCancelPending={cancelPendingRegistration}
                      onRemovePerson={removeRegisteredPerson}
                    />
                  </div>
                ) : null}
                {activeFeature === "attendance" ? (
                  <>
                    <div className="sm:col-span-2 xl:col-span-1">
                      <AttendanceCard
                        rows={attendanceRows}
                        faceApiStatus={faceApiStatus}
                        photoProcessing={photoProcessing}
                        photoError={photoError}
                        canRegister={cameraMode === "live" && !paused}
                        onUploadPhotos={handleAttendancePhotos}
                        onRemovePerson={removeRegisteredPerson}
                        onReset={resetAttendance}
                      />
                    </div>
                    <div className="sm:col-span-2 xl:col-span-1">
                      <AttendanceChartCard rows={attendanceRows} />
                    </div>
                  </>
                ) : null}
                {activeFeature === "blacklist" ? (
                  <div className="sm:col-span-2 xl:col-span-1">
                    <BlacklistCard
                      people={blacklistPeople}
                      alerts={blacklistAlerts}
                      faceApiStatus={faceApiStatus}
                      faceEnrolling={faceEnrolling}
                      pendingRegistration={pendingRegistration}
                      photoProcessing={photoProcessing}
                      photoError={photoError}
                      canRegister={cameraMode === "live" && !paused}
                      onStartEnrollment={startFaceEnrollment}
                      onCancelEnrollment={cancelFaceEnrollment}
                      onUploadPhoto={(file) => handleFacePhoto(file, "blacklist")}
                      onSaveName={savePendingPerson}
                      onCancelPending={cancelPendingRegistration}
                      onRemovePerson={removeBlacklistPerson}
                    />
                  </div>
                ) : null}
                {activeFeature === "deepsort" ? (
                  <div className="sm:col-span-2 xl:col-span-1">
                    <CapturedFacesCard
                      captures={captures}
                      onClear={clearCaptures}
                    />
                  </div>
                ) : null}
                {activeFeature === "intrusion" ? (
                  <div className="sm:col-span-2 xl:col-span-1">
                    <IntrusionCard
                      areas={intrusionAreas}
                      alerts={intrusionAlerts}
                      onRemoveArea={removeIntrusionArea}
                      onClear={clearPolygons}
                    />
                  </div>
                ) : null}
                {activeFeature === "staff" ? (
                  <div className="sm:col-span-2 xl:col-span-1">
                    <StaffCard
                      area={staffArea}
                      status={staffStatus}
                      seconds={staffSeconds}
                      onSetSeconds={setStaffSeconds}
                      onClear={clearPolygons}
                    />
                  </div>
                ) : null}
                {activeFeature === "seat" ? (
                  <div className="sm:col-span-2 xl:col-span-1">
                    <SeatsCard
                      seats={seats}
                      seatStatuses={seatStatuses}
                      seatMode={seatMode}
                      seatSeconds={seatSeconds}
                      onSetMode={setSeatMode}
                      onSetSeconds={setSeatSeconds}
                      onRemoveSeat={removeSeat}
                    />
                  </div>
                ) : null}
                {activeFeature === "waiting" ||
                activeFeature === "headcount" ? (
                  <div className="sm:col-span-2 xl:col-span-1">
                    <WaitingCard
                      waiters={waiters}
                      cameraMode={cameraMode}
                      paused={paused}
                      variant={
                        activeFeature === "headcount" ? "count" : "waiting"
                      }
                    />
                  </div>
                ) : null}
                {activeFeature === "crowd" ? (
                  <div className="sm:col-span-2 xl:col-span-1">
                    <CrowdCard
                      limit={crowdLimit}
                      status={crowdStatus}
                      cameraMode={cameraMode}
                      paused={paused}
                      onSetLimit={setCrowdLimit}
                    />
                  </div>
                ) : null}
                {activeFeature === "missing" ? (
                  <div className="sm:col-span-2 xl:col-span-1">
                    <MissingObjectCard
                      status={missingStatus}
                      area={missingArea}
                      cameraMode={cameraMode}
                      paused={paused}
                      onClear={clearMissingObject}
                    />
                  </div>
                ) : null}
              </div>
            </div>

            {activeFeature === "deepsort" ? (
              <div className="mt-5">
                <CaptureSearchCard
                  search={captureSearch}
                  capturesCount={captures.length}
                  onSearchFile={searchCapturedFaces}
                  onClear={clearCaptureSearch}
                />
              </div>
            ) : null}

            <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">
              <div className="glass-dark-scope">
                <FrameCountCard
                  activeFeature={activeFeature}
                  activeMode={activeMode}
                  roiModel={roiModel}
                  roisCount={rois.length}
                  cameraMode={cameraMode}
                  modelStatus={activeModelStatus}
                  stats={stats}
                  streamInfo={streamInfo}
                  health={health}
                  seatMode={seatMode}
                  seatSeconds={seatSeconds}
                  waiters={waiters}
                  blacklistAlerts={blacklistAlerts}
                  captures={captures}
                  captureSearch={captureSearch}
                  intrusionAreasCount={intrusionAreas.length}
                  intrusionAlerts={intrusionAlerts}
                  staffStatus={staffStatus}
                  activeRecognitions={activeRecognitions}
                  attendanceRows={attendanceRows}
                  crowdStatus={crowdStatus}
                  missingStatus={missingStatus}
                />
              </div>
              {activeFeature === "health" ? (
                <HealthStatusCard health={health} onReset={resetHealthBaseline} />
              ) : (
                <ActiveModeCard
                  activeFeature={activeFeature}
                  activeMode={activeMode}
                  roiModel={roiModel}
                  seatMode={seatMode}
                  seatSeconds={seatSeconds}
                  onResetHeatmap={resetHeatmap}
                />
              )}
              <ModelEngineCard
                activeFeature={activeFeature}
                activeKind={activeKind}
                cameraMode={cameraMode}
                modelStatus={activeModelStatus}
                stats={stats}
              />
            </div>

            <p className="mt-6 px-2 text-center text-[10.5px] leading-relaxed tracking-[0.04em] text-[#8a8a93]">
              © JEZT Technologies · Proprietary demo · Do not copy or reuse
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
