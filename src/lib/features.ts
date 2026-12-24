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
  | "attendance";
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
  | "timer"
  | "armchair"
  | "walk"
  | "usersThree"
  | "shield"
  | "package"
  | "visitors"
  | "waveform"
  | "usersFour"
  | "userMinus"
  | "calendar"
  | "path"
  | "prohibit"
  | "hardHat";

export interface PlannedFeature {
  name: string;
  icon: PlannedIcon;
}

/** Capabilities shown in the rail for the next phases. They stay disabled for now. */
export const PLANNED_FEATURES: readonly PlannedFeature[] = [
  { name: "Loitering", icon: "walk" },
  { name: "Multiple Person", icon: "usersThree" },
  { name: "Missing Object", icon: "package" },
  { name: "Visitor Count", icon: "visitors" },
  { name: "Helmet & Mask", icon: "hardHat" },
] as const;

export function getFeature(id: FeatureId): FeatureMeta {
  return FEATURES.find((feature) => feature.id === id) ?? FEATURES[0];
}

export function modelIdForFeature(
  id: FeatureId,
  roiModel: RoiModel = "object",
): ModelId {
  if (id === "waiting" || id === "headcount") return "head";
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
  if (id === "live" || id === "health") return null;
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
