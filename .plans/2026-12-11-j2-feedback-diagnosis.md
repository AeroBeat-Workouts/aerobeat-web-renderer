# J2 native feedback intersects the playfield

## Decision and scope

J2 only, under C19's approved RC2 visibility plan and Parent-claimed Bead `aerobeat-web-renderer-69s`. Starting renderer `f6fddfc`, branch `review/014-quest-ar-c19`. Diagnosis completed before product edits. Repair only feedback geometry; Parent owns shared layers, README integration and actual-build verification. No browser, server, hardware or deployment is authorized here.

## Exact observed failure: facts versus inference

Derrick reports RC2 webcam admin DailyMix: native Great feedback clips through the playfield. Reported failed tuple: Root `eecf622c`, UI `a740550`, gameplay `44bcfcd`, audio `042` (reported short pin; full pin unverified), renderer `f6fddfc`, HTML `a24602da`, `integration-AApyXIQr.js`. This worker has not inspected the video or reproduced that exact composed session.

Direct source/native-Entity observation: `acquireFeedbackEntity` centers a camera-facing plane at the supplied hit anchor plus existing bounce and camera depth bias, scales its entire rectangular mesh, but never checks its lower extent against the track. The track surface is `gameplayWorldGrid.floorY-.08 = -.8` world units. The model accepts caller-owned Boxer `heightWorldY`, also used as the feedback anchor. At height `-.7`, default tuning, 390 CSS pixels high, FOV48, camera `(0.05,1,5)`, native transforms place a Great plane's bottom at `-.973986864`, below the track. Height `0` is a control with bottom `-.273986876`, safely above it. These are real production staging/native transform calculations without a graphics device, not rendered-pixel proof.

## Expected world feedback

Great/Good/Almost/Miss remain native camera-facing world glyphs in the shared gameplay world. Their visible plane must not penetrate the playfield. Preserve model hit/crossing anchors (including caller-resolved height), hand-side Miss anchors, camera bias, word art/content/colors, 180ms hold plus 170ms fade, bounce/shake, four-label cap, score/judgement, and ordinary world occlusion. No overlay system or blanket depth-test bypass.

## Execution and data path

Caller submits target judgement/tier/progress and optional Boxer height → `buildGameplaySceneModel` → `targetObjects` → `targetPositions` selects actual target height → feedback record retains crossing XY/Z0 (or fixed Miss anchor), caller-time motion and CSS height → `updateSceneObjects` feedback branch → `acquireFeedbackEntity` → pooled root under `gameplayRoot`, billboard rotation from `cameraInWorldRoot`, quad rotated90° around X, scale from `worldScaleForCssPx` → depth-tested, non-depth-writing World glyph. The full quad, not just its center, can cross track Y. Transparent track ordering/depth can expose that physical intersection rather than make the word whole.

## Most likely root cause and alternatives

Demonstrated geometry defect: staging protects neither the billboard's lower edge nor its corners from the playfield. A finite legal low anchor produces an intersection with normal default scale. Large pixel-to-world scale and tilted views can also enlarge its vertical extent. This is a causal source defect consistent with the report; whether it is the exact RC2 trigger still requires the composed run's state/video.

Ranked alternatives:

1. Track/layer ordering or hosted depth makes the defect more visible. Possible, but cannot itself explain the measured plane penetration; changing general layers is Parent-owned and not needed for this geometric correction.
2. Surviving target geometry obscures early Great. Possible during the80ms removal interval; this is distinct from floor penetration and must remain physically depth-tested. Near-contact labels already have `.5` bias versus `.01` for hits.
3. Wrong feedback ownership/content/timing. Existing focused validators pass, model follows the actual supplied crossing height, and no evidence supports replacing native words or changing judgement.

## Previous approaches

The October three-tier change addressed wrong near-contact text/color/anchor, not billboard clearance. Existing `.5` near-contact depth bias clears a target face along the camera direction, not the floor. The December word-visibility API allows a host to replace words but does not repair native geometry and must not be used as suppression here. `f6fddfc` moved the shadow receiver below the authored glass; it did not alter feedback. No J2 repair has been attempted in this lane. Existing feedback tests use ordinary center-row anchors and do not measure native billboard bounds.

## Unknowns

The exact failing RC2 target height, camera, viewport, theme/track transform and moment are unavailable. Parent/467 should replay the actual DailyMix flow, capture native words at low contacts and compare webcam and VR video. This distinguishes floor clipping from target-face occlusion and World transparency ordering. No source assertion establishes that those pixels pass.

## Minimal reproduction and proposed verification

Use a real model `boxing_collider` hit punch with `cell:9`, `heightWorldY:-.7`, `feedbackProgress:0`, `tier:great`, center1000ms, now1000ms. Stage through the real `acquireFeedbackEntity` with native PlayCanvas Entities, ordinary camera/FOV48 and390px height; inspect all four transformed XZ plane corners. Baseline bottom `-.973986864 < -.8`; center-row/height0 control stays clear. Both existing `validate-third-feedback.js` and `validate-four-tier-feedback.js` pass before the repair, demonstrating their prior coverage gap.

Extend the existing feedback validator with those actual model/staging/native transforms. Assert every quad corner stays above track plus a small existing-style surface gap, root/model anchor and X/Z remain unchanged, depth testing remains enabled and depth writes disabled. Exercise pooled reset, different tier/motion sizes, camera tilt/roll and enlarged scale. No browser execution is part of this worker assignment.

## Recommended smallest repair

