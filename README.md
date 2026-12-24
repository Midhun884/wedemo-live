# JEZT.IN — Vision Demo (WeDemo Live)

> **Proprietary and confidential** — © 2026 JEZT Technologies. This UI, source code, models and brand assets are private property; do not copy, modify or redistribute without permission.

A client-facing live webcam demo for **JEZT Eye Pro**. The page opens on a light, dashboard-style console: a capability rail on the left, a camera stage in the middle, and live detection, event, and processing cards around it.

**Live site:** https://midhun884.github.io/wedemo-live/

## What works today

### Live Feed

- Starts the real webcam automatically (requests up to 1920×1080; the camera delivers its best available mode).
- Shows the **raw live stream with no detection, no boxes, and no overlays**.
- **Resolution readout direct from the camera:** the actual stream width × height is read from the live video and grouped into three tiers — **Low** (under 640×480), **Mid** (640×480 up to 1600×900, e.g. 1280×720) and **Max** (1600×900 and above, e.g. 1920×1080).
  - An in-feed glass HUD at the bottom-left of the live feed shows `Direct from camera`, the stream resolution (`1280 × 720`), a **Low / Mid / Max** tier badge, a three-step tier meter, aspect ratio, megapixels and — when the browser exposes it — the camera's reported maximum resolution (`track.getCapabilities()`, e.g. `camera max 1920 × 1080`).
  - The dark **Live stream** card shows the tier and resolution (`Mid / 1280 × 720`) with the tier meter and `Raw webcam feed, no detections · 16:9 · 0.9 MP`.
  - The **Stream quality** card shows the stream height (`720p`) and a three-segment **Low / Mid / Max** tier scale with the active tier highlighted.
- The bottom cards show stream quality, the active pass-through mode, and an idle processing summary.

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

Detection only — no names or recognition run here. A sub-menu at the top of the feed switches between four modes:

- **Detect** — draws a blue box, six red landmark dots (with no connecting lines), and a label with a stable track ID on every face (`Face · ID 04`).
- **Blur** — blurs every detected face for privacy, with no boxes or labels.
- **Pixelate** — pixelates every detected face, with no boxes or labels.
- **Count** — draws a blue box on every face with its track ID as the box number.
- ROI Detection with the Face option is also detection-only.

### Face Recognition

A separate section for recognising known people on the live feed. It uses **face-api.js** (`@vladmandic/face-api@1.7.15`): Tiny Face Detector, 68-point landmarks and the 128-D face recognition descriptor, loaded from jsDelivr and run locally. Live boxes, landmarks and tracking come from the same face detector used by Face Detection.

The **People** card sits in the right column under Recent events whenever Face Recognition is active:

1. **Upload photo** — choose a clear JPG/PNG/WebP of one person. The photo is re-framed on a padded square canvas and checked at a few scales/input sizes so tight crops are still detected. With a face found, a preview and name field appear; enter a name and choose **Save person** (up to 24 characters; saving the same name updates that person). If no face is found, the card explains that and nothing is saved.
2. **Register face from feed** — alternatively choose the button, then click a face in the live feed to capture its photo + descriptor.
3. Live faces are compared with registered people about every 220 ms. When the **same track ID matches the same person three times** (Euclidean descriptor distance ≤ 0.55), the track is named and its box reads `Meera · 89%`; unknown faces keep `Face · ID 04`. The People list shows the photo, name and `In frame · 89% accuracy` while that person is on camera, or `Not in frame`.
4. Accuracy = `round((1 − distance / (2 × 0.55)) × 100)`: an identical face is 100%, the match threshold sits at 50%.
5. Cards: **Recognized people** (number matched / faces in frame and names with accuracy), **Faces in frame**, **Active mode** and **Processing** rows for face detection and face-api.js face matching. Events: `Meera recognized · 89% · ID 04`, `Face registered: Meera`, `Face updated: Meera`, `Person removed: Meera`.

Details:

