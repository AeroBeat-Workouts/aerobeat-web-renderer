# Engine transition signs: renderer source lane

## Final source-lane acceptance —16:45 ET

Parent authorized closing source Bead `aerobeat-web-renderer-sve` after actual assembly060eb93c QA with renderer475a1167 (including c5f09d3 color fix). All five live Aqua GPU states have unobscured labels/art above the unchanged HUD. Field #101c2c and .65rimRGB37/143/166 match exactly;40same-load reference/native tokens match. Ink differences are17/0/0/0/168 of1048576pixels, max0.016022%<5%. Complete unmasked world diffs and approved placement residuals remain visible in the parent's evidence, not claimed as whole-world pixel parity.

Evidence: `/home/derrick/.dsh/projects/aerobeat/.mixed-direction-plan/.ui-fidelity/evidence/engine-v6-native-060eb93c/README.md`. Actual Spark run `/home/derrick/.dsh/projects/aerobeat/.mixed-engine-review-71/spark-signs-71/20261204T212041Z-2900711/` passed genuine package/native five cues,37s natural audio, correct gear/body, transport and restart. Pre-context limits8GiB/8core/CPUs8–15 were verified on110threads; cleanup left no recorded process/thread IDs, profile, cgroup, PIDfiles or listeners. C4 claim retained. Owned wrapper README now records this actual success rather than prepared-only status.

This closes only the renderer source assignment. Winter/NewYear engine, physical Quest comfort/performance, full-song scoring, positive detector-generated transitions and the original six product acceptance requirements remain outside this closure. No product change, rebuild, browser rerun or claim operation accompanies this documentation/ledger close. The sections below preserve implementation and diagnosis history.

## Decision and next check

Implement the approved V6 world sign in the normal renderer. Owner is delegated worker60, source Bead `aerobeat-web-renderer-sve`; parent Lead71 owns assembly and actual browser QA. Base renderer `1f41ed848798b73c40ba1f8fe963b4cb9ffd87cd`. Parent approval/scope: assembly `.plans/2026-12-04-engine-transition-signs.md`, before-code checkpoint `82756b510188e9818e2646ec9ef41665ab380615`.

Next passing check: normal facade accepts a prepared authored timeline, renders from frame.nowMs only, hides outside windows and on clear/dispose, and preserves all V6 source geometry/poses/theme tokens. No browser, publication, hardware, authoring, SDK dispatch, knee repairs or new developer UI in this lane.

## Implementation

1. Add pure timeline/pose helpers and a native Canvas artwork port. Preserve Path2D curves, all three frame shapes/palettes, white outlined labels, Flow enlarged/lowered swing, quick upward/away jabs, front-up stance, and defaults2400/2400/600/1000ms.
2. Add one reusable1024-square/no-mipmap texture and world plane under existing worldRoot. Place behind actual spawn/current note bounds; preserve lane frame and readability proportions. Do not move camera, world or head.
3. Facade `setTransitionCueTimeline(cues, options)` with cues `{id,kind,startMs,endMs,targetStance?}`; kinds flow/boxing/left/right/stance; stance targets left_front/right_front. Options theme aqua/winter/newyear and optional durations flow/boxing/arrow/stance. Existing normal `frame.nowMs` is authoritative. Optional `frame.transitionLaneFrame={origin:{x,y,z},yawDegrees}` affects sign only and defaults to identity. Windows half-open and nonoverlapping; animations run once then hold until end. Timeline[] immediately hides. Seek/restart are absolute-time reevaluation, not local clocks.
4. Focused source lifecycle/pose/parity tests plus relevant existing renderer checks; no new framework. Parent owns actual scene/fidelity/VR evidence and original six acceptance rows.
5. Update renderer README with public hook and docs with source-token parity and explicit residual deltas. Commit/push isolated lane to review/mixed-engine-cues and verify exact readback. Keep source Bead open pending parent actual QA.

## UI fidelity

