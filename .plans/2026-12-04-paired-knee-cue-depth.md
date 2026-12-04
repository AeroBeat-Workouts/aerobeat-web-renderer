# Paired knee cue depth repair

Status: bounded source repair complete; parent native visual reproof pending. Owner: original renderer lane under C19. Bead: aerobeat-web-renderer-g21. Parent actual-visual bug: aerobeat-web-assembly-cj4yw.5.

## Current decision and next check

Keep every calibrated position, scale, hand requirement and helper clock unchanged. Give the right shield of a supplied two-hand cue a small native raster depth bias, restoring authored material depth state when the pooled entity is reused. This separates coincident raster surfaces without moving user targets or disabling physical depth testing/writing. Source checks pass for both repairs below. Next actual check: parent normal build of the final combined pin, then paired camera/VR pixels and strict VR console gate. Parent owns those results. No browser, remote machine, install or publication work in this assignment. Commit/push only these owned changes on existing fix/vr-boxing-height.

## Diagnosis (before code changes)

### Exact observed failure

Inspected actual camera twohand-seated preparation PNG (SHA-256 1673e96dfdf8a03840b00ca8084ae92584a30b3bae8f47dca1d4b319ed644d9e) and VR Both/Normal preparation PNG (88ed3b562aed48e949fa397b0f4e5373f9299643bc26d6e29ad6f3644884fd2e), under the parent app's ignored .tmp/knee-clock-r3 and .tmp/knee-vr-r1. Camera shows blue/green triangular fragments and broken overlapping inner shield edges. VR shows the same paired overlap. Singleton cleanliness and functional hits are parent-reported, not new source acceptance.

### Expected behavior

Two supplied hand cues keep their true pickup coordinates and intact shields wherever their meshes overlap. Single-hand data must still draw only the supplied hand. No timing, scoring, reach, placement or safety change.

### Execution path

Caller supplies getKneeHandSequenceView and trails. buildGameplaySceneModel → kneeHandSequenceObjects emits two size-1 copies of the same guard GLB, same orientation and z=.45. renderGameplayScene → updateSceneObjects → acquireAssetEntity creates per-instance material clones under the existing worldRoot. applyAssetAppearance retains authored opaque depth testing/writing; applyDrawOrder orders meshes but does not separate equal-depth surfaces. The translated copies intersect in screen XY and have coincident face planes.

### Most likely root cause

Coplanar overlapping duplicate shield surfaces compete in the depth buffer (z-fighting). Both instances use identical source geometry and unchanged Y/Z/orientation; only X differs. Pinned GLB inspection confirms one shield mesh, no transformed node, and the three structural/fill primitives sharing bounds X ±.36, Y ±.41, Z −.15..+.01. Reusing these planes at equal Z creates equal-depth triangles across the overlap. Draw order cannot reliably resolve floating-point depth differences across differently translated triangulations. The fracture follows triangle edges, not the semantic hand trail.

### Alternative hypotheses

1. A shared tint material is being mutated: less likely; facade clones each instance's materials and the non-overlap portions have the correct separate colors.
2. Trail penetration: trails cross near the tips but cannot explain large blue/green triangular fill regions across the shield overlap.
3. Corrupt art or wrong cue position: singleton is reported clean and the exact same pinned asset works elsewhere; no evidence supports replacing art or moving calibrated pickups.

### Why previous fixes failed

No previous repair of this visual defect exists in this lane. The initial source model tests protected helper positions and did not inspect actual overlapping pixels. They therefore missed raster depth competition; they were not native visual acceptance.

### Unknowns and minimal reproduction

Minimal affected state: active two-hand sequence with same-height cues separated by less than the .72 WU shield width, size1, z=.45. Actual camera/VR captures already show it. Exact GPU depth precision and post-fix pixels remain unknown without parent rebuild/reproof. Source tests cannot resolve that unknown.

### Proposed verification and recommended fix

Protect unchanged model pickup/trail/endpoint geometry. Assert only paired right cue carries a small negative native polygon offset; singleton, left cue and unrelated art keep authored state. Exercise production material application and pooled reuse with actual PlayCanvas StandardMaterial objects, preserving depthTest/depthWrite and immutable source materials. Existing renderer source suite protects unrelated paths. Parent must then inspect new actual paired camera/VR preparation pixels; this distinguishes the leading raster-conflict hypothesis from art corruption. Use depthBias −4 and slopeDepthBias −1 only for paired right cue, via existing material raster state. PlayCanvas forwards these to WebGL polygonOffset(slope, units). These are raster units, not world position or collision geometry.

## Tasks

