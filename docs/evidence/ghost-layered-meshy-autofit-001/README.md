# Ghost layered — Meshy male ROUGH AUTO-FIT PREVIEW (001)

Smoke test only, not cleaned art and not asset acceptance (cleanup lane is Bead 4s8b4).
Raw Meshy body (`.incoming/derrick-meshy-20261209/Avatar-Male-Avatar.glb`) auto-fitted by
`scripts/blender/build-ghost-meshy-autofit-preview.py` on spark-a: turned to face -Z, scaled to the
contract height, collapse-decimated to 3,800 triangles, Blender automatic weights on the fixed
standard-v1 armature, maps downscaled to 1024 px (JPEG base colour, PNG normal and metallic-roughness).
No garments.

The preview GLB is not in the repo. It stays on spark-a at
`~/aerobeat-ghost-layered-77urm/meshy-autofit/out/meshy-male-autofit.glb`
(1,648,508 bytes, sha256 d887529a56b166e0d7a35479a3d46615087910ad9d649f612c42f38f8ecab883).

Files: `blender-preview.png` and `blender-report.json` (Blender rest-pose render and build report);
`flat-*.png`, `xr-*.png`, `layered-recorded-motion.webm`, `results.json` (capture from
`scripts/review-ghost-layered-browser.js` with `AEROBEAT_GHOST_BASE=meshy-male-autofit.glb AEROBEAT_GHOST_GARMENTS=`,
Brave headless SwiftShader plus IWER Quest 2, recorded XR Flow and Boxing frames).
