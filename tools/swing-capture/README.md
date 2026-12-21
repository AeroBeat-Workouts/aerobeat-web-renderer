# Cell 6 → right

Serve `index.html` alone over HTTPS. No build step, account, game installation, or uploads. This is a movement reference, not a scoring simulator. Its fixed visual guide shows direction and row, not calibrated hit distances.

On Quest 3, stand facing forward with both controllers visible. Clear the area, secure the straps, enter VR and tap the left trigger. Start in idle. After the three-second countdown, make one rightward swing through 6 toward 7 and return to idle. VR ends after five seconds. Check for tracking gaps, then choose **Download JSON**. Retake if necessary. A new completed take replaces the previous download link. Send the downloaded `R6-right-…json` file privately; don't commit recordings.

## Coordinates

The reference space is WebXR `local-floor`, in meters: +X right, +Y up, −Z forward. Each `frames` entry contains a WebXR animation timestamp `t` in milliseconds (subtract the first for relative time), `head` (viewer center), `left` and `right` (controller grip spaces), plus `rays` (left then right target rays). Each pose has `position` [x,y,z], `quaternion` [x,y,z,w] and the browser's `emulatedPosition` flag. Missing poses are null. Don't substitute target rays for grips. `profiles` is ordered left then right. `guide` gives the stationary panel center and yaw at countdown start. Recenter or loss of VR focus interrupts the take.

## Private Blender reference

Use a private avatar study working directory with `avatar-studies.py`, its usual `tools/` helpers and `fitted/` models. Copy `map-grips.py` there. Extract `package/dist/profiles/meta-quest-touch-plus` and `package/LICENSE.md` from `npm pack @webxr-input-profiles/assets@1.0.20` there, not in the repository. Run with Blender 4.0.2:

```sh
blender -b -t 2 --factory-startup --python-exit-code 1 -P map-grips.py -- capture.json male package/dist/profiles/meta-quest-touch-plus male-map.blend
```

Repeat with `female` and a separate output. Keep both scenes private. Scrub the 120 fps timeline: the head axes and both grips follow the original sample times, with XR up converted to Blender Z. Missing or emulated head or grip tracking requires a retake. The cropped avatar hands ride the same transforms as the controllers. Use them to judge wrist orientation and travel, not exact finger contact, body posture or scoring.
