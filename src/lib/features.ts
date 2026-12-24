/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

export type FeatureId =
  | "live"
  | "object"
  | "face"
  | "facerec"
  | "roi"
  | "health"
  | "heatmap"
  | "seat"
  | "waiting"
  | "headcount"
  | "deepsort"
  | "blacklist"
  | "intrusion"
  | "staff"
  | "attendance"
  | "crowd"
  | "missing";
export type ModelId = "object" | "face" | "head";
export type DetectionKind = "object" | "face";
export type RoiModel = "object" | "face";

export type ObjectMode = "detect" | "blur" | "pixelate" | "empty";
export type FaceMode = "detect" | "blur" | "pixelate" | "count";
export type ActiveMode = "pass" | ObjectMode | FaceMode;

export interface FeatureMeta {
  id: FeatureId;
  name: string;
  detectionLabel: string;
}

/** Active capabilities, ordered by the category groups shown in the rail. */
export const FEATURES: readonly FeatureMeta[] = [
  // Feed
  {
    id: "live",
    name: "Live Feed",
    detectionLabel: "Live Feed",
  },
  {
    id: "health",
    name: "Camera Health",
    detectionLabel: "Camera Health",
  },
  // Detections
  {
    id: "object",
    name: "Object Detection",
    detectionLabel: "Object Detection",
  },
  {
    id: "face",
    name: "Face Detection",
    detectionLabel: "Face Detection",
  },
  {
    id: "roi",
    name: "ROI Detection",
    detectionLabel: "ROI Detection",
  },
  {
    id: "heatmap",
    name: "Heat Map",
    detectionLabel: "Heat Map",
  },
  {
    id: "seat",
    name: "Seat Occupancy",
    detectionLabel: "Seat Occupancy",
  },
  {
    id: "waiting",
    name: "Person Waiting",
    detectionLabel: "Person Waiting",
  },
  {
    id: "headcount",
    name: "Head Count",
    detectionLabel: "Head Count",
  },
  {
    id: "crowd",
    name: "Crowd Detection",
    detectionLabel: "Crowd Detection",
  },
  {
    id: "missing",
    name: "Missing Object",
    detectionLabel: "Missing Object",
  },
  {
    id: "intrusion",
    name: "Intrusion",
    detectionLabel: "Intrusion",
  },
  {
    id: "staff",
    name: "Staff Missing",
    detectionLabel: "Staff Missing",
  },
  // Face Recognition
  {
    id: "facerec",
    name: "Face Recognition",
    detectionLabel: "Face Recognition",
  },
  {
    id: "blacklist",
    name: "Blacklist",
    detectionLabel: "Blacklist",
  },
  {
    id: "deepsort",
    name: "DeepSORT Tracking",
    detectionLabel: "DeepSORT Tracking",
  },
  {
    id: "attendance",
    name: "Attendance",
    detectionLabel: "Attendance",
  },
] as const;

export type FeatureCategoryId = "feed" | "detections" | "recognition";

export interface FeatureGroupMeta {
  id: FeatureCategoryId;
  label: string;
  ids: readonly FeatureId[];
}

/** Sidebar categories: Feed, Detections and Face Recognition. */
export const FEATURE_GROUPS: readonly FeatureGroupMeta[] = [
  {
    id: "feed",
    label: "Feed",
    ids: ["live", "health"],
  },
  {
    id: "detections",
    label: "Detections",
    ids: [
      "object",
      "face",
      "roi",
      "heatmap",
      "seat",
      "waiting",
      "headcount",
      "crowd",
      "missing",
      "intrusion",
      "staff",
    ],
  },
  {
    id: "recognition",
    label: "Face Recognition",
    ids: ["facerec", "blacklist", "deepsort", "attendance"],
  },
] as const;

export interface RoiModelMeta {
  id: RoiModel;
  label: string;
  shortLabel: string;
}

export const ROI_MODELS: readonly RoiModelMeta[] = [
  {
    id: "object",
    label: "Object Detection",
    shortLabel: "Object",
  },
  {
    id: "face",
    label: "Face Detection",
    shortLabel: "Face",
  },
] as const;

export interface ModeMeta<T extends string> {
  id: T;
  label: string;
  title: string;
  description: string;
}

