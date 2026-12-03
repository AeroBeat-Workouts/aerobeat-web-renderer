# Actual photosphere ghost visibility diagnosis

Status: investigation only. No product edits. Consumed renderer 789a9a3 remains immutable. Parent owns actual retained-personal-best playback rerun and menu behavior.

## Exact observed failure
Parent supplied the real built consumer b6c1f80e / renderer 789a9a3 screenshot `camera-best-playing.png` from its runtime-b6c1f80e-camera evidence directory. The actor is not visibly apparent over the default alpine photosphere although functional diagnostics report visible=true and actor/material counts 1. Paused local part transforms freeze. These observations do not establish actual nonzero raster output, frame opacity or camera at screenshot time.

## Expected behavior
A non-faded valid ghost at normal calibrated nose height about 1.7 judge WU should appear as one full cyan mannequin left of the lane over the actual environment. The environment must paint behind it and leave its depth untouched.

## Execution path
Consumer `renderGameplay` stages `ghost.render(songMs)` via setGhostFrame immediately BEFORE renderGameplayFrameWithCursorsAndEquipment (index.js 3623..3625). Ghost playback samples retained recording rows and supplies opacity 0.65 for nearby/interpolated data, fading held poses between 250 and 500 ms age. Renderer snapshots the validated frame, sets actor transforms/uniforms, then gameplay rendering applies camera and ticks. Actor is in World layer 0 transparent. Photosphere registers its own opaque layer before World, with depth testing/writing disabled.

## Direct actual-built reproduction (synthetic renderer boundary, not PB proof)
Temporary owned runner: `.tmp/inspect-built-ghost.mjs`. Existing parent URL port 5284; no replacement server. Browser acquired project .browser.lock. Waited for real environment and gameplay assets ready, then staged a known valid resolved wrist pair and head `(1.5,1.7,0)`, wrist y0.7, opacity0.65; called manualTick. Captured final actual canvas and hidden/visible differences using OffscreenCanvas, never raw device gl.readPixels. Repeated with environment disabled only as a diagnostic counterfactual. Shared source files were not edited.

Persistent outputs in `.tmp/built-ghost/`: measurements.json, png.png (actual environment), noEnvPng.png, initial.json. Runtime observed camera `(0.05,1,5)`, rotation0, vertical FOV48, 1440x1000 DPR1. Entire actor projected conservative AABB union x59.49..221.51, y521.09..881.92; actual changed-pixel bounds x68..213,y521..876. This head height therefore does NOT clip feet or move the whole actor offscreen at the default camera. No placement correction is justified by this reproduction.

## Leading conclusion and alternatives
The proposed environment-overdraw/layer hypothesis is contradicted in the actual loaded scene: environment opaque layer14 precedes World; ghost meshes belong to World transparent; the sole athlete camera includes both layers. Environment depthTest=false/depthWrite=false. Ghost depthTest=true/depthWrite=false. With the actual environment the ghost changes16,297 pixels; without environment19,817. The actual-environment capture visibly contains full head/body/held equipment/feet left over the trees and grass, though it is translucent and lower contrast than on dark blue. It is not an invisible renderer object in this controlled reproduction.

The discrepancy at actual PB screenshot time remains unproven. Ranked alternatives requiring runtime facts:
1. Actual live opacity may be near zero while counters remain true: playback fades held poses at age250..500ms; renderer only hides at opacity exactly0. Capture material.parameters.u_opacity.data at the same PB screenshot.
2. Actual camera/parallax/hosting may differ from the direct fixture. Capture actual PB camera world pose/FOV/layers/hosted state and project its actor bounds at that instant.
3. Low contrast rather than total absence may be responsible. Compare actual PB shader uniform and actor pixel region against this real-environment reproduction, not a counter-only assertion.
4. Simple stage-after-tick error is contradicted by consumer source order. Direct stage+tick also produces actual pixels. No shader compile error was observed.

## Why previous fixes did not settle this
Previous captured tests used a flat blue fallback background and higher fixture head (2.5WU). They proved native pool/pose/lifecycle functionality, not visibility over the assembly photosphere or actual PB sample timing. Brighter shader constants addressed observed faintness in those images but did not exercise this affected boundary. The current actual-scene reproduction closes the environment/framing observation gap without treating it as retained-PB proof.

## Unknowns and proposed verification
Need actual PB screenshot-time u_opacity, camera/FOV/layers and hosting state, alongside projected AABB union. Parent was asked to collect these in its owned PB rerun. No actual PB record, score or live source was injected or fabricated. If opacity is low, investigate playback sample age at consumer boundary rather than disabling legitimate fades in renderer. If actual camera excludes World, fix renderer layer registration based on that demonstrated fact. If full projected bounds and opacity are correct but pixels absent, inspect actual render actions/depth; do not change layers speculatively.

## Recommended fix
None yet: no renderer cause has been demonstrated. Keep consumed789 unchanged. After the missing actual-PB facts arrive, make only the smallest demonstrated renderer correction, with an actual-environment focused regression and an additive commit. Parent must rebuild its exact consumer and rerun actual PB.

## Debugging record
Problem: Actual retained ghost counter true but mannequin not apparent over photosphere.
Observed symptom: Parent real playing screenshot lacks a readable actor; local direct actual-built fixture does draw a full actor.
Root cause: Not established. Layer occlusion/default-camera framing contradicted in controlled actual-built scene.
Evidence: Actual environment screenshot, projected mesh bounds, hidden/visible pixel changes and layer/depth/camera observations in .tmp/built-ghost/measurements.json.
Failed approaches: Dark-background native evidence did not establish actual-photosphere/PB visibility.
Corrective action: No product edits before missing runtime facts; ask parent for screenshot-time opacity/camera.
Verification test: Existing actual-built renderer with real photosphere, head1.7, setGhostFrame+manualTick, hidden/visible comparison; separately parent actual PB rerun.
Related files/components: ghost-actor.js, renderer-facade.js, environment-asset-owner.js; consumer ghost-playback.js and renderGameplay order (read only).
Remaining uncertainty: Actual PB frame opacity/camera/sample age at failure. Server5284 unavailable immediately after runtime restore, then HTTP200 confirmed at17:41:54 local after parent restart. Existing evidence remains valid; no additional browser or product edits started while parent collects actual-PB facts.
