# LYRA · Play sound.
Gesture Lab 01 by Chitvan Sharma. First playable prototype.

Open LYRA.html in Chrome or Edge and select Try without camera. Drag vertically through the strings or use number keys 1–8. For camera mode, use localhost or HTTPS with internet access. Allow video access and move a fingertip vertically while keeping other fingers clear. Exit releases the camera. Pause silences and suspends tracking but keeps video open. Switching tabs ends the session.

## Build from the extracted gesture-lab directory
Install Node.js 22 or newer. No npm dependencies. Run these commands in the folder containing apps and packages.

    node apps/lyra/build.mjs
    node apps/lyra/test.mjs
    node apps/lyra/smoke.mjs

The build inlines the detector and application into template.html to produce LYRA.html. For a local camera test, run the command below and visit http://localhost:8080 in the same computer's browser. Stop with Ctrl+C.

    node -e "require('node:http').createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end(require('node:fs').readFileSync('apps/lyra/LYRA.html'))}).listen(8080,'127.0.0.1')"

For static deployment copy the generated LYRA.html to a clean publish folder as index.html and serve that folder over HTTPS under /lyra/. Keep the parent landing page intact. Confirm model loading, permission refusal, camera release and audio on the deployed origin before sharing.

## Design
play.mjs handles MediaPipe, Web Audio and Canvas. The camera uses a mirrored cover crop. Wrist displacement estimates hand identity. The detector in packages/gestures uses fractions of the playing area. For each tip the filter moves a fraction 1 − exp(−dt/τ) toward the observation. τ decreases from 65 to 8 ms as motion accelerates. A segment crossing y = L occurs at fraction (L − y0)/(y1 − y0). The interpolated x must lie within the string. Confirmation requires leaving a ±1.2% margin on the opposite side. A 64 ms per-string cooldown suppresses duplicates. Missing observations discard that tip's history.

A single event sets note intensity, stereo position and the contact position of seven decaying sine modes. Each mode has fixed endpoints and responds most at its antinodes. Each note uses five slightly stretched partials with a 4 ms attack and faster decay for higher harmonics. A compressor controls peaks. New voices replace the oldest above 16. No samples or backing tracks.

## Evidence and limits
test.mjs compares raw, fixed and adaptive smoothing with and without a margin. At 33 ms intervals, 100 alternating samples ±0.008 around one string produced 50 false triggers raw without a margin and zero with the adaptive filter plus margin. Both detected eight crossings in the three-point forward sweep. This is a constructed case. It cannot establish live accuracy or latency. smoke.mjs uses simulated DOM, canvas and audio nodes.

D shows approximate render FPS, inference and gesture times, voices and raw tip positions. Real hardware, model downloads, audible output and browser rendering remain unverified. Inference runs synchronously and can stall animation. Abrupt jumps above 52% of the playing area, changes in hand count and ambiguous hand swaps reset history and can miss notes. Overlapping hands and occlusion can still trigger errors. Test 20 slow plucks, 20 rapid sweeps, 30 seconds at rest, hand withdrawal and re-entry, resize and fullscreen with a real camera. Record misses, extras, FPS and inference time separately. No end-to-end latency measurement yet.

Next steps after validation include tuning the sound and tracking, then a separate pinch-and-stretch mode. Recording, MIDI and extra sounds are deferred.

## Dependencies
Camera mode fetches Google MediaPipe Tasks Vision 0.10.14 from jsDelivr and the Google Hand Landmarker float16 v1 model from Google storage. These requests require network access. The app processes camera frames locally. See https://github.com/google-ai-edge/mediapipe and https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js . No video, recordings or third-party branding from the reference are bundled.

## Integrated collection route
The /lyra/ route reuses the original prototype logic in main.mjs with the shared camera lifecycle and same-origin MediaPipe SDK/model assets. The standalone LYRA.html and its original source/test commands remain available. The integrated route is separate from the standalone demo and must pass a real-browser camera/audio test before release.
