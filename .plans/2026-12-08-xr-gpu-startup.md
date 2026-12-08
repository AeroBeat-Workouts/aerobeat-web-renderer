# XR startup: renderer diagnosis and owning-host handoff

## Outcome
Renderer Bead `aerobeat-web-renderer-p6d` source diagnosis is complete. The actual first menu XR frame belongs to a different PlayCanvas Application/device than the renderer's earlier standalone prewarm. Gameplay attachHosted happens after XR is active. A renderer-only extra finalizer would not fix menu startup, so no renderer runtime/API/tests changed and no new SDK pin is requested. Existing f1 runtime remains the pinned baseline.

C4 approved genuine-session sizing and actual first-render readiness; Lead467 relayed it18:34ET. The bounded fix was implemented in the owning assembly menu under `aerobeat-web-assembly-igyin`, discovered from P0fz8cg. Its plan is assembly `.plans/2026-12-08-xr-gpu-startup.md`. Parent owns integration/pins/publication and actual Spark/Quest checks. No app.js/content/nav edits or browser/console/env1/dist/server work occurred in this lane.

## Causal findings
The physical Quest report records a152.407ms first XR task, with roughly50ms canvas sizing,26ms program queries,17ms layout and8ms framebuffer-format query. Shader identity/material owner is absent. Asynchronous requestSession elapsed time is not a CPU task.

Installed PC2.21.4 Shader has no public finalize operation. setShader only selects; actual normal renderComposition draws synchronously activate/finalize and reflect programs before returning. Existing f1 prewarm/readiness already awaits these real submissions. WebGL XR uses the same prepared shader per eye, not OVR_multiview2 variants. Target sRGB/camera/pass/light/new participant differences can produce a different program; the trace alone does not identify which one.

Exact dimensions exist only at genuine presentation-layer creation. Engine first update still starts private width/height at0 and calls public setResolution, which writes both canvas properties even when unchanged. A simple early resize would duplicate allocation. Private XR flags must remain untouched.

## Owning assembly fix
The actual menu Application renders its current real participants synchronously before camera.startXr, preserving the trusted gesture and avoiding app.tick/clock/pose changes. Real session start sizes from its actual layer and temporarily suppresses duplicate same-size public setter calls. The existing menu enter promise waits for a matching real native view update plus postrender, then restores the setter. End/destroy/errors restore ownership and reject cancelled entry. XR-only state is submitted by the genuine first native render before readiness, not invented beforehand. This does not claim to prewarm hidden/later-created variants or remove native work from the first task.

## Results and limits
Renderer existing prewarm validator:13 groups/108 isolated passes, exit0; no runtime diff. Assembly four source validators, targeted source types and90/90 affected Node tests pass. NullGraphicsDevice/counted canvas setters prove ordering/cleanup and duplicate-write suppression, not GPU performance. Actual first-task cost and shader coverage remain Parent's integrated Spark/physical Quest proof. No physical speed improvement, installed acceptance or publication is claimed.

Review identified a separate inherited local-floor reference-space rejection fallback issue; it is recorded as a non-blocking assembly follow-up, not expanded into this performance slice. The reviewed cancellation callback→start→async-end case is fixed in the assembly patch.
