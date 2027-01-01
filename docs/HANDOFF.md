# Gesture Lab · handoff for chats 01–03

Attach the latest integrated **gesture-lab** source ZIP or open the shared checkout in the experiment chat. Use the common instructions plus the matching section. This note alone does not transfer the code.

## Common instructions

Work on exactly one assigned study. First read README.md, docs/PROJECT_CONTEXT.md, docs/ARCHITECTURE.md, docs/ROADMAP.md and apps/check/main.ts. Inspect Git status and existing app files. Preserve other work. Run npm ci and npm run verify at the root. Explain commands and results to a beginner. No new repository, backend, package manager, tracking model, camera implementation, dependency or deployment.

Replace only your preview in apps/<study>/index.html. Add main.ts, style.css, feature modules and README.md there. Add tests/<study>.test.mjs. Import shared CSS and preserve the content security policy. Reuse packages/camera/index.ts, packages/vision/index.ts and packages/gestures/index.ts. Open camera on Start, sample fresh frames, map normalized points once to mirrored CSS pixels, draw on animation frames and abort all resources on Stop, Esc, hidden tab or exit. Reset history on tracking loss. Follow P0 and its acceptance tests in docs/ROADMAP.md. Propose shared changes separately.

## 01 LYRA · build first

Run npm run dev:lyra. Add crossing.ts, audio.ts and strings.ts. Implement one hand, six pluckable strings, synthesized notes and decaying visual feedback. Start with one tested crossing before adding the other five. Resume audio directly in the Start click. Test false triggers, multi-string strums, mute and keys 1–6.

## 03 PRISM · build second

Run npm run dev:prism. Add lens.ts, renderer.ts and lens.frag imported with ?raw. Reuse index-tip mapping. Implement one WebGL2 pass with local warp and pinch-controlled colour separation. Test pinch normalization, mirroring, neutral loss state, keyboard input and context failure.

## 02 SPECTRA · build third

Run npm run dev:spectra. Add registration.ts, anatomy.ts and scanner.ts. Use one stream and alternate hand and face inference. Draw original, labelled illustrative anatomy in a moving aperture. Test eye alignment, independent loss, head roll, keyboard lens and stale data.

## Return to master

Run npm run verify and npm run preview. Check all routes, permission denial, restart, tracking loss, narrow views and teardown. Report the revision, changed paths, checks passed, failures, missing hardware tests and the next gate. Return the updated integrated source or branch. Keep Git and deployment work in the experiment chat. Never publish without authorization.
