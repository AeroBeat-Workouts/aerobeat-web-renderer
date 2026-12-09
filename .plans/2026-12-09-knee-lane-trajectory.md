# Knee cues on the ordinary gameplay lane

Status: renderer trajectory source ready for Parent integration; canonical native geometry/caller handoff still Parent-owned. Approved C4/Derrick14:44/14:46/14:50 and Parent15:13 continuation, December9. Bead `aerobeat-web-renderer-9y0`; owner lead467/renderer-knee-worker reports to Parent3e5f84c5-240b-49f0-8ac0-521abe744917. Worktree `.mixed-engine-renderer`, branch `review/014-quest-ar-c19`, initial clean HEAD183ebcc30afc54237c18a7b014fdcd4da155625e. Preserve all C19/reactive/AR source. Root parent plan `.plans/2026-12-08-daily-quest-p0.md` remains in its owning repository/ledger.

## Current decision and exact next intake

One focused renderer patch is implemented and source-tested. Do not pin this producer into the old untimed caller unchanged. The private sequence row now requires authored `beatCenterMs`, with optional ordinary-note `normalSpawnMs`/`skyPreludeStartMs`. Parent must publish rows with actual runtime trails and helper view from ordinary far spawn, including `cuePhase:"inactive"` before acquisition. Native contact time cannot be recovered from progress or active-only snapshots. Untimed rows reject explicitly; no silent Z0 fallback exists.

Parent owns that caller change, canonical geometry approval, normal whole-producer Root intake/build and one-browser genuine rerecord after final pins. No vendored byte patch. Renderer does not move native judged XY into cells. Extra Root helper/test scope is not assumed until explicitly handed off; do not edit old `.mixed-engine-assembly` or any Root/app/SDK/pin in this renderer pass.

## Approved behavior

Both Flow and Boxing: PREP hollow rings at inner top cells for up-facing reach, STRIKE12-point stars at respective bottom cells with45°toward-athlete tilt for downward slam. Ring/star/trail spawn far with ordinary notes and approach together to authored contact. Preserve approved Dec4/C1 assets/trail, native procedure and Rulebook counts/times. Native helper still owns all XY phase interpolation and measured progress; the renderer adds no gesture clock or scoring path. During descent its existing guide still follows supplied native XY.

## Diagnosis before product edits

- Observed failure: Derrick rejected installed430 knees.webm because overhead/low cues popped in near the athlete. Earlier67/67 genuine functional checks did not establish this visual requirement. This lane did not view the recording or claim new native evidence.
- Execution path: ordinary `targetObjects` uses spawn gating plus `iconRenderPosition`/`timestampToWorldZ`. Knee `kneeHandSequenceObjects` instead gated only helper `view.active`, forced every actor Z0 and excluded matching legacy knee targets from the ordinary path. It could not show far/mid travel.
- Caller gap: read-only trace c5a3d22f-a3fa-44e3-906e-31bf388d29be found `session-render-projection:isRenderableFeedbackType` excludes knee types and native `kneeHandSequenceSnapshot` publishes only prepareStart≤now<recoveryEnd with eventId/trails/view, no timestamps. ID pairing therefore cannot recover a clock. Trace inspected old assembly7ff47f95/gameplay9721657; Parent verified the geometry helper in current Rootmenu-integration. No old Root worktree was edited.
- Geometry gap: current Root `src/knee-hand-sequence-runtime.js:createReachDiskConfig`85–137 supplies calibrated reach-disk pickups (both-hand XR X1.38/1.62, not1/2) and same-event-side endpoints, not independent top/bottom cells. Native `advanceKneeHandSequence` judges those same wrist XY trails; no scored45°3D plane exists. Parent has asked C4 to approve shared trails L(1,2)→(1,0), R(2,2)→(2,0), preserving required hands, procedure, phases and tolerances. Native upper hold must finish before descent; terminal remains authored contact±100ms. Do not change these clocks for visual labels.
- Alternatives/prior checks: corrupted/random art is unlikely; asset hashes pass and model positions are deterministic. Old source tests explicitly protected Z0. No earlier patch was attempted in this lane. The missing caller clock plus deliberate near-plane renderer path explains the symptom without guessing camera, scoring or SDK regressions.
- Verification: actual production SceneModel at far/mid/arrival must place ring/star/C1 on ordinary note Z with exact caller XY. Native GLB hierarchy must show real athlete-facing tilt rather than only its pre-existing in-plane45°spin. Parent final affected-build recording remains the genuine visual test.

