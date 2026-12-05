# Grounded design legs and canonical runtime widths

## Corrected calibration timeline

The design fixtures declare a canonical first calibration head2.95 with eyeHeight2.95. Production GhostActor143 infers floor0 from that first pose and HOLDS it. The later explicit Flow/Box heads3.0/3.10 do not recalibrate the floor. Both fixtures therefore target ankleY.22 and foot-centerY.10 at scale1. The earlier premise that those later heads were first calibration was incorrect and is superseded.

The fixture injects the existing solveGhostLeg and retains .64/.72 legs. Knee spread and Flow knee Z are directional hints. Existing alignGhostLegFrames calls remain. The canonical hip stagger*.35 and foot offset[0,−.12,−.10] are used. Previous actual foot-center X/Z/yaw stay unchanged by absorbing the old extra±.07 footX into the ankle target. Unreachable design anchors diagnose failure rather than claim grounded feet.

The optional fifth leg pole leaves default solver arithmetic and all original numerical baselines bit-exact. No new solver, facade, floor-search knob or profile was added.

## One canonical body in real runtime and fixtures

The former GhostActor arm widths .18/.145 differed from canonical bind widths approximately .192/.164. The approved correction removes those legacy widths from actual normal runtime, rather than shrinking the diagnostic canonical body to match them.

GhostActor reads each profiled arm bind matrix's first-column norm and multiplies ONLY by rig scale s. Bind dimensions already contain armRadius. There is no second armRadius multiplier and no parallel anatomy table. Both actual Actor and fixture now use the same canonical widths. Existing calibrated .58/.55 arm lengths, raw head/controllers, hand transforms, materials and body mesh topology remain unchanged. The intended visual change is a wider rejected-body arm cross-section, including at profile1.

Other profile-driven node dimensions already match. The final fixture correction also uses chest=explicitShoulder+.11 and waist=chest−.92, keeping the production trunk length fixed. The independent hip defines pelvisDrop=waist−.13−hip, checked against the actual existing Actor range [−.2,.25] (not a new knob). Neck connects that chest to rawHead−.24*headHeight. This removes the known neck/torso length exceptions without claiming that explicit design anchors reproduce the entire production inference.

## Tests and physical reach

Full renderer/type/JSDoc/whitespace checks pass. Twenty-three actual Actor follow tests include new Flow/Box checks at rig scale1/1.2: default and armRadius1.4 widths equal profiled bind width*s, growth is1.4 rather than1.96, and calibrated lengths/raw anchors remain unchanged. Both modes explicitly stage neutral head2.95 first, then elevated heads3.0/3.10; floor remains0. Original leg/arm numerical baselines stay bit-exact.

A held floor exposes old unphysical fixture inputs. Best54/hip1.3 Flow is reachable; their Box pelvis1.555 with footX±.77 is just beyond fixed-length reach. Best56 Flow pelvis1.6 also exceeds reach. With current targets, approximate allowed maxima are Box pelvis1.55478 and Best56 Flow pelvis1.5883. The approved diagnostic defaults are now Flow pelvis1.53 / Box1.54. Parent's immediate Best56 retake uses Flow1.58 / Box1.54 with all other fields retained. The fixture does not silently move feet, lift the floor or stretch limbs; named infeasible neighboring candidates remain explicit rejections.

The actual private Vite entry builds into a separate temporary output. Parent owns assembly checkpoint, renderer pin, actual GPU pair and affected normal Play rerun. No browser, hardware, new IoU or accepted-profile runtime adoption is claimed here.
