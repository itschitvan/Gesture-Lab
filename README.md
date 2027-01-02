<p align="center">
  <img src="docs/media/gesture-lab-cover.svg" alt="Gesture Lab: LYRA, PRISM and SPECTRA" width="100%">
</p>

# Gesture Lab

**Three experiments at the intersection of computer vision, creative coding and human–computer interaction.**

What if a hand could become an instrument, a lens, or a way to explore an image? Gesture Lab turns a standard webcam into an interface for sound, image manipulation and simulated anatomical visualization. The experiments run entirely in the browser, without specialized sensors or a paid inference service.

`TypeScript` · `MediaPipe` · `Web Audio` · `WebGL 2` · `Three.js` · `Vite`

---

## The experiments

| Experiment | Interaction | Latest implementation |
| :--- | :--- | :--- |
| **LYRA / Air harp** | Draw strings in mid-air with a pinch; brush across them to play. String length affects pitch, and the contact point changes the sound. | [V2 source & controls](https://github.com/itschitvan/Gesture-Lab/tree/feature/lyra-v2-air-strings/apps/lyra) |
| **PRISM / Optical play** | Four fingertips define a flexible surface over the live camera. Six effects distort the interior while the surrounding image remains natural. | [V2 source & controls](https://github.com/itschitvan/Gesture-Lab/tree/feat/prism-v2/apps/prism) |
| **SPECTRA / Scan window** | Draw and move persistent scan regions; facial and hand landmarks drive an illustrative skull and articulated hands. | [V2 source & controls](https://github.com/itschitvan/Gesture-Lab/tree/feature/spectra-v2-registration/apps/spectra/volume) |

SPECTRA is an artistic simulation, not X-ray imaging or a diagnostic tool. PRISM's thermal palette maps image brightness, not physical temperature.

## Inside the lab

The difficult part of camera-based interaction is not detecting a hand; it is making the response feel attached to that hand even when detection runs slower than rendering.

```mermaid
flowchart LR
    A[Webcam frame] --> B[Local landmark inference]
    B --> C[Projection and temporal filtering]
    C --> D[Gesture recognition]
    D --> E[LYRA: audio and strings]
    D --> F[PRISM: local image shader]
    D --> G[SPECTRA: registered anatomy]
```

The three V2 implementations investigate different parts of this problem:

- **LYRA** — adaptive hand tracking in a worker, swept-segment collisions and contact-dependent modal synthesis for playable virtual strings.
- **PRISM** — frame-synchronized tracking, persistent fingertip identity and GPU mask geometry that handles convex, concave and crossed shapes.
- **SPECTRA** — synchronized face and hand workers, skull pose registration, depth masking and independently movable scan windows.

All three use pretrained MediaPipe landmarks; they do not train a new machine-learning model. The custom work concerns how camera data becomes a usable, responsive interaction.

## Engineering and verification

| Build | Automated checks | Further evidence |
| :--- | :---: | :--- |
| Integrated baseline (`main`) | 24 passing | TypeScript, model checksums, static production build |
| LYRA V2 | 32 passing | Tracking and string geometry, camera/video replay and interaction checks |
| PRISM V2 | 40 passing | [Mask pixel checks, tracking benchmarks and replay](https://github.com/itschitvan/Gesture-Lab/blob/feat/prism-v2/apps/prism/VERIFICATION.md) |
| SPECTRA V2 | 46 passing | [Geometry, registration, clipping and offline replay](https://github.com/itschitvan/Gesture-Lab/blob/feature/spectra-v2-registration/apps/spectra/volume/README.md#verification) |

These are separate branch-level results, not a single combined test suite. All three V2 branches have passing production builds. Real webcam alignment, audible latency and GPU performance on target hardware still require validation; recorded replay and synthetic tests are not ground truth for real-world accuracy.

## Run it

Use [Node.js 24](https://nodejs.org/) (24.12+ within the 24.x line) and Git. To run the integrated baseline:

```sh
git clone https://github.com/itschitvan/Gesture-Lab.git
cd Gesture-Lab
npm ci
npm run verify
npm run dev
```

For the latest independent V2 experiments, check out the corresponding branch in a clean checkout, then install and run:

| Experiment | Branch | Command |
| :--- | :--- | :--- |
| LYRA | `feature/lyra-v2-air-strings` | `npm run dev:lyra` |
| PRISM | `feat/prism-v2` | `npm run dev:prism` |
| SPECTRA | `feature/spectra-v2-registration` | `npm run dev:spectra` |

For example:

```sh
git switch feature/lyra-v2-air-strings
npm ci
npm run dev:lyra
```

Open the localhost URL Vite prints in Chrome or Edge. Allow camera access, or try the camera-free demonstration. Stop a session or press Escape before opening another experiment. First setup needs network access for pinned models and dependencies; run `npm run assets` if that download fails. No API key or environment secrets are needed.

## Repository

```text
apps/
  lyra/          Sound and gesture interactions
  prism/         Local optical effects
  spectra/       Simulated anatomical visualization
  check/         Camera and landmark diagnostics
packages/
  camera/        Camera permission and lifecycle
  vision/        Local model inference
  gestures/      Projection and input geometry
  ui/            Shared visual components
scripts/         Model assets and build support
tests/           Regression tests
docs/            Architecture, verification and credits
```

[Architecture](docs/ARCHITECTURE.md) · [Verification log](docs/VERIFICATION.md) · [Contribution workflow](CONTRIBUTING.md) · [Credits and dependencies](docs/ATTRIBUTION.md)

## Privacy and credits

The experiments request video only after explicit permission. Processing happens locally in the browser and no camera footage is uploaded or retained by the application. The initial model and dependency downloads are pinned; the app restricts runtime connections to the serving origin.

MediaPipe provides the pretrained models; the SPECTRA V2 mesh includes credited [BodyParts3D-derived artwork](https://github.com/itschitvan/Gesture-Lab/blob/feature/spectra-v2-registration/apps/spectra/volume/README.md#assets) under its stated terms, and PRISM's demo art is credited in its [project documentation](https://github.com/itschitvan/Gesture-Lab/blob/feat/prism-v2/apps/prism/README.md#limits-privacy-and-credits). Preserve all third-party notices and asset credits.

The original code has not been granted an open-source license. Review code and asset distribution permissions before redistributing.

---

**Chitvan Sharma** · [GitHub](https://github.com/itschitvan) · [LinkedIn](https://www.linkedin.com/in/chitvan-sharma-2482b5276/)

<sub>Personal interaction studies · Computer Science and Engineering (Data Science)</sub>
