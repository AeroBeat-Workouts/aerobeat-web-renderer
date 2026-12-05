# Round4: anatomical skin diagnosis before product edits

Source baseline: renderer6349fcd. Owning approved plan: assembly `.plans/2026-12-04-ghosts-round4.md`; Bead0rkgj remains parent-owned. Evidence below is source buffers plus the production PlayCanvas null-device updater, NOT rendered acceptance. No product edits preceded this diagnosis.

## Exact Observed Failure

Human rejected the actual body: hips follow arms, hands enter the torso, Flow posture is wrong and body follow-through is absent. The first two can coexist with correct logical hand nodes. An isolated production-palette probe establishes an actual skin defect: vertex1354 at(-.342053711,1.522099972,.0007), dominated by pelvis, carries44.2603737% left-forearm weight. Moving ONLY forearm11 by+1WU X changes its skinned X by.442603719WU while pelvis/leg matrices remain fixed. Hip-core vertex1450 carries17.7105308% right-forearm weight. Thigh vertex956 carries47.3320186% right-hand weight.

A separate actual actor probe with head(1.5,2.95,0), Flow tool roots(.55,2,-.2)/(2.45,2,-.2), identity rotations and unit scale puts authoritative hand nodes at(-.86,2,-.2)/(1.04,2,-.2). Nearby actual skin vertices deviate by up to.5053/.5611WU from their hand-only transforms. That spatial selection also includes thigh vertices: it demonstrates the anatomical ambiguity and does NOT assert every selected vertex belongs to a hand.

## Expected Behavior

Hip/leg vertices must have ZERO arm/hand influence. Hand skin must follow its authoritative wrist/hilt frame, not nearby thighs or pelvis. Shoulder/elbow transitions may blend adjacent anatomical bones only. Both treatments must use exactly the same positions/weights/rig, under6,000triangles,0maps,1body draw per view. Raw head/tool anchors and quaternions, arm calibration and one-argument setGhostFrame remain authoritative. Correct anatomy still requires actual rendered/movie checks and the separate parent/A0 silhouette loop.

## Execution Path

`generateGhostBodySurface()` builds an implicit union from anatomical volumes. `skin(p)` scores ALL16bone volumes with `exp(-distance²/.0072)`, chooses global top4, and normalizes, without semantic restrictions. Hanging forearms lie beside pelvis, hands beside thighs. Their weights leak across anatomy. Triangle and particle arrays share the same contaminated values. `GhostBodyRender` uploads UINT8 ATTR8 joints/FLOAT32 ATTR9 weights; `update()` builds `part.localTransform * inverseBind`; vertex GLSL sums the four indexed palette matrices. Thus an isolated arm matrix moves pelvis/thigh vertices directly, independently of the pose solver.

The actor's body follow is currently an instantaneous bounded function of hand midpoint/head, not a time-based lag/spring. Flow uses a narrow fixed stance and little knee flexion; neither source tests nor normalized weights establish resemblance to the selected squat concept.

## Most Likely Root Cause

**Established:** global proximity weighting permits anatomically invalid influences. In the262vertex hip-core region(absX<=.30,1.32<=Y<=1.70), moving arms10..15 alone by+1WU X moves164vertices, max.177105304WU. Pelvis-dominant vertices move up to.443861473WU; leg-dominant vertices up to.511983395WU. Actual production upload readback exactly matches source joints/weights for both meshes, with zero mismatches. This is not merely a part-node observation.

**Geometry concern requiring correction/verification:** hands/forearms are very close to pelvis/thighs in the bind shape; coarse implicit-surface interpolation may create ambiguous near-contact vertices. Restricting weights alone does not prove clean dynamic separation. A separated A-pose bind shape with explicit bone frames avoids assigning anatomy by global spatial closeness.

## Alternative Hypotheses

1. Bind/inverse mismatch: contradicted for the isolated defect. All16products match identity within3.085e-7; max rest reconstruction error2.159e-7WU, vastly below observed.17–.51WU skin movement.
2. Palette/index/upload permutation: contradicted by actual actor names0..15, matching volume/export IDs and mesh stream readback. Editing node11 changes slot11 ONLY; node15 changes slot15 ONLY. Joint streams are UINT8, normalize=false; weights FLOAT32, normalize=false.
3. Intended torso follow: cannot cause the isolated result because all non-arm transforms are held at bind. It still independently needs natural temporal follow.
4. A pose-solver/geometry error may additionally produce intersections or wrong silhouettes. Not excluded; investigate actual posed surfaces/concept matches after the weight fix, without moving recorded tools to hide errors.

