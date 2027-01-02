# LYRA V3 · Air harp

From the repository root use Node 24.12 or later in the 24 series.

    npm ci
    npm run dev:lyra

Open http://localhost:5173/lyra/ in desktop Chrome or Edge. The first run downloads the collection's hash-checked model assets. Runtime requests stay on the local origin. For production run npm run verify and npm run preview, then open /Gesture-Lab/lyra/. The standalone LYRA.html and its generator remain the historical V1 prototype. Use the Vite route for V3. To check the Test Studio layout locally, set LAB_BASE=/v2/lyra/ for both build and preview, then visit /v2/lyra/lyra/.

## Play

Start camera in even light. Hold both palms in frame. No strings should be present.

- Show your open hand, then pinch your thumb and index together. Move the index and open to leave a string. Tiny pinches under 3.8% of the screen diagonal cancel.
- Show both hands open, pinch, then pull apart to stretch one string between fingertips. Release either hand. Build independent banks one string at a time.
- Brush across the strings. Lock disables drawing so all five tips can play without changing the layout. Choose Harp, Nylon or Glass and adjust volume.
- Delete then click or pinch near a string. Undo also restores Clear. Move the pointer to wake controls.
- In pointer mode drag to draw, hover across to play or tap a string. Keys 1–9 play in creation order.
- D opens diagnostics, H toggles controls, Z undoes, M mutes, F toggles fullscreen and Space pauses. Exit releases the camera. After a disconnect reconnect and select Start camera again.

## Engineering

The previous integrated app assumed eight horizontal lines, advanced the camera independently of its results, ran inference on the drawing thread and reset all tips when hand count changed.

A worker now runs the pinned MediaPipe hand model with one frame in flight. The camera and overlay share a mirrored cover transform. Only the completed frame is displayed alongside its landmarks. This trades camera smoothness for spatial alignment on slow hardware. GPU initialization and inference can fall back to CPU. A shadow lift affects only the inference copy. Prediction and handedness associate hands, adaptive One Euro filtering smooths all 21 points, and two thresholds on index-to-thumb distance relative to palm size stabilize pinch. Creation separately checks raw and filtered tip separation, depth, handedness stability, travel and confirmed reopening. A tracking gap or ambiguous overlap cancels the draft. Reopen before drawing again. Missing observations and long gaps break sweep history.

Swept segment intersections retain the exact contact through a dead band. Each string has a 72 ms cooldown. Shorter strings get higher C major pentatonic notes. Ten damped visual modes and traveling highlights respond at the contact. Eight synthesized partials per voice support explicit contact-dependent timbre and frequency-dependent decay. Modal synthesis gives precise tuning without feedback-loop tuning errors. The audio path includes stereo pan, convolution, compression, soft limiting and a 20-voice budget.

## Verification

    node --test apps/lyra/smoke-integrated.mjs apps/lyra/precision.test.mjs
    npm run verify

The first command tests V3 intent gating, geometry, tracking and interactions. Legacy test.mjs and smoke.mjs exercise the retained V1 files. For live verification press D. Orange markers show raw landmarks. Confidence refers to handedness. Sample-to-result time excludes camera buffering, display scanout and audio device latency.

Create four strings on each side, including a diagonal. Test 20 slow and 20 rapid strokes with each hand, then both. Count missed and extra notes, hold still for 30 seconds, cross hands, briefly leave frame, resize, enter fullscreen, delete, undo, clear and recreate. Unplug and reconnect. Check GPU selection and actual tracking rate. Hardware performance, exact reference reproduction, occlusions and perceived sound latency still require live testing. No camera footage is included.