- People, photos and descriptors are stored only in this browser (`localStorage`, key `jezt-registered-people-v2`) and survive a reload. Remove a person with `×`.
- Recognition runs in Face Recognition, Blacklist and DeepSORT Tracking. Face Detection and ROI face detection stay detection-only.
- Track bindings restart when you switch section or mode, or pause/resume. Registered people remain.

### Blacklist

A working watchlist built on the same face recognition pipeline:

1. Open **Blacklist** and use **Upload photo to blacklist** (or **Pick face from feed**) in the **Blacklist** card under Recent events. Name the person and choose **Save person**.
2. Live faces are matched against blacklisted descriptors with the same three-match rule and 0.55 threshold.
3. When a blacklisted person is detected, the feed turns red-tinted and a red alert panel appears on the **left of the feed** with the uploaded photo, `Blacklisted person detected`, the person's name and accuracy. The blacklisted face box and label also turn red.
4. The **Blacklist** card row shows `Detected · 89% accuracy`, the sidebar Blacklist item gets a red dot, the **Blacklist watch** card counts matches (`1 / 3 in frame`), and a red event `Blacklisted person detected · Meera · 89%` is logged. The alert clears when the person leaves the frame.
5. Blacklisted people persist in this browser (`jezt-blacklist-v1`); remove one with `×` in the card.

### DeepSORT Tracking (continuous capture + photo search)

A working section for capturing faces over time and finding a person in the captured gallery:

- Every tracked face is captured as a 128 px photo with its face-api.js embedding every ~3 seconds while it stays in frame (immediately on first sight), up to 48 captures per session. Nothing is written to disk.
- The **Captured faces** card in the right column shows every capture as a photo grid, newest first, with `ID 02` and the capture time. **Clear** empties the gallery.
- **Find a face in captured photos** sits at the bottom of the page. Upload a photo of a person; its face embedding is compared with every captured face (threshold 0.55) and **matches are shown as photos at the bottom**, ordered by time (newest first), each with ID, accuracy and capture time. New captures are checked automatically while a search photo is active. **Clear search** resets the search.
- Cards: **Live tracked faces**, **Captures stored**, **Active mode** and **Processing** rows for face detection, continuous capture and photo search.

### Attendance

A working attendance register built on face recognition, listed under **Face Recognition** in the rail:

1. Open **Attendance** and choose **Add people photos**. Select **multiple photos at once**; each photo is scanned for a face, cropped to a thumbnail and registered under the file name (e.g. `Meera.jpg` → `Meera`). Files without a face are listed in an inline error. People are shared with Face Recognition and persist in this browser.
2. Live faces are matched against the roster. The first time a person is bound to a track, Attendance logs **checked in**; when that person stays out of frame for more than 2.5 s, Attendance logs **checked out**. Re-entering starts a new session.
3. The **Attendance** card under Recent events lists each person with their **photo**, `IN` / `OUT` badge, **`First seen HH:MM:SS · Last seen HH:MM:SS`**, `Inside 1m 05s · 94% presence` and a remove button. **Reset** clears all first seen / last seen / durations for the session.
4. The **Attendance chart** card shows a gradient **ring** with the average presence percentage, `X of Y inside now`, and a **bar chart per person** with their presence percentage and duration inside — green bars when currently inside, purple when out. Presence % = time inside ÷ time since that person was first seen, based on the automatic in/out sessions.
5. Cards: **Currently inside** (dark top-right tile: inside count / roster, names checked in), **Average presence** (big % and bar), **Active mode** and **Processing** rows for face detection and check-in / check-out tracking.

Details:

- Check-ins, check-outs and removals log events: `Checked in: Meera · 14:12:03 · 89%`, `Checked out: Meera · 14:12:45 · 42s`, `Added to attendance: Meera`, `Attendance reset`.
- Leaving the Attendance page or pausing the feed closes open sessions, so time spent elsewhere is not counted as time inside. First seen, last seen, total duration and percentages are kept in memory for the session and continue when you return.
- Profile photos (not only front-facing ones) work too; people detected in the feed get `Name · accuracy%` labels on the live camera feed.