export const OBJECT_MODES: readonly ModeMeta<ObjectMode>[] = [
  {
    id: "detect",
    label: "Detect",
    title: "Object detection",
    description:
      "Draw boxes for enabled classes, with a class name and a stable track ID on every object.",
  },
  {
    id: "blur",
    label: "Blur",
    title: "Person blur",
    description:
      "Blur detected people in the live feed for privacy, with no boxes or labels.",
  },
  {
    id: "pixelate",
    label: "Pixelate",
    title: "Person pixelate",
    description:
      "Pixelate detected people in the live feed, with no boxes or labels.",
  },
  {
    id: "empty",
    label: "Empty",
    title: "Person empty",
    description:
      "Fill detected people with nearby background so they disappear from the feed.",
  },
] as const;

export const FACE_MODES: readonly ModeMeta<FaceMode>[] = [
  {
    id: "detect",
    label: "Detect",
    title: "Face detection",
    description:
      "Draw a box, six landmarks and a label on every detected face.",
  },
  {
    id: "blur",
    label: "Blur",
    title: "Face blur",
    description:
      "Soften every detected face in the live feed for privacy, with no boxes or labels.",
  },
  {
    id: "pixelate",
    label: "Pixelate",
    title: "Face pixelate",
    description:
      "Pixelate every detected face in the live feed, with no boxes or labels.",
  },
  {
    id: "count",
    label: "Count",
    title: "Face count",
    description:
      "Draw a box with a running count number on every detected face.",
  },
] as const;

export interface ClassOption {
  label: string;
  display: string;
}

/** Common COCO classes exposed in the Object Detection class filter. */
export const CLASS_OPTIONS: readonly ClassOption[] = [
  { label: "person", display: "Person" },
  { label: "laptop", display: "Laptop" },
  { label: "cell phone", display: "Cell phone" },
  { label: "cup", display: "Cup" },
  { label: "bottle", display: "Bottle" },
  { label: "chair", display: "Chair" },
  { label: "backpack", display: "Backpack" },
  { label: "book", display: "Book" },
  { label: "potted plant", display: "Potted plant" },
  { label: "tv", display: "TV" },
  { label: "keyboard", display: "Keyboard" },
  { label: "mouse", display: "Mouse" },
] as const;

export const ALL_CLASS_LABELS: readonly string[] = CLASS_OPTIONS.map(
  (option) => option.label,
);

export type PlannedIcon =
  | "queue"
  | "chatsCircle"
  | "clockCountdown"
  | "briefcase"
  | "hourglass"
  | "prohibit"
  | "walk"
  | "shoppingBag"
  | "identificationCard"
  | "visitors"
  | "userPlus"
  | "repeat"
  | "chartBar"
  | "userCheck"
  | "hardHat"
  | "lightbulb"
  | "cube"
  | "chalkboardTeacher"
  | "student"
  | "armchair"
  | "personSimple"
  | "lightning"
  | "siren"
  | "trafficCone"
  | "money"
  | "car"
  | "scales"
  | "monitor"
  | "ticket"
  | "magnifyingGlass"
  | "shieldCheck"
  | "wind"
  | "robot";

export interface PlannedFeature {
  name: string;
  icon: PlannedIcon;
}

/**
 * Capabilities shown in the rail for the next phases. They stay disabled for
 * now. The catalogue mirrors the features on jezt.in/products/jezt-eye-pro-v2
 * that are not already working in this demo (implemented ones live in the
 * Feed, Detections and Face Recognition groups above).
 */