## Why Previous Fixes Failed

Arm-bind recentering fixed mesh centers relative to logical grips but left global crossweights unchanged. GPU attribute-slot repair fixed visibility, not anatomy. Particle contrast changes fixed an effect/readability target, not body geometry. Existing body tests PASS normalized weights, bind inverses, topology and exact treatment equality; existing actor tests PASS logical endpoints/quaternions. Neither asserts anatomical influence eligibility or isolated-arm invariance of actual hip vertices. Passing them was compatible with the demonstrated defect.

## Unknowns

- Which remaining dynamic intersections arise from skin topology versus supplied impossible tracking? Resolve with actual deformed-surface/authoritative-tool views and original recordings, not node markers alone.
- Exact concept silhouette fit, camera/segmentation and IoU are unknown. A0 owns actual matched-camera iteration; both concepts requireIoU>=.90 and retained iterations.
- No GPU render of a corrected skin exists yet. Parent must pin/build the earliest coherent fix and inspect real body pixels, hands/hips, both treatments and original fast-motion clips.
- Temporal follow settings need song-clock pause/seek tests and actual movie review. Raw pose accuracy is not a substitute for natural secondary motion.

## Minimal Reproduction

At this baseline run `node scripts/validate-ghost-body.js` and `node scripts/validate-ghost-frame.js`: both PASS despite the defect. Instantiate production GhostActor on PlayCanvas NullGraphicsDevice, set all sixteen bone nodes to their bind TRS, call `body.update(parts,1)`, and CPU-evaluate the exact shader LBS equation over actual surface buffers. Translate only node11 by+1WU X, update again, and compare actual vertex1354. Its X shift is.442603719WU. Rotate arm nodes90degrees about Z as an independent control: hip-core vertices still move by up to.046931469WU. No actor setFrame/follow or root transform is needed.

## Proposed Verification

Keep bind/inverse and actual upload ordering checks. Add a regression that skins real semantic hip/leg vertices with isolated arm-only translations AND rotations while other palette matrices remain identity; displacement must be near float precision, with exact0 arm weights. Verify bind/rest reconstruction and the same deformed triangle/point positions. Verify hand-owned vertices depend only on their hand bone and sit around the authoritative hand frame. Render the actual baseline early; source tests alone cannot prove anatomical silhouette or no penetration.

## Recommended Fix

First replace global nearest-four influence selection with explicit anatomical ownership and adjacent-bone-only blends; no hip/leg vertex can receive arm influence. Keep hand skin rigidly in its recorded hand frame. Rebuild a safely separated anatomical bind shape with consistent bone frames as needed, rather than disguising errors with masks or moving controllers. Commit/push the corrected skin baseline early for parent's actual build. Then expose minimal profile/concept-pose/solid-mask controls for A0 and add bounded inferred body lag/spring using original song time, freeze at equal time, reset at seeks, leaving raw head/tool data untouched. Retain the same actual body surface for both existing effects.

## Debugging Record

```text
Problem: Anatomically invalid production skin; rejected body and missing follow-through.
Observed symptom: Isolated arm-only palette motion deforms real hip/thigh vertices by .17–.51WU.
Root cause: Global proximity top4 weights cross anatomical regions.
Evidence: v1354 forearm weight .442603737 -> .442603719WU X movement; bind errors ~1e-7; exact mesh upload readback; only requested palette slots change.
Failed approaches: Bind recentering, GPU slot visibility repair and particle contrast did not change anatomical eligibility.
Corrective action: Semantic anatomical weights; separated bind anatomy/frames; preserve raw anchors; then song-clock body follow.
Verification test: Actual deformed HIP/leg invariance under isolated-arm matrices; bind/rest; hand surface; real parent GPU/concept/movie checks.
Related files/components: ghost-body.js, ghost-body-render.js, ghost-actor.js, ghost-pose.js, renderer-facade.js, validate-ghost-body.js, validate-ghost-frame.js.
Remaining uncertainty: Corrected GPU pixels, actual dynamic intersections, concept IoU, natural follow-through and Quest review remain unproven.
```

## Actual GPU follow-up: profile topology and neck cancellation

On December5 at00:08ET the parent supplied the actual Flow and Boxing GPU masks from the immutable59e137d build. Both images and result.json were read. They show a long hip-to-right-arm triangle tether and a needle-like neck. The JSON explicitly labels this a production-GPU boundary capture, not silhouette acceptance. The semantic-weight pass therefore did not establish the required silhouette correction.

