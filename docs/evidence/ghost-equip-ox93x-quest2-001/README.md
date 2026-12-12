# ox93x real Quest 2 view (quest2-chip, 2026-12-11 22:44–23:00 ET)

Art 710ec1af (meshy-review-fixes-001/fitted), renderer 6555334 + review page `scripts/serve-ghost-layered-review.mjs` served from spark-a over ssh tunnel + adb reverse (http://localhost:5291) in Quest Browser 157 (OculusBrowser/157.0.0.22.15) on the physical Quest 2.

**Flat (2D browser panel, real Quest 2 GPU): PASS, 0 page/console errors.** Both sexes, Flow and Boxing, genuine recorded XR motion, pose `recorded-retarget`, 23 maps decoded, draws 4 body/clothing + 4 (Flow) / 5 (Boxing) equipment, triangles male 5,268 / female 5,466, nothing over budget. rAF 30.0 fps, p95/max frame 33.5 ms (panel-rate cadence, not an immersive performance measurement). Stills `qflat-*.png` (Quest Browser CDP screenshots tile the panel; the left tile is the real frame).

**Immersive VR: NOT achieved.** A trusted CDP click on Enter VR called WebXR but no immersive session started (xr false, no error, 0 XR frames) — the same behaviour previous Quest lanes recorded (CDP user activation does not open an immersive session on this headset). Starting it needs a physical controller/hand press in the headset. `vrapi-logcat.txt` is system compositor telemetry (90 fps home shell), not the app.
