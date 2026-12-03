# Approved A ghost renderer

Status: renderer implementation and assigned checks complete; ready for assembly integration. No push authorized. Bead: aerobeat-web-renderer-514.
Owner: renderer Lead worker 5760798a-e7ce-4614-9d15-8acad3746955. Parent assembly Bead: aerobeat-web-assembly-7s3p.

## Current action
Implement one independent pooled visual actor, then run renderer source checks and focused lifecycle/pose tests. Commit owned files in this detached sparse worktree; do not push. Canonical checkout remains untouched.

## References and contract
Parent: /home/derrick/.dsh/projects/aerobeat/.ghosts-design-plan/.plans/2026-12-03-ghosts-runtime.md
Approved design: /home/derrick/.dsh/projects/aerobeat/.ghosts-design-plan/design/ghosts/ghost-board.svg (a0994ad9, revision 2).
Public facade method `setGhostFrame(frame|null)` stages without ticking. Frame: `{mode:'flow'|'boxing',head:{x,y,z},equipmentPoses:[resolved wrist pair],opacity:0..1}`. Inputs are judge-world units. Presentation position is `(judge.x - 1.5 - 7, judge.y, judge.z)`: standard judge conversion plus exactly one renderer-owned -7 X WU lateral displacement. Assembly does not pre-offset. Wrist quaternion/scale are final resolved values. Body below head is inferred cosmetic geometry only. No collision or scoring dependency.

## Tasks
1. Inspect existing world/equipment/lifecycle contracts and claim lane — complete.
2. Implement one pooled neutral low-poly full-body actor and mode equipment with shared rim/band material; public API, bounded diagnostics, explicit lifecycle clearing — complete.
3. Add focused tests, run relevant existing checks, document API and evidence limits — complete.
4. Commit explicit owned files and hand off API, results and commit; no push — complete at final commit/handoff checkpoint.

## Results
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