Two further concrete failures are established before their correction:

1. Profiled rendering: GhostBodyRender accepts a generated surface but uploaded ghostBodySurface.indices instead of that surface's indices. For chestWidth1.06, the default has15,252indices while the provided profile has15,480 and different topology. Vertex/skin stream equality alone missed wrong triangle connectivity. Fix the upload and assert actual GPU index-buffer/primitive counts and all packed streams match the provided CPU surface, including no arm/lower-body bridge in those ACTUAL uploaded triangles.
2. Neck basis: the actual parent fixture (`src/review/ghosts-fit-fixtures.js:17`) and production actor both construct the neck from head underside DOWN to chest, but its canonical bind local+Y points UP. The stored59e neck palette is diag(-1,-1.2,1),Ytranslation5.772. Actual old vertex2402 has neck weight.500398517 and torso weight.497788817: the opposing Xaxes reduce its lateral scale to-.000797051 (99.92%collapse). Keeping position/scale and changing ONLY neck orientation upright preserves its original X instead. This explains needle pinching without guessing or moving any raw pose. Reverse ONLY the inferred neck endpoints, keep the neck bound from chest to the head underside, and bound vertical body lag so a quick crouch cannot invert that segment again. Parent must make the same endpoint correction in its owned fixture; this renderer lane does not edit assembly.

The separated6b42e bind already removes the old near-contact arm/hip surface bridge; the59e images predate that geometry change. The corrected profile index path and upright neck still require a new actual GPU capture. No actual silhouette/IoU pass is inferred from these source corrections.

## Implemented correction and source verification

The first semantic-weight baseline was committed/pushed as59e137d before secondary-motion work. It retained the original5,372triangle geometry while proving zero arm-only deformation on1,416 lower-body vertices.

The subsequent source revision rebuilds a separated A-pose with genuine rotated segment bind frames. Default geometry is2,544vertices/5,084triangles, one closed connected genus-zero surface. No triangle bridges arm ownership to hip/leg ownership. Eighteen bounded anatomical-profile cases pass; the largest measured sample has5,728triangles. The production body renderer now consumes each profile's actual surface/inverse binds. Runtime profile scales also apply to the corresponding bones so inverse binding does not cancel the fitted dimensions.

Updated actual production palette/stream regression:14 isolated-arm translation/rotation cases leave all1,271 anatomical hip/leg vertices and227 spatial hip-core vertices invariant (maximumdelta EXACT0). Seventy-one hand-owned vertices use their own authoritative hand matrix. Bind identity error3.085e-7; actual uploaded rest reconstruction error2.158e-7WU. Shader and particle buffers still deform identically.

Leg inference now solves fixed-length knees to an inferred floor-relative ankle target, so a modest head crouch bends reachable legs instead of translating soles upward. This is cosmetic floor inference, not measured feet. Critically damped inferred body motion advances only after the current original song time arrives; equal time freezes, backward time or>=250ms gaps reset. Explicit small forward seeks use resetFollow(). No-clock staging and concept diagnostics snap without inventing elapsed time. Raw head/tool positions, full rotations, hilt alignment and the original arm solver's numerical output remain unchanged.

Private fitting controls expose pure profile generation, production actor profile/stance settings, actual16bone world matrices, and an opaque-white triangle pass on the EXACT production GPU skin/packed attributes. It is review-only, not a third treatment. Actual GPU captures are still required; a null-device test of packed inputs or shader text does not establish pixels.

Validation: PASS full `npm run check:renderer`, `check:types`, `check:jsdoc`, imports/components/console checks, and whitespace. New checks include13 spring cases,11 leg cases (including a2,000-result bit-exact arm baseline),11 production null-device follow/profile/mask cases, actual deformed head-width growth and world-LBS equivalence. Full `npm run check` is NOT green in this checkout: existing asset verification stops with ENOENT for `assets/gameplay/0.0.13/inventory.v1.json`; the gameplay asset payload is absent. No unrelated asset files or gates were changed. The affected renderer gate was run separately and passed.

Next genuine boundary: parent pins/builds this renderer and captures actual GPU Flow/Boxing concept masks at fixed1024-square cameras using one profile, then retains masks/overlays/IoU/per-limb results. BothIoU>=.90, original-source fast-motion separation/follow-through, both treatments, full game and Quest review remain unproven here. No browser or hardware context was assigned to this source lane.
