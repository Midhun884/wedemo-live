"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bell,
  GearSix,
  Info,
  List,
  MagnifyingGlass,
  SidebarSimple,
  X,
} from "@phosphor-icons/react";

import {
  useVisionDemo,
  type ModelStatus,
} from "@/hooks/useVisionDemo";
import {
  kindForFeature,
  modelIdForFeature,
  type ActiveMode,
  type FeatureId,
} from "@/lib/features";
import { formatSeconds } from "@/lib/seat";
import { formatTrackId } from "@/lib/tracker";
import { AppSidebar } from "./AppSidebar";
import { CameraCard } from "./CameraCard";
import {
  ActiveModeCard,
  BlacklistCard,
  CapturedFacesCard,
  CaptureSearchCard,
  ClassesCard,
  FrameCountCard,
  HealthStatusCard,
  IntrusionCard,
  LiveDetectionsCard,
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
  "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] text-[#636A63] transition-colors duration-150 hover:bg-[#ECEFEA] hover:text-[#1B1F1B]";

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
            activeFeature === "seat" ||
            activeFeature === "waiting" ||
            activeFeature === "headcount" ||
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
    <div className="flex h-dvh overflow-hidden bg-[#F3F5F2] font-sans text-[#1C1F1C]">
      {/* Mobile drawer backdrop */}
      {mobileNavOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 cursor-default bg-[#1B1F1B]/25 lg:hidden"
        />
      ) : null}

      {/* Sidebar: overlay drawer below lg, static rail on desktop */}
      <aside
        id="app-sidebar"
        aria-label="Capabilities"
        data-mobile-open={mobileNavOpen ? "true" : "false"}
        data-collapsed={sidebarCollapsed ? "true" : "false"}
        className="app-sidebar fixed inset-y-0 left-0 z-50 w-[272px] flex-col overflow-hidden border-r border-[#E3E7E1] bg-[#F7F8F6] shadow-[0_16px_44px_rgba(20,28,20,0.16)] lg:static lg:z-auto lg:w-[240px] lg:shrink-0 lg:shadow-none"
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
          cameraMode={cameraMode}
          stats={stats}
          paused={paused}
          onSelect={handleSelect}
          onTogglePause={togglePaused}
          onCollapse={handleCollapse}
        />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="relative z-30 flex h-16 shrink-0 items-center gap-3 border-b border-[#E3E7E1] bg-[#F7F8F6] px-4 sm:px-5 lg:px-6">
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

          <span className="font-display text-[17px] font-semibold leading-none tracking-[-0.02em] text-[#1A1D1A] lg:hidden">
            JEZT AI
          </span>

          <div className="relative hidden min-w-0 w-full max-w-[340px] md:block">
            <MagnifyingGlass
              size={17}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8B928B]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search capabilities..."
              aria-label="Search capabilities"
              className="h-10 w-full rounded-[8px] border border-[#E1E5DF] bg-white pl-9 pr-9 text-[13.5px] text-[#1B1F1B] shadow-[0_1px_2px_rgba(20,28,20,0.03)] placeholder:text-[#8C938C] focus:border-[#9BC985] focus:outline-none focus:ring-2 focus:ring-[#6CC63B]/20"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[6px] text-[#7A817A] transition-colors duration-150 hover:bg-[#F0F2EE] hover:text-[#1B1F1B]"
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

            <span className="hidden h-9 items-center gap-2 rounded-[8px] border border-[#E1E5DF] bg-white px-3 text-[12.5px] font-medium text-[#2A2F2A] shadow-[0_1px_2px_rgba(20,28,20,0.03)] lg:inline-flex">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-[#68C53A]"
              />
              On-device · local
            </span>

            <a
              href="https://www.jezt.ai"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center gap-1 rounded-[8px] px-1.5 text-[13.5px] font-medium text-[#2B302B] transition-colors duration-150 hover:text-[#3F8F1F]"
            >
              jezt.ai
              <ArrowUpRight size={13} weight="bold" aria-hidden="true" />
            </a>

            {popover === "notifications" ? (
              <div
                role="dialog"
                aria-label="Recent events"
                className="absolute right-0 top-[calc(100%+10px)] z-40 w-[304px] max-w-[calc(100vw-24px)] rounded-[12px] border border-[#E3E7E1] bg-white p-4 shadow-[0_14px_36px_rgba(20,28,20,0.12)]"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[14px] font-semibold text-[#1B1F1B]">
                    Recent events
                  </p>
                  <button
                    type="button"
                    onClick={() => setPopover(null)}
                    aria-label="Close recent events"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[#6B726B] transition-colors duration-150 hover:bg-[#F0F2EE] hover:text-[#1B1F1B]"
                  >
                    <X size={15} weight="bold" aria-hidden="true" />
                  </button>
                </div>

                {events.length === 0 ? (
                  <p className="mt-3 text-[13px] leading-relaxed text-[#7A817A]">
                    No events yet. Activity from the live camera appears here.
                  </p>
                ) : (
                  <ul className="mt-2">
                    {events.slice(0, 5).map((event, index) => (
                      <li
                        key={event.id}
                        className={`flex items-center gap-2.5 py-2.5 ${
                          index < Math.min(events.length, 5) - 1
                            ? "border-b border-[#EEF1ED]"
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
                        <span className="min-w-0 flex-1 truncate text-[13px] text-[#2B302B]">
                          {event.text}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#858C85]">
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
                className="absolute right-0 top-[calc(100%+10px)] z-40 w-[284px] max-w-[calc(100vw-24px)] rounded-[12px] border border-[#E3E7E1] bg-white p-4 shadow-[0_14px_36px_rgba(20,28,20,0.12)]"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[14px] font-semibold text-[#1B1F1B]">
                    Camera settings
                  </p>
                  <button
                    type="button"
                    onClick={() => setPopover(null)}
                    aria-label="Close settings"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[#6B726B] transition-colors duration-150 hover:bg-[#F0F2EE] hover:text-[#1B1F1B]"
                  >
                    <X size={15} weight="bold" aria-hidden="true" />
                  </button>
                </div>

                <div className="mt-3 flex items-center justify-between gap-4">
                  <div>
                    <p
                      id="mirror-camera-label"
                      className="text-[13.5px] font-medium text-[#1B1F1B]"
                    >
                      Mirror camera
                    </p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[#7A817A]">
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
                      mirrorCamera ? "bg-[#67C23A]" : "bg-[#D6DBD5]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow-[0_1px_2px_rgba(20,28,20,0.22)] transition-transform duration-150 ${
                        mirrorCamera ? "translate-x-[23px]" : "translate-x-[3px]"
                      }`}
                    />
                  </button>
                </div>

                <p className="mt-3 border-t border-[#EEF1ED] pt-3 text-[12px] leading-relaxed text-[#7A817A]">
                  All processing happens in this browser. Frames are never
                  uploaded.
                </p>
              </div>
            ) : null}
          </div>
        </header>

        {/* Dashboard content */}
        <main className="demo-main-scroll min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1500px] p-4 sm:p-5 lg:p-6">
            <section
              aria-label="How to use this demo"
              className="mb-4 flex items-start gap-3 rounded-[12px] border border-[#E3E7E1] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(20,28,20,0.04)] sm:items-center sm:px-5"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-[#EEF5E9] text-[#3F7F24]">
                <Info size={18} weight="bold" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-[14px] font-semibold leading-tight tracking-[-0.01em] text-[#1B1F1B]">
                  Live AI camera demo
                </h2>
                <p className="mt-1 text-[13px] leading-[1.55] text-[#6B726B]">
                  Allow camera access, pick a capability on the left and use the
                  mode tabs above the feed. Draw directly on the feed to mark
                  regions, seats or multi-point areas, upload a photo for face
                  recognition or blacklist alerts, or open Camera Health to
                  watch for a covered or moved camera. Everything runs locally
                  in this browser.
                </p>
              </div>
            </section>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_304px]">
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
                onEnableCamera={enableCamera}
                onRetryModels={retryModels}
                onResume={togglePaused}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:flex xl:flex-col">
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
                />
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
                {activeFeature === "face" ? (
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
              </div>
            </div>

            {activeFeature === "deepsort" ? (
              <div className="mt-4">
                <CaptureSearchCard
                  search={captureSearch}
                  capturesCount={captures.length}
                  onSearchFile={searchCapturedFaces}
                  onClear={clearCaptureSearch}
                />
              </div>
            ) : null}

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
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
              />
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
          </div>
        </main>
      </div>
    </div>
  );
}
