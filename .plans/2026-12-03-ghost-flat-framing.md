# Common companion depth for full flat arm framing

Bead514. Approved additive correction atop c5b81b3; do not amend/push. Parent owns actual consumer rebuild/repin and production-media recapture. Only renderer source/docs/focused tests are owned here.

## Before-edit diagnosis
Observed: actual current consumer20cf Boxing r3 `camera-paused.png` contains torso/legs at far left but clips the left arm/glove. Its `camera-result.json` snapshot (2705 onward) has ghost opacity0.65, root(-3.3,-.3,-1.5), camera(.05,2,5), FOV49.24713. Head local is(0,1.6666667,0); supplied normal wrist rest reaches judgeX-.4 (local-1.9). Consumer defaultBoxingCameraPose (index.js103..107) also pitches down5°; include that angle in reproduction.

Expected: full normal body and held equipment remain in the forward view beside the lane. Source pose, camera, scoring, staleness/fades and shader must not change.

Path/root cause: valid frame -> judgeX-1.5 -> rootScale.6 -> flat offset(-3.3,-.3,-1.5). The normal left wrist lands at worldX-4.44 before its glove radius. The central torso still fits, but there is insufficient left frustum margin for this ordinary calibrated arm reach. Existing native flat fixture used narrower wrists(.9,2.1), higher head2.5, wider960x600 view, and the lower unpitched Flow camera. Thus previous flat checks did not cover actual Boxing framing. XR had already measured the same lateral offset at depth-4.5 successfully.

Alternatives: environment overdraw/near-zero opacity cannot explain the visible cropped arm/body and observed opacity. Stale playback is separately owned by parent and is not corrected here. Frustum overflow follows from source/camera/pose; no reason to edit layers, meshes, camera or input.

Minimal reproduction/verification: native renderer at1440x1200 with exact production Boxing camera, head1.6667 and left wrist-.4/right2,y.25. Project all enabled mesh world-AABB corners and capture canvas. Cover normal left/right horizontal reaches and raised wrists in both modes; compare old/new root depth without changing the pose/camera. Verify full frustum and actual projected track-floor separation. Keep existing real IWER both-eye bounds/lifecycle checks: its depth must stay exactly-4.5.

Unknowns: parent actual-built post-fix recapture remains pending. Existing5284 was connection-refused on first diagnostic attempt; native source fixture remains available, so no new server/consumer work is needed from parent to implement this correction.

Recommended minimal fix: one shared root offset(-3.3,-.3,-4.5) for flat and XR. Remove redundant XR constant/conditional. Keep scale.6, x/y, shader, head/hand geometry/orientation and all lifecycle semantics unchanged. Additive clean commit only.

## Debugging record
Problem: normal flat Boxing left arm/glove clips.
Observed symptom: actual retained-PB image shows centered torso/legs but absent left glove; full0.65 opacity.
Root cause: old shallow flat depth does not fit ordinary lateral wrist reach at actual Boxing camera/aspect.
Evidence: parent r3 image/JSON; conversion formula; production default camera pitch source.
Failed approaches: earlier narrower, higher-head, wider-aspect Flow-centric fixture did not cover real pose/camera.
Corrective action: use already-proven XR depth as common root depth; remove mode branch.
Verification test: native actual-config full-part bounds/track gap with lateral/raised wrists; unchanged real IWER eyes and lifecycle.
Related components: ghost-actor.js, focused ghost scripts, README.
Remaining uncertainty: rebuilt consumer/physical headset acceptance belongs to parent.

## Results and handoff
Implemented exactly one common offset constant; removed the XR constant and per-frame branch/root-position assignment. No shader, camera, scoring/input/source or lifecycle edit.

At exact native production Boxing camera/pitch/viewport, same rest pose and only old rootZ-1.5 gives x[-212.10284,166.80850], y[710.63254,1116.24991]: reproduced clipped left arm. Restoring rootZ-4.5 on the SAME actor/pose/camera gives x[81.22413,334.38941], y[641.00943,921.08547], nearestDepth9.46194 and minimum projected floor-edge gap103.14611px. Native screenshot confirms the complete body and both gloves are visible.

All56 production pose cases pass: each20parts/160world-AABBcorners inside1440x1200 with positive depth. Left wrists-.4/0/.9, right2/2.6/3.4, heights.25/1/2.3, both modes plus rest. Combined Boxing bounds x[73.9312,445.8529], y[592.6345,921.0855], minimum floor-edge gap53.03044px. Flow x[92.1877,429.8555], y[550.3515,921.0855], gap71.20532px. Floor-edge separation is evaluated at each projected corner's actual screen Y against the finite rendered track, not a lane-edge point at an unrelated image height.

Real IWER both-mode/both-eye checks remain unchanged: Flow leftNDCx[-.643730,-.301991], right[-.661266,-.314486], y[-.551412,-.131776], minimumW2.96320, minimum lane gap.0229378NDC. Same1actor/1material/2meshes/22parts; fresh flat returns common depth; no null/end/context/host stale revival. Frame16valid/73malformed, check:types/check:renderer, existing actual context-loss/restore and hosted lifetime checks pass. No console/page errors. No further product checks are needed in this renderer slice.

Evidence: screenshots/ghost/visibility/{boxing-production-rest-old-depth.png,boxing-production-rest.png,boxing-production-stress.png,flow-production-rest.png,flow-production-stress.png,results.json}; screenshots/ghost/xr/{flow.png,boxing.png,results.json}. Acceptance uses this renderer session's existing four row keys (ghost-frame-contract, ghost-native-flow-boxing, ghost-native-lifecycle, ghost-xr-forward-framing), build ghost-renderer-common-depth-2026-12-03. This is source-native proof, not post-repin consumer proof. Parent rebuilds exact fulltree/HEAD and reruns actual production-media/friends flows. All browsers closed, temporary assets removed, browser lock free. Commit additively without amending c5b81b3 or pushing.
