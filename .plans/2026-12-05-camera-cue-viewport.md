# Keep the approved transition cue visible in webcam Play

Status: complete for bounded1nb functional-local cue fit; original .18 and broader acceptance remain parent-owned. Parent Task Lead71, assembly task aerobeat-web-assembly-vzbl.18. Owning Bead aerobeat-web-renderer-1nb. Existing review ref review/mixed-engine-cues, no public/foreign Integration edits. Maximum goal rounds: Maximum safe integer (parent goal).

## Completion: functional-local fit only

Parent actual QA passes bounded1nb on tested product renderer `29dc9f5d92d78257a852490ddca1c786203d324b` (tree4244be8), assembly07e42721/SDKe0 with other dependencies frozen. Normal1380/private28 checks passed. Case20261205T070426Z-3362367 under `/home/derrick/.dsh/projects/aerobeat/.mixed-independent-authored-review-71/spark-selections-71/` contains eight `native/result.json` captures with signBounds: all eight native GPU cue windows fit1280×720. Derived minimum edge clearance is59.167549px (Flow); Boxing margins are124.881840/125.721579px. Parent viewed `native/01-boxing-playing-gpu.png` and `native/02-flow-playing-gpu.png`: complete crown, rim and labels fit above the floor. The source floor clearance remains0.04×distanceScale>0; XR size/height remain exact.

This case also recorded6322 natural frames and a genuine fresh Flow score0→100 (164.9ms evidence age,1.534064s after pixel cut), without fabricated frames, camera/body movement, clock or score. The whole .18 case later failed a separate restart report sampling race (`frozen` versus already-observed `measured`); parent owns that consumer-only correction/final run. It does not invalidate these eight cue-fit captures or authorize renderer changes.

Close only1nb under its worker actor. This is functional-local fit, not golden, fidelity, physical or installed acceptance; no original-scope promotion. This completion commit changes only this plan. Its documentation HEAD is separate from tested product29dc9f5; preserve runtime product29 exactly, with no repin/rebuild or further renderer/V6 verification. Parent continues .18 independently.

## Decision history (superseded pending wording retained below)

Residual QA on renderer76944ed: first BOXING fits; FLOW before Boxing→Flow still clips at top−5.98046px in parent run20261205T063849Z-3353606. Parent inspected the actual native PNG: the crown crosses the edge. Lowering only the centre to3.75 would violate whole-frame floor clearance; reject that tradeoff.

Decision01:54ET, before further code: keep the ENTIRE rim above floor and uniformly render the SAME flat cue at a fixed0.8 context scale around its existing floor anchor. Apply0.8 to the existing distance scale for flat only, so both its4.25 centre and4.2 radius shrink together. Their difference stays positive (0.04×distance scale); no floor intersection is permitted. XR remains full scale with10×distance-scale centre. Worst known flat camera is48deg/pitch−5; the far-distance upper angle becomes atan((4.25+4.2)×0.8/20.2)+5≈23.50deg, inside the24deg half-view, rather than moving/clamping the camera or cue every frame. Actual native QA remains binding, not this calculation.

This is a fixed presentation-fit correction under the original finish/choose-simplest instruction and C4's continue-crown-fix direction. It is a20% flat drawing-size delta, declared explicitly; not a new control, art redesign or approved camera golden. Palette/mesh/texture/labels/animation/depth/note/world-scene/camera stay exact, as does all XR placement/size. The earlier full-size flat assumption is superseded by the observed top/floor conflict; update README/decision and focused source assertions accordingly. Bead1nb stays in_progress. Parent rebuilds/tests only the affected private candidate; no .17/public/V6 rerun or fidelity promotion.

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

## Residual native QA diagnosis (same1nb, renderer76944ed)

