# Gesture Lab · shared project context

Three-experiment integration checkpoint · 1 January 2027 · repository name **Gesture-Lab** · owner Chitvan Sharma

Goal: a zero-cost portfolio of independently usable browser experiments. Target a standard webcam on a Windows laptop with 16 GB RAM and an RTX 2050. The actual browser GPU and camera mode must be measured. Explain decisions in everyday language and give exact file paths, commands and expected results.

| Chat                              | Responsibility                                                     | Current evidence                                              | Next gate                  |
| --------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------- | -------------------------- |
| 00 Master Planning & Architecture | Shared packages, build, home, review                               | Local foundation and diagnostic verified with simulated input | Real laptop check          |
| 01 LYRA                           | Instrument, tests, documentation, Git and release preparation      | Recovered standalone prototype, integrated local-media route; simulated tests passed | Live camera and audio validation |
| 02 SPECTRA                        | AR illustration, tests, documentation, Git and release preparation | Fresh P0 prototype; geometry tests, compiled synthetic Canvas demo | Physical webcam validation |
| 03 PRISM                          | GPU artwork, tests, documentation, Git and release preparation     | Fresh P0 prototype; geometry tests and actual GLSL masking checks | Physical webcam validation |

**Working order** is LYRA → PRISM → SPECTRA. Numbering is the permanent exhibition order. Each chat starts from the newest integrated files. A chat does not automatically see files modified elsewhere. Give it the same checkout or the newest archive. Never merge three independent copies by replacing their root folders.

**Decision log**

- One npm project, four public-facing HTML entries and one diagnostic. Each opens directly. A full-page navigation gives the previous experiment a clean teardown boundary.
- Strict TypeScript with browser APIs. No UI framework, database, server APIs, paid service, account system, telemetry integration or remote model runtime.
- Keep sample images, captures, screenshots with faces and unverified third-party assets outside source control. Labels distinguish an illustration from a scan. Attribute pretrained inference to Google. Describe only the engineering actually implemented and tested.
- Update this table after integration with date, commit or archive version, checks and outstanding issues. Per-experiment work belongs in its own README. Coordinate shared changes in this chat. No public Git operations or deployment without authorization.
