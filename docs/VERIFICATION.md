# Foundation verification · 1 January 2027

- Local Linux environment, Node 24.24.0 and npm 11.21.3. Run npm ci then npm run verify. Nine Node tests cover mirroring, cropping, smoothing, loss, scheduling, denial, delayed grants, connection policy and repeated cancellation. Strict type check and the five-entry production build passed.
- Headless Chromium 158 exercised development at / and production preview at /gesture-lab/. Opened all five pages, checked 375 px width for horizontal overflow, inspected the wide catalogue and simulated permission denial. The denial message offered site settings and retry.
- Used Google sample images [pointing hand](https://storage.googleapis.com/mediapipe-assets/pointing_up.jpg) and [portrait](https://storage.googleapis.com/mediapipe-assets/portrait.jpg) as synthetic video. The real detectors returned 21 hand points and 478 face points in separate sessions. Escape ended each track and detached the video. These inputs are not distributed. No physical camera, user identity or laptop benchmark was involved.
- To repeat the browser check with your webcam, follow README.md. For a controlled browser test, inject an in-memory canvas.captureStream(12) in place of getUserMedia in an isolated test page, refresh the canvas with each fixture every 80 ms and choose the matching model. Wait for “Tracking one hand” or “Tracking one face”. Confirm the point count, then press Escape. The video srcObject should be null and the track state ended. Never ship a camera override in the app.
- Chromium logged a blocked attempt by the MediaPipe package to send metrics to odml.pa.googleapis.com. The policy allows same-origin connections only. Detection continued. Keep this restriction on all entries and inspect the Network panel again after SDK upgrades.

Open checks include camera LED, actual mirroring during movement, laptop throughput, live audio, combined face and hand processing, shader reliability, other browsers, hosting and deployment. No experiment has passed P0.

## Integrated checkpoint · 1 January 2027

- Recovered the original foundation and LYRA source archives. Preserved the standalone LYRA.html and its build script; added the integrated route using the shared camera lifecycle and the same-origin SDK/model assets.
- Node 24.24.0: nine foundation tests passed; LYRA crossing tests and both simulated control checks passed. Production type checking, pinned model checks and Vite build passed with /Gesture-Lab/ as the base.
- Real-browser interaction remains unverified in this checkpoint because the Chromium executable was unavailable. Physical webcam, audible output and laptop performance are not claimed.
- The independent SPECTRA and PRISM implementations have not yet been recovered from their development sessions. Both remain original foundation preview routes in this checkpoint. Do not overwrite their separate work.

## Three-experiment integration · 1 January 2027

- PRISM was rebuilt independently on feat/prism-rebuild (91c9e666bcc998ff2a3a1c5d2f815462aa27a607). Eight dedicated geometry tests and actual GLSL ES 3.0 rendering under Mesa OpenGL ES 3.2 passed: the three presets changed 4,080, 4,090 and 4,096 pixels inside a 64×64 test lens, and zero pixels outside for each.
- SPECTRA was rebuilt independently on feat/spectra-rebuild (230133333d58fca5e27a3131c32b0d0f61e83023). Seven dedicated geometry tests and the compiled synthetic Canvas demo passed; the artistic skull and hand skeleton are illustrative 2D approximations, not medical imaging.
- Combined source: 24/24 Node tests, TypeScript check, pinned local models and Vite five-entry production build passed. LYRA crossing tests, standalone controls and integrated simulated controls also passed.
- Tests do not establish physical webcam accuracy, real browser interaction, audible output, real-world latency or target laptop performance; these remain explicit next gates. The original interrupted SPECTRA and PRISM Work-chat implementations were not exported; this integration preserves the fresh branch implementations and does not claim recovery.
