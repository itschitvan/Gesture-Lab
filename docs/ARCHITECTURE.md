# Architecture 0.1

**One install, separate entry pages.** Each experiment has a private drawing surface and input handlers. A shared library translates the camera image into points. The browser loads only the code on the active page. No chat owns a second copy of the tracker.

```mermaid
flowchart TD
  A[Start or Stop] --> B[Camera session]
  B --> C[Fresh video frame]
  C --> D[MediaPipe detector]
  D --> E[Raw normalized points]
  E --> F[Projection and filtering]
  F --> G[Experiment state]
  G --> H[Animation frame]
  G --> I[LYRA audio events]
  B --> J[Mirrored video]
  J --> H
```

The drawing and audio branches describe the intended experiments. The diagnostic draws raw projected points at detector cadence so registration errors remain visible.

## Decisions and boundaries

| Location                               | Contract and reason                                                                                                                                                                                                                 |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| apps/index.html and apps/collection.ts | Central catalogue with original procedural vector studies. No SDK, camera request or model download on home. Change a preview to a live link only after its acceptance checks pass.                                                 |
| apps/{lyra,spectra,prism}/             | Each has an index.html and will add its own main.ts, style.css, tests and README. No imports between apps. Keep synthesizers, face alignment and shaders local to their owner.                                                      |
| apps/check/                            | Working example of cancellation, errors, local inference and mirrored display. Keep it accessible for regressions.                                                                                                                  |
| packages/camera/index.ts               | openCamera(video, signal, onEnded) requests video only. Abort the controller on Stop, disconnect, pagehide, hidden document, startup failure and hot reload. A delayed grant releases its stream.                                   |
| packages/vision/                       | loadTracker('hand' or 'face') creates one detector. read(video, timeMs) returns target, timeMs, points and inferenceMs. Empty points mean no detection. Call close() on every exit, including a model resolving after cancellation. |
| packages/gestures/index.ts             | project(point, source, view, mirror) and smoothPoint(tauMs, resetMs). All geometry is independent of DOM and the SDK.                                                                                                               |
| packages/ui/                           | Shared CSS tokens and catalogue illustrations. Import CSS in each entry. Scope app styles under an app-specific class.                                                                                                              |
| scripts/assets.mjs                     | Download fixed v1 float16 task files and verify SHA-256. Copy the matching JS/WASM pair, license and notices from npm to .generated/. Vite copies that folder into dist/.                                                           |
| tests/                                 | Node test runner with native TS stripping. Prefix new tests with the app name.                                                                                                                                                      |
| docs/                                  | Master decisions and evidence. Explain user-visible changes in the app README.                                                                                                                                                      |

Use explicit relative imports with file extensions, for example `../../packages/vision/index.ts` from an app entry. Use type-only imports for interfaces. No generic utilities package until at least two callers need the same behavior. The root owns package.json, package-lock.json, tsconfig.json and vite.config.mjs. Pin new direct dependencies exactly and document why. Reuse the current package graph before introducing workspaces.

## Why these tools

- Node 24 and npm run development tools. Vite 8 builds multiple HTML entries into one static directory. TypeScript runs separately with strict checking because bundling alone does not establish type safety. Prettier handles formatting. Add lint rules when a concrete error pattern justifies them.
- MediaPipe Tasks Vision 1.5.0 provides pretrained landmarks. Native Canvas 2D covers strings and illustration. Built-in Web Audio handles short envelopes. PRISM needs a single WebGL2 fragment pass, so start with GLSL and a fullscreen triangle. React, OpenCV, Tone.js, Three.js, AudioWorklet and Pose would add installation or processing cost without a P0 requirement.
- CPU inference is a baseline so a shader can use the GPU. Profile CPU and GPU delegates before selecting a faster path. A dedicated worker is appropriate when detector calls repeatedly interrupt rendering. Transfer only the newest ImageBitmap, close it after use, allow one job in flight and discard stale results. This worker is future work.

## Timing, coordinates and loss

