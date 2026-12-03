# Approved A ghost renderer

Status: parent inspected and accepted revised default-camera framing. Observed cyan faintness corrected and captured at assembly maximum opacity 0.65; combined head/placement/visibility followup ready atop 639422d. No push authorized. Bead: aerobeat-web-renderer-514.
Owner: renderer Lead worker 5760798a-e7ce-4614-9d15-8acad3746955. Parent assembly Bead: aerobeat-web-assembly-7s3p.

## Current action
Hand off the revised visible-placement candidate for parent inspection and assembly integration. Commit owned files in this detached sparse worktree; do not push. Canonical checkout remains untouched.

## References and contract
Parent: /home/derrick/.dsh/projects/aerobeat/.ghosts-design-plan/.plans/2026-12-03-ghosts-runtime.md
Approved design: /home/derrick/.dsh/projects/aerobeat/.ghosts-design-plan/design/ghosts/ghost-board.svg (a0994ad9, revision 2).
Public facade method `setGhostFrame(frame|null)` stages without ticking. Frame: `{mode:'flow'|'boxing',head:{x,y,z,orientation?},equipmentPoses:[resolved wrist pair],opacity:0..1}`. Optional orientation is a normalized real XR quaternion; webcam omits it. Inputs are judge-world units. Revised candidate presentation is `(0.6*(judge.x-1.5)-3.3,0.6*judge.y-0.3,0.6*judge.z-1.5)`: shared judge conversion, then one renderer-owned companion scale and offset. Assembly does not pre-offset/pre-scale. Wrist quaternion/scale are final resolved root values beneath that presentation transform. Body below head is inferred cosmetic geometry only. No collision or scoring dependency.

## Tasks
1. Inspect existing world/equipment/lifecycle contracts and claim lane — complete.
2. Implement one pooled neutral low-poly full-body actor and mode equipment with shared rim/band material; public API, bounded diagnostics, explicit lifecycle clearing — complete.
3. Add focused tests, run relevant existing checks, document API and evidence limits — complete.
4. Commit explicit owned files and hand off API, results and commit; no push — complete at final commit/handoff checkpoint.

## Visibility correction after parent screenshot inspection
Parent accepted the default-camera framing but observed faint rim, bands and equipment against the actual blue background. The previous restrained signal was too weak at assembly opacity 0.65. Corrected the same one material: rim exponent 1.4; band strength 0.9; bright cyan (0.62,1,1); surface alpha `opacity*(0.18+0.82*signal)`. Held equipment has a per-instance 0.75 signal floor in that same material/program, making thin blades and mitts readable without bloom or geometry. Body interior remains low alpha (0.117 at 0.65 input when rim/band signal is zero). No additional material, shader variant, geometry, shadow, theming or postprocessing.

Captured actual default-camera Flow/Boxing at opacity exactly 0.65 under the project browser lock: screenshots/ghost/visibility/flow.png, boxing.png and results.json. Both retain prior full-body bounds and >=29px lane gap. Flow changed/cyan pixels 8,237/8,236; Boxing 9,361/9,360. Native test rerun passes copied headset quaternion/reset, transforms, same-material pool, model exclusion, actual context loss/restore and host lifecycle. Relevant focused checks rerun and pass: check:types, check:renderer and validate-ghost-frame.js (16 valid/73 malformed cases). Parent owns final aesthetic disposition and product/Quest2 proof. This observed correction is folded into the unpushed placement/head followup, superseding draft commit 4813f28, so parent can cherry-pick one combined commit atop collected 639422d.

