# Authored transition signs in the normal world

Source design: approved V6, assembly commit `8a155b34addeed0f83d73dd136da327bb2fb1fff`, approved2026-12-04. Owning renderer Bead `aerobeat-web-renderer-sve`. Parent engine plan and actual fidelity evidence live in the assembly repository. This document is source parity, not a browser, performance or physical headset verdict.

## Shared ownership (December 6 migration)

The single art/model/frame owner is now `@aerobeat/web-ui/transition-signs`, an engine-free public leaf. Renderer-local `transition-sign-art.js` and `transition-cue-model.js` preserve their existing exports and type aliases through compatibility re-exports. `TransitionSignComponent` creates the native mesh from the leaf's exact ordered xyz positions and already-linear rgba colors; it must not apply a second gamma conversion. Native materials, texture uploads, placement, timing and teardown remain here unchanged. Importing the web-ui root is forbidden on this renderer path because web-ui also consumes renderer elsewhere. The normal local-file dependency graph is installed and built as part of this migration; no duplicate art implementation or alternate sign renderer is retained.

## Assembly hook

```js
renderer.setTransitionCueTimeline([
  {id:'switch-to-boxing',kind:'boxing',startMs:10000,endMs:12400},
  {id:'switch-feet',kind:'stance',startMs:15000,endMs:16500,targetStance:'right_front'}
], {theme:'winter'});
// Each normal frame: real SDK/song clock, never performance.now or a local timer.
renderer.renderGameplayFrame({...normalFrame,nowMs:actualSongTimeMs,
  gameplayLaneFrame:{pivot:calibratedBodyPivot,yawDegrees:actualLaneYawDegrees}});
// Song unload / new song with no cues:
renderer.setTransitionCueTimeline([]);
```

These are prepared authored windows, not an authoring decoder or a new trigger system. Assembly owns SDK mode, heading and target-stance dispatch at their true authored action times. The sign only illustrates the window. A stance begins opposite the target, follows V6's one-way cosine clock easing, and completes one swap, then holds; Flow, Boxing and arrows also play once then hold, not a wall-clock loop. Empty timelines, clear and scene park hide synchronously. Detach, destroy and graphics-context loss release texture/material/mesh resources. Absolute clock sampling naturally handles pause, seek and restart.

The native lane frame is presentation-world-relative under the renderer's existing fixed world root. A dedicated gameplayRoot applies T(pivot)×Ry(yaw)×T(-pivot) to real target/track/equipment/cursor/aftermath/feedback/collider roots and the sign together. Positive Y yaw turns canonical -Z toward left -X. Assembly supplies the same current heading used by its derived calibration without mutating committed body calibration; all anchors and pose orientations remain canonical lane inputs, not already rotated fixed-world values. Omitted frame resets identity, making seek/restart absolute rather than cumulative. Background/environment, camera, XR rig and world root remain unchanged. The earlier sign-only transitionLaneFrame hook is replaced to avoid a second transform. Source gameplay/scoring geometry values are unchanged; this is their native visual projection into the current lane.

## Source token parity

| Token/structure | Approved source | Renderer source result |
|---|---|---|
| Five labels | FLOW,BOXING,TURN LEFT,TURN RIGHT,SWITCH STANCE | Exact strings; no extra labels |
| Aqua palette | #39dcff/#ff639c/#101c2c | Exact hex |
| Winter palette | #dcefff/#e9ca86/#10243d | Exact hex |
| New Year palette | #ffd972/#f79cc9/#251c39 | Exact hex |
| Native artwork | saberPath,gloveSource,footPaths,arrowSource | Exact raw path strings and transforms; evenodd glove cutouts, separate foot heel |
| Frame | circle72segments/hex6rotatedpi÷6/diamond4 | Same polygons, radii4.2/3.93/3.72/3.64, prism depths.65/.12/.04/.04, local offsets and front/side/back tints |
| Frame rendering | native convex prisms behind sign plane | Four prisms merged into one vertex-coloured unlit mesh; original source geometry, not a flat replacement |
| Content scale | Aqua1/Winter.86/NewYear.68 | Exact source values |
| Flow | handx±.88,y-.86,scale.72,pivotY-2.1,open→swing→cross | Exact pose and native draw transforms |
| Boxing | sourcecentre y.55+1.30jab,depth1.20jab,perspective4/(4+depth) | Exact translated upward/away pose, not fixed-centre scaling |
| Boxing peaks | phases.12/.59,attack96ms,return480ms at2400 | Exact source poses/ordering and duration scaling |
| Stance | front points up throughout; only rear anglesout | Exact source pose; target chooses direction |
| Labels | white #ffffff,darkoutline#05080c,width.09,boldArial.66,maxwidth4.9 | Real strokeText then fillText; no painted box/border; same fit rule |
| Timing defaults | Flow2400/Boxing2400/arrow600full/stance1000oneway | Exact source values; real caller song time only |
| Texture |1024²RGBA,4MiB,no mipmaps | One reused native Canvas texture; linear clamp sampling |
| World hierarchy | themed frame + native art + exact text | Same sign hierarchy under existing normal worldRoot; depth-tested, not headlocked |

