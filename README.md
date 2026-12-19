# JEZT AI — Vision Demo (WeDemo Live)

A client-facing live webcam demo for **JEZT Eye Pro**. The page opens on a light, dashboard-style console: a capability rail on the left, a live camera stage in the middle, and live detection, event, and model cards around it.

**Live site:** https://midhun884.github.io/wedemo-live/

## What works today

- **Live Feed** — starts the real webcam automatically and runs **Object Detection** on every frame with `EfficientDet-Lite0` (80 COCO classes: people, laptops, cups, chairs, vehicles, and more).
- **Face Detection** — switches the same webcam stream to `BlazeFace` and draws face boxes with six facial landmarks (eyes, nose, mouth, ears).
- **Live detections** — detection count, people/object split (or face and landmark count), and a confidence-mix bar.
- **Recent events** — a live log of what the camera detects, feature switches, and feed state changes.
- **People count / Face count** — the reference dashboard's occupancy card, adapted to the active feature.
- **Average confidence** — a gauge computed from the active model's real confidence scores.
- **Model & engine** — active models, measured inference latency, and on-device processing status.
- **On-device Engine card** — Pause / Resume feed, live local frame rate, and Collapse sidebar.
- **Search capabilities** — filters the left rail.
- **Camera settings** — mirror the webcam preview on or off.
- **Recent events popover** — the bell icon in the top bar.

The left rail also lists the remaining capabilities for later phases. They are visibly disabled under **Later** and are not wired to any models yet:

Person Waiting, Seat Occupancy, Loitering, Multiple Person, Intrusion, Missing Object, Visitor Count, Heat Maps, Head Count, Staff Missing from Designated Area, Attendance, DeepSORT Tracking, Blacklist, Helmet & Mask.

## Privacy

All inference runs in the browser through WebAssembly/WebGL. Video frames never leave the device and are never uploaded.

- The MediaPipe JavaScript runtime is bundled with the app.
- The WASM runtime is fetched from jsDelivr: `@mediapipe/tasks-vision@1.5.0`.
- Model weights are fetched from Google Cloud Storage (`efficientdet_lite0` and `blaze_face_short_range`).

Because the model weights come from a CDN, the first load needs an internet connection. If that request fails, the camera overlay shows a retry action.

## Camera requirements

- A webcam and camera permission.
- A secure context: `https://` or `http://localhost`.
- If permission is blocked, the camera card explains how to re-enable it and offers **Try camera again**.
- If the browser prompt is ignored or dismissed, a **Retry camera** action appears after four seconds.

Face Detection detects faces and landmarks; it does not identify who a person is.

## Tech stack

- Next.js 16.5.3 (App Router, static export)
- React 19.3
- TypeScript
- Tailwind CSS 4
- `@mediapipe/tasks-vision` 1.5.0
- `@phosphor-icons/react` for the line icon set

## Local development

```bash
npm install
npm run dev
```

Open http://localhost:3000. Other scripts:

```bash
npm run lint
npm run build   # writes the static site to out/
```

The production build is a fully static export, so `out/` can be hosted on any static host.

## Deployment

Every push to `main` runs `.github/workflows/deploy.yml`, builds the static export with the repository's GitHub Pages base path, and publishes it with GitHub Pages Actions. The workflow can also be run manually from the Actions tab.

The base path is injected at build time:

```ts
// next.config.ts
basePath: process.env.PAGES_BASE_PATH ?? "",
```

## Project layout

```text
src/
  app/
    globals.css          light theme tokens, sidebar shell, scrollbars
    layout.tsx           fonts, metadata, CDN preconnects
    page.tsx             renders the client demo shell
  components/
    JeztDemo.tsx         app shell, top bar, responsive sidebar drawer, popovers
    AppSidebar.tsx       logo, live capabilities, Later list, engine card
    CameraCard.tsx       live header, webcam view, state overlays, controls
    InsightCards.tsx     detections, events, count, confidence, model cards
  hooks/
    useVisionDemo.ts     camera lifecycle, MediaPipe models, detection loop, pause, events
  lib/
    detection.ts         canvas overlay drawing (boxes, labels, landmarks)
    features.ts          live and planned capability definitions
public/
  .nojekyll              keeps GitHub Pages from processing the export
```

The favicon in `src/app/icon.png` is derived from the supplied JEZT mark.

## Notes on the UI

- The layout follows the supplied light dashboard reference: white cards on a pale grey-green surface, a single green accent, line icons, and a 240px rail.
- The capability rail is a drawer below 1024px and a static rail above it.
- Typography: Sora for the wordmark, IBM Plex Sans for interface text, JetBrains Mono for timecode, latency, and event timestamps.
- Motion is kept to state changes, spinners while loading, and the reduced-motion fallback.
