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

## Status

Before-code plan checkpoint. README read; no renderer AGENTS.md found. Worktree detached and isolated. No code changes yet. One useful independent coder slice planned: pure prepared timeline/pose module and focused tests; main worker owns native artwork, GPU component, facade and integration. No additional reviewers or proof framework.
