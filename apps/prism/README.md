# PRISM V3 · Bend light.

**Gesture Lab 03 · Chitvan Sharma**
Pull a moving patch of colour across live video with four fingertips. The rest of the frame stays natural. Choose **Try demo** to move the corners of a studio portrait with a mouse or touch.

The Guide also opens [classic PRISM](CLASSIC.md), which retains Liquid, the original geometric demo and its scroll controls.

## Run on Windows

1. Install Node.js 24 (24.12 or newer within the 24.x release line). Check out the feat/prism-v3-finger-control branch and open the repository folder containing package.json in VS Code.
2. Choose Terminal → New Terminal → Command Prompt. Run each command in that folder.

```cmd
npm ci
npm run verify
npm run dev:prism
```

The first setup downloads npm packages and checksum-pinned Google model assets. The development command opens PRISM. For a production check use `npm run preview` after verification and open the printed URL. In the full Gesture Lab build, add `prism/` after the site's base path. A double-clicked HTML file cannot run this source tree.

3. In a current browser with WebGL 2 enabled, click **Start camera** and allow access. Open palms should leave the picture clear. Make an L with each thumb and index finger, letting the other fingers curl naturally. Keep all four tips visible, then pull your hands apart. Close one pinch until the two dots meet to make a triangle. Close both for a line. Position the shape over your face to compare inside and outside alignment.
4. Try **Contour** and **Thermal**. In the demo, drag near a circle to move a single anchor or drag away from the circles to translate all four. Cross two edges to get a pair of triangles.

| Key | Action |
| --- | --- |
| 1 / 2 / 3 | Chroma / Contour / Thermal |
| 4 / 5 / 6 | Liquid / Foil / Echo in WebGL |
| Arrow keys | Cycle all available effects |
| M | Window or Stretch mapping |
| V | Dark or light Contour |
| + / − | Adjust effect strength in WebGL |
| Space / R | Freeze or resume the image and anchors / reset |
| F / H | Fullscreen / clean view for screen recording |
| I / S | Toggle fingertip rings / skeleton |
| P | Save a PNG without controls, rings or skeleton |
| D | Technical overlay with skeleton, raw and filtered points and timing |
| ? / Escape | Guide / close guide, reveal controls or end session |

The interface fades after inactivity. Move the pointer to reveal it. The × button stops the camera. Freezing leaves the session open. Exiting, disconnecting the camera, switching tabs or leaving the page releases the stream. Pressing Space while a button has keyboard focus activates that button.

## How the image follows your fingers

A **landmark** is a point the pretrained hand detector estimates in a camera frame. The app uses Google's 21-point model, with landmark 4 for the thumb tip and 8 for the index. It begins with the hand on the left of the mirrored image as A. The four corners follow A4, A8, B8 and B4. These are persistent display slots, not a claim about anatomical handedness.

### Camera and tracking

The shared camera helper requests video only at an ideal 960 × 540 and 30 Hz. PRISM receives the actual image dimensions. It captures an immutable ImageBitmap capped at 960 pixels on its longest edge. The worker runs the pinned CPU Hand Landmarker in VIDEO mode and sends back **that same bitmap** with the detections. The render loop uploads the matching image once. Only demo mode creates a preset shape and advances shader time. Live effects respond to the measured gesture and explicit controls. This avoids mixing older geometry with newer video. The tradeoff is that the displayed camera rate follows inference throughput.

Only one inference may run at once. If frames arrive during inference, a flag tells PRISM to sample the latest video when the worker returns. No frame queue is retained. On worker startup failure PRISM attempts local main-thread inference. A stalled worker times out. Exiting stops camera tracks, terminates the worker and closes the bitmap. The worker restricts fetch to local assets because the SDK includes a periodic diagnostics request. The document restricts connections via CSP. No external inference, microphone or account is required.

**Projection.** With source W × H, CSS viewport w × h and s = max(w/W, h/H), a raw point (x,y) appears at (w/2 + (0.5 − x)Ws, h/2 + (y − 0.5)Hs). The shader samples the inverse mapping. This is a centered cover crop with one horizontal reflection. Device pixel ratio affects the backing canvas only. Resizing recalculates the crop and projection.

**Identity and smoothing.** Compare both assignments using wrist and palm landmarks 0, 5, 9 and 17, a short velocity estimate and the confidence of the handedness label. That score measures the label only. A large isolated jump requires confirmation. All 21 XY pairs have separate One Euro filters with a shared cutoff per pair. Small motions are smoothed more strongly. High speed and rapid reversals raise the cutoff. Derivatives reset after a long gap. Pinches use aspect-correct distance divided by apparent palm size. They close below 0.18 and reopen at 0.29. The material responds to closure while the two tips remain independently attached.

**Intent.** The detector uses thresholds of 0.40 for presence, 0.38 for detection and 0.42 for tracking. LiveLens additionally checks label certainty (at least 0.60), hand size, joint geometry and finger extension in the aspect-correct camera plane. It requires two consecutive complete observations within 500 ms. One corner may already be pinched. Closing both corners is supported during an active gesture. There is no required direction, starting pinch, countdown or minimum pulling distance. The HUD reports waiting when two detections are present but the frame is unusable. All four raw tips and filtered anchors must fit inside the displayed crop.

