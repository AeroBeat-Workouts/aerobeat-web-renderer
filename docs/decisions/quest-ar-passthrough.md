# Quest AR passthrough: renderer and host responsibilities

Approved by C4 on December 8, 2026. This is a renderer API contract, not a claim that the assembled app already has an AR button or that physical Quest testing passed.

## Session selection

`renderer.isXrAvailable(mode = "vr")` checks availability separately for `"vr"` and `"ar"`. `renderer.startXrPresentation({...existingOptions, mode: "ar"})` selects AR; the default remains VR. Only those two mode strings are valid. AR requires an actual `immersive-ar` session with `environmentBlendMode === "alpha-blend"`. An opaque VR session cannot be made into passthrough by changing clear alpha.

The renderer requests its own session only when standalone. When attached to a host, it joins the host's existing matching session and does not replace it. Ending the renderer's joined AR presentation leaves the host's AR session running; the host owns exiting it. The existing explicit hosted VR `endXrPresentation()` behavior is retained for compatibility and can end the host's VR session. A type mismatch or unsupported AR blend mode is rejected before joining. The host handles permission refusal or unsupported AR by offering an explicit VR option. There is no automatic mode fallback that could leave the UI saying AR while actually showing VR.

VR and AR are different session types. To switch, end the current session, then request the chosen mode from a fresh user action. Do not assume that user activation survives an awaited session end. Switching menu to gameplay within the same AR session requires no session restart and no second scene or graphics device.

## Mandatory host startup guard (PlayCanvas 2.21.4)

The host must not render an XR camera until the first real XR update contains views. Keep application/XR updates running, but preserve and temporarily disable `app.autoRender` and pending `app.renderNextFrame` requests during entry. Clear new render requests while waiting. Restore the saved rendering state on the first nonempty XR view update, failure, cancellation, timeout or session end. An active session alone is not enough. Apply this sequencing when entering AR and when returning to VR; do not change the renderer's default VR mode or replace the host loop.

This requirement was reproduced on the actual built package: before views exist, one engine path skips the view-buffer binding while another still draws, using a stale 64-byte shadow buffer for a forward shader that needs 564 bytes. The guard removes the invalid startup draws without ignoring graphics errors or changing the engine. The working host-owned example is `.testbed/demo/ar-presentation.html`. The hosted renderer and aperture helper do **not** own this guard or the host's rendering settings. C4 approved this contract on December 8, 2026; the assembled host must adopt it before claiming integration acceptance.

## Theme-only circular window

`createArThemeAperture({app, camera, layerIndex})` creates a reusable aperture pass on the host's PlayCanvas application. It returns `{layerId, setWindow, destroy}`. It starts disabled. `camera` is the host camera entity; `layerIndex` is the insertion index in the existing layer composition, not a layer ID.

```js
const aperture = createArThemeAperture({app, camera, layerIndex});
aperture.setWindow({
  centerM: {x: 0, y: 1.4, z: -3},
  right: {x: 1, y: 0, z: 0},
  up: {x: 0, y: 1, z: 0},
  radiusM: 2.5,
  featherM: 0.5
});
// Dimensions above are an example, not approved product tuning.
aperture.setWindow(null); // disable without destroying
aperture.destroy();
```

The plane center and radius/feather use host-world metres. `right` and `up` must be orthogonal unit vectors. The host derives the plane from the authoritative lane pivot and heading, once; do not apply the gameplay rig's scale or yaw twice. The circle is a vertical lane-facing window, not a ground disk. Each eye's ray intersects the same plane, giving a world-anchored circular edge with stereo parallax. A ray parallel to the plane or intersecting behind the eye sees passthrough.

The pass multiplies destination RGB **and alpha** by a smooth radial mask: one in the interior, smoothly decreasing to zero at the radius, zero outside. It does not draw a black plate, sample the room camera or allocate another full-resolution theme texture. Enabling requires an actual alpha-blended AR session; ending AR disables it. A new session must explicitly enable it again.

## Required host composition

The host must establish this complete order:

1. Theme sky, ground/water, props, particles and other environment draws.
2. Aperture pass, with theme depth cleared.
3. Gameplay track, notes, equipment, feedback, HUD, menu controls and hands.

All environment draws must finish before the aperture. No foreground draw can precede it: that would mask the foreground too. The current renderer's default gameplay layers and the menu's shared World layer are not already this boundary. The host must explicitly route them; a renderer helper alone is not a completed hosted AR feature. Custom sky and water shaders work with the pass because it masks their completed color rather than trying to patch only StandardMaterial opacity.

C4 explicitly approved the **AR foreground policy**: gameplay always draws over the theme in AR. Clearing theme depth prevents invisible environment geometry from hiding gameplay or hands, but also removes the usual theme-platform-over-track occlusion in AR. Gameplay's own depth still works. VR rendering and its shared theme depth remain unchanged. Passthrough alpha does not provide real-room furniture or person occlusion.

## Menu and Pro policy

The host owns mode selection and session lifecycle, transparent black camera clear, hiding every theme environment draw in AR menus, and restoring original state on end/failure or AR off. The menu remains interactive and tracked hands/controller pointers remain visible; hiding the entire application root or the existing `setHidden` menu-target state is not environment visibility.

The top-nav AR SVG and Pro entitlement lock belong to menu/integration owners. They must not be implemented or bypassed in the renderer. The renderer does not persist an entitlement or silently infer AR from a menu flag.

## Verification limits

December 8, 2026: the actual public library build passed the Spark-a IWER package-boundary check with the required host startup guard. Both eyes passed inside/outside/feather RGBA and premultiplication, world anchoring during translated head rotation, foreground preservation against closer theme depth, native track/notes/HUD output, aperture disable/end and subsequent explicit-gesture VR entry. Shader/program/browser console was empty; no GL errors were suppressed. Fourteen actual eye captures and `result.json` are retained in the owning session's `.tmp/ar-browser-r5/` and on Spark-a in `/home/derrick/aerobeat-c19-ar-dec8/.tmp/ar-browser/`.

The installed emulator supplies symmetric projections. Asymmetric-frustum offsets remain source-math-tested but not GPU-proven. Its real AR session and native rendered synthetic theme fixture are not the assembled host's Pro/navigation journey. The private standalone mode path has source lifecycle coverage, not this hosted IWER run. Neither fixture establishes compositor or headset acceptance.

Physical Quest 2 and Quest 3 checks remain required for actual passthrough visibility, permission/refusal and fresh-user-action switching, stereo comfort during head motion and lane turns, hand/controller input parity, restoration to VR, and sustained frame timing. Quest 2 passthrough is grayscale. One additional simple draw per eye avoids an extra offscreen theme target, but software rendering or an emulator is not a Quest GPU performance verdict.

## Sources

- [PlayCanvas AR](https://developer.playcanvas.com/user-manual/xr/ar/)
- [PlayCanvas XR sessions](https://developer.playcanvas.com/user-manual/xr/sessions/)
- [WebXR session requests](https://developer.mozilla.org/en-US/docs/Web/API/XRSystem/requestSession)
- [WebXR environment blend modes](https://developer.mozilla.org/en-US/docs/Web/API/XRSession/environmentBlendMode)
- [WebXR AR module](https://www.w3.org/TR/webxr-ar-module-1/)