Design truth: assembly `.plans/mockups/transition-cue-v6.html` at `8a155b34addeed0f83d73dd136da327bb2fb1fff`, approved2026-12-04 revision6. Parent declared structural anchors: Boxing(.12),Flow(.8),Left(.5),Right(.5),Stance(.25),1440x1300; length tolerance±1px, exact labels/native geometry/hex colours; Arial rendered fallback documented. This renderer lane supplies tokens/structure and residuals; screenshots/comparisons/metrics and actual-state fidelity verdict remain parent-owned. Expected delta: actual themed normal playfield instead of prototype background; lane-depth placement follows real spawn, not prototype-16.

## Native lane turn integration extension (12:30 parent approval)

Parent confirms c67's normal bridge consumes real session.timelinePositionMs. A sign-only turn is insufficient. Add optional `frame.gameplayLaneFrame={pivot:{x,y,z},yawDegrees}` in presentation coordinates. One dedicated gameplayLaneRoot transforms actual notes, track, render equipment, cursors, feedback and the sign about the calibrated body pivot. Background/environment/worldRoot/camera/XR rig stay fixed. Positive PlayCanvas Y yaw turns canonical -Z toward left -X. All input poses are lane-local, not pre-rotated into fixed world. Assembly alone owns headed calibration and SDK heading time. Omitted frame resets identity. Replace the earlier sign-only hook with this one native hook; normal bridge must not double-apply any heading. Relevant source regression checks real PlayCanvas entity matrices at90degrees, aligned target/track/equipment, unchanged background/camera/rig, seek/reset, and parent-owned actual normal browser QA.

## Frame color diagnosis —15:44 ET, before code changes

### Exact observed failure and expected behavior

Parent's actual normal0d5/genuine BOXING paused GPU sample at(640,244) inside the opaque Aqua plate is RGBA(72,93,115,255), not approved #101c2c=(16,28,44,255). This pixel observation is parent-reported; this source worker has not rerun a browser. Native ink comparison in `.mixed-direction-plan/.tmp/engine-review-0d5cbdfc-live-capture/v6-native-comparison.json` reports17changed pixels/1048576=.0016212463%, so native artwork already passes its5% tolerance. Required behavior: retain V6's final display-space palette AND its .65/.6/.48 shaded faces without altering global camera, ink, geometry, placement or timing.

### Execution path and most likely root cause

Real authored cue → facade.syncTransitionSign → component.update → private frameMesh. frameMesh parses hex into display/sRGB-normalized floats, applies V6 display-space prism tint factors, then triangle pushes those final display values directly into vertex colors. The unlit frame StandardMaterial has emissiveVertexColor=true. Hosted facade lines252/774 set GAMMA_SRGB, TONEMAP_LINEAR and exposure1. PlayCanvas GLSL gammaCorrectOutput applies pow(linear+0.0000001,1/2.2). Thus it treats the already-encoded display colors as linear and encodes them again. pow([16,28,44]/255,1/2.2)*255 rounds to exactly the observed(72,93,115). This deterministic agreement identifies missing vertex input decoding, not a palette error. Installed pc.Color.linear explicitly computes component^2.2; that is the matching engine input conversion.

### Alternative hypotheses and previous fixes

1. Wrong native icon/Canvas palette: contradicted by exact native token source and passing ink comparison. Do not change it.
2. Lighting/exposure: contradicted by unlit frame, linear tone mapping/exposure1 and exact gamma prediction. Do not alter the whole scene.
3. Screenshot compression or alpha blending: lower likelihood; parent sampled an opaque plate and the three channels match output encoding. Actual corrected GPU readback will distinguish this.
No frame-color corrective code has previously been attempted. Earlier source tests checked exact input tokens/poses but did not exercise color-space encoding through the frame mesh; that missing regression allowed the bug.

### Unknowns, minimal reproduction and proposed verification

Parent still owns actual GPU readback after repin/build, all five real states and real Aqua. Winter/NewYear remain untested in engine. Minimal reproduction: normal private game → genuine15e09 import/Start → pause BOXING cue → sample the unobscured plate. Before changing code, the source regression will execute the actual private frameMesh function with recorded Mesh storage and real pc.Color, inspecting all prism face colors. Assert decoded inputs and matching gamma-output roundtrip, including float32 vertex storage and every V6 shade applied BEFORE decoding. Old direct-emission source must fail. No browser or whole-project suite in this worker.