### Intrusion

A working polygon-zone intrusion detector:

1. Open **Intrusion**. Click on the feed to place points around an area — as many as needed (3 to 12; up to 4 areas). A rubber-band line follows the pointer.
2. Use **Undo point** to remove the last point, **Finish area** to close the polygon (needs at least 3 points), **Cancel** / **Mark area** to pause or resume placing points, and **Clear areas** in the **Intrusion areas** card to remove everything.
3. Each tracked person is checked each frame: when their box **centre** falls inside a polygon, the area turns red (`Intrusion · Area 1`), the intruder's box and label turn red, a red banner reads `Intrusion detected · Person · ID 02 · Area 1`, the sidebar item gets a red dot, the **Intrusion alerts** and **Monitored areas** cards update, and a red event is logged.
4. Alerts stay while someone is inside and clear (event `Intrusion cleared · Area 1`) after a short 0.6 s grace once the area is empty. The **Intrusion areas** card lists each area with point count or `Intrusion · 1 person` and a remove button.

### Staff Missing

A working designated-area presence check:

1. Open **Staff Missing**. Click points on the feed to outline the designated area and choose **Finish area** (marking a new area replaces the previous one; **Clear area** removes it).
2. Set **Alert after** seconds (1–600, default 10) in the **Designated area** card.
3. If any tracked person's box centre is inside the area, the area turns green (`Staff present`), the card shows `Staff present` and the number of people inside, and the last person seen is captured as a photo with `Last seen · Person · ID 02 … At 14:12:03`.
4. When nobody is detected inside for the set number of seconds, the area turns red (`Staff missing`), a red banner reads `Staff missing from designated area · 10s`, the sidebar gets a red dot, the **Staff coverage** card shows `Missing`, **Time without staff** fills to the threshold, and a red event `Staff missing from designated area for 10s` is logged. Someone entering the area clears the alert (`Staff present — missing alert cleared`).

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

**Crowd Detection**

Crowd Detection uses the same ONNX head detector and tracker:

- Every tracked head gets a green box and `Head · ID 01` label; the live count is the number of heads currently in frame.
- **Crowd limit:** set in the **Crowd limit** card with − / +, a number input (1–50) or preset pills `3`, `5`, `10`, `20`. Default is **3**, so the alert fires as soon as more than 3 people are in frame. Changing the limit immediately re-evaluates the alert.
- **Crowd alert:** when `count > limit`, the feed turns red-tinted, a red banner reads `Crowd alert · N people in frame · Limit L`, the sidebar item gets a red dot, the **Crowd now** and **Crowd level** cards turn red, and a red event `Crowd alert · N people in frame · Limit L` is logged. When the count falls back within the limit, `Crowd cleared · N in frame` is logged.
- **Crowd heat map:** the heat map only starts showing when **more than 2 people** are in frame (`CROWD_HEAT_MIN_PEOPLE = 2`); at 0–2 people the grid is cleared and the feed shows `Heat map on above 2 people` instead. When active, the crowd density grid is rebuilt from the current head positions on every head result and painted over the feed under the boxes — a single head shows as an orange spot, overlapping heads build through red to white, so clusters where many people gather stand out. A `Few → Many people · Heat map` legend sits bottom-left on the feed and the ramp (with the current on/off state) is repeated in the **Crowd limit** card.
- Cards: **Crowd now** (count / limit), **Crowd limit** (controls, status, legend), **Crowd level** (count vs limit bar), **Active mode** and **Processing** rows for head detection, crowd limit and heat map.

### Missing Object

A model-free object watch built on template matching, listed under **Detections**:

1. Keep the camera **stable** before marking — the feed and the **Missing object** card instruct you: `Keep the camera stable · Drag a box around the object to watch`. Do not bump, move or re-aim the camera.
2. Drag a box around the object on the feed (drag mode is on by default). On release the box is captured as a reference patch (32×32 zero-mean luminance) plus a small reference photo. Boxes that are too small are rejected; marking again replaces the previous object. Use **Done drawing** / **Re-mark object** and **Clear** above the feed, or **Clear** in the card.
3. While watching, the marked box is drawn green (`Watching object`) and compared with its reference about six times a second. The patch difference is mostly structural, so lighting changes alone do not trigger the alert. A reference **edge map** captured from the marked box (Sobel gradient, strongest ~18% of edges, 64×64) is outlined inside the box on the feed in light green with a soft dark glow, so the edges of the marked object are visible as they are watched; the outline hides when the alert fires.
4. The moment the object is removed from the marked box (difference above 0.12 sustained for 0.55 s), the box turns red (`Object missing`), the feed turns red-tinted with `Object missing · Removed from the marked box`, the sidebar item gets a red dot, the **Object watch**, **Object match** and **Missing object** cards show the alert, and a red event `Object missing · Marked object removed from view` is logged.
5. When the object returns (difference back under 0.075), the alert clears with `Object back in place · Marked object detected again`.
6. Cards: **Object watch**, **Object match** (match % and bar), **Missing object** (stable-camera instructions, reference photo, clear button), **Active mode** and **Processing** rows for template matching. If you move the camera, clear and mark the object again so the reference stays accurate.

### Dashboard cards

- **Live detections / Live stream / Camera health / Live heat map** — count and breakdown for detection sections, a stream summary for Live Feed, the current Normal / Covered / Moved state for Camera Health, or the number of people feeding the heat map.
- **Recent events** — a live log of detections, tracked IDs, face registration/recognition, ROI changes, heat resets, cover/movement alerts, feature switches, mode changes, and pause/resume actions.
- **Stream quality / Health score / People count / Face count / Recognized people / People in frame / Seat occupancy / Time rule / Waiting now / Longest wait / Head count / Heads in frame / Blacklist watch / Faces in frame / Live tracked faces / Captures stored / Photo match results / Currently inside / Average presence / Intrusion alerts / Monitored areas / Staff coverage / Time without staff** — adapts to the active section. Attendance shows the number of people currently inside out of the roster and the average presence percentage. Face Recognition shows the number of recognized people out of the faces in frame, plus names and accuracy. For Live Feed it shows the real camera resolution (for example `720p`); for Camera Health it shows a 0–100 health score; for Seat Occupancy it shows occupied / total seats and the seconds rule; for Person Waiting / Head Count it shows wait timers, snapshots and counts; for Blacklist it counts blacklisted matches and faces in frame; for DeepSORT Tracking it shows tracked faces, stored captures and matches for an uploaded photo; for Intrusion it shows active intruders and marked areas; for Staff Missing it shows coverage state and time without staff; for Crowd Detection it shows the count against the limit with a three-way alert bar; for Missing Object it shows the live match percentage of the marked box.
- **Active mode / Camera health** — describes the selected feed mode in plain language, or the camera-health state with a Reset baseline action. Heat Map also shows the ramp legend and a Reset heat action. Seat Occupancy describes the active seat rule.
- **Classes** (Object Detection), **Regions** (ROI Detection), **People** (Face Recognition), **Blacklist**, **Captured faces** (DeepSORT Tracking), **Attendance** and **Attendance chart** (Attendance), **Seats** (Seat Occupancy), **People waiting** (Person Waiting), **Heads in frame** (Head Count), **Crowd limit** (Crowd Detection), **Missing object** (Missing Object), **Intrusion areas** (Intrusion) and **Designated area** (Staff Missing) — contextual cards in the right column under Recent events, with photos for people, blacklist entries, captured faces and attendance rows/charts.
- **Processing** — local processing summary, measured latency, stable ID tracking row for object sections, head detection rows for Person Waiting / Head Count / Crowd Detection, face matching rows for Blacklist, capture/search rows for DeepSORT Tracking, area checks for Intrusion / Staff Missing, template matching for Missing Object, and heuristic analysis rows for Camera Health / Missing Object.
- **Local processing** — Pause / Resume feed, local frame rate, and Collapse sidebar.

