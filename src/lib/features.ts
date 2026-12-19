export type FeatureId = "live" | "face";
export type DetectionKind = "object" | "face";

export interface FeatureMeta {
  id: FeatureId;
  /** Label shown in the navigation rail. */
  name: string;
  /** Capability shown while the feature is running. */
  detectionLabel: string;
  engine: string;
  emptyHint: string;
}

export const FEATURES: readonly FeatureMeta[] = [
  {
    id: "live",
    name: "Live Feed",
    detectionLabel: "Object Detection",
    engine: "EfficientDet-Lite0",
    emptyHint: "Point the webcam at people or everyday objects",
  },
  {
    id: "face",
    name: "Face Detection",
    detectionLabel: "Face Detection",
    engine: "BlazeFace",
    emptyHint: "Ask someone to look toward the camera",
  },
] as const;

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
  { name: "Person Waiting", icon: "timer" },
  { name: "Seat Occupancy", icon: "armchair" },
  { name: "Loitering", icon: "walk" },
  { name: "Multiple Person", icon: "usersThree" },
  { name: "Intrusion", icon: "shield" },
  { name: "Missing Object", icon: "package" },
  { name: "Visitor Count", icon: "visitors" },
  { name: "Heat Maps", icon: "waveform" },
  { name: "Head Count", icon: "usersFour" },
  { name: "Staff Missing from Designated Area", icon: "userMinus" },
  { name: "Attendance", icon: "calendar" },
  { name: "DeepSORT Tracking", icon: "path" },
  { name: "Blacklist", icon: "prohibit" },
  { name: "Helmet & Mask", icon: "hardHat" },
] as const;

export function getFeature(id: FeatureId): FeatureMeta {
  return FEATURES.find((feature) => feature.id === id) ?? FEATURES[0];
}

export function kindForFeature(id: FeatureId): DetectionKind {
  return id === "face" ? "face" : "object";
}
