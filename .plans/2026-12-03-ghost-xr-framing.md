# XR-only companion framing correction

Bead: aerobeat-web-renderer-514. Owning renderer worktree .ghosts-renderer. Consumed product789a9a3 is immutable; prior plan-only state checkpointed in0b7ba9b. Additive fix only, no push. Parent owns actual PB rebuild/rerun.

## Diagnosis before source edits
Observed failure: parent's actual retained-PB IWER Quest2 screenshot runtime-b6c1f80e-xr-r3/xr-best-playing.png shows only clipped arm/equipment at far left. Counters and actual PB lifecycle pass. XR screenshot-time camera is (0,1.3361822367,1.3666666746), FOV90; head judge position (1.5,1.3361823412,1.3666666667), opacity0.65. Flat webcam image now shows full actor and must remain unchanged.

Execution path: same actor receives judge poses, converts judgeX-1.5, then scales0.6 and offsets(-3.3,-0.3,-1.5). In flat view the camera is back at z5. In XR calibrated eye is much closer at z1.3667, so the left-offset actor exceeds the eye frustum. This is presentation geometry, not photosphere overdraw or low-opacity playback.

Verification before recommending a fix: temporary .tmp/measure-ghost-xr.mjs installs real IWER Quest2 in existing actual built5284 scene, uses actual photosphere, matches recorded calibrated eye pose, and stages a synthetic valid renderer-only frame. It manually compares rootZ-1.5 against-4.5 while keeping the single actor/material, body/wrist transforms, scale, camera and lane identical. This is not PB proof and not a rebuilt source fix.

Measured actual eye projections (all 8worldAABB corners of every enabled body/equipment part; NDC valid window[-1,1]):
- Old rootZ-1.5: left-eye x[-1.6143,-0.5283], right x[-1.6583,-0.5502], y[-1.3943,-0.2464]. Both eyes clip body left and bottom, reproducing actual defect. Conservative near homogeneous W>=1.1632, so this is frustum overflow, not behind-eye geometry.
- Candidate rootZ-4.5: left x[-0.6437,-0.3020], right[-0.6613,-0.3145], y[-0.5514,-0.1318], W>=2.9632. All body/equipment corners inside both eyes. Corresponding lane left edge at that depth is x-0.2766/-0.2915; the whole actor stays left with >0.0229 NDC gap (about16px at1440 width). Screenshot visibly contains full actor left of track.

Measurements/images: .tmp/ghost-xr/results.json, z-1.5.png, z-4.5.png. Native initial-root-only override diagnostics retain exact photosphere and engine. No layer/depth/camera/brightness changes needed. Prior flat-only tests failed to expose this because they used the farther flat camera and did not project actual XR eyes.

## Expected behavior, alternatives and unknowns
Full normal-pose body/equipment must fit the XR forward frustum beside, not over, the lane. Low-opacity playback is contradicted by actualPB uniform0.65. Environment overdraw is contradicted by correct drawing/layer ordering and the root-only visibility counterfactual. Farther flat camera explains why previous flat fixture corrections did not protect XR. Actual rebuilt-PB confirmation and physical-headset performance remain unknown and owned by parent. The smallest reproduction is IWER forward view with the supplied actual calibrated rig/head and original offset; leaving XR returns the farther flat-camera case.

## Minimal fix
Select root offset(-3.3,-0.3,-4.5) only when actual app.xr.active (including hosted XR). Otherwise keep flat offset(-3.3,-0.3,-1.5) byte-for-byte and scale0.6. Selection happens on accepted setFrame; no inferred pose edits, extra actor, camera changes, assembly transform or retained stale frame. Existing XRend hides actor; fresh flat frame restores exact flat offset. Describe reports currently applied frozen offset. Keep one material/two shared meshes/22 parts and existing lifecycle clearing.

## Validation and next action
Focused source/frame suite passes16 valid/73 malformed cases; check:types/check:renderer pass. Existing flat/native lifecycle runner passes with EXACT previous pixel counts (Flow8237 changed/8236 cyan; Boxing9361/9360), bounds, pose orientations and presentation offset. True graphics context loss/restore and hosted park/reuse/destruction still discard stale motion. New IWER runner passes Flow/Boxing complete both-eye bounds/lane gap, same actor/material/two-mesh/22-part reuse, actual active-XR host-root selection, null/end clearing and exact fresh-flat transform restoration at1200x800; exact actual-PB1440x1200 rerun also passes with no console/page errors. Screenshots/results are in screenshots/ghost/xr. Acceptance is tracked in this session with keys ghost-frame-contract, ghost-native-flow-boxing, ghost-native-lifecycle, ghost-xr-forward-framing; parent owns the rebuilt actual-PB and physical-headset scope. Source/native evidence is not actual PB or physical Quest2 performance proof. Parent will rebuild exact additive HEAD, repin full tree and recapture actual PB after final SHA.
