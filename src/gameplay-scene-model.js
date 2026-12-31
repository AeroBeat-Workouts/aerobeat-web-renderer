// @ts-check

import { isObstacleGameplayGeometry, isObstacleGridMask } from "@aerobeat/web-contracts/obstacle-contracts";
import { boxingColliderRowY } from "@aerobeat/web-contracts/gameplay-contracts";
import { colliderSettingsDefaults, normalizeColliderSettings as normalizeSharedColliderSettings, normalizeFlowColliderSettings } from "@aerobeat/web-contracts/collider-contracts";
import { judgeToPresentationPoint } from "@aerobeat/web-contracts/equipment-contracts";
import { isResolvedEquipmentPose, resolveGloveColliderParts, resolveSaberColliderParts } from "@aerobeat/web-contracts/equipment-pose-contracts";
import { defaultTestPresentationConfig, testPresentationBounceOffsetY, testPresentationSkyOffsetY } from "./test-presentation-config.js";
import { defaultGameplayCameraPose } from "./gameplay-camera-pose.js";
import { gameplayAssetForRole, gameplayAssetIds, gameplayAssetSet } from "./gameplay-assets.js";
import { defaultGameplayVisualExperimentConfig, normalizeGameplayVisualExperimentConfig } from "./gameplay-visual-experiment-config.js";

/** @typedef {"flow"|"boxing_spatial_grid"|"boxing_lanes"|"boxing_collider"} AeroGameplayPresentation */
/** @typedef {"left"|"right"|"guard"|"obstacle"|"neutral"|"safe"} AeroVisualRole */
/** @typedef {"pending"|"active"|"spent"|"hit"|"miss"} AeroSceneTargetState */
/** @typedef {{x:number,y:number,z:number}} AeroWorldPosition */
/** @typedef {{x:number,y:number,z:number}} AeroWorldScale */
/** @typedef {{id:string,kind:"flow"|"punch"|"guard"|"obstacle"|"bomb"|"safe"|"knee",hand:"left"|"right"|"both"|"neutral",family:"straight"|"hook"|"uppercut"|"knee_left"|"knee_right"|"flow"|"guard"|"squat"|"weave"|"obstacle"|"bomb"|"safe",cell:number|null,cells:readonly number[],gameplayGeometry?:import("@aerobeat/web-contracts/obstacle-contracts").AeroObstacleGameplayGeometry,sourceGeometry?:import("@aerobeat/web-contracts/obstacle-contracts").AeroObstacleSourceGeometry,lane:"left"|"right"|null,beatCenterMs:number,approachLeadMs?:number,endMs?:number,intervalStartMs?:number,intervalEndMs?:number,judgement?:"pending"|"hit"|"miss",tier?:"great"|"good"|"almost"|"miss",feedbackProgress?:number,missCommitMs?:number,contactPulseProgress?:number,direction?:import("@aerobeat/web-contracts/body-grid-contracts").AeroBodyGridDirection|null,requiresDirection?:boolean,bounceStartMs?:number,normalSpawnMs?:number,skyPreludeStartMs?:number,arrivalGroupIdentity?:string,heightWorldY?:number}} AeroRenderableTarget */
/** Caller-owned judge-space position, already resolved by the shared sequence helper. @typedef {{x:number,y:number}} AeroKneeHandPoint */
/** @typedef {{cuePosition:AeroKneeHandPoint,actualPosition:AeroKneeHandPoint|null,actualProgress:number|null}} AeroKneeHandView */
/** @typedef {{prepareStartMs:number,holdStartMs:number,descentStartMs:number,contactMs:number,recoveryEndMs:number}} AeroKneeHandPhases */
/** @typedef {{cuePhase:"inactive"|"prepare"|"hold"|"descent"|"recovery"|"complete",sequencePhase:"prepare"|"hold"|"wait"|"descent"|"recovery"|"complete"|"failed"|"cancelled",active:boolean,expectedProgress:number,contactTimeMs:number|null,hands:Partial<Record<"left"|"right",AeroKneeHandView>>}} AeroKneeHandSequenceView */
/** Caller owns the authored phases, mirrored strike side and actual successful contact. @typedef {{eventId:string,beatCenterMs:number,endpointSide:"left"|"right",phases:AeroKneeHandPhases,ghostStartMs?:number,normalSpawnMs?:number,skyPreludeStartMs?:number,trails:Partial<Record<"left"|"right",readonly AeroKneeHandPoint[]>>,view:AeroKneeHandSequenceView}} AeroKneeHandSequence */
/** @typedef {{active:boolean,xDeflection:number,yDeflection:number}} AeroDesiredCameraDeflection */
/** @typedef {{presentation:AeroGameplayPresentation,nowMs:number,lanePitch?:number,earlySpawnDistanceWorldUnits?:number,ghostNotes?:boolean,livePreview?:boolean,liveExcludedThroughMs?:number,liveHazardExcludedThroughMs?:number,webcamBoxing?:boolean,gameplayLaneFrame?:Readonly<{pivot:Readonly<{x:number,y:number,z:number}>,yawDegrees:number}>,targets:readonly AeroRenderableTarget[],timingWindowBeforeMs?:number,timingWindowAfterMs?:number,blockedCells?:readonly number[],safeCells?:readonly number[],showGameplayGrid?:boolean,noseMarkerVisible?:boolean,noseMarkerScale?:number,trackExtensionWorldUnits?:number,flatLane?:Readonly<{farWU:number,widthWU:number,trackY:number}>,xrTrackJoin?:AeroXrTrackJoinFrame,guidanceBeatTimestampsMs?:readonly number[],guidanceBandMode?:"off"|"song_beat_grid"|"target_arrivals",countdown?:number|null,signCountdown?:{label:string,progress:number}|null,songVideo?:HTMLVideoElement|null,overlay?:"none"|"paused"|"calibrating"|"tracking_lost",calibrationDim?:number,viewportAspect?:number,cameraDeflection?:AeroDesiredCameraDeflection|null,reducedMotion?:boolean,aftermath?:readonly AeroAftermathEntry[],aftermathFadeByMode?:Readonly<{flow:AeroAftermathFadeSettings,boxing:AeroAftermathFadeSettings}>,hazardContacts?:readonly AeroHazardContactEvent[],hazardContactActive?:AeroHazardContactActive,hazardVignetteParams?:AeroHazardVignetteParams,bombExplosions?:readonly AeroBombExplosionEntry[],rowReach?:Readonly<{topRowReachWU:number,bottomRowReachWU:number}>,flowRowY?:readonly number[],kneeEnabled?:boolean,kneePresentation?:Readonly<{sizeScale:number,speedScale:number,flyInHeightWorldUnits:number|null,guideStartMs?:number,guideCurve?:number}>,kneeHandSequences?:readonly AeroKneeHandSequence[],colliderSettings?:Readonly<{colliderVisible:boolean,colliderScale:number,colliderDepthForward:number,colliderDepthBackward:number,colliderDepthBackwardAthleteFacing?:boolean,visibleWristObstacleRadius?:boolean,wristBombColliderScale?:number}>,visibleWristObstacleRadius?:boolean,equipmentColliderAnchors?:Readonly<{left:Readonly<{x:number,y:number,z:number}>|null,right:Readonly<{x:number,y:number,z:number}>|null}>,equipmentColliderPoses?:readonly import("@aerobeat/web-contracts/equipment-pose-contracts").AeroResolvedEquipmentPose[],visibleToleranceRange?:boolean,visibleColliderRadius?:boolean,colliderRadius?:number,directionToleranceDegrees?:number,equipmentShadowDirections?:Readonly<{left:Readonly<{x:number,z:number}>|null,right:Readonly<{x:number,z:number}>|null}>}} AeroGameplayFrame */
/** @typedef {"flow"|"punch"|"guard"|"obstacle"|"bomb"|"safe"} AeroAftermathFamily */
/** Bounded assembly-owned hit-success aftermath entry; the 7-beat FIFO and eviction marking are assembly-owned. Punch `mode` picks the launch curve: `straight` | `hook` | `uppercut` — hooks take the hand sign toward center (left +X, right -X). Flow `mode` is `single` or `slice` (slice = two complementary side pieces with seeded horizontal separation + independent tumble). Guard `mode` is `bonk` (tiny pop impulse, then falls to the floor). 0.0.56 W2: `shape` carries the hit note's ACTUAL asset shape (`"arrow"` for directional notes, `"orb"` for directionless / any notes) so the "hit corpse" is a cut-in-half of the note's real glyph — not a generic circle for everything. Absent (legacy entries) falls back to the per-family default. m5ix.22: the corpse fill desaturates from the note's HAND colour (the active gameplay theme's note colour); an `appearanceColor` key from older callers is tolerated and ignored. 0.0.63 D5: optional `sliceT` (number 0..1) is the fraction along the glyph's long axis where the saber blade actually crossed at cut time (0 = tail, 1 = tip/head, 0.5 = midpoint); the renderer retains this scored metadata but the visual always splits the authored GLB along local X=0 for its entire tail-to-tip length (or an orb diameter), independent of crossing. @typedef {{targetId:string,hitCommitMs:number,family:AeroAftermathFamily,hand:"left"|"right"|"both"|"neutral",mode:"straight"|"hook"|"uppercut"|"single"|"slice"|"bonk",spawn:{x:number,y:number,z:number},seed:number,shape?:"arrow"|"orb",sliceT?:number,guardSeparationWU?:number,activeGuardOnly?:true,evictedAtMs?:number,direction?:import("@aerobeat/web-contracts/body-grid-contracts").AeroBodyGridDirection|null}} AeroAftermathEntry */
/** Assembly-owned bounded hazard-contact event (obstacle head collision, bomb touch); the renderer only derives the vignette envelope. @typedef {{eventId:string,atMs:number}} AeroHazardContactEvent */
/** r9y3j: bounded assembly-owned bomb contact (at most 4). `atMs` is the contact timeline time; `cell`/`beatCenterMs` are the bomb's authored cell and arrival. @typedef {{eventId:string,atMs:number,cell:number,beatCenterMs:number}} AeroBombExplosionEntry */
/** r9y3j: one pooled bomb burst; the facade animates it from `elapsedMs`. @typedef {{eventId:string,elapsedMs:number,durationMs:number}} AeroBombExplosionVisual */
/** 0.0.54 W1-C: bounded wall-collider contact STATE (nose inside any obstacle collider), presentation-only — no coordinates. `sinceMs` is the absolute ms of first contact of the current episode (present while active); `releasedAtMs` is the absolute ms of the most recent exit (present after release), letting the renderer compute a stateless decay. @typedef {{active:boolean,sinceMs:number|null,releasedAtMs:number|null}} AeroHazardContactActive */
/** 0.0.54 W1-C: bounded per-frame vignette pulse parameters; absent fields fall back to the tuning defaults (frame values override tuning). @typedef {{intensity:number,pulseHz:number,pulseDepth:number,rampMs:number,decayMs:number}} AeroHazardVignetteParams */
/** @typedef {{leftHandColor:string,rightHandColor:string,guardColor:string,obstacleColor:string,receptorColor:string,approachLeadMs:number,targetStartScale:number,targetHitScale:number,approachEasing:string,hitEasing:string,missEasing:string}} AeroRendererThemeTokens */
/** Per-family aftermath launch velocity (WU/s); hooks carry the magnitude with hand-derived sign. @typedef {{x:number,y:number,z:number}} AeroAftermathLaunchVelocity */
/** @typedef {{straight:AeroAftermathLaunchVelocity,hook:AeroAftermathLaunchVelocity,uppercut:AeroAftermathLaunchVelocity,guardBonk:AeroAftermathLaunchVelocity,flowNote:AeroAftermathLaunchVelocity}} AeroAftermathLaunchVelocities */
/** @typedef {Readonly<{enabled:boolean,delayMs:number,durationMs:number}>} AeroAftermathFadeSettings */
/** @typedef {{id:string,version:string,hash:string,dprCap:number,roleScale:number,noteScaleFactor:number,obstacleScaleFactor:number,bombScaleFactor:number,markerScaleFactor:number,worldUnitsPerMs:number,futureCullMs:number,spentCullMs:number,targetSize:number,obstacleHeight:number,timingZoneHeight:number,feedbackDurationMs:number,hitPulseScale:number,greatEndScale:number,aftermathGravityWUPerS2:number,aftermathRestitution:number,aftermathBounceCount:number,aftermathEvictedFadeMs:number,aftermathSettledTumbleRadPerS:number,aftermathSliceSeparationWU:number,aftermathSliceWiderSeparationWU:number,aftermathLaunchVelocities:AeroAftermathLaunchVelocities,hazardGlowRampMs:number,hazardGlowDecayMs:number,hazardVignetteIntensity:number,hazardVignettePulseHz:number,hazardVignettePulseDepth:number,hazardVignetteRampMs:number,hazardVignetteDecayMs:number}} AeroRendererTuning */
/** @typedef {{text:"Great"|"Good"|"Almost"|"Miss",holdMs:number,fadeMs:number,totalMs:number,elapsedMs:number,alpha:number,faceColor:string,separationColor:string,depthBias:number,apparentHeightCssPx:number,offsetX:number,offsetY:number,scale:number,animation:"bounce"|"shake"}} AeroFeedbackVisual */
/** @typedef {{elapsedMs:number,durationMs:number,progress:number}} AeroRemovalVisual */
/** @typedef {{id:string,kind:"icon"|"obstacle"|"cell"|"lane"|"track"|"track_ramp"|"timing"|"shadow"|"feedback"|"guidance_band"|"aftermath"|"hazard_glow"|"bomb_explosion"|"tolerance_cone"|"collider_square"|"collider_volume"|"wrist_bomb_collider",role:AeroVisualRole,targetId:string|null,position:AeroWorldPosition,scale:AeroWorldScale,rotationZRad:number,alpha:number,iconId:string|null,assetId:string|null,appearanceColor:string|null,state:AeroSceneTargetState|null,transparent:boolean,intervalStartMs:number|null,intervalEndMs:number|null,sortDepth:number,renderOrder:number,guardPairKey:string|null,guardPairIndex:number|null,removal:AeroRemovalVisual|null,feedback:AeroFeedbackVisual|null,aftermath?:AeroAftermathVisual|AeroHazardGlowVisual|AeroBombExplosionVisual|AeroToleranceConeVisual|AeroColliderSquareVisual|null,kneeHand?:"left"|"right",kneeTiltXRad?:number,kneeTrailPoints?:readonly AeroWorldPosition[],kneeTrailPhase?:number,shape?:"capsule"|"cylinder",capsule?:Readonly<{start:AeroWorldPosition,end:AeroWorldPosition,radius:number,orientation:import("@aerobeat/web-contracts/equipment-pose-contracts").AeroQuaternion}>,ramp?:AeroTrackRampVisual}} AeroGameplaySceneObject */
/** VR track join ramp (m5ix.22), presentation world units: a planar strip from the track's near end (z = nearZ, y = topY, width topWidth) down to the theme floor's north edge (z = edgeZ, y = bottomY, width bottomWidth), centred on x = 0. @typedef {Readonly<{nearZ:number,edgeZ:number,topY:number,bottomY:number,topWidth:number,bottomWidth:number}>} AeroTrackRampVisual */
/** Renderer-internal frame field injected for a known XR floor. The full-width track ends under the platform centre at `nearZ`, beyond the front tangent `edgeZ`, with glass/ground marks below the true `floorTopY`. `joinWidth` describes full track width, never a taper. @typedef {Readonly<{nearZ:number,edgeZ:number,floorTopY:number,trackY:number,joinWidth:number,depthWU:number}>} AeroXrTrackJoinFrame */
/** Closed-form aftermath pose for one icon entity. 0.0.59 B14: the corpse has ONE phase — an uninterrupted fall off-screen — so `settleMs` is the off-screen crossing time and `phase` is always "flight". 0.0.63 D5: slice halves retain scored `sliceT` (0..1) only as metadata; the visible seam ignores it. @typedef {{targetId:string,family:AeroAftermathFamily,elapsedMs:number,settleMs:number,phase:"flight",sliceSign:1|-1|null,offsetXWU:number,sliceT?:number,shape?:"arrow"|"orb"}} AeroAftermathVisual */
/** Presentation-only full-viewport hazard glow; no coordinates or event internals. @typedef {{present:boolean,activeCount:number,intensity:number,rampMs:number,decayMs:number}} AeroHazardGlowVisual */
/** 0.0.53 W2: presentation-only summary of the two debug-visibility overlays (tolerance cones + collider squares). @typedef {{visibleToleranceRange:boolean,visibleColliderRadius:boolean,colliderRadius:number,directionToleranceDegrees:number,coneCount:number,squareCount:number}} AeroColliderOverlayVisual */
/** Geometry for one tolerance-cone debug scene object (kind `tolerance_cone`): authored direction unit vector, half-angle, inner (footprint) radius, outer radius, and the closed-form fan geometry (positions/indices) for the facade to build a mesh. @typedef {{directionX:number,directionY:number,toleranceDegrees:number,innerRadius:number,radius:number,positions:Float32Array,indices:Uint16Array,vertexCount:number,triangleCount:number}} AeroToleranceConeVisual */
/** Geometry for one collider-square debug scene object (kind `collider_square`): the inflated half-extent (TARGET_HALF_EXTENT + colliderRadius) in world X-Y. @typedef {{halfExtent:number}} AeroColliderSquareVisual */
/** @typedef {{name:"early"|"active"|"late",startZ:number,endZ:number,color:string,alpha:number}} AeroTimingZoneSegment */
/** @typedef {{presentation:AeroGameplayPresentation,nowMs:number,objects:readonly AeroGameplaySceneObject[],timingZone:Readonly<{beforeMs:number,afterMs:number,startZ:number,endZ:number,segments:readonly AeroTimingZoneSegment[]}>,guidance:Readonly<{mode:"off"|"song_beat_grid"|"target_arrivals",visibleBandCount:number,culledBandCount:number}>,camera:typeof defaultGameplayCameraPose,grid:Readonly<{columns:4,rows:3,columnX:readonly number[],rowY:readonly number[],floorY:number}>,overlay:Readonly<{kind:string,dim:number,countdown:number|null}>,assets:Readonly<{release:string,identities:readonly string[],guardCanonicalAsset:string,guardInstancesPerBeat:number}>,renderOrder:readonly string[],culledTargetIds:readonly string[],hazardGlow:AeroHazardGlowVisual,aftermathVisuals:Readonly<{count:number,cap:number}>,colliderOverlay:AeroColliderOverlayVisual}} AeroGameplaySceneModel */

/** Retained only as an input/rasterization compatibility contract; production targets no longer consume this atlas. */
export const gameplayIconIds = Object.freeze(["boxing.glove","boxing.guard.crossed","boxing.guard.standard","boxing.hook.left","boxing.hook.right","boxing.squat","boxing.straight.left","boxing.straight.right","boxing.uppercut.left","boxing.uppercut.right","boxing.weave.left","boxing.weave.right","calibration.tpose","feedback.great","flow.directional","flow.directionless"]);
const GAMEPLAY_CELL_SIZE=0.94;
const BOXING_LANE_WIDTH=1.7,BOXING_LANE_CANONICAL_TOP=2.47,BOXING_LANE_CANONICAL_BOTTOM=-.47,BOXING_LANE_CENTER_Y=(BOXING_LANE_CANONICAL_TOP+BOXING_LANE_CANONICAL_BOTTOM)/2,BOXING_LANE_HEIGHT=BOXING_LANE_CANONICAL_TOP-BOXING_LANE_CANONICAL_BOTTOM;
/** @type {{separation:number,lanes:ReturnType<typeof makeBoxingLanes>}|null} */ let lastBoxingLanes=null;
/** The two lanes change only with their separation; every Boxing note asks for them. */
function boxingLanes(config){const separation=config.boxingLaneSeparationWorldUnits;if(!lastBoxingLanes||!Object.is(lastBoxingLanes.separation,separation))lastBoxingLanes={separation,lanes:makeBoxingLanes(separation)};return lastBoxingLanes.lanes;}
/** @param {number} separation */
function makeBoxingLanes(separation){const half=separation/2;return Object.freeze([Object.freeze({lane:"left",x:-half,y:BOXING_LANE_CENTER_Y,width:BOXING_LANE_WIDTH}),Object.freeze({lane:"right",x:half,y:BOXING_LANE_CENTER_Y,width:BOXING_LANE_WIDTH})]);}
export const gameplayWorldGrid = Object.freeze({ columns:/** @type {4} */(4),rows:/** @type {3} */(3),columnX:Object.freeze([-1.5,-0.5,0.5,1.5]),rowY:Object.freeze([2,1,0]),floorY:-0.72 });
export const defaultGameplayTimingWindow = Object.freeze({ beforeMs:180,afterMs:180 });
export const gameplaySceneRenderOrder = Object.freeze(["world_opaque","grid_timing_tiles","guidance_bands","targets","world_transparent_shadows_track_walls_feedback"]);
const ASSET=Object.freeze({laneChangeArrow:"lane-change-arrow/double-chevron-v1",laneChangeOrb:"lane-change-orb/outlined-orb-v1",arrow:"directional-arrow/rounded-outline-v1",circle:"any-note/outlined-circle-v1",guard:"guard/outlined-shield-v1",bomb:"bomb/urchin-v1",wall:"wall/red-glass-v1",track:"track/blue-glass-v1"});
/**
 * 0.0.59 B14: the world Y below which a hit corpse is fully OFF-SCREEN (beneath the track
 * surface at y = −0.80) and begins its fade-out. The canonical camera (pos (0.05, 1, 5),
 * pitch 0, vertical FOV 48° at 844×390) renders world Y ≈ −1.30 at the bottom of the viewport
 * at the hit plane (z = 0); −1.50 leaves a half-height margin so a 0.9-unit corpse is no
 * longer visible when its center crosses this line.
 */
