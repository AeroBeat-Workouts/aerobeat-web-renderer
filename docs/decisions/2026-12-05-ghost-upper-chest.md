# Shared upper-chest shoulder girdle

## Approved observed gap

The actual calibration2 Flow mask lacks the broad sloping connection from neck to shoulders in B Contour. Parent measured torso-region missing10629pixels versus455extra. Actual uploaded upper-chest vertex2473 has97.47%torso/2.53%neck weights: removing its neck blend changes height by only.0028WU, below one screen pixel. The torso palette is identity plus translation, with no cancellation. The low contour is missing modeled anatomy, not a skin-matrix failure.

Boxing's separate white flat-top band at screenY149 was reconstructed exactly from the existing glove spheres. It is NOT this body defect. The parent owns its explicit guard pose correction; renderer glove dimensions and authoritative controller data remain untouched.

## Small product change

Add two modest overlapping ellipsoids to the existing signed-distance surface, one on either side of the neck. Their long axes slope from the medial neck base toward the existing shoulder cap. The underside overlaps the upper chest continuously, giving a solid shoulder girdle rather than a suspended tube or separate bodybuilder muscle.

Both volumes belong to torso bone2. Upper-girdle torso-owned vertices aboveY2.3 blend only neck1/torso2: hip and arm weights are exactly zero. Existing arm-owned shoulder caps remain within their own anatomical chain. There is still one shared unisex mesh and one draw/zero maps.

One private shape multiplier, `trapeziusRadius`, defaults to1 and accepts.75–1.4. It controls the bridge's transverse thickness; existing chestWidth controls horizontal extent. It does not change bind matrices or runtime scales. No new frame field, editor, inferred joint, clock, tool orientation or controller offset is introduced.

The first thinner tube prototype failed the existing genus-zero gate for the real coarse and best profiles at.75. Lowering its underside and filling the anatomical upper-chest connection resolved the handle; the topology gate was not weakened.

## Required validation

Use actual COARSE012 anatomy from calibration2-gpu-baseline-001 and the49th-sample BEST profile from calibration2-001/history.json (bestIteration48). Embed their exact values in the existing body regression so future tests do not depend on another repository. Test default and both new knob bounds, not only isolated dimensions.

The body regression checks bilateral sloping upper-girdle surface coverage, actual three-dimensional depth, meaningful radius response and exact torso/neck ownership. Existing topology, deterministic export, bind inverse, budget, rigid hands, zero arm-to-hip/leg influence, point/triangle stream parity, palette, raw-pose, neck, leg-frame and song-clock checks remain required.

## Source result and remaining boundary

Default surface now has2578shared vertices/points and5152triangles, versus2544/5084 before this required shape addition. Nine direct default/coarse/best profile checks at radius.75/1/1.4 passed. Coarse budgets:5804/5816/5904triangles. Best budgets:5404/5412/5468triangles. All are closed connected genus-zero and below6000.

Full check:renderer, check:types, check:jsdoc and whitespace checks PASS. The body gate covers38profiles, including6real-profile cases and12evaluations using observed Flow/Boxing neck/torso palettes. Actual indexed upper-girdle faces retain orientation and depth, with no hip/arm influence. The17production follow/profile/mask/neck/leg cases and14isolated arm cases remain passing; lower-body displacement under arm-only motion remains exactly0. Default GLB bytes are150080shader/119020particles.

Actual GPU silhouettes, paired IoU, body/equipment intersections during original playback, natural appearance and physical Quest acceptance remain the parent's work. Source-only geometry/palette regressions are not GPU acceptance.