### Other controls

- **Search capabilities** — filters the left rail.
- **Recent events bell** — opens the latest events.
- **Camera settings** — mirror the webcam preview on or off.
- **Mobile drawer** — the sidebar becomes a slide-out drawer below 1024px.

## Planned capabilities

The left rail lists the remaining capabilities under **Later** (with a live count badge). They are visibly disabled and are not wired to detection yet. The list mirrors the full **JEZT Eye Pro v2** feature catalogue at `https://jezt.in/products/jezt-eye-pro-v2` (34 AI-powered features plus the additional solutions and monitoring assistant), minus the ones already working in this demo (Live Feed, Person Waiting, Seat Occupancy, Crowd Detection / Multiple-Person, Missing Object, Intrusion, Staff Missing, Attendance, DeepSORT Tracking, Heat Map, Face Detection, Head Count, Camera Health). 33 capabilities remain under Later:

- **Queue & Service** — Queue Management, Interaction Detection, Visitor Waiting Detection
- **Security** — Unattended Object Detection, Overstay Detection, Unauthorised Person Detection & Tracking, Loitering Detection, Shoplifting Activity Detection, Visitor Management & Unknown-Person Alerts
- **People Analytics** — Total Visitor Count, Unique Visitor Detection, Repeated Visitor Detection, Gender Analytics
- **Workforce** — Designated Person Presence or Absence
- **Safety** — Helmet & Mask Detection
- **System Health** — Lights-Out Detection
- **Operations** — Box Counting
- **Education** — Teacher Idle Detection, Disorderly Classroom Detection, Teacher Seat-Absence Detection, Teacher Immobility Detection
- **Additional solutions** — Fast Movement, Falling / Sleeping Detection, Congestion Monitoring, Cash Transfer & Marked-Object Handling, Vehicle Tracking & Number Plate Recognition, Weighbridge AI Upgrade, Centralised Monitoring, Ticketing System & Incident Dashboard, Face Recognition & Historical Search, PPE — All Kinds, Disordered Environment
- **Assistant** — AI Monitoring Assistant

## Privacy

All inference runs in the browser through WebAssembly/WebGL. Video frames never leave the device and are never uploaded.

