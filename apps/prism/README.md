# PRISM · Bend light.

**Gesture Lab 03 · Chitvan Sharma**
Pull a moving patch of colour across live video with four fingertips. The rest of the frame stays natural. Choose **Try demo** to move the corners of a studio portrait with a mouse or touch.

The Guide also opens [classic PRISM](CLASSIC.md), which retains Liquid, the original geometric demo and its scroll controls.

## Run on Windows

1. Install Node.js 24 (24.12 or newer within the 24.x release line). Extract the ZIP and open the folder containing package.json in VS Code.
2. Choose Terminal → New Terminal → Command Prompt. Run each command in that folder.

```cmd
npm ci
npm run verify
npm run dev:prism
```

The first setup downloads npm packages and checksum-pinned Google model assets. The development command opens PRISM. For a production check use `npm run preview` after verification and open the printed URL. In the full Gesture Lab build, add `prism/` after the site's base path. A double-clicked HTML file cannot run this source tree.

3. In a current browser with WebGL 2 enabled, click **Start camera** and allow access. Raise both hands, palms facing the camera. Make an L with each thumb and index finger. Keep all four tips visible, then pull your hands apart. Close one pinch until the two dots meet to make a triangle. Close both for a line. Position the shape over your face to compare inside and outside alignment.
4. Try **Contour** and **Thermal**. In the demo, drag near a circle to move a single anchor or drag away from the circles to translate all four. Cross two edges to get a pair of triangles.

| Key | Action |
| --- | --- |
| 1 / 2 / 3 | Chroma / Contour / Thermal |
| Arrow keys | Cycle the three installed effects |
| M | Window or Stretch mapping |
| V | Dark or light Contour |
| + / − | Adjust effect strength in WebGL |
| Space / R | Freeze or resume the image and anchors / reset |
| F / H | Toggle fullscreen / hide the controls |
| D | Technical overlay with skeleton, raw and filtered points and timing |
| ? / Escape | Guide / close guide, reveal controls or end session |

The interface fades after inactivity. Move the pointer to reveal it. The × button stops the camera. Freezing leaves the session open. Exiting, disconnecting the camera, switching tabs or leaving the page releases the stream. Pressing Space while a button has keyboard focus activates that button.

## How the image follows your fingers

A **landmark** is a point the pretrained hand detector estimates in a camera frame. The app uses Google's 21-point model, with landmark 4 for the thumb tip and 8 for the index. It begins with the hand on the left of the mirrored image as A. The four corners follow A4, A8, B8 and B4. These are persistent display slots, not a claim about anatomical handedness.

The camera module opens one video-only stream through the shared Gesture Lab camera helper. It uses the shared frame scheduler and calls the same pinned MediaPipe model once per accepted video frame. The foundation's single-hand sample returns only one hand. PRISM configures one detector for two hands locally and leaves other apps unchanged. Inference runs synchronously on the main thread with the CPU delegate. The renderer has its own animation loop. A slow detector can still delay it.

**Projection.** Let the video be W × H, the viewport w × h and s = max(w/W, h/H). For a raw normalized location (x, y), shared project() returns (w/2 + (0.5 − x)Ws, h/2 + (y − 0.5)Hs). Dividing by w and h gives a top-left-origin viewport position. The shader inverts this transformation when sampling the video. The horizontal flip occurs once in each direction. Both stages account for the same centred cover crop. Only the backing canvas uses device pixel ratio.

**Tracking.** For each of the two possible assignments, compare palm landmark 9 against a short velocity prediction, with a small mismatch penalty for confident hand labels. Keep the lower-cost assignment. An exponential filter uses a longer time constant for tiny motions and a shorter one for large changes. A fresh fix after a long gap starts at the new value. Invalid tips suppress the detection. Keep positions for 90 ms, fade through 195 ms and discard identity after 235 ms. One visible hand shows its tips. The coloured fill requires both hands.

**Pinch.** Divide thumb-to-index distance by palm width (5 to 17), scaling x by video aspect ratio. With valid palm width, close below 0.18 and reopen at 0.29. This gap between thresholds is hysteresis. It reduces rapid toggling at the pinch boundary. Closed tips meet at their midpoint. Finger separation controls strength. Hand tilt controls channel direction and hue. The effect choice is explicit to avoid accidental changes.

**Geometry.** Signed cross products detect proper edge crossings and concavity. A convex surface keeps the A4–B8 diagonal. If that diagonal would fall outside the polygon, switch to the interior one. A crossing inserts the segment intersection and forms two lobes. The smaller the filled area, the more the surface fades. At a line, only the outline remains. Coordinates must be finite and bounded.

**Rendering.** A shader is a program the graphics processor runs for each vertex or covered pixel. One full-screen triangle shows the base image. A second draw call covers only the surface triangles, so the GPU never applies a colour effect outside them. The texture is the uploaded image. A UV coordinate tells the GPU which horizontal and vertical location to sample in that image.

