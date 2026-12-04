# Production ghost human model corrections

Status: implementing approved C4 plan shape (14:21); parent Bead aerobeat-web-assembly-0rkgj remains parent-owned/in_progress.
Owner: renderer Task Lead; report through parent assembly owner session-ac7c7ec8-461f-4036-a216-16f142311665.
Parent plan: /home/derrick/.dsh/projects/aerobeat/.ghosts-runtime-candidate/.plans/2026-12-04-ghosts-round2.md.

## Decision and next check
Restore world scale 1, connected tapered torso/hips and shaped head, inferred body follow and fixed-length cosmetic arms. Preserve shader, exact supplied rotations, absolute-frame determinism and lifecycle. Next: focused Node pose/actor tests. Parent alone owns real rendered acceptance, model approval, assembly and publication. No browser/hardware work here.

## Diagnosis before editing
Observed: Derrick reports tiny stack-of-ovals, static-looking head/sabers and stretched arms. Path: setGhostFrame -> GhostActor.setFrame -> inferred body parts and wrist roots. Source confirms root scale .6; sphere-only torso/hips/head; elbow midpoint and variable limb lengths. Head and wrists ALREADY copy supplied quaternions. Prior framing changes moved/shrank the actor rather than changing anatomy. Recording motion variation remains parent-owned/unknown; no rotation invention is appropriate. Smallest repair: scale 1, bounded shaped torso/head, head-derived torso/hip lean and deterministic two-bone reach clamp. Test dimensions, connected joints, exact rotations/segment lengths, idempotent seek/pause and resource teardown. Actual silhouette/framing require parent's real flat/XR render.

Problem: undersized disconnected-looking body and stretched inferred arms.
Evidence: ghost-actor.js baseline eaf4d05 root .6, ellipsoid-only body, midpoint elbow.
Corrective action: full-size human proportions, shaped silhouette, head-follow inference, cosmetic reach retarget.
Remaining uncertainty: full-size flat/XR fit, visual human approval, genuine recorded motion.

## Tasks
1. Implement actor and tiny private solver. Worker coder 5c3325c5-d177-48cc-a95c-f6306a37ae64 owns ghost-pose.js and solver tests; direct-child running registration verified. Lead owns actor and integration.
2. Run focused source tests plus types/repo checks. No source test substitutes for real render.
3. Update README and obsolete count/scale assertions, commit and push existing refs/heads/ghosts-7s3p-renderer-eaf4d05 without switching branches. Hand off exact results and next integration build.

## Results
- Implemented: scale 1; neutral 3.43-WU body, .86-WU shoulder width; tapered connected torso/hips, subtle jaw and local -Z nose, cylindrical limbs. Kept offset (-3.3,-.3,-4.5), original cyan shader and all equipment child art/transforms. Head/wrist quaternions and equipment scales remain supplied exactly. Inferred body lean is bounded at .22 WU per horizontal axis and uses only current head position/tilt.
- Two-bone cosmetic arms use fixed .58/.55-WU segments. Only visual hand/equipment position clamps to [.030001,1.129999] WU shoulder distance. No recording/score/collision mutation. Finite extreme hand targets are covered; astronomical shoulder coordinates cannot preserve sub-unit lengths under IEEE-754, and pole singularity fallback is deterministic rather than continuous.
- PASS: node scripts/validate-ghost-pose.js (41 named tests including 1,000-pose sweep). PASS: node scripts/validate-ghost-frame.js (12 production actor null-device cases, 16 valid normalization cases, 73 invalid cases; exact quaternion propagation/reset, dimensions, segment endpoints, head-follow, pause/seek and lifecycle). Both scripts now run in check:renderer.
- PASS: npm run check:renderer, npm run check:types, initial check:jsdoc/imports/components/console, browser-script syntax and git diff --check. Full npm run check stops at check:assets: checkout lacks assets/gameplay/0.0.13/inventory.v1.json (ENOENT). Assets were not touched or fabricated.
- Focused worker QA PASS: actual new torso/head meshes closed with outward winding (torso 60 triangles, head 76). No demonstrated likely defect found. Null-device source geometry/transforms only; no pixels or visual acceptance.
- Updated README and obsolete native ghost test scale/count/translation expectations. Existing real framing/pixel/lifecycle assertions remain; native tests were NOT run under this assignment.
- Acceptance remains in parent session-ac7c7ec8-461f-4036-a216-16f142311665's native matrix (human-scale-silhouette, recorded-head-motion, recorded-tools-orientation, natural-length-ik and model-proof-approval). These source checks support but do not pass its rendered/human gates.
- Ready for parent build integration and real flat/XR turntable/Play proof. Risks requiring real render: full-size viewport/lane fit with unchanged offset, human-readable head and silhouette, elbow pole behavior and visible retarget for genuine extreme recording anchors. Parent supplies actual varied motion, approves model and owns publication.
- Commit/push target: existing refs/heads/ghosts-7s3p-renderer-eaf4d05 on origin; keep detached checkout, no branch switch or main release. Exact implementation commit is recorded by Git/handoff.