In feedback staging only, compute the scaled billboard's vertical half-extent from its camera rotation and aspect ratio. Keep the root at its real crossing plus existing camera bias. Translate only the quad child upward in gameplay-world Y by the overlap plus a `.006`WU surface gap, converted into root-local coordinates. Reset the child offset every reuse so ordinary labels remain exactly where they were. This separates intersecting geometry rather than bypassing physical depth; no scoring/model anchor change or general layer change is needed. Full-plane clearance is conservative about transparent glyph margins and avoids clipping the outline. Parent should validate actual low-hit readability and placement in webcam and VR before claiming acceptance.

## Adjacent regression diagnosis before revision

Parent identified that the first clearance repair incorrectly treats the default flat track top `-.8` as universal. Actual XR model track placement consumes `frame.xrTrackJoin.trackY`; the reported shoulder1.45/cell.4 case has top `-2.6225`. `trackSurfaceY` and `buildTrack` directly confirm that the current model's `kind:track` object position Y is authoritative. A feedback plane between these two heights can be safe in XR yet incorrectly lifted toward the flat floor. The first validator exercised only default flat track height, so it missed this regression.

Smallest correction: forward the current objects' track position Y only in feedback dispatch, cache it with that frame's word record for paused visibility restoration, and use that explicit surface in feedback clearance. Keep the existing flat value only as a compatibility default for direct staging without a model track. No receiver/layer/shadow edits or duplicated XR calibration equations. Verify model-generated lowered track, safe low label without lift, an intersecting low label, same pooled glyph across floor changes, and hidden-frame paused restore using the latest cached track. Actual XR pixels remain unverified.

Revision result: feedback dispatch now reads `kind:track.position.y` from the same current model object list and passes it into staging. The word-only paused-frame cache retains that surface; `setFeedbackTextVisible(true)` restores against the latest frame's track rather than a static or stale floor. The flat `-.8` remains only the direct-staging compatibility default. Existing validator now constructs a model with the supplied lowered XR track `-2.6225`, proves no lift for a safe `-1.6` contact, proves full-plane clearance for a penetrating `-2.5` contact, switches the same pooled word flat→XR→flat→XR, and restores both latest hidden-floor states. All pass. No generic setup/layer/shadow changes were needed.

Revision checks all exit0: `node scripts/validate-four-tier-feedback.js`, `node scripts/validate-third-feedback.js`, `node scripts/validate-renderer-facade.js`, `node scripts/validate-boxing-height-world-y.js`, `node scripts/validate-gameplay-lane-frame.js`, `npm run check:types`, `npm run check:jsdoc`, `git diff --check`. These remain source-only. Parent owns full suite, actual webcam/VR replay and publication.

## Source repair and validation result

Initially implemented only the floor-clearance calculation inside `acquireFeedbackEntity` in `src/renderer-facade.js`. `src/gameplay-scene-model.js` is unchanged: all scoring-derived anchors, word records, timing and limits are retained. The glyph root remains at the actual crossing/bounce/depth-bias position. Only intersecting child geometry receives the minimum upward clearance. Safe pooled reuse resets its offset to zero. Depth test stays on, depth write stays off, and no general layers/setup/warmup/transition methods were edited.

Extended the existing `scripts/validate-four-tier-feedback.js` with actual native Entity transforms from production feedback staging: legal low Boxer Great, all four tier examples, scale1/1.2/4, four camera orientations including roll, full-plane corner bounds, fixed roots/XZ, physical depth flags and pooled safe reset. Baseline reproduction used native transforms before this repair; a fix-removal counterfactual was not run.

Commands actually executed, all exit0 (source-only):

- `node scripts/validate-four-tier-feedback.js`
- `node scripts/validate-third-feedback.js`
- `node scripts/validate-renderer-facade.js` (unmodified Parent-owned validator)
- `node scripts/validate-boxing-height-world-y.js`
- `node scripts/validate-gameplay-lane-frame.js`
- `npm run check:types`
- `npm run check:jsdoc`
- `npm run check:imports`
- `npm run check:components`
- `git diff --check`

No browser/server/device/model/AWS command, child reviewer, Git stage/commit/push, or peer message was used. Concurrent J1 edits are visible and untouched. Full package/source suite, supplier publication and README summary remain Parent-owned. Source-only checks do not pass actual webcam/VR acceptance or establish exact RC2 causation.

Next actual-build check: Parent/467 integrates this supplier slice into the normal RC build and replays real webcam admin DailyMix plus VR with native words enabled. Record low-height contacts throughout hold/fade, ordinary center-row labels, both hands/guard midpoint and pooled reuse. Confirm complete glyph/outline above the track, unchanged anchor association and normal physical note occlusion; inspect whether any remaining clipping is instead target-face or layer ordering. Obtain new independent artifact review on those actual videos. Do not claim that this worker's native corner checks prove pixels.

## Debugging record

```text
Problem: J2 native feedback intersects playfield.
Observed symptom: Derrick's RC2 Great report; native staging reproduces bottom -.973986864 below track -.8 for legal Boxer height -.7.
Root cause: feedback plane placement ignores scaled billboard corner extents relative to track (demonstrated source geometry; exact RC2 trigger unconfirmed).
Evidence: targetPositions/targetObjects -> acquireFeedbackEntity; native Entity corner transform reproduction; baseline feedback validators green despite intersection.
Failed approaches: no J2 attempts; previous tier/bias/visibility/receiver changes do not constrain floor clearance.
Corrective action: feedback-child-only minimal upward clearance, preserving real model/root anchors and physical depth.
Verification test: extend existing four-tier source validator with native plane corner bounds and pooling/depth controls; Parent runs actual webcam/VR videos.
Related files/components: src/renderer-facade.js feedback staging; scripts/validate-four-tier-feedback.js; unchanged model anchors.
Remaining uncertainty: exact RC2 contact/view; composed pixels, hosted transparency, VR and independent review remain Parent/467 duties.
```
