# Keep the approved transition cue visible in webcam Play

Status: in progress; bounded original webcam Mixed correction. Parent Task Lead71, assembly task aerobeat-web-assembly-vzbl.18. Owning Bead aerobeat-web-renderer-1nb. Existing review ref review/mixed-engine-cues, no public/foreign Integration edits. Maximum goal rounds: Maximum safe integer (parent goal).

## Current decision and next check

Correct the observed flat-camera clipping, then let the parent rebuild the affected private assembly with the other13 pins frozen and run its existing real raw-camera check. Do not repeat completed .17/public/V6 verification. Keep the same art, scene, camera, headset, note geometry, animation, depth and VR world placement. No new visible control or configurable cue placement.

## Observed failure and cause

Actual frozen assembly999/SDKe0/renderer88 case20261205T053301Z-3308291 produced two genuine playing GPU images, `native/01-boxing-playing-gpu.png` and `native/02-flow-playing-gpu.png`, under the parent .mixed-independent-authored-review-71/spark-selections-71 lane. Both large cue circles cross the top of the1280x720 viewport; part of the BOXING icon is missing. This is not a golden pass.

transition-sign-component.js41 puts every cue at world `localY=10*scale`. That XR-oriented clearance is also applied to the normal48-degree flat camera. The sign therefore lies too high for that view. Native renderer-facade.js368 already owns actual XR presentation state and calls this component. Use that existing distinction to restore the previous floor-safe4.25×scale anchor for flat view, keeping XR at10×scale. The prior4.25 source was raised globally only to clear the XR-native score HUD (existing transition-signs-v6 decision, line47). Flat camera does not use that XR HUD. Verify actual camera containment rather than assuming the projection. Do not move the camera, follow the head, clamp every frame in screen space, add a placement framework or alter the approved art.

The separate camera seek/resume countdown stall was observed once but the next unchanged product run passed all eight windows, natural playback and lifecycle. It is not this renderer task. The45s raw observer still had no qualifying score hit; this recording is not guaranteed to hit the Hard chart. Preserve that honest failure/gap. Renderer cannot change scoring, tracking or time.

## Tasks and acceptance

1. Claim the owning renderer Bead; inspect README/current clean source. Checkpoint this plan before code.
2. Make the smallest context-aware world-anchor correction, using renderer-owned actual XR state. Keep VR's previous placement and all timeline/art/depth behavior exact. Add focused existing-test coverage for flat visibility/context and unchanged XR placement.
3. Update the affected README/decision note. Run relevant existing cue tests and syntax/diff checks; no unrelated whole suite or new proof framework.
4. Parent reviews the diff, pins the new renderer in its own assembly, builds with13 frozen dependencies and performs the existing actual raw-camera Mixed check. Full circle/labels must fit all captured native windows with no scene/camera/body forcing. Report any scoring gap separately, not as a renderer pass or original installed acceptance.
5. Commit/push source and documentation; close only the bounded renderer task after parent verifies the real result. Original six rows remain unpassed; no normal-menu/physical/installed/golden promotion.

## Design truth

The existing approved Aqua V6 artwork and durations remain binding: existing docs/decisions/transition-signs-v6.md and parent approved8a155b34 mockup. This is a correction to fit that same cue in its already-supported flat view, not a redesign. Preserve source asset/token parity. Parent supplies actual native fit captures and explicit residuals; do not relabel these as accepted production goldens. Existing approved VR placement is unchanged.

## Focused diagnosis (worker session175dff82)

- Exact observed failure: parent native BOXING/FLOW circles clip at the top of1280×720 camera Play. Expected: the same approved cue fits flat Play while XR keeps HUD clearance.
- Execution path: normal renderGameplayScene → syncTransitionSign → TransitionSignComponent.update → root local position. The facade already owns `xr.presenting`; standalone XR sets it after session start and hosted XR sets it in startHostedXrPresentation.
- Root cause: update uses10×distance scale unconditionally, carrying the XR HUD clearance into flat rendering. Earlier4.25 placement was raised globally for XR HUD overlap, not a flat viewport failure. Camera/art changes are unsupported alternatives; neither is needed to split this fixed anchor.
- Verification/fix: forward Boolean(xr?.presenting) internally; assert flat4.25 and XR10 in the existing recorded production-method validator, including hosted flat, pending XR, standalone XR, hosted XR and return-to-flat states. Keep depth/scale/time/art exact. Native fit remains parent pending; source math cannot prove actual containment.
- Minimal reproduction: play an authored BOXING/FLOW cue in the parent's frozen raw-camera1280×720 build. No new local browser/hardware/build is authorized for this worker.
- Debugging record: Problem=flat cue clipping; symptom=top circle/icon cut off; cause=global XR-height anchor; evidence=parent captures and component line41/facade state; failed approach=global4.25→10 for XR HUD; action=context-only anchor split; test=existing sign/lane/model validators; remaining uncertainty=parent rebuilt native fit and scoring gap.

## Resume

Source correction ready for parent review on detached HEADa6ad5df; no worker commit/push or branch switch. Bead1nb remains in_progress under session-175dff82-1cbf-4fdd-86c1-e30e6d51dc0b pending parent actual camera result. Tasks1–3 are complete source-only; tasks4–5 belong to parent integration/QA/commit, not this worker.

Changed: component internal boolean and fixed4.25/10 anchor, facade forwarding existing actual XR state, focused validator coverage, README and decision note. No art/assets/dependencies/SDK/camera/world/scene or durations changed. No observed source blocker or new placement/detection complexity; no unrelated cleanup is needed.

Checks passed (exit0): `node scripts/validate-transition-sign-source.js` (exact native artwork/palette/labels and3792 vertex tint roundtrips; flat/pending/private/hosted/ended XR anchor routing); `node scripts/validate-transition-cue-model.js` (1515 exact V6 pose comparisons plus custom Boxing duration); `node scripts/validate-gameplay-lane-frame.js` (native Entity/Mat4 lane/HUD transforms); `npm run check:types`, `check:jsdoc`, `check:imports`, `check:components`, `check:console`; `git diff --check`. Existing sibling .mixed-direction-plan V6 reference resolved without an environment override. No browser/GPU/build/hardware/fidelity/installed acceptance run or claimed.

Next executable step: parent reviews/integrates this uncommitted diff, pins the corrected renderer, builds the private assembly with13 other pins frozen and runs its existing raw-camera Mixed check for full circles/labels in all native windows. Parent owns actual camera containment and the separate existing no-score observation. Do not close1nb until that result; do not edit frozen roots, birthday39/ONE49, or original .18 status.
