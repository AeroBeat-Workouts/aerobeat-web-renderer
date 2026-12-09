# Preserve full XR track width and matching shadows

Source complete20:03 ET. Owner Lead a2f85f1b; Bead aerobeat-web-renderer-2ap; CURRENT review/014-quest-ar-c19. Parent assembly v45d5/fz8cg owns pin intake and actual built/installed four-world XR captures. Final exact SHA/tree is recorded in Bead2ap and parent report.

## Approved change
Parent's19:58 exact extension supersedes730dde4's fixed-only2.52m policy. xrTrackJoinGeometry uses widthWU=max(native4.2WU,2.52m×rig.scale); addTrack scales ONLY track mesh X by widthWU/4.2. Typical Flow.6, default Boxing.4 and measured Boxing.425 are physically2.52m. Large Boxing.7 retains native4.2WU/2.94m rather than shrinking. FloorY/nearZ/radius/platform/poses/genuine calibration and actor coordinates/scales/rules are untouched. Aqua/Aero retain glass1mm above water, below.012m cap. No Aqua causation claim: pre-Aqua8087 andf1 scene-model geometry were byte-identical.

Only additional facade edit is syncShadowReceiverToTrack: native receiver width=4.2×actual track.scale.x, and the early-return guard includes width. Height/thickness/depth placement stay unchanged. No other facade/XR/GPU/Root code changed.

## Source checks
- Existing facade validator PASS: Flow.6, measured Boxing.425 (old1.785m), default Boxing.4 (old1.68m), large Boxing.7, both floor tops and multiple shoulder heights. Nontrack actors equal original controls. A real native PlayCanvas Entity receiver follows scaled width, catches width-only changes even at unchanged Z, restores width and returns to native4.2WU after XR. All height/thickness/72-WU-depth values retained.
- Job1084 facade, actual pinned gameplay assets, Boxing obstacle shapes, lane-frame Node validators + types/jsdoc/imports/components and diff --check PASS. Earlier1082 stopped at a new Boxing-Lanes fixture missing authoritative timing; corrected to its existing required120/240ms values, no product workaround.
- Assembly job1083 explicit AEROBEAT_RENDERER_SOURCE_URL=file:///home/derrick/.dsh/projects/aerobeat/.mixed-engine-renderer/src/index.js with existing all4world theme/calibration suites PASS46/46. Real indexed GLB/TRS track widths2.52/2.52/2.52/2.94m for Flow and Boxing spans1.6/1.7/2.8m; note envelope±1.890000016WU and full/side obstacle edges±1.97WU fit in all4 worlds without actor edits. Native source override changes no pins/snapshots; default still exercises actual parent-intaken supplier.

## Delivery boundary
Commit/push ONLY approved scene-model, facade width function, existing facade regression, README and this plan on current branch. Parent intakes the superseding runtime SHA (not730dde4), runs default installed-supplier source checks, then builds/captures all4 actual worlds and considers private014 publication. No browser, console/full npm check, server, dist, pins, cloud or publication here. Source-only proof is not installed/physical Quest acceptance. Native source tracker remains with Lead a2f85f1b: track-full-metric-width, track-target-lateral-extents, track-native-width-and-shadow.
