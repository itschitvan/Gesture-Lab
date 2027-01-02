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
