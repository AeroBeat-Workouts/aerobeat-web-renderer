# Ghost round 3 rig correction

Approved scope: parent assembly plan `2026-12-04-ghosts-round3.md`, Bead `aerobeat-web-assembly-0rkgj`. This renderer slice owns motion inference, not final model choice or assembly acceptance.

## Diagnosis

Observed failure: `GhostActor.setFrame` used `solveGhostArm().hand` to place both the visible hand and equipment. The solver clamps shoulder reach to 1.129999 world units. A controller beyond this distance therefore loses real translation. `pose()` also reset the visible hand rotation to identity. Equipment orientation itself was copied correctly.

Expected: supplied controller anchors and quaternions remain authoritative. Inferred arms cannot shorten controller motion or stretch to hide inconsistent source anatomy.

Execution path: normalized ghost frame → judge-to-presentation anchor conversion → fixed-length arm solver → hand/equipment transforms. The solver output, not recorder data loss, caused the measured position change. Fixed world-unit body proportions also ignored mode-dependent calibration scale.

Alternative hypotheses: assembly sampling can independently reduce motion fidelity; that is parent-owned. Quaternion loss in this renderer's equipment path is contradicted by its explicit quaternion copy. There were no prior fixes in this slice. Unknown: physical headset appearance and final model choice remain parent acceptance work.

Minimal reproduction: supply a wrist more than 1.13 world units from its inferred shoulder with a nonidentity quaternion. Compare production actor equipment and visible-hand transforms against the supplied pose. Verification also covers calibrated reach, both stances, repeated paused frames and mode/seek changes.

## Contract and implementation

Optional `rig:{eyeHeight,shoulderWidth,armLength}` has exactly three finite positive numbers, all in world units. `armLength` is shoulder-to-wrist total length, not full span. Optional `stance` is `orthodox` or `southpaw`; Boxing defaults orthodox. Old frames remain valid. No source-mode flag is added.

Legacy defaults are inferred proportions: eye height 2.95, shoulder width 0.78, total arm length 1.13 world units. Camera sources without physical calibration must not label these measured. XR callers derive eyeHeight = shoulderHeightM / (0.818/0.936) / cellMetres, armLength = (armSpanM/2 - 0.18) / cellMetres, shoulderWidth = 0.36 / cellMetres.

Equipment uses the full supplied anchor and quaternion. Visible Flow hands and inferred arms target the existing canonical hilt center, root + orientation × (0.09 × pose.scale, 0, 0); the source intentionally offsets the tool root behind the physical grip. This is geometry-derived, not new animation or metadata. Boxing hands retain the supplied glove/knuckle anchor, without a raw physical-grip claim. Both hands copy the supplied quaternion. Arms retain calibrated fixed segment lengths, with a deterministic elbow pole. Body, shoulder follow, stance and feet are inferred from current head/hands only, without temporal integration. If supplied poses are physically inconsistent, an inferred arm may end short of its truthful hand rather than stretch or move the controller. Feet are not tracked; their floor and stance are inferred, not physical foot contact.

Flow uses spread feet and bent knees. Boxing uses a staggered, slightly turned orthodox/southpaw base. Head-facing yaw turns these bases. Supplied hand positions always override a ready-guard silhouette: this renderer does not fabricate guard hands when the source places them elsewhere.

## Validation and handoff

Source/null-device transform checks are not pixels or installed acceptance. Browser, remote and GPU work belong to the parent.

Final checks: `npm run check:types`, `npm run check:renderer`, and `git diff --check` pass. The arm solver has 42 cases including a 1000-pose sweep and calibrated fixed lengths. Production actor checks pass 32 pose/mode/rig/orientation cases, 27 stance/rig/yaw cases, 25 valid frames and 112 malformed inputs, plus lifecycle and deterministic pause/seek. Maximum supplied-to-actual equipment/visible-hand local endpoint error is 0 WU; actual world-transform endpoint error is 0.000005219642492856689 WU (Float32 precision); quaternion angular mismatch is 0 radians. The current rig also keeps its calibrated trunk length fixed during spatial body follow.

`npm test` reaches the existing asset verification gate but fails because this checkout lacks `assets/gameplay/0.0.13/inventory.v1.json` (ENOENT). Earlier type, JSDoc, import, component and console checks pass. No asset files or unrelated source were changed to bypass this missing-input condition.

Review: one focused QA child covered the production actor. It caught the initial missing-Z assumption in the 2D judge projection helper; the actor now explicitly retains source Z. After fixed-length trunk follow, stance symmetry assertions use the actual pelvis origin rather than assuming the pelvis is directly under the head. Relevant existing numeric part indices are somewhat fragile; a named-part map would reduce reorder risk but add an unnecessary structure to this bounded correction. No framework or cleanup expansion was added. Unavoidable complexity is limited to current-frame facing/stance offsets, calibrated fixed segment lengths and the existing deterministic two-bone solve.

Debugging record: Problem: shortened controller motion and unrotated hands. Root cause: shared IK clamp output and hand identity reset. Failed approaches: none in this slice. Corrective action: separate truthful tracked transforms from fixed-length body inference; accept calibrated proportions. Verification: production actor endpoint/quaternion and deterministic stance tests. Remaining uncertainty: actual affected-build visual acceptance and human model approval.
