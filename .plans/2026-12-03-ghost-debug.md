# Native framebuffer check diagnosis

## Exact observed failure
`validate-ghost-browser.js` reported Flow changed=0, cyan=0 after staging. Camera was [-7,1,7], head [-7,2.5,.45], each part had one mesh instance. The browser screenshot shows the full ghost rendered, so the failure is in measurement, not absence of drawing.

## Expected behavior
The ghost must produce nonzero cyan pixels relative to its hidden baseline. Public facade staging and caller-owned ticks must paint the real canvas.

## Execution path
Test attaches the actual facade, loads assets, sets camera, renders a hidden baseline, calls setGhostFrame, ticks, and uses raw graphics-device gl.readPixels. The screenshot then captures the browser canvas through Playwright.

## Most likely root cause
Raw readPixels reads the engine's currently bound framebuffer, not necessarily the final composited canvas. The direct visual capture proves the shader and geometry draw. Existing equipment tests instead copy the actual canvas to an OffscreenCanvas and read its 2D pixels. This is the appropriate affected-boundary observation.

## Alternatives and previous attempts
Camera framing is contradicted by the correct observed camera and screenshot. Missing mesh instances was a plausible initial hypothesis; setting them explicitly follows the existing renderer pattern, but changed=0 persisted despite one actual mesh instance per body part. Shader failure is contradicted by cyan rim and bands in the real screenshot. No evidence suggests product geometry absence.

## Unknowns and minimal reproduction
The precise framebuffer left bound by PlayCanvas is not inspected. Minimal reproduction is the script's hidden/visible sample pair. Copying the final canvas instead of device state distinguishes measurement from drawing failures without changing product code.

## Proposed verification and recommended fix
Use the same OffscreenCanvas sampling as existing equipment native tests. Require changed pixels and cyan dominance, retain screenshot, verify exact transforms/pool/lifecycle. No additional product fix for this measurement failure.

Problem: Native ghost pixel assertion zero.
Observed symptom: changed=0, but actual screenshot contains full cyan actor.
Root cause: leading diagnosis is test reading non-final framebuffer.
Evidence: flow.png plus camera/mesh-instance observations.
Failed approaches: camera record corrected; explicit mesh assignment did not change zero metric.
Corrective action: sample final canvas through existing project approach.
Verification test: validate-ghost-browser.js hidden/visible comparison.
Related files/components: native ghost check, PlayCanvas graphics device, actual canvas.
Remaining uncertainty: exact framebuffer binding; final-canvas sampling passed (19,236 changed cyan pixels in Flow, 21,175 in Boxing), confirming the observation-path diagnosis. True WebGL context loss/restore also passed after allowing the browser's 100 ms restore eligibility window; waits are bounded at 10 seconds.
