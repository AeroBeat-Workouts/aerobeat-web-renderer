# Ghost knee and foot fitting: actual838 GPU follow-up

## Exact observed failure

Parent actual GPU fit003 iteration000 scores Flow.747616/Boxing.756237, not the required.90. Both1024-square comparison composites were read. Neck/tether are fixed; white geometry still has sharply narrowed knees, small sock-like feet and insufficient rounded shoulder cap height. The parent owns pose/camera fitting. These are anatomical surface/deformation changes only, not pose substitution.

## Expected behavior

One shared unisex profile must retain full joint volume under inferred movement, expose meaningful3D fitting dimensions and preserve raw head/tools, fixed segments, exact shader/particle skin streams, below6000triangles, one body draw and zero maps. Actual GPU silhouettes remain the acceptance boundary.

## Execution path

The parent fixture independently rotates thigh/shin local+Y toward their downward endpoint vectors. Production GhostActor.limb uses the same independent shortest-rotation construction. GhostBodyRender multiplies each actual local transform by inverse bind; GPU linear-blend skinning averages those matrices at shared knee vertices.

## Most likely root cause

Actual uploaded positions/joints/weights match generated source exactly. Re-evaluating their palette matches diagnosticSkinnedPositions within2.91e-7WU. Individual thigh/shin transforms preserve dimensions, but relative full rotations are133.176deg Flow/94.483deg Boxing while physical axis bends are only47.819/31.118deg. Their half-weight blended matrices have transverse scales.397336/.678911, versus.914186/.963354 for untwisted physical bends. Actual vertex599 has thigh/shin weights.5/.5 and negligible foot weight. This is unwanted transverse-frame twist causing linear-blend cancellation.

The knee volume also has fixed Xradius.103 despite thigh/calf multipliers1.36. Rest knee diameter.205606 is already much smaller than nearby thigh diameter.374158. Feet have fixed radii.118width/.225length even as other limbs grow. Shoulder cap vertical radius is fixed.17, so armRadius does not supply independent rounded cap height.

## Alternative hypotheses

Incorrect bind endpoints are contradicted: both thigh/shin meet restY.72 and their transformed joint positions agree within7e-8WU. Wrong bind direction is contradicted: both bind axes point down consistently. Foreign-chain influence is contradicted by the observed half-weight vertices with negligible hip/foot influence. Camera and pose affect the global fit but cannot explain these measured matrix singular-value losses.

## Why previous fixes failed

Semantic weights, separated arm bind, profile-index upload and upright neck solved different concrete failures. Thigh/calf radius inflation leaves the fixed knee radius unchanged and cannot cure60% rotation-blend cancellation. Rigid-owning the knee to one bone would conceal cancellation but introduce a joint discontinuity; it is not the fix.

## Unknowns

The final GPU silhouette improvement and fitted values remain unknown until the parent rebuilds, applies the same leg-frame helper to its owned fixture and retains new GPU overlays/scores. No new IoU or Quest result is inferred here.

## Minimal reproduction

Use fit003 iteration000 coarse profile and original posed endpoints. Inspect the actual half-weight knee vertices or construct the same three segment transforms. Independent shortest rotations around the downward antipode introduce excess relative twist even though endpoint continuity is exact.

## Proposed verification

Apply a shared foot-anchored leg frame without moving endpoints/scales. The full relative thigh/shin rotation must equal physical bend, with half-blend transverse scale cos(bend/2). Evaluate actual production palette on knee vertices, not only node rotations. Existing raw-pose, index, neck, clock and semantic regressions must remain passing. New shape knobs must affect actual generated/deformed dimensions and stay within topology/budget limits.

## Recommended fix

Anchor the shin frame to the inferred foot rotation using a shortest rotation from foot-down to shin direction, retaining the existing downward bind half-turn. Parallel-transport that frame onto thigh direction. This removes gratuitous twist at knee and ankle without changing joint centers, lengths, foot pose or tracked inputs. Export one small private helper for parent fixture parity; no second solver or frame fields.

Add bounded independent footWidth/footLength/kneeRadius/shoulderCapHeight anatomical multipliers, default1. Keep the old eight meanings and default geometry unchanged. Foot width/length and knee/cap volume do not change bone scales, so existing fixture TRS cannot cancel them. Expanded feet/knees also need canonical leg separation: at footWidth1.5 the old rest-space inner gap is only.046WU, narrower than the.10WU grid; the first focused test correctly rejected a contact handle. Increasing only canonical leg separation with positive foot/knee expansion restores the existing clearance. Generated inverse binds carry that rest-space translation back into the unchanged posed stance. No topology gate was weakened and no runtime foot/controller target moved.

## Implemented source result

PASS full check:renderer, check:types, check:jsdoc and whitespace. Thirty bounded profile samples are closed/connected/genus-zero, with maximum5704triangles; default remains exactly2544vertices/5084triangles and unchanged GLB byte counts. Seventeen production null-device cases include the two observed coarse knee poses on both sides, actual half-weight deformed-vertex retention after coherent frames, exact endpoint/foot-rotation preservation and actual deformed foot-width/length growth without changed foot TRS. Hip/leg arm-only displacement remains EXACT0 and hand owners remain rigid. These are source results, not new GPU images, IoU or physical headset acceptance.

## Debugging record

```text
Problem: narrow actual-GPU knees and undersized feet/caps.
Observed symptom: sharp knee waist despite1.36thigh/calf; sock-like feet.
Root cause: thigh/shin transverse twist plus fixed joint/foot/cap dimensions.
Evidence: actual uploaded half-blend scales.397/.679; coherent bends predict.914/.963.
Failed approaches: unrelated skin/neck fixes; broad limb inflation alone.
Corrective action: coherent foot-anchored leg frames and bounded shape controls.
Verification test: real production palette deformation and exact endpoint preservation, then parent GPU retake.
Related files/components: ghost-actor.js, ghost-body.js, production body palette, parent-owned fit fixture.
Remaining uncertainty: actualGPU IoU, dynamic intersections, natural appearance and Quest approval.
```
