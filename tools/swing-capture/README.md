# Cell 6 → right

Serve `index.html` alone over HTTPS. No build step, account, game installation, or uploads. This is a movement reference, not a scoring simulator. Its fixed visual guide shows direction and row, not calibrated hit distances.

On Quest 3, stand facing forward with both controllers visible. Clear the area, secure the straps, enter VR and tap the left trigger. Start in idle. After the three-second countdown, make one rightward swing through 6 toward 7 and return to idle. VR ends after five seconds. Check for tracking gaps, then choose **Download JSON**. Retake if necessary. A new completed take replaces the previous download link. Send the downloaded `R6-right-…json` file privately; don't commit recordings.

## Coordinates

The reference space is WebXR `local-floor`, in meters: +X right, +Y up, −Z forward. Each `frames` entry contains a WebXR animation timestamp `t` in milliseconds (subtract the first for relative time), `head` (viewer center), `left` and `right` (controller grip spaces), plus `rays` (left then right target rays). Each pose has `position` [x,y,z], `quaternion` [x,y,z,w] and the browser's `emulatedPosition` flag. Missing poses are null. Don't substitute target rays for grips. `profiles` is ordered left then right. `guide` gives the stationary panel center and yaw at countdown start. Recenter or loss of VR focus interrupts the take.