const AFTERMATH_OFFSCREEN_Y=-1.5;
/** 0.0.53 W2: logical target footprint half-extent in athlete-grid units (mirrors `aerobeat-web-gameplay` `TARGET_HALF_EXTENT`). The collider hit region is this square inflated by `colliderRadius`. */
const TARGET_HALF_EXTENT=0.375;
/** 0.0.53 W2: default per-frame collider settings (used when the optional frame fields are absent). */
const DEFAULT_COLLIDER_RADIUS=0.12;
const DEFAULT_DIRECTION_TOLERANCE_DEGREES=45;
/** 0.0.53 W2: debug-overlay presentation constants — bounded-alpha translucent fill and distinct colors. */
const TOLERANCE_CONE_ALPHA=0.2;
const COLLIDER_SQUARE_ALPHA=0.3;
const TOLERANCE_CONE_COLOR="#39c96b";
const COLLIDER_SQUARE_COLOR="#9a67ea";
const TARGET_MARKER_ALPHA=0.9;
/** Radio ghost preview / pre-go exclusion: constant translucency for notes, bombs and walls. */
const LIVE_PREVIEW_ALPHA=0.35;
const TARGET_MARKER_COLOR="#ffffff";
/** 0.0.53 W2: arc tessellation and radial span for the tolerance-cone sector. */
const TOLERANCE_CONE_ARC_STEPS=24;
const TOLERANCE_CONE_RADIUS_WU=1.1;
/** 0.0.54 W1-C: camera-side presentation offset for the collider overlays. The canonical play camera
 * (`defaultGameplayCameraPose`) sits at `(0.05, 1, 5)` — on world +Z of the Z=0 hit plane — looking
 * along −Z, while approaching beats travel from −Z to +Z toward the hit plane. +Z is therefore the
 * camera side, so the overlays (square, cone, target-point marker) sit a small amount in front of
 * the beat glyph and remain readable over it (with depth-test off in the facade). */
export const COLLIDER_OVERLAY_CAM_OFFSET_WU=0.03;
const AFTERMATH_MAX_ENTRIES=8;
const AFTERMATH_MAX_HAZARD_EVENTS=32;
/** r9y3j: how long one pooled bomb burst plays after contact, and the frame cap on concurrent bursts. */
export const BOMB_EXPLOSION_MS=650;
export const BOMB_EXPLOSION_MAX_ENTRIES=4;
const HAZARD_GLOW_COLOR="#e5484d";
/** 0.0.56 W2: aftermath "hit corpse" gray tint — a desaturated neutral (the miss color) applied to
 * every aftermath icon so the fallen piece reads as hit, not as a live note (B3/B9). */
/**
 * 0.0.58 B11b: the hit-corpse desaturation weight. The note's REAL fill tint is
 * lerped toward full luminance grayscale by this amount — strong enough that the
 * color is clearly gone, but the fill is NOT collapsed to one uniform gray value
 * (the 0.0.57 `AFTERMATH_HIT_CORPSE_GRAY` override flattened the whole glyph).
 * The authored structural white outline is never touched (it stays ~white).
 * 0.0.60 W1 (F1): lowered 0.92 → 0.55 (UNCALIBRATED starting value for the
 * color-sweep loop) so a surviving tint reads as clear blue/green instead of
 * a gray wash. Will be locked after Derrick signs off the contact sheet.
 */
export const AFTERMATH_CORPSE_DESATURATION=0.92;
/** Full width (WU) of the pinned track GLB: its glass spans X ±2.1, including beneath the VR platform. */
export const TRACK_WIDTH_WU=4.2;
const TRACK_DEPTH_WU=72;
/** Real lane length in VR and on desktop, from the athlete's body centre to the far end (metres). */
const LANE_LENGTH_M=43.2;
/** Real lane width in VR and on desktop (metres). */
const LANE_WIDTH_M=2.52;
/** The desktop lane at VR's real size, in world units: far end from the contact plane, width, and glass height.
 * @param {number} cellMetres @param {number} hitPlaneDistanceM @param {number} trackY */
export function flatLaneGeometry(cellMetres,hitPlaneDistanceM,trackY){return Object.freeze({farWU:(LANE_LENGTH_M-hitPlaneDistanceM)/cellMetres,widthWU:Math.max(TRACK_WIDTH_WU,LANE_WIDTH_M/cellMetres),trackY});}
/** Historical diagnostic export; VR no longer produces a join ramp. */
export const TRACK_JOIN_RAMP_DEGREES=35;
/** Keep glass above the reference-floor sea/land, but below the raised platform cap (metres). */
const XR_TRACK_REFERENCE_CLEARANCE_M=.001;
/** 0.0.52 W1-C: closed-form hit-success aftermath launch velocities (WU/s, gravity −9.8). Hooks are stored without the X sign; the hand signs it toward center (left hand +X, right hand −X). */
function aftermathLaunchVelocities(){return Object.freeze({straight:Object.freeze({x:0,y:.5,z:-4}),hook:Object.freeze({x:1.2,y:.3,z:-3}),uppercut:Object.freeze({x:0,y:2.2,z:-2.5}),guardBonk:Object.freeze({x:0,y:.2,z:-.5}),flowNote:Object.freeze({x:0,y:.4,z:-2})});}
const CANONICAL_WORLD_UNITS_PER_MS=.006,REMOVAL_MS=80,MISS_EXPIRY_MS=350,FEEDBACK_HOLD_MS=180,FEEDBACK_FADE_MS=170,MAX_FEEDBACK=4,MAX_SONG_GUIDANCE_BANDS=64,MAX_TARGET_ARRIVAL_BANDS=24,MAX_GUIDANCE_CONTINUATION_BANDS=16,MAX_GUIDANCE_BEAT_TIMESTAMPS=512,TIMING_TILE_PITCH=.36,TIMING_TILE_GAP=.025,TRACK_SURFACE_Y=gameplayWorldGrid.floorY-.08,SURFACE_BIAS=.006,SHADOW_ALPHA=.3,SHADOW_COLOR="#11141a",MISS_COLOR="#2a3038",MISS_HEIGHT_CSS_PX=42,GREAT_HEIGHT_CSS_PX=48,GOOD_HEIGHT_CSS_PX=44,SHAKE_AMPLITUDE=.18,SHAKE_CYCLES=9,BOUNCE_AMPLITUDE=.2;
/** Track glass top surface (presentation Y). */
export const gameplayTrackSurfaceY=TRACK_SURFACE_Y;
/**
 * Floor-relative VR substrate. Presentation space (WU) puts the body/platform centre at x = 0,
 * z = hitPlaneDistanceM × scale. The unchanged full-width track ends underneath that centre, not at the
 * circle's front tangent. Its glass and ground bands sit just below the true theme floor top, independent
 * of shoulder height or mode cell scale. The track spans at least 2.52 m and never shrinks below four native columns;
 * targets keep their genuine calibrated geometry. No ramp or theme-join width changes the track. Legacy ramp
 * diagnostic fields remain zero; edgeZ still reports the physical front tangent. Returns null without a
 * floor or a rig hit-plane distance.
 * @param {Readonly<{radius:number,topHeight:number,trackJoin:Readonly<{bearing:number,width:number}>}>|null} floor Metres.
 * @param {Readonly<{position:Readonly<{x:number,y:number,z:number}>,yawDegrees:number,scale:number,hitPlaneDistanceM?:number}>|null} rig
 * @returns {Readonly<{edgeZ:number,nearZ:number,floorTopY:number,trackY:number,rampRunWU:number,rampDropWU:number,joinWidthWU:number,joinWidthM:number,depthWU:number,radiusM:number,topHeightM:number,hitPlaneDistanceM:number,scale:number}>|null}
 */
export function xrTrackJoinGeometry(floor,rig){
  if(!floor||!rig||typeof rig.hitPlaneDistanceM!=="number"||!Number.isFinite(rig.hitPlaneDistanceM))return null;
  const s=rig.scale,edgeZ=(rig.hitPlaneDistanceM-floor.radius)*s,floorTopY=rig.position.y+floor.topHeight*s,trackY=Math.min(rig.position.y+XR_TRACK_REFERENCE_CLEARANCE_M*s,floorTopY-XR_TRACK_REFERENCE_CLEARANCE_M*s);
  const widthWU=Math.max(TRACK_WIDTH_WU,LANE_WIDTH_M*s);
  return Object.freeze({edgeZ,nearZ:rig.hitPlaneDistanceM*s,floorTopY,trackY,rampRunWU:0,rampDropWU:0,joinWidthWU:widthWU,joinWidthM:widthWU/s,depthWU:LANE_LENGTH_M*s,radiusM:floor.radius,topHeightM:floor.topHeight,hitPlaneDistanceM:rig.hitPlaneDistanceM,scale:s});
}
/** Legacy pure equipment-projection math only: active rendering uses the native directional
 *   shadow catcher, and neither equipment nor beats emit fake ground-shadow objects. */
const EQUIPMENT_SABER_LENGTH_WU=0.75,EQUIPMENT_SABER_RADIUS_WU=0.18,EQUIPMENT_SABER_SHADOW_WIDTH_WU=2*EQUIPMENT_SABER_RADIUS_WU,EQUIPMENT_GLOVE_SHADOW_RADIUS_WU=0.2;
/** Playfield bounds for shadow clipping: 4 columns × 3 rows of 1-unit cells.
 *   X spans [-2, 2] (columns at -1.5, -0.5, 0.5, 1.5 ± 0.5), Z spans [-1.5, 1.5] (rows at 2, 1, 0 ± 0.5). */
const PLAYFIELD_MIN_X=-2,PLAYFIELD_MAX_X=2,PLAYFIELD_MIN_Z=-1.5,PLAYFIELD_MAX_Z=1.5;

/** @type {AeroRendererTuning} */
export const defaultRendererTuning = Object.freeze({ id:"aero.renderer.prototype.default",version:"7",hash:"visual-99cb8c71",dprCap:2,roleScale:1,noteScaleFactor:1,obstacleScaleFactor:1,bombScaleFactor:1,markerScaleFactor:1,worldUnitsPerMs:CANONICAL_WORLD_UNITS_PER_MS,futureCullMs:10_000,spentCullMs:1500,targetSize:0.9,obstacleHeight:3.9,timingZoneHeight:0.035,feedbackDurationMs:350,hitPulseScale:1.08,greatEndScale:1.25,aftermathGravityWUPerS2:9.8,aftermathRestitution:.35,aftermathBounceCount:2,aftermathEvictedFadeMs:150,aftermathSettledTumbleRadPerS:1.6,aftermathSliceSeparationWU:.16,aftermathSliceWiderSeparationWU:.76,aftermathLaunchVelocities:aftermathLaunchVelocities(),hazardGlowRampMs:150,hazardGlowDecayMs:600,hazardVignetteIntensity:0.6,hazardVignettePulseHz:2,hazardVignettePulseDepth:0.35,hazardVignetteRampMs:150,hazardVignetteDecayMs:400 });
/** Per-class visual scale tuning bounds: percent/100 factors are clamped to this range (setup percents 10-200). */
export const rendererVisualScaleBounds = Object.freeze({ min:.1,max:2 });
/** @type {AeroRendererThemeTokens} */
export const defaultRendererThemeTokens = Object.freeze({ leftHandColor:"#2693ff",rightHandColor:"#39c96b",guardColor:"#9a67ea",obstacleColor:"#e5484d",receptorColor:"#d9f5ff",approachLeadMs:2500,targetStartScale:0.48,targetHitScale:1,approachEasing:"linear",hitEasing:"ease-out",missEasing:"ease-out" });

/** Absolute authoritative time mapping. No engine delta participates. @param {number} timestampMs @param {number} nowMs @param {number} [worldUnitsPerMs] */
export function timestampToWorldZ(timestampMs,nowMs,worldUnitsPerMs=defaultRendererTuning.worldUnitsPerMs){
  if(!Number.isFinite(timestampMs)||!Number.isFinite(nowMs)||!Number.isFinite(worldUnitsPerMs)||worldUnitsPerMs<=0)throw new TypeError("World time mapping is invalid");
  const deltaMs=timestampMs-nowMs;
  return deltaMs===0?0:-deltaMs*worldUnitsPerMs;
}

/** Visual-only song-time fade: start at the approach jump, finish 40% toward contact.
 * A zero-length approach disappears at contact. No state survives a rewind.
 * @param {number} nowMs @param {number} startMs @param {number} hitMs */
export function ghostNotesAlpha(nowMs,startMs,hitMs){
  if(![nowMs,startMs,hitMs].every(Number.isFinite))throw new TypeError("Ghost notes timestamps must be finite");
  if(nowMs<startMs)return 1;
  if(hitMs<=startMs)return nowMs<hitMs?1:0;
  return 1-clamp((nowMs-startMs)/(.4*(hitMs-startMs)),0,1);
}

/** Mesh-only rotation from its native axis to the shared part axis, including zero-length parts.
 * @param {AeroWorldPosition} axis @param {"x"|"z"} nativeAxis
 * @returns {import("@aerobeat/web-contracts/equipment-pose-contracts").AeroQuaternion} */
function colliderPartOrientation(axis,nativeAxis){
  const dot=nativeAxis==="x"?axis.x:axis.z;
  const cross=nativeAxis==="x"?{x:0,y:-axis.z,z:axis.y}:{x:-axis.y,y:axis.x,z:0};
  const length=Math.hypot(cross.x,cross.y,cross.z,1+dot);
  if(length<Number.EPSILON)return Object.freeze({x:0,y:1,z:0,w:0});
  return Object.freeze({x:cross.x/length||0,y:cross.y/length||0,z:cross.z/length||0,w:(1+dot)/length||0});
}

/** Exact canonical top-left 4x3 mapping. @param {number} cell */
export function worldPositionForCell(cell){
  if(!Number.isInteger(cell)||cell<0||cell>=12)return null;
  return CELL_POSITIONS[cell];
}
/** Only lane-spanning geometry changes width. Local art keeps its authored size.
 * @param {AeroGameplaySceneObject} object @param {number} pitch @returns {AeroGameplaySceneObject} */
function projectLaneObject(object,pitch){
  // The follow-through is laid out from the projected note centre, not the origin.
  if(object.assetId===ASSET.laneChangeOrb||object.kind==="hazard_glow")return object;
  /** @param {AeroWorldPosition} point */
  const project=point=>Object.freeze({...point,x:point.x*pitch});
  const projected={...object,position:project(object.position)};
  if(["track","track_ramp","lane","cell","obstacle","timing","guidance_band","collider_square"].includes(object.kind))projected.scale=project(object.scale);
  if(object.feedback)projected.feedback=Object.freeze({...object.feedback,offsetX:object.feedback.offsetX*pitch});
  if(object.kneeTrailPoints)projected.kneeTrailPoints=Object.freeze(object.kneeTrailPoints.map(project));
  const visual=object.aftermath;
  if(visual&&"offsetXWU" in visual)projected.aftermath=Object.freeze({...visual,offsetXWU:visual.offsetXWU*pitch});
  if(visual&&"positions" in visual){
    // The debug fan stores absolute vertices, not offsets from its marker.
    const positions=visual.positions.slice();
    for(let i=0;i<positions.length;i+=3)positions[i]*=pitch;
    projected.aftermath=Object.freeze({...visual,positions});
  }
  if(object.capsule){
    const start=project(object.capsule.start),end=project(object.capsule.end);
    const x=end.x-start.x,y=end.y-start.y,z=end.z-start.z,length=Math.hypot(x,y,z);
    const saber=object.shape==="capsule";
    const orientation=length?colliderPartOrientation({x:x/length,y:y/length,z:z/length},saber?"x":"z"):object.capsule.orientation;
    projected.capsule=Object.freeze({...object.capsule,start,end,orientation});
    projected.scale=Object.freeze(saber?{...object.scale,x:length+2*object.capsule.radius}:{...object.scale,z:length});
  }
  return Object.freeze(projected);
}
const CELL_POSITIONS=Object.freeze(Array.from({length:12},(_,cell)=>Object.freeze({x:gameplayWorldGrid.columnX[cell%4],y:gameplayWorldGrid.rowY[Math.floor(cell/4)]})));

