# Quest AR passthrough renderer seam

Status: COMPLETE for the assigned renderer seam. Source and mandatory host contract delivered to C4; host/device acceptance remains separate.
Owner: C19, session-c19cd218-3f85-4a64-bfcb-ac617b1fc6bc.
Coordinator: pico/session-43415b9f-d800-4133-977e-393b093a76a8.
Bead: aerobeat-web-assembly-ale91, assembly ledger in .vr-height-dec3.
Branch: review/014-quest-ar-c19, based on8087cbf2908a55bf53d14f8958661c83751e07dd.
Host baseline: menu-integration aed0f43a, private0.1.4 artifactDcorRNvY. C19 did not edit host source.

## Approved behavior and ownership

C4 accepted the research GO on December8,2026 at15:24ET and the rendering policy at15:28. AR requires a real immersive-ar session with alpha-blend. Menus show passthrough instead of the theme. Gameplay keeps a world-anchored feathered circular theme window around the lane, with passthrough outside. It is a vertical lane-facing plane, not a ground disk.

Render all theme draws first, multiply their RGB and alpha by the mask, clear theme depth, then draw gameplay/UI/hands. Gameplay always draws over the theme in AR. VR is unchanged. No real-room object occlusion is promised. The helper adds one native draw per eye, without another full-resolution color target.

C19 owns renderer mode/support/state APIs, the aperture helper, package tests and documentation. Integration owns native session entry/end, transparent clear, complete environment/foreground layer routing, menu theme visibility, Pro entitlement and top-nav SVG. Renderer delivery is not a completed hosted AR feature.

## Milestones

1. COMPLETE — research and minimal design approved. Custom sky/water shaders made a StandardMaterial-only opacity patch insufficient.
2. COMPLETE — strict VR/AR API and native aperture implemented. Session worker d902c2c8 and aperture worker7ababe81 finished their owned files. Hosted AR leave does not end the host session; explicit hosted VR end retains legacy compatibility. QA coder f282ec0b delivered the focused native fixture/runner. All children are finished.
3. COMPLETE — actual public library build, types, full renderer source suite and shared transition regressions passed. Parent jobs765/763 verified the affected paths; normal source suite also passed in coder job764. Public library:1237 modules,4.041MB unminified, SHA2562ac32828b629d759bae46a56c691ba998d573de5b5344689f737a8bc91eb358d. Existing worker_threads externalization and large-chunk build warnings are not failures.
4. COMPLETE for supported IWER boundary — parent job791/R5 exited0. Actual real AR session with alpha-blend, both-eye inside/outside/feather RGBA and premultiplication, world anchoring under translated heading change, foreground surviving closer theme depth, actual native track/two notes/HUD, disable/end and subsequent explicit-gesture VR all passed. Console was empty; no graphics errors were ignored. Fourteen actual eye screenshots and result.json retained locally in .tmp/ar-browser-r5/ and on Spark-a under /home/derrick/aerobeat-c19-ar-dec8/.tmp/ar-browser/.
5. COMPLETE — source714cc5dbce6128eec4fa24eaff44ee29c0efd825 committed and pushed; exact origin review/014-quest-ar-c19 verified and clean. C4 received final pin/API/required guard in native messageb3b6a5e0. Beadale91 closed and Dolt push complete. Final parent full renderer/types/syntax/whitespace checks passed job793. Tracker783072 retains all prior scope/evidence: ar-session-mode passes; ar-theme-aperture keeps its full row pending actual host/hands routing despite supported package pixels passing. Current-build1/28; ever-proven13/28 across all historical C19 lanes, not a product-release percentage. No release or assembled-host claim.

## Mandatory host startup guard

A real built-run failure identified a PlayCanvas2.21.4 startup bug: before the first XR views arrive, one engine path skips the forward view-buffer bind while another still draws. The draw uses a stale64-byte shadow buffer for a forward program requiring564 bytes. This happened before the aperture was enabled, and repeated on VR re-entry. Worker7ababe81 independently confirmed the installed source path.

C4 approved the host guard at15:58: keep XR/application updates running, suppress rendering until the first real update with views, then restore the saved rendering state. Restore on failure/cancel/timeout/end too. The fixture now preserves autoRender/renderNextFrame and blocks new render requests while waiting. The actual host must adopt the same guard; the hosted renderer does not own host rendering settings. See docs/decisions/quest-ar-passthrough.md and .testbed/demo/ar-presentation.html. No engine upgrade, dependency patch or error whitelist.

Failure history is retained, not relabelled: R1/job773 timed out because IWER skipped its install over Brave's native navigator.xr; fixed with forceInstall:true. R2/job774 failed on the startup draw. R3/job782 and R4/job787 used temporary strict GL diagnostics, proved the wrong binding and captured working later pixels; R3 also hit an emulator overlay intercepting the End button. R4 reached all lifecycle checks but failed strict console. R5 removed diagnostics, used the approved startup guard and passed. End uses the real button handler programmatically because ending needs no activation; subsequent VR entry still uses a fresh actual browser click.

## Acceptance and limits

The live acceptance tracker is owned by this session: rows ar-session-mode and ar-theme-aperture. Preserve all prior required rows and historical evidence. The current renderer-package fixture is local-built proof, not assembled-host or installed-device proof. Real tracked hands are host-owned; synthetic foreground demonstrates the layer rule, not physical hand/controller parity.

Installed IWER2.8 supplies symmetric projections. Asymmetric-frustum offsets have source algebra coverage, not GPU proof. Physical Quest2/3 still must check actual passthrough/compositor alpha, stereo comfort and lane turns, hand/controller parity, permission/refusal/re-entry, VR restoration and sustained frame timing. Quest2 passthrough is grayscale. No AR mockup/golden comparison was supplied or invented.

## Test authority and cleanup

C4 delegated Spark-a claim9d6 December8,15:24–23:00ET: CPUs8–15,16GiB, CPU/software rendering, one browser at a time. Actual cgroup effective cpuset8–15 and memory.max17179869184 were verified. Each run used its own bounded user unit with RuntimeMaxSec300. All five runs closed their browser and server; R5 unit inactive/dead and no browser processes verified after collection. Only owned static builds/results remain for review. No new package install, GPU workload, Pico browser, stable0.1.2 change, foreign host edit or publication occurred.

## Next exact action

No remaining owned source work. Documentation/API contract is docs/decisions/quest-ar-passthrough.md. Final actual evidence is .tmp/ar-browser-r5/result.json plus fourteen eye PNGs. Integration must wire all environment/foreground draws and the startup guard before host acceptance. C4 assigns that separate owner. Renderer source pin714cc5db remains the integration pin; this final plan-only checkpoint does not alter its build.
