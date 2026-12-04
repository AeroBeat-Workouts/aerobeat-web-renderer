# Engine transition signs: renderer source lane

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

## Status

Before-code checkpoint `f1613a4` pushed. README read; no renderer AGENTS.md found. Worktree detached and isolated. Implementation complete: prepared timeline/pose module, native artwork, merged native prism frame and one reused texture, normal facade wiring, lifecycle cleanup and docs. Ordinary coder d7ff06db-3a13-4662-b3e2-bf5ec48ab8ef was verified running and delivered only pure timeline/poses/tests; main worker integrated and verified. No additional reviewers or proof framework.

Actual source checks PASS: two focused Node regressions,1515 exact approved pose samples plus native helper checks; byte-exact SVG path/transform parity; exact palettes/labels; recorded production-method absolute-time/lane/depth/hide/dispose behaviour (NOT actual GPU evidence); whole `check:types`, `check:jsdoc`, `check:imports`, `check:components`, `check:console`, existing `check:renderer`, syntax and diff checks. A final source review restored the V6 runtime cosine stance clock in addition to direct-pose parity, with101time samples in each direction. No browser started. This package has no separate bundle/build script; parent owns actual normal assembly build.

The source component reuses the existing gameplay target layer so translucent walls composite in depth order. Placement uses actual spawn/prelude/current targets, distance-proportional size and a frame bottom above the real floor. These safe world-placement deltas, source-token parity and explicit remaining visual/VR evidence are recorded in `docs/decisions/transition-signs-v6.md`.

Native lane extension implemented after before-code checkpoint b09784f. One dedicated parent now transforms real gameplay notes/track/equipment/cursors/feedback/aftermath/colliders/ramp/shadowreceiver and sign together. Background/world root, camera, XR rig and directional shadow light remain fixed. Camera-dependent feedback sizing/billboarding and debug-anchor rays convert through the lane inverse. The earlier sign-only frame hook was removed, not retained as a second heading path. Ordinary coder26185df5 supplied one focused regression using real PlayCanvas Entity/Mat4 and real facade pools, flat+hosted; main integrates and reruns it. Its Node app/asset adapters are explicit source-only evidence. The recorded primitive-material wrist test fixture was adapted to the new parent seam without changing its assertions. Native lane regression is wired into normal check:renderer.

Delivery: source commit containing these results is pushed to review/mixed-engine-cues with exact pin/tree/readback reported to Lead71. Next is c67's normal assembly bridge with the one native gameplayLaneFrame hook and Lead71's actual all-theme/five-state/fidelity/clock/SDK/90-degree-turn QA. Keep Bead open until parent actual PASS; do not publish, change other lanes, or claim installed/headset acceptance.
