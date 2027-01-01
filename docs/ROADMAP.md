# Roadmap and acceptance criteria

## P0 · sequential prototypes

Planning estimates for focused, AI-assisted work after setup. Allow extra time for first-time development and hardware problems. A credible first day is the camera check and a playable LYRA. PRISM is a stretch. Reserve another session for SPECTRA. Do not call the collection complete after three previews.

| Order               | Estimated time | Gate                                                                                                                                                 |
| ------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 · Laptop baseline | 20–45 min      | Check hand and face separately. Test denial, retry, lighting, tab switching and the camera LED. Record actual browser, camera and render conditions. |
| 1 · LYRA            | 2–4 h          | A deliberate crossing makes one correct note. A stationary finger and tracking loss remain silent.                                                   |
| 2 · PRISM           | 2–4 h          | Reuse the hand path and test live texture performance independently of audio. Pinching changes a local effect.                                       |
| 3 · SPECTRA         | 4–8 h          | Combine two detectors only after each works alone. Face registration, occlusion and simultaneous load make this the hardest study.                   |
| 4 · Integration     | 1–2 h          | Clean install, production preview, camera release between routes, keyboard and small-screen review. Publication requires separate approval.          |

All P0s require an explicit start, local-processing notice, accessible Stop, Esc, loading, permission denial, camera busy, unsupported API, model failure, tracking loss, retry, resize, teardown and an optional diagnostics display. Test a second start after each failure. Keep real tracking as the primary mode. A clearly identified pointer or keyboard mode helps debug interaction independently.

### 01 · LYRA

Six vertical strings at equal interior divisions, active between 15% and 85% of stage height. Map left to right to C4, D4, E4, G4, A4 and C5. Track index tip 8. Intersect the previous-to-current fingertip segment with each string, checking the crossing height. Sort hits along motion for a strum. Start with a 6 CSS px rearm distance and 90 ms cooldown per string. Clear history when tracking drops. A new sample establishes a baseline. Never sound a note on initial detection.

Use Web Audio oscillators with a short attack, exponential decay to a nonzero floor, capped master gain and bounded voices. Animate only the struck string with damped motion. Include mute, volume and keys 1–6. Test both directions, two strings in one step, endpoints, jitter, repeats, large gaps, held keys and silent startup.

### 03 · PRISM

Render the mirrored webcam as a WebGL2 texture. Use index tip 8 as the lens centre. Map thumb–index distance divided by palm width (5 to 17) to a clamped strength, guarding near-zero widths. Closing the pinch increases radial distortion and RGB offsets. Use aspect-correct distance, smooth radial falloff and clamped texture coordinates. Outside the lens keep the original image. Decay to neutral on loss. Provide arrow keys, +/− and reset. Handle shader errors, lost context and unsupported WebGL2 with a clearly labelled plain preview. Test near-zero palms, orientation, corners and recovery.

### 02 · SPECTRA

Use one video source, one face and one hand. Start by alternating detector calls on fresh frames. Keep separate timestamps. Align an original 2D skull illustration to the eye line, eye separation and nose anchor. Draw a simplified finger skeleton from joint connections. Clip both inside a circle following the index fingertip. Support arrow keys and radius adjustment. Fade missing layers independently and avoid freezing a stale skeleton. Test moderate head roll, distance, partial occlusion and one missing target. Label the result as an illustration. It cannot reveal actual bones or provide medical measurements.

## P1 · reliability and presentation

Profile before changing delegates or moving work to a worker. Add adaptive quality and reduce jitter. Review contrast, keyboard focus, motion, full-screen controls and mobile crops. Verify on the target laptop plus another browser or phone. Collect consented screenshots, a 15–30 second demonstration per study and observed limitations. Replace the preview labels only after the matching app passes. Document setup, interaction, authorship, genuine metrics and release URLs in each app README.

## P2 · evaluation

Freeze the revision, resolution, browser, lighting, hardware, quality preset and power mode. Warm up 10 s. Use three runs per condition, randomize order and keep per-run values. Save aggregates only. Log sample counts, dropped detections, frame intervals and median/p95 detector time. Calculate render FPS from rendered frames over elapsed seconds. Detector time excludes camera capture, display and sound output. 30 sustained and 60 preferred render FPS are goals.

| Study   | Question and protocol                                                                                                                                                                                                                      | Report                                                                                                                                        |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| LYRA    | Does a 40 ms exponential filter reduce unintended plucks compared with raw points and 80 ms? Per run perform 30 cued single crossings, then hover for 20 s. Match at most one event on the cued string per cue window.                     | Correct / 30, missed cues, extras, hover events per minute and detector-to-note scheduling delay. Distinguish scheduling from audible delay.  |
| PRISM   | What is the frame cost of base video, radial warp and warp plus RGB split? Replay the same deterministic 30 s lens trajectory at fixed resolution and repeat at half resolution. Disable adaptive quality.                                 | Median FPS, p95 frame interval, fraction of intervals over 33.3 ms.                                                                           |
| SPECTRA | How much does the overlay drift under roll? With a consenting tester, sample frontal and ±20° roll, 10 frames per orientation. Mark a held-out chin reference manually on screen. Compare the projected illustration chin with that point. | Median and p95 pixel error divided by eye separation and fraction of frames with no usable face. This measures registration consistency only. |

No results yet. Retain the protocol and record failures. Separate browser/SDK behavior from project-specific algorithms. A single tester is insufficient for general claims.
