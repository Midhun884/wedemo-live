# JEZT AI — Vision Demo (WeDemo Live)

A client-facing live webcam demo for **JEZT Eye Pro**. The page opens on a light, dashboard-style console: a capability rail on the left, a camera stage in the middle, and live detection, event, and processing cards around it.

**Live site:** https://midhun884.github.io/wedemo-live/

## What works today

### Live Feed

- Starts the real webcam automatically.
- Shows the **raw live stream with no detection, no boxes, and no overlays**.
- The right-hand card becomes a live stream summary; the bottom cards show stream quality, the active pass-through mode, and an idle processing summary.

### Object Detection

A sub-menu at the top of the feed switches between four modes:

- **Detect** — draws a box on every enabled object class with its class name and a stable track ID (for example `Person · ID 01`, `Laptop · ID 05`). No confidence percentages are shown.
- **Blur** — blurs detected people in the live feed, with no boxes or labels.
- **Pixelate** — pixelates detected people in the live feed, with no boxes or labels.
- **Empty** — fills detected people with nearby background so they drop out of the feed, with no boxes or labels.

In Object Detection, the **Classes** card sits in the right column, under Recent events. It lets you enable or disable the classes used in Detect mode:

Person, Laptop, Cell phone, Cup, Bottle, Chair, Backpack, Book, Potted plant, TV, Keyboard, Mouse.

Blur, Pixelate, and Empty always target detected **people**, regardless of the class filter. In Object Detection the camera view uses a 4:3 frame so the feed and the taller right column stay balanced.

#### Stable ID tracking

Object IDs come from a small motion tracker written in `src/lib/tracker.ts`. It runs entirely in code on the detection output, with no extra model:

- constant-velocity motion prediction (an alpha-beta / steady-state Kalman-style update)
- class-aware matching, so an ID never jumps from one class to another
- two-stage association: confident detections first, lower-confidence detections second to keep tracks through partial occlusion
- a cost built from IoU, centre distance and size similarity, solved with Hungarian linear assignment
- a 0.7 s miss buffer so brief dropouts keep the same ID

New tracks create events such as `Person tracked · ID 01` in Recent events. Toggling a class keeps IDs for the classes that remain enabled. Switching section, changing mode, clearing all ROIs, or resuming from pause resets the tracker IDs for a clean run.

### ROI Detection

A working section for region-limited detection:

1. Pick **Object Detection** or **Face Detection** in the toolbar above the feed.
2. **Draw region** is on by default. Drag on the feed to draw one ROI, then drag again for more (up to 8). A dashed accent box with `ROI 1`, `ROI 2`, … marks each region.
3. Only detections whose bounding-box **centre** falls inside a drawn region are kept. Everything outside the ROIs is dropped before overlays, counts and events.
4. The **Regions** card under Recent events lists each region with its size and a remove button, and the toolbar has **Clear** for all regions.

- With the **Object Detection** option, enabled classes from Object Detection are tracked inside regions with class name and ID (green boxes, green dashed ROIs).
- With the **Face Detection** option, faces inside regions get blue boxes, six red landmark dots and a `Face` label (blue boxes, blue dashed ROIs).
- With no regions, detection output is empty until a region is drawn. Drawing can be paused with **Done drawing** and resumed with **Draw region**.

### Camera Health

A lightweight tamper check for the camera itself, using an 80×45 luminance analysis grid sampled four times per second. No detection or extra files are needed:

- **Edge count** — gradient magnitude above a threshold (Sobel-style neighbour difference).
- **Scene delta** — how much the edge structure stopped overlapping the baseline, blended with mean pixel difference.
- **Covered** — edge count collapses below 22% of baseline (or a minimum floor), or the frame goes nearly black, nearly white, or flat. The feed shows a red **Camera covered — view blocked** banner, the health card flips to red, the sidebar row shows a red dot, and a red event is logged.
- **Moved** — while the frame still has detail, edges and pixel field no longer match the baseline, which indicates the camera was bumped, turned or repositioned. The feed shows **Camera moved — scene changed** and a red event is logged.
- Alerts require three consecutive samples (about 0.75 s) and clear after two normal samples (about 0.5 s), which filters single-frame noise.
- The health state is always drawn **inside the camera feed**: a green `Camera normal` badge, an amber `Calibrating camera…` badge, or a red `Camera covered — view blocked` / `Camera moved — scene changed` banner. Alert states also tint and frame the whole feed in red.
- A compact HUD in the bottom-left of the feed shows `Edges current / baseline · Scene Δ · brightness` while Camera Health is active.
- **Reset baseline** in the Camera health card captures the current frame as the new reference after you physically reposition a camera.

The Edge count card shows the live edge count against baseline, brightness and the current status. It works even if the CDN detection files are unavailable.

