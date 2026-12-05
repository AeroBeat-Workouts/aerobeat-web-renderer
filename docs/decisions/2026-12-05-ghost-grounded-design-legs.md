# Grounded design legs and actual node scales

## Observed mismatch

The explicit design fixture derived ankle height from its chosen knee. Production GhostActor instead infers a floor once, solves fixed-length legs to that held floor, and aligns both leg frames with the foot. The fixture also used bind ellipsoid diameters as arm node widths, which differ from actual Actor widths. This correction changes fixture transforms, not body geometry or the camera.

## Existing production behavior reused

GhostActor108 defines legacy eyeHeight2.95 and scale=eyeHeight/2.95. At scale1, line143 infers floor=headY−2.95; line148 targets ankleY=floor+.22; line151 places the foot at ankle+[0,−.12,−.10]. A canonical first head2.95 gives floor0. Current fixture heads3.0/3.10 instead give floors.05/.15 and ankles.27/.37. Using floor0 for both current fixtures would not reproduce this inference.

The fixture now injects solveGhostLeg from the existing browser pose alias. Knee spread and Flow knee Z remain directional hints. Existing .64/.72 lengths stay fixed. The same canonical hip offset uses ankle stagger*.35. Actual foot-center X/Z and yaw are preserved: the old extra±.07 footX offset is absorbed into the ankle target, leaving production foot offsetX0. Unreachable design targets reject instead of falsely claiming grounded feet. Existing browser calls to alignGhostLegFrames remain unchanged.

Only the existing leg solver gains an optional fifth pole direction. Omitted/default behavior retains the original arithmetic and pole exactly. No new solver, facade, profile or knob was added.

## Profile scale correction

Production upper-arm width is .18*armRadius, versus bind diameter .192*armRadius. Production forearm width is .145*armRadius, versus bind .164*armRadius. The fixture now uses those actual scales from the same normalized surface.profile. Other profile-driven node widths/depths and head/hip/foot/hand dimensions match actual Actor transforms. Neck and torso Y lengths still depend on their explicit fixture endpoints; this is not a claim that the entire fixture reproduces production pose inference.

## Validation and handoff

Full renderer/type/JSDoc/whitespace checks pass. Sixteen leg tests retain all original numerical baselines and add 4,000 default-pole exact comparisons, hint direction, fixed lengths, finite extremes, fallback and invalid inputs. Existing arm bit-exact checks remain passing.

Actual pure-fixture checks cover defaults, Best54, hipHeight1.3, Best56 and a combined non1 profile in both modes: 20 legs and 20 arms retain their fixed lengths, feet stay on the same inferred floor while pelvis/knee hints change, and actual skin buffers remain finite. Head/wrist matrices are bit-identical to the prior committed fixture. Foot X/Z and yaw are unchanged. Comparing against a real GhostActor on NullGraphicsDevice gives maximum profile scale error5.12e-8 WU, excluding the intentionally pose-dependent neck/torso Y lengths; maximum limb matrix length error2.48e-8 WU.

The actual private fixture Vite entry builds into a separate temporary output. Parent owns assembly checkpoint, new renderer pin and the next actual GPU pair. No browser, hardware, new IoU or accepted-profile runtime adoption is claimed here.