**Release.** An open hand, invalid pose or unreliable observation clears the surface and markers. On a missing detection only the previous complete shape can fade, ending 100 ms after its last valid sample in camera time. The remaining hand cannot drag it. A stalled image has a separate grace period of 90–220 ms before fading. Re-entry, reset and resume start with fresh samples. A complete overlap can temporarily hide the lens.

### Geometry and colour

A convex patch uses a 16 × 16 bilinear grid generated in the vertex shader. Concave shapes switch to the interior diagonal. Crossed edges split at their intersection. Near zero area the colour fades to the outline. There is no division by a near-singular perspective matrix. Window keeps camera features registered under the effect. Stretch maps a central 68% crop onto the sheet. A small change in texture interpolation can be visible on transition to a folded shape.

Chroma uses false-colour luminance bands, edge highlights and spectral channel displacement. Contour applies a Sobel filter. Thermal maps brightness through seven colours and cannot measure temperature. Liquid refracts the interior while pinning the edges. Foil creates iridescent interference. Echo uses mirror, block and glitch displacement. The shaders respond to combinations of hand span, finger separation, speed, rotation and apparent palm-size difference. Palm size gives a perspective cue. It cannot measure distance.

The original reference includes green landmarks, red links, a fold around 2.7 s, a triangle around 6.3 s and near-line pinches. The thumb and index mapping matches the visible endpoints. The reference's internal code and exact landmark IDs cannot be confirmed from video alone.

## Verification

- Run `npm run verify` for repository tests, TypeScript, model checksum checks and production build. PRISM tests include a 10,000-frame synthetic sequence and 2,000 randomized polygons. Run `node tests/prism-benchmark.mjs` for controlled jitter and step response.
- On Linux with Mesa EGL/GLES and FFmpeg, run `python scripts/qa/shaders.py` to check six effects against the exterior of a known mask.
- For optional Chromium tests install Python Playwright and its Chromium runtime. During `npm run dev`, run `python tests/prism-replay.py mirrored-recording.mp4`. It uses FFmpeg and real model inference on temporary frames at 30 Hz source timestamps. Override the development origin with PRISM_DEV.
- During `npm run preview`, run `python tests/prism-camera.py hands.y4m` with a private, unmirrored two-hand Y4M input. It tests browser camera plumbing with file input, diagnostics, fullscreen, effect selection, a clean PNG, a 70-second run and track shutdown. PRISM_URL overrides the preview URL. Set CHROMIUM to use another executable or PRISM_SOFTWARE=1 for software WebGL. Keep private media outside the repository.

For the Test Studio path, run these commands from the root in Windows Command Prompt.

```cmd
set LAB_BASE=/v2/prism/
npm run verify
npm run preview
```

Open the preview origin followed by `/v2/prism/prism/`. The first part is the deployment base and the final `prism/` is the app. To probe actual draw calls, run `python tests/prism-render.py open.y4m gesture.y4m` with a loop of two open palms and a loop of two framing hands. Add a third Y4M clip alternating these upright gestures to verify release and re-entry within the same session. Set PRISM_STUDIO to a locally served Test Studio chooser URL to test its card as well. The test observes actual worker replies, WebGL texture uploads, shader time and four corner uniforms before and after resize.

### Live acceptance check

Start the camera in Chrome or Edge over localhost or HTTPS. Press D. Hold two L shapes still, stretch slowly and quickly, move diagonally, then cross and uncross. Inspect the raw, filtered and rendered coordinates in CSS pixels. Try both pinches, a brief occlusion, a longer exit and a return. Repeat after F and resizing, under front lighting and backlighting. D shows the render submissions per second, completed tracking updates, last inference duration and age since browser capture. Frame age excludes camera exposure and display scanout. Check the rate and age for at least 30 seconds on your own GPU. Press H for a clean view, P for a PNG and Escape to restore controls or exit. Confirm the camera LED turns off.

See [V3 regression results and V2 baseline](VERIFICATION.md).

## Limits, privacy and credits

- With WebGL disabled, the demo falls back to cached Canvas 2D treatments of the portrait. Window and Stretch remain usable. Live processing and continuous shader adjustments require WebGL 2. The fallback and WebGL code paths were exercised independently.
- Fast motion can cause lag. Full hand overlap can swap identities. The centred cover crop can hide fingertips near the edges on portrait screens. The mask uses the latest estimated landmarks, so fast motion may temporarily separate it from the visible tips.
- Camera frames stay in the browser. No microphone, recordings, analytics integration, accounts or backend. The document restricts network connections to the same origin. The model, runtime and notices are served locally with the site.
- [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) 1.5.0 supplies the pretrained [Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web). SDK license and notice are copied by the asset script. The application adds tracking, geometry, rendering, controls and tests. No model was trained for PRISM.
- The fictional portrait is original demo artwork made for this project with OpenAI image generation and encoded as WebP. Only this source artwork is included. Generate captures locally using the regression command above. No reference video frames are distributed. No license grant is implied for original code or third-party assets. Review model distribution terms before public release.

## Static hosting

Run `npm run verify` from the repository root and serve the resulting dist directory over HTTPS. The parent build uses /Gesture-Lab/ by default, with PRISM at /Gesture-Lab/prism/. Use LAB_BASE to set another path before building. Serve .wasm as application/wasm. Keep model, WASM, JS and notice files under the same base. Do not redirect missing model files to index.html. No secrets or paid APIs are required.