## Current followup results (supersedes initial -7 placement)
- Direct approved request: preserve optional real headset orientation, omit it for webcam, and choose a visible companion placement without moving the gameplay camera or hiding the target lane.
- Candidate: uniform presentation scale 0.6 and constant offset `{x:-3.3,y:-0.3,z:-1.5}` WU. These are exposed by `describe().ghost.presentationScale` and frozen `presentationOffsetWorldUnits`. No dynamic camera-following or UI/framing subsystem was added. Geometry, one material and pooled part counts are unchanged.
- Native test now keeps the actual default gameplay camera `(0.05,1,5)`, 48° vertical FOV, 960x600 DPR1, real track and two real targets. Full normal-pose Flow ghost bounds x71..162/y262..483; Boxing x57..174/y261..483. Hit-plane lane starts x203.74, giving at least 29px separation. The target scene remains unchanged; ghost depth-tests and never writes depth. Changed/cyan pixels: Flow 8,237/8,234; Boxing 9,361/9,347. Captures: screenshots/ghost/placement/flow.png and boxing.png; metrics: results.json in that folder. Parent was sent these for inspection. Portrait, actual assembly Play/IWER and headset/Quest2 performance remain unproven; fixed placement is not claimed to fit every custom camera or extreme pose.
- Optional `head.orientation` is a copied/frozen normalized judge-space quaternion. Native Flow applied 20° pitch and 55° yaw exactly to head; following webcam Boxing frame omitted orientation and reset head to identity. No head turn is synthesized from webcam landmarks. Only head rotates, not inferred torso or equipment roots.
- All relevant source checks rerun and pass: types/jsdoc/imports/components/console/renderer. Focused suite passes 16 valid and 73 malformed cases, including optional quaternion snapshot isolation and exact new diagnostics. Actual browser pool, true-context-loss/restore, staging-during-loss, host park/reuse/destruction and detach/destroy also pass; no page/console errors. Acceptance tracker current followup build has 3/3 required renderer-only rows passing (one source, two native-browser); installed/product acceptance is not claimed.
- Followup changes only ghost module, focused source/native tests, README and this plan. First commit 639422d remains the base; no push.

## Initial commit results (historical -7 candidate)
- Public class is already exported through src/index.js; no second renderer/export alias or manifest churn was needed. New module: src/ghost-actor.js; small facade/lifecycle integration: src/renderer-facade.js. README documents the full contract and counters.
- Source QA worker 69920e12-2b58-457b-9bc8-2c229378cc9d was verified running and owned only scripts/validate-ghost-frame.js. Final result: 12 valid cases, 60 malformed cases, nested snapshot copying, detached no-allocation staging, and idempotent teardown pass. Its sparse-array finding was fixed; no remaining concrete review findings.
- Passed npm run check:types, check:jsdoc, check:imports, check:components, check:console and check:renderer. Full asset-provenance npm test was not rerun: no assets changed, and this sparse lane intentionally excludes assets.
- Passed scripts/validate-ghost-browser.js using the actual facade and PlayCanvas in Chromium/SwiftShader under /home/derrick/.dsh/projects/aerobeat/.browser.lock. Two real mode captures at 960x600, DPR 1. Flow: 19,236 changed pixels; Boxing: 21,175; all changed signal pixels satisfy the cyan test. Exact sample head (-7,2.5,.45) and left wrist (-7.6,1.2,.45); one material/two meshes/22 parts unchanged after 300 repeated frames per mode. Real WebGL context loss/restore, staging during loss, hide/clear, host park/reuse/destruction and detach/destroy pass. No page or console errors.
- Renderer-native evidence (local, ignored): screenshots/ghost/flow.png, screenshots/ghost/boxing.png, screenshots/ghost/results.json. These are NOT assembly Play/IWER screenshots, mockup-fidelity verdicts or Quest 2 timing measurements. Parent still owns those product acceptance checks. The fixed lateral placement requires the parent to confirm actual Play/XR framing; this native test deliberately centers the camera on the ghost for its renderer-boundary capture.
- Existing node_modules were reused with an ignored symlink. A temporary asset symlink supplied native tests without changing source assets; it was removed and sparse exclusions reapplied. Small .testbed sources were included to run existing checks. Canonical checkout remained clean and behind origin by three commits.
- Live acceptance tracker owned by session 5760798a-e7ce-4614-9d15-8acad3746955: keys ghost-frame-contract, ghost-native-flow-boxing, ghost-native-lifecycle. Scope is only renderer source/native boundary, not overall product acceptance.
- No unresolved renderer blocker. No push. Assembly integration is the next executable owner action.

## UI fidelity and evidence scope
Parent owns genuine built Play/IWER and release fidelity. Its freeform ghost-playing-flow/boxing states and approved concept reference remain binding. This lane supplies renderer functionality and may capture native renderer output under the shared browser lock. Source checks are not product visual acceptance or Quest 2 proof. No source-only pixel/fidelity verdict will be issued.

Documentation: update owning renderer README with API, world conversion, lifecycle, counters and no-scoring boundary. No package manifest churn or assets/UI/theming changes.