/** @param {AeroGameplayFrame} frame @param {AeroRendererThemeTokens} [theme] @param {AeroRendererTuning} [tuning] @param {typeof defaultTestPresentationConfig} [presentationConfig] @param {typeof defaultGameplayVisualExperimentConfig} [experimentConfig] @returns {AeroGameplaySceneModel} */
export function buildGameplaySceneModel(frame,theme=defaultRendererThemeTokens,tuning=defaultRendererTuning,presentationConfig=defaultTestPresentationConfig,experimentConfig=defaultGameplayVisualExperimentConfig){
  const experiment=normalizeGameplayVisualExperimentConfig(experimentConfig);
  const pitch=frame?.lanePitch===undefined?1:frame.lanePitch;
  if(pitch!==1&&pitch!==.85&&pitch!==.7)throw new TypeError("Frame lane pitch is invalid");
  if(!isPresentation(frame?.presentation)||!Number.isFinite(frame.nowMs)||!Array.isArray(frame.targets)||!(frame.showGameplayGrid===undefined||typeof frame.showGameplayGrid==="boolean")||!(frame.reducedMotion===undefined||typeof frame.reducedMotion==="boolean"))throw new TypeError("Gameplay frame is invalid");
  if(frame.ghostNotes!==undefined&&typeof frame.ghostNotes!=="boolean")throw new TypeError("Frame ghost notes must be boolean");
  if(frame.earlySpawnDistanceWorldUnits!==undefined&&(!Number.isFinite(frame.earlySpawnDistanceWorldUnits)||frame.earlySpawnDistanceWorldUnits<=0))throw new TypeError("Early Spawn distance must be positive and finite");
  if(frame.kneeEnabled!==undefined&&typeof frame.kneeEnabled!=="boolean")throw new TypeError("Knee variant enabled state is invalid");
  if(frame.kneePresentation!==undefined&&!isValidKneePresentation(frame.kneePresentation))throw new TypeError("Frame knee presentation is invalid");
  if(frame.livePreview!==undefined&&typeof frame.livePreview!=="boolean")throw new TypeError("Frame live preview state is invalid");
  if(frame.liveExcludedThroughMs!==undefined&&(!Number.isFinite(frame.liveExcludedThroughMs)||frame.liveExcludedThroughMs<0))throw new TypeError("Frame live exclusion boundary is invalid");
  if(frame.liveHazardExcludedThroughMs!==undefined&&(!Number.isFinite(frame.liveHazardExcludedThroughMs)||frame.liveHazardExcludedThroughMs<0))throw new TypeError("Frame live hazard exclusion boundary is invalid");
  const kneeSequences=normalizeKneeHandSequences(frame);
  if(frame.noseMarkerVisible!==undefined&&typeof frame.noseMarkerVisible!=="boolean")throw new TypeError("Frame nose marker visibility is invalid");
  if(frame.noseMarkerScale!==undefined&&(!Number.isFinite(frame.noseMarkerScale)||frame.noseMarkerScale<0||frame.noseMarkerScale>2))throw new TypeError("Frame nose marker scale is invalid");
  if(frame.trackExtensionWorldUnits!==undefined&&(!Number.isFinite(frame.trackExtensionWorldUnits)||frame.trackExtensionWorldUnits<0||frame.trackExtensionWorldUnits>20))throw new TypeError("Frame track extension is invalid");
  if(frame.flatLane!==undefined&&(![frame.flatLane?.farWU,frame.flatLane?.widthWU,frame.flatLane?.trackY].every(Number.isFinite)||frame.flatLane.farWU<=0||frame.flatLane.widthWU<=0))throw new TypeError("Frame flat lane is invalid");
  if(frame.xrTrackJoin!==undefined&&!isValidXrTrackJoin(frame.xrTrackJoin))throw new TypeError("Frame XR track join is invalid");
  if(frame.guidanceBandMode!==undefined&&!["off","song_beat_grid","target_arrivals"].includes(frame.guidanceBandMode))throw new TypeError("Frame guidance band mode is invalid");
  if(Object.hasOwn(frame,"aftermathFadeByMode")&&!isValidAftermathFadeByMode(frame.aftermathFadeByMode))throw new TypeError("Frame aftermath fade settings are invalid");
  if(frame.aftermath!==undefined&&!isValidAftermathList(frame.aftermath))throw new TypeError("Frame aftermath entries are invalid");
  if(frame.hazardContacts!==undefined&&!isValidHazardContactList(frame.hazardContacts))throw new TypeError("Frame hazard contact events are invalid");
  if(frame.hazardContactActive!==undefined&&!isValidHazardContactActive(frame.hazardContactActive))throw new TypeError("Frame hazard contact active state is invalid");
  if(frame.hazardVignetteParams!==undefined&&!isValidHazardVignetteParams(frame.hazardVignetteParams))throw new TypeError("Frame hazard vignette params are invalid");
  if(frame.bombExplosions!==undefined&&!isValidBombExplosionList(frame.bombExplosions))throw new TypeError("Frame bomb explosions are invalid");
  const reach=normalizeFrameRowReach(frame.rowReach);
  if(frame.flowRowY!==undefined&&!(Array.isArray(frame.flowRowY)&&frame.flowRowY.length===3&&frame.flowRowY.every(Number.isFinite)))throw new TypeError("Frame flow row heights are invalid");
  const colliderOverlay=normalizeColliderOverlay(frame);
  const window=timingWindow(frame);
  if(frame.visibleWristObstacleRadius!==undefined&&typeof frame.visibleWristObstacleRadius!=="boolean")throw new TypeError("Wrist bomb collider visibility is invalid");
  const colliderSettings=frame.colliderSettings===undefined?colliderSettingsDefaults[frame.presentation==="flow"?"flow":"boxing"]:frame.presentation==="flow"?normalizeFlowColliderSettings(frame.colliderSettings):normalizeSharedColliderSettings(frame.colliderSettings);
  // Normalized shared settings are authoritative; the optional top-level flag remains a legacy frame fallback.
  const visibleWristObstacleRadius=colliderSettings.visibleWristObstacleRadius||frame.visibleWristObstacleRadius===true;
  const wristBombColliderScale=colliderSettings.wristBombColliderScale;
  // Flow depth controls extend only the rotating saber, never the note-time window.
  // Boxing retains its independent front/back timing depth factors.
  const timingDepthBackward=frame.presentation==="flow"?1:colliderSettings.colliderDepthBackward;
  const timingDepthForward=frame.presentation==="flow"?1:colliderSettings.colliderDepthForward;
  const startZ=window.afterMs*tuning.worldUnitsPerMs*timingDepthBackward;
  const endZ=-window.beforeMs*tuning.worldUnitsPerMs*timingDepthForward;
  const activeHalf=Math.min(0.12,Math.max(0,Math.abs(endZ-startZ)/12));
  const segments=Object.freeze([
    zone("late",startZ,activeHalf,"#e5484d",0.48),
    zone("active",activeHalf,-activeHalf,"#f4df62",0.5),
    zone("early",-activeHalf,endZ,"#39c96b",0.46)
  ]);
  /** @type {AeroGameplaySceneObject[]} */ const objects=[];
  /** @type {AeroGameplaySceneObject[]} */ const feedback=[];
  /** @type {string[]} */ const culled=[];
  // Reserve a scaled cell around the outermost possible centres, even between beats.
  // Sizing from visible targets instead would make the glass pulse as notes arrive.
  const centreSpan=Math.max(gameplayWorldGrid.columns-1,presentationConfig.boxingLaneSeparationWorldUnits);
  const targetSpan=centreSpan+Math.max(tuning.noteScaleFactor,tuning.bombScaleFactor);
  const width=Math.max(TRACK_WIDTH_WU,frame.xrTrackJoin?.joinWidth??frame.flatLane?.widthWU??0,targetSpan);
  addTrack(objects,frame.xrTrackJoin?.nearZ??frame.trackExtensionWorldUnits??4,trackSurfaceY(frame),width,trackDepth(frame));
  if(frame.colliderSettings===undefined)addTimingTiles(objects,frame,segments,tuning,presentationConfig,reach);
  const anchors=colliderSettings.colliderVisible||visibleWristObstacleRadius?normalizeEquipmentColliderAnchors(frame.equipmentColliderAnchors):{left:null,right:null};
  const equipmentPoses=normalizeColliderPoses(frame.equipmentColliderPoses,frame.presentation==="flow"?"flow":"boxing");
  // Equipment shadows are rendered via a native PCF3 directional light (see renderer-facade.js
  // createShadowLight); no fake shadow mesh objects are emitted to the scene model.
  if(visibleWristObstacleRadius&&wristBombColliderScale>0){
    for(const hand of ["left","right"]){
      const anchor=anchors[hand];
      if(anchor===null)continue;
      // PlayCanvas sphere primitives have unit diameter. Match gameplay's wrist bomb radius (0.12 WU at scale 1).
      const diameter=2*0.12*wristBombColliderScale;
      objects.push(sceneObject(`wrist-bomb-collider-${hand}`,"wrist_bomb_collider",hand,null,{...anchor},{x:diameter,y:diameter,z:diameter},null,null,0,.3,null,false,true,null,null,anchor.z,44,null,null,null,null,"#39c96b"));
    }
  }
  if(colliderSettings.colliderVisible){
    for(const hand of ["left","right"]){
      const color=hand==="left"?"#2693ff":"#39c96b";
      const pose=equipmentPoses[hand];
      if(!pose||colliderSettings.colliderScale===0)continue;
      const flow=frame.presentation==="flow";
      const volume={scale:colliderSettings.colliderScale,depthForward:colliderSettings.colliderDepthForward,depthBackward:colliderSettings.colliderDepthBackward,depthBackwardAthleteFacing:colliderSettings.colliderDepthBackwardAthleteFacing};
      const parts=flow?resolveSaberColliderParts(pose,volume):resolveGloveColliderParts(pose,volume);
      for(const [index,part] of parts.entries()){
        const start=Object.freeze({...judgeToPresentationPoint(part.start),z:part.start.z});
        const end=Object.freeze({...judgeToPresentationPoint(part.end),z:part.end.z});
        const radius=part.radius,distance=Math.hypot(end.x-start.x,end.y-start.y,end.z-start.z),diameter=2*radius;
        const position={x:start.x+(end.x-start.x)/2,y:start.y+(end.y-start.y)/2,z:start.z+(end.z-start.z)/2};
        if(!Number.isFinite(distance+diameter)||!Object.values(position).every(Number.isFinite))throw new TypeError("Collider presentation geometry is nonfinite");
        // Native capsule meshes are axial X; flat cylinder meshes are axial Z.
        // Preserve the original Flow roll on the first part; only the rear bends.
        const orientation=flow&&index===0?pose.orientation:colliderPartOrientation(part.axis,flow?"x":"z");
        const geometry=Object.freeze({start,end,radius,orientation});
        const scale=flow?{x:distance+diameter,y:diameter,z:diameter}:{x:diameter,y:diameter,z:distance};
        const id=`equipment-collider-volume-${hand}${index===0?"":`-rear-${index}`}`;
        const object=sceneObject(id,"collider_volume",hand,null,position,scale,null,null,0,.16,null,false,true,null,null,0,44,null,null,null,null,color);
        objects.push(Object.freeze({...object,shape:flow?"capsule":"cylinder",capsule:geometry}));
      }
    }
  }
  addPresentationFloor(objects,frame,reach);
  for(const cell of validateCellList(frame.safeCells??[],"Safe cells"))addCellState(objects,cell,"safe",reach,frame.presentation==="boxing_collider");
  for(const cell of validateCellList(frame.blockedCells??[],"Blocked cells"))addCellState(objects,cell,"obstacle",reach,frame.presentation==="boxing_collider");
  if(frame.kneeEnabled===true&&frame.overlay!=="tracking_lost")objects.push(...kneeHandSequenceObjects(frame,kneeSequences,tuning,presentationConfig));
  const sequenceIds=new Set(kneeSequences.map(sequence=>sequence.eventId));
  if(frame.targets.length>128)throw new TypeError("Gameplay frame cannot exceed 128 targets");
  if(frame.targets.some(target=>target?.kind==="knee"&&!sequenceIds.has(target.id)))throw new TypeError("Legacy knee target requires a matching hand sequence eventId");
  // Sequence views own all knee visuals. A judged knee record adds only the same
  // Great/Good/Miss words as any note, never a note body, guidance or collider.
  for(const target of frame.targets)if(target.kind==="knee"&&(target.judgement==="hit"||target.judgement==="miss"))feedback.push(...targetObjects(frame,target,window,segments[2],theme,tuning,presentationConfig,reach,new Set()).feedback);
  const sorted=frame.targets.filter(target=>target.kind!=="knee").sort((a,b)=>b.beatCenterMs-a.beatCenterMs||a.id.localeCompare(b.id));
  if(sorted.some((target)=>{if(target===null||typeof target!=="object")return false;const height=ownEnumerableDataAdmission(target,"heightWorldY");return height.present&&(!height.admitted||typeof height.value!=="number"||!Number.isFinite(height.value));}))throw new TypeError("Gameplay target heightWorldY must be a finite own enumerable number");
  if(sorted.some((target)=>target?.kind==="guard"&&target.family!=="guard"))throw new TypeError("Gameplay guard target family is invalid");
  const guidanceMode=frame.guidanceBandMode??experiment.guidanceBandMode;
  const guidance=buildGuidanceBands(frame,sorted,window,guidanceMode,presentationConfig,tuning,width);
  objects.push(...guidance.objects);
  const aftermathTargetIds=new Set((frame.aftermath??[]).map((entry)=>entry.targetId));
  for(const target of sorted){
    const result=targetObjects(frame,target,window,segments[2],theme,tuning,presentationConfig,reach,aftermathTargetIds);
    if(result.objects.length===0&&result.feedback.length===0)culled.push(target.id);
    else{objects.push(...result.objects);feedback.push(...result.feedback);}
  }
  if(frame.webcamBoxing===true&&frame.presentation!=="flow"&&!frame.xrTrackJoin&&frame.overlay!=="tracking_lost"&&colliderSettings.colliderScale>0){
    const volume={scale:colliderSettings.colliderScale,depthForward:colliderSettings.colliderDepthForward,depthBackward:colliderSettings.colliderDepthBackward,depthBackwardAthleteFacing:colliderSettings.colliderDepthBackwardAthleteFacing};
    for(const hand of /** @type {const} */(["left","right"])){
      const pose=equipmentPoses[hand];
      if(!pose)continue;
      const parts=resolveGloveColliderParts(pose,volume),front=parts[0];
      // Depth cue only: don't require lateral alignment or predict punch credit.
      const bright=sorted.some(target=>{
        if(target.kind==="guard"?(singleGuardHand(frame,target)??hand)!==hand:target.kind!=="punch"||target.hand!==hand)return false;
        if(target.judgement==="hit"||target.judgement==="miss")return false;
        const z=(frame.nowMs-target.beatCenterMs)*CANONICAL_WORLD_UNITS_PER_MS;
        return parts.some(({start,end,axis,radius})=>{
          const rimZ=radius*Math.hypot(axis.x,axis.y);
          return z>=Math.min(start.z,end.z)-rimZ&&z<=Math.max(start.z,end.z)+rimZ;
        });
      });
      // The paired grabber GLB has a .35 WU outer radius. Select one side
      // and keep its outline clear of the glove, even with long rear reach.
      const position={...judgeToPresentationPoint(front.start),z:front.start.z};
      const size=front.radius*1.3/.35;
      const ring=sceneObject(`boxing-contact-${hand}`,"icon",hand,null,position,{x:size,y:size,z:.2*size},null,"knee-strike/grabber-v1",0,bright?1:.32,null,false,true,null,null,position.z,44,null,null,null,null,hand==="left"?theme.leftHandColor:theme.rightHandColor);
      objects.push(Object.freeze({...ring,kneeHand:hand,kneeTiltXRad:0}));
    }
  }
  for(const entry of frame.aftermath??[]){
    const guardTarget=entry.family==="guard"&&!entry.activeGuardOnly?sorted.find((target)=>target.id===entry.targetId&&target.kind==="guard"):undefined;
    const guardPositions=guardTarget?projectTargetPositions(frame,guardTarget,presentationConfig,reach):undefined;
    objects.push(...aftermathObjects(entry,frame.nowMs,tuning,guardPositions,frame.aftermathFadeByMode?.[entry.family==="flow"?"flow":"boxing"]));
  }
  for(const entry of frame.bombExplosions??[]){const object=bombExplosionObject(frame,entry,tuning,presentationConfig,reach);if(object)objects.push(object);}
  const overlayObjects=colliderOverlayObjects(frame,sorted,colliderOverlay);
  objects.push(...overlayObjects);
  feedback.sort((a,b)=>(b.feedback?.elapsedMs??0)-(a.feedback?.elapsedMs??0)||a.id.localeCompare(b.id));
  if(frame.xrTrackJoin?.depthWU && feedback.length>1){
    // Split XR has one anchor per side. A new result replaces the previous word there.
    const latestBySide=new Map();
    for(const word of feedback)latestBySide.set(Math.sign(word.position.x),word);
    objects.push(...latestBySide.values());
  }else objects.push(...feedback.slice(-MAX_FEEDBACK));
  const aftermathEntries=frame.aftermath??[];
  const bombGlow=hazardContactIntensity((frame.hazardContacts??[]).map((entry)=>frame.nowMs-entry.atMs),tuning);
  // 0.0.54 W1-C: state-driven wall vignette (pulse while the nose is inside an obstacle, decay
  // after release) MAX-blended with the retained one-shot bomb-flash envelope.
  /** @type {AeroHazardVignetteParams|undefined} */ const vignetteParams=frame.hazardVignetteParams;
  const stateGlow=frame.hazardContactActive===undefined?0:hazardWallContactIntensity(frame.nowMs,frame.hazardContactActive,hazardVignetteParamsForFrame(vignetteParams,tuning));
  const glowState=Object.freeze({intensity:Math.max(bombGlow.intensity,stateGlow),activeCount:Math.max(bombGlow.activeCount,stateGlow>0?1:0)});
  const glowObject=hazardGlowObject(glowState);
  if(glowObject)objects.push(glowObject);
  objects.sort((a,b)=>a.renderOrder-b.renderOrder||(a.renderOrder===40?(b.feedback?.elapsedMs??0)-(a.feedback?.elapsedMs??0):a.sortDepth-b.sortDepth)||a.id.localeCompare(b.id));
  const overlayKind=frame.overlay??"none";
  // Keep canonical cell positions and all judge calculations independent of presentation.
  if(pitch!==1)for(const [index,object] of objects.entries())objects[index]=projectLaneObject(object,pitch);
  return Object.freeze({
    presentation:frame.presentation,nowMs:frame.nowMs,objects:Object.freeze(objects),
    timingZone:Object.freeze({beforeMs:window.beforeMs,afterMs:window.afterMs,startZ,endZ,segments}),
    guidance:Object.freeze({mode:guidanceMode,visibleBandCount:guidance.objects.length,culledBandCount:guidance.culledCount}),
    camera:defaultGameplayCameraPose,grid:pitch===1?gameplayWorldGrid:Object.freeze({...gameplayWorldGrid,columnX:Object.freeze(gameplayWorldGrid.columnX.map(x=>x*pitch))}),
    overlay:Object.freeze({kind:overlayKind,dim:clamp(frame.calibrationDim??(overlayKind==="none"?0:0.62),0,1),countdown:normalizeCountdown(frame.countdown)}),
    assets:Object.freeze({release:String(gameplayAssetSet.release),identities:Object.freeze(gameplayAssetIds.map(String)),guardCanonicalAsset:String(gameplayAssetSet.constraints.guardCanonicalAsset),guardInstancesPerBeat:gameplayAssetSet.constraints.guardInstancesPerBeat}),
    renderOrder:gameplaySceneRenderOrder,culledTargetIds:Object.freeze(culled),
    hazardGlow:hazardGlowVisual(glowState,tuning),
    aftermathVisuals:Object.freeze({count:aftermathEntries.length,cap:AFTERMATH_MAX_ENTRIES}),
    colliderOverlay:colliderOverlayVisual(colliderOverlay,overlayObjects)
  });
}

/** A flat lane keeps its near extension and ends where VR's does. @param {AeroGameplayFrame} frame */
function trackDepth(frame){return frame.xrTrackJoin?.depthWU??(frame.flatLane?(frame.trackExtensionWorldUnits??4)+frame.flatLane.farWU:TRACK_DEPTH_WU);}
/** Glass surface only; actor coordinates do not use it. @param {AeroGameplayFrame} frame */
function trackSurfaceY(frame){return frame.xrTrackJoin?.trackY??frame.flatLane?.trackY??TRACK_SURFACE_Y;}
/** Ground marks stay above glass where possible, but their tops must stay below the opaque cap. @param {AeroGameplayFrame} frame @param {number} offset @param {number} halfHeight */
function groundMarkY(frame,offset,halfHeight){const y=trackSurfaceY(frame)+offset;return frame.xrTrackJoin?Math.min(y,frame.xrTrackJoin.floorTopY-SURFACE_BIAS-halfHeight):y;}
/** Scale the canonical GLB around its centre and keep its near end fixed. @param {AeroGameplaySceneObject[]} objects @param {number} extension @param {number} surfaceY @param {number} widthWU @param {number} depthWU */
function addTrack(objects,extension,surfaceY,widthWU,depthWU){
  const z=extension-depthWU/2;
  objects.push(sceneObject("track-0","track","neutral",null,{x:0,y:surfaceY,z},{x:widthWU/TRACK_WIDTH_WU,y:1,z:depthWU/TRACK_DEPTH_WU},null,ASSET.track,0,1,null,false,false,null,null,z,24,null,null,null));
}
/** @param {unknown} value */
function isValidXrTrackJoin(value){
  if(value===null||typeof value!=="object"||Array.isArray(value))return false;
  const keys=Reflect.ownKeys(value),expected=["nearZ","edgeZ","floorTopY","trackY","joinWidth","depthWU"];
  if(keys.length!==expected.length||!expected.every((key)=>keys.includes(key)))return false;
  const read=(key)=>{const descriptor=Object.getOwnPropertyDescriptor(value,key);return descriptor&&"value" in descriptor?descriptor.value:undefined;};
  return expected.every((key)=>typeof read(key)==="number"&&Number.isFinite(read(key)))&&read("joinWidth")>0&&read("depthWU")>0&&read("nearZ")>=read("edgeZ")&&read("trackY")<read("floorTopY");
}
/** @typedef {Readonly<{topRowReachWU:number,bottomRowReachWU:number}>} AeroFrameRowReach */
/** Row-reach fractions for the `boxing_collider` presentation: reach rows 0/1/2 render at the shared `boxingColliderRowY` world Y. */
function normalizeFrameRowReach(value){
  if(value===undefined)return Object.freeze({topRowReachWU:1,bottomRowReachWU:1});
  if(value===null||typeof value!=="object"||Array.isArray(value))throw new TypeError("Frame row reach is invalid");
  const keys=Reflect.ownKeys(value);
  if(keys.length!==2||!keys.includes("topRowReachWU")||!keys.includes("bottomRowReachWU"))throw new TypeError("Frame row reach is invalid");
  const read=(key)=>{const descriptor=Object.getOwnPropertyDescriptor(value,key);if(!descriptor||!("value" in descriptor)||typeof descriptor.value!=="number"||!Number.isFinite(descriptor.value)||descriptor.value<0||descriptor.value>1)throw new TypeError("Frame row reach is invalid");return descriptor.value;};
  return Object.freeze({topRowReachWU:read("topRowReachWU"),bottomRowReachWU:read("bottomRowReachWU")});
}
/** Presentation world Y for one grid row under the frame's reach values, via the shared `boxingColliderRowY` contract. At {1,1} this equals the legacy full-grid row Y (2,1,0). @param {AeroFrameRowReach} reach @param {number} row */
function presentationRowY(reach,row){return boxingColliderRowY(/** @type {0|1|2} */(row),reach).worldY;}
/** VR Flow draws its rows at the judge's Beat Saber heights (frame.flowRowY, row 0 = top; aerobeat-web-assembly-5ovqk). Other frames keep the uniform grid. @param {AeroGameplayFrame} frame @param {{x:number,y:number}|null} position */
function flowCellPosition(frame,position){return position&&frame.presentation==="flow"&&frame.flowRowY?{x:position.x,y:frame.flowRowY[gridRowFromWorldY(position.y)]}:position;}
/** Convert a legacy grid world-Y to its 0/1/2 row index (grid rows are top-down: row 0 → y 2, row 1 → y 1, row 2 → y 0). @param {number} worldY */
function gridRowFromWorldY(worldY){return 2-Math.round(worldY);}
/** Tile exact authoritative timing bounds directly onto the canonical presentation lanes. Boundary tiles are clipped, never stretched. @param {AeroGameplaySceneObject[]} objects @param {AeroGameplayFrame} frame @param {readonly AeroTimingZoneSegment[]} segments @param {AeroRendererTuning} tuning @param {typeof defaultTestPresentationConfig} config @param {AeroFrameRowReach} reach */
function addTimingTiles(objects,frame,segments,tuning,config,reach){
  const nearLimit=frame.xrTrackJoin?.nearZ??Infinity,farLimit=frame.xrTrackJoin?nearLimit-frame.xrTrackJoin.depthWU:-Infinity;
  const boxing=frame.presentation==="boxing_lanes"||frame.presentation==="boxing_collider";
  const lanes=boxing?boxingLanes(config):gameplayWorldGrid.columnX.map((x)=>({x,width:GAMEPLAY_CELL_SIZE}));
  for(const segment of segments){let tileIndex=0;for(let cursor=segment.startZ;cursor<segment.endZ-1e-12;cursor+=TIMING_TILE_PITCH){const end=Math.min(segment.endZ,cursor+TIMING_TILE_PITCH),first=tileIndex===0,last=end>=segment.endZ-1e-12,visibleStart=Math.max(farLimit,cursor+(first?0:TIMING_TILE_GAP/2)),visibleEnd=Math.min(nearLimit,end-(last?0:TIMING_TILE_GAP/2)),depth=visibleEnd-visibleStart;if(depth<=0)continue;for(const [laneIndex,lane] of lanes.entries())objects.push(sceneObject(`timing-${segment.name}-${tileIndex}-${laneIndex}`,"timing","neutral",null,{x:lane.x,y:groundMarkY(frame,SURFACE_BIAS,.004),z:(visibleStart+visibleEnd)/2},{x:lane.width,y:.008,z:depth},null,null,0,segment.alpha,null,false,true,null,null,(visibleStart+visibleEnd)/2,15,null,null,null,null,segment.color));tileIndex+=1;}}
}
/** Grid tiles render only the three reach rows when the grid is on. @param {AeroGameplaySceneObject[]} objects @param {AeroGameplayFrame} frame @param {AeroFrameRowReach} reach */
function addPresentationFloor(objects,frame,reach){
  if(frame.showGameplayGrid!==true)return;
  if(frame.presentation==="boxing_collider"){
    for(let row=0;row<3;row+=1){const rowY=presentationRowY(reach,row);for(let column=0;column<4;column+=1)objects.push(sceneObject(`cell-row${row}-${column}`,"cell","neutral",null,{x:gameplayWorldGrid.columnX[column],y:rowY,z:0},{x:GAMEPLAY_CELL_SIZE,y:GAMEPLAY_CELL_SIZE,z:0.025},null,null,0,0.1,null,false,true,null,null,0,18,null,null,null));}
    return;
  }
  if(frame.presentation==="boxing_lanes")return;
  for(let cell=0;cell<12;cell+=1){const p=flowCellPosition(frame,worldPositionForCell(cell));if(p)objects.push(sceneObject(`cell-${cell}`,"cell","neutral",null,{x:p.x,y:p.y,z:0},{x:GAMEPLAY_CELL_SIZE,y:GAMEPLAY_CELL_SIZE,z:0.025},null,null,0,0.1,null,false,true,null,null,0,18,null,null,null));}
}
/** @param {AeroGameplaySceneObject[]} objects @param {number} cell @param {"safe"|"obstacle"} role @param {AeroFrameRowReach} reach */
function addCellState(objects,cell,role,reach,useReachRows){const p=worldPositionForCell(cell);if(!p)return;const y=useReachRows?presentationRowY(reach,Math.floor(cell/4)):p.y;objects.push(sceneObject(`${role}-${cell}`,"cell",role,null,{x:p.x,y,z:0.02},{x:GAMEPLAY_CELL_SIZE,y:GAMEPLAY_CELL_SIZE,z:0.035},null,null,0,role==="safe"?0.28:0.55,null,false,true,null,null,0,18,null,null,null));}