1. Complete: inspect README, parent plan, clean current branch23c17c2, real images, native model/material path and pinned GLB.
2. Complete: minimal paired-cue raster bias and pooled reset, focused existing regression.
3. Complete: source checks and documentation. Commit/push this coherent four-file slice on the existing branch; exact commit/tree returned in Bead and parent handoff.

## Source results and integration handoff

PASS (exit0): node scripts/validate-knee-visuals.js; npm run check:types; npm run check:renderer (all17 existing Node scripts); git diff --check. Focused regression asserts unchanged paired pickup XY/Z/scale, zero bias on either singleton, no bias on endpoints/trails/progress, preserved native depthTest/depthWrite, immutable source materials and reset to authored biases when a paired shield pool slot becomes a singleton/ordinary guard. Production material check uses actual PlayCanvas StandardMaterial clones, not pixels or a GPU result.

Changed files: src/gameplay-scene-model.js, src/renderer-facade.js, scripts/validate-knee-visuals.js and this plan. No shared helper, gameplay, assembly, input, timing, safety, art, asset bytes or target placement changed. No extra renderer/layer/world/UI option. The facade applies raster state only to guard asset instances and resets it on each ordinary/singleton reuse. No browser/build/remote-machine/hardware claim/install/publish action was performed. Git push is the explicitly authorized source delivery only.

Next actual check belongs to C19: integrate the new renderer pin into a normal app build, then recapture paired preparation in camera and VR and compare intact fill/edge overlap while retaining singleton and native scoring checks. Keep assemblycj4yw.5 open until that result. This source pass does not prove the visual bug fixed in a native framebuffer.

## Debugging record

Problem: paired upper-body knee cue shields fracture in real preparation frames.
Observed symptom: blue/green triangular fill/edge conflict only in overlap.
Root cause: equal-depth duplicate shield faces compete after XY translation (source-grounded diagnosis; actual repaired pixels pending).
Evidence: two real camera/VR images; model identical Z/orientation/size; GLB shared face geometry; native clone/depth path.
Failed approaches: none for this defect; initial pure model tests did not cover raster state.
Corrective action: small paired-right native polygon offset, no world target movement; reset on pooled reuse.
Verification test: existing knee regression + source scaffold; parent actual new-build paired camera/VR check.
Related files/components: gameplay-scene-model.js, renderer-facade.js, validate-knee-visuals.js.
Remaining uncertainty: actual new-build pixel result and device precision/comfort remain parent QA.

## Added bounded repair — own XR HUD repeated readback

Approved by C4 through C19 after frozen run completion. Bead aerobeat-web-renderer-5in. Existing paired-cue repair is committed/pushed as 1cdf4635b40f9e6ee38434c3ef560fb6b28dd4fe. This additional commit makes the same review branch's final pin contain both source repairs.

Pre-edit diagnosis: parent reports actual VR case FAILED on the Canvas2D repeated-readback hint despite one native good50; five remaining cases were not run. Source trace confirms our xrHudContext requests getContext("2d") without options. syncXrHud compares a changed text key, calls drawXrHudCanvas, then getImageData, texture.lock().set(pixels) and unlock. Score0→50 therefore reads again. syncXrDevPanel uses the same helper and repeated readback. This is our owned context path, not grounds for a third-party warning exemption. Flat HTML HUD is not this path. Source alone cannot prove which browser message disappears after rebuild, but it directly confirms the relevant owned repeated-readback call chain.

Expected: contexts that are intentionally repeatedly read back request willReadFrequently:true from their first 2D acquisition. Minimal fix: pass that option in xrHudContext and update its JSDoc structural cast. No console policy, warning whitelist, driver, rendering content, timing, judgement or safety change. No previous fix attempted for this finding. Alternative third-party origin is not needed to decide this owned defect; parent retains actual runtime origin/reproof responsibility.

Verification before acceptance: extend the existing facade HUD test to exercise syncXrHud and syncXrDevPanel through changed and unchanged keys with a captured canvas context request. Assert option on every acquisition, repeated changed-key pixel reads/uploads and no read on unchanged key. This is a source regression with instrumented canvas/texture boundaries, not a native browser result. PASS exit0: node scripts/validate-renderer-facade.js; node scripts/validate-knee-visuals.js; npm run check:types; npm run check:console (strict policy unchanged); npm run check:renderer (all17 Node scripts); git diff --check. The existing facade test now exercises both production sync methods through Score0, unchanged0, changed50, unchanged50, changed75: exactly three context acquisitions, reads and uploads per canvas, each acquisition requesting willReadFrequently:true, and transferred pixel sentinels verified. No native visibility or browser hint disappearance is inferred from this instrumented source test. Changed files for this addition: renderer-facade.js, existing validate-renderer-facade.js and this plan. Parent must normal-build the final combined pin and run actual VR again; old actual VR case remains FAIL.
