# Cooperative gameplay shader prewarm

## Decision and next check
C4 explicitly authorized immediate bounded supplier repair December8 2026 at17:10ET. Parent assembly P0 Bead: aerobeat-web-assembly-fz8cg; approved parent plan: `/home/derrick/.dsh/projects/aerobeat/aerobeat-web-assembly-menu-integration/.plans/2026-12-08-daily-quest-p0.md`. Owning renderer Bead **aerobeat-web-renderer-spw** claimed. Current branch stays `review/014-quest-ar-c19`, clean starting commit `e04670d230dcc5ab020e124204a7ef6e08b39edb`.

Source scope complete: actual facade regression verifies real host-task interleave, restored host scene/material/device state at each boundary, and readiness only after current-generation completion. Next acceptance check is Parent's sole-Spark rebuilt loading replay and performance measurement. No browser/cloud/account/assembly/pin/E2E edits here. Existing passive AR APIs and all existing shader/state checks stay intact. No new worker or UI.

## Diagnosis before production edits
Observed: fresh installed admin loading profile reports a214ms long task in asset-ready → prewarmGameplayPools → warmPooledPrograms → renderComposition, including native shader finalization (~72ms sampled self). Evidence: `/home/derrick/.dsh/projects/aerobeat/aerobeat-web-assembly-menu-integration/.tmp/daily-xr-fresh-admin-profile-findings.md`, item35. This does not establish physical Quest timing; the larger IWER/native graphics query waits are separate and not assigned here.

Expected: mandatory pool/variant prewarm must not batch every creation and shader draw into one loading task; the host must have real task opportunities while readiness stays pending.

Causal path: attach/attachHosted/context restore chains the loader's ready promise directly into synchronous Flow-slice warmup and all-pool prewarm. The latter acquires every live/aftermath pool, glyph and feedback textures, then synchronously renders all idle meshes in four lit/unlit opaque/faded states for current and base materials, restored-current pass and hazard glow. No host task can interleave. Adding only a promise/microtask between outer methods would not break that task.

Most likely cause: aggregate synchronous allocation + all-mesh variant submission/link finalization in the ready callback. Alternative: an individual native compile/link may itself block; JS cannot preempt it. The repair can bound batches to an entity/state draw, not guarantee a GPU-call duration. Flow-slice assertion pass also needs to remain scheduled separately and retain its submission/program proof.

Prior attempts: none in this supplier slice. Existing synchronous cleanup assumes there are no intervening host frames; inserting awaits inside its temporarily enabled/material-mutated scope would corrupt production rendering. Restoration must finish before each yield. Previously published generation before warming and loader-ready status also cannot become early readiness when work becomes asynchronous.

Unknowns: actual per-draw device cost after repair; Parent's same built reprofile resolves it. Context/detach/light-mode races are exercised as source lifecycle checks, not simulated headset performance.

Minimal verification: call actual facade warmup using bounded native PlayCanvas test fixtures, observe timer interleave and idle production state, settle readiness after all work, cancel at a yield and throw a render error. Run existing facade/VR/AR checks. No standalone toy warmup implementation.

Recommended repair: use real host-task yielding between pool acquisitions and entity/state submissions; keep each temporary draw atomic with complete restoration before yielding; check captured app/device/asset generation after every yield; await the whole sequence in existing load promise, gate existing asset readiness during warmup and expose failure without deleting fallback/error checks. Preserve Flow first-cut signed-program validation and native XR updates.

Debug record: Problem=214ms aggregate prewarm task. Cause=all-pool synchronous shader draws in asset-ready callback. Evidence=fresh installed profile plus actual facade1164–1232. Failed approaches=none. Corrective action=bounded entity/state host-task chunks with atomic restoration and readiness/cancellation. Verification=focused actual-method test + existing source checks; Parent built reprofile. Remaining uncertainty=native GPU atomic waits/physical Quest.

## Execution and ownership
1. COMPLETE: Task Lead implemented bounded owning `src/renderer-facade.js` slice and README contract. No AR behavior or host wiring changes.
2. COMPLETE: ordinary worker79425dc8-2e58-4b08-b434-5788dd4a0d01 added `scripts/validate-gameplay-prewarm.js`; no existing test adaptation needed. It is wired into existing `check:renderer`.
3. COMPLETE supplier checks: focused regression and existing facade/VR/AR plus type/JSDoc/import/component gates passed. Supplier publication uses explicit owned files on the current branch. Final Git handoff supplies the full commit/tree pin and pushed verification; Parent owns intake and actual build/performance acceptance.
4. Documentation: update owning README prewarm contract and this plan with actual results. Parent updates assembly references and performs actual rebuilt profile; no source-test performance claim.

## Results
Source cause confirmed: one ready callback submitted all pools and shader-state passes synchronously. The fix yields real timer tasks between allocations/textures and each entity/state offscreen draw. Native host XR callbacks/ticks remain host-owned. Every temporary material/visibility/transform/device-target change is restored before a task boundary. Existing current/base × lit/unlit × opaque/faded passes, restored-current pass, feedback textures, hazard glow and signed Flow submission/ready-program assertions are retained. An individual native link and the isolated signed Flow check remain atomic; this patch cannot preempt driver work.

Actual source checks: `npm run check:types && npm run check:jsdoc && npm run check:imports && npm run check:components && npm run check:renderer && git diff --check` exit0. Existing20 renderer validators (including actual facade, VR/AR mode and AR-aperture fixtures) all passed. New source regression passed108 isolated draws in its all-pool fixture and13 assertion groups: allocation and shader-pass host-task interleave (including a single entity's nine draws with a real timer between each pass); full current/base state set; active exclusion; feedback/glow; state/target restoration; thrown-render error; detach/context/generation cancellation during allocation and draws; real restore-entry promise pending until final ready/error; overlapping rewarm counters; no stale generation readiness.

Test fixture uses real PlayCanvas AppBase/entities/materials and NullGraphicsDevice with synthetic containers and intercepted native renderComposition submission. Its independent signed-Flow GPU prerequisite is pre-marked complete, not fake-linked. No browser, GPU-link validation, actual build, installed replay or performance measurement ran here. Parent retains the sole real-browser build/reprofile boundary and existing acceptance matrix. Screenshots N/A for this nonvisual supplier/source slice. No timing reduction or physical Quest fix is claimed.

The regression exposed an intermediate implementation defect: after a generation changed at a real task boundary, the canceled task cleared pending but could publish the replacement loader's ready state. Readiness now also requires the established task's completed current generation; exact stale-publication assertion changed from FAIL to PASS. No completion or native readiness is fabricated.

Only production change is the facade's asset-ready/pool/shader preparation slice. README and existing package test command document/run the regression. No branch reset, foreign stash, pin, assembly, E2E, cloud/account or browser change. Preserve C19's existing passive AR APIs and keep assembly AR host wiring stashed. Supplier commit/tree and pushed status are returned in the final handoff; parent must intake that exact pin before actual reprofile.