/** @param {AeroGameplayFrame} frame @param {AeroRenderableTarget} target @param {{beforeMs:number,afterMs:number}} window @param {AeroTimingZoneSegment} successZone @param {AeroRendererThemeTokens} theme @param {AeroRendererTuning} tuning @param {typeof defaultTestPresentationConfig} presentationConfig @param {AeroFrameRowReach} reach @param {Set<string>} aftermathTargetIds */
function targetObjects(frame,target,window,successZone,theme,tuning,presentationConfig,reach,aftermathTargetIds){
  if(!target||typeof target.id!=="string"||target.id.length<1||target.id.length>128||!Number.isFinite(target.beatCenterMs)||!Array.isArray(target.cells))throw new TypeError("Gameplay target is invalid");
  validateCellList(target.cells,"Target cells");if(target.cell!==null&&worldPositionForCell(target.cell)===null)throw new TypeError("Gameplay target cell is invalid");
  if(target.tier!==undefined&&!["great","good","almost","miss"].includes(target.tier))throw new TypeError("Gameplay target tier is invalid");
  // m5ix.22: a live note/punch fill is its hand colour from the active theme (setGameplayTheme), never the song.
  const appearanceColor=isDynamicNoteFillTarget(target)?(target.hand==="left"?theme.leftHandColor:target.hand==="right"?theme.rightHandColor:null):null;
  if(target.kind==="obstacle"&&target.gameplayGeometry===undefined)throw new TypeError("Obstacle targets require normalized continuous geometry");
  const continuousObstacle=target.kind==="obstacle";
  const interval=continuousObstacle?obstacleInterval(target):{startMs:target.beatCenterMs,endMs:target.beatCenterMs};
  const latest=interval.endMs+window.afterMs+tuning.spentCullMs;
  const obstacleNormalSpawnMs=continuousObstacle&&Number.isFinite(target.normalSpawnMs)?target.normalSpawnMs:null,obstacleSkyStartMs=obstacleNormalSpawnMs===null?null:Math.max(0,obstacleNormalSpawnMs-presentationConfig.skyPreludeDurationMs);
  const trajectoryStart=obstacleNormalSpawnMs!==null?(presentationConfig.skyMode==="prelude"?obstacleSkyStartMs:obstacleNormalSpawnMs):Number.isFinite(target.bounceStartMs)&&Number.isFinite(target.normalSpawnMs)&&Number.isFinite(target.skyPreludeStartMs)?(presentationConfig.skyMode==="prelude"?Number(target.skyPreludeStartMs):Number(target.normalSpawnMs)):null;
  // Early Spawn can exceed the default ten-second cull, including bombs
  // and notes without a beat mapper. Use their explicit lane entry time.
  const entryMs = frame.earlySpawnDistanceWorldUnits === undefined ? trajectoryStart
    : presentationConfig.skyMode === 'prelude' ? target.skyPreludeStartMs ?? trajectoryStart ?? target.normalSpawnMs ?? null
    : target.normalSpawnMs ?? trajectoryStart;
  if(frame.nowMs>latest||(entryMs===null?interval.startMs-frame.nowMs>tuning.futureCullMs:frame.nowMs<entryMs))return{objects:[],feedback:[]};
  const state=targetState(target,frame.nowMs,interval,window);
  const guardHand=singleGuardHand(frame,target);
  const role=guardHand??targetRole(target);
  const liveAlpha=liveTargetAlpha(frame,target,interval.startMs);
  if(continuousObstacle){
    if(!isObstacleGameplayGeometry(target.gameplayGeometry)||!isObstacleGridMask(target.cells,target.gameplayGeometry))throw new TypeError("Normalized obstacle gameplay geometry and grid mask are invalid");
    const wallGateMs=obstacleNormalSpawnMs!==null?(presentationConfig.skyMode==="prelude"?obstacleSkyStartMs:obstacleNormalSpawnMs):Math.max(0,interval.startMs-presentationConfig.normalSpawnDistanceWorldUnits/tuning.worldUnitsPerMs);
    if(state!=="hit"&&state!=="miss"&&frame.nowMs<wallGateMs)return{objects:[],feedback:[]};
    const geometry=target.gameplayGeometry;
    const obstacleScale=tuning.obstacleScaleFactor;
    const z0=timestampToWorldZ(interval.startMs,frame.nowMs,tuning.worldUnitsPerMs);
    // Reveal the wall from the lane end rather than through the video. Never
    // shift its leading face or shorten the authored contact interval.
    const tailZ=timestampToWorldZ(interval.endMs,frame.nowMs,tuning.worldUnitsPerMs);
    // During descent the front is still beyond lane entry. Cull the tail behind it, never ahead of it.
    const z1=frame.earlySpawnDistanceWorldUnits === undefined ? tailZ : Math.max(tailZ,Math.min(z0,-frame.earlySpawnDistanceWorldUnits)-.5);
    const center=(z0+z1)/2,depth=Math.abs(z1-z0);
    const pulse=target.contactPulseProgress===undefined?0:1-clamp(Number(target.contactPulseProgress),0,1);
    const wallLiftY=obstacleNormalSpawnMs!==null&&presentationConfig.skyMode==="prelude"&&state!=="hit"&&state!=="miss"?testPresentationSkyOffsetY(frame.nowMs,obstacleSkyStartMs,obstacleNormalSpawnMs,presentationConfig):0;
    // All presentations consume the same normalized top-left-grid footprint. A two-column
    // weave is centered between its authored columns (x=0 → -1, x=2 → +1), while
    // the above-grid squat retains its fractional 4.5-row height and center.
    const centerX=geometry.x+(geometry.width-1)/2-1.5;
    const centerY=2-geometry.y-(geometry.height-1)/2;
    const scaleX=(geometry.width-.06*obstacleScale)/GAMEPLAY_CELL_SIZE,scaleY=(geometry.height-.06*obstacleScale)/GAMEPLAY_CELL_SIZE;
    const wall=sceneObject(`${target.id}:wall`,"obstacle",role,target.id,{x:centerX,y:centerY+wallLiftY,z:center},{x:scaleX,y:scaleY,z:depth},null,ASSET.wall,0,liveAlpha,null,pulse,true,interval.startMs,interval.endMs,center,30,null,null,null);
    return{objects:[wall],feedback:[]};
  }
  const positions=targetPositions(frame,target,presentationConfig,reach);
  // The ">>" lane-change final note is the turn warning itself: Ghost never fades it, its icon or its orbs.
  const ghostEligible=(target.kind==="flow"||target.kind==="punch"||target.kind==="guard")&&!laneChangeFinalOf(target);
  const spawnTiming=noteSpawnTiming(target,tuning,presentationConfig),normalSpawnMs=spawnTiming.normalSpawnMs;
  const ghostAlpha=frame.ghostNotes===true&&ghostEligible?ghostNotesAlpha(frame.nowMs,Math.max(normalSpawnMs,target.bounceStartMs??normalSpawnMs),target.beatCenterMs):1;
  if(target.bounceStartMs!==undefined&&(!Number.isFinite(target.bounceStartMs)||target.bounceStartMs<0||target.bounceStartMs>target.beatCenterMs))throw new TypeError("Gameplay target bounce start is invalid");
  if(target.normalSpawnMs!==undefined&&(!Number.isFinite(target.normalSpawnMs)||target.normalSpawnMs<0||target.normalSpawnMs>target.beatCenterMs))throw new TypeError("Gameplay target normal spawn is invalid");
  if(target.skyPreludeStartMs!==undefined&&(!Number.isFinite(target.skyPreludeStartMs)||target.skyPreludeStartMs<0||target.skyPreludeStartMs>Number(target.normalSpawnMs)))throw new TypeError("Gameplay target sky prelude start is invalid");
  // 0.0.55 W3: the icon's rendered position (base + bounce/sky Y offset + state Z) comes from the
  // shared `iconRenderPosition` helper — the same helper `colliderOverlayObjects` anchors at, so
  // icon and overlays are guaranteed to agree (behavior-identical to the pre-refactor inline math).
  const iconAnchor=iconRenderPosition(frame,target,tuning,presentationConfig,reach,positions,spawnTiming,state);
  const hardGateMs=spawnTiming.spawnMs;
  if(state!=="hit"&&state!=="miss"&&frame.nowMs<hardGateMs)return{objects:[],feedback:[]};
  const totalOffset=iconAnchor.y-(positions[0]?.y??0),iconPositions=totalOffset===0?positions:positions.map((position)=>({x:position.x,y:position.y+totalOffset}));
  const resolved=state==="hit"||state==="miss",missCommit=ownEnumerableDataAdmission(target,"missCommitMs"),missCommitMs=missCommit.admitted?missCommit.value:undefined,feedbackProgress=ownEnumerableDataAdmission(target,"feedbackProgress"),feedbackProgressValue=feedbackProgress.admitted?feedbackProgress.value:undefined;
  if(state==="hit"&&(!feedbackProgress.admitted||!Number.isFinite(feedbackProgressValue)||Number(feedbackProgressValue)<0||Number(feedbackProgressValue)>1))throw new TypeError("Hit target feedback progress is required as one exact own enumerable finite data value");
  if(state==="miss"&&(!missCommit.admitted||!Number.isFinite(missCommitMs)||Number(missCommitMs)<0||Number(missCommitMs)>frame.nowMs||feedbackProgress.present))throw new TypeError("Miss target requires an exact committed timestamp as one own enumerable data property and no feedback progress");
  if(state!=="miss"&&missCommit.present)throw new TypeError("Miss committed timestamp is forbidden on non-miss targets");
  if(state!=="hit"&&state!=="miss"&&feedbackProgress.present)throw new TypeError("Feedback progress is forbidden on non-hit targets");
  const elapsedMs=state==="miss"?frame.nowMs-Number(missCommitMs):state==="hit"?Number(feedbackProgressValue)*tuning.feedbackDurationMs:0;
  const z=iconAnchor.z;
  const removal=state==="hit"?Object.freeze({elapsedMs,durationMs:REMOVAL_MS,progress:clamp(elapsedMs/REMOVAL_MS,0,1)}):null;
  const targetVisible=state==="hit"?elapsedMs<REMOVAL_MS:state==="miss"?elapsedMs<MISS_EXPIRY_MS:true;
  const removalScale=removal?0.92*(1-removal.progress):1;
  const assetId=assetForTarget(target);
  const laneChange=laneChangeFinalOf(target);
  const rotation=laneChange&&!laneChangeJab(target)?(laneChange.turn==="left"?Math.PI:0):target.direction?directionRotation(target.direction):0;
  const pairKey=target.kind==="guard"&&!guardHand?target.id:null;
  const nearContact=state==="miss"&&(target.tier==="good"||target.tier==="almost");
  const iconAppearanceColor=state==="miss"&&!nearContact?MISS_COLOR:appearanceColor;
  // 0.0.55 W2 follow-up: `frame.aftermath` now contains the hit target from commit time
  // (the W2 aftermath-persistence fix), so gating the handoff on mere membership would hide
  // the icon at commit instead of after the 80 ms removal window. Gate the hit-state handoff
  // on removal completion so the icon stays visible through its removal fade, then hands off
  // to the aftermath pieces. Miss has no removal — hand off immediately on membership.
  const aftermathHandoff=aftermathTargetIds.has(target.id)&&(state==="miss"||(state==="hit"&&removal!==null&&removal.progress>=1));
  const icons=aftermathHandoff||ghostAlpha===0?[]:targetVisible?iconPositions.map((p,index)=>{const kindScale=(target.kind==="bomb"||target.family==="bomb"?tuning.bombScaleFactor:tuning.noteScaleFactor)*removalScale;const iconRole=pairKey!==null?(index===0?"left":"right"):role;return sceneObject(`${target.id}:${index}`,"icon",iconRole,target.id,{x:p.x,y:p.y,z},{x:kindScale,y:kindScale,z:kindScale},null,assetId,rotation,liveAlpha*ghostAlpha*(state==="hit"?Math.max(0,1-(removal?.progress??1)):1),state,null,Boolean(removal)||liveAlpha<1,null,null,z,10,pairKey,pairKey===null?null:index,removal,null,iconAppearanceColor);}):[];
  /** @type {AeroGameplaySceneObject[]} */ const feedbackObjects=[];
  // a21gi: three shrinking follow-through orbs beside a lane-change final note, on the turn side.
  if(laneChange&&icons.length)icons.push(...laneChangeOrbObjects(target,icons[0],laneChange,role,iconAppearanceColor,frame.lanePitch));
  if(resolved&&target.kind!=="obstacle"&&target.kind!=="bomb"&&positions.length&&elapsedMs<tuning.feedbackDurationMs){
    const hit=state==="hit";
    const tier=hit?normalizeHitTier(target.tier):target.tier==="almost"?"almost":nearContact?"good":"miss";
    const tierText=tier==="great"?"Great":tier==="good"?"Good":tier==="almost"?"Almost":"Miss";
    const tierColor=tier==="great"?"#ffffff":tier==="good"?"#6ec6ff":tier==="almost"?"#facc15":"#e5484d";
    const tierHeight=tier==="great"?GREAT_HEIGHT_CSS_PX:tier==="good"||tier==="almost"?GOOD_HEIGHT_CSS_PX:MISS_HEIGHT_CSS_PX;
    const tierAnimation=tier==="miss"?"shake":"bounce";
    const alpha=elapsedMs<=FEEDBACK_HOLD_MS?1:clamp(1-(elapsedMs-FEEDBACK_HOLD_MS)/FEEDBACK_FADE_MS,0,1),motion=feedbackMotion(tierAnimation,elapsedMs,tuning.feedbackDurationMs);
    const visual=Object.freeze({text:/** @type {"Great"|"Good"|"Almost"|"Miss"} */(tierText),holdMs:FEEDBACK_HOLD_MS,fadeMs:FEEDBACK_FADE_MS,totalMs:tuning.feedbackDurationMs,elapsedMs,alpha,faceColor:tierColor,separationColor:"#171a22",depthBias:nearContact?.5:.01,apparentHeightCssPx:tierHeight,offsetX:motion.x,offsetY:motion.y,scale:motion.scale,animation:/** @type {"bounce"|"shake"} */(tierAnimation)});
    // In XR the contact plane is within arm's reach. Put words farther down
    // the lane, outside its edges, using the note's column even on crossovers.
    const join=frame.xrTrackJoin;
    if(join?.depthWU){
      const side=Math.sign(positions[0].x+positions[positions.length-1].x);
      if(side){
        const width=join.joinWidth,z=join.nearZ-4*width;
        // Drop the XR anchor by 20 cm on the 2.52 m track; motion stays relative to it.
        // A knee word sits low at its knee's row, below the head-height Score/Combo panel that
        // would otherwise cover it (the panel draws without depth test).
        const kneeY=target.kind==="knee"?positions[0].y+KNEE_XR_WORD_LIFT:null;
        const position={x:side*.78*width,y:kneeY??(frame.gameplayLaneFrame?.pivot.y??0)+(1.24-.2/2.52)*width,z};
        const splitVisual=Object.freeze({...visual,apparentHeightCssPx:tierHeight*.5,faceColor:tier==='great'?'#ffd166':tierColor});
        feedbackObjects.push(sceneObject(`${target.id}:feedback:0`,"feedback",role,target.id,position,{x:1,y:1,z:1},null,null,0,alpha,state,false,true,null,null,z,40,null,null,removal,splitVisual));
      }
      return{objects:icons,feedback:feedbackObjects};
    }
    const crossingAnchor=hit||nearContact;
    const crossingPositions=crossingAnchor?(target.kind==="guard"?[{x:(positions[0].x+positions[positions.length-1].x)/2,y:positions[0].y}]:positions.slice(0,1)):[{x:target.hand==="right"?1.5:-1.5,y:1.5}];
    for(const [index,p] of crossingPositions.entries())feedbackObjects.push(sceneObject(`${target.id}:feedback:${index}`,"feedback",role,target.id,{x:p.x,y:p.y,z:crossingAnchor?0:1.5},{x:1,y:1,z:1},null,null,0,alpha,state,false,true,null,null,crossingAnchor?0:1.5,40,null,null,removal,visual));
  }
  return{objects:icons,feedback:feedbackObjects};
}

/** Build bounded renderer-only guidance across the whole visible window from caller-owned mapped beat times or stable actionable group identity. @param {AeroGameplayFrame} frame @param {readonly AeroRenderableTarget[]} targets @param {{beforeMs:number,afterMs:number}} window @param {"off"|"song_beat_grid"|"target_arrivals"} mode @param {typeof defaultTestPresentationConfig} config @param {AeroRendererTuning} tuning */
function buildGuidanceBands(frame,targets,window,mode,config,tuning,trackWidth=TRACK_WIDTH_WU){
  const supplied=frame.guidanceBeatTimestampsMs;
  if(supplied!==undefined&&(!Array.isArray(supplied)||supplied.length>MAX_GUIDANCE_BEAT_TIMESTAMPS||supplied.some((value)=>!Number.isFinite(value)||value<0||value>86_400_000)))throw new TypeError("Guidance beat timestamps are invalid");
  if(mode!=="song_beat_grid"&&supplied?.length)throw new TypeError("Guidance beat timestamps require song beat-grid mode");
  /** @type {{identity:string,beatCenterMs:number,members:AeroRenderableTarget[]|null}[]} */ const groups=[];
  const byIdentity=new Map();
  for(const target of targets){
    if(!Object.hasOwn(target,"arrivalGroupIdentity"))continue;
    if(!isGuidanceEligible(target))throw new TypeError("Hazard and checkpoint targets cannot carry arrival group identity");
    const identity=target.arrivalGroupIdentity;
    if(typeof identity!=="string"||identity.length<1||identity.length>128)throw new TypeError("Arrival group identity is invalid");
    const existing=byIdentity.get(identity);if(existing&&existing.beatCenterMs!==target.beatCenterMs)throw new TypeError("Arrival group identity conflicts");
    if(existing)existing.members?.push(target);else byIdentity.set(identity,{identity,beatCenterMs:target.beatCenterMs,members:mode==="target_arrivals"?[target]:null});
  }
  groups.push(...byIdentity.values());
  if(mode==="off")return Object.freeze({objects:Object.freeze([]),culledCount:0});
  // Song rows use only mapped beats on the actual track, including its near extension.
  // Target-arrivals retains its existing lead/cadence and synthetic continuation behavior.
  const extension=frame.xrTrackJoin?.nearZ??frame.trackExtensionWorldUnits??4;
  const minMs=mode==="song_beat_grid"?frame.nowMs-extension/tuning.worldUnitsPerMs:frame.nowMs;
  const leadMs=config.normalSpawnDistanceWorldUnits/tuning.worldUnitsPerMs;
  const farZ=extension-trackDepth(frame);
  const maxMs=mode==="song_beat_grid"?frame.nowMs-farZ/tuning.worldUnitsPerMs:frame.nowMs+leadMs;
  const cadenceMs=mode==="song_beat_grid"?0:leadMs/8;
  let anchors,cap;
  if(mode==="song_beat_grid"){
    const values=supplied??[];if(new Set(values).size!==values.length||values.some((value,index)=>index>0&&value<=values[index-1]))throw new TypeError("Guidance beat timestamps must be unique and strictly increasing");
    anchors=values.filter((value)=>value>=minMs&&value<=maxMs).sort((left,right)=>right-left);cap=MAX_SONG_GUIDANCE_BANDS;
  }else{
    anchors=groups.filter((group)=>group.beatCenterMs>=frame.nowMs&&group.beatCenterMs<=maxMs&&group.members?.some((target)=>target.judgement!=="hit"&&target.judgement!=="miss")).sort((a,b)=>a.beatCenterMs-b.beatCenterMs||a.identity.localeCompare(b.identity)).map((group)=>group.beatCenterMs);
    anchors=[...new Set(anchors)].sort((left,right)=>right-left);cap=MAX_TARGET_ARRIVAL_BANDS;
  }
  /** @type {{z:number,alpha:number,continuation:boolean}[]} */ const entries=anchors.slice(0,cap).map((timestamp)=>({z:timestampToWorldZ(timestamp,frame.nowMs,tuning.worldUnitsPerMs),alpha:.32,continuation:false}));
  let culled=Math.max(0,anchors.length-entries.length);
  const lastFutureAnchor=anchors.reduce((max,value)=>value>=frame.nowMs?Math.max(max,value):max,-Infinity);
  for(let timestamp=(Number.isFinite(lastFutureAnchor)?lastFutureAnchor:frame.nowMs)+cadenceMs;mode!=="song_beat_grid"&&timestamp<=maxMs;timestamp+=cadenceMs){
    if(entries.length<MAX_GUIDANCE_CONTINUATION_BANDS)entries.push({z:timestampToWorldZ(timestamp,frame.nowMs,tuning.worldUnitsPerMs),alpha:.16,continuation:true});
    else{culled+=1;break;}
  }
  // Clip target continuations to the same XR substrate as the song grid.
  const nearLimit=frame.xrTrackJoin?.nearZ??Infinity,kept=entries.filter((entry)=>entry.z<=nearLimit&&(!frame.xrTrackJoin||entry.z>=farZ));culled+=entries.length-kept.length;
  return Object.freeze({objects:Object.freeze(kept.map((entry,index)=>guidanceBand(frame,index,entry.z,entry.alpha,trackWidth))),culledCount:culled});
}
/** @param {AeroRenderableTarget} target */
function isGuidanceEligible(target){return isDynamicNoteFillTarget(target)||target.kind==="guard"&&target.family==="guard";}
/** One reduced-alpha or full-extent band. Continuation alpha is exactly half the arrival alpha (.32 → .16). @param {AeroGameplayFrame} frame @param {number} index @param {number} z @param {number} alpha Boxing uses Flow's grid: each band spans the glass's outer cyan rails (±2 model units × the track's sideways stretch in VR). @param {number} [trackWidth] */
function guidanceBand(frame,index,z,alpha,trackWidth=TRACK_WIDTH_WU){const span=frame.xrTrackJoin||frame.flatLane?4*trackWidth/TRACK_WIDTH_WU:4,left=-span/2,right=span/2;return sceneObject(`guidance-band-${index}`,"guidance_band","neutral",null,new Vector3((left+right)/2,groundMarkY(frame,.018,.009),z),new Vector3(right-left,.018,.055),null,null,0,alpha,null,0,true,null,null,z,19,null,null,null,null,"#d9f5ff");}
/**
 * 0.0.55 W3: the note icon's ACTUAL rendered world position — base grid position (X/Y) plus the
 * vertical bounce + sky-prelude offset, and the state-dependent Z (miss: continues +Z at
 * `CANONICAL_WORLD_UNITS_PER_MS` from the beat-center crossing; hit: pinned at the Z=0 crossing;
 * pending/active: timestamp→Z travel). This is the single source of truth for icon placement
 * (`targetObjects`) so the debug collider overlays (`colliderOverlayObjects`) can anchor at the
 * EXACT position the glyph renders — guaranteeing the tolerance cone, target point, and collider
 * square ride the note through bounce, sky prelude, hit, and miss instead of lagging at the base.
 * @param {AeroGameplayFrame} frame @param {AeroRenderableTarget} target @param {AeroRendererTuning} tuning @param {typeof defaultTestPresentationConfig} presentationConfig @param {AeroFrameRowReach} reach
 * @returns {AeroWorldPosition}
 */