### Recommended fix and debugging record

Convert each FINAL shaded triangle RGB through pc.Color.linear immediately before vertex emission. Keep alpha1 and all other data unchanged. Use the existing source regression script/recorded adapter style, no new facade API or framework. Then relevant focused Node test, source type check, syntax/diff, minimal commit/push. Parent repins/builds and checks actual GPU plate(16,28,44) and all five events; source pass is not that GPU verdict. Spark wrapper stays unchanged and has NO GO.

Problem: themed native frame too bright.
Observed symptom: opaque Aqua #101c2c becomes(72,93,115).
Root cause: display-encoded tinted vertex colors supplied as linear emissive input, then gamma-encoded again.
Evidence: frameMesh10–14, unlit material28, facade252/774, installed Color.linear and gamma shader, exact parent pixel prediction.
Failed approaches: none; previous source token tests omitted actual mesh encoding.
Corrective action: decode final tinted RGB at triangle emission, not before shading.
Verification test: all-theme actual private frameMesh emitted values and output roundtrip; parent actual Aqua GPU sample afterward.
Related files/components: transition-sign-component.js and validate-transition-sign-source.js only, plus this plan.
Remaining uncertainty: corrected actual GPU and five-state output pending parent-owned build/QA.

### Corrective result —15:49 ET

Only triangle RGB emission now uses pc.Color.linear AFTER all original V6 display-space tint operations. Palette/native Canvas, material, geometry and frame/lane/timing are untouched. Existing focused script invokes private production frameMesh through its recorded adapter with real pc.Color and float32 vertex storage:3792vertices across all3source themes, every front/back/side shade, exact output-byte roundtrips, Aqua opaque plate(16,28,44), alpha1. New test failed against unchanged old source at aqua vertex0 channel0, then PASS with the fix. Focused source lifecycle/art test, affected source check:types, both changed JS syntax checks and git diff --check PASS. These are source-only results; no browser, whole-project test, Spark wrapper change or GO. Parent next repins this source/builds and verifies actual Aqua GPU plate and all five events. Winter/NewYear remain untested in engine. Source Bead stays open pending actual QA.

## Live cue readability diagnosis —16:01 ET, before code changes

Exact observed failure: inspected actual normal LIVE `engine-review-0feae05e/boxing.png` and `flow.png` with read_image. The unchanged score panel visibly covers the lower icon region and cue label during real play, not just pause. Parent measures frame x570–711/y225–366 and HUD x536–757/y275–355 at1280×720. Expected: full original frame/art/label remains readable while preserving the existing score HUD.

Execution path/root cause: normal cue update computes z=-60.2, scale=abs(z)/20.2 and localY=4.25×scale; the fixed world anchor projects the sign centre near y295, placing its lower content directly behind the native HUD. Native modes/heading/gear/body now render correctly; parent reports resolved LIVE GPU captures and zero errors. Alternatives: pause-only overlay is disproved by these LIVE images; malformed art is contradicted by native-ink parity; gamma is a separate corrected issue. No placement fix has been attempted since the earlier floor-clearance anchor; that floor-only check did not include native HUD overlap.

Minimal reproduction: genuine package normal VR Start → authored BOXING or FLOW cue with native score HUD visible. Before changing code, the existing adapter regression will require root=[0,10×scale,-60.2], same depth, same uniform scale and zero local yaw. Its failure on current4.25 confirms the placement seam. Recommended smallest fix: change ONLY cue anchor height to10×scale. Parent's projection predicts centre~192, full frame y~122–265 (above HUD top275), label~230. This is an explicit real-engine placement delta from the prototype/previous4.25 anchor, not an artwork/HUD redesign. No camera/head/world/HUD/geometry/angular size/palette/Canvas/timing change, no layout API.

