# Fixed-length arms in the explicit design fixture

## Observed mismatch and checkpoint

Renderer started clean at cd53c2f587bac8093f139c7982f9a47e13e6dff3. The design fixture independently positioned shoulders, elbows and wrists, then scaled each limb to their distance. Best54 Boxing therefore used approximately .607 upper / .514 lower instead of production .58 / .55. A concept score from that changing skeleton does not establish one consistent human.

## Small correction

The existing solveGhostArm helper now accepts an optional fifth pole direction. It selects the elbow bend plane, not an independent elbow position. The default branch calls the original solver with exactly the original pole and operation order. Normal runtime callers remain unchanged. Explicit directions are finite, nonzero and normalized safely without mutating inputs. No solver, facade, profile knob or body anatomy was added.

The assembly fixture receives that production helper from its browser entry. Its existing elbow fields are converted to shoulder-to-hint directions. The helper solves the elbow using its existing .58 / .55 defaults. Bones then use the solved elbow and original reachable wrist. A clamped hand differing from the explicit wrist by more than 1e-7 throws ghost_fit_arm_unreachable with mode/side rather than claiming a match.

The pure fixture module still has no Vite-only imports, so the Node fitter can import default data. Only the browser entry and private Vite alias inject the production helper. Existing hipHeight default1, flowElbowY1.94, feet, guard wrist heights and equipment geometry/offsets remain unchanged. Boxing's existing hand orientation calculation naturally follows the newly solved forearm; it is not an independent glove edit.

## Validation

All full renderer, type, JSDoc and whitespace gates pass. There are 47 pose tests, including 4,000 exact comparisons with the historical pole, opposing explicit hints, finite extreme directions, nonmutation, malformed directions and parallel-pole fallback. The original four-argument arm/leg numerical regression remains bit-exact. Existing body, skin, clock, pose and lifecycle checks remain passing.

A pure Node check imports the actual assembly fixture and production helper, generates actual PlayCanvas bone matrices, and checks both arms for Flow/Box at defaults, Best54 and the current hipHeight1.3 profile. All 12 arms retain .58 / .55. Maximum Float32 matrix length error is 1.77e-8 WU; maximum reconstructed shoulder/elbow/wrist endpoint error is 1.49e-7 WU. Head and wrist entity positions remain exactly the original supplied values. Both modes reject deliberately unreachable poses; missing solver injection also rejects.

The actual private Vite fixture entry builds successfully with the new alias into a separate temporary output, without overwriting the parent's builds. No browser, GPU or hardware run was performed here. Parent owns the assembly checkpoint/pin and corrected GPU retake. Prior unphysical-fixture scores cannot substitute for that retake.