export function iconRenderPosition(frame,target,tuning,presentationConfig,reach,positions=targetPositions(frame,target,presentationConfig,reach),spawnTiming=noteSpawnTiming(target,tuning,presentationConfig),knownState=undefined){
  const base=positions[0]??Object.freeze({x:0,y:0});
  const isBomb=target.kind==="bomb",bounceEligible=!isBomb&&isBeatBounceSemanticTarget(target),hasTrajectory=target.bounceStartMs!==undefined&&target.normalSpawnMs!==undefined&&target.skyPreludeStartMs!==undefined;
  const {normalSpawnMs,skyStartMs}=spawnTiming;
  const state=knownState??targetState(target,frame.nowMs,target.kind==="obstacle"?obstacleInterval(target):{startMs:target.beatCenterMs,endMs:target.beatCenterMs},timingWindow(frame));
  const effectiveBounceStart=Math.max(normalSpawnMs,target.bounceStartMs??normalSpawnMs);
  const bounceOffset=bounceEligible&&hasTrajectory&&state!=="hit"&&state!=="miss"?testPresentationBounceOffsetY(frame.nowMs,effectiveBounceStart,target.beatCenterMs,presentationConfig):0;
  const skyOffset=(bounceEligible&&hasTrajectory||isBomb)&&state!=="hit"&&state!=="miss"?testPresentationSkyOffsetY(frame.nowMs,skyStartMs,normalSpawnMs,presentationConfig):0;
  const totalOffset=bounceOffset+skyOffset;
  const movingZ=timestampToWorldZ(target.beatCenterMs,frame.nowMs,tuning.worldUnitsPerMs);
  const z=state==="miss"?(frame.nowMs-target.beatCenterMs)*CANONICAL_WORLD_UNITS_PER_MS:state==="hit"?0:movingZ;
  return Object.freeze({x:base.x,y:base.y+totalOffset,z});
}
/** Deterministic caller-time feedback motion; no engine delta or random state participates. @param {"bounce"|"shake"} animation @param {number} elapsedMs @param {number} durationMs */
function feedbackMotion(animation,elapsedMs,durationMs){
  const progress=clamp(elapsedMs/Math.max(1,durationMs),0,1);
  if(animation==="shake")return Object.freeze({x:Math.sin(progress*Math.PI*2*SHAKE_CYCLES)*SHAKE_AMPLITUDE*(1-progress),y:0,scale:1.08});
  const bounce=Math.sin(progress*Math.PI);
  return Object.freeze({x:0,y:bounce*BOUNCE_AMPLITUDE,scale:1+bounce*BOUNCE_AMPLITUDE});
}
/** @param {AeroRenderableTarget} target */
function isDynamicNoteFillTarget(target){return target.kind==="flow"&&target.family==="flow"||target.kind==="punch"&&["straight","hook","uppercut"].includes(target.family);}
/** @param {AeroRenderableTarget} target */
function isBeatBounceSemanticTarget(target){return isDynamicNoteFillTarget(target)||target.kind==="guard"&&target.family==="guard";}
/** @param {AeroRenderableTarget} target */
function assetForTarget(target){if(laneChangeFinalOf(target)&&!laneChangeJab(target))return ASSET.laneChangeArrow;if(target.kind==="guard")return ASSET.guard;if(target.kind==="bomb"||target.family==="bomb")return ASSET.bomb;return target.direction?ASSET.arrow:ASSET.circle;}
/** @param {AeroGameplayFrame} frame @param {AeroRenderableTarget} target @param {typeof defaultTestPresentationConfig} config @param {AeroFrameRowReach} reach */
function targetPositions(frame,target,config,reach){
  const positions=projectTargetPositions(frame,target,config,reach);
  const hand=singleGuardHand(frame,target);
  return hand?[positions[hand==="left"?0:1]]:positions;
}
/** @param {AeroGameplayFrame} frame @param {AeroRenderableTarget} target */
function singleGuardHand(frame,target){
  return target.kind==="guard"&&(target.presentation??frame.presentation)!=="flow"&&(target.hand==="left"||target.hand==="right")?target.hand:null;
}
/** @param {AeroGameplayFrame} frame @param {AeroRenderableTarget} target @param {typeof defaultTestPresentationConfig} config @param {AeroFrameRowReach} reach */
function projectTargetPositions(frame,target,config,reach){
  // Early Spawn draws the next mode's notes before a Mixed cut; they keep their own mode's layout.
  if(target.presentation!==undefined&&target.presentation!==frame.presentation){if(!isPresentation(target.presentation))throw new TypeError("Gameplay target presentation is invalid");frame={...frame,presentation:target.presentation};}
  // The caller resolves shoulder-relative height every frame, including already-visible IDs.
  // Preserve the authored X and add bounce/sky only after this final base Y is selected.
  const targetY=frame.presentation==="boxing_collider"&&["punch","guard"].includes(target.kind)&&target.heightWorldY!==undefined?target.heightWorldY:null;
  if(frame.presentation==="boxing_lanes"||frame.presentation==="boxing_collider"){
    const lanes=boxingLanes(config);
    if(target.family==="squat")return lanes.map(lane=>({x:lane.x,y:lane.y}));
    // Guards carry the authored pair of target cells. Honor its spacing in both
    // Boxing presentations rather than replacing it with fixed lane centers.
    if(target.kind==="guard"){
      if(target.cells.length<2)return lanes.map(lane=>({x:lane.x,y:lane.y}));
      const cells=target.cells.slice(0,2);
      const pair=cells.map(worldPositionForCell);
      if(!pair[0]||!pair[1]||pair[0].y!==pair[1].y||pair[0].x===pair[1].x)throw new TypeError("Guard cells must be a same-height left/right pair");
      // The authored cells are [left-hand, right-hand]; preserve their order.
      // Sorting by screen X would paint the opposite hand on each shield.
      return pair.map((position)=>({x:position.x,y:targetY??(frame.presentation==="boxing_collider"?presentationRowY(reach,gridRowFromWorldY(position.y)):lanes[0].y)}));
    }
    // Boxing collider: cell-anchored targets render at their reach-row Y; lane-anchored targets use lanes.
    // 0.0.54 P2 fix: real assembly punch targets carry `cell` set + `cells: []` (session-render-
    // projection line 204), so the effective cell list must fall back to `cell` — mapping
    // `target.cells` alone yielded zero positions (no punch icon) for the real punch shape.
    if(frame.presentation==="boxing_collider"&&(target.cells.length>0||target.cell!==null)){
      const effectiveCells=target.cells.length>0?target.cells:[target.cell];
      const applyReach=(position)=>({x:position.x,y:targetY??presentationRowY(reach,gridRowFromWorldY(position.y))});
      return cellPositions(effectiveCells,applyReach);
    }
    const lane=lanes.find(entry=>entry.lane===(target.lane??target.hand));return lane?[{x:lane.x,y:targetY??lane.y}]:[];
  }
  const applyReach=(position)=>frame.presentation==="boxing_collider"?{x:position.x,y:presentationRowY(reach,gridRowFromWorldY(position.y))}:flowCellPosition(frame,position);
  if(target.kind==="guard"){
    const cells=target.cells.length>=2?target.cells.slice(0,2):[5,6];const pair=cells.map(worldPositionForCell);
    if(!pair[0]||!pair[1]||pair[0].y!==pair[1].y||pair[0].x===pair[1].x)throw new TypeError("Guard cells must be a same-height left/right pair");
    // Keep authored hand order in non-Boxing views too; pair indices are roles.
    return /** @type {{x:number,y:number}[]} */(pair.map(applyReach));
  }
  const cells=target.cells.length?target.cells:target.cell===null?[]:[target.cell];
  return cellPositions(cells,applyReach);
}
/** Placed cells only, in order. @param {readonly (number|null)[]} cells @param {(position:{x:number,y:number})=>{x:number,y:number}} place */
function cellPositions(cells,place){const out=[];for(const cell of cells){const position=worldPositionForCell(/** @type {number} */(cell));if(position)out.push(place(position));}return out;}
/** @param {AeroRenderableTarget} target */
function targetRole(target){return target.kind==="guard"?"guard":target.kind==="obstacle"||target.kind==="bomb"?"obstacle":target.kind==="safe"?"safe":target.hand==="left"?"left":target.hand==="right"?"right":"neutral";}
/** @param {AeroRenderableTarget} target @param {number} nowMs @param {{startMs:number,endMs:number}} interval @param {{beforeMs:number,afterMs:number}} window @returns {AeroSceneTargetState} */
function targetState(target,nowMs,interval,window){if(target.judgement==="hit")return"hit";if(target.judgement==="miss")return"miss";if(nowMs>interval.endMs+window.afterMs)return"spent";if(nowMs>=interval.startMs-window.beforeMs&&nowMs<=interval.endMs+window.afterMs)return"active";return"pending";}
/** Resolve the 0.0.94 scoring tier for a hit target. @param {"great"|"good"|"almost"|"miss"|undefined} tier */
function normalizeHitTier(tier){return tier==="good"||tier==="almost"?"good":"great";}
/** @param {AeroRenderableTarget} target */
function obstacleInterval(target){const startMs=Number(target.intervalStartMs??target.beatCenterMs),endMs=Number(target.intervalEndMs??target.endMs??startMs);if(target.intervalEndMs!==undefined&&target.endMs!==undefined&&target.intervalEndMs!==target.endMs)throw new TypeError("Flow obstacle end bounds conflict");if(!Number.isFinite(startMs)||!Number.isFinite(endMs)||startMs<0||endMs<=startMs||endMs>86_400_000)throw new TypeError("Flow obstacle interval is invalid");return Object.freeze({startMs,endMs});}
/** Exact plain DTO records, including frozen records returned by the gameplay helper. */
function isKneeHandRecord(value,keys){
  if(!value||typeof value!=="object"||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))return false;
  const ownKeys=Reflect.ownKeys(value);
  return ownKeys.length===keys.length&&keys.every(key=>{const descriptor=Object.getOwnPropertyDescriptor(value,key);return descriptor&&"value" in descriptor&&descriptor.enumerable;});
}
/** @param {unknown} point @returns {point is AeroKneeHandPoint} */
function isKneeHandPoint(point){return point!==null&&typeof point==="object"&&"x" in point&&"y" in point&&isKneeHandRecord(point,["x","y"])&&typeof point.x==="number"&&typeof point.y==="number"&&Number.isFinite(point.x)&&Number.isFinite(point.y);}
/** @param {number} value */
function isKneeHandProgress(value){return Number.isFinite(value)&&value>=0&&value<=1;}
/** Validate supplied views only; never derive gesture progress, phase or time. @param {AeroGameplayFrame} frame */
function normalizeKneeHandSequences(frame){
  const sequences=frame.kneeHandSequences;
  if(sequences===undefined)return [];
  if(!Array.isArray(sequences)||sequences.length>16)throw new TypeError("Knee hand sequences must be an array of at most 16 events");
  const ids=new Set();
  for(const sequence of sequences){
    const keys=["eventId","beatCenterMs","endpointSide","phases","trails","view",...["normalSpawnMs","skyPreludeStartMs","ghostStartMs"].filter(key=>sequence!==null&&typeof sequence==="object"&&Object.hasOwn(sequence,key))];
    if(!isKneeHandRecord(sequence,keys)||typeof sequence.eventId!=="string"||sequence.eventId.length<1||sequence.eventId.length>128||ids.has(sequence.eventId)||!Number.isFinite(sequence.beatCenterMs)||sequence.beatCenterMs<0)throw new TypeError("Knee hand sequence event or authored contact time is invalid or duplicated");
    const phaseKeys=/** @type {const} */(["prepareStartMs","holdStartMs","descentStartMs","contactMs","recoveryEndMs"]),phases=sequence.phases;
    if(!isKneeHandRecord(phases,phaseKeys)||phaseKeys.some((key,i)=>!Number.isFinite(phases[key])||phases[key]<0||(i>0&&phases[key]<=phases[phaseKeys[i-1]]))||phases.contactMs!==sequence.beatCenterMs||!["left","right"].includes(sequence.endpointSide))throw new TypeError("Knee hand authored phases or endpoint side is invalid");
    if(Object.hasOwn(sequence,"normalSpawnMs")&&(!Number.isFinite(sequence.normalSpawnMs)||Number(sequence.normalSpawnMs)<0||Number(sequence.normalSpawnMs)>sequence.beatCenterMs))throw new TypeError("Knee hand sequence normal spawn is invalid");
    if(Object.hasOwn(sequence,"skyPreludeStartMs")&&(!Number.isFinite(sequence.skyPreludeStartMs)||Number(sequence.skyPreludeStartMs)<0||!Number.isFinite(sequence.normalSpawnMs)||Number(sequence.skyPreludeStartMs)>Number(sequence.normalSpawnMs)))throw new TypeError("Knee hand sequence sky prelude is invalid");
    if(Object.hasOwn(sequence,"ghostStartMs")&&(!Number.isFinite(sequence.ghostStartMs)||Number(sequence.ghostStartMs)<0||Number(sequence.ghostStartMs)>sequence.beatCenterMs))throw new TypeError("Knee hand sequence ghost start is invalid");
    ids.add(sequence.eventId);
    const view=sequence.view;
    if(!isKneeHandRecord(view,["cuePhase","sequencePhase","active","expectedProgress","contactTimeMs","hands"])||typeof view.active!=="boolean"||!isKneeHandProgress(view.expectedProgress)||!(view.contactTimeMs===null||(Number.isFinite(view.contactTimeMs)&&view.contactTimeMs>=phases.descentStartMs&&view.contactTimeMs<phases.recoveryEndMs))||!["inactive","prepare","hold","descent","recovery","complete"].includes(view.cuePhase)||!["prepare","hold","wait","descent","recovery","complete","failed","cancelled"].includes(view.sequencePhase))throw new TypeError("Knee hand sequence view is invalid");
    const hands=view.hands&&typeof view.hands==="object"?Reflect.ownKeys(view.hands):[];
    if(hands.length<1||hands.length>2||hands.some(hand=>hand!=="left"&&hand!=="right")||!isKneeHandRecord(view.hands,hands)||!isKneeHandRecord(sequence.trails,hands))throw new TypeError("Knee hand sequence requires one or two matching hands");
    for(const hand of hands){
      const points=sequence.trails[hand],handView=view.hands[hand];
      if(!Array.isArray(points)||points.length<2||points.length>64)throw new TypeError("Knee hand trail requires 2 to 64 points");
      // Iterate every index so sparse trails fail rather than skipping missing points.
      for(let i=0;i<points.length;i++){
        if(!isKneeHandPoint(points[i]))throw new TypeError("Knee hand trail point is invalid");
        const point=kneeHandPresentationPoint(points[i]);
        if(i>0){const previous=kneeHandPresentationPoint(points[i-1]),length=Math.hypot(point.x-previous.x,point.y-previous.y);if(!Number.isFinite(length)||length<=0)throw new TypeError("Knee hand trail segment is invalid");}
      }
      if(!isKneeHandRecord(handView,["cuePosition","actualPosition","actualProgress"])||!isKneeHandPoint(handView.cuePosition)||!(handView.actualPosition===null||isKneeHandPoint(handView.actualPosition))||!(handView.actualProgress===null||isKneeHandProgress(handView.actualProgress))||(handView.actualPosition===null)!==(handView.actualProgress===null))throw new TypeError("Knee hand cue or actual progress is invalid");
      kneeHandPresentationPoint(handView.cuePosition);
      if(handView.actualPosition!==null)kneeHandPresentationPoint(handView.actualPosition);
    }
  }
  return sequences;
}
/** The helper already supplies judge-space XY; do not normalize or interpolate it again. @param {AeroKneeHandPoint} point */
function kneeHandPresentationPoint(point){
  const position={...judgeToPresentationPoint(point),z:0};
  if(!Object.values(position).every(Number.isFinite))throw new TypeError("Knee hand presentation point is nonfinite");
  return position;
}
/** How long before its arrival a note first shows (sky prelude included), from the same spawn gate the scene uses.
 * @param {Pick<AeroRenderableTarget,"beatCenterMs"|"normalSpawnMs"|"skyPreludeStartMs">} target @param {AeroRendererTuning} tuning @param {typeof defaultTestPresentationConfig} config */
export function noteSpawnLeadMs(target,tuning,config){return target.beatCenterMs-noteSpawnTiming(target,tuning,config).spawnMs;}
/** Ordinary notes and knee actors share one caller-time spawn gate. No phase/progress-derived clock.
 * @param {Pick<AeroRenderableTarget,"beatCenterMs"|"normalSpawnMs"|"skyPreludeStartMs">} target @param {AeroRendererTuning} tuning @param {typeof defaultTestPresentationConfig} config */
function noteSpawnTiming(target,tuning,config){
  const normalSpawnMs=target.normalSpawnMs??Math.max(0,target.beatCenterMs-config.normalSpawnDistanceWorldUnits/tuning.worldUnitsPerMs);
  const skyStartMs=target.skyPreludeStartMs??Math.max(0,normalSpawnMs-config.skyPreludeDurationMs);
  return {normalSpawnMs,skyStartMs,spawnMs:config.skyMode==="prelude"?skyStartMs:normalSpawnMs};
}
/** Eased guide-dot progress along each hand's trail: still at the ring start until the
 * slam window opens, then lingering high and slamming onto the knee exactly at contactMs.
 * The window opens at max(contactMs-guideStartMs, descentStartMs), so the dots never
 * leave before the judge lets the hands leave (no lure into early departure).
 * @param {Pick<AeroKneeHandPhases,"descentStartMs"|"contactMs">} phases @param {number} nowMs
 * @param {Readonly<{guideStartMs?:number,guideCurve?:number}>|null} [look] */