Unknowns/verification: parent must rebuild and capture actual five live states, pixel clearance/full-frame metrics and VR comfort (~20° label above head). The source regression/type check does not prove those screenshots. Winter/NewYear remain engine-untested. Parent owns the unrelated native harness restart hamburger action; this renderer fix will not force a hidden button. Spark wrapper is unchanged and has NO GO. Keep renderer-sve open until actual PASS.

Problem: native score HUD obscures authored live cue.
Observed symptom: lower artwork and label covered in actual BOXING/FLOW images.
Root cause: floor-safe but HUD-overlapping fixed cue height4.25×distance scale.
Evidence: inspected real0fe LIVE images and source update's unchanged anchor.
Failed approaches: none; previous floor clearance alone was insufficient.
Corrective action: fixed native cue anchor10×scale only.
Verification test: unchanged scale/depth/yaw with raised anchor in existing adapter; parent actual screenshots afterward.
Related components: transition-sign-component and existing source regression; placement decision doc.
Remaining uncertainty: actual rebuilt five-state clearance/VR comfort.

Corrective source result16:04: production change is only4.25→10 plus explanatory comment. Existing focused adapter asserted oldY12.665841584158418 against requiredY29.801980198019805 at z-60.2, failed before the fix, then passed with identical X/depth/uniformscale/yaw. Focused native-art/color/lifecycle regression, affected source typecheck, both JS syntax checks and diff check PASS. Placement decision doc updated; no browser or whole-project tests, no HUD/camera/art or Spark-wrapper edits. Parent next repins and measures actual five-state frame/label clearance; Bead remains open.

## Status

Before-code checkpoint `f1613a4` pushed. README read; no renderer AGENTS.md found. Worktree detached and isolated. Implementation complete: prepared timeline/pose module, native artwork, merged native prism frame and one reused texture, normal facade wiring, lifecycle cleanup and docs. Ordinary coder d7ff06db-3a13-4662-b3e2-bf5ec48ab8ef was verified running and delivered only pure timeline/poses/tests; main worker integrated and verified. No additional reviewers or proof framework.

Actual source checks PASS: two focused Node regressions,1515 exact approved pose samples plus native helper checks; byte-exact SVG path/transform parity; exact palettes/labels; recorded production-method absolute-time/lane/depth/hide/dispose behaviour (NOT actual GPU evidence); whole `check:types`, `check:jsdoc`, `check:imports`, `check:components`, `check:console`, existing `check:renderer`, syntax and diff checks. A final source review restored the V6 runtime cosine stance clock in addition to direct-pose parity, with101time samples in each direction. No browser started. This package has no separate bundle/build script; parent owns actual normal assembly build.

The source component reuses the existing gameplay target layer so translucent walls composite in depth order. Placement uses actual spawn/prelude/current targets, distance-proportional size and a frame bottom above the real floor. These safe world-placement deltas, source-token parity and explicit remaining visual/VR evidence are recorded in `docs/decisions/transition-signs-v6.md`.

Native lane extension implemented after before-code checkpoint b09784f. One dedicated parent now transforms real gameplay notes/track/equipment/cursors/feedback/aftermath/colliders/ramp/shadowreceiver and sign together. Background/world root, camera, XR rig and directional shadow light remain fixed. Camera-dependent feedback sizing/billboarding and debug-anchor rays convert through the lane inverse. The earlier sign-only frame hook was removed, not retained as a second heading path. Ordinary coder26185df5 supplied one focused regression using real PlayCanvas Entity/Mat4 and real facade pools, flat+hosted; main integrates and reruns it. Its Node app/asset adapters are explicit source-only evidence. The recorded primitive-material wrist test fixture was adapted to the new parent seam without changing its assertions. Native lane regression is wired into normal check:renderer.

Delivery: source commit containing these results is pushed to review/mixed-engine-cues with exact pin/tree/readback reported to Lead71. Next is c67's normal assembly bridge with the one native gameplayLaneFrame hook and Lead71's actual all-theme/five-state/fidelity/clock/SDK/90-degree-turn QA. Keep Bead open until parent actual PASS; do not publish, change other lanes, or claim installed/headset acceptance.