- Window uses the inverse viewport projection at each pixel. The same eye stays in the same place under the mask.
- Stretch binds the central 68% of the source to the four corners. The GPU interpolates UV coordinates inside each triangle with barycentric weights. This piecewise affine mapping stays continuous along a shared edge but can kink at the diagonal. A homography would be poorly conditioned near a collapse or crossing.
- The two layers share one texture and one compiled program. The renderer reuses a vertex buffer, changes uniforms and crossfades presets. It caps resolution and reduces render scale after sustained slow frames. The overlay draws independently at higher resolution.

## Presets

| Chroma | Contour | Thermal |
| --- | --- | --- |
| Opposing red and blue displacements around green plus a luminance-dependent spectral tint. | A 3 × 3 Sobel filter measures horizontal and vertical brightness changes. A soft threshold reveals coloured edges on dark or light paper. | Seven colour stops interpolate across visible-light luminance. This effect cannot measure temperature. |

The reference clip shows green points, red links, changing palettes, a folded boundary at about 2.7 seconds and a line at about 9.2 seconds. Its source code and precise tracking algorithm are unknown. This implementation uses an original four-anchor surface. Its folded shapes need not match every notch in the clip.

## Verification and performance

Run `npm test` for deterministic tests covering orientation, mirrored cover crop, near-zero widths, pinch thresholds, crossing, temporary loss and recovery. The randomized geometry check samples 2,000 seeded polygons and up to eight points each against the even–odd membership rule.

Run `node tests/prism-benchmark.mjs` to measure smoothing under controlled synthetic motion. A 30 Hz stationary signal with two sinusoidal noise components runs for 300 samples, discards the first 30, then steps 15% of the image width. Pixel error is RMS at 960 px width. Results from Node 24.24.0 follow.

| Method | Stationary RMS | First sample reaching 90% of step |
| --- | ---: | ---: |
| Raw | 2.147 px | 1 |
| Fixed exponential, 40 ms | 1.038 px | 3 |
| Adaptive | 0.659 px | 1 |

These data describe a synthetic trace only. They exclude camera exposure, capture, model inference, display lag and hand occlusion. They cannot establish end-to-end latency.

For optional Linux regression checks with Mesa EGL, GLES 3, Python 3 and FFmpeg installed, run `python3 scripts/qa/shaders.py captures`. It compiles the actual GLSL, draws the same 768 × 512 test polygon, checks the three results against a base frame and exports PNGs and a nine-second MP4. Mesa llvmpipe changed 122,581 pixels per effect with zero changed outside this test polygon. The clip uses animated synthetic anchor coordinates and the generated portrait. It contains no real camera input.

**Hardware checks still open.** Test camera permission denial and retry, two real hands in good light, slow crossing, rapid motion, partial occlusion, full collapse, resize, fullscreen, freeze, reset, tab switching and the camera LED after exit. Enable D and record viewport, camera settings, browser, loop FPS, mean frame interval and inference time for 30 seconds per effect. Loop FPS counts animation callbacks, including cached frames. It does not measure unique camera frames. The displayed confidence is for the hand label. The laptop target of 30–60 FPS remains unverified.

## Limits, privacy and credits

- With WebGL disabled, the demo falls back to cached Canvas 2D treatments of the portrait. Window and Stretch remain usable. Live processing and continuous shader adjustments require WebGL 2. This fallback was used for browser QA. The separate shader test used software GLES.
- Fast motion can cause lag. Full hand overlap can swap identities. The centred cover crop can hide fingertips near the edges on portrait screens. The mask uses the latest estimated landmarks, so fast motion may temporarily separate it from the visible tips.
- Camera frames stay in the browser. No microphone, recordings, analytics integration, accounts or backend. The document restricts network connections to the same origin. The model, runtime and notices are served locally with the site.
- [MediaPipe Tasks Vision](https://www.npmjs.com/package/@mediapipe/tasks-vision) 1.5.0 supplies the pretrained [Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web). SDK license and notice are copied by the asset script. The application adds tracking, geometry, rendering, controls and tests. No model was trained for PRISM.
- The fictional portrait is original demo artwork made for this project with OpenAI image generation and encoded as WebP. Only this source artwork is included. Generate captures locally using the regression command above. No reference video frames are distributed. No license grant is implied for original code or third-party assets. Review model distribution terms before public release.

## Static hosting

Run `npm run verify` from the repository root and serve the resulting dist directory over HTTPS. The parent build uses /Gesture-Lab/ by default, with PRISM at /Gesture-Lab/prism/. The isolated preview serves PRISM at /. Use LAB_BASE to set another path before building. Serve .wasm as application/wasm. Keep model, WASM, JS and notice files under the same base. Do not redirect missing model files to index.html. No secrets or paid APIs are required.
