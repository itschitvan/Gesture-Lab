# SPECTRA V2

Gesture Lab experiment 02 by Chitvan Sharma. Draw a persistent window over a live reflection. Face and hand landmarks drive an articulated skull and two procedural hands. This is an artistic simulation. A webcam cannot see inside a person or diagnose a condition.

## Run locally

Use Node 24.12 or newer in the 24.x series. From the repository root run the following commands in a terminal.

```sh
npm ci
npm run verify
npm run dev:spectra
```

Open [SPECTRA](http://localhost:5173/spectra/) in desktop Chrome or Edge and select **Start camera**. V2 also works at [/spectra/volume/](http://localhost:5173/spectra/volume/). The [original 2D study](http://localhost:5173/spectra/?classic=1) is preserved. The earlier 3D release remains at commit `c2f617c`.

The asset script verifies both model checksums and stages the local WASM runtime. Serve the complete build from HTTPS or localhost. The default preview after `npm run build` and `npm run preview` is [the repository subpath](http://localhost:4173/Gesture-Lab/spectra/). Set `LAB_BASE=/` for a domain root during both build and preview. The separate LYRA and PRISM routes have no dependency on this scanner.

V2 requests video only after permission. The app processes frames locally and releases the stream on Stop, navigation or tab hiding. Model workers restrict fetches to the serving origin. The initial install needs network access for dependencies and model assets. No paid service or key is needed.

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
| R / Space | Restore the centered window / pause or resume |
| D / H / F | Diagnostics / hide interface / fullscreen |
| Escape | Cancel current manipulation or stop |

## Why alignment changed

The previous scanner composited older detections over a continuously advancing video, smoothed using response times, and associated hands by nearest wrist. It inferred skull scale from the distance between the eyes alone. Its existing-window gesture could lose control on a single miss. The reference instead shows a diagonal draw, persistent regions and several narrow strips. It does not reveal its actual recognition algorithm.

- **Timing and coordinates** — The main thread saves one full-resolution camera image and sends reduced copies to separate face and hand workers. Only matching timestamps can publish. The camera image and anatomy change together. A shared center-cover transform mirrors exactly once and maps to CSS pixels. A slow device will display fewer paired frames. During a miss the corresponding bones disappear instead of staying over newer pixels.
- **Identity** — Each assignment considers palm motion, handedness, scale and missing observations for both hands together. Hidden identities survive brief dropouts. Filtering follows elapsed capture time and relative displacement. Large movements bypass most filtering. Every digit uses its own proportions, articulated shafts, wider ends and shaped tips. Palm orientation controls the carpal cluster.
- **Skull** — The mirrored facial rotation and jaw score drive the licensed mesh. A robust fit estimates translation, scale and vertical proportion using sockets, nose, cheeks and moving chin. The shader projects the rotated skull using a pinhole model. The focal length estimate uses the displayed camera width. This is an approximation without device intrinsics. Hand coordinates have already undergone camera projection.
- **Occlusion** — A palm fan and tapered finger ribbons write depth before the cranium. Detected hands are assumed in front of a face where they overlap. A single SVG clip path takes the union of the windows, so overlaps do not brighten twice. Both the subtle tint and the luminous pass are clipped. Diagnostic markers deliberately extend outside the windows.
- **Input** — An open observation arms a hand. The close and release thresholds are 0.26 and 0.45 palm spans. A reaching index, confirmation time, movement threshold and grip ownership separate deliberate drawing from hand scanning. Tracking loss suspends a grip for up to 180 ms. A nearby returning owner can continue. Longer losses release the grip.
- **Performance** — Only one capture is in flight. A busy worker pair skips intermediate video frames. The rolling delay adjusts sampling, input resolution from 512 to 896 pixels on the long edge, and the renderer pixel ratio. Both tasks share a cadence to preserve alignment. Hardware WebGL is preferred with a CPU inference fallback. Append `?delegate=cpu` or `?delegate=gpu` to compare. Live tracking still needs WebGL 2 for rendering and MediaPipe image handling, module workers, OffscreenCanvas and createImageBitmap. The demo has a software renderer.

## Verification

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
