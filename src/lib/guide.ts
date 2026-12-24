/**
 * Proprietary and confidential — © 2026 JEZT Technologies.
 * Do not copy, modify or redistribute without permission.
 */

import type { FeatureId } from "./features";

export interface FeatureGuide {
  /** Short, action-oriented headline for the feature guide panel. */
  headline: string;
  /** What this page demonstrates and how to use it. */
  description: string;
}

/** Dynamic feature guide shown above the dashboard for the active capability. */
export const FEATURE_GUIDES: Record<FeatureId, FeatureGuide> = {
  live: {
    headline: "Raw live feed with camera readout",
    description:
      "Your unmodified webcam stream — no boxes, labels or processing — with the actual resolution read straight from the camera and grouped as Low, Mid or Max. Use it to check framing, lighting and camera quality before picking a capability on the left.",
  },
  health: {
    headline: "Watch the camera itself",
    description:
      "Camera Health learns a baseline of the view, then warns you inside the feed if the lens is covered, blocked or the camera has moved. Use Reset baseline after you reposition the camera.",
  },
  object: {
    headline: "Find objects in view",
    description:
      "Draws a box, class name and stable track ID on every enabled object — people, laptops, cups and more. Switch between Detect, Blur, Pixelate and Empty above the feed, and choose which classes to watch in the Classes card.",
  },
  face: {
    headline: "Find faces in view",
    description:
      "Detects faces, maps six red landmark dots and gives every face a stable track ID — detection only. Use Blur, Pixelate or Count to change how faces are shown on the feed.",
  },
  facerec: {
    headline: "Recognise people on camera",
    description:
      "Register people with a clear photo or capture a face from the feed in the People card. Matching faces show the person's name and accuracy on the live feed, and the People card shows who is in frame.",
  },
  blacklist: {
    headline: "Blacklist watch",
    description:
      "Upload a photo of someone to watch for. When that person appears in the live feed, a red alert with their uploaded photo, name and accuracy appears on the left of the feed.",
  },
  roi: {
    headline: "Detect inside regions",
    description:
      "Focus detection on the areas you care about. Pick Object or Face detection, drag rectangles on the feed, and only detections whose centre falls inside a region are kept. Manage or remove regions in the Regions card.",
  },
  heatmap: {
    headline: "See where people linger",
    description:
      "Every tracked person adds heat at their position. Staying in one spot builds a bright hotspot; moving leaves a fading trail. People only — no boxes or labels. Use Reset heat to start fresh.",
  },
  seat: {
    headline: "Seat occupancy alerts",
    description:
      "Drag seats on the feed, then set the rule in the Seats card: alert when a seat stays empty for the set time, or when the same track ID stays seated for that long. A live counter sits above each seated person.",
  },
  waiting: {
    headline: "Time every person waiting",
    description:
      "Heads are detected and tracked so each person gets a live counter above their head. The People waiting card shows a snapshot, ID, counter and waiting time for everyone in frame.",
  },
  headcount: {
    headline: "Count heads in view",
    description:
      "Every detected head gets a stable ID and a live timer above it. The Heads in frame card lists each head as a photo with ID, time in frame and counter.",
  },
  deepsort: {
    headline: "Capture faces and search by photo",
    description:
      "Faces are captured continuously as photos with embeddings and shown in the Captured faces card on the right. Upload a photo in the panel below to search them — matches appear as photos at the bottom, newest first, with time, ID and accuracy.",
  },
  attendance: {
    headline: "Track who is in the premises",
    description:
      "Add several people photos at once, then Attendance logs automatic check-ins and check-outs from the live feed. Each person shows their photo, first seen, last seen, time inside and a presence percentage chart.",
  },
  crowd: {
    headline: "Spot crowds before they build",
    description:
      "Heads are detected and counted in every frame. Set the crowd limit in the Crowd card — the feed raises a red alert as soon as more people than the limit are in frame. Once more than two people are in view, a live heat map highlights the spots where heads cluster.",
  },
  missing: {
    headline: "Watch a marked object disappear",
    description:
      "Keep the camera steady first, then drag a box around the object you want to watch — its edges are outlined on the feed while it is watched. Leave the box clear: the moment the object is removed from the marked box, a red Missing Object alert fires. Re-mark the object if you move the camera.",
  },
  intrusion: {
    headline: "Watch areas for intruders",
    description:
      "Click multiple points on the feed to outline an area, then choose Finish area. As soon as a detected person steps inside, the area turns red with an intrusion alert showing the person's track ID.",
  },
  staff: {
    headline: "Staff missing alerts",
    description:
      "Outline the designated area with multiple points and set the alert time in the Designated area card. While someone is inside it shows Staff present; if nobody is detected inside for that long, a staff missing alert fires.",
  },
};