export const PLANNED_FEATURES: readonly PlannedFeature[] = [
  // Queue & Service
  { name: "Queue Management", icon: "queue" },
  { name: "Interaction Detection", icon: "chatsCircle" },
  { name: "Visitor Waiting Detection", icon: "clockCountdown" },
  // Security
  { name: "Unattended Object Detection", icon: "briefcase" },
  { name: "Overstay Detection", icon: "hourglass" },
  { name: "Unauthorised Person Detection & Tracking", icon: "prohibit" },
  { name: "Loitering Detection", icon: "walk" },
  { name: "Shoplifting Activity Detection", icon: "shoppingBag" },
  { name: "Visitor Management & Unknown-Person Alerts", icon: "identificationCard" },
  // People Analytics
  { name: "Total Visitor Count", icon: "visitors" },
  { name: "Unique Visitor Detection", icon: "userPlus" },
  { name: "Repeated Visitor Detection", icon: "repeat" },
  { name: "Gender Analytics", icon: "chartBar" },
  // Workforce
  { name: "Designated Person Presence or Absence", icon: "userCheck" },
  // Safety
  { name: "Helmet & Mask Detection", icon: "hardHat" },
  // System Health
  { name: "Lights-Out Detection", icon: "lightbulb" },
  // Operations
  { name: "Box Counting", icon: "cube" },
  // Education
  { name: "Teacher Idle Detection", icon: "chalkboardTeacher" },
  { name: "Disorderly Classroom Detection", icon: "student" },
  { name: "Teacher Seat-Absence Detection", icon: "armchair" },
  { name: "Teacher Immobility Detection", icon: "personSimple" },
  // Additional solutions
  { name: "Fast Movement", icon: "lightning" },
  { name: "Falling / Sleeping Detection", icon: "siren" },
  { name: "Congestion Monitoring", icon: "trafficCone" },
  { name: "Cash Transfer & Marked-Object Handling", icon: "money" },
  { name: "Vehicle Tracking & Number Plate Recognition", icon: "car" },
  { name: "Weighbridge AI Upgrade", icon: "scales" },
  { name: "Centralised Monitoring", icon: "monitor" },
  { name: "Ticketing System & Incident Dashboard", icon: "ticket" },
  { name: "Face Recognition & Historical Search", icon: "magnifyingGlass" },
  { name: "PPE — All Kinds", icon: "shieldCheck" },
  { name: "Disordered Environment", icon: "wind" },
  // Assistant
  { name: "AI Monitoring Assistant", icon: "robot" },
] as const;

export function getFeature(id: FeatureId): FeatureMeta {
  return FEATURES.find((feature) => feature.id === id) ?? FEATURES[0];
}

export function modelIdForFeature(
  id: FeatureId,
  roiModel: RoiModel = "object",
): ModelId {
  if (id === "waiting" || id === "headcount" || id === "crowd") return "head";
  if (
    id === "face" ||
    id === "facerec" ||
    id === "blacklist" ||
    id === "deepsort" ||
    id === "attendance"
  ) {
    return "face";
  }
  if (id === "roi") return roiModel === "face" ? "face" : "object";
  return "object";
}

export type RecognitionContext =
  | "people"
  | "attendance"
  | "blacklist"
  | "deepsort";

/**
 * Which face list face-api.js should compare live faces against, if any.
 * Face Detection and ROI face detection are detection-only.
 */
export function recognitionContextForFeature(
  id: FeatureId,
): RecognitionContext | null {
  if (id === "facerec") return "people";
  if (id === "attendance") return "attendance";
  if (id === "blacklist") return "blacklist";
  if (id === "deepsort") return "deepsort";
  return null;
}

export function modelForFeature(
  id: FeatureId,
  roiModel: RoiModel = "object",
): ModelId {
  return modelIdForFeature(id, roiModel);
}

export function kindForFeature(
  id: FeatureId,
  roiModel: RoiModel = "object",
): DetectionKind | null {
  if (id === "live" || id === "health" || id === "missing") return null;
  if (id === "roi") return roiModel === "face" ? "face" : "object";
  if (
    id === "face" ||
    id === "facerec" ||
    id === "blacklist" ||
    id === "deepsort" ||
    id === "attendance"
  ) {
    return "face";
  }
  return "object";
}

export function isHeatmapFeature(id: FeatureId): id is "heatmap" {
  return id === "heatmap";
}

export function roiModelMeta(model: RoiModel): RoiModelMeta {
  return ROI_MODELS.find((item) => item.id === model) ?? ROI_MODELS[0];
}

export function isProcessedMode(
  kind: DetectionKind | null,
  mode: ActiveMode,
): boolean {
  if (!kind) return false;
  return mode === "blur" || mode === "pixelate" || mode === "empty";
}

export function modeMetaFor(
  kind: DetectionKind,
  mode: ActiveMode,
): ModeMeta<string> {
  if (kind === "face") {
    return (
      FACE_MODES.find((item) => item.id === mode) ?? FACE_MODES[0]
    );
  }
  return OBJECT_MODES.find((item) => item.id === mode) ?? OBJECT_MODES[0];
}

export function modeEventText(
  kind: DetectionKind,
  mode: ActiveMode,
): string {
  if (kind === "face") {
    switch (mode) {
      case "blur":
        return "Face Blur enabled";
      case "pixelate":
        return "Face Pixelate enabled";
      case "count":
        return "Face Count enabled";
      default:
        return "Face Detection enabled";
    }
  }

  switch (mode) {
    case "blur":
      return "Person Blur enabled";
    case "pixelate":
      return "Person Pixelate enabled";
    case "empty":
      return "Person Empty enabled";
    default:
      return "Object Detection enabled";
  }
}
