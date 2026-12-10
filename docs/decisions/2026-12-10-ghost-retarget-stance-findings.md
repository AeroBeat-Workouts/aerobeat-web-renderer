# Ghost retarget stance findings (Bead 77urm)

## Why

On December 10 at 08:17, Derrick reviewed the raw-Meshy auto-fit video. He said the skeleton was being forced into poses that break it, compared with how athletes stand in the reference renders. The references are `design/ghosts/concepts/round3/b-contour-boxing.png` (guard) and `design/ghosts/evidence/round6-standard-001/rigged-006/high-flow-front.png` (Flow light squat).

## Measured on every frame of both recordings

The tool is `scripts/_diag2.mjs`: actor + synthetic 31-joint base, renderer `8b04336`. Each cell is the median, with the range in brackets.

| Quantity | Flow recording | Boxing recording | Reference stance |
|---|---|---|---|
| Elbow flex | 0.1° (arms locked straight) | 137° (81–157°) | Flow ~20–40°; guard ~110–130° |
| Elbow height / flare | — | upper arm −18° from horizontal; elbow 0.64 WU outward | guard elbows down (≈ −60°) and tucked |
| Hand target / arm reach | 1.25× (up to 2.5×) | 0.41× | ≤ 1.0 |
| Wrist deviation from forearm | 92° | 59° (up to 155°) | ≤ ~60° |
| Forearm→hand rotation | 107° | 78° (up to 178°) | roll ≤ ~±90° |
| Knee flex | 52° constant | 52° constant | Flow 20–35°; guard 10–25° |
| Thigh from vertical | 36° | 27–41° | Flow ≈ 20°; guard ≈ 10° |

## Causes

The first five are renderer issues, being fixed in this lane. The sixth is a data issue.

1. **Legs.** Pelvis, floor and ankles come from the legacy 16-part proportions: pelvis = head − 1.49·s, floor = head.y − eyeHeight. The rig solves its legs with its own, different lengths. So the knees fold about 52° on every frame, whatever the athlete does.
2. **Elbows.** The bend direction (pole) is the legacy inferred elbow, which points sideways. That flares the guard into "chicken wings". There is no anatomical pole.
3. **No joint limits.** Elbow, knee, wrist swing and forearm roll can take any angle.
4. **Hand convention.** The recorded controller quaternion is applied to the hand without limits. The two XR recordings were scripted in IWER, not captured on a headset, and their controller rotations change smoothly but arbitrarily between scoring windows. So the hand delta can break the wrist.
5. **Arm reach.** Arms are not stretched (correct), so when a hand target lies beyond reach the arm locks straight and leaves a gap.
6. **Data issue.** In the Flow recording, wrists sit 1.2–2.5 arm lengths from the shoulder. The Flow XR mapping uses a 0.6 m lane cell and a 0.9 m hit distance, not body proportions, so judge-space Flow anchors are not body-scaled. A real headset capture is needed before judging Flow arm poses.

## Renderer changes in progress

- Build the body from the rig's own proportions: scale from the recorded eye height, place the head on the recorded head, and keep the ankles on the inferred floor. Standing should then give near-straight legs, and a lowered head should bend the knees.
- Anatomical elbow and knee poles: elbows down, back and slightly out; knees forward over the toes.
- Joint limits:
  - elbow flex ≤ 150°
  - knee flex ≤ 140°
  - wrist swing ≤ 60°
  - total forearm roll ±100°
  - head relative to the chest ≤ 70°

  When a limit clamps, the hand may leave its target; bones never stretch.

## For the asset Lead's rig spec (Bead 4s8b4)

- Keep contract-005 joint names, order and parents. Fit **pivot positions to the new body**, especially shoulders (Arm), elbows (ForeArm), wrists (Wrist), hips (UpLeg), knees (Leg) and ankles (Foot). The retarget now uses the rig's own bone lengths, so badly placed pivots show up directly as bad poses.
- **Rest pose: T-pose with palms down**, Wrist→Hand along the forearm axis, and rest bone local axes identity (as in contract-005). The hand-rotation correction is built from this rest frame. A rest pose with palms forward or a rolled hand would rotate every recorded hand.
- Report the **measured standing eye height** of the authored body in world units: the Head joint Y and the eye Y. The renderer scales the body uniformly from the recorded eye height and has no other scale input.
- **Elbow and knee bend axis:** model the arms and legs with a slight natural bend in rest (about 5°, elbow toward back, knee toward front), or make sure the weights deform cleanly at 0–150° elbow and 0–140° knee flex. Test guard (elbow ~120°, hands at chin), punch extension, Flow light squat (knee ~30°) and deep squat (knee ~110°).
- **Forearm twist:** weight ForeArmTwist mid-shaft so ±50° of roll there, plus ±50° at Wrist, spreads without a candy-wrapper pinch.
- **Fingers:** none, as before. Keep `grip`/`fist` morph targets on the new mesh, because open flat hands read badly around equipment.
- Garments must share the base's exact rest skeleton (inverse binds equal within 1e-4). Each needs `asset.extras.aerobeatGarment`, and the base needs `mesh.extras.aerobeatCoverage`. Use the postprocess in `scripts/blender/build-ghost-layered-fixture.py`; it now labels JPEG maps correctly.
- Branding on garments and equipment uses Derrick's approved kit: shared SDK `60c75fb4`, reference `aerobeat-web-ui/src/brand/README.md` (logo, fonts, roles). The renderer adds no branding of its own.
- **Inverse binds are per body, not the contract's.** Each body exports its own fitted rest hierarchy and matching inverse binds. The importer only checks that they agree with each other. Garments reuse that body's exact rest skeleton. Use contract world units (eyes about 3.1–3.2 WU), not metres: the retarget clamps its eye-height scale to 0.5–2×.
- **Warning:** `build-ghost-layered-fixture.py`'s postprocess overwrites joint TRS and inverse binds with the contract's values. That suits the synthetic fixture only. Real bodies should reuse just its extras, image, clip and rig-marker writing.
