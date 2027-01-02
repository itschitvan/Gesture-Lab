# PRISM V3 · Finger control

## Failure reproduced

The Test Studio chooser at the root and under `/v2/prism/` points to `/v2/prism/prism/`. Its published PRISM directory and bundled assets matched a fresh build of `feat/prism-v2` at `6e144e31fefea5452f3bbfec051938ca12f61526` with `LAB_BASE=/v2/prism/`. The live entry loads `index-C4TpvcQu.js`. I served the published files locally and clicked the PRISM card and **Start camera** in Chromium. The worker, WASM and hand model loaded under the same base. The private hosted session was not exercised directly.

With the open-palms excerpt as a Chromium video device, eight two-hand worker replies led to 16 WebGL surface draws, including redraws. The camera button entered camera mode. Neither classic nor pointer demo was needed. The V2 tracker could join any two recent hand slots, including observations made at different times. It used pinch to control the material, with no check for framing intent. It also displayed markers on a lone hand. Preset geometry was present on the landing screen and the shader clock ran in camera mode. The camera bitmap and one-mirror cover mapping were already consistent.

V3 uses a separate live gate over the landmark tracker. Only two complete, consecutive observations of a framing gesture can start the lens. No prior hand can fill a missing slot. A release clears immediately and a detection gap can only fade the last intact shape. The demo owns the preset and clock. The startup preview uses the camera. Reset and resume discard pending observations.

## Real detector replay

The 47.93-second source of the V2 comparison was replayed at 960 × 460. The unmirrored input went through the actual VIDEO worker for all 1,438 frames in order at 30 Hz source timestamps. Each output packet was evaluated against its own source frame. Old text and graphics embedded in this recording remain input pixels. Checks count new lens geometry only.

| Selected windows, zero-based with end excluded | Frames | Two detections | V3 lens |
| --- | ---: | ---: | ---: |
| Open or distracting hands, closed hands and exit | 393 | 343 | 0 |
| Frame opening, closing, tilt and re-entry | 94 | 94 | 94 fresh |

These selected segments exercise the regression. They do not estimate a population error rate. To repeat them with the private mirrored source, start the development server and run the following from the repository root.

```sh
python tests/prism-replay.py recording.mp4 --clean 101 119 --clean 175 283 --clean 418 469 --clean 482 531 --clean 1073 1092 --clean 1200 1320 --clean 1410 1438 --active 18 54 --active 70 90 --active 128 155 --active 1377 1388
```

Across the full recording the model returned both hands in 1,250 frames. V3 showed 330 freshly paired frames, three fading frames and 1,105 clear frames. Over 1,320 fresh corners, the median distance from the model's raw landmark to the filtered anchor was 1.33 px, p95 was 2.83 px and the maximum was 3.72 px. This measures filtering and projection. To check the detector itself, I separately marked fingertip pad centres by eye on frames 24, 33 and 42. Across those 12 tips the rendered anchors were about 10 px away at the median and 17 px at worst. The thumb estimates tended to sit inside the pads. This is a small manual sample.

The social reference shows an opening between two thumb–index corners, tilt and one-sided pinches. Its small picture already contains coloured skeletons, effects and a node editor. In a separate replay of the cropped 512 × 272 picture the model found two hands together in only one of 530 frames. That clip informs the gesture definition and cannot verify sustained detector tracking. The user's clearer framing motion supplies the positive detector test.

## Production camera and performance

With the copied chooser and V3 build, Chromium opened the same nested route. A file-backed 960 × 540 camera supplied the input. The browser probe observed each returned ImageBitmap, the textures submitted to WebGL, the shader clock and the actual corners sent to the grid. It independently projected raw tips in CSS pixels.

| Final Chromium run | Uploaded frames | Two-hand frames | Frames with lens | Maximum corner error vs model |
| --- | ---: | ---: | ---: | ---: |
| Open palms | 23 | 22 | 0 | No corners |
| Framing, then resize | 22 | 22 | 18 | 1.61 CSS px or less across 72 corners |
| Alternating open, frame, open, frame | 50 | 47 | 14 | 1.51 CSS px or less across 56 corners |

There were no unpaired textures, camera clock advances, open-palm draws or page errors in these runs. Open palms also left the overlay transparent. These are input-specific results. Confirmation, ambiguity and long sample intervals can leave a two-hand frame blank.

A separate 71.1-second software WebGL run exercised all effects, freeze, resume, fullscreen, resize, PNG capture, stopping tracks and restarting. It ended with no uncaught page errors or external requests. Of 23 diagnostic samples, 22 showed paired tips and one showed waiting. Median tracking was 5.9 Hz, inference took 142.4 ms and capture-to-sample age was 247 ms, peaking at 778 ms. This excludes sensor and display latency. The software host fell short of 30 Hz tracking.