- The MediaPipe JavaScript runtime is bundled with the app.
- The WASM runtime is fetched from jsDelivr: `@mediapipe/tasks-vision@1.5.0`.
- Detection files are fetched from Google Cloud Storage.
- Head detection loads ONNX Runtime Web from jsDelivr (`onnxruntime-web@1.31.1`) and the quantized head-detector model from Hugging Face (`tinylens/head-detector-small`).
- Face recognition loads face-api.js and its Tiny Face Detector, 68-point landmark and face recognition models from jsDelivr (`@vladmandic/face-api@1.7.15`).
- Uploaded photos and captured frames are processed in the browser and never uploaded. Registered people, blacklisted people and their descriptors live in this browser's `localStorage`; DeepSORT captures live in memory for the session only.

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
- ONNX Runtime Web 1.31.1 (CDN script) + `tinylens/head-detector-small` int8 ONNX model
- face-api.js via `@vladmandic/face-api` 1.7.15 (CDN script + models)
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
    globals.css          glass design system: backdrop, glass shell/rail/cards, dark tiles, pill rules, sidebar shell, scrollbars
    layout.tsx           fonts, metadata, CDN preconnects
    page.tsx             renders the client demo shell
  components/
    JeztDemo.tsx         app shell, top bar, responsive sidebar drawer, popovers
    AppSidebar.tsx       animated logo, working capabilities, alert dots, Later list, processing card
    AnimatedJeztLogo.tsx inline vector logo with the looping wake-up intro animation (Web Animations API)
    CameraCard.tsx       live header, feed-mode tabs, ROI / seat / missing-object / polygon toolbars, face capture click, blacklist + alert HUDs, crowd + missing object HUDs
    InsightCards.tsx     detections, events, classes, regions, people, blacklist, captured faces, photo search, attendance + chart, seats, waiting, crowd limit, missing object, intrusion, staff, counts, active mode, processing
  hooks/
    useVisionDemo.ts     camera, detection, classes, modes, ROI, seats, tracking, face-api.js matching, capture gallery, polygons, timers, crowd limit + heat, missing object watch, health, heat
  lib/
    detection.ts         canvas overlays, count boxes, blur / pixelate / empty, ROI, polygon areas, seat zones, missing object box, person timer chips, face labels
    tracker.ts           motion tracker (two-stage association, Hungarian assignment, miss buffer)
    crowd.ts             crowd limit range, presets and alert text helpers
    missingObject.ts     object reference patch capture, display→source mapping, zero-mean luminance difference, match score, thumbnails
    faceRecognition.ts   face-api.js loader/session, padded multi-pass photo detection, 128-D descriptors, distance/accuracy, face thumbnails
    headDetector.ts      ONNX Runtime Web + tinylens head detector (640x640 input, 300 queries, score filter)
    waiting.ts           wait clock and language formatting, person/head snapshot capture
    polygon.ts           point-in-polygon test for Intrusion and Staff Missing areas
    health.ts            edge count, brightness, scene delta and cover/move heuristics
    heatmap.ts           96x64 person-centroid heat grid, dwell accumulation, cooling and thermal overlay
    seat.ts              seat rule types and seconds formatting
    features.ts          live features, feature groups, sub-menu modes, ROI detection types, class list, planned capabilities
    guide.ts             per-feature dynamic guide copy shown in the panel above the dashboard
    brand.ts             base-path aware URLs for the static JEZT Technologies logo assets
    jeztLogoSvg.ts       editable vector logo markup with IDs used by the animation
public/
  .nojekyll              keeps GitHub Pages from processing the export
  jezt-logo.png          full JEZT Technologies lockup (icon + JEZT + TECHNOLOGIES), transparent
  jezt-logo-compact.png  compact lockup (icon + JEZT) for the stream watermark and mobile bar
  jezt-icon.png          robot icon only
