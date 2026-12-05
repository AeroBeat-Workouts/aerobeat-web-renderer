# Ghost round 3: truthful controllers and calibrated inferred rig

Status: source implementation and focused QA complete; parent affected-build QA remains. Scope approved by C4 at 18:47 ET in parent assembly round3 plan. Bead `aerobeat-web-assembly-0rkgj` remains owned and claimed by parent Lead.

Current decision: keep the current model for motion work; no final model invention, UI, scorer or recording edits. Preserve supplied hands/equipment and infer the body instead.
Next acceptance check: parent imports this renderer commit and metadata, then exercises actual flat/XR motion, realistic calibrated reach, stance/facing and pause. Source actor/null-device checks pass. Parent owns affected-build QA and model approval. Live source-only acceptance row keys: truthful-hands, fixed-calibrated-rig, athletic-bases-pause (this child session's native acceptance tracker).
Owner: renderer child of parent session-ac7c7ec8-461f-4036-a216-16f142311665. Source: current detached renderer ref 26bb60b6; no branch switch. Parent assembly is read-only for this lane.

## Approved tasks

1. Diagnose wrist shortening and hand orientation loss; confirm optional metadata with parent. Complete. Details in `docs/decisions/2026-12-04-ghost-round3-rig.md`.
2. Implement calibrated dimensions, bounded spatial head/hand body follow, athletic inferred bases and truthful hands/equipment. Complete. Files: `src/ghost-actor.js`, `src/ghost-pose.js`.
3. Run focused regression and standard source checks; review unavoidable complexity. Complete. QA worker 043b24d5-72dd-4501-a742-0d606de14a33 verified running; exclusive ownership of `scripts/validate-ghost-frame.js`. It tests metadata, actual hand/equipment transforms, lengths and stance. Parent retains solver tests.
4. Document contract, inference limits and validation; commit explicit owned files and push current ref. Complete. README and decision record are renderer-owned. Do not close parent Bead or claim product acceptance.

## Gate review and evidence boundary

Retain the existing source/type/import/component checks and focused production actor transform tests. Screenshot evidence is N/A for this source-only lane; parent owns actual built flat/XR visual QA. No browser, remote or GPU work is authorized here. No new proof framework or runtime diagnostics are introduced. Model approval remains mandatory before playable publication.

Metadata: optional exact `rig:{eyeHeight,shoulderWidth,armLength}` with finite positive world-unit numbers and optional `stance:'orthodox'|'southpaw'`. Old frames keep inferred legacy proportions. No tracked-feet claim. Full controller poses are authoritative even when physically inconsistent; inferred arms may end short rather than stretch or falsify the controller.

## Results

Initial inspection directly confirmed controller transforms used clamped solver hand output and visible-hand rotation reset. Existing 41 solver tests including 1000-pose sweep passed before calibrated cases were added. Typecheck caught missing Z in the existing 2D judge projection helper; follow calculation now explicitly retains supplied Z. Final `npm run check:types`, `npm run check:renderer`, and `git diff --check` pass. Solver: 42 cases including 1000-pose sweep; actor:32 pose cases/27 stance cases/25 valid/112 malformed contracts. Maximum local wrist/hand endpoint error0 WU, world error5.219642492856689e-6 WU, angular mismatch0 radians. `npm test` fails only at existing missing asset input `assets/gameplay/0.0.13/inventory.v1.json` (ENOENT), before renderer checks; preceding source gates pass. Focused QA completed and collected. No browser/remote/GPU work performed. Full affected-build QA and model approval remain parent work. Unavoidable complexity: deterministic facing/stance, calibrated proportions and existing fixed two-bone solve. Existing numeric part-index coupling was noted, but a new name map is not required for this fix. Initial source checkpoint e4c7cef was pushed. Parent then corrected XR half-shoulder constant to the actual exported .18m (.36m total) and identified Flow's behind-grip root convention. Follow-up preserves equipment root/q exactly while placing visible Flow hand and inferred arm at canonical hilt center (rotated local+X .09×pose.scale). No metadata added. Focused actor checks and typecheck pass after correction; actual hilt mesh center/visible hand alignment is asserted. Exact final SHA/tree and remote verification are supplied to parent.