The 47 repository tests cover low label certainty, alternating hands, invalid tips, palms, fists, pointing, 1,500 randomized distractor frames, one-sided pinches, rotation, quick reversals, crossing, crop, resize, loss and re-entry. TypeScript, local asset verification and production bundling passed. Mesa rendered all six effects with zero changed exterior pixels.

Under heavy concurrent CPU load a development run hit the worker timeout and slow samples can cause the lens to clear. The physical webcam, RTX 2050 performance, motion-to-display latency and laptop acceptance remain unverified. Overlap, backlighting and fingers outside the crop can still interrupt a gesture. No recordings or screenshots are included in the repository.

---

# PRISM V2 verification

## What went wrong

In the V1 recording the surface sometimes extended well below and to the left of both hands. Inference ran synchronously, and the application could draw newer video using older hand estimates. Its filter also rejected a whole hand for a slightly out-of-frame fingertip, welded near pinches, and prompted immediately after expiry. The original mirrored cover projection is mathematically consistent. The recording alone cannot isolate the cause of every large offset.

V2 sends one immutable frame to a worker and pairs the returned pixels with their landmarks. The visible effect follows the two thumbs and two index fingers independently. The old display and the new display can both be seen in a screen-recording replay because the original masks, dots and text are embedded in the input.

## Offline replay

A 47.93-second mirrored screen recording was resized to 960 × 460 and horizontally flipped to reconstruct the input orientation. MediaPipe processed all 1,438 frames in order at their 30 Hz source timestamps. The WebGL renderer then used the corresponding detections for each source frame. Playback speed does not measure throughput.

| State | Frames |
| --- | ---: |
| Both hands freshly estimated | 1,250 |
| Short hold after a miss | 50 |
| One usable hand | 120 |
| Neither hand available | 18 |

Four corners were available in 90.4% of frames, counting holds. The model still lost a hand during some pinches and partial occlusions. A separate dim recording with musical lines superimposed was much harder. Only 33 of its 303 frames yielded two fresh hands. That clip includes a period without hands and is unsuitable for measuring PRISM-specific accuracy.

The following comparison reuses identical detector outputs for both versions. This isolates association, smoothing and prompt logic. It excludes V1 capture timing, different model thresholds and hardware effects.

| Metric | V1 | V2 |
| --- | ---: | ---: |
| Median distance from raw model tip to drawn corner | 3.01 px | 1.30 px |
| 95th percentile of that distance | 7.94 px | 2.80 px |
| Entries into a missing-hand prompt on the replay timeline | 11 | 2 |

The distance statistic covers 4,872 tip samples from the 1,218 frames with two fresh hands in both versions. A small discrepancy indicates less displacement from the detector. It cannot establish the detector's anatomical accuracy. The prompt count applies the two prompt rules at source timestamps and excludes crop advice.

Separately, visual estimates of the four actual fingertip locations at 6 and 30 seconds were compared with the old rings and the V2 coordinates. At 960 × 460, mean distances were approximately 189 → 4 px and 181 → 3 px. These two manually selected frames illustrate the failure. They are too few to infer average physical accuracy.

## Tests and performance

- All 40 repository tests, TypeScript, asset verification and the Vite production build passed.
- The Mesa GLES check on a 768 × 512 test image found zero changed exterior pixels across all six shaders.
- The 960-pixel synthetic stationary test measured 2.147 px raw RMS, 1.038 px with a fixed 40 ms exponential filter and 0.602 px with the One Euro filter. The latter reached 90% of a 15% step on the first sample. These figures exclude camera, detector and display latency.
- In the repeated offline replay, median worker inference took 99.1 ms on a shared software-rendered Chromium host. The original camera, hardware GPU and monitor were unavailable.

### Browser camera path

Chromium used a file-backed 960 × 540 video device looping a five-second two-hand excerpt through getUserMedia. Real MediaPipe and the production WebGL renderer ran with software acceleration. The check exercised fullscreen, portrait and landscape resizing, all six effects, clean view, PNG download, freeze, resume, camera shutdown and immediate restart cancellation. No uncaught page errors, WebGL errors or external requests were observed in the final run.

Across 23 diagnostic samples over 72.5 seconds, medians were 5.6 render submissions/s, 2.9 tracking updates/s, 213.7 ms inference and 394 ms captured-frame age. The sampled JavaScript heap ranged from 2.37 to 3.75 MB and ended at 2.93 MB. This excludes worker, WASM and GPU memory. All samples had a surface, including two in the hold state. Under load the scheduler skipped 937 superseded video callbacks. The worker accepts at most one outstanding request.

This host fell short of the 60 FPS rendering, 30 Hz tracking and sub-80 ms latency targets. Actual motion-to-display latency, prolonged hardware operation and the physical webcam experience on an RTX 2050 remain unverified. The offline comparison preserves the source timing and cannot demonstrate live speed.
