# SPECTRA 3D · See beneath.

Gesture Lab experiment 02 by Chitvan Sharma. Move a rectangular window over your reflection to see an articulated skull and hand illustration. The camera sees surface features only. The visualisation cannot reveal actual bones, measure anatomy or diagnose anything.

## Run

Use Node 24.12 or later in the 24.x line. In VS Code, open the repository folder containing package.json. Choose Terminal → New Terminal, then Command Prompt. Run each command at the root.

```cmd
npm ci
npm run verify
npm run dev:spectra
```

Select **Open 3D scanner** on the existing SPECTRA page. The direct development path is [/spectra/volume/](http://localhost:5173/spectra/volume/). The original 2D version remains available at /spectra/. Use npm run preview after building to check /Gesture-Lab/spectra/volume/. Serve the full dist folder with the configured LAB_BASE. Use HTTPS outside localhost.

The initial installation fetches dependencies and two checksum-pinned models. Live mode requires camera access, WebGL 2, module workers, OffscreenCanvas and createImageBitmap. Try current desktop Chrome or Edge with graphics acceleration enabled. The demo has a lower-speed software renderer when WebGL is unavailable.

## Try it

Choose **Try demo** for synthetic motion, or **Start camera** and allow video access. Start with a straight-on face in even light. Hold up an open palm. Close your thumb and index finger near a border to move it, or near a corner to resize. Open your fingers to leave the window there. Mouse and touch can drag inside the rectangle or on a corner. The earlier 2D version retains its two-hand drawing gesture.

| Control | Action |
| --- | --- |
| Arrows or Shift + arrows | Move or resize selection |
| N or Delete | Add or remove window, up to four |
| Space or R | Pause or reset windows |
| F, H or D | Fullscreen, hide controls, diagnostics |
| Bones | Show or hide skeletal meshes |
| Escape | Cancel an active drag, otherwise stop |
| Stop | Release camera and return to start |

Pause freezes playback while the camera remains allocated. Stop, hiding the tab, disconnecting the camera or leaving the page releases the stream. Frames remain on the device. The application has no recording, analytics or upload endpoint. MediaPipe's SDK notice describes potential performance and usage metrics. See the bundled wasm/NOTICE.txt. The demo opens without starting either camera or tracker.

## How the illusion works

Think of one skeleton behind a sheet with cutouts. The cutouts move independently of the skeleton. Each camera frame feeds a single pose estimate shared by all windows, so overlapping regions never double the brightness.

- **Coordinates.** The shared camera and fresh-frame scheduler feed an unmirrored bitmap into a dedicated worker. Shared project() maps normalized points through a centered cover crop and one horizontal reflection. All controls use CSS pixels. Depth uses the image width after scaling.
- **Head.** A generic skull is anchored to the midpoint of the eye corners (33/133 and 362/263). Estimated socket spacing is 0.157 model units. Scale divides observed spacing by the projected model spacing, with a lower bound on foreshortening. The rotation comes from the MediaPipe facial matrix reflected into the mirrored view. The jawOpen score drives a hinge up to 0.34 rad. A chin residual compares the closed model to landmark 152. Expressions change that value. It is a visual diagnostic only.
- **Hands.** Each set of 21 points drives 20 tapered segments and eight illustrative wrist elements. Segment length, orientation and radius follow the joints and palm span. The depth buffer handles overlap within the model. A fixed offset puts hands in front of the head. Monocular relative depth cannot reliably establish hand-to-face occlusion. Wrist matching can fail when hands cross.
- **Mask.** One SVG clip path combines up to four rectangles over the rendered canvas. A scissor would require repeated draws or a separate union pass. Stencil or shader masks become useful for arbitrary shapes. Separate textures cost memory. Canvas 2D clipping is used by the original study. The 3D version reuses one projection, one render and one composited mask.
- **Gestures.** An open observation arms the hand. Hover near an edge, close to claim, move or resize, release to commit. The pinch distance divided by palm size must fall below 0.25 to close and rise to 0.43 to release. Losing the hand releases ownership. An adaptive exponential filter smooths small movements and resets after long gaps.
- **Scheduling.** Both pretrained detectors run serially on the same frame in a worker. No queue builds up. Stale results older than 350 ms are discarded. The long edge starts at 640 pixels and drops to 480 after slow inference. The display renders independently. Absolute world landmarks were omitted because this overlay needs screen alignment. No custom model training is claimed.

## Reference and design decisions

The 30.2-second source clip shows face guides and a hand moving a corner around 0.4–2.4 s, violet translucent bones across face and fingers around 6 s, several simultaneous rectangles around 12–15 s, and thin strips crossing the jaw and palm around 18–24 s. The fixed view, fine brackets and sharp clipping support the effect. The clip alone cannot establish its software, calibration, trigger thresholds, exact depth order or independent jaw rig. These are original engineering choices. No source frames are bundled.

## Evidence and remaining checks

All 33 repository tests passed with strict TypeScript and six production entries. Nine tests in tests/spectra-volume.test.mjs cover mirrored crops, synthetic yaw and roll, grip ownership, tracking loss, hit testing, resizing and jitter. Chrome showed the camera-free 3D demo, masking, keyboard resizing, diagnostics, pause and stop. The test browser blocked fullscreen and lacked WebGL. Its software renderer showed about 2 fps in one short check. This is unsuitable for evaluating live tracking. Both browser detector loaders initialized in an isolated check, but image inference there required WebGL.

Independent CPU check using Python MediaPipe 1.5.0 in image mode with the same two model files, one warm-up followed by ten calls per detector, medians in milliseconds. Fixtures are from https://storage.googleapis.com/mediapipe-assets/ and excluded from the repository.

| Fixture | Faces | Hands | Face ms | Hands ms |
| --- | ---: | ---: | ---: | ---: |
| portrait.jpg | 1 | 0 | 13.97 | 26.01 |
| woman_hands.jpg | 1 | 2 | 13.10 | 33.63 |
| right_hands.jpg | 0 | 2 | 2.61 | 33.77 |

These are native still-image measurements. Live browser FPS, device-specific latency and physical camera alignment remain unverified. Vite flags the Three.js entry above 500 kB before gzip. Only this route loads the 3D code.

**Laptop protocol.** Check deny, retry, hidden tab, release and restart. Try 4:3 and 16:9 framing. Warm up 10 seconds and perform three 30-second runs. Record the actual camera resolution, browser, hardware and power mode. Check at least 30 rendered fps, targeting 60. Report median and p95 inference time, static landmark variation, estimated chin error divided by eye separation, dropout rate and time until stable reacquisition. Repeat with frontal view, ±20° roll, increasing yaw and brief palm occlusion. Use independent manual chin annotations for evaluation rather than relying solely on the built-in landmark. Repeat for fingertip jitter and flexion. Avoid retaining video without consent.

## Assets

[Credits and licenses](credits.txt) accompany the 3D model and software. BodyParts3D, © The Database Center for Life Science licensed under CC Attribution-Share Alike 2.1 Japan. The derived mesh and adapted renders retain [CC BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/). Keep credit and share-alike terms when redistributing. To regenerate the GLB, download the source skeleton linked in credits.txt and run node skull.mjs path/to/skeleton.glb from this directory. The script verifies SHA-256, extracts 22 bones and adds simplified teeth. Three.js and the model are isolated to this route.