## Declared residual deltas and remaining evidence

- The normal gameplay scene and real theme replace the prototype's standalone background/grid/camera. This is the approved structural-tier delta, not an art redesign.
- The sign plane is at `min(-20.2, farthestSpawnOrCurrentNoteZ-4.2)` in current lane space. The component uses actual configured normal-spawn distance, sky-prelude travel and current target bounds. XR retains exactly `abs(z)/20.2` uniform drawing scale and10×scale centre, including hosted XR. Flat play uses fixed `0.8×abs(z)/20.2` uniform drawing scale and4.25×that effective scale centre. This explicitly approved20% flat presentation-size delta preserves the whole rim above the floor: bottomY=(4.25−4.2)×0.8×distanceScale=0.04×distanceScale>0. Mesh/art coordinates, tokens, texture and sampled animation poses remain exact; only flat root size/centre change. The facade passes its existing `xr.presenting` state internally; hosted attachment or a pending XR session alone does not raise the cue. Actual LIVE BOXING/FLOW screenshots on0feae05e showed the earlier4.25×scale anchor behind the native XR score HUD, so XR retains10×scale. The later frozen renderer88 raw-camera run20261205T053301Z-3308291 showed the globally raised cue clipped at the top of1280×720. Bead1nb first restored the floor-safe4.25 flat anchor in76944ed, but actual parent run20261205T063849Z-3353606 still clipped the incoming FLOW crown by5.98046px while the outgoing Boxing camera remained active. Lowering the full-size centre to3.75 would put the rim below the floor. Parent therefore approved the fixed0.8 flat drawing scale on2026-12-05 at01:54ET; depth/spawn/lane/camera/head/world and the native HUD remain unchanged. Actual rebuilt flat containment and VR comfort remain parent QA, not a source-test pass. Placement follows the lane frame, not the athlete's head. Parent actual playfield/VR visibility remains required.
- The frame prisms are one merged mesh rather than four separate WebGL prism draws. Their geometry and colour tints are retained. Icons/text remain on the foreground plane with transparency/depth test, so nearer notes can occlude them normally.
- Arial may use the platform sans-serif fallback. Source font, weight, fit and outline are identical. Record actual rendered fallback in parent fidelity QA; structural length tolerance is±1px.
- Source-pose `worldCenter` diagnostics remain in the immutable prototype coordinate frame for exact parity tests. The engine world transform belongs to the component root; do not treat prototype coordinates as measured engine world positions.
- No actual screenshot/diff metric, browser rendering, Quest visibility, performance, installed build or end-to-end SDK dispatch verdict is supplied by this source lane. Parent owns five structural screenshot anchors, representative long labels in other themes, comparisons/metrics, true event dispatch, scoring continuity and real playback QA. The original six product rows are not satisfied by these source tests.

## Focused checks

`node scripts/validate-gameplay-lane-frame.js` (also in `check:renderer`) invokes the real facade pool methods and real PlayCanvas Entity/Mat4 transforms. Flat and hosted cases cover 90-degree pivot rotation shared by actual note/track/equipment/cursor/aftermath/feedback roots, sign-child transform, unchanged world/environment/camera/rig matrices, absolute turn seek/reset, atomic invalid input and root cleanup/rebuild. It is transform-only Node evidence with minimal app and asset adapters, not actual GPU, SDK or browser playback. The actual sign constructor uses the same gameplayRoot in the production facade; parent normal-build QA still checks its real rendering.

`node scripts/validate-transition-cue-model.js` covers pure absolute-time lifecycle, target stance, defaults and1515exact approved pose comparisons. `node scripts/validate-transition-sign-source.js` covers native path/hex/label parity and production facade/component methods using recorded resource adapters. It asserts fixed flat0.8 drawing size with4.25×effective-scale centre and positive whole-rim floor clearance, plus exact XR1 drawing size/10×distance-scale centre, through the real facade seam for flat, pending private XR, presenting private XR, hosted flat, presenting hosted XR, ended hosted XR and return-to-flat. Depth, distance-proportional scaling, clock sample, orientation and ink reuse remain covered. These are Node source regressions, not real GPU/browser acceptance. They read the approved sibling V6 mockup; set `TRANSITION_CUE_V6_REFERENCE` to its actual path in another checkout layout. Existing `npm run check:types`, `check:jsdoc`, `check:imports`, `check:components`, `check:console`, and `check:renderer` remain the normal relevant package checks. The package exports JS source and has no separate bundle/build script; assembly owns the real normal-scene build.