1. On a real Start click create one AbortController. LYRA must also resume its AudioContext in that click before awaiting permission. Request a front-facing camera at an ideal 960×540 and 30 Hz. Read actual videoWidth and videoHeight. Check WebGL2 before PRISM starts.
2. scheduleFrames(video, signal, callback, hz) uses requestVideoFrameCallback or a requestAnimationFrame fallback with new media times only. Default ceiling is 24 Hz. At 30 Hz input the simple limiter may sample every other frame. Tune using measured cadence. Supply strictly increasing callback milliseconds to detectForVideo. It blocks the calling thread. Never queue frames.
3. Detect on unmirrored input. Raw x and y are normalized. Display the video mirrored once and use project() once for the overlay. For a centered cover crop use s = max(viewW/sourceW, viewH/sourceH), then screenX = viewW/2 + (0.5 − x) × sourceW × s. Use y − 0.5 vertically. Offscreen points remain offscreen. Resize the backing canvas at a capped pixel ratio of 2. Use CSS pixels for hit tests. Convert shader coordinates separately, flipping Y only if required by the texture origin.
4. Keep one smoother per tracked point. The exponential coefficient is 1 − exp(−elapsedMs/tauMs). Start at 40 ms and compare against raw data. Feed null on loss. A 150 ms gap resets the filter. On missing, stale or implausibly discontinuous samples clear crossing history, release continuous controls and wait for fresh points before triggering. Never join across a loss.
5. One hand is in scope. A single detection can switch people. Reject sudden wrist jumps relative to palm width and reacquire before enabling events. Future multi-hand work must match wrists over time using distance with handedness as a secondary hint. Array order is insufficient.
6. For experiments draw the latest state using requestAnimationFrame. Trigger audio once per gesture event. Track render cadence and detector time separately. If median rendering drops below 30 FPS for two consecutive 2 s windows, reduce pixel ratio, then effects, then inference rate. Recover gradually after 10 s of headroom. Treat thresholds as a proposed policy until measured. Stop animation frames, audio nodes, controllers, models, workers and GPU resources on teardown.

## Visual system

Use the near-black #101111 canvas, warm #f1f0eb text, #a8aaa9 secondary text, #333634 rules and system sans with monospace data. Use a 4 px spacing unit, 20–94 px outer margins, 44 px control targets, visible focus and plain-language status. Keep motion responsive to the user. Respect reduced motion by suppressing ornamental movement. Short transitions under 180 ms. Camera pages should use the available viewport with a hideable control strip, visible Stop action, Escape to stop and a keyboard alternative to gestures.

| Study   | Composition                                                                                  | Accent                                              |
| ------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| LYRA    | A dark stage, six fine strings, small note labels and decaying ripples                       | #ffbf8d                                             |
| SPECTRA | A clear mirrored view, a bounded circular aperture and precisely aligned anatomical linework | #9adcd7                                             |
| PRISM   | Edge-to-edge moving image with a localized spectral lens and minimal typography              | #c1b0fd for controls. Colour belongs to the shader. |

## Build and deployment

Run scripts at the root. npm run dev starts all routes. npm run dev:lyra, dev:spectra or dev:prism opens the selected route. npm run check, npm test and npm run format cover types, behavior and formatting. npm run verify runs tests and production build. Use npm run preview to smoke-test dist. No environment secrets. LAB_BASE is optional and must be a path ending in a slash. Default production path is /Gesture-Lab/. For a domain root run `set LAB_BASE=/` in Command Prompt before both build and preview.

Proposed host: GitHub Pages for a public portfolio repository. After permission and license review, configure Pages → GitHub Actions. Use Node 24, npm ci, npm run verify, upload only dist and deploy that artifact. Enforce HTTPS. Check /gesture-lab/, /gesture-lab/check/, /gesture-lab/lyra/, /gesture-lab/spectra/ and /gesture-lab/prism/ by direct load and refresh. Confirm successful model and WASM responses, correct application/wasm MIME, no external runtime requests and teardown. No remote workflow is active.
