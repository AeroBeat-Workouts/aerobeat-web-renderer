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

## Resume

Next: checkpoint/claim, then one focused coder correction. Parent owns the actual private build and camera result, including the existing negative scoring observation. Do not edit frozen build roots or birthday39/ONE49.
