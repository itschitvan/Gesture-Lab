# PRISM / Bend light

An independent recreation from the original PRISM brief; earlier Work-chat code was not available as a source export. No other experiment was changed.

## Run
Use root `npm ci` and `npm run dev` then select PRISM; or `npm run dev:prism`. All webcam processing occurs locally through the same-origin MediaPipe assets bundled by the Gesture Lab asset script. Camera needs HTTPS or localhost and WebGL2. No recording, upload, account or external service. Demo works without a camera.

## Interaction
- Show both hands. Thumb and index fingertips define four anchors; the convex hull becomes the window. Crossed ordering is resolved without self-intersections. Collapsed, missing, invalid or stale geometry returns to normal camera.
- Drag/tap the synthetic demo window; scroll or +/- adjusts its size.
- Keys 1–3 or arrows: Chromatic (RGB separation), Liquid (wave displacement), Thermal (luminance color treatment).
- Space: freeze/resume geometry; R: reset; D: technical indicators; F: fullscreen; H: hide/show interface; Esc: exit or recover controls.
- Exit, camera disconnect, pagehide, hidden tab and GPU context loss release tracking and camera. Permission denial offers camera-free demo.
- Technical overlay reports measured render FPS, CPU frame time, inference time, dimensions and exact hands/window state, not fabricated GPU timing or performance claims.

## Architecture
`geometry.mjs` handles convex order, exponential smoothing, nearest-anchor matching, normalized pinch and pointer rectangle. `main.mjs` orchestrates existing camera, projection and video-frame scheduler with a two-hand detector. `renderer.mjs` updates a single local video texture and runs `lens.frag` using WebGL2. The full-frame original camera sample is the exact fallback outside the polygon. Top-left coordinate convention preserves mirrored centered cover sampling. Overlay is separate Canvas2D, with clean markers or technical coordinates.

The original demo image is programmatic geometric art. No external assets, new dependencies, or copied footage.

## Verification
Run `node --test tests/prism.test.mjs`; root `npm run verify` includes automated tests and the production build. The synthetic geometry tests do not establish real camera latency or actual laptop frame rates. Before final portfolio release, verify live two-hand tracking, WebGL rendering and performance on the intended device.

Optional Linux software-renderer check: `python tests/prism-shader-egl.py` (requires Mesa EGL/GLES libraries and NumPy). Verified on OpenGL ES 3.2 at 128×128 pixels with a 64×64 lens: 4,080 chromatic, 4,090 liquid, and 4,096 thermal pixels changed inside; **zero changed outside** for each preset. This tests real GLSL execution, not browser/device speed. Production HTTP entry and linked assets were also checked. Actual browser/WebGL2 context and physical camera remain unverified because Chromium's executable was unavailable.