### Face Detection

A sub-menu at the top of the feed switches between four modes:

- **Detect** — draws a blue box, six red landmark dots (with no connecting lines), and a blue `Face` label on every face.
- **Blur** — blurs every detected face for privacy, with no boxes or labels.
- **Pixelate** — pixelates every detected face, with no boxes or labels.
- **Count** — draws a blue box on every detected face with a running number (`1`, `2`, `3`…) on each box, ordered left to right.

### Dashboard cards

- **Live detections / Live stream / Camera health** — count and breakdown for detection sections, a stream summary for Live Feed, or the current Normal / Covered / Moved state for Camera Health.
- **Recent events** — a live log of detections, tracked IDs, ROI changes, cover/movement alerts, feature switches, mode changes, and pause/resume actions.
- **Stream quality / Edge count / People count / Face count** — adapts to the active section. For Live Feed it shows the real camera resolution (for example `720p`); for Camera Health it shows the live edge count against baseline.
- **Active mode / Camera health** — describes the selected feed mode in plain language, or the camera-health state with a Reset baseline action.
- **Classes** (Object Detection) and **Regions** (ROI Detection) — contextual cards in the right column under Recent events.
- **Processing** — local processing summary, measured latency, stable ID tracking row for object sections, and heuristic analysis row for Camera Health.
- **Local processing** — Pause / Resume feed, local frame rate, and Collapse sidebar.

### Other controls

- **Search capabilities** — filters the left rail.
- **Recent events bell** — opens the latest events.
- **Camera settings** — mirror the webcam preview on or off.
- **Mobile drawer** — the sidebar becomes a slide-out drawer below 1024px.

## Planned capabilities

The left rail lists the remaining capabilities under **Later**. They are visibly disabled and are not wired to detection yet:

Person Waiting, Seat Occupancy, Loitering, Multiple Person, Intrusion, Missing Object, Visitor Count, Heat Maps, Head Count, Staff Missing from Designated Area, Attendance, DeepSORT Tracking, Blacklist, Helmet & Mask.

## Privacy

All inference runs in the browser through WebAssembly/WebGL. Video frames never leave the device and are never uploaded.

- The MediaPipe JavaScript runtime is bundled with the app.
- The WASM runtime is fetched from jsDelivr: `@mediapipe/tasks-vision@1.5.0`.
- Detection files are fetched from Google Cloud Storage.

Because those files come from a CDN, the first detection load needs an internet connection. If that request fails, the camera overlay shows a retry action. Live Feed and Camera Health do not require those files once the page itself has loaded.

## Camera requirements

- A webcam and camera permission.
- A secure context: `https://` or `http://localhost`.
- If permission is blocked, the camera card explains how to re-enable it and offers **Try camera again**.
- If the browser prompt is ignored or dismissed, a **Retry camera** action appears after four seconds.

Face Detection detects faces and landmarks; it does not identify who a person is. Blur, Pixelate, and Empty are live visual previews. Empty fills a person region with nearby background and is a demo approximation, not generative inpainting.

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
    AppSidebar.tsx       logo, Live Feed / Object / Face / ROI / Camera Health, Later list, processing card
    CameraCard.tsx       live header, feed-mode tabs, ROI toolbar + pointer drawing, health alert banner
    InsightCards.tsx     detections, events, classes, regions, counts, health, active mode, processing card
  hooks/
    useVisionDemo.ts     camera lifecycle, detection, class filter, modes, ROI filtering, tracker, health loop
  lib/
    detection.ts         canvas overlays, numbered count boxes, blur / pixelate / empty, ROI + ID labels
    tracker.ts           motion tracker (two-stage association, Hungarian assignment, miss buffer)
    health.ts            edge count, brightness, scene delta and cover/move heuristics
    features.ts          live features, sub-menu modes, ROI detection types, class list, planned capabilities
public/
  .nojekyll              keeps GitHub Pages from processing the export
```

The favicon in `src/app/icon.png` is derived from the supplied JEZT mark.

## Notes on the UI

- The layout follows the supplied light dashboard reference: white cards on a pale grey-green surface, a single green accent, line icons, and a 240px rail.
- A short **Live AI camera demo** panel above the dashboard explains what the page does and how to use it: allow camera access, pick a capability on the left, use the mode tabs above the feed, draw regions for ROI Detection, and open Camera Health for cover or movement alerts.
- The capability rail is a drawer below 1024px and a static rail above it.
- Typography: Sora for the wordmark, IBM Plex Sans for interface text, JetBrains Mono for timecode and event timestamps.
- Confidence percentages are intentionally not shown anywhere in the interface.
- Object overlays use green boxes and labels; Face overlays use blue boxes and labels with red landmark dots.