export function kneeGuideProgress(phases,nowMs,look){
  const guideStartMs=look?.guideStartMs??defaultKneePresentation.guideStartMs,guideCurve=look?.guideCurve??defaultKneePresentation.guideCurve;
  const fromMs=Math.max(phases.contactMs-guideStartMs,phases.descentStartMs),spanMs=phases.contactMs-fromMs;
  if(spanMs<=0)return nowMs>=phases.contactMs?1:0;
  return Math.pow(clamp((nowMs-fromMs)/spanMs,0,1),guideCurve);
}
/** Arc-length point on a judge-space trail (the judge's own sampling). @param {readonly AeroKneeHandPoint[]} trail @param {number} progress @returns {AeroKneeHandPoint} */
function kneeTrailPoint(trail,progress){
  const lengths=trail.slice(1).map((p,i)=>Math.hypot(p.x-trail[i].x,p.y-trail[i].y));
  let remaining=clamp(progress,0,1)*lengths.reduce((a,b)=>a+b,0);
  for(let i=0;i<lengths.length;i++){
    if(remaining<=lengths[i]){const t=remaining/lengths[i],a=trail[i],b=trail[i+1];return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};}
    remaining-=lengths[i];
  }
  return {...trail[trail.length-1]};
}
/** @param {AeroGameplayFrame} frame @param {readonly AeroKneeHandSequence[]} sequences @param {AeroRendererTuning} tuning @param {typeof defaultTestPresentationConfig} config @returns {AeroGameplaySceneObject[]} */
function kneeHandSequenceObjects(frame,sequences,tuning,config){
  const objects=[],now=frame.nowMs,look=frame.kneePresentation??defaultKneePresentation;
  const noteScale=tuning.noteScaleFactor*look.sizeScale,unitsPerMs=tuning.worldUnitsPerMs*look.speedScale;
  for(const sequence of sequences){
    const {eventId,view,beatCenterMs,phases,endpointSide,trails}=sequence;
    const {normalSpawnMs,skyStartMs}=noteSpawnTiming(sequence,tuning,config);
    // Rings, guide dots and knee target APPEAR together (one fly-in, timed off the rings'
    // arrival), but keep their own beats: the rings reach the athlete at holdStart and wait,
    // the knee target keeps flying and reaches the athlete at contact. Their spacing on the
    // lane is the knee strike's ring lead (contact - holdStart), so the editor's values hold.
    const leadMs=beatCenterMs-normalSpawnMs,skyMs=normalSpawnMs-skyStartMs;
    const joinMs=phases.holdStartMs-leadMs,startMs=joinMs-skyMs;
    const sky=testPresentationSkyOffsetY(now,startMs,joinMs,config);
    if(now<(config.skyMode==="prelude"?startMs:joinMs))continue;
    const liftY=sky===0?0:sky*(look.flyInHeightWorldUnits===null?1:look.flyInHeightWorldUnits/config.skyPreludeHeightWorldUnits);
    // A failed grab is a miss, not permission to remove an approaching cue. It
    // keeps coming, grays once judged, and passes the athlete like a missed note.
    // Radio live entry: preview knees, and knees preparing by the live boundary (gameplay's
    // exclusion rule), draw translucent and can never show as a miss.
    const liveAlpha=liveTargetAlpha(frame,{kind:"knee"},phases.prepareStartMs);
    const contact=view.contactTimeMs!==null&&now>=view.contactTimeMs?view.contactTimeMs:null;
    if(view.sequencePhase==="cancelled"||now>=phases.recoveryEndMs||(contact!==null&&now>=contact+KNEE_BONK_MS))continue;
    const missed=liveAlpha===1&&(contact===null&&frame.targets.some(target=>target.kind==="knee"&&target.id===eventId&&target.judgement==="miss")||contact===null&&now>beatCenterMs+timingWindow(frame).afterMs);
    const hitProgress=contact===null?0:Math.min(1,(now-contact)/KNEE_BONK_MS),motion=frame.reducedMotion?0:hitProgress;
    const fade=contact===null?1:Math.min(1,(1-hitProgress)*3);
    const passingZ=Math.max(0,timestampToWorldZ(beatCenterMs,now,unitsPerMs));
    const alpha=liveAlpha*fade*(frame.ghostNotes===true?ghostNotesAlpha(now,Math.min(phases.holdStartMs,Math.max(joinMs,sequence.ghostStartMs??joinMs)),phases.holdStartMs):1);
    if(alpha===0)continue;
    // All three wait at the athlete through the ready gap and the slam, then pass together on a miss.
    const ringZ=contact===null?timestampToWorldZ(phases.holdStartMs,Math.min(now,phases.holdStartMs),unitsPerMs)+passingZ:0;
    const kneeZ=contact===null?timestampToWorldZ(beatCenterMs,now,unitsPerMs):0;
    // A real hit lands the dots on the knee; they ride its bonk and fade with it.
    const guide=contact===null?kneeGuideProgress(phases,now,look):1;
    const bonk=frame.reducedMotion?0:Math.sin(Math.PI*Math.min(1,motion*4)),bonkY=.16*bonk-motion*motion*.45;
    for(const hand of /** @type {const} */(["left","right"])){
      const handView=view.hands[hand],trail=trails[hand];if(!handView||!trail)continue;
      const id=`knee-hand-${eventId}-${hand}`;
      // Before the catch the ring waits at its trail start; it never chases the hand
      // or slides down the clock cue. Once caught it is drawn at the hand.
      const ringPosition=kneeHandPresentationPoint(now>=phases.holdStartMs&&handView.actualPosition!==null?handView.actualPosition:trail[0]);
      const ringSize=noteScale*(1+.18*Math.sin(Math.PI*Math.min(1,motion*5)));
      const ring=sceneObject(`${id}-cue`,"icon",hand,eventId,{x:ringPosition.x+(hand==="left"?-1:1)*motion*.3,y:ringPosition.y+liftY-motion*motion*1.4,z:ringZ+motion*.25},{x:ringSize,y:ringSize,z:ringSize},null,"knee-strike/grabber-v1",motion===0?0:motion*(hand==="left"?-1:1)*1.2,alpha,null,false,liveAlpha<1,null,null,ringZ,10,null,null,null,null,missed?MISS_COLOR:contact===null?null:"#808080");
      objects.push(Object.freeze({...ring,kneeHand:hand,kneeTiltXRad:motion*.7}));
      // This hand's short bead cluster sits at the ring start, then rides straight down
      // its trail to the knee on the eased guide clock, landing on it at contactMs.
      const dot=kneeHandPresentationPoint(kneeTrailPoint(trail,guide)),dotZ=ringZ+(kneeZ-ringZ)*guide;
      const ahead=kneeHandPresentationPoint(kneeTrailPoint(trail,1)),behind=kneeHandPresentationPoint(trail[0]);
      const length=Math.hypot(ahead.x-behind.x,ahead.y-behind.y),half=KNEE_GUIDE_CLUSTER_WU/2;
      const dx=(ahead.x-behind.x)/length*half,dy=(ahead.y-behind.y)/length*half;
      const dots=sceneObject(`${id}-trail`,"icon",hand,eventId,{x:dot.x,y:dot.y+liftY+(guide===1?bonkY:0),z:dotZ+(guide===1?motion*.2:0)},{x:1,y:1,z:1},null,"knee-strike/trail-v1",0,alpha,null,false,liveAlpha<1,null,null,dotZ,10,null,null,null,null,missed?MISS_COLOR:null);
      objects.push(Object.freeze({...dots,kneeHand:hand,kneeTiltXRad:0,kneeTrailPoints:Object.freeze([{x:-dx,y:-dy,z:0},{x:dx,y:dy,z:0}]),
        kneeTrailPhase:frame.reducedMotion||contact!==null||now<phases.descentStartMs||now>=beatCenterMs?0:((now-phases.descentStartMs)/(beatCenterMs-phases.descentStartMs)*2)%1}));
    }
    // Dec9 canonical knee cells are left (1,0) / right (2,0). Exactly one knee
    // per strike; endpointSide is authored, alternating and already mirrored.
    // It flies in on its own beat (contact), at its knee cell below the rings.
    const endpoint=kneeHandPresentationPoint({x:endpointSide==="left"?1:2,y:0});
    const target=sceneObject(`knee-hand-${eventId}-${endpointSide}-endpoint`,"icon",endpointSide,eventId,{x:endpoint.x,y:endpoint.y+liftY+bonkY,z:kneeZ+motion*.2},{x:noteScale*(1+.22*bonk),y:noteScale*(1-.28*bonk),z:noteScale},null,"knee-strike/target-v1",motion*.55,alpha,null,false,liveAlpha<1,null,null,kneeZ,10,null,null,null,null,missed?MISS_COLOR:null);
    // The star faces down and toward the athlete (+45° X), where the rising knee comes from; the bonk knocks it back up.
    objects.push(Object.freeze({...target,kneeHand:endpointSide,kneeTiltXRad:Math.PI/4-motion*.8}));
  }
  return objects;
}
/** Knee look settings supplied by the host. Null fly-in height uses the ordinary note height.
 * The guide cluster is a short run of the 21 trail beads (world units along the trail). */
const KNEE_XR_WORD_LIFT=.6,KNEE_BONK_MS=600,KNEE_GUIDE_CLUSTER_WU=.36,defaultKneePresentation=Object.freeze({sizeScale:1,speedScale:1,flyInHeightWorldUnits:null,guideStartMs:1500,guideCurve:1.5});
/** @param {unknown} value */
function isValidKneePresentation(value){
  // guideStartMs and guideCurve are optional, so older three-key hosts still work.
  const optional=value&&typeof value==="object"?["guideStartMs","guideCurve"].filter(key=>Object.prototype.hasOwnProperty.call(value,key)):[];
  if(!isKneeHandRecord(value,["sizeScale","speedScale","flyInHeightWorldUnits",...optional]))return false;
  const look=/** @type {{sizeScale:unknown,speedScale:unknown,flyInHeightWorldUnits:unknown,guideStartMs?:unknown,guideCurve?:unknown}} */(value);
  const within=(/** @type {unknown} */ v,/** @type {number} */ min,/** @type {number} */ max)=>v===undefined||typeof v==="number"&&v>=min&&v<=max;
  return typeof look.sizeScale==="number"&&look.sizeScale>=.1&&look.sizeScale<=3&&typeof look.speedScale==="number"&&look.speedScale>=.1&&look.speedScale<=4&&(look.flyInHeightWorldUnits===null||typeof look.flyInHeightWorldUnits==="number"&&look.flyInHeightWorldUnits>=0&&look.flyInHeightWorldUnits<=50)&&within(look.guideStartMs,200,4000)&&within(look.guideCurve,.3,4);
}
/** Strict resolved poses, with no previous-frame retention or invented hand positions. @param {AeroGameplayFrame["equipmentColliderPoses"]} value @param {"flow"|"boxing"} mode */
function normalizeColliderPoses(value,mode){
  /** @type {{left:import("@aerobeat/web-contracts/equipment-pose-contracts").AeroResolvedEquipmentPose|null,right:import("@aerobeat/web-contracts/equipment-pose-contracts").AeroResolvedEquipmentPose|null}} */
  const poses={left:null,right:null};
  if(value===undefined)return poses;
  if(!Array.isArray(value)||value.length>2)throw new TypeError("Equipment collider poses are invalid");
  for(const pose of value){
    if(!isResolvedEquipmentPose(pose)||pose.mode!==mode)throw new TypeError("Equipment collider poses are invalid");
    const hand=pose.role==="left_wrist"?"left":"right";
    if(poses[hand]!==null)throw new TypeError("Equipment collider poses are invalid");
    poses[hand]=pose;
  }
  return poses;
}
/** Private projected world-space equipment centers. Absent roles stay null. */
function normalizeEquipmentColliderAnchors(value){
  if(value===undefined)return {left:null,right:null};
  if(value===null||typeof value!=="object"||Array.isArray(value)||Reflect.ownKeys(value).length!==2||!Object.hasOwn(value,"left")||!Object.hasOwn(value,"right"))throw new TypeError("Equipment collider anchors are invalid");
  const anchors={left:null,right:null};
  for(const hand of ["left","right"]){
    const descriptor=Object.getOwnPropertyDescriptor(value,hand),point=descriptor?.value;
    if(!descriptor?.enumerable||!("value" in descriptor))throw new TypeError("Equipment collider anchors are invalid");
    if(point===null)continue;
    if(point===undefined||typeof point!=="object"||Array.isArray(point)||Reflect.ownKeys(point).length!==3||!["x","y","z"].every((key)=>{const property=Object.getOwnPropertyDescriptor(point,key);return property?.enumerable&&"value" in property&&typeof property.value==="number"&&Number.isFinite(property.value);}))throw new TypeError("Equipment collider anchors are invalid");
    anchors[hand]={x:point.x,y:point.y,z:point.z};
  }
  return anchors;
}
/**
 * Dormant compatibility-only legacy projection helper (scheduled for removal in Bead ckpi).
 * Active scene modeling never calls this: real equipment shadows come from the light, and beats
 * emit no fake shadows. The function historically constructs mesh records from smoothed anchors.
 *
 * The saber shadow is a PROPER LIGHT PROJECTION: the blade (a capsule of length 0.75 WU,
 * radius 0.18 WU) is projected onto the floor plane from a light source directly above
 * (infinite distance, pointing straight down). The shadow is the XZ footprint of the blade
 * axis — a line segment from the hilt position to the hilt + blade_length × direction —
 * with a width equal to the blade diameter (0.36 WU). The segment is clipped to the playfield
 * bounds; if the saber is entirely off the playfield, no shadow is rendered. When the saber
 * points straight up (degenerate XZ projection), the shadow is a small circle at the hilt.
 *
 * The glove shadow remains a circular blob at the anchor position.
 *
 * Deterministic and per-frame (the anchor is per-frame); no retained smoothing state.
 * @param {AeroGameplayFrame} frame @param {Readonly<{left:Readonly<{x:number,y:number,z:number}>|null,right:Readonly<{x:number,y:number,z:number}>|null}>} anchors @returns {AeroGameplaySceneObject[]}
 */
export function equipmentShadowObjects(frame,anchors){
  const objects=[],pitch=frame.lanePitch??1;
  for(const hand of ["left","right"]){
    const anchor=anchors[hand];
    if(anchor===null)continue;
    if(anchor.y<gameplayWorldGrid.floorY)continue;
    const y=gameplayWorldGrid.floorY+.018;
    if(frame.presentation==="flow"){
      // Saber: proper light projection onto the floor plane.
      const direction=normalizeEquipmentShadowDirection(frame.equipmentShadowDirections?.[hand]);
      // Compute the blade's start (hilt) and end in XZ.
      const startX=anchor.x,startZ=anchor.z;
      const endX=anchor.x+EQUIPMENT_SABER_LENGTH_WU*direction.x;
      const endZ=anchor.z+EQUIPMENT_SABER_LENGTH_WU*direction.z;
      // Clip the line segment to the playfield bounds.
      const clipped=clipLineToPlayfield(startX,startZ,endX,endZ);
      if(clipped===null)continue; // Entirely off the playfield — no shadow.
      const {cz,ez:clippedEndZ}=clipped,cx=clipped.cx*pitch,clippedEndX=clipped.ex*pitch;
      const dx=clippedEndX-cx,dz=clippedEndZ-cz;
      const length=Math.hypot(dx,dz);
      if(length<1e-6){
        // Degenerate: saber pointing straight up — render a small circle at the hilt (clipped).
        objects.push(sceneObject(`equipment-shadow-${hand}`,"shadow","neutral",null,{x:cx,y,z:cz},{x:EQUIPMENT_SABER_SHADOW_WIDTH_WU,y:.012,z:EQUIPMENT_SABER_SHADOW_WIDTH_WU},null,null,0,SHADOW_ALPHA,null,false,true,null,null,anchor.z,35,null,null,null,null,SHADOW_COLOR));
      }else{
        // Oriented rectangle along the projected blade axis.
        const angle=Math.atan2(dz,dx);
        objects.push(sceneObject(`equipment-shadow-${hand}`,"shadow","neutral",null,{x:(cx+clippedEndX)/2,y,z:(cz+clippedEndZ)/2},{x:length,y:.012,z:EQUIPMENT_SABER_SHADOW_WIDTH_WU},null,null,angle,SHADOW_ALPHA,null,false,true,null,null,anchor.z,35,null,null,null,null,SHADOW_COLOR));
      }
    }else{
      // Glove: circular/elliptical floor blob.
      objects.push(sceneObject(`equipment-shadow-${hand}`,"shadow","neutral",null,{x:anchor.x*pitch,y,z:anchor.z},{x:2*EQUIPMENT_GLOVE_SHADOW_RADIUS_WU,y:.012,z:2*EQUIPMENT_GLOVE_SHADOW_RADIUS_WU},null,null,0,SHADOW_ALPHA,null,false,true,null,null,anchor.z,35,null,null,null,null,SHADOW_COLOR));
    }
  }
  return objects;
}
/** Normalize an optional per-hand floor-direction (unit vector, X-Z plane). Absent/degenerate → +X. @param {Readonly<{x:number,z:number}>|null|undefined} value */
function normalizeEquipmentShadowDirection(value){
  if(!value||typeof value!=="object"||!Number.isFinite(value.x)||!Number.isFinite(value.z))return{x:1,z:0};
  const length=Math.hypot(value.x,value.z);
  if(length<1e-6)return{x:1,z:0};
  return{x:value.x/length,z:value.z/length};
}
/**
 * Clip a line segment in the XZ plane to the playfield rectangle [PLAYFIELD_MIN_X, PLAYFIELD_MAX_X] ×
 * [PLAYFIELD_MIN_Z, PLAYFIELD_MAX_Z] using the Cohen–Sutherland / Liang–Barsky algorithm.
 * Returns null when the entire segment is outside the playfield.
 * Returns {cx, cz, ex, ez} — the clipped start and end points — when at least part of the
 * segment is inside.
 * @param {number} x0 @param {number} z0 @param {number} x1 @param {number} z1
 * @returns {{cx:number,cz:number,ex:number,ez:number}|null}
 */
function clipLineToPlayfield(x0,z0,x1,z1){
  const dx=x1-x0,dz=z1-z0;
  // Liang–Barsky clipping parameters.
  let t0=0,t1=1;
  const p=[-dx,dx,-dz,dz];
  const q=[x0-PLAYFIELD_MIN_X,PLAYFIELD_MAX_X-x0,z0-PLAYFIELD_MIN_Z,PLAYFIELD_MAX_Z-z0];
  for(let i=0;i<4;i++){
    if(p[i]===0){
      if(q[i]<0)return null; // Parallel and outside.
    }else{
      const r=q[i]/p[i];
      if(p[i]<0){
        if(r>t1)return null; // Exits before entering.
        if(r>t0)t0=r;
      }else{
        if(r<t0)return null; // Enters after exiting.
        if(r<t1)t1=r;
      }
    }
  }
  return{cx:x0+t0*dx,cz:z0+t0*dz,ex:x0+t1*dx,ez:z0+t1*dz};
}
function timingWindow(frame){const required=frame.presentation==="boxing_lanes";const before=frame.timingWindowBeforeMs??(required?NaN:defaultGameplayTimingWindow.beforeMs),after=frame.timingWindowAfterMs??(required?NaN:defaultGameplayTimingWindow.afterMs);if(![before,after].every((v)=>Number.isFinite(v)&&v>=0&&v<=10_000))throw new TypeError("Authoritative timing window is invalid");return Object.freeze({beforeMs:Number(before),afterMs:Number(after)});}
/** @param {"early"|"active"|"late"} name @param {number} startZ @param {number} endZ @param {string} color @param {number} alpha */
function zone(name,startZ,endZ,color,alpha){return Object.freeze({name,startZ:Math.min(startZ,endZ),endZ:Math.max(startZ,endZ),color,alpha});}
/** Each frame's scene objects come from constructors, not literals: once a literal's first objects have lived a while, the browser
 * puts every later one straight into long-lived memory (aerobeat-web-assembly-66iaw). Same keys, key order and prototype. */
function SceneObject(id,kind,role,targetId,position,scale,iconId,assetId,rotationZRad,alpha,state,_unused0062,transparent,intervalStartMs,intervalEndMs,sortDepth,renderOrder,guardPairKey,guardPairIndex,removal,feedback,appearanceColor,aftermath){this.id=id;this.kind=kind;this.role=role;this.targetId=targetId;this.position=Object.freeze(position);this.scale=Object.freeze(scale);this.rotationZRad=rotationZRad;this.alpha=alpha;this.iconId=iconId;this.assetId=assetId;this.appearanceColor=appearanceColor;this.state=state;this.transparent=transparent;this.intervalStartMs=intervalStartMs;this.intervalEndMs=intervalEndMs;this.sortDepth=sortDepth;this.renderOrder=renderOrder;this.guardPairKey=guardPairKey;this.guardPairIndex=guardPairIndex;this.removal=removal;this.feedback=feedback;this.aftermath=aftermath;}SceneObject.prototype=Object.prototype;
/** @param {number} x @param {number} y @param {number} z */
function Vector3(x,y,z){this.x=x;this.y=y;this.z=z;}Vector3.prototype=Object.prototype;
/** @returns {AeroGameplaySceneObject} */
function sceneObject(id,kind,role,targetId,position,scale,iconId,assetId,rotationZRad,alpha,state,_unused0062,transparent,intervalStartMs,intervalEndMs,sortDepth,renderOrder,guardPairKey,guardPairIndex,removal,feedback=null,appearanceColor=null,aftermath=null){return Object.freeze(new SceneObject(id,kind,role,targetId,position,scale,iconId,assetId,rotationZRad,alpha,state,_unused0062,transparent,intervalStartMs,intervalEndMs,sortDepth,renderOrder,guardPairKey,guardPairIndex,removal,feedback,appearanceColor,aftermath));}
const DIRECTION_ROTATIONS=new Map([["up",0],["up-right",-Math.PI/4],["right",-Math.PI/2],["down-right",-Math.PI*3/4],["down",Math.PI],["down-left",Math.PI*3/4],["left",Math.PI/2],["up-left",Math.PI/4]]);
/** Arrow identity points +Y; rotate only around local Z to the authoritative direction. @param {import("@aerobeat/web-contracts/body-grid-contracts").AeroBodyGridDirection} direction */
function directionRotation(direction){const rotation=DIRECTION_ROTATIONS.get(direction);if(rotation===undefined)throw new TypeError("Gameplay direction is unsupported");return rotation;}
/** @param {readonly number[]} cells @param {string} label */
function validateCellList(cells,label){if(!Array.isArray(cells)||cells.length>12||cells.length>1&&new Set(cells).size!==cells.length||cells.some((cell)=>worldPositionForCell(cell)===null))throw new TypeError(`${label} are invalid`);return cells;}
/** @param {unknown} value @returns {value is AeroGameplayPresentation} */
function isPresentation(value){return value==="flow"||value==="boxing_spatial_grid"||value==="boxing_lanes"||value==="boxing_collider";}
/** Radio live entry: ghost-preview targets, targets due at or before the live exclusion
 * boundary, and bombs and walls due at or before the hazard boundary (join warm-up), draw translucent (not hittable) with unchanged hand colours and shapes.
 * @param {AeroGameplayFrame} frame @param {Pick<AeroRenderableTarget,"kind">&{family?:AeroRenderableTarget["family"]}} target @param {number} startMs */
function liveTargetAlpha(frame,target,startMs){
  if(target.kind==="safe")return 1;
  if(frame.livePreview===true)return LIVE_PREVIEW_ALPHA;
  if((target.kind==="obstacle"||target.kind==="bomb"||target.family==="bomb")&&frame.liveHazardExcludedThroughMs!==undefined&&startMs<=frame.liveHazardExcludedThroughMs)return LIVE_PREVIEW_ALPHA;
  return frame.liveExcludedThroughMs!==undefined&&startMs<=frame.liveExcludedThroughMs?LIVE_PREVIEW_ALPHA:1;
}
/** @param {number|undefined|null} value */
function normalizeCountdown(value){return Number.isInteger(value)&&Number(value)>=1&&Number(value)<=3?Number(value):null;}
/** Inspect one target field without invoking own or inherited accessors. @param {object} value @param {string} key */
function ownEnumerableDataAdmission(value,key){if(!(key in value))return ABSENT_FIELD;const own=Object.getOwnPropertyDescriptor(value,key);if(own)return Object.freeze({present:true,admitted:own.enumerable&&"value" in own,value:"value" in own?own.value:undefined});let prototype=Object.getPrototypeOf(value);while(prototype!==null){if(Object.getOwnPropertyDescriptor(prototype,key))return Object.freeze({present:true,admitted:false,value:undefined});prototype=Object.getPrototypeOf(prototype);}return ABSENT_FIELD;}
const ABSENT_FIELD=Object.freeze({present:false,admitted:false,value:undefined});
/** @param {number} value @param {number} min @param {number} max */
function clamp(value,min,max){return Math.max(min,Math.min(max,value));}

// 0.0.52 W1-C — hit-success aftermath (p5pr): pure closed-form per-frame poses. Every object is a
// deterministic function of (entry, nowMs, tuning); no engine delta, random state, or retained memory.
/** 0.0.56 W2: per-family DEFAULT aftermath asset identity. The entry's `shape` (the hit note's
 * actual glyph) OVERRIDES this for flow + punch — the corpse must be a cut-in-half of the note's
 * real asset (arrow for directional, orb for directionless), not the family default. Guard/obstacle/
 * bomb/safe never carry a shape, so they keep their per-family asset unchanged. */
