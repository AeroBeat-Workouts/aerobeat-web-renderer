# Mixed renderer with canonical knee art

Status: source integration complete; approved by Parent on December 5 at 11:27 ET.
Owner: delegated coder6ce. Bead: aerobeat-web-renderer-rmu.
Root: aerobeat-web-assembly-zffk.3.58.3.
Root plan: /home/derrick/.dsh/projects/aerobeat/aerobeat-web-assembly-menu-integration/.plans/2026-12-02-round5-real-menu.md

## Decision and next check
Integrate only the approved knee producer hunks onto exact Mixed base
88dab52e3c02e6b7aa151913225c550b1e6ef1c6 in this detached worktree.
Next check: existing canonical asset/knee and common-lane source scripts.
No browser/build/fleet/product acceptance is authorized in this lane.

## Scope and references
- Flow admission: 0d254f1e306749264dc2c4f29c72c51010363dcf.
- Canonical art/runtime: 2c34e514cf6a23d719e5f8980d034c8378ae09fd.
- Authoritative C19 scene lines 589–638 and gameplay-assets.js.
- Preserve transition timeline/duration, applyGameplayLaneFrame, headed native lane,
  heading-following VR HUD parenting, and transport cleanup from base88.
- Keep all eleven original 0.0.13 assets byte-identical. Add only the three approved
  dcad70e4 GLBs and their exact catalog metadata.
- No camera-fit29/76944ed, facade/model replacement, foreign tree or branch mutation,
  Root changes, private bootstrap, source publication or Git ref push.

## Tasks
1. Complete: inspect README, status/worktree policy; create exact detached worktree;
   create/claim renderer Bead and normal Dolt push/readback.
2. Complete: apply bounded Flow and canonical knee source/assets/test hunks.
3. Complete: run existing relevant source scripts and review preserved Mixed behavior.
4. Complete: document results here and in README. Close/synchronize Bead and commit
   explicit owned files locally at handoff; no source ref push is authorized.

## Evidence scope
This is a bounded producer source integration. Screenshots are N/A: browser/build
checks are explicitly excluded. Root owner supplies the genuine affected-build check.
No installed or visual acceptance is claimed by source tests.

## Results
Applied only the three donor source files, three donor tests, README knee documentation,
and three exact GLBs. The only merge conflict was the adjacent material/marker methods:
retained base88's gameplayRoot marker parenting and added only canonical knee unlit handling.
No whole facade/model replacement. All transition source/art/tests, common-lane/HUD tests,
and historical gameplay assets remain byte-identical to base88. Catalog, three GLBs and
three knee/asset tests match C19 exactly.

Commands run from this worktree, all passing unless stated:
- `node --check src/renderer-facade.js`
- `node scripts/validate-knee-visuals.js`
- `node scripts/validate-gameplay-assets.js`
- `node scripts/validate-gameplay-lane-frame.js`
- `node scripts/validate-renderer-facade.js`
- `npm run check:renderer` (all 18 existing scripts)
- `npm run check:types`
- `npm run check:jsdoc`
- `npm run check:imports`
- `npm run check:components`
- `node scripts/validate-transition-cue-model.js` (1,515 exact V6 pose comparisons)
- `node scripts/validate-transition-sign-source.js` (3,792 vertices; disposal/clock checks)
- `node scripts/sync-gameplay-assets.js --verify`
- `node scripts/test-sync-gameplay-assets-provenance.js`
- `git diff --check HEAD`

`node scripts/validate-pack-inventory.js` could not complete: its existing child
`npm pack --dry-run --json --ignore-scripts` failed EROFS writing the default cache at
/home/derrick/.npm/_cacache/tmp/679ba871 outside the delegated writable scope.
No escalation, retry through another cache, or new pack mechanism was attempted.
Parent must run this existing check in its normal permitted environment.

Dependencies: own untracked node_modules symlink to ../aerobeat-web-renderer/node_modules;
no install, dependency manifest/lock change or canonical mutation. All observed source
checks resolved successfully. No browser/build/fleet or physical-device check was run;
Root's ordinary affected-build integration remains Parent-owned. No source was published.
Canonical renderer main remains clean at 445e1d18801c522f1ce1a6e6ffc12d54ec23d0ba.

## Approved exact-package-list follow-up

Owner: delegated coder6ce. Bead: aerobeat-web-renderer-qht, discovered from renderer-rmu and linked to Root58.3.

On December 5 at 12:07 ET, Parent ran the existing package check through supported native approval. The actual assertion failed because its exact list omitted four already-approved Mixed files from base88: `docs/decisions/transition-signs-v6.md`, `src/transition-cue-model.js`, `src/transition-sign-art.js`, and `src/transition-sign-component.js`. The package contains94 files, not90. This is a stale test oracle, not a shipping defect or a build blocker.

Parent approved adding only those four exact members and changing the expected count to94. No runtime, asset, API, package manifest, lock, hash, negative assertion or canonical head changes are allowed. The correction is local in this owned detached worktree, with this plan as its record. No source ref publication is authorized.

The exact code delta is one four-member list addition and90→94. `node --check scripts/validate-pack-inventory.js` and `git diff --check` pass. All four paths were confirmed in the exact88 Git tree. Parent owns the existing `node scripts/validate-pack-inventory.js` execution in the admitted normal-cache context after this local leaf is handed off; it has not been rerun by this delegated agent. No baseline test rerun or installed acceptance is claimed. Root snapshots, modules and lock remain untouched while Parent owns normal installation.
