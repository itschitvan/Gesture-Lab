# Gesture Lab

Three browser experiments by Chitvan Sharma exploring how a hand can play a note, move a scan window or bend a live image.

**Development checkpoint** · All three interactive experiment implementations are included, with independent app directories and camera-free demo modes. LYRA is integrated from its original archive; SPECTRA and PRISM are fresh implementations from their original briefs, preserved on separate feature branches. All 24 combined automated tests and the five-entry production build passed. Physical webcam and laptop-performance verification remain open; no public deployment is claimed.

| Page         | Intended interaction                                 | Development URL                             |
| ------------ | ---------------------------------------------------- | ------------------------------------------- |
| Camera check | Inspect hand or face landmarks and inference time    | [/check/](http://localhost:5173/check/)     |
| 01 LYRA      | Play eight virtual strings by hand, pointer or keys 1–8               | [/lyra/](http://localhost:5173/lyra/)       |
| 02 SPECTRA   | Reveal simulated skull and hand bones inside a movable rectangular scan window | [/spectra/](http://localhost:5173/spectra/) |
| 03 PRISM     | Four-fingertip lens with three local GPU effects    | [/prism/](http://localhost:5173/prism/)     |

## Experiment documentation

- [LYRA](apps/lyra/README.md) — gesture-controlled virtual harp.
- [SPECTRA](apps/spectra/README.md) — illustrative, non-medical anatomical AR.
- [PRISM](apps/prism/README.md) — local WebGL2 image effects.

## First run on Windows

1. Install the Windows x64 installer for [Node.js 24 LTS](https://nodejs.org/dist/latest-v24.x/) (24.12 or newer within 24.x), [VS Code](https://code.visualstudio.com/) and [Git for Windows](https://git-scm.com/download/win). Keep npm enabled in the Node installer. Restart VS Code after installing.
2. Right-click the ZIP in Downloads. Choose **Extract All**. Open VS Code → File → Open Folder. Choose the inner **gesture-lab** folder where you can see **package.json** and **apps** together. Opening an HTML file directly will skip the build tools.
3. Select Terminal → New Terminal. Use the arrow beside **+** to open **Command Prompt**. Run each line from the project folder.

```cmd
node -v
npm -v
git --version
dir package.json
npm ci
npm run verify
npm run dev
```

Expect Node v24.x, npm and Git version numbers, then a listing for package.json. The clean install reads exact versions from the lockfile. Verification runs tests, type checking and a production build. The first build or development start needs internet for two model downloads. Subsequent starts verify cached files. No account, key or environment file required.

4. Keep the terminal open. Click the Local URL printed by Vite, normally [localhost](http://localhost:5173/). Choose **Camera check → Hand → Start camera → Allow**. Hold up one open hand. The dots should line up with the mirrored image. Move right, then left. Press **Esc** and check that the webcam light goes out. Select **Face** and start again. Switch tabs and return to confirm the camera stopped.
5. Press Ctrl+C in the terminal to stop the server. Run `npm run preview` after a build and open the printed URL ending in `/Gesture-Lab/`. This checks what the static host will serve. Use the port Vite prints if the default is busy.

If npm is missing, restart VS Code and confirm Node is installed. If access is blocked, use the site controls beside Chrome’s address bar to reset Camera, then reload. Close other video apps if the webcam is busy. If the model download fails, confirm network access to storage.googleapis.com and rerun `npm run assets`. Never remove a checksum to force a download.

## Development map

- [Current decisions and status](docs/PROJECT_CONTEXT.md)
- [System design and interfaces](docs/ARCHITECTURE.md)
- [Build order, acceptance tests and measurement protocols](docs/ROADMAP.md)
- [Instructions for the three experiment chats](docs/HANDOFF.md)
- [Verification record](docs/VERIFICATION.md) · [Sources and asset permissions](docs/ATTRIBUTION.md)
- [Contribution workflow](CONTRIBUTING.md)

**Privacy.** The check uses video only after Start. Browser-side detection uses pretrained Google models. No recording, account, microphone or camera upload. A same-origin connection policy blocks external SDK metrics in the tested browser. The package and model downloads happen during setup.

**Release status.** No open-source license has been granted for the original code. Review the proposed MIT license and model redistribution terms before publishing. Do not infer permission for third-party assets from a future code license.