const AFTERMATH_FAMILY_ASSET=Object.freeze({flow:ASSET.circle,guard:ASSET.guard,obstacle:ASSET.wall,bomb:ASSET.bomb,safe:ASSET.circle});
/** 0.0.56 W2: the entry `shape` → asset identity mapping for the two note shapes. */
const AFTERMATH_SHAPE_ASSET=Object.freeze({arrow:ASSET.arrow,orb:ASSET.circle});
const AFTERMATH_FAMILY_ROLE=Object.freeze({flow:"neutral",guard:"guard",obstacle:"obstacle",bomb:"obstacle",safe:"safe"});
/** Deterministic phase in [0,1) from an entry seed and stable salt; tumbling stays reproducible. @param {number} seed @param {number} salt */
function seedPhase(seed,salt){let h=(seed^Math.imul(salt+0x9e3779b9,0x85ebca6b))>>>0;h=Math.imul(h^(h>>>13),0xc2b2ae35);h^=h>>>16;return h/4294967296;}
/**
 * Exact launch velocity (WU/s) for one aftermath entry. Family `punch` picks straight/hook/uppercut
 * from `mode`; hooks take the hand sign toward center (left hook +X, right hook -X). Family `guard`
 * takes the bonk impulse; `flow` the small neutral note curve.
 * @param {AeroAftermathEntry} entry @param {AeroRendererTuning} [tuning]
 */
export function aftermathLaunchVelocity(entry,tuning=defaultRendererTuning){
  const velocities=tuning.aftermathLaunchVelocities;
  if(entry.family==="punch"){
    if(entry.hand!=="left"&&entry.hand!=="right")throw new TypeError("Punch aftermath requires a left or right hand");
    if(entry.mode==="hook"){const v=velocities.hook;return Object.freeze({x:(entry.hand==="left"?1:-1)*v.x,y:v.y,z:v.z});}
    if(entry.mode==="uppercut")return velocities.uppercut;
    if(entry.mode==="straight")return velocities.straight;
    throw new TypeError(`Punch aftermath mode is invalid: ${String(entry.mode)}`);
  }
  if(entry.family==="guard"){if(entry.mode!=="bonk")throw new TypeError("Guard aftermath mode must be bonk");return velocities.guardBonk;}
  if(entry.family==="flow"){if(entry.mode!=="single"&&entry.mode!=="slice")throw new TypeError("Flow aftermath mode must be single or slice");return velocities.flowNote;}
  if((entry.family==="obstacle"||entry.family==="bomb"||entry.family==="safe")&&entry.mode==="single")return velocities.flowNote;
  throw new TypeError(`Aftermath family/mode combination is invalid: ${String(entry.family)}/${String(entry.mode)}`);
}

/** 0.0.59 B14: time (ms) for a vertical trajectory from y0 with vy under gravity g to CROSS below `offY` (offY < y0). Solves y0 + vy·t − ½g·t² = offY for the positive root. */
/** @param {number} y0 @param {number} vy @param {number} g @param {number} offY */
function offscreenCrossingMs(y0,vy,g,offY){
  const c=y0-offY;
  if(c<=1e-9)return 0;
  return(vy+Math.sqrt(Math.max(0,vy*vy+2*g*c)))/g*1000;
}
/**
 * Deterministic Flow slice separation: every sliced corpse uses the wider
 * .76 WU total regardless of scored `sliceT`; non-slice fallback keeps .16.
 * Seeded jitter moves the pair together, while each half tumbles independently.
 * @param {AeroAftermathEntry} entry @param {number} sign @param {AeroRendererTuning} [tuning]
 */
export function aftermathSliceOffsetX(entry,sign,tuning=defaultRendererTuning){
  // The scored crossing remains producer truth, but the visual cut and separation
  // are fixed for every Flow slice, including entries without a sliceT field.
  const spread=entry.mode==="slice"?tuning.aftermathSliceWiderSeparationWU:tuning.aftermathSliceSeparationWU;
  return sign*spread/2+(seedPhase(entry.seed,7)-.5)*spread*.25;
}
/**
 * Pure closed-form aftermath pose: position, tumble rotation, and alpha for one entry at elapsed ms.
 * 0.0.59 B14 — "fall off-screen": the corpse is launched with its per-family knock velocity and
 * then follows ONE uninterrupted parabola (launch + gravity) for its whole life. There is no
 * floor plane, no bounce segment, and no settle: the piece keeps falling (and keeps its single
 * continuous in-flight tumble — no rotation discontinuity) until its center drops below
 * `AFTERMATH_OFFSCREEN_Y` (off the visible area under the track). The fade window starts at the
 * earliest of (that off-screen crossing, the assembly-marked eviction) and runs for
 * `aftermathEvictedFadeMs`, after which the pose returns null (stops rendering). The assembly's
 * FIFO eviction contract is unchanged — only the trajectory changed from "settle on a below-track
 * floor" to "fall off-screen and fade". An enabled frame-local timer instead schedules alpha
 * from hitCommitMs regardless of offscreen crossing or eviction; eviction still bounds producer memory.
 * @param {AeroAftermathEntry} entry @param {number} elapsedMs @param {AeroRendererTuning} [tuning] @param {AeroAftermathFadeSettings} [fadeSettings]
 */
export function aftermathPose(entry,elapsedMs,tuning=defaultRendererTuning,fadeSettings=undefined){
  const g=tuning.aftermathGravityWUPerS2;
  const launch=aftermathLaunchVelocity(entry,tuning);
  const {spawn}=entry;
  // 0.0.59 B14: `settleMs` is redefined as the off-screen crossing time — the moment the corpse's
  // center drops below AFTERMATH_OFFSCREEN_Y. It is the single timeline boundary for the pose:
  // before it the piece is a single parabola in flight; from it the fade tail may begin.
  const settleMs=offscreenCrossingMs(spawn.y,launch.y,g,AFTERMATH_OFFSCREEN_Y);
  const timed=fadeSettings?.enabled===true;
  const fadeStartMs=timed?fadeSettings.delayMs:entry.evictedAtMs===undefined?settleMs:Math.min(settleMs,Math.max(0,entry.evictedAtMs-entry.hitCommitMs));
  const fadeMs=timed?fadeSettings.durationMs:tuning.aftermathEvictedFadeMs;
  let alpha=1;
  // Subtract elapsed from the start rather than adding delay+duration: both public values
  // may be large finite floats, and their sum need not remain representable.
  if(timed&&fadeMs===0&&elapsedMs>=fadeStartMs)return null;
  if(elapsedMs>fadeStartMs){alpha=Math.max(0,1-(elapsedMs-fadeStartMs)/fadeMs);if(alpha<=0)return null;}
  const tSec=elapsedMs/1000;
  const x=spawn.x+launch.x*tSec;
  const y=spawn.y+launch.y*tSec-.5*g*tSec*tSec;
  const z=spawn.z+launch.z*tSec;
  // ONE continuous seeded tumble (the in-flight formula) for the whole fall — no settle branch,
  // hence no rotation snap at the old floor-contact moment.
  const phase=seedPhase(entry.seed,11)*Math.PI*2;
  const tumbleRate=tuning.aftermathSettledTumbleRadPerS*2.5;
  const rotationZRad=phase+tumbleRate*tSec;
  return Object.freeze({x,y,z,rotationZRad,alpha,settleMs,settled:false});
}
/** Build bounded aftermath scene objects (Flow slice and guard pair each produce two). Guard positions come from the matching live target when available; after cull legacy entries fall back to default center-cell spacing unless the producer carries explicit spacing. @param {AeroAftermathEntry} entry @param {number} nowMs @param {AeroRendererTuning} [tuning] @param {readonly {x:number,y:number}[]|undefined} [guardPositions] @param {AeroAftermathFadeSettings} [fadeSettings] @returns {AeroGameplaySceneObject[]} */
export function aftermathObjects(entry,nowMs,tuning=defaultRendererTuning,guardPositions=undefined,fadeSettings=undefined){
  const elapsedMs=nowMs-entry.hitCommitMs;
  if(elapsedMs<0||!Number.isFinite(elapsedMs))return[];
  // 0.0.59 B13 / m5ix.22: flow + punch corpses take their colour from the NOTE'S HAND
  // (left/right → the active theme's note colours). Guard/obstacle/bomb/safe keep their
  // per-family role (unchanged).
  const role=entry.family==="flow"||entry.family==="punch"?((entry.hand==="left"?"left":entry.hand==="right"?"right":"neutral")):(AFTERMATH_FAMILY_ROLE[entry.family]??"neutral");
  // 0.0.56 W2: the corpse is a cut-in-half of the NOTE'S ACTUAL ASSET (the entry's `shape`),
  // not a generic per-family default — directional notes keep the arrow glyph, directionless /
  // orb "any" notes keep the orb (B3/B9). Guard/obstacle/bomb/safe never carry a shape.
  const shapeAsset=(entry.family==="flow"||entry.family==="punch")?(AFTERMATH_SHAPE_ASSET[entry.shape]??""):"";
  const fallbackAsset=entry.family==="punch"?ASSET.arrow:AFTERMATH_FAMILY_ASSET[entry.family]??ASSET.circle;
  const asset=shapeAsset||fallbackAsset;
  if(entry.family==="flow"&&entry.mode==="slice"){
    const objects=[];
    const pose=aftermathPose(entry,elapsedMs,tuning,fadeSettings);
    if(pose===null)return objects;
    for(const sign of[-1,1]){
      const offsetX=aftermathSliceOffsetX(entry,sign,tuning);
      const halfPhase=seedPhase(entry.seed,sign===1?21:23)*Math.PI*.75;
      objects.push(aftermathSceneObject(`${entry.targetId}:aftermath:half${sign===1?"+":"-"}`,entry,role,pose.x+offsetX,pose.y,pose.z,pose.rotationZRad+(entry.shape==="arrow"&&entry.direction?directionRotation(entry.direction):0)+halfPhase*Math.min(1,elapsedMs/120),pose.alpha,asset,elapsedMs,pose.settleMs,sign,offsetX));
    }
    return objects;
  }
  const pose=aftermathPose(entry,elapsedMs,tuning,fadeSettings);
  if(pose===null)return[];
  if(entry.family==="guard"){
    // Single-arm spawns are already at the selected shield, not the pair midpoint.
    if(entry.activeGuardOnly&&(entry.hand==="left"||entry.hand==="right")){
      return [aftermathSceneObject(`${entry.targetId}:aftermath:${entry.hand}`,entry,entry.hand,pose.x,pose.y,pose.z,pose.rotationZRad,pose.alpha,asset,elapsedMs,pose.settleMs,null,0)];
    }
    // The live target supplies exact positions; after cull, preserve a producer-carried
    // half-spacing or fall back to the legacy center-cell pair rather than breaking play.
    const separation=entry.guardSeparationWU??0.5;
    if(guardPositions!==undefined&&(guardPositions.length!==2||guardPositions.some((position)=>!Number.isFinite(position.x)||!Number.isFinite(position.y))))throw new TypeError("Guard aftermath requires two finite target positions");
    return /** @type {AeroGameplaySceneObject[]} */(["left","right"].map((hand,index)=>{
      const target=guardPositions?.[index];
      const offsetX=target?target.x-entry.spawn.x:(index===0?-Number(separation):Number(separation));
      const offsetY=target?target.y-entry.spawn.y:0;
      return aftermathSceneObject(`${entry.targetId}:aftermath:${hand}`,entry,/** @type {AeroVisualRole} */(hand),pose.x+offsetX,pose.y+offsetY,pose.z,pose.rotationZRad,pose.alpha,asset,elapsedMs,pose.settleMs,null,0);
    }));
  }
  return[aftermathSceneObject(`${entry.targetId}:aftermath:whole`,entry,role,pose.x,pose.y,pose.z,pose.rotationZRad+(entry.shape==="arrow"&&entry.direction?directionRotation(entry.direction):0),pose.alpha,asset,elapsedMs,pose.settleMs,null,0)];
}
/** @param {string} id @param {AeroAftermathEntry} entry @param {AeroVisualRole} role @param {number} x @param {number} y @param {number} z @param {number} rotationZRad @param {number} alpha @param {string|null} assetId @param {number} elapsedMs @param {number} settleMs @param {number|null} sliceSign @param {number} offsetXWU */
function aftermathSceneObject(id,entry,role,x,y,z,rotationZRad,alpha,assetId,elapsedMs,settleMs,sliceSign,offsetXWU){
  // 0.0.59 B14: single "flight" phase for the whole off-screen fall (no settled phase).
  // Retain scored `sliceT` metadata for slice halves; the facade's fixed
  // full-length local-X seam does not consume it.
  const visual=Object.freeze({targetId:entry.targetId,family:entry.family,elapsedMs,settleMs,phase:"flight",sliceSign,offsetXWU,...(sliceSign!==null&&entry.sliceT!==undefined?{sliceT:entry.sliceT,shape:entry.shape??"orb"}:{})});
  // 0.0.58 B11b: every aftermath "hit corpse" keeps the note's ACTUAL glyph (authored
  // white outline + fill) but DESATURATED. m5ix.22: the fill source is the note's hand
  // colour from the active theme (the facade's roleColor), never an entry appearanceColor.
  return sceneObject(id,"aftermath",role,entry.targetId,{x,y,z},{x:1,y:1,z:1},null,assetId,rotationZRad,alpha,null,0,false,true,null,null,z,28,null,null,null,null,visual);
}

// 0.0.52 W1-C — hazard-contact red vignette (dntq): one unlit fullscreen overlay, pure envelope.
/** Per-event envelope intensity for one elapsed ms value: linear ramp to full, linear decay to zero. @param {number} elapsedMs @param {AeroRendererTuning} [tuning] */
export function hazardContactEnvelopeIntensity(elapsedMs,tuning=defaultRendererTuning){
  if(!Number.isFinite(elapsedMs)||elapsedMs<=0)return 0;
  const rampMs=tuning.hazardGlowRampMs,decayMs=tuning.hazardGlowDecayMs;
  if(elapsedMs<=rampMs)return clamp(elapsedMs/rampMs,0,1);
  const d=(elapsedMs-rampMs)/decayMs;
  if(d>=1)return 0;
  return Math.max(0,1-d);
}
/** MAX-blend active envelopes across all events; bounded by the frame cap. @param {readonly number[]} elapsedPerEvent @param {AeroRendererTuning} [tuning] */
export function hazardContactIntensity(elapsedPerEvent,tuning=defaultRendererTuning){
  let max=0,active=0;
  for(const e of elapsedPerEvent){const v=hazardContactEnvelopeIntensity(e,tuning);if(v>max)max=v;if(v>0)active+=1;}
  return Object.freeze({intensity:max,activeCount:Math.min(AFTERMATH_MAX_HAZARD_EVENTS,active)});
}

// 0.0.54 W1-C — state-driven wall-contact vignette: pulse while the nose is inside an obstacle
// collider, decay after release. Pure in (nowMs, state, params); no retained state.
/**
 * One hazard-vignette parameter set: tuning defaults with present frame params overriding.
 * @param {AeroHazardVignetteParams|undefined} frameParams @param {AeroRendererTuning} [tuning]
 * @returns {{intensity:number,pulseHz:number,pulseDepth:number,rampMs:number,decayMs:number}}
 */
export function hazardVignetteParamsForFrame(frameParams,tuning=defaultRendererTuning){
  /** @type {AeroHazardVignetteParams} */ const frame=frameParams??/** @type {AeroHazardVignetteParams} */({});
  return Object.freeze({
    intensity:clamp(frame.intensity??tuning.hazardVignetteIntensity,0,1),
    pulseHz:clamp(frame.pulseHz??tuning.hazardVignettePulseHz,0,5),
    pulseDepth:clamp(frame.pulseDepth??tuning.hazardVignettePulseDepth,0,1),
    rampMs:clamp(frame.rampMs??tuning.hazardVignetteRampMs,0,1000),
    decayMs:clamp(frame.decayMs??tuning.hazardVignetteDecayMs,0,3000)
  });
}
/**
 * Active-phase wall-vignette intensity at absolute `nowMs`: linear ramp-in over `rampMs`, then a
 * cosine pulse between `intensity*(1-depth)` and `intensity` at `pulseHz` that starts at full
 * `intensity` when the ramp completes (the `(1-cos)/2` form is 0 at phase 0, so the ramp boundary
 * is continuous). Returns exactly 0 when not active.
 * @param {number} nowMs @param {AeroHazardContactActive} state @param {{intensity:number,pulseHz:number,pulseDepth:number,rampMs:number,decayMs:number}} [params]
 */
export function hazardWallContactActiveIntensity(nowMs,state,params){
  if(!state?.active||!Number.isFinite(nowMs))return 0;
  const p=params??hazardVignetteParamsForFrame(undefined);
  const sinceMs=state.sinceMs;
  if(typeof sinceMs!=="number"||!Number.isFinite(sinceMs)||sinceMs<0)return 0;
  const elapsedMs=nowMs-sinceMs;
  if(elapsedMs<=0)return 0;
  const ramp=clamp(elapsedMs/p.rampMs,0,1);
  const phaseMs=Math.max(0,elapsedMs-p.rampMs);
  // Cosine pulse in the time domain: one full cycle every 1000/pulseHz ms (phase angle 2π·t·Hz/1000).
  const pulse=1-p.pulseDepth*(1-Math.cos(Math.PI*2*p.pulseHz*phaseMs/1000))/2;
  return p.intensity*ramp*pulse;
}
/**
 * Released-phase wall-vignette intensity at absolute `nowMs`: the release-moment intensity
 * (recomputed statelessly with the active formula at `releasedAtMs`) times a linear decay to 0
 * over `decayMs`; exactly 0 once the decay completes or before the release instant.
 * @param {number} nowMs @param {AeroHazardContactActive} state @param {{intensity:number,pulseHz:number,pulseDepth:number,rampMs:number,decayMs:number}} [params]
 */
export function hazardWallContactReleasedIntensity(nowMs,state,params){
  if(state?.active||!Number.isFinite(nowMs))return 0;
  const p=params??hazardVignetteParamsForFrame(undefined);
  const releasedAtMs=state?.releasedAtMs;
  if(typeof releasedAtMs!=="number"||!Number.isFinite(releasedAtMs)||releasedAtMs<0)return 0;
  // Note: no `nowMs < releasedAtMs` early-out — the spec formula is evaluated from the release
  // instant itself (continuous with the active phase at the exact exit tick).
  const elapsedMs=nowMs-releasedAtMs;
  if(elapsedMs<0||elapsedMs>=p.decayMs)return 0;
  return hazardWallContactActiveIntensity(releasedAtMs,{active:true,sinceMs:state.sinceMs,releasedAtMs},p)*(1-elapsedMs/p.decayMs);
}
/**
 * Pure wall-vignette intensity at absolute `nowMs` for one hazard-contact episode: active-phase
 * pulse while the nose is inside, released-phase decay after exit, 0 idle. The release-moment
 * pulse phase is a pure function of (sinceMs, releasedAtMs, params) — no retained state.
 * @param {number} nowMs @param {AeroHazardContactActive|null|undefined} state @param {{intensity:number,pulseHz:number,pulseDepth:number,rampMs:number,decayMs:number}} [params]
 */
