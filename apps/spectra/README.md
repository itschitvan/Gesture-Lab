# SPECTRA · Gesture Lab

**Fresh P0 implementation** from the original Gesture Lab design brief. This branch does not claim to recover the interrupted earlier prototype.

SPECTRA registers an original procedural 2D skull and finger-bone illustration to live face and hand landmarks. It clips the art inside a rectangular aperture, leaving the normal mirrored webcam outside. No image or video is uploaded or retained. This is artwork, **not real X-ray imaging, anatomical measurement or a medical diagnostic**.

## Interaction

- Run `npm ci` and `npm run dev:spectra`, or run `npm run build` then `npm run preview`.
- The default demo uses synthetic illustrations with no webcam. Drag or tap the aperture area, use arrow keys, or adjust window size. Enable Split windows to move two independent regions; shift+arrow/shift+drag controls the second region.
- Start camera requests explicit permission. Pinch thumb and index on both hands: index fingertips act as opposite rectangle corners. One pinch makes a local window. Split mode provides a window per pinching hand.
- Pointer mode works in live camera mode for debugging.
- Stop camera or Escape releases media tracks and closes detectors. Hiding the tab stops the session. Pause freezes the canvas and pauses the video; resume resets the tracking samples.
- Diagnostics show measured render FPS and each detector's last measured inference time and sample count. Demo mode reports synthetic data; inference and performance are not claimed for an untested laptop. Hide UI (H) and Full screen provide a presentation mode. Escape or Show UI restores controls.

## Technical implementation

One camera, MediaPipe's two-hand HandLandmarker and one primary FaceLandmarker use the local pinned WASM/models via the same-origin Content Security Policy. Detector calls alternate on fresh video frames (24 combined calls/second maximum), with independent timestamps, smoothing and stale opacity. Thumb/index distance normalized by palm width provides pinch hysteresis. The rectangle is clamped to the viewport.

The renderer projects normalized landmarks into mirrored, aspect-correct cover coordinates. Outer-eye midpoint and separation estimate translation and scale, the eye line estimates roll, and a modest nose offset stabilizes registration. Mouth landmark distance drives subtle lower teeth/jaw articulation. This is intentionally a **2D approximation**: no actual 3D model, medical accuracy, yaw/pitch or occlusion recovery is claimed.

The skull, tapered-looking finger bones, demo silhouette, aperture decorations and scanner effect are original Canvas paths and gradients; no third-party media or unlicensed assets.

## Verification

`npm run verify`: 16 tests passed (9 inherited foundation + 7 SPECTRA geometry, roll, clipping bounds and independent stale-fade tests); strict TypeScript check, pinned assets verification and all-entry Vite production build passed.

The compiled production SPECTRA entry was also run in a synthetic DOM + actual native canvas integration smoke test: initial demo rendering, pointer movement, split window, diagnostics, hide/show UI, pause/resume, and unsupported-camera fallback all passed. This is not a full-browser test; Chromium executable was unavailable in the coding environment. Physical webcam permission, actual MediaPipe inference, real-world registration/occlusion and laptop FPS remain to be tested in a supported browser.

Review the app in Chrome on localhost or HTTPS before public deployment. Record timing/accuracy only after actual measurements; do not infer diagnosis or actual bones from the animation.
