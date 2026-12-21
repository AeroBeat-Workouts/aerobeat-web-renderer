# Cell 6 → right

Serve `index.html` over HTTPS with three files beside it. Copy them unchanged from `assets/gameplay/0.0.13/`: `flow-saber/flow-saber-v1.glb`, `directional-arrow/rounded-outline-v1.glb` and `any-note/outlined-circle-v1.glb`. No build, login, game installation or uploads. This is a movement reference, not a scoring simulator.

Leave Hand, Cell and Note at right, 6 and right for the first take. For later takes choose either hand, cell 0–11 (four columns per row, starting at top left), and an arrow or dot. The blue saber is left, orange is right. The target stays fixed from VR entry using Flow’s head-only calibration, not a T pose. Cell 6 is 30 cm right and 90 cm forward, 25 cm below standing eye height. Cell spacing is 60 cm.

On Quest 3, stand facing forward with both controllers visible. Clear the area, secure the straps, enter VR and tap the left trigger. Start in idle. After the three-second countdown, make one rightward swing through 6 toward 7 and return to idle. VR ends after five seconds. Check for tracking gaps, then choose **Download JSON**. Retake if necessary. Download before re-entering VR, which clears the previous link. Send the downloaded `R6-right-…json` file privately; don't commit recordings.

## Coordinates

The reference space is WebXR `local-floor`, in meters: +X right, +Y up, −Z forward. Each `frames` entry contains a WebXR animation timestamp `t` in milliseconds (subtract the first for relative time), `head` (viewer center), `left` and `right` (controller grip spaces), plus `rays` (left then right target rays). Each pose has `position` [x,y,z], `quaternion` [x,y,z,w] and the browser's `emulatedPosition` flag. Missing poses are null. Don't substitute target rays for grips. `profiles` is ordered left then right. Recenter or loss of VR focus interrupts the take.

In version 2, `guide` gives the fixed note center, yaw quaternion and local `rotationZDeg` from up. Each frame adds `sabers.left` and `sabers.right` (null for a missing grip). Each holds three poses with grip rotation: `root` at the pommel, `base` where the lit blade starts, and `tip` at the rounded end. Their offsets along grip-local −Z are −3/22 m, +3/22 m and +1 m respectively. These are derived from the same grip transform used to draw the model, not separate sensors. Version 1 had only a panel guide and no saber data. The Blender reference below reads the common grip fields of either version for R6-right.

## Private Blender reference

Use a private avatar study working directory with `avatar-studies.py`, its usual `tools/` helpers and `fitted/` models. Copy `map-grips.py` there. Extract `package/dist/profiles/meta-quest-touch-plus` and `package/LICENSE.md` from `npm pack @webxr-input-profiles/assets@1.0.20` there, not in the repository. Run with Blender 4.0.2:

```sh
blender -b -t 2 --factory-startup --python-exit-code 1 -P map-grips.py -- capture.json male package/dist/profiles/meta-quest-touch-plus male-map.blend
```

Repeat with `female` and a separate output. Keep both scenes private. Scrub the 120 fps timeline: the head axes and both grips follow the original sample times, with XR up converted to Blender Z. Missing or emulated head or grip tracking requires a retake. The cropped avatar hands ride the same transforms as the controllers. Use them to judge wrist orientation and travel, not exact finger contact, body posture or scoring.