export function hazardWallContactIntensity(nowMs,state,params){
  if(state===null||state===undefined)return 0;
  if(!Number.isFinite(nowMs))return 0;
  const p=params??hazardVignetteParamsForFrame(undefined);
  if(state.active)return hazardWallContactActiveIntensity(nowMs,state,p);
  return hazardWallContactReleasedIntensity(nowMs,state,p);
}
/** Strict plain-data admission for one hazard-contact active state (exact own enumerable data keys; bounded numbers). @param {unknown} value */
function isValidHazardContactActive(value){
  if(value===null||typeof value!=="object"||Array.isArray(value)||Object.getPrototypeOf(value)!==Object.prototype)return false;
  const keys=Reflect.ownKeys(value);
  if(keys.length!==3||!keys.includes("active")||!keys.includes("sinceMs")||!keys.includes("releasedAtMs"))return false;
  const active=Object.getOwnPropertyDescriptor(value,"active"),since=Object.getOwnPropertyDescriptor(value,"sinceMs"),released=Object.getOwnPropertyDescriptor(value,"releasedAtMs");
  if(!active||!("value"in active)||typeof active.value!=="boolean")return false;
  const checkMs=(descriptor)=>{if(!descriptor||!("value"in descriptor))return false;const v=descriptor.value;return v===null||(typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=86_400_000);};
  if(!checkMs(since)||!checkMs(released))return false;
  // Active: sinceMs required (first contact of the current episode). Released: releasedAtMs
  // required (most recent exit); sinceMs stays present so the release-moment pulse phase remains
  // recomputable statelessly from (sinceMs, releasedAtMs, params).
  if(active.value){if(since.value===null)return false;}
  else{if(released.value===null)return false;if(typeof released.value==="number"&&since.value!==null&&released.value<since.value)return false;}
  return true;
}
/** Strict plain-data admission for one hazard-vignette params record (exact own enumerable data keys; bounded numbers). @param {unknown} value */
function isValidHazardVignetteParams(value){
  if(value===null||typeof value!=="object"||Array.isArray(value)||Object.getPrototypeOf(value)!==Object.prototype)return false;
  const keys=Reflect.ownKeys(value);
  const expected=["intensity","pulseHz","pulseDepth","rampMs","decayMs"];
  if(keys.length!==5||!expected.every((key)=>keys.includes(key)))return false;
  const check=(key,min,max)=>{const d=Object.getOwnPropertyDescriptor(value,key);return Boolean(d&&"value"in d&&typeof d.value==="number"&&Number.isFinite(d.value)&&d.value>=min&&d.value<=max);};
  return check("intensity",0,1)&&check("pulseHz",0,5)&&check("pulseDepth",0,1)&&check("rampMs",0,1000)&&check("decayMs",0,3000);
}
/** @param {{intensity:number,activeCount:number}} glow */
function hazardGlowObject(glow){
  if(glow.intensity<=0)return null;
  return sceneObject("hazard-glow","hazard_glow","obstacle",null,{x:0,y:0,z:0},{x:1,y:1,z:1},"hazard_vignette",null,0,glow.intensity,null,1,true,null,null,0,55,null,null,null,null,null,glow);
}
/** @param {{intensity:number,activeCount:number}} glow @param {AeroRendererTuning} [tuning] */
function hazardGlowVisual(glow,tuning=defaultRendererTuning){
  return Object.freeze({present:glow.intensity>0,activeCount:glow.activeCount,intensity:glow.intensity,rampMs:tuning.hazardGlowRampMs,decayMs:tuning.hazardGlowDecayMs});
}
/** Reject malformed present timer configuration before staging any scene objects. @param {unknown} value */
function isValidAftermathFadeByMode(value){
  const exact=(record,keys)=>record!==null&&typeof record==="object"&&!Array.isArray(record)&&Object.getPrototypeOf(record)===Object.prototype&&Reflect.ownKeys(record).length===keys.length&&keys.every((key)=>{const descriptor=Object.getOwnPropertyDescriptor(record,key);return descriptor&&"value" in descriptor;});
  if(!exact(value,["flow","boxing"]))return false;
  for(const mode of["flow","boxing"]){
    const settings=Object.getOwnPropertyDescriptor(value,mode).value;
    if(!exact(settings,["enabled","delayMs","durationMs"]))return false;
    if(typeof Object.getOwnPropertyDescriptor(settings,"enabled").value!=="boolean")return false;
    for(const key of["delayMs","durationMs"]){const number=Object.getOwnPropertyDescriptor(settings,key).value;if(typeof number!=="number"||!Number.isFinite(number)||number<0)return false;}
  }
  return true;
}
const AFTERMATH_REQUIRED_KEYS=Object.freeze(["targetId","hitCommitMs","family","hand","mode","spawn","seed"]);
const AFTERMATH_KEYS=new Set([...AFTERMATH_REQUIRED_KEYS,"shape","appearanceColor","sliceT","guardSeparationWU","activeGuardOnly","evictedAtMs","direction"]);
const AFTERMATH_FAMILIES=Object.freeze(["flow","punch","guard","obstacle","bomb","safe"]),AFTERMATH_HANDS=Object.freeze(["left","right","both","neutral"]),AFTERMATH_MODES=Object.freeze(["straight","hook","uppercut","single","slice","bonk"]);
/** Validate a bounded, plain-data aftermath entries list without invoking accessors. @param {unknown} value */
function isValidAftermathList(value){
  if(!Array.isArray(value)||value.length>AFTERMATH_MAX_ENTRIES)return false;
  return value.every((entry)=>{
    if(entry===null||typeof entry!=="object"||Array.isArray(entry)||Object.getPrototypeOf(entry)!==Object.prototype)return false;
    if(!AFTERMATH_REQUIRED_KEYS.every((key)=>Object.hasOwn(entry,key)))return false;
    for(const key of Reflect.ownKeys(entry))if(typeof key==="string"&&!AFTERMATH_KEYS.has(key))return false;
    const own=(key)=>{const descriptor=Object.getOwnPropertyDescriptor(entry,key);return descriptor&&"value" in descriptor?descriptor.value:undefined;};
    const targetId=own("targetId"),hitCommitMs=own("hitCommitMs"),hand=own("hand"),mode=own("mode"),seed=own("seed");
    if(typeof targetId!=="string"||targetId.length<1||targetId.length>128)return false;
    if(typeof hitCommitMs!=="number"||!Number.isFinite(hitCommitMs)||hitCommitMs<0)return false;
    const family=own("family");if(!AFTERMATH_FAMILIES.includes(family))return false;
    if(!AFTERMATH_HANDS.includes(hand))return false;
    if(!AFTERMATH_MODES.includes(mode))return false;
    const spawn=own("spawn");if(spawn===null||typeof spawn!=="object"||Object.getPrototypeOf(spawn)!==Object.prototype)return false;
    const spawnKeys=Reflect.ownKeys(spawn);
    if(!["x","y","z"].every((key)=>spawnKeys.includes(key))||spawnKeys.length!==3)return false;
    for(const axis of["x","y","z"]){const descriptor=Object.getOwnPropertyDescriptor(spawn,axis);if(!descriptor||!("value" in descriptor)||typeof descriptor.value!=="number"||!Number.isFinite(descriptor.value))return false;}
    if(typeof seed!=="number"||!Number.isInteger(seed))return false;
    // 0.0.56 W2: optional `shape` — the hit note's actual glyph ("arrow" | "orb"). Absent = legacy
    // (renderer falls back to the per-family default).
    if(Object.hasOwn(entry,"shape")){const shape=own("shape");if(shape!=="arrow"&&shape!=="orb")return false;}
    // m5ix.22: `appearanceColor` from older callers is tolerated and ignored (the corpse fill is the theme hand colour).
    // 0.0.63 D5: optional `sliceT` — fraction (0..1) along the glyph's long
    // axis where the saber blade crossed at cut time (0 = tail, 1 = tip/head,
    // 0.5 = midpoint). Absent → legacy full-length side split.
    if(Object.hasOwn(entry,"sliceT")){const sliceT=own("sliceT");if(typeof sliceT!=="number"||!Number.isFinite(sliceT)||sliceT<0||sliceT>1)return false;}
    // Optional authored 8-way arrow direction rotates the glyph before local slicing.
    if(Object.hasOwn(entry,"direction")){const d=own("direction");if(d!==null&&d!==undefined&&!["up","up-right","right","down-right","down","down-left","left","up-left"].includes(d))return false;}
    if(Object.hasOwn(entry,"evictedAtMs")){const ev=own("evictedAtMs");if(typeof ev!=="number"||!Number.isFinite(ev)||ev<hitCommitMs)return false;}
    if(family==="punch"){if(hand!=="left"&&hand!=="right")return false;if(mode!=="straight"&&mode!=="hook"&&mode!=="uppercut")return false;}
    if(Object.hasOwn(entry,"guardSeparationWU")){const separation=own("guardSeparationWU");if(family!=="guard"||typeof separation!=="number"||!Number.isFinite(separation)||separation<0||separation>2)return false;}
    if(Object.hasOwn(entry,"activeGuardOnly")&&(family!=="guard"||own("activeGuardOnly")!==true||hand!=="left"&&hand!=="right"))return false;
    if(family==="guard"&&mode!=="bonk")return false;
    if(family==="flow"&&mode!=="single"&&mode!=="slice")return false;
    if((family==="obstacle"||family==="bomb"||family==="safe")&&mode!=="single")return false;
    return true;
  });
}
// 0.0.53 W2 — debug-visibility overlays (visible tolerance range cone + collider radius square).
// Pure per-frame functions of (frame, targets, collider settings). Both overlays are OFF by default
// (absent frame fields → default false) and produce zero scene objects when off.

/** @typedef {Readonly<{visibleToleranceRange:boolean,visibleColliderRadius:boolean,colliderRadius:number,directionToleranceDegrees:number}>} AeroColliderOverlaySettings */

/**
 * Authoritative 8-way authored direction → world unit vector (X-Y plane). Mirrors
 * `aerobeat-web-gameplay` `authoredDirectionCone` semantics: `up` = +Y. World X-Y is exactly the
 * athlete-grid plane under the default top-down camera.
 * @param {import("@aerobeat/web-contracts/body-grid-contracts").AeroBodyGridDirection} direction
 * @returns {{x:number,y:number}}
 */
export function directionUnitVector(direction){
  const vectors=new Map([["up",[0,1]],["up-right",[Math.SQRT1_2,Math.SQRT1_2]],["right",[1,0]],["down-right",[Math.SQRT1_2,-Math.SQRT1_2]],["down",[0,-1]],["down-left",[-Math.SQRT1_2,-Math.SQRT1_2]],["left",[-1,0]],["up-left",[-Math.SQRT1_2,Math.SQRT1_2]]]);
  const vector=vectors.get(direction);
  if(!vector)throw new TypeError("Gameplay direction is unsupported");
  return Object.freeze({x:vector[0],y:vector[1]});
}

/**
 * Normalize the optional 0.0.53 per-frame collider-overlay fields. Absent → defaults
 * (visibleToleranceRange=false, visibleColliderRadius=false, colliderRadius=0.12,
 * directionToleranceDegrees=45). Present values must be strictly boolean/finite and in the
 * gameplay bounds (radius 0..0.5, tolerance 0..90).
 * @param {AeroGameplayFrame} frame
 * @returns {AeroColliderOverlaySettings}
 */
export function normalizeColliderOverlay(frame){
  const readBool=(value)=>value===undefined?false:typeof value==="boolean"?value:(()=>{throw new TypeError("Collider overlay flag must be boolean");})();
  const readNumber=(value,fallback,bounds)=>value===undefined?fallback:typeof value==="number"&&Number.isFinite(value)&&value>=bounds[0]&&value<=bounds[1]?value:(()=>{throw new TypeError("Collider overlay number is invalid");})();
  return Object.freeze({
    visibleToleranceRange:readBool(frame.visibleToleranceRange),
    visibleColliderRadius:readBool(frame.visibleColliderRadius),
    colliderRadius:readNumber(frame.colliderRadius,DEFAULT_COLLIDER_RADIUS,[0,0.5]),
    directionToleranceDegrees:readNumber(frame.directionToleranceDegrees,DEFAULT_DIRECTION_TOLERANCE_DEGREES,[0,90])
  });
}

/**
 * Closed-form sector geometry for one tolerance cone: a triangle fan from the target center
 * spanning the entry arc (2×`toleranceDegrees` around the authored `direction` unit vector).
 * The fan is a full sector from the center to `radius`; every vertex carries the plane Z given by
 * the optional `z` argument (default 0), so the sector can ride a moving beat. The target
 * footprint (inflated square, half-extent `innerRadius`) is drawn separately as a small disc.
 * Returns flat position arrays (x,y,z per vertex) and the fan index list.
 * @param {number} cx @param {number} cy @param {{x:number,y:number}} direction @param {number} toleranceDegrees @param {number} radius @param {number} [steps] @param {number} [z]
 * @returns {{positions:Float32Array,indices:Uint16Array,vertexCount:number,triangleCount:number}}
 */
export function toleranceConeGeometry(cx,cy,direction,toleranceDegrees,radius,steps=TOLERANCE_CONE_ARC_STEPS,z=0){
  const base=Math.atan2(direction.y,direction.x),half=toleranceDegrees*Math.PI/180;
  const startAngle=base+half,endAngle=base-half;
  const positions=new Float32Array((steps+2)*3),indices=new Uint16Array(steps*3);
  positions[0]=cx;positions[1]=cy;positions[2]=z;
  for(let i=0;i<=steps;i+=1){
    const angle=startAngle+((endAngle-startAngle)*i)/steps,off=(i+1)*3;
    positions[off]=cx+radius*Math.cos(angle);
    positions[off+1]=cy+radius*Math.sin(angle);
    positions[off+2]=z;
  }
  let cursor=0;
  for(let i=0;i<steps;i+=1){indices[cursor++]=0;indices[cursor++]=1+i;indices[cursor++]=2+i;}
  return Object.freeze({positions,indices,vertexCount:positions.length/3,triangleCount:steps});
}

/**
 * Build the bounded scene objects for the two debug overlays from the sorted, visible targets.
 * Returns an empty array when both overlay flags are off (zero cost).
 * 0.0.54 W1-C: every overlay (collider square, tolerance-cone fan + target-point marker) rides the
 * approaching beat's travel depth. 0.0.55 W3: the anchor is the note icon's ACTUAL rendered position
 * (`iconRenderPosition` — base X/Y + bounce/sky Y offset + state Z), so the triangle, point, and
 * square stay locked to the glyph through the bounce, sky prelude, and miss instead of lagging at
 * the base position. The small camera-side `COLLIDER_OVERLAY_CAM_OFFSET_WU` is added to the icon's
 * rendered Z (as before); the cone fan geometry is built at that same Z (all vertices carry it),
 * and the facade renders these with depth-test off so they stay visible on top of the beat glyph.
 * 0.0.56 W1 (B2): the overlay is gated on the target's live state (`targetState`) — it draws only
 * while the beat is still active (pending/approaching) and DISAPPEARS the instant it resolves
 * (hit or miss, or spent past the window), mirroring the icon's own resolution gate.
 * @param {AeroGameplayFrame} frame @param {readonly AeroRenderableTarget[]} sorted @param {AeroColliderOverlaySettings} overlay
 * @returns {AeroGameplaySceneObject[]}
 */
export function colliderOverlayObjects(frame,sorted,overlay){
  if(!overlay.visibleToleranceRange&&!overlay.visibleColliderRadius)return[];
  /** @type {AeroGameplaySceneObject[]} */ const objects=[];
  const halfExtent=TARGET_HALF_EXTENT+overlay.colliderRadius;
  const reach=normalizeFrameRowReach(frame.rowReach);
  const window=timingWindow(frame);
  for(const target of sorted){
    if(target.kind==="knee")continue;
    // 0.0.56 W1 (B2): the collider/tolerance overlay is a LIVE targeting aid — it must
    // DISAPPEAR the moment the beat resolves (hit or miss). Mirror the icon's own
    // resolution gate (`targetState`): skip any target whose state is `hit` or `miss`
    // (judgement-set, or past the timing window → `spent`). The overlay only draws for
    // targets still "active" (pending/approaching, not yet resolved), so it no longer
    // lingers over the aftermath slice after the beat is judged.
    const targetInterval=target.kind==="obstacle"?obstacleInterval(target):Object.freeze({startMs:target.beatCenterMs,endMs:target.beatCenterMs});
    const state=targetState(target,frame.nowMs,targetInterval,window);
    if(state==="hit"||state==="miss"||state==="spent")continue;
    // Only directional notes carry a tolerance cone; collider squares draw for every visible target.
    const direction=target.direction?directionUnitVector(target.direction):null;
    const anchor=iconRenderPosition(frame,target,defaultRendererTuning,defaultTestPresentationConfig,reach);
    const z=anchor.z+COLLIDER_OVERLAY_CAM_OFFSET_WU;
    if(overlay.visibleColliderRadius){
      const visual=Object.freeze({halfExtent});
      objects.push(sceneObject(`${target.id}:collider:0`,"collider_square","neutral",target.id,{x:anchor.x,y:anchor.y,z},{x:halfExtent*2,y:halfExtent*2,z:0.012},null,null,0,COLLIDER_SQUARE_ALPHA,null,0,true,null,null,z,45,null,null,null,null,COLLIDER_SQUARE_COLOR,visual));
    }
    if(overlay.visibleToleranceRange&&direction){
      const geometry=toleranceConeGeometry(anchor.x,anchor.y,direction,overlay.directionToleranceDegrees,TOLERANCE_CONE_RADIUS_WU,TOLERANCE_CONE_ARC_STEPS,z);
      const visual=Object.freeze({directionX:direction.x,directionY:direction.y,toleranceDegrees:overlay.directionToleranceDegrees,innerRadius:halfExtent,radius:TOLERANCE_CONE_RADIUS_WU,positions:geometry.positions,indices:geometry.indices,vertexCount:geometry.vertexCount,triangleCount:geometry.triangleCount});
      objects.push(sceneObject(`${target.id}:tolerance:0`,"tolerance_cone","neutral",target.id,{x:anchor.x,y:anchor.y,z},{x:1,y:1,z:1},null,null,0,TOLERANCE_CONE_ALPHA,null,0,true,null,null,z,46,null,null,null,null,TOLERANCE_CONE_COLOR,visual));
      // Small target-point marker at the center (distinct, high-alpha disc).
      objects.push(sceneObject(`${target.id}:target-point:0`,"tolerance_cone","neutral",target.id,{x:anchor.x,y:anchor.y,z},{x:0.06,y:0.06,z:0.06},null,null,0,TARGET_MARKER_ALPHA,null,0,true,null,null,z,47,null,null,null,null,TARGET_MARKER_COLOR,null));
    }
  }
  return objects;
}

/** @param {AeroColliderOverlaySettings} overlay @param {AeroGameplaySceneObject[]} objects @returns {AeroColliderOverlayVisual} */
function colliderOverlayVisual(overlay,objects){
  let coneCount=0,squareCount=0;
  for(const object of objects){if(object.kind==="collider_square")squareCount+=1;else if(object.kind==="tolerance_cone"&&object.aftermath&&"directionX" in object.aftermath)coneCount+=1;}
  return Object.freeze({visibleToleranceRange:overlay.visibleToleranceRange,visibleColliderRadius:overlay.visibleColliderRadius,colliderRadius:overlay.colliderRadius,directionToleranceDegrees:overlay.directionToleranceDegrees,coneCount,squareCount});
}

/**
 * r9y3j: one burst where the bomb was drawn at contact: the bomb icon's cell X/Y (VR flowRowY rows included)
 * and its Z at timeline time `atMs`, i.e. (beatCenterMs - atMs) ahead of the hit plane. Null outside the window.
 * @param {AeroGameplayFrame} frame @param {AeroBombExplosionEntry} entry @param {AeroRendererTuning} tuning @param {typeof defaultTestPresentationConfig} config @param {AeroFrameRowReach} reach
 */
function bombExplosionObject(frame,entry,tuning,config,reach){
  const elapsedMs=frame.nowMs-entry.atMs;if(!(elapsedMs>=0&&elapsedMs<=BOMB_EXPLOSION_MS))return null;
  /** @type {AeroRenderableTarget} */ const bomb={id:entry.eventId,kind:"bomb",hand:"neutral",family:"bomb",cell:entry.cell,cells:[],lane:null,beatCenterMs:entry.beatCenterMs};
  const base=targetPositions(frame,bomb,config,reach)[0]??flowCellPosition(frame,worldPositionForCell(entry.cell));if(!base)return null;
  const position={x:base.x,y:base.y,z:timestampToWorldZ(entry.beatCenterMs,entry.atMs,tuning.worldUnitsPerMs)},scale=tuning.bombScaleFactor;
  const visual=Object.freeze({eventId:entry.eventId,elapsedMs,durationMs:BOMB_EXPLOSION_MS});
  return sceneObject(`bomb-explosion:${entry.eventId}`,"bomb_explosion","obstacle",null,position,{x:scale,y:scale,z:scale},null,null,0,1,null,0,true,null,null,position.z,45,null,null,null,null,null,visual);
}
/** Strict bounded plain-data bomb explosion list: exact keys, unique ids, authored cell, finite non-negative times. @param {unknown} value */
function isValidBombExplosionList(value){
  if(!Array.isArray(value)||value.length>BOMB_EXPLOSION_MAX_ENTRIES)return false;
  const ids=new Set();
  return value.every((entry)=>{
    if(entry===null||typeof entry!=="object"||Array.isArray(entry)||Object.getPrototypeOf(entry)!==Object.prototype)return false;
    const keys=Reflect.ownKeys(entry),expected=["eventId","atMs","cell","beatCenterMs"];
    if(keys.length!==expected.length||!expected.every((key)=>keys.includes(key)))return false;
    const read=(key)=>{const descriptor=Object.getOwnPropertyDescriptor(entry,key);return descriptor&&descriptor.enumerable&&"value" in descriptor?descriptor.value:undefined;};
    const id=read("eventId"),atMs=read("atMs"),cell=read("cell"),beatCenterMs=read("beatCenterMs");
    if(typeof id!=="string"||id.length<1||id.length>128||ids.has(id))return false;ids.add(id);
    return typeof atMs==="number"&&Number.isFinite(atMs)&&atMs>=0&&Number.isInteger(cell)&&worldPositionForCell(cell)!==null&&typeof beatCenterMs==="number"&&Number.isFinite(beatCenterMs)&&beatCenterMs>=0;
  });
}
/** Validate a bounded, plain-data hazard contact events list. @param {unknown} value */
function isValidHazardContactList(value){
  if(!Array.isArray(value)||value.length>AFTERMATH_MAX_HAZARD_EVENTS)return false;
  return value.every((event)=>{
    if(event===null||typeof event!=="object"||Array.isArray(event)||Object.getPrototypeOf(event)!==Object.prototype)return false;
    const keys=Reflect.ownKeys(event);
    if(keys.length!==2||!keys.includes("eventId")||!keys.includes("atMs"))return false;
    const idDescriptor=Object.getOwnPropertyDescriptor(event,"eventId"),atDescriptor=Object.getOwnPropertyDescriptor(event,"atMs");
    return Boolean(idDescriptor&&"value" in idDescriptor&&typeof idDescriptor.value==="string"&&idDescriptor.value.length>=1&&idDescriptor.value.length<=128&&atDescriptor&&"value" in atDescriptor&&typeof atDescriptor.value==="number"&&Number.isFinite(atDescriptor.value)&&atDescriptor.value>=0);
  });
}

// a21gi: the assembly marks the final old-lane note(s) before a left/right lane turn with
// laneChangeFinal:{turn}. They draw as the ">>" double-chevron arrow pointing toward the turn,
// with three shrinking orbs trailing out on the turn side (Derrick, Dec 22 2026).
const LANE_CHANGE_ORBS=Object.freeze({first:.58,step:.2,sizes:Object.freeze([.17,.13,.09])});
/** @param {AeroRenderableTarget} target @returns {{turn:"left"|"right"}|null} */
function laneChangeFinalOf(target){const m=/** @type {{laneChangeFinal?:{turn?:unknown}}} */(target)?.laneChangeFinal;return m&&(m.turn==="left"||m.turn==="right")?/** @type {{turn:"left"|"right"}} */(m):null;}
// ppbpj: One-handed swaps a wrong-way turn hook for a jab (Derrick, Dec 25 2026). The jab keeps
// its own straight-note glyph; only the three orbs on the turn side lead the athlete into the turn.
// bxmym: with One-handed, a Flow final made an Any note is marked {any:true}: its circle plus the orbs.
/** @param {AeroRenderableTarget} target */
function laneChangeJab(target){return target.kind==="punch"&&target.family==="straight"||target.kind==="flow"&&/** @type {{laneChangeFinal?:{any?:unknown}}} */(target).laneChangeFinal?.any===true;}
/** @param {AeroRenderableTarget} target @param {AeroGameplaySceneObject} icon @param {{turn:"left"|"right"}} marker @param {string} role @param {string|null|undefined} color */
function laneChangeOrbObjects(target,icon,marker,role,color,pitch=1){
  // Keep the local gaps: the chevron reaches .43 and the first orb radius is .095.
  const sign=marker.turn==="right"?1:-1,scale=icon.scale.x,centerX=icon.position.x*pitch;
  return LANE_CHANGE_ORBS.sizes.map((size,i)=>{const offset=LANE_CHANGE_ORBS.first+i*LANE_CHANGE_ORBS.step,s=size*scale;
    return sceneObject(`${target.id}:lane-orb:${i}`,"icon",role,target.id,{x:centerX+sign*offset*scale,y:icon.position.y,z:icon.position.z},{x:s,y:s,z:s},null,ASSET.laneChangeOrb,0,icon.alpha,icon.state,null,icon.transparent,null,null,icon.sortDepth,10,null,null,icon.removal,null,color);});
}