```

The favicon in `src/app/icon.png` is derived from the supplied JEZT mark.

## Notes on the UI

- The UI uses a **classy glass** design: a silver-grey gradient backdrop with soft blurred glass blobs, a floating frosted-glass app shell with 36px rounded corners, a floating frosted sidebar rail, translucent white glass cards (28–30px radii, inner highlights and soft shadows) and dark glossy tiles for the top-right status card and bottom-left metric card.
- Buttons, nav items, mode tabs, inputs and file-upload controls are fully rounded pills; the active nav item and active mode tab are solid black pills. Headings use Sora with light-weight large numbers, monochrome line icons, and status colours (green / amber / red) are kept only for live alerts and recognition states.
- The **JEZT Technologies** logo sits at the top-left of the sidebar as an **animated inline vector logo** (`src/components/AnimatedJeztLogo.tsx`, artwork in `src/lib/jeztLogoSvg.ts` from the supplied `jezt-logo.svg`). Its wake-up intro — robot badge fades in at centre, face outline draws, antenna powers on, eyes open, blink and glance, smile appears, robot slides into place, then J / E / Z / T reveal, the rule draws and TECHNOLOGIES appears letter by letter — now **loops continuously**: after the complete logo holds for ~3.3 s with two eye blinks, the intro replays (about 6.6 s per cycle). With `prefers-reduced-motion` the complete logo is shown statically.
- A compact static lockup sits in the mobile top bar. Inside the live feed, a **transparent JEZT watermark** (compact logo PNG, no background pill, soft white halo) is painted straight onto the feed canvas on every repaint — a small crisp mark at the **bottom-right** plus a **larger, faint watermark centred on the feed** (~30–34% opacity, sized to ~36% of the feed width) — so the logo stays visible in any frame, screenshot or crop of the feed, including Blur / Pixelate / Empty modes, Heat Map and Camera Health. Static assets live in `public/jezt-logo.png`, `public/jezt-logo-compact.png` and `public/jezt-icon.png`; URLs are base-path aware for GitHub Pages through `src/lib/brand.ts`.
- The top-bar link and page metadata use **jezt.in** (`https://jezt.in`).
- Styling lives in `src/app/globals.css` as reusable classes: `.glass-backdrop`, `.glass-shell`, `.glass-rail`, `.glass-card`, `.glass-chip`, `.glass-dark-scope` and the `.glass-ui` pill rules.
- A **dynamic feature guide** panel sits above the dashboard. For the active capability it shows the group (Feed / Detections / Face Recognition), an action headline and a short description of what that page demonstrates and how to use it (content in `src/lib/guide.ts`). Every time you switch capability the panel replays a brand-purple glow, a light sweep and a pulsing icon so the guide is easy to notice.
- The left rail groups capabilities into **Feed** (Live Feed, Camera Health), **Detections** (Object Detection, Face Detection, ROI Detection, Heat Map, Seat Occupancy, Person Waiting, Head Count, Crowd Detection, Missing Object, Intrusion, Staff Missing), **Face Recognition** (Face Recognition, Blacklist, DeepSORT Tracking, Attendance) and **Later** (33 planned capabilities from the JEZT Eye Pro v2 catalogue, with a count badge). Search filters within the groups and hides empty ones. The capability rail is a drawer below 1024px and a floating glass rail above it.
- Typography: Sora for the wordmark, IBM Plex Sans for interface text, JetBrains Mono for timecode and event timestamps.
- Object and face detection confidence scores are intentionally not shown. The only percentages are the face-recognition **match accuracy** requested for uploaded photos (Face Recognition and Blacklist) and the Missing Object **template match** score of the marked box.
- Object overlays use green boxes and labels; Face overlays use blue boxes and labels with red landmark dots, turning red for blacklisted matches; polygon areas use amber, green and red outlines.
- A tiny proprietary notice appears at the bottom of the sidebar and as a footer under the dashboard: `© JEZT Technologies · Proprietary demo · Do not copy or reuse`. Every source file in `src/` and `next.config.ts` starts with a proprietary header comment.

## License

**Proprietary and confidential — © 2026 JEZT Technologies.** The UI design, source code, custom models, animations, logo and brand assets in this repository are private property. Unauthorised copying, modification, or redistribution is prohibited without written permission.

### Content protection

The web app includes client-side deterrents (`src/components/ContentGuard.tsx`):

- the right-click context menu is disabled across the page
- `F12`, `Ctrl/Cmd+Shift+I/J/C/K`, `Ctrl/Cmd+U` (view source) and `Ctrl/Cmd+S` (save page) are blocked
- image dragging, text selection and copying are disabled outside form fields
- a full-page shield covers the demo while docked developer tools or a debugger are detected (viewport-gap and debugger-timing probe every 1.2 s)
- production browser source maps are disabled (`productionBrowserSourceMaps: false`)

These measures deter casual inspection only. Any HTML/CSS/JavaScript delivered to a browser can ultimately be viewed or extracted by a determined user, and the open-source third-party runtimes (MediaPipe, face-api.js, ONNX Runtime, head-detector weights) are publicly available under their own licenses. To protect the original source, keep the GitHub repository (or its source branch) private and publish only the built `out/` export.

Third-party components remain under their own licenses and attributions:

- **MediaPipe Tasks Vision** (`@mediapipe/tasks-vision`) — Apache-2.0
- **face-api.js** (`@vladmandic/face-api`) — MIT
- **ONNX Runtime Web** (`onnxruntime-web`) — MIT
- **tinylens/head-detector-small** model — Apache-2.0 (used locally via Hugging Face)
- **Phosphor Icons** (`@phosphor-icons/react`) — MIT
- **Sora**, **IBM Plex Sans**, **JetBrains Mono** fonts (via `next/font/google`) — SIL Open Font License 1.1