- Observed: parent assemblyd0c0c1d1 run20261205T063849Z-3353606 `native/result.json` records FLOW AABB left480.566/right798.165/top−5.98046/bottom312.052 at1280×720. Current mode is boxing_collider, laneYaw0 and HUD null. Parent inspected the PNG and confirmed the clipped crown. The first BOXING cue fits; no fit verdict is inferred from source checks.
- Existing poses explain the asymmetry: renderer default Flow position(.05,1,5), pitch0, FOV48; assembly default Boxing uses y2 and pitch−5 with the same Z/projection. `renderGameplayScene` sets activeGameplayCameraMode from the current model before applyCamera/syncTransitionSign, so the incoming FLOW cue still uses the outgoing Boxing camera. No camera correction is proposed.
- Requested3.75 is not compatible with the literal whole-frame floor constraint. Component frameMesh has outer radius4.2, so its lowest native vertex is `(flatConstant−4.2)×scale`. FloorY is−.72 (track surface−.8). Default config normalSpawn50 + prelude1000ms×.006 yields signZ−60.2 and scale60.2/20.2≈2.980198. At3.75, bottomY=−1.341089: .621089 below the floor and .541089 below the track. At current4.25, bottomY≈.149010. Depth/scale and behind-note rules cannot change under this assignment.
- A constant≥4.2 keeps the whole frame above floor for every supported distance scale; reducing4.25 to4.2 moves only about1.9px given the observed≈318px circle diameter (rough perspective estimate), insufficient for the observed≈6px crown clipping. Smaller constants can preserve floor clearance at particular distances but not all existing farther-target/configured spawn distances. This is an actual source-geometry conflict, not a request for adaptive layout or a new guard.
- Resolved by parent01:54ET: no rim may intersect the floor. Reject3.75/full size; use fixed0.8 flat drawing scale with4.25×effective-scale centre instead (current decision above). XR remains exact full size/10 centre. The earlier full-size flat assumption is superseded, not a new configuration or layout framework.
- Parent separately reports fresh real Flow event338/score rise after ordinary seek192s under the original observer bounds. The prior no-hit observation is historical, not a current renderer blocker. No scoring/input/chart/clock changes belong here.

## Resume: fixed0.8 flat presentation ready for parent QA

Source correction ready for parent review on detached HEAD76944ed; no worker commit/push or branch switch. Bead1nb remains in_progress under session-175dff82-1cbf-4fdd-86c1-e30e6d51dc0b pending parent actual camera result. Tasks1–3 are complete source-only; tasks4–5 belong to parent integration/QA/commit, not this worker.

Changed: component adds only fixed0.8 flat multiplier to existing distance scale using the existing XR boolean; no facade change needed. Focused validator asserts exact flat0.8/XR1 scales and corresponding4.25/10 centres, plus positive whole-rim clearance. README and decision note declare the approved flat size delta; art/assets/tokens/textures/poses/durations/depth/spawn/lane/world/scene/cameras and XR placement/size remain unchanged. No observed source blocker or new placement/detection complexity; no unrelated cleanup or new proof artifact is needed.

Floor reasoning: with d=abs(z)/20.2, flat centre=3.4d and radius=3.36d, so the complete rim bottom=0.04d>0, above floorY=−.72. XR retains centre10d, radius4.2d and full drawing scale. The known48deg/pitch−5 flat far-distance top angle is approximately23.50deg<24deg half-view; this supports the fixed fit but is not actual camera acceptance.

Checks passed (exit0): `node scripts/validate-transition-sign-source.js` (exact native artwork/palette/labels and3792 vertex tint roundtrips; flat/pending/private/hosted/ended XR anchor routing); `node scripts/validate-transition-cue-model.js` (1515 exact V6 pose comparisons plus custom Boxing duration); `node scripts/validate-gameplay-lane-frame.js` (native Entity/Mat4 lane/HUD transforms); `npm run check:types`, `check:jsdoc`, `check:imports`, `check:components`, `check:console`; `git diff --check`. Existing sibling .mixed-direction-plan V6 reference resolved without an environment override. No browser/GPU/build/hardware/fidelity/installed acceptance run or claimed.

Next executable step: parent reviews/integrates this uncommitted diff, pins the corrected renderer, builds the private assembly with13 other pins frozen and runs its existing raw-camera Mixed check for full circles/labels in all native windows. Parent owns actual camera containment and the separate real input/scoring observation (now event338/score rise, not an unresolved no-hit gap). Do not close1nb until that result; do not edit frozen roots, birthday39/ONE49, or original .18 status.