Debug record: Problem=near knee pop-in. Cause=missing caller approach data and Z0-only actor path. Evidence=projection/snapshot/model paths above. Earlier approach=real judging/source Z0 tests, not visual trajectory proof. Correction=shared note spawn/Z plus explicit authored input and real strike tilt. Uncertainty=Parent caller and native geometry handoff, then actual pixels.

## Implemented source slice

1. Factored `noteSpawnTiming` from the actual ordinary-note path; both ordinary `targetObjects`/`iconRenderPosition` and knee actors consume it. All existing knee ring/star/progress-ring/trail actors use `timestampToWorldZ` at the same authored contact time. Local C1 bead XY/deviation remains unchanged; one translated stream root carries it in Z.
2. Added strict private authored-time input to sequence rows. Explicit spawn bounds validate. Early inactive rows can approach without starting native input; failed/cancelled/complete, disabled/lost/absent views still disappear. No time inferred from phase/progress, no renderer-generated native geometry.
3. Added endpoint-only−π/4X tilt. Its front normal becomes(0,+√.5,+√.5): upward and toward athlete+Z. Original45°Z spin and all approved GLB bytes remain intact. Pooled groups reset position/tilt on every reuse.
4. Extended existing focused script, not a new proof framework: actual SceneModel far/mid/arrival in Flow+Boxing, paired lane/time/spawn boundaries including prelude, default speed/distance, lifecycle/invalid clocks, and real PlayCanvas nodes from pinned GLBs for face normal, handed reset and C1 remap. Canonical fixture XY exercises the renderer contract only; it is NOT evidence that current native Root geometry has been changed. README documents the changed caller seam.

## Actual validation

PASS exit0 after product patch: `npm run check:types`, `check:jsdoc`, `check:imports`, `check:components`, `check:console`, `node scripts/validate-gameplay-assets.js`, full `npm run check:renderer`, `git diff --check`. Job bash-507 collected. Focused `node scripts/validate-knee-visuals.js` PASS again after terminal-state test addition. Initial regression fixture failures were corrected using the existing trusted config parser and native Entity hierarchy activation; no product assertion was weakened.

Baseline full `npm run check` reached existing pack inventory then failed EROFS opening `/home/derrick/.npm/_cacache/tmp/f81c78e3` through `npm pack --dry-run --json --ignore-scripts`. Job bash-493 collected. No escalation, cache reroute or retry of that denied operation. Logs `.tmp/knee-lane-baseline-20261209.log` and `.tmp/knee-lane-renderer-pass-20261209.log`. Normal package/build remains for Parent's admitted context; this producer has no separate build script. No browser/hardware/native/installed visual acceptance.

Native tracker in this delegated renderer session retains required source rows `flow-knee-lane` and `boxing-knee-lane`; both remain pending until coherent caller/native geometry integration. Source tests alone do not close the native mismatch. Parent owns installed matrix; installed430 remains visual-FAIL. Prior modifier scope was explicitly superseded by this new task, not its old geometry failures claimed resolved.

## Custody and handoff

Owned coherent files only: `src/gameplay-scene-model.js`, `src/renderer-facade.js`, `scripts/validate-knee-visuals.js`, `README.md`, this plan. No raw assets, defaults, Root/app/native SDK/caller, server, pin or canonical-main changes. One read-only trace worker finished; no second coder/auditor chain and no live jobs. Commit/push only these files on the existing branch; Parent owns final whole-producer pin/build/QA. Renderer source handoff does not authorize publication or close Bead9y0 while dependencies remain.
