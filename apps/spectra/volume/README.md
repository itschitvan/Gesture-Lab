# SPECTRA V3

Gesture Lab experiment 02 by Chitvan Sharma. Draw a persistent window over a live reflection. Face and hand landmarks drive an articulated skull and two procedural hands. This is an artistic simulation. A webcam cannot see inside a person or diagnose a condition.

## Run locally

Use Node 24.12 or newer in the 24.x series. From the repository root run the following commands in a terminal.

```sh
npm ci
npm run verify
npm run dev:spectra
```

Open [SPECTRA](http://localhost:5173/spectra/) in desktop Chrome or Edge and select **Start camera**. V3 also works at [/spectra/volume/](http://localhost:5173/spectra/volume/). The [original 2D study](http://localhost:5173/spectra/?classic=1) is preserved. The earlier 3D release remains at commit `c2f617c`.

The asset script verifies both model checksums and stages the local WASM runtime. Serve the complete build from HTTPS or localhost. The default preview after `npm run build` and `npm run preview` is [the repository subpath](http://localhost:4173/Gesture-Lab/spectra/). Set `LAB_BASE=/` for a domain root during both build and preview. The separate LYRA and PRISM routes have no dependency on this scanner.

V3 requests video only after permission. The app processes frames locally and releases the stream on Stop, navigation or tab hiding. Model workers restrict fetches to the serving origin. The initial install needs network access for dependencies and model assets. No paid service or key is needed.

## Use the scanner

1. Start with an open hand fully visible. Bring the thumb and index finger together in empty space. Hold briefly and draw a diagonal to the other corner. Release to leave the scan in place.
2. Draw a shallow box for a horizontal strip or a narrow one for a vertical strip. Create up to eight. Move hands through their interiors freely.
3. Pinch a border to select and move its window. Pinch a corner to resize. Open your fingers between actions. A cursor indicates a candidate and a brighter boundary indicates the active area.
4. Hold a pinch over **−** for 650 ms to delete the selection or **Clear** for 950 ms to remove all windows. Keep the pointer inside the target while the ring fills.
5. Positions survive release, pause, tracking loss and viewport changes within a session. Stop ends that session. If the camera disconnects, reconnect and select **Start camera** again.

Pointer and touch can draw in empty space, drag a window from inside, or resize from a corner. **Try demo** uses synthetic motion to exercise the display without granting camera permission. Only camera mode uses the landmarker models.

| Key | Action |
| --- | --- |
| N / X / V | Add a box / horizontal strip / vertical strip |
| ] / Delete / C | Select next / delete selected / clear all |
| Arrows / Shift + arrows | Move / resize selected |
| R / Space | Clear live windows or restore demo / pause or resume |
| D / H / F | Diagnostics / hide interface / fullscreen |
| Escape | Cancel current manipulation or stop |

## Why alignment changed

The previous scanner composited older detections over a continuously advancing video, smoothed using response times, and associated hands by nearest wrist. It inferred skull scale from the distance between the eyes alone. Its existing-window gesture could lose control on a single miss. The reference instead shows a diagonal draw, persistent regions and several narrow strips. It does not reveal its actual recognition algorithm.

- **Timing and coordinates** — The main thread saves one full-resolution camera image and sends reduced copies to separate face and hand workers. Only matching timestamps can publish. The camera image and anatomy change together. A shared center-cover transform mirrors exactly once and maps to CSS pixels. A slow device will display fewer paired frames. During a miss the corresponding bones disappear instead of staying over newer pixels.
- **Recovery** — If full-frame detection misses a face, subsequent frames try progressively smaller squares around the selected region or the camera center. A hand miss can use the same search when a scan exists. The tracker converts normalized crop coordinates and depth back to the original frame before registration. After a hand crop succeeds the pipeline periodically rechecks the whole frame for a second hand.
- **Identity** — Each assignment considers palm motion, handedness, scale and missing observations for both hands together. Hidden identities survive brief dropouts. Filtering follows elapsed capture time and relative displacement. Large movements bypass most filtering. Every digit uses its own proportions, articulated shafts, wider ends and shaped tips. Palm orientation controls the carpal cluster.
- **Skull** — The mirrored facial rotation and jaw score drive the licensed mesh. A robust fit estimates translation, scale and vertical proportion using sockets, nose, cheeks and moving chin. The shader projects the rotated skull using a pinhole model. The focal length estimate uses the displayed camera width. This is an approximation without device intrinsics. Hand coordinates have already undergone camera projection.
- **Occlusion** — A palm fan and tapered finger ribbons write depth before the cranium. Detected hands are assumed in front of a face where they overlap. The live fragment shader clips the union of the windows once. Normal alpha compositing preserves the dark detail even over light skin and clothing. Only the demo uses an SVG mask. Diagnostic markers deliberately extend outside the windows.
- **Input** — A fully open observation arms a hand. A first observation between the two thresholds remains unarmed. The close and release thresholds are 0.26 and 0.45 palm spans. A reaching index, confirmation time, movement threshold and grip ownership separate deliberate drawing from hand scanning. Tracking loss suspends a grip for up to 180 ms. A nearby returning owner can continue. Longer losses release the grip.
- **Performance** — Only one capture is in flight. A busy worker pair skips intermediate video frames. The rolling delay adjusts sampling, input resolution from 512 to 896 pixels on the long edge, and the renderer pixel ratio. Both tasks share a cadence to preserve alignment. Hardware WebGL is preferred with a CPU inference fallback. Append `?delegate=cpu` or `?delegate=gpu` to compare. Live tracking still needs WebGL 2 for rendering and MediaPipe image handling, module workers, OffscreenCanvas and createImageBitmap. The demo has a software renderer.

## V3 regression checks

The private V2 static bundle identified SPECTRA commit `165583388f8eab0d1a75cbb7d6ad5ef85e421989`. Its scanner pages, model files, GLB, WASM and hashed assets matched a fresh nested build. Only the parent landing page differed. The V2 site requires sign-in. The camera runs below used local HTTP at the production subpath. They do not establish what a given laptop cached.

The normal entry dynamically imports the volume scanner without changing the address. Both camera paths use the same renderer. Only the explicit `?classic=1` route loads the old study. The live header identifies detected parts and samples the transparent WebGL layer for the **BONES** indicator. This coarse sample runs at roughly 300 ms intervals and on placement or pause. A tiny fragment may be missed. Diagnostics are separate from the rendered-pixel assertions below.

### Reproduce

Use Node 24, Python 3, FFmpeg and Chromium. Run from the repository root. The optional browser test uses the public MediaPipe [woman_hands.jpg](https://storage.googleapis.com/mediapipe-assets/woman_hands.jpg) fixture. Its original SHA-256 is `70cbeb38e198c9862202e0979c21a99b40ca980d3e7b250176c85b1636a40f12`. Keep inputs and screenshots outside the checkout.

```sh
LAB_BASE=/v2/spectra/ npm run verify
python -m pip install playwright numpy pillow
python -m playwright install chromium
curl -fsSL https://storage.googleapis.com/mediapipe-assets/woman_hands.jpg -o /tmp/woman_hands.jpg
ffmpeg -v error -y -loop 1 -i /tmp/woman_hands.jpg -vf "scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2,format=yuv420p" -t 1 -r 30 /tmp/spectra.y4m
CAMERA=/tmp/spectra.y4m FAULTS=1 python tests/spectra-browser.py
CAMERA=/tmp/spectra.y4m ENTRY=volume/ DPR=1.5 OUT=/tmp/spectra-scaled python tests/spectra-browser.py
```

Set `CHROMIUM` to use an installed browser binary. The test serves `dist` at `/v2/spectra/`, clicks Start camera and observes the real workers. It verifies response bytes against the build, then pauses and draws regions with pointer events. Comparing the same frame with Bones on and off excludes baked-in graphics. A changed interior pixel has a maximum absolute RGB channel difference above 15, with four pixels excluded at each edge. The outside tolerance is four levels.

### Results and limits

- **Window intent**. V2 started empty in this run but Reset inserted a default window. V3 starts and resets empty. The older user screen recording yielded zero new windows in 29 sampled inputs at two samples per second. It contains old controls and artwork. This check cannot estimate the false activation rate on a clean webcam.
- **Detection**. On the clean fixture V2 found both hands and missed the face. V3 found the face on the second sample using the square search. The face and hand tasks still receive the same snapshot timestamp. Failed searches never supply a pose.
- **Visibility**. In a representative Chromium 143 run at 960 × 540 the isolated face changed from zero pixels in V2 to 5,486 in V3. Separate hand windows changed 3,682 and 4,414 pixels. All three 29 px strips contained bones, including after resizing the paused viewport to 880 × 670. V2 lost all three on resize. Blank input removed all anatomy and it returned with fresh observations. The background control remained empty. Tests at 1×, 1.5× and 2× found zero changed pixels outside. Fractional scaling previously bled into one neighboring row. The shader now leaves room for the display filter inside the bracket.
- **Registration**. On this single fixture the mean eye and chin reprojection residuals were about 0.4 and 2.1 CSS px respectively. Nine visible fingertip observations were about 1 px from manually marked centers at the median. Those marks are approximate. Neither the model residual nor this spot check measures anatomical accuracy.
- **Motion**. Stepped camera replays used the original recording with existing artwork. At three sampled poses both the face and hand windows had additional V3 pixels. Six more face-region comparisons showed jaw and head motion, including jaw scores near 0 and 0.45. All nine comparisons had zero changes outside. A diagonal pinch produced a persistent window. A separate segment started mid-pinch and did not arm. Some placements end short of the reference. A hand moving out of the region can legitimately leave it empty. The reference is edited and its overlays interfere with detection.
- **Crossing**. The real hand model detected two hands during a controlled 26-step crossing made from a hand photograph. Identities stayed distinct through the crossing, then renewed after a long stall. Full overlap, low light and fast physical motion still need a laptop test.
- **Failure handling**. The fault suite blocks each task, worker, WASM and GLB, denies WebGL, breaks shader compilation and loses the live WebGL context. Each case requires a visible error and released stream.
- **Throughput**. A 30-second continuous virtual-camera replay of the edited reference returned 126 paired results, 64 with a face and 69 with hands. After the first three seconds the software-rendered run measured about 4.0 paired updates/s, median 217 ms and p95 327 ms to both worker replies. This is below target. CPU and the forced GPU delegate on SwiftShader both rendered anatomy. Neither establishes physical GPU speed.

## Previous V2 verification

The automated suite includes hand crossing, fist rejection, short and long losses, asymmetric crop and mirroring, gesture ownership and confirmation, overlapping windows, strips, compound head rotations, jaw articulation, occlusion geometry and scheduling. Run focused tests with `node --test tests/spectra-volume.test.mjs tests/spectra-v2.test.mjs`.

A desktop Chromium replay decoded 437 frames at 960 × 454 and ran the browser tasks with a 768-pixel input cap. The source was a screen capture with a pre-existing overlay and controls. There were 206 frames with one hand, 93 with two, 84 with a face and 39 with both a face and at least one hand. The median combined worker round trip was 216.5 ms, with a 398.9 ms 95th percentile on software graphics. These are offline replay measurements. The clip has no labelled ground truth. Feedback from the old graphics and partial faces makes the detection counts unsuitable as estimates for a clean webcam.

The median wrist and fingertip displacement from the model's raw observations was 0.68 px at replay size. Median socket and chin reprojection residuals were 1.30 px and 6.98 px on detected faces. These are internal fit checks only. They cannot measure physical accuracy. A separate native MediaPipe replay of the edited reference produced three draw-and-release events through the gesture controller. Some visible actions did not register. No user recordings, model outputs or test images are stored in this repository.

Browser checks covered camera denial, restart after a simulated track-ended event, pause, fullscreen, mobile and desktop resizing, pointer drawing, shortcuts and the production base path. Pixel comparison of a paused three-strip scene with bones on and off showed changes within all three strips and zero changed pixels outside them at a tolerance of four color levels.

A separate 60-second Chromium 158 run used a 960 × 454 virtual camera, CPU inference and software WebGL. After the first ten seconds, the two tasks returned 222 paired results at 4.43 updates per second. Capture-to-both-results delay was 193 ms at the median and 463.3 ms at the 95th percentile. The stream stayed active. These numbers fall short of the live targets. There was no physical GPU or webcam in this test. Vite also reports the Three.js chunk above its 500 kB pre-compression warning threshold.

## Live verification

Press **D** to compare coral raw points, mint filtered points and white model anchors. Check the eye offset and chin position visually when turning and opening the mouth. The panel shows the current eye and chin fit, yaw, pitch and roll, hand identities, interaction state, model times, result rate and capture-to-result delay. UI callbacks and submitted scene frames are shown separately. The delay excludes sensor exposure, camera buffering and display scanout.

Warm up for ten seconds. Draw three strips across the face and a separate window over each hand. Flex individual fingers, close a fist, rotate the palm, cross hands and cover the face briefly. Move rapidly, stop and confirm the bones settle over the same camera pixels. Turn the head and open the jaw. Repeat after fullscreen, resize and a camera restart. Keep the tab visible for a longer thermal run and compare GPU with CPU mode. Aim for 60 UI frames/s, 30 hand and 20–30 face updates/s and under 80 ms delay. Physical camera fit, actual GPU throughput, sustained thermal performance, complete hand overlap and fast motion under low light require device testing.

## Assets

[Credits and licenses](credits.txt) accompany the 3D model and software. BodyParts3D, © The Database Center for Life Science licensed under CC Attribution-Share Alike 2.1 Japan. The derived mesh and adapted renders retain [CC BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/). Keep credit and share-alike terms when redistributing. To regenerate the GLB, download the source skeleton linked in credits.txt and run node skull.mjs path/to/skeleton.glb from this directory. The script verifies SHA-256, extracts 22 bones and adds simplified teeth. Three.js and the model are isolated to this route.
