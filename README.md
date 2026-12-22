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
- A compact HUD in the bottom-left of the feed shows the live `Score N / 100` while Camera Health is active.
- **Reset baseline** in the Camera health card captures the current frame as the new reference after you physically reposition a camera.

The Health score card shows a 0–100 score derived from the scene-change delta and turns amber or red during alerts. It works even if the CDN detection files are unavailable.

### Face Detection

A sub-menu at the top of the feed switches between four modes:

- **Detect** — draws a blue box, six red landmark dots (with no connecting lines), and a label on every face: `Face · ID 04` until that track is named, or `Meera · ID 04` once it has been linked to a registered person.
- **Blur** — blurs every detected face for privacy, with no boxes or labels.
- **Pixelate** — pixelates every detected face, with no boxes or labels.
- **Count** — draws a blue box on every face with its track ID as the box number; a named track shows the person's name instead.

#### Register a face from the feed

The **People** card sits in the right column, under Recent events, whenever Face Detection is active.

1. Choose **Register face from feed**. If another face mode is active the page switches to Detect so the boxes are visible.
2. Click the face you want in the live feed. A yellow hint above the feed says `Click a face in the feed to register`.
3. A small form appears in the People card with a cropped preview. Enter a name and choose **Save person** (up to 24 characters; saving the same name again updates that person's face).
4. From then on, face tracks are compared with registered people a few times per second. When the **same track ID matches the same person three times**, the whole track ID is bound to that name and every later box for that track shows the name instead of `Face`.

Details:

- Registering is done from the stream itself; the thumbnail and face signature are stored only in this browser (`localStorage`) and survive a reload. Remove a person with the `×` button in the People list.
- A face signature is built in code, with no extra model: the crop is squared and rotated upright using the eye line, sampled to 64×64, then reduced to a normalised 16×16 luminance map plus a coarse 4×4 colour layout. Matching uses cosine similarity with a 0.72 threshold.
- Recognition runs during Face Detection (Detect, Blur, Pixelate and Count) and with the Face option in ROI Detection. Unknown faces still get stable track IDs.
- Track IDs and name bindings restart when you switch section or mode, pause/resume, or clear regions. Registered people remain.
- Recognition events appear in Recent events as `Meera recognized · ID 04`; registration and removal log `Face registered: Meera` / `Person removed: Meera`.

### Seat Occupancy

A working section for monitoring marked places where people sit, with two rules in the **Seats** card under Recent events:

- **Empty** (default) — alerts when no person is detected in a marked seat for the set number of seconds. This covers "alert me if the seat is left unattended".
- **Occupied** — alerts when the **same track ID** stays in a marked seat for the set number of seconds. This is the reverse rule: alert as soon as a person is detected sitting there for that long.

How it works:

1. Open **Seat Occupancy**. **Done drawing** is on by default; drag on the feed to mark a seat (up to 6). Each seat is a dashed amber region labelled `Seat 1`, `Seat 2`, ….
2. Pick **Empty** or **Occupied** under **Alert when**, and type the number of **seconds** (1–600).
3. A person counts as sitting in a seat when their bounding-box **centre** is inside the marked region. Only people are tracked. The seat stays bound to the same track ID: overlapping passers-by cannot take over an occupied seat, and a brief 0.8 s detection dropout keeps the occupant and their timer instead of restarting it.
4. A live counter chip sits **above each seated person's box** (above their `Person · ID 01` label) and counts how long that track has been in the seat. When the alert fires, the chip turns red and reads `ALERT 10s`.
5. Alerts also switch the seat region, its label, the banner inside the feed (`Seat 1 occupied 10s` or `Seat 1 empty 10s`), the feed border, the sidebar dot, the **Seat occupancy** count card and the Recent events entry to red.
6. When a person returns to an empty seat (or a new track ID takes an occupied seat) the alert clears and logs `Seat 1 occupied — alert cleared` / `Seat 1 cleared`.

The **Seats** card lists every marked seat as `Empty · 0:05`, `Occupied · 0:12` or `Alert · empty 0:10` and has a remove button for each one. **Clear** above the feed removes all seats. Seat countdowns reset when the rule, the seconds value, the section, pause/resume, or the seats change.

### Person Waiting and Head Count

Both sections detect **heads** with the `tinylens/head-detector-small` int8 ONNX model (D-FINE nano, Apache-2.0), run locally with ONNX Runtime Web:

- The ONNX Runtime script and WASM files come from jsDelivr (`onnxruntime-web@1.31.1`), the model weights from Hugging Face (`tinylens/head-detector-small/onnx/model_quantized.onnx`).
- Each camera frame is squashed to 640×640 RGB and passed through the model. Boxes scoring 0.4 or higher are kept (up to 24), mapped back to video pixels and given to the same motion tracker for stable IDs.
- Heads are tracked even when bodies are hidden, so each detected head gets its own ID and label (`Head · ID 01`).

**Person Waiting**

- A live counter chip sits above every head (`0:07`, `1:05`, …), directly above its `Head · ID 01` label.
- The **People waiting** card in the right column lists every tracked head with a snapshot, `Head · ID 01`, the live counter and plain-language text such as `Waiting for 1 minute 5 seconds`.
- Snapshots are captured from the live frame when a head first appears (upper-body crop, mirrored to match the feed).
- A timer keeps running through brief detection dropouts (0.9 s) and pauses while the feed is paused; it restarts when the track leaves and a new one starts.
- Cards: **Waiting now** (count and longest wait), **Longest wait** (mm:ss), **Active mode** and **Processing** rows for head detection, latency, wait timers and snapshots.
- Events: `Head tracked · ID 01`, `Waiting ended · ID 01 after 0:42`.

**Head Count**

- Draws a green box and `Head · ID 01` label on every detected head, with the same live timer chip above each head.
- The **Heads in frame** card in the right column shows every detected head as a photo with its ID, time in frame (`In frame for 42 seconds`) and counter.
- Cards: **Head count** (total detected), **Heads in frame**, **Active mode** and **Processing** rows for head detection, IDs, timers and snapshots.
- Events: `Head tracked · ID 01`, `Head left · ID 01 after 0:42`.

### Dashboard cards

- **Live detections / Live stream / Camera health / Live heat map** — count and breakdown for detection sections, a stream summary for Live Feed, the current Normal / Covered / Moved state for Camera Health, or the number of people feeding the heat map.
- **Recent events** — a live log of detections, tracked IDs, face registration/recognition, ROI changes, heat resets, cover/movement alerts, feature switches, mode changes, and pause/resume actions.
- **Stream quality / Health score / People count / Face count / People in frame / Seat occupancy / Time rule / Waiting now / Longest wait / Head count / Heads in frame** — adapts to the active section. For Live Feed it shows the real camera resolution (for example `720p`); for Camera Health it shows a 0–100 health score; for Heat Map it counts people feeding the overlay; for Seat Occupancy it shows occupied / total seats and the seconds rule; for Person Waiting it shows the current wait count and longest wait; for Head Count it shows the head count and time in frame.
- **Active mode / Camera health** — describes the selected feed mode in plain language, or the camera-health state with a Reset baseline action. Heat Map also shows the ramp legend and a Reset heat action. Seat Occupancy describes the active seat rule.
- **Classes** (Object Detection), **Regions** (ROI Detection), **People** (Face Detection), **Seats** (Seat Occupancy), **People waiting** (Person Waiting) and **Heads in frame** (Head Count) — contextual cards in the right column under Recent events.
- **Processing** — local processing summary, measured latency, stable ID tracking row for object sections, and heuristic analysis row for Camera Health.
- **Local processing** — Pause / Resume feed, local frame rate, and Collapse sidebar.

### Other controls

- **Search capabilities** — filters the left rail.
- **Recent events bell** — opens the latest events.
- **Camera settings** — mirror the webcam preview on or off.
- **Mobile drawer** — the sidebar becomes a slide-out drawer below 1024px.

## Planned capabilities

The left rail lists the remaining capabilities under **Later**. They are visibly disabled and are not wired to detection yet:

Loitering, Multiple Person, Intrusion, Missing Object, Visitor Count, Heat Maps, Staff Missing from Designated Area, Attendance, DeepSORT Tracking, Blacklist, Helmet & Mask.

## Privacy

All inference runs in the browser through WebAssembly/WebGL. Video frames never leave the device and are never uploaded.

- The MediaPipe JavaScript runtime is bundled with the app.
- The WASM runtime is fetched from jsDelivr: `@mediapipe/tasks-vision@1.5.0`.
- Detection files are fetched from Google Cloud Storage.
- Head detection loads ONNX Runtime Web from jsDelivr (`onnxruntime-web@1.31.1`) and the quantized head-detector model from Hugging Face (`tinylens/head-detector-small`).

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
    AppSidebar.tsx       logo, Live Feed / Object / Face / ROI / Camera Health / Heat Map / Seat Occupancy, Later list, processing card
    CameraCard.tsx       live header, feed-mode tabs, ROI + seat toolbar, face-register click target, health / heat / seat HUDs
    InsightCards.tsx     detections, events, classes, regions, people, seats, counts, health, heat, active mode, processing
  hooks/
    useVisionDemo.ts     camera, detection, classes, modes, ROI, seat occupancy, tracking, face registration/recognition, health, heat
  lib/
    detection.ts         canvas overlays, count boxes, blur / pixelate / empty, ROI, seat zones, person timer chips, named face labels
    tracker.ts           motion tracker (two-stage association, Hungarian assignment, miss buffer)
    faceSignature.ts     upright 64x64 face crop, luminance + colour descriptor and cosine similarity
    headDetector.ts      ONNX Runtime Web + tinylens head detector (640x640 input, 300 queries, score filter)
    waiting.ts           wait clock and language formatting, person/head snapshot capture
    health.ts            edge count, brightness, scene delta and cover/move heuristics
    heatmap.ts           96x64 person-centroid heat grid, dwell accumulation, cooling and thermal overlay
    seat.ts              seat rule types and seconds formatting
    features.ts          live features, sub-menu modes, ROI detection types, class list, planned capabilities
public/
  .nojekyll              keeps GitHub Pages from processing the export
```

The favicon in `src/app/icon.png` is derived from the supplied JEZT mark.

## Notes on the UI

- The layout follows the supplied light dashboard reference: white cards on a pale grey-green surface, a single green accent, line icons, and a 240px rail.
- A short **Live AI camera demo** panel above the dashboard explains what the page does and how to use it: allow camera access, pick a capability on the left, use the mode tabs above the feed, draw regions or seats on the feed, and open Camera Health for cover or movement alerts.
- The capability rail is a drawer below 1024px and a static rail above it.
- Typography: Sora for the wordmark, IBM Plex Sans for interface text, JetBrains Mono for timecode and event timestamps.
- Confidence percentages are intentionally not shown anywhere in the interface.
- Object overlays use green boxes and labels; Face overlays use blue boxes and labels with red landmark dots.
