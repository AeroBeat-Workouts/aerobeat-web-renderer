// @ts-check

import * as pc from "playcanvas";
import { quietEngineEvents } from "./quiet-engine-events.js";
import { gloveGeometry, judgeToPresentationPoint, saberGeometry } from "@aerobeat/web-contracts/equipment-contracts";
import { isResolvedEquipmentPose } from "@aerobeat/web-contracts/equipment-pose-contracts";
import { isThemeDescriptor } from "@aerobeat/web-contracts/theme-contracts";
import { themeKitFloorLimits } from "@aerobeat/web-contracts/theme-kit-contracts";
import { defaultTestPresentationConfig, normalizeTestPresentationConfig } from "./test-presentation-config.js";
import { defaultGameplayCameraPose, gameplayCameraPoseArtifactFilename, gameplayCameraPoseArtifactMimeType, gameplayCameraPoseBounds, normalizeGameplayCameraPose, responsiveGameplayCameraFovDegrees, serializeGameplayCameraPose } from "./gameplay-camera-pose.js";
import { defaultGameplayVisualExperimentConfig, normalizeGameplayVisualExperimentConfig } from "./gameplay-visual-experiment-config.js";
import { PlayCanvasEnvironmentAssetOwner } from "./environment-asset-owner.js";
import { PlayCanvasGameplayAssetPreloader } from "./gameplay-asset-loader.js";
import { gameplayAssetMaterialRole, tintGloveTrim } from "./gameplay-assets.js";
import { createSingleDrawNote, singleDrawNoteAssets, syncSingleDrawNote } from "./note-single-draw.js";
import { normalizeIconAtlasData } from "./icon-atlas.js";
import { BOMB_EXPLOSION_PARTICLES, burstParticleLoopSeconds, burstParticleTimeUniform, createBurstParticleEntity, createBurstParticleMaterial, createBurstParticleMesh, SABER_CLASH_SPARKS } from "./burst-particles.js";
import { closestPointsBetweenSegments, nextSaberClashActive, SABER_BLADE_END_X, SABER_BLADE_START_X } from "./saber-clash.js";
import { createTransitionCueTimeline, sampleTransitionCue } from "./transition-cue-model.js";
import { TransitionSignComponent } from "./transition-sign-component.js";
import { laneSwitchTiming } from "./lane-switch-timing.js";
import { advanceEquipmentSwap, applyEquipmentSwap, createEquipmentSwapState, describeEquipmentSwap, equipmentSwapLeavingMode, keepEquipmentSwapLeaving, resetEquipmentSwapState, restoreEquipmentSwapFrame, settleEquipmentSwap } from "./equipment-swap.js";
import { mapNormalizedLandmarkToViewport, normalizeOverlaySurfaceDescriptor } from "./landmark-mapping.js";
import { AFTERMATH_CORPSE_DESATURATION, BOMB_EXPLOSION_MAX_ENTRIES, buildGameplaySceneModel, defaultRendererThemeTokens, gameplayWorldGrid, flatLaneGeometry, noteSpawnLeadMs, xrTrackJoinGeometry } from "./gameplay-scene-model.js";
import { colorTokenToRgba, defaultRendererVisualProfile, normalizeBackgroundProjection, normalizeRendererTheme, normalizeRendererVisualProfile, rendererTuningFromVisualProfile } from "./visual-profiles.js";

export const aeroPlayCanvasRendererServiceId="aero.renderer.playcanvas";
export const equipmentPoseContractsCommit="9544415ee5e42deaa4de99967c961d158d6720d7";
const cursorRoles=Object.freeze(["nose","left_wrist","right_wrist"]);
const equipmentRoles=Object.freeze(["left_wrist","right_wrist"]);
const equipmentModes=Object.freeze(["flow","boxing"]);
const gameplayCameraModes=Object.freeze(["flow","boxing"]);
const nativeTargetShadowAssets=new Set(["lane-change-arrow/double-chevron-v1","directional-arrow/rounded-outline-v1","any-note/outlined-circle-v1","guard/outlined-shield-v1","bomb/urchin-v1","wall/red-glass-v1","knee-target/hover-shell-strike-v1"]);
/** `?xrfov=0..1` on the page URL overrides the VR gameplay fixed foveation level (default 1; debug flag for Quest GPU trials, no UI). @returns {number|null} */
function foveationRequestedByUrl(){try{const v=new URLSearchParams(globalThis.location?.search??"").get("xrfov");if(v===null||v.trim()==="")return null;const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=1?n:null;}catch{return null;}}
/** `?shadows=1` on the page URL turns native shadows on (off by default; debug flag, no UI). @returns {boolean} */
function shadowsRequestedByUrl(){try{return new URLSearchParams(globalThis.location?.search??"").get("shadows")==="1";}catch{return false;}}
const flowSliceWarmupAssets=Object.freeze(["directional-arrow/rounded-outline-v1","any-note/outlined-circle-v1"]);
/** aerobeat-web-assembly-m5ix.10: one pooled entity per DISTINCT gameplay asset (live and Boxing/obstacle corpse) plus one
 *  feedback glyph and its four tier textures are built when the GLBs are ready, and their programs linked offscreen. This is
 *  per type, never per note: the pools still grow lazily to the live count and are reused for the rest of the song. */
/** Guidance bands per batched draw: the scene model caps song rows at 64 (target arrivals 24 + 16 continuations). */
const GUIDANCE_BATCH_CAPACITY=64;
/**
 * cg4q6: send only the band positions in use, not the whole 61 KB buffer (normals and UVs never change).
 * A buffer the GPU does not hold yet (first use, lost context) still takes the engine's full upload.
 * @param {import("playcanvas").VertexBuffer} buffer @param {Float32Array} positions @param {number} length
 */
function uploadBandPositions(buffer,positions,length){
  const {impl}=/** @type {{impl:{initialized:boolean,unlock:(source:object)=>void}}} */(/** @type {unknown} */(buffer));
  if(impl.initialized)impl.unlock({device:buffer.device,usage:buffer.usage,storage:positions.subarray(0,length)});else buffer.unlock();
}
const gameplayPoolPrewarm=Object.freeze({live:Object.freeze(["track/blue-glass-v1","any-note/outlined-circle-v1","directional-arrow/rounded-outline-v1","guard/outlined-shield-v1","bomb/urchin-v1","wall/red-glass-v1","knee-strike/grabber-v1","knee-strike/target-v1","knee-strike/trail-v1"]),aftermath:Object.freeze(["guard/outlined-shield-v1","wall/red-glass-v1","bomb/urchin-v1"]),feedbackTexts:Object.freeze(["Great","Good","Almost","Miss"])});
/** Spare notes and bombs for denser songs, so play rarely has to create one. */
const gameplayPoolSpares=Object.freeze({"any-note/outlined-circle-v1":8,"directional-arrow/rounded-outline-v1":16,"bomb/urchin-v1":6});
/** Spare sliced-note halves (two per cut), so a run of cuts does not create them in play. */
const gameplayAftermathSpares=Object.freeze({"directional-arrow/rounded-outline-v1":8,"any-note/outlined-circle-v1":8});
/** A timer is a real host task: promise-only checkpoints would still block XR updates. */
const yieldGameplayWarmup=()=>new Promise((resolve)=>setTimeout(resolve,0));
/** Stock forward AND shadow passes select/link their real programs before device.draw
 * activates/finalizes them. Collect those selected shaders without submitting draws.
 * This PlayCanvas 2.21 seam lives only inside one synchronous private composition.
 * @param {pc.AppBase} app @param {pc.LayerComposition} composition
 * @returns {Set<pc.Shader>}
 */
function prepareWarmupComposition(app,composition){
  const device=app.graphicsDevice,original=device.draw,shaders=new Set();
  const selection=["shader","shaderValid","shaderAsyncCompile"].map(key=>[key,Reflect.get(device,key)]);
  device.draw=function(){const shader=Reflect.get(device,"shader");if(shader)shaders.add(shader);};
  try{app.renderComposition(composition);}finally{device.draw=original;device.clearVertexBuffer?.();for(const [key,value] of selection)Reflect.set(device,key,value);}
  return shaders;
}
/** Give submitted stock links cooperative completion opportunities before normal
 * validation/reflection/draw. A WebGL2 queue fence is NOT link-success evidence;
 * only the later stock draw can establish usable programs. No blocking wait/finish.
 * @param {Set<pc.Shader>} shaders @param {()=>boolean} current
 * @returns {Promise<boolean>}
 */
async function waitWarmupPrograms(shaders,current){
  const pending=[...shaders].filter(shader=>!shader.ready),deadline=performance.now()+15000;
  if(!current())return false;
  if(pending.some(shader=>shader.failed))throw new Error("Gameplay warmup shader failed");
  const device=pending[0]?.device;
  if(device&&!Reflect.get(device,"extParallelShaderCompile")){
    const gl=/** @type {WebGL2RenderingContext|undefined} */(Reflect.get(device,"gl"));
    if(gl){
      if(typeof gl.fenceSync!=="function")throw new Error("Gameplay WebGL2 link fence unavailable");
      const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      if(!sync)throw new Error("Gameplay WebGL2 link fence allocation failed");
      try{
        gl.flush();
        while(true){
          await yieldGameplayWarmup();
          if(!current()||gl.isContextLost())return false;
          const status=gl.clientWaitSync(sync,0,0);
          if(status===gl.ALREADY_SIGNALED||status===gl.CONDITION_SATISFIED)break;
          if(status!==gl.TIMEOUT_EXPIRED)throw new Error("Gameplay WebGL2 link fence wait failed");
          if(performance.now()>deadline)throw new Error("Gameplay WebGL2 link fence timed out");
        }
      }finally{gl.deleteSync(sync);}
    }
  }else for(const shader of pending){
    while(!shader.ready){
      if(!current())return false;
      if(shader.failed)throw new Error("Gameplay warmup shader failed");
      if(shader.impl.isLinked(shader.device))break;
      if(performance.now()>deadline)throw new Error("Gameplay parallel shader warmup timed out");
      await yieldGameplayWarmup();
    }
  }
  return current();
}
const shaderStableColorProps=Object.freeze(["ambient","diffuse","specular","emissive","sheen","attenuation"]);
/** @type {WeakSet<object>} */
const shaderStableMaterials=new WeakSet();
/**
 * PlayCanvas 2.21 StandardMaterial colour getters set `_dirtyShader` on every read, and updateUniforms reads them, so every
 * material.update() (a tint or fade change) discards all shader variants and rebuilds them on the next render. On Quest that
 * is ~20 variant rebuilds per frame in a dense chart. Renderer-owned materials change shader-affecting state only through
 * PlayCanvas setters (which still mark the shader dirty) plus blendType and opacity, which are handled explicitly here;
 * colour reads no longer invalidate. Same programs, so identical pixels.
 * @template {import("playcanvas").Material} T @param {T} material @returns {T}
 */
function stabilizeShaderVariants(material){
  if(!(material instanceof pc.StandardMaterial)||shaderStableMaterials.has(material))return material;
  for(const name of shaderStableColorProps){const proto=Object.getOwnPropertyDescriptor(pc.StandardMaterial.prototype,name);if(!proto?.set)continue;const field=`_${name}`;Object.defineProperty(material,name,{configurable:true,enumerable:false,get(){return Reflect.get(this,field);},set:proto.set});}
  // Solid and fading need different programs. Keep each blend's variants when switching instead of rebuilding them: a cut or
  // missed note otherwise costs a long frame when its fade starts and again when its pooled slot is reused (66iaw).
  /** @type {Map<number,typeof material.variants>} */const otherBlends=new Map();
  const blend=Object.getOwnPropertyDescriptor(pc.Material.prototype,"blendType");
  if(blend?.get&&blend.set){const get=blend.get,set=blend.set;Object.defineProperty(material,"blendType",{configurable:true,enumerable:false,get,set(value){
    const before=get.call(this);set.call(this,value);const after=get.call(this);if(after===before)return;
    otherBlends.set(before,this.variants);this.variants=otherBlends.get(after)??new Map();otherBlends.delete(after);
    for(const mesh of this.meshInstances)mesh.clearShaders();
  }});}
  Object.defineProperty(material,"clearVariants",{configurable:true,enumerable:false,value(){otherBlends.clear();pc.StandardMaterial.prototype.clearVariants.call(this);}});
  // Opacity is only a uniform in 2.21, but its setter discards the variants whenever it enters or leaves 0 or 1.
  const opacity=Object.getOwnPropertyDescriptor(pc.StandardMaterial.prototype,"opacity");
  if(opacity?.set)Object.defineProperty(material,"opacity",{configurable:true,enumerable:false,get(){return Reflect.get(this,"_opacity");},set(value){Reflect.set(this,"_opacity",value);}});
  shaderStableMaterials.add(material);return material;
}
const bandVertex=new pc.Vec3();
/** Approved Flow saber (avatar prop, uniformly fitted to 0.75 reach): handle 41 x 56 mm,
 *  blade 21 mm across. Same in flat and VR. The halo keeps its old 1.875x blade ratio.
 *  The scored collider radius is separate and unchanged. */
const saberModel=Object.freeze({hiltRadius:0.0206,bladeRadius:0.0105,haloRadius:0.0197});
/** eixjv: pose-local blade endpoints (hilt tip, saber tip) for the clash test; read-only. */
const SABER_BLADE_LOCAL_START=new pc.Vec3(SABER_BLADE_START_X,0,0),SABER_BLADE_LOCAL_END=new pc.Vec3(SABER_BLADE_END_X,0,0);
/** Pooled entities never gain or lose render components after their first staging, so the tree walk runs once.
 * @type {WeakMap<object,any[]>} */
const renderComponentCache=new WeakMap();
/** @param {any} entity @returns {any[]} */
function renderComponentsOf(entity){let found=renderComponentCache.get(entity);if(!found){found=entity.findComponents?.("render")??[];if(found.length)renderComponentCache.set(entity,found);}return found;}
/** Skip writes of an unchanged transform: each one dirties the world matrix and mesh bounds for the next render. */
/** Shared no-op rejection handler (haptics pulses must not allocate a closure per pulse). */
const ignoreRejection=()=>{};
function setPositionIfChanged(entity,x,y,z){const p=entity.localPosition;if(!p||p.x!==x||p.y!==y||p.z!==z)entity.setLocalPosition(x,y,z);}
function setScaleIfChanged(entity,x,y,z){const s=entity.localScale;if(!s||s.x!==x||s.y!==y||s.z!==z)entity.setLocalScale(x,y,z);}
/** @type {WeakMap<object,{degrees:number,z:number,w:number}>} */
const appliedRoll=new WeakMap();
/** Z-only rotation; compares the live quaternion so lane posing or a warm-up in between is still overwritten. */
function setRollIfChanged(entity,degrees){const q=entity.localRotation,last=appliedRoll.get(entity);if(q&&last&&last.degrees===degrees&&q.x===0&&q.y===0&&q.z===last.z&&q.w===last.w)return;entity.setLocalEulerAngles(0,0,degrees);if(!q)return;const next=entity.localRotation;if(last){last.degrees=degrees;last.z=next.z;last.w=next.w;}else appliedRoll.set(entity,{degrees,z:next.z,w:next.w});}
/** @type {WeakMap<object,{degrees:number,y:number,w:number}>} */
const appliedYaw=new WeakMap();
/** Y-only rotation, compared with the live quaternion like setRollIfChanged. */
function setYawIfChanged(entity,degrees){const q=entity.localRotation,last=appliedYaw.get(entity);if(last&&last.degrees===degrees&&q.x===0&&q.z===0&&q.y===last.y&&q.w===last.w)return;entity.setLocalEulerAngles(0,degrees,0);const next=entity.localRotation;appliedYaw.set(entity,{degrees,y:next.y,w:next.w});}
const boxingCameraPresentations=Object.freeze(["boxing_collider","boxing_spatial_grid","boxing_lanes"]);
/** @param {string|null} presentation */
function gameplayCameraModeForPresentation(presentation){return boxingCameraPresentations.includes(presentation)?"boxing":presentation;}
// 0.0.60 F4: per-anchor dim for markers frozen by a tracking loss. The marker
// renders at this reduced alpha while its anchor is degraded; undimmed markers
// keep the historical alpha of 1 (byte-identical to the pre-F4 path).
export const CURSOR_LOST_DIM_ALPHA=0.45;
/** Active theme gameplay colours (m5ix.22): left/right note (hand) colours and the playfield (track glass) colour, uppercase `#RRGGBB`. @typedef {Readonly<{noteColors:Readonly<{left:string,right:string}>,playfieldColor:string}>} AeroGameplayTheme */
/** Theme-kit floor block used for the VR track join (metres): radius, top height and the track join at bearing 0. @typedef {Readonly<{radius:number,topHeight:number,trackJoin:Readonly<{bearing:number,width:number}>}>} AeroXrFloor */
/** VR rig: reference-space metres → presentation WU; optional hit-plane distance (m) from the body centre along facing. @typedef {Readonly<{position:Readonly<{x:number,y:number,z:number}>,yawDegrees:number,scale:number,hitPlaneDistanceM?:number}>} AeroXrRig */
/** Boxing gloves use the approved avatar lighting. Diffuse is a post-dye linear gain:
 *  0.42 x (ambient ~0.75 + 2 N.L) spans ~0.32-1.16x albedo, matching the avatar's .28-1.15x
 *  key/fill response under the 0.85 ambient + intensity-2 directional scene light. */
const GLOVE_LIT_GAIN_SRGB=Math.pow(.42,1/2.2);
/** Immersive (VR and AR) glove visual scale per (rig.scale / pose.scale): metres per glove-model unit (6vu.1, 223). */
const XR_GLOVE_VISUAL_SCALE=xrGloveMetresPerModelUnit();
/** Approved VR glove size (223, Derrick Dec 25): 1.5x the default-calibration glove, so 0.3 x 1.5 = 0.45 m per glove-model
 *  unit. Assembly derives the matching Boxing collider from the same value. @returns {number} */
export function xrGloveMetresPerModelUnit(){return .45;}
/** Controller grip -> glove (223). WebXR gripSpace: -Z runs along the handle toward the thumb, +X/-X out of the back of the
 *  right/left hand, +Y back along the arm. The glove model has its knuckles at -Z and the back of the hand at +Y, so knuckles
 *  go along the forearm: grip -Y tilted 30 deg toward grip -Z (a fist holds the Touch handle ~30 deg forward of the arm;
 *  assembly scripts/vr-boxing-kinematics.js gripOrientation). The back of the glove follows the back of the hand.
 *  = axisAngle(grip X, +30 deg) x {left [-.5,.5,.5,.5], right [-.5,-.5,-.5,.5]}. Right uses the mirrored model (local X scale -1). */
const XR_GRIP_TO_GLOVE=Object.freeze({left:Object.freeze([-.35355339,.35355339,.61237244,.61237244]),right:Object.freeze([-.35355339,-.35355339,-.61237244,.61237244])});
/** Glove-model point (Y, Z) that sits on the grip origin, the centroid of the curled fingers: inside the fist, behind the knuckles. */
const XR_GLOVE_FIST_CENTRE=Object.freeze({y:-.01,z:-.05});

// The GLB reuses the base texture for emission. Select cyan by its green + blue
// excess over red, not just brightness: white shell and dark webbing stay neutral.
// PlayCanvas evaluates getAlbedo before getEmission, so both share one sample.
const GLOVE_DIFFUSE_PS=tintGloveTrim?`
uniform vec3 material_diffuse;
uniform vec3 uAeroGloveDye;
vec3 aeroTrimGlow;
void getAlbedo() {
	dAlbedo = material_diffuse.rgb;
	aeroTrimGlow = vec3(0.0);
	#ifdef STD_DIFFUSE_TEXTURE
		vec3 base = {STD_DIFFUSE_TEXTURE_DECODE}(texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, textureBias)).{STD_DIFFUSE_TEXTURE_CHANNEL};
		float peak = max(base.g, base.b);
		float cyan = (min(base.g, base.b) - base.r) / max(.01, peak);
		float trim = smoothstep(.18, .40, cyan);
		vec3 glass = peak * uAeroGloveDye;
		dAlbedo *= mix(base, glass, trim);
		aeroTrimGlow = glass * trim;
	#endif
}
`:`
uniform vec3 material_diffuse;
uniform vec3 uAeroGloveDye;
void getAlbedo() {
	dAlbedo = material_diffuse.rgb;
	#ifdef STD_DIFFUSE_TEXTURE
		vec3 albedoTexture = {STD_DIFFUSE_TEXTURE_DECODE}(texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, textureBias)).{STD_DIFFUSE_TEXTURE_CHANNEL};
		float aeroMetal = 0.0;
		#if defined(LIT_METALNESS) && defined(STD_METALNESS_TEXTURE)
			aeroMetal = texture2DBias({STD_METALNESS_TEXTURE_NAME}, {STD_METALNESS_TEXTURE_UV}, textureBias).{STD_METALNESS_TEXTURE_CHANNEL};
		#endif
		float aeroPeak = max(albedoTexture.r, max(albedoTexture.g, albedoTexture.b));
		float aeroChroma = (aeroPeak - min(albedoTexture.r, min(albedoTexture.g, albedoTexture.b))) / max(.0001, aeroPeak);
		float aeroMask = smoothstep(.008, .045, aeroPeak) * (1.0 - smoothstep(.28, .55, aeroChroma)) * (1.0 - smoothstep(.18, .52, aeroMetal));
		float aeroValue = dot(albedoTexture, vec3(.2126, .7152, .0722));
		dAlbedo *= mix(albedoTexture, aeroValue * mix(vec3(.045), vec3(1.0), uAeroGloveDye), aeroMask);
	#endif
	#ifdef STD_DIFFUSE_VERTEX
		dAlbedo *= saturate(vVertexColor.{STD_DIFFUSE_VERTEX_CHANNEL});
	#endif
}
`;
const gloveResourceId="boxing-glove/boxing-glove-v1";
/** Correct the label, its cutout and its glow together on the instance clone.
 * PlayCanvas already flips face winding using the node's worldScaleSign.
 * @param {import('playcanvas').StandardMaterial} material */
function mirrorDecal(material){
  // The saber wordmark runs along the grip; its transverse axis is V.
  const vertical=material.name==="decal/aerobeat";
  for(const map of ["diffuseMap","opacityMap","emissiveMap"]){
    if(!material[map])continue;
    material[`${map}Tiling`].set(vertical?1:-1,vertical?-1:1);
    material[`${map}Offset`].set(vertical?0:1,vertical?1:0);
  }
  material.update();
}
/** @param {import('playcanvas').StandardMaterial} material */
function installGloveDye(material){
  const chunks=material.shaderChunks.glsl;
  if(chunks.get("diffusePS")===GLOVE_DIFFUSE_PS)return;
  chunks.set("diffusePS",GLOVE_DIFFUSE_PS);
  if(tintGloveTrim)chunks.set("emissivePS","void getEmission() { dEmission = aeroTrimGlow; }");
  material.shaderChunksVersion=pc.CHUNKAPI_2_8;
}
/** Obstacle walls read on every theme (#61): a denser body plus a bright rim along every box edge, Beat Saber style.
 * Same single draw per wall; the rim is computed in the fragment shader from the unit box's local position. */
const WALL_BODY_OPACITY=.62,WALL_RIM_WIDTH=.05;
/** @param {import('playcanvas').StandardMaterial} material */
function installWallRim(material){
  const chunks=material.shaderChunks.glsl;
  // The box only has corner vertices, so pass the signed local position and take abs() per fragment.
  chunks.set("litUserDeclarationVS","varying vec3 vAeroWallLocal;\nvarying vec3 vAeroWallScale;\n");
  chunks.set("litUserMainStartVS","vAeroWallLocal = vertex_position.xyz;\nvAeroWallScale = vec3(length(matrix_model[0].xyz), length(matrix_model[1].xyz), length(matrix_model[2].xyz));\n");
  chunks.set("litUserDeclarationPS","varying vec3 vAeroWallLocal;\nvarying vec3 vAeroWallScale;\nuniform vec3 uAeroWallRim;\n");
  chunks.set("litUserMainEndPS",`
    #if !defined(SHADOW_PASS) && !defined(PICK_PASS) && !defined(PREPASS_PASS)
    // One axis is ~0 on the face being drawn; the middle distance is the way to the nearest edge.
    // Distance (world units) to each pair of box faces; 0.47/0.5 are the authored half-extents.
    vec3 e = max((vec3(0.47, 0.47, 0.5) - abs(vAeroWallLocal)) * vAeroWallScale, 0.0);
    float edge = e.x + e.y + e.z - min(e.x, min(e.y, e.z)) - max(e.x, max(e.y, e.z));
    float rim = 1.0 - smoothstep(${(WALL_RIM_WIDTH*.45).toFixed(4)}, ${WALL_RIM_WIDTH.toFixed(4)}, edge);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uAeroWallRim, rim);
    gl_FragColor.a = mix(gl_FragColor.a, min(1.0, gl_FragColor.a / ${WALL_BODY_OPACITY.toFixed(2)}), rim);
    #endif
  `);
  material.setParameter("uAeroWallRim",new Float32Array([1,.3,.3]));
  material.update();
}
/** Glass emissive as a fraction of its diffuse (the authored mat/blue_glass ratio). */
const TRACK_GLASS_EMISSIVE_GAIN=.2;

// The pinned glass has no UVs. Use local X before XR widening or lane rotation.
// Install once before prewarm; the renderer shares one mutable uniform across its pool.
const FEVER_OFF=new Float32Array(2);
/** @param {import('playcanvas').StandardMaterial} material @param {Float32Array} signal @param {boolean} word */
function installFever(material,signal,word){
  const chunks=material.shaderChunks.glsl;
  chunks.set("litUserDeclarationVS","varying float vFeverX;\n");
  chunks.set("litUserMainStartVS",`vFeverX = vertex_position.x / ${word?"1.0":"4.2"} + 0.5;\n`);
  chunks.set("litUserDeclarationPS","varying float vFeverX;\nuniform vec2 uAeroFever;\n");
  chunks.set("litUserMainEndPS",`
    #if !defined(SHADOW_PASS) && !defined(PICK_PASS) && !defined(PREPASS_PASS)
    if (uAeroFever.x > 0.0) {
      vec3 wheel = fract(vFeverX + uAeroFever.y + vec3(0.0, 0.66667, 0.33333));
      vec3 rainbow = clamp(abs(wheel * 6.0 - 3.0) - 1.0, 0.0, 1.0);
      // Leave the dark stroke and the texture's alpha intact.
      float mask = ${word?"smoothstep(0.25, 0.7, max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)))":"1.0"};
      gl_FragColor.rgb = mix(gl_FragColor.rgb, 0.16 + 0.84 * rainbow, mask * uAeroFever.x);
    }
    #endif
  `);
  material.setParameter("uAeroFever",signal);
  material.update();
}
/** Authored mat/blue_glass linear base colour, emissive and opacity (track/blue-glass-v1 glTF factors); the join ramp copies the loaded glass and uses these only before it exists. */
const TRACK_GLASS_AUTHORED=Object.freeze({diffuse:Object.freeze([.1,.58,.92]),emissive:Object.freeze([.02,.116,.184]),opacity:.52});
/**
 * Strict gameplay-theme validation: exact keys, `#RRGGBB` (any case) stored uppercase. @param {unknown} value @returns {AeroGameplayTheme}
 */
function normalizeGameplayTheme(value){
  const fail=()=>{throw new TypeError("gameplay_theme_invalid");};
  if(!plainData(value))fail();
  const record=/** @type {Record<string,unknown>} */(value),keys=Reflect.ownKeys(record);
  if(keys.length!==2||!keys.includes("noteColors")||!keys.includes("playfieldColor"))fail();
  const notes=record.noteColors;if(!plainData(notes))fail();
  const noteRecord=/** @type {Record<string,unknown>} */(notes),noteKeys=Reflect.ownKeys(noteRecord);
  if(noteKeys.length!==2||!noteKeys.includes("left")||!noteKeys.includes("right"))fail();
  /** @param {unknown} color @returns {string} */
  const hex=(color)=>{if(typeof color!=="string"||!/^#[0-9a-f]{6}$/iu.test(color))fail();return /** @type {string} */(color).toUpperCase();};
  return Object.freeze({noteColors:Object.freeze({left:hex(noteRecord.left),right:hex(noteRecord.right)}),playfieldColor:hex(record.playfieldColor)});
}
/**
 * Theme-kit floor validation against themeKitFloorLimits; extra keys (elementId, shape, rotates...) are ignored. @param {unknown} value @returns {AeroXrFloor}
 */
function normalizeXrFloor(value){
  const fail=()=>{throw new TypeError("xr_floor_invalid");};
  if(value===null||typeof value!=="object"||Array.isArray(value))fail();
  const record=/** @type {Record<string,unknown>} */(value),join=/** @type {Record<string,unknown>|null} */(record.trackJoin!==null&&typeof record.trackJoin==="object"&&!Array.isArray(record.trackJoin)?record.trackJoin:null);
  if(!join)fail();const L=themeKitFloorLimits;
  /** @param {unknown} n @param {{min:number,max:number}} range @returns {number} */
  const within=(n,range)=>{if(typeof n!=="number"||!Number.isFinite(n)||n<range.min||n>range.max)fail();return /** @type {number} */(n);};
  const radius=within(record.radius,L.radius),topHeight=within(record.topHeight,L.topHeight),width=within(join?.width,L.trackJoinWidth);
  if(join?.bearing!==L.trackJoinBearing)fail();
  return Object.freeze({radius,topHeight,trackJoin:Object.freeze({bearing:L.trackJoinBearing,width})});
}
/** @type {WeakMap<AeroPlayCanvasRenderer,{offset:{x:number,y:number},lastTimeMs:number|null}>} */
const productionCameraStates=new WeakMap();
/** @type {WeakSet<AeroPlayCanvasRenderer>} */
const projectionReadyRenderers=new WeakSet();
const debugMovementIntents=Object.freeze(["forward","back","left","right","down","up"]);
const debugSpeedModes=Object.freeze(["normal","boost"]);
const debugMouseCaptureModes=Object.freeze(["pointer","fallback"]);
const debugKeyIntents=Object.freeze({KeyW:"forward",KeyS:"back",KeyA:"left",KeyD:"right",KeyQ:"down",KeyE:"up"});
const DEBUG_NORMAL_UNITS_PER_SECOND=3.5;
const DEBUG_BOOST_UNITS_PER_SECOND=12;
const DEBUG_MAX_DELTA_MS=100;
const XR_HUD_CANVAS_WIDTH=1024,XR_HUD_CANVAS_HEIGHT=384,XR_HUD_WIDTH_METRES=1;
/** Developer panel (athlete score dev mode): a monospace text panel to the right of the athlete's view. */
const XR_DEV_PANEL_CANVAS_WIDTH=1024,XR_DEV_PANEL_CANVAS_HEIGHT=768,XR_DEV_PANEL_WIDTH_METRES=0.8,XR_DEV_PANEL_MAX_LINES=18,XR_DEV_PANEL_MAX_CHARS=72;
/** Rig-local placement: 0.75 m right, 1.5 m up, 1.3 m ahead, turned 30 degrees to face the athlete. */
const XR_DEV_PANEL_POSITION=Object.freeze({x:0.75,y:1.5,z:-1.3}),XR_DEV_PANEL_YAW_DEGREES=-30;
/**
 * Draw the developer panel: translucent dark rectangle, left-aligned monospace lines.
 * @param {CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D} context
 * @param {readonly string[]} lines
 */
function drawXrDevPanelCanvas(context,lines){
  const width=XR_DEV_PANEL_CANVAS_WIDTH,height=XR_DEV_PANEL_CANVAS_HEIGHT,pad=24,size=30,step=40;
  context.clearRect(0,0,width,height);
  context.fillStyle="rgba(4,8,14,0.7)";context.fillRect(0,0,width,height);
  context.strokeStyle="rgba(160,240,255,0.6)";context.lineWidth=4;context.strokeRect(2,2,width-4,height-4);
  context.font=`${size}px ui-monospace, "DejaVu Sans Mono", Menlo, Consolas, monospace`;context.textAlign="left";context.textBaseline="top";
  lines.forEach((line,index)=>{context.fillStyle=index===0?"#9ff1ff":"#e8f6ff";context.fillText(line,pad,pad+index*step,width-2*pad);});
}
/**
 * The HUD/dev-panel context, optimized for getImageData on every changed text key,
 * or null where 2D drawing is unavailable.
 * @param {HTMLCanvasElement|OffscreenCanvas} canvas
 * @returns {CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D|null}
 */
function xrHudContext(canvas){return /** @type {CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D|null} */(/** @type {{getContext:(id:string,options:CanvasRenderingContext2DSettings)=>unknown}} */(canvas).getContext("2d",{willReadFrequently:true}));}
/**
 * Draw the HUD text: rounded translucent dark panel, centred white bold system-ui lines.
 * @param {CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D} context
 * @param {readonly string[]} lines
 * @param {"normal"|"countdown"} emphasis
 */
function drawXrHudCanvas(context,lines,emphasis){
  const width=XR_HUD_CANVAS_WIDTH,height=XR_HUD_CANVAS_HEIGHT,inset=8,radius=48;
  context.clearRect(0,0,width,height);
  context.fillStyle="rgba(8,12,20,0.72)";context.beginPath();
  context.moveTo(inset+radius,inset);context.arcTo(width-inset,inset,width-inset,height-inset,radius);context.arcTo(width-inset,height-inset,inset,height-inset,radius);context.arcTo(inset,height-inset,inset,inset,radius);context.arcTo(inset,inset,width-inset,inset,radius);context.closePath();context.fill();
  const sizes=lines.map((_,index)=>emphasis==="countdown"&&index===0?(lines.length===1?260:200):(lines.length>=4?56:lines.length===3?64:76));
  const gap=12,total=sizes.reduce((sum,size)=>sum+size,0)+gap*(lines.length-1);let y=(height-total)/2;
  context.fillStyle="#ffffff";context.textAlign="center";context.textBaseline="middle";
  lines.forEach((line,index)=>{const size=sizes[index];context.font=`bold ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;context.fillText(line,width/2,y+size/2,width-2*(inset+32));y+=size+gap;});
}
const DEBUG_TOUCH_TAP_MAX_MS=320;
const DEBUG_TOUCH_TAP_MAX_MOVE_PX=12;
const DEBUG_POSITION_BOUNDS=Object.freeze({x:40,yMin:-8,yMax:32,zMin:-72,zMax:32});
const PRODUCTION_CAMERA_MAX_DELTA_MS=100;
/** p1ril: flat Mixed Boxing<->Flow camera ease, in song milliseconds (presentation only). */
const GAMEPLAY_CAMERA_TWEEN_MS=300;
/** p1ril: a song-time step larger than this (or backward) is a seek or restart: land on the exact pose. */
const GAMEPLAY_CAMERA_TWEEN_MAX_STEP_MS=250;
/** @typedef {{position:{x:number,y:number,z:number},rotationEulerDegrees:{xPitch:number,yYaw:number,zRoll:number},projection:{verticalFovDegrees:number,nearClip:number,farClip:number}}} AeroCameraTweenPose */
/** @typedef {{mode:string|null,lastNowMs:number,active:boolean,startMs:number,progress:number,hasRendered:boolean,from:Float64Array,last:Float64Array,rendered:Float64Array,scratch:AeroCameraTweenPose}} AeroGameplayCameraTween */
/** Preallocated tween state; frames only write into these arrays/objects. @returns {AeroGameplayCameraTween} */
function createGameplayCameraTweenState(){return{mode:null,lastNowMs:NaN,active:false,startMs:0,progress:1,hasRendered:false,from:new Float64Array(9),last:new Float64Array(9),rendered:new Float64Array(9),scratch:{position:{x:0,y:0,z:0},rotationEulerDegrees:{xPitch:0,yYaw:0,zRoll:0},projection:{verticalFovDegrees:48,nearClip:.1,farClip:100}}};}
/** @param {number} t */
function easeInOutCubic(t){return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;}
/** Shortest-arc angle blend in degrees. @param {number} from @param {number} to @param {number} k */
function lerpDegrees(from,to,k){const d=((((to-from)%360)+540)%360)-180;return from+d*k;}
const GRID_COLUMN_PITCH=gameplayWorldGrid.columnX[1]-gameplayWorldGrid.columnX[0],GRID_ROW_PITCH=gameplayWorldGrid.rowY[0]-gameplayWorldGrid.rowY[1];
const GRID_LEFT=gameplayWorldGrid.columnX[0]-GRID_COLUMN_PITCH/2,GRID_RIGHT=gameplayWorldGrid.columnX.at(-1)+GRID_COLUMN_PITCH/2,GRID_TOP=gameplayWorldGrid.rowY[0]+GRID_ROW_PITCH/2,GRID_BOTTOM=gameplayWorldGrid.rowY.at(-1)-GRID_ROW_PITCH/2;
/** 0.0.92 lyof: grid framing constants for the responsive camera FOV. The 4x3 grid spans 4.0 WU
 *   wide (X=±1.5 → half-width 2.0) and 2.0 WU tall (rows y=0..2 → half-height 1.0); the camera
 *   sits at z=5 looking at the z=0 hit plane (dist 5). */
const RESPONSIVE_CAMERA_GRID=Object.freeze({dist:5,gridHalfWidth:2.75,gridHalfHeight:1.0});
const DEBUG_EQUIPMENT_PLANE_Z=.45,DEBUG_EQUIPMENT_PROJECTION_EPSILON=1e-6;

/** One assembly-owned renderer and PlayCanvas Application per connected game. */
export class AeroPlayCanvasRenderer {
  constructor(options={}){
    this.serviceId=aeroPlayCanvasRendererServiceId;
    this.contextAttributes=options.contextAttributes??{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:false};
    /** Native target/equipment shadows are off by default (Bead aerobeat-web-assembly-ircyr: Derrick, pending a webcam playtest).
     *  `options.shadows` (boolean) wins; otherwise the page URL flag `?shadows=1` turns them on. Read once: the light's
     *  shader key never changes mid-session, so no program recompiles mid-song. @type {boolean} */
    this.shadowsEnabled=typeof options.shadows==="boolean"?options.shadows:shadowsRequestedByUrl();
    this.canvas=null;this.app=null;this.appStarted=false;this.cameraEntity=null;/** @type {import("playcanvas").Entity|null} Hosted mode: the gameplay world root under the host's XR rig. */ this.hostedWorldRoot=null;/** @type {{rig:import("playcanvas").Entity,parked:boolean,sceneKept?:boolean,flat:{lanePitch?:number,equipmentGroup?:import("playcanvas").Entity,scale:number,rigY:number,lane:ReturnType<typeof flatLaneGeometry>|null,hitPlaneDistanceM?:number,anchor:{x:number,y:number,z:number},restore:{position:import("playcanvas").Vec3,euler:import("playcanvas").Vec3,fov:number},offUpdate:()=>void}|null,restore:{gammaCorrection:number,toneMapping:number,ambient:import("playcanvas").Color,exposure:number}}|null} */ this.hosted=null;this.fixedCamera=null;/** @type {{presenting:boolean,hosted?:boolean,requestedMode?:string,effectiveMode?:string|null,environmentBlendMode?:string|null,restoreClearColor?:import("playcanvas").Color|null,rejectStart?:((error:Error)=>void)|null,space:string|null,rig:any,fade?:any,onFrame:((info:{frame:unknown,timestampMs:number})=>void)|null,onEnd:(()=>void)|null,offUpdate:(()=>void)|null,offEnd:(()=>void)|null}|null} */ this.xr=null;/** @type {{lines:readonly string[],emphasis:"normal"|"countdown"}|null} */ this.xrHudRequest=null;/** @type {{entity:import("playcanvas").Entity,material:import("playcanvas").StandardMaterial,texture:import("playcanvas").Texture,canvas:HTMLCanvasElement|OffscreenCanvas,drawnKey:string}|null} */ this.xrHud=null;/** @type {{lines:readonly string[]}|null} */ this.xrDevPanelRequest=null;/** @type {{entity:import("playcanvas").Entity,material:import("playcanvas").StandardMaterial,texture:import("playcanvas").Texture,canvas:HTMLCanvasElement|OffscreenCanvas,drawnKey:string}|null} */ this.xrDevPanel=null;this.gameplayGridLayer=null;this.gameplayGuidanceLayer=null;this.gameplayTargetLayer=null;this.gameplayHazardGlowLayer=null;this.gameplayColliderOverlayLayer=null;this.flowColliderOverlayLayer=null;this.shadowReceiverLayer=null;/** @type {{renderer:any,restore:()=>void}|null} */ this.emptyLayerSkip=null;this.pool=[];this.guidanceBatches=new Map();this.assetPools=new Map();this.assetPoolGeneration=-1;this.aftermathAssetPools=new Map();this.assetMaterials=new WeakMap();this.singleDrawNotes=new WeakMap();this.singleDrawMeshes=new Map();this.kneeTrailSources=new WeakMap();this.materialStates=new WeakMap();this.markerPool=[];this.markerPoolMode="none";this.equipmentPools=new Map();this.equipmentPoseRoots=new Map();this.equipmentGlbEntities=new Map();this.equipmentPrimitiveChildren=new Map();this.feedbackPool=[];this.feedbackTextures=new Map();this.activeCount=0;this.overlayEntities=[];this.entityMaterials=new WeakMap();this.ownedMaterials=new Set();this.sliceVariantMaterials=new Map();this.materialUidCounter=0;this.flowSliceWarmupGeneration=-1;this.flowSliceWarmupFailedGeneration=-1;this.hazardGlowEntity=null;this.hazardGlowMaterial=null;/** @type {{entity:import("playcanvas").Entity,meshInstance:import("playcanvas").MeshInstance}[]} r9y3j: fixed bomb-burst slots, built at load. */ this.bombExplosionPool=[];/** @type {{entity:import("playcanvas").Entity,meshInstance:import("playcanvas").MeshInstance}|null} eixjv: one looping spark emitter, built at load. */ this.saberClashEmitter=null;/** eixjv: clash state, updated in place every staged frame (world-space closest-point midpoint). */ this.saberClash={active:false,x:0,y:0,z:0};/** Preallocated clash scratch: blade endpoints and closest points in world space. */ this.saberClashScratch={p1:new pc.Vec3(),q1:new pc.Vec3(),p2:new pc.Vec3(),q2:new pc.Vec3(),a:new pc.Vec3(),b:new pc.Vec3()};this.shadowLightEntity=null;
    this.iconAtlasData=null;this.iconEntries=new Map();this.iconTexture=null;this.iconAtlasError=null;this.atlasRestorePending=false;
    this.feverSignal=new Float32Array(2);
    /** Last primitive-material inputs, so an unchanged frame builds no state record. @type {WeakMap<object,any>} */
    this.appliedMaterialInputs=new WeakMap();
    this.feedbackTextVisible=true;
    /** @type {import("playcanvas").Layer|null} */ this.hitWordLayer=null;
    /** Current frame's word-only staging, retained for paused visibility changes. @type {{object:import("./gameplay-scene-model.js").AeroGameplaySceneObject,drawOrder:number,trackY:number}[]} */ this.feedbackTextFrame=[];
    this.transitionCueTimeline=createTransitionCueTimeline([]);
    /** Since the cue timeline was set: shortest real note spawn lead (unclipped, and clipped at song start) and every ">>" final note seen.
     * @type {{leadMs:number|null,clippedLeadMs:number|null,finals:Map<string,{turn:string,ms:number}>}} */ this.laneSwitchSeen={leadMs:null,clippedLeadMs:null,finals:new Map()};
    /** @type {TransitionSignComponent|null} */ this.transitionSign=null;
    /** Native lane parent only; environment, world rig and camera never enter it. @type {pc.Entity|null} */ this.gameplayLaneRoot=null;
    /** Hosted-world lifecycle counters (m5ix.19): full builds, cheap reuses of a parked world, and own Applications created. */ this.hostedWorldBuilds=0;this.hostedWorldReuses=0;this.applicationsCreated=0;
    this.state="unsupported";this.contextLost=false;this.destroyed=false;this.errorMessage=null;this.frameCount=0;this.drawCount=0;this.contextRestoreCount=0;
    this.widthCssPx=0;this.heightCssPx=0;this.devicePixelRatio=1;this.renderScale=1;this.theme=defaultRendererThemeTokens;this.visualProfile=defaultRendererVisualProfile;this.visualScales=null;this.tuning=rendererTuningFromVisualProfile(this.visualProfile);this.testPresentationConfig=defaultTestPresentationConfig;this.gameplayVisualExperimentConfig=defaultGameplayVisualExperimentConfig;/** @type {Readonly<Record<string,ReturnType<typeof normalizeGameplayCameraPose>>>} */ this.gameplayCameraPoses=Object.freeze({});/** @type {string|null} */ this.activeGameplayCameraMode=null;this.productionCameraNow=typeof options.now==="function"?options.now:()=>globalThis.performance?.now?.()??Date.now();productionCameraStates.set(this,{offset:{x:0,y:0},lastTimeMs:null});/** @type {AeroGameplayCameraTween} */ this.gameplayCameraTween=createGameplayCameraTweenState();/** thxi4: Flow<->Boxing equipment swap (presentation only). */ this.equipmentSwap=createEquipmentSwapState();
    /** @type {AeroGameplayTheme|null} Element configuration: kept across detach/attach and hosted park/reuse. */ this.gameplayTheme=null;
    /** @type {AeroXrFloor|null} Element configuration: the theme floor for the VR track join. */ this.xrFloor=null;
    /** @type {AeroXrRig|null} The latest accepted VR rig (cleared when presentation ends). */ this.xrRigState=null;
    /** @type {{source:import("./gameplay-scene-model.js").AeroRendererThemeTokens,gameplay:AeroGameplayTheme,tokens:import("./gameplay-scene-model.js").AeroRendererThemeTokens}|null} */ this.effectiveThemeCache=null;
    this.themeId="aero.theme.default";this.themeVersion="1";this.themeHash="theme-default";this.background=normalizeBackgroundProjection(null);this.lastModel=null;this.sceneDiagnostics=emptySceneDiagnostics();
    /** @type {{instanceCount:number,assetId:string,roles:readonly string[],depthTest:boolean,depthWrite:boolean,sourceMode?:string}} */
    this.cursorDiagnostics=Object.freeze({instanceCount:0,assetId:"athlete-marker/sphere-v1",roles:Object.freeze([]),depthTest:true,depthWrite:true});
    /** @type {{instanceCount:number,roles:readonly string[],modes:readonly string[],depthTest:boolean,depthWrite:boolean,assetMode?:string}} */
    this.equipmentDiagnostics=Object.freeze({instanceCount:0,roles:Object.freeze([]),modes:Object.freeze([]),depthTest:true,depthWrite:false});
    this.debugEnabled=false;this.debugCameraAuthoringInputEnabled=true;this.debugYaw=defaultGameplayCameraPose.rotationEulerDegrees.yYaw*Math.PI/180;this.debugPitch=defaultGameplayCameraPose.rotationEulerDegrees.xPitch*Math.PI/180;this.debugPosition={...defaultGameplayCameraPose.position};this.debugProjection={...defaultGameplayCameraPose.projection};this.debugListeners=[];
    this.debugNow=typeof options.now==="function"?options.now:()=>globalThis.performance?.now?.()??Date.now();this.debugLastFrameTimeMs=null;
    this.debugKeyboardIntents=new Set();this.debugDomIntents=new Set();this.debugShiftActive=false;this.debugGuiSpeedMode="normal";this.debugCaptureMode="none";this.debugTouchToggle=null;this.debugTouchDrag=null;
    this.debugCaptureCursor=null;this.debugCaptureReleasePending=null;this.debugPointerLockRequest=null;this.debugReleaseListener=null;this.debugReleaseWaiters=[];
    this.gameplayAssetLoader=options.gameplayAssetLoader??new PlayCanvasGameplayAssetPreloader({fetch:options.fetch,baseUrl:options.gameplayAssetBaseUrl});this.gameplayAssetLoadPromise=null;
    /** Standalone apps waiting for a model to finish unpacking; call one to close it now. @type {Set<()=>void>} */
    this.closingApps=new Set();
    /** @type {{app:pc.AppBase,generation:number,pending:boolean,promise:Promise<boolean>|null}|null} */
    this.gameplayPoolPrewarmTask=null;this.gameplayPoolPrewarmGeneration=-1;this.gameplayPoolPrewarmError=null;this.pooledProgramWarmupCount=0;
    this.environmentOwner=options.environmentOwner??new PlayCanvasEnvironmentAssetOwner({fetch:options.fetch,decodeImage:options.environmentDecodeImage,createSphere:options.environmentCreateSphere,locationHref:options.locationHref});this.environmentLoadPromise=null;
    this.onContextLost=(event)=>{event.preventDefault();this.resetProductionCameraParallax();this.contextLost=true;projectionReadyRenderers.delete(this);this.state="context_lost";this.atlasRestorePending=Boolean(this.iconAtlasData);this.disposeTransitionSign();this.iconTexture?.destroy();this.iconTexture=null;this.destroyInstantiatedPools();this.environmentOwner.handleContextLost();this.gameplayAssetLoader.handleContextLost();};
    this.onContextRestored=()=>{if(this.destroyed||!this.app)return;this.resetProductionCameraParallax();this.contextLost=false;projectionReadyRenderers.delete(this);this.contextRestoreCount+=1;this.state="ready";this.gameplayAssetLoadPromise=this.gameplayAssetLoader.preload(this.app).then(async(result)=>{if(result.state!=="ready")return result;await this.prewarmGameplayPools();return this.describeGameplayAssets();});this.environmentLoadPromise=this.environmentOwner.restore(this.app);};
  }
  /** Parent of every gameplay entity: app.root, or (hosted) the world root under the host's XR rig. @returns {import("playcanvas").Entity} */
  /** The PlayCanvas module this renderer draws with. A host scene for attachHosted must be created with it. */
  get playcanvas(){return pc;}
  get worldRoot(){return /** @type {import("playcanvas").Entity} */(this.hostedWorldRoot??this.app?.root);}
  /** Native lane coordinates only. The static world/environment/camera stay outside. @returns {pc.Entity} */
  get gameplayRoot(){if(!this.gameplayLaneRoot){this.gameplayLaneRoot=new pc.Entity('aero-gameplay-lane',this.app);this.worldRoot.addChild(this.gameplayLaneRoot);}return this.gameplayLaneRoot;}
  /** Rotate real lane geometry about the caller's calibrated body pivot. No world/head movement.
   * @param {Readonly<{pivot:Readonly<{x:number,y:number,z:number}>,yawDegrees:number}>} [lane]
   */
  applyGameplayLaneFrame(lane){
    const pivot=lane?.pivot??{x:0,y:0,z:0},yaw=lane?.yawDegrees??0;
    if((lane!==undefined&&(!lane||!lane.pivot||typeof lane.yawDegrees!=='number'))||![pivot.x,pivot.y,pivot.z,yaw].every(Number.isFinite))throw new TypeError('Gameplay lane frame invalid');
    if(!this.app)return;const root=this.gameplayRoot,a=yaw*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    // Every write dirties the whole lane subtree, so identical poses are not written again (aerobeat-web-assembly-cg4q6).
    setPositionIfChanged(root,pivot.x-c*pivot.x-s*pivot.z,0,pivot.z+s*pivot.x-c*pivot.z);setYawIfChanged(root,yaw);setScaleIfChanged(root,1,1,1);
  }
  destroyGameplayLaneRoot(){this.gameplayLaneRoot?.destroy();this.gameplayLaneRoot=null;this.guidanceBatches=new Map();}
  attach(canvas,options=this.contextAttributes){
    if(this.destroyed)return this.describe();
    if(this.canvas===canvas&&this.app)return this.describe();
    this.detach();for(const close of [...this.closingApps])close();this.canvas=canvas;this.contextAttributes=options;projectionReadyRenderers.delete(this);
    canvas.addEventListener("webglcontextlost",this.onContextLost);canvas.addEventListener("webglcontextrestored",this.onContextRestored);
    try{
      this.app=new pc.Application(canvas,{graphicsDeviceOptions:{...options,alpha:true}});this.applicationsCreated+=1;
      this.app.scene.ambientLight=new pc.Color(0.85,0.88,0.95);
      this.app.scene.exposure=1;
      this.cameraEntity=new pc.Entity("aero-athlete-camera",this.app);
      this.cameraEntity.addComponent("camera",{clearColor:new pc.Color(0,0,0,0),clearColorBuffer:true,clearDepthBuffer:true,fov:defaultGameplayCameraPose.projection.verticalFovDegrees,nearClip:defaultGameplayCameraPose.projection.nearClip,farClip:defaultGameplayCameraPose.projection.farClip});
      this.app.root.addChild(this.cameraEntity);this.createGameplayLayers();try{this.createShadowLight();}catch(e){console.warn("shadow light disabled:",String(e));}this.resetDebugCamera();
      if(this.iconAtlasData)this.createAtlasTexture();
      this.app.requestAnimationFrame=()=>{};
      this.gameplayAssetLoadPromise=this.gameplayAssetLoader.preload(this.app).then(async(result)=>{if(result.state!=="ready")return result;await this.prewarmGameplayPools();return this.describeGameplayAssets();});this.environmentLoadPromise=this.environmentOwner.attach(this.app);
      this.state="ready";this.errorMessage=null;
      if(this.widthCssPx||this.heightCssPx)this.applySize();
    }catch(error){this.fail(error);}
    return this.describe();
  }
  /**
   * Hosted mode (VR menu -> song in one scene): build the gameplay world inside another PlayCanvas
   * application instead of creating one. Every gameplay entity goes under a world root that is a
   * child of the host's XR rig (the camera's parent, reference-space metres); setXrRig places that
   * root so presentation space maps onto the athlete exactly as the standalone VR rig does. The host
   * owns the canvas, the camera, the frame loop and the XR session: this renderer never ticks, sizes
   * or clears, and startXrPresentation joins the host's running session instead of requesting one.
   * The gameplay layers and shadow light join the host's composition and camera; the gameplay
   * photosphere is not loaded (the host's world stays). detach() returns everything to the host.
   * @param {{app:import("playcanvas").AppBase,camera:import("playcanvas").Entity,parent?:import("playcanvas").Entity}} host
   */
  attachHosted(host){
    if(this.destroyed)return this.describe();
    const app=host?.app,camera=host?.camera,rig=host?.parent??camera?.parent;
    if(!app||!camera?.camera||!rig)throw new TypeError("hosted_renderer_requires_app_camera_rig");
    // One engine copy per scene: the host must be built with this renderer's PlayCanvas (see playcanvas).
    if(!(app instanceof pc.AppBase)||!(rig instanceof pc.Entity))throw new TypeError("hosted_renderer_engine_mismatch");
    // A parked world in this same application comes back as it was: no allocation, no shader work (m5ix.19/.20).
    if(this.hosted?.parked&&this.app===app&&app.graphicsDevice&&this.hostedWorldRoot){this.unparkHosted(camera,rig);return this.describe();}
    // detach() resets per-attachment settings; hosting keeps the ones the game already chose.
    const keep={test:this.testPresentationConfig,experiment:this.gameplayVisualExperimentConfig,poses:this.gameplayCameraPoses};
    this.detach({finishUnpacking:true});projectionReadyRenderers.delete(this);
    this.testPresentationConfig=keep.test;this.gameplayVisualExperimentConfig=keep.experiment;this.gameplayCameraPoses=keep.poses;
    try{
      const cam=camera.camera,scene=app.scene;
      this.hosted={rig,parked:false,flat:null,restore:{gammaCorrection:cam.gammaCorrection,toneMapping:cam.toneMapping,ambient:scene.ambientLight.clone(),exposure:scene.exposure}};this.hostedWorldBuilds+=1;
      // Gameplay materials are authored for the standalone camera's sRGB output and ambient light.
      cam.gammaCorrection=pc.GAMMA_SRGB;cam.toneMapping=pc.TONEMAP_LINEAR;scene.ambientLight=new pc.Color(0.85,0.88,0.95);scene.exposure=1;
      this.app=app;this.canvas=/** @type {HTMLCanvasElement} */(app.graphicsDevice.canvas);this.cameraEntity=camera;this.appStarted=true;
      const root=new pc.Entity("aero-gameplay-world",app);rig.addChild(root);this.hostedWorldRoot=root;
      this.createGameplayLayers();try{this.createShadowLight();}catch(e){console.warn("shadow light disabled:",String(e));}
      if(this.iconAtlasData)this.createAtlasTexture();
      this.gameplayAssetLoadPromise=this.gameplayAssetLoader.preload(app).then(async(result)=>{if(result.state!=="ready")return result;await this.prewarmGameplayPools();return this.describeGameplayAssets();});this.environmentLoadPromise=Promise.resolve(this.environmentOwner.describe());
      this.state="ready";this.errorMessage=null;
    }catch(error){this.fail(error);}
    return this.describe();
  }
  /**
   * Close the standalone app. Its models unpack one at a time, and closing mid-model leaves that model's images
   * without a loader: one console error each. So let that model finish, for at most ten seconds.
   * @param {import("playcanvas").AppBase} app @param {Promise<void>|null} unpacking
   */
  closeStandaloneApp(app,unpacking){
    const close=()=>{if(!this.closingApps.delete(close))return;clearTimeout(timer);try{app.destroy();}catch{}};
    const timer=unpacking?setTimeout(close,10000):undefined;
    this.closingApps.add(close);if(unpacking)void unpacking.then(close);else close();
  }
  /** @param {{finishUnpacking?:boolean}} [options] finishUnpacking: another app takes over, so a model being unpacked may finish first. */
  detach({finishUnpacking=false}={}){
    this.setFever(false);
    // A parked world whose host application was destroyed (e.g. the menu rebuilt for another theme) is only forgotten.
    if(this.hosted&&!this.app?.graphicsDevice){this.forgetHostedWorld();return this.detach({finishUnpacking});}
    this.stopHostedFlat();
    if(this.hosted&&this.xr)this.finishXrPresentation(this.xr);else{const state=this.xr;void this.endXrPresentation();if(state)this.finishXrPresentation(state);}this.destroyXrHud();this.xrHudRequest=null;this.destroyXrDevPanel();this.xrDevPanelRequest=null;this.setDebugCameraEnabled(false);this.debugCameraAuthoringInputEnabled=true;
    if(this.canvas){this.canvas.removeEventListener("webglcontextlost",this.onContextLost);this.canvas.removeEventListener("webglcontextrestored",this.onContextRestored);}
    this.disposeTransitionSign();this.destroyInstantiatedPools();this.destroyHazardGlow();this.destroyBombExplosionPool();this.destroySaberClashEmitter();this.destroyShadowLight();this.destroyGameplayLaneRoot();this.environmentOwner.dispose();this.environmentLoadPromise=null;const unpacking=finishUnpacking?this.gameplayAssetLoader.unpacking?.()??null:null;this.gameplayAssetLoader.dispose();this.gameplayAssetLoadPromise=null;for(const material of this.ownedMaterials)material.destroy();this.ownedMaterials.clear();this.materialStates=new WeakMap();
    const app=this.app,hosted=this.hosted;this.removeGameplayLayers();if(hosted){const cam=this.cameraEntity?.camera;if(cam){cam.gammaCorrection=hosted.restore.gammaCorrection;cam.toneMapping=hosted.restore.toneMapping;}if(app){app.scene.ambientLight=hosted.restore.ambient;app.scene.exposure=hosted.restore.exposure;}try{this.hostedWorldRoot?.destroy();}catch{}}this.hosted=null;this.hostedWorldRoot=null;this.app=null;this.appStarted=false;this.cameraEntity=null;this.pool=[];this.guidanceBatches=new Map();this.assetPools=new Map();this.markerPool=[];this.markerPoolMode="none";this.equipmentPools=new Map();this.equipmentPoseRoots=new Map();this.equipmentGlbEntities=new Map();this.equipmentPrimitiveChildren=new Map();this.feedbackPool=[];this.feedbackTextures=new Map();this.overlayEntities=[];this.iconTexture=null;this.atlasRestorePending=false;this.activeCount=0;this.sceneDiagnostics=emptySceneDiagnostics();this.cursorDiagnostics=Object.freeze({instanceCount:0,assetId:"athlete-marker/sphere-v1",roles:Object.freeze([]),depthTest:true,depthWrite:true});this.equipmentDiagnostics=Object.freeze({instanceCount:0,roles:Object.freeze([]),modes:Object.freeze([]),depthTest:true,depthWrite:false});
    if(app&&!hosted)this.closeStandaloneApp(app,unpacking);
    this.canvas=null;this.contextLost=false;projectionReadyRenderers.delete(this);this.testPresentationConfig=defaultTestPresentationConfig;this.gameplayVisualExperimentConfig=defaultGameplayVisualExperimentConfig;this.gameplayCameraPoses=Object.freeze({});this.activeGameplayCameraMode=null;this.settleGameplayCameraTween(true);this.resetProductionCameraParallax();if(!this.destroyed)this.state="unsupported";return this.describe();
  }
  /** 0.0.90 (htsg): renderScale scales the BACKING-STORE resolution only.
   *   Effective DPR = min(dprCap, devicePixelRatio) × renderScale, floored at 0.25.
   *   CSS-pixel sizing, world geometry, and the scene model are untouched. */
  resize(size){if(!this.canvas||this.destroyed)return this.describe();this.widthCssPx=finiteNonNegative(size.widthCssPx);this.heightCssPx=finiteNonNegative(size.heightCssPx);const cap=Math.max(1,Math.min(size.maxDevicePixelRatio??this.tuning.dprCap,this.tuning.dprCap));const baseDpr=Math.max(0.1,Math.min(Number.isFinite(size.devicePixelRatio)?size.devicePixelRatio:1,cap));this.renderScale=Number.isFinite(size.renderScale)?Math.max(0.25,Math.min(size.renderScale,1)):1;this.devicePixelRatio=baseDpr*this.renderScale;this.applySize();return this.describe();}
  applySize(){if(!this.canvas||this.xr?.presenting||this.hosted)return;const width=Math.max(1,Math.round(this.widthCssPx*this.devicePixelRatio)),height=Math.max(1,Math.round(this.heightCssPx*this.devicePixelRatio));this.canvas.style.width=`${this.widthCssPx}px`;this.canvas.style.height=`${this.heightCssPx}px`;this.canvas.width=width;this.canvas.height=height;if(this.app){this.app.setCanvasFillMode(pc.FILLMODE_NONE,this.widthCssPx,this.heightCssPx);this.app.setCanvasResolution(pc.RESOLUTION_FIXED,width,height);this.app.graphicsDevice.resizeCanvas(width,height);}}
  setTheme(descriptor){if(this.destroyed)return this.describe();const normalized=normalizeRendererTheme(descriptor);const accepted=isThemeDescriptor(descriptor)&&normalized!==defaultRendererThemeTokens;this.theme=normalized;this.themeId=accepted?descriptor.id:"aero.theme.default";this.themeVersion=accepted?descriptor.themeVersion:"1";this.themeHash=accepted?descriptor.contentHash.value:"theme-default";return this.describe();}
  /**
   * The active theme's gameplay colours (m5ix.22). Note shapes stay AeroBeat's; `noteColors.left/right` become the hand
   * colours everywhere (live notes/punches, knee pads, corpses, sabers/gloves, wrist markers, collider volume) and take
   * precedence over setTheme's hand colours; `playfieldColor` tints the track glass (the lane edges keep their authored
   * colour). `null` restores the renderer defaults. Kept across detach/attach and hosted park/reuse.
   * @param {{noteColors:{left:string,right:string},playfieldColor:string}|null} theme Exact keys, `#RRGGBB` in any case.
   * @returns {ReturnType<AeroPlayCanvasRenderer["describe"]>}
   */
  setGameplayTheme(theme){const normalized=theme===null?null:normalizeGameplayTheme(theme);if(!this.destroyed){this.gameplayTheme=normalized;this.prepareTransitionSign();}return this.describe();}
  /**
   * The theme floor for the VR track join (m5ix.22): the theme-kit `floor` block in metres. Extra keys are ignored.
   * While XR is presenting with a rig `hitPlaneDistanceM`, the track runs down a ramp onto this floor's north edge.
   * Flat rendering is unaffected. `null` clears it. Kept across detach/attach and hosted park/reuse.
   * @param {{radius:number,topHeight:number,trackJoin:{bearing:number,width:number}}|null} floor
   * @returns {ReturnType<AeroPlayCanvasRenderer["describe"]>}
   */
  setXrFloor(floor){const normalized=floor===null?null:normalizeXrFloor(floor);if(!this.destroyed)this.xrFloor=normalized;return this.describe();}
  /** setTheme's tokens with the gameplay theme's note colours as the hand colours. @returns {import("./gameplay-scene-model.js").AeroRendererThemeTokens} */
  effectiveThemeTokens(){const gameplay=this.gameplayTheme;if(!gameplay)return this.theme;if(this.effectiveThemeCache?.source===this.theme&&this.effectiveThemeCache.gameplay===gameplay)return this.effectiveThemeCache.tokens;const tokens=Object.freeze({...this.theme,leftHandColor:gameplay.noteColors.left,rightHandColor:gameplay.noteColors.right});this.effectiveThemeCache={source:this.theme,gameplay,tokens};return tokens;}
  /** VR track join geometry while XR presents with a floor and a rig hit-plane distance, else null. */
  currentXrTrackJoin(){return this.xr?.presenting?xrTrackJoinGeometry(this.xrFloor,this.xrRigState):null;}
  setTuning(value){return this.importTuning(value);}
  importTuning(value){if(this.destroyed)return this.describe();this.visualProfile=normalizeRendererVisualProfile(value);this.tuning=rendererTuningFromVisualProfile(this.visualProfile,this.visualScales);return this.describe();}
  setVisualScales(scales){if(scales===null||scales===undefined)this.visualScales=null;else if(typeof scales==="object"){const record=Object.create(null);for(const key of Object.keys(/** @type {Record<string,unknown>} */(scales)))record[key]=/** @type {Record<string,unknown>} */(scales)[key];this.visualScales=record;}else throw new TypeError("Visual scales must be a plain percent record or null");for(const key of["noteScalePercent","obstacleScalePercent","bombScalePercent","markerScalePercent"]){const raw=this.visualScales?.[key];if(raw!==undefined&&(!Number.isFinite(Number(raw))||Number(raw)<10||Number(raw)>200))throw new TypeError(`Visual scale ${key} is out of bounds`);}this.tuning=rendererTuningFromVisualProfile(this.visualProfile,this.visualScales);return this.describe();}
  resetTuning(){if(!this.destroyed){this.visualProfile=defaultRendererVisualProfile;this.visualScales=null;this.tuning=rendererTuningFromVisualProfile(this.visualProfile);}return this.describe();}
  exportTuning(){return this.visualProfile;}
  setTestPresentationConfig(value){const normalized=normalizeTestPresentationConfig(value);if(this.destroyed)return this.describe();this.testPresentationConfig=normalized;return this.describe();}
  resetTestPresentationConfig(){if(!this.destroyed)this.testPresentationConfig=defaultTestPresentationConfig;return this.describe();}
  setGameplayVisualExperimentConfig(value){const normalized=normalizeGameplayVisualExperimentConfig(value);if(!this.destroyed){this.gameplayVisualExperimentConfig=normalized;this.resetProductionCameraParallax();}return this.describe();}
  resetGameplayVisualExperimentConfig(){if(!this.destroyed){this.gameplayVisualExperimentConfig=defaultGameplayVisualExperimentConfig;this.resetProductionCameraParallax();}return this.describe();}
  /** Set or clear one presentation's production camera pose; debug authoring remains independent. @param {string} mode @param {unknown} pose */
  setGameplayCameraPose(mode,pose){
    if(!gameplayCameraModes.includes(mode))throw new TypeError("Unknown gameplay camera mode");
    const normalized=pose===null?null:normalizeGameplayCameraPose(pose);
    if(this.destroyed)return this.describe();
    const next={...this.gameplayCameraPoses};
    if(normalized===null)delete next[mode];else next[mode]=normalized;
    this.gameplayCameraPoses=Object.freeze(next);
    if(!this.debugEnabled&&gameplayCameraModeForPresentation(this.activeGameplayCameraMode)===mode)this.applyProductionCameraPose();
    return this.describe();
  }
  getSnapshot(){return this.describe();}
  setBackgroundProjection(value){if(!this.destroyed)this.background=normalizeBackgroundProjection(value);return this.describe();}
  setEnvironmentAsset(descriptor){if(this.destroyed)return this.describe();this.environmentLoadPromise=this.environmentOwner.setDescriptor(descriptor);return this.describe();}
  setEnvironmentTransform(transform){if(!this.destroyed)this.environmentOwner.setTransform(transform);return this.describe();}
  setEnvironmentVisible(visible){if(!this.destroyed)this.environmentOwner.setVisible(visible);return this.describe();}
  /** Presentation only. Assembly supplies the active streak and fractional song beat before drawing.
   * @param {boolean} active @param {number} [beatPhase] @param {number} [intensity] */
  setFever(active,beatPhase=0,intensity=active?1:0){
    if(typeof active!=="boolean")throw new TypeError("Fever active must be boolean");
    if(this.destroyed)return;
    const strength=Number.isFinite(intensity)?clamp(intensity,0,1):0;
    const pulse=strength>0&&Number.isFinite(beatPhase)?1-clamp(beatPhase,0,1):0;
    this.feverSignal[0]=strength;
    this.feverSignal[1]=.08*pulse*pulse;
  }
  /** In XR the hit words draw after a host's own panels, at the same place and size (wluzg). A nearer note still hides them.
   * @param {import("playcanvas").Entity} quad */
  applyFeedbackLayer(quad){
    const render=quad.render,id=this.xr?.presenting&&this.hitWordLayer?this.hitWordLayer.id:pc.LAYERID_WORLD;
    if(render&&render.layers[0]!==id)render.layers=[id];
  }
  /** Show only the native judgement words; never change feedback/gameplay state. @param {boolean} visible */
  setFeedbackTextVisible(visible){
    if(typeof visible!=="boolean")throw new TypeError("Feedback text visibility must be boolean");
    if(this.destroyed||this.feedbackTextVisible===visible)return this.describe();
    this.feedbackTextVisible=visible;
    for(const entry of this.feedbackPool)entry.root.enabled=false;
    if(visible&&this.app&&!this.contextLost&&!this.hosted?.parked){
      for(const [index,{object,drawOrder,trackY}] of this.feedbackTextFrame.entries()){
        const entity=this.acquireFeedbackEntity(index,object,trackY);
        if(entity)this.applyDrawOrder(entity,drawOrder);
      }
    }
    // Request a draw, not a gameplay frame or clock tick (including a paused host).
    if(this.app&&!this.contextLost)this.app.renderNextFrame=true;
    return this.describe();
  }
  uploadIconAtlas(atlas){if(this.destroyed)return this.describe();try{this.iconAtlasData=normalizeIconAtlasData(atlas);this.iconEntries=new Map(this.iconAtlasData.entries.map((entry)=>[entry.id,entry]));this.iconAtlasError=null;if(this.app)this.createAtlasTexture();}catch(error){this.iconAtlasData=null;this.iconEntries.clear();this.iconTexture?.destroy();this.iconTexture=null;this.iconAtlasError=error instanceof Error?error.message:"Icon atlas is invalid";}return this.describe();}
  createAtlasTexture(){if(!this.app||!this.iconAtlasData)return;this.iconTexture?.destroy();const atlas=this.iconAtlasData;const texture=new pc.Texture(this.app.graphicsDevice,{name:"aero-icon-atlas",width:atlas.width,height:atlas.height,format:pc.PIXELFORMAT_RGBA8,mipmaps:false,minFilter:pc.FILTER_LINEAR,magFilter:pc.FILTER_LINEAR,addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE});const pixels=texture.lock();pixels.set(atlas.pixels);texture.unlock();this.iconTexture=texture;}
  /**
   * Private synchronous Visual-Test query. Inverts the live camera projection at
   * the equipment plane without rendering or changing renderer/input state.
   * @param {number} clientX CSS client X coordinate.
   * @param {number} clientY CSS client Y coordinate.
   * @returns {Readonly<{x:number,y:number}>|null}
   */
  projectDebugEquipmentAnchor(clientX,clientY){
    if(!Number.isFinite(clientX)||!Number.isFinite(clientY)||this.destroyed||this.contextLost||this.state!=="running"||!projectionReadyRenderers.has(this))return null;
    const canvas=this.canvas,app=this.app,cameraEntity=this.cameraEntity,camera=cameraEntity?.camera;
    if(!canvas||!app||!cameraEntity||!camera||cameraEntity.enabled===false||camera.enabled===false||typeof canvas.getBoundingClientRect!=="function")return null;
    try{
      const box=canvas.getBoundingClientRect(),deviceBox=app.graphicsDevice?.clientRect,rect=camera.rect;
      if(![box.left,box.top,box.width,box.height,deviceBox?.width,deviceBox?.height,rect?.x,rect?.y,rect?.z,rect?.w,camera.nearClip,camera.farClip].every(Number.isFinite)||box.width<=0||box.height<=0||deviceBox.width<=0||deviceBox.height<=0||rect.z<=0||rect.w<=0||rect.x<0||rect.y<0||rect.x+rect.z>1||rect.y+rect.w>1||camera.nearClip<0||camera.farClip<=camera.nearClip)return null;
      const localCssX=clientX-box.left,localCssY=clientY-box.top,normalizedX=localCssX/box.width,normalizedY=localCssY/box.height;
      const viewportLeft=rect.x,viewportRight=rect.x+rect.z,viewportTop=1-rect.y-rect.w,viewportBottom=1-rect.y;
      if(normalizedX<viewportLeft-DEBUG_EQUIPMENT_PROJECTION_EPSILON||normalizedX>viewportRight+DEBUG_EQUIPMENT_PROJECTION_EPSILON||normalizedY<viewportTop-DEBUG_EQUIPMENT_PROJECTION_EPSILON||normalizedY>viewportBottom+DEBUG_EQUIPMENT_PROJECTION_EPSILON)return null;
      const screenX=normalizedX*deviceBox.width,screenY=normalizedY*deviceBox.height,near=camera.screenToWorld(screenX,screenY,camera.nearClip,new pc.Vec3()),far=camera.screenToWorld(screenX,screenY,camera.farClip,new pc.Vec3());
      const root=this.gameplayLaneRoot??this.worldRoot;if(root){const inverse=new pc.Mat4().copy(root.getWorldTransform()).invert();inverse.transformPoint(near,near);inverse.transformPoint(far,far);}
      if(![near.x,near.y,near.z,far.x,far.y,far.z].every(Number.isFinite))return null;
      const rayZ=far.z-near.z;if(Math.abs(rayZ)<=DEBUG_EQUIPMENT_PROJECTION_EPSILON)return null;
      const t=(DEBUG_EQUIPMENT_PLANE_Z-near.z)/rayZ;if(!Number.isFinite(t)||t<0)return null;
      const worldX=near.x+(far.x-near.x)*t,worldY=near.y+(far.y-near.y)*t;
      if(!Number.isFinite(worldX)||!Number.isFinite(worldY))return null;
      const x=(worldX-GRID_LEFT)/(GRID_RIGHT-GRID_LEFT),y=(GRID_TOP-worldY)/(GRID_TOP-GRID_BOTTOM);
      return Number.isFinite(x)&&Number.isFinite(y)?Object.freeze({x,y}):null;
    }catch{return null;}
  }
  /** Prepare authored sign windows. Frame.nowMs remains the sole playback clock.
   * @param {Parameters<typeof createTransitionCueTimeline>[0]} cues
   * @param {Parameters<typeof createTransitionCueTimeline>[1]} [options]
   */
  setTransitionCueTimeline(cues,options){if(this.destroyed)return this.describe();this.transitionCueTimeline=createTransitionCueTimeline(cues,options);this.departingGlass=null;this.laneSwitchSeen={leadMs:null,clippedLeadMs:null,finals:new Map()};this.transitionSign?.hide();this.prepareTransitionSign();return this.describe();}
  disposeTransitionSign(){this.transitionSign?.dispose();this.transitionSign=null;}
  /** Paint, upload and link the timeline's signs (and the countdown sign) ahead of play: called when the timeline is set and again from the
   * gameplay warm-up (attach, hosted attach, context restore). */
  prepareTransitionSign(){
    // xydoa: always, so the XR countdown (drawn on this sign) links nothing on its first frame, even with no cues.
    if(!this.app?.graphicsDevice||this.destroyed||this.contextLost||typeof document==='undefined')return;
    try{const sign=this.ensureTransitionSign();sign.setHandColors(this.gameplayTheme?.noteColors??null);if(sign.prepare(this.transitionCueTimeline))sign.warmPrograms();}
    catch(error){console.warn("transition sign preparation failed:",String(error));}
  }
  /** The pool warm-up's turn: link the sign's programs in the background, before the many pool programs, so pressing Start
   * does not wait for them (66iaw). @param {()=>boolean} current @returns {Promise<void>} */
  async warmTransitionSign(current){
    if(typeof document==='undefined')return;
    try{
      const sign=this.ensureTransitionSign();sign.setHandColors(this.gameplayTheme?.noteColors??null);
      if(!sign.prepare(this.transitionCueTimeline))return;
      /** @type {Set<pc.Shader>} */const shaders=new Set();
      sign.warmPrograms((composition)=>{for(const shader of prepareWarmupComposition(/** @type {pc.AppBase} */(this.app),composition))shaders.add(shader);});
      if(!await waitWarmupPrograms(shaders,current))return;
      await yieldGameplayWarmup();
      // Start may have posed or replaced the sign meanwhile; then its own first draw finishes the job.
      const idle=()=>current()&&this.transitionSign===sign&&!sign.disposed&&!sign.root.enabled;
      if(idle())sign.warmPrograms();
      // Mixed songs use all four signs: paint each one in its own task, not together in the press on Start.
      for(const kind of ['boxing','flow','left','right']){await yieldGameplayWarmup();if(!idle())return;sign.atlas(this.transitionCueTimeline,kind);}
    }catch(error){console.warn("transition sign preparation failed:",String(error));}
  }
  ensureTransitionSign(){return this.transitionSign??=new TransitionSignComponent(/** @type {import("playcanvas").AppBase} */(this.app),this.gameplayRoot,this.gameplayTargetLayer?.id??pc.LAYERID_WORLD);}
  /** @param {import('./gameplay-scene-model.js').AeroGameplayFrame} frame @param {import('./gameplay-scene-model.js').AeroGameplaySceneModel} model */
  syncTransitionSign(frame,model){
    const laneSign=this.xr?.presenting||this.hosted?.flat?.lane;
    const countdown=laneSign?frame.signCountdown:null;
    const video=this.xr?.presenting?frame.songVideo:null;
    if(!this.app||this.destroyed||this.contextLost||this.hosted?.parked||(!video&&!countdown&&!this.transitionCueTimeline.cues.length)){this.transitionSign?.hide();return;}
    this.ensureTransitionSign();
    const config=this.testPresentationConfig,spawnDistance=config.normalSpawnDistanceWorldUnits+(config.skyMode==='prelude'?config.skyPreludeDurationMs*this.tuning.worldUnitsPerMs:0);
    let farthestZ=-spawnDistance;
    for(const object of model.objects)if(object.targetId&&['icon','obstacle'].includes(object.kind))farthestZ=Math.min(farthestZ,object.position.z-Math.abs(object.scale.z)/2);
    // VR and the flat hosted lane share one sign place: the far end of the lane.
    const track=laneSign?model.objects.find(object=>object.kind==='track'):null;
    this.transitionSign.update(this.transitionCueTimeline,frame.nowMs,farthestZ,track?{
      farZ:track.position.z-36*track.scale.z,surfaceY:track.position.y,
      currentLane:frame.gameplayLaneFrame,destinationLane:frame.transitionDestinationLaneFrame,countdown,video
    }:null,model.presentation?.startsWith('boxing_'));
    const sign=this.transitionSign,kind=sign.active?.cue.kind;
    if(!kind)return;
    const turn=this.xr?.presenting&&track&&(kind==='left'||kind==='right');
    const layer=turn?(this.xrTurnInkLayer?.id??sign.layer):sign.layer;
    const ink=sign.ink.render;
    if(ink&&ink.layers[0]!==layer)ink.layers=[layer];
  }
  renderGameplayFrame(frame){return this.renderGameplayScene(frame,null,null,null);}
  renderGameplayFrameWithCursors(frame,cursors,options){return this.renderGameplayScene(frame,cursors,options,null);}
  /**
   * Stages strict collision-authoritative equipment pose records after scene objects and cursors.
   * Each record carries role, mode, judge-space anchor, positive uniform scale, normalized
   * orientation quaternion, geometry identity, and locked config identity. Legacy scalar and
   * heading fields are rejected by the narrow adapter below.
   * @param {import("./gameplay-scene-model.js").AeroGameplayFrame} frame
   * @param {ReadonlyArray<Readonly<{role:string,x:number,y:number,confidence:number,dimmed?:boolean}>>|null} cursors
   * @param {unknown} cursorOptions
   * @param {ReadonlyArray<unknown>|null} equipment
   * @param {unknown} equipmentOptions
   */
  renderGameplayFrameWithCursorsAndEquipment(frame,cursors,cursorOptions,equipment,equipmentOptions){return this.renderGameplayScene(/** @type {import("./gameplay-scene-model.js").AeroGameplayFrame} */(frame),cursors,cursorOptions,equipment,equipmentOptions);}
  renderGameplayScene(frame,cursors,cursorOptions,equipment,equipmentOptions){if(this.hosted?.sceneKept&&!this.hosted.parked)this.hosted.sceneKept=false;this.applyGameplayLaneFrame(frame.gameplayLaneFrame);this.integrateDebugCameraMotion();const lanePitch=this.xr?.presenting?1:this.hosted?.flat?.lanePitch??1;const model=buildGameplaySceneModel({...frame,lanePitch,equipmentColliderAnchors:frame.equipmentColliderAnchors??projectEquipmentColliderAnchors(equipment,frame.presentation),equipmentColliderPoses:frame.equipmentColliderPoses===undefined?(Array.isArray(equipment)?equipment:undefined):frame.equipmentColliderPoses,equipmentShadowDirections:equipmentShadowDirectionsForFrame(equipment,frame.presentation),xrTrackJoin:xrTrackJoinFrame(this.currentXrTrackJoin(),lanePitch),flatLane:this.xr?.presenting?undefined:this.hosted?.flat?.lane??undefined},this.effectiveThemeTokens(),this.tuning,this.testPresentationConfig,this.gameplayVisualExperimentConfig),cameraDeflection=normalizeCameraDeflection(frame?.cameraDeflection??null);this.syncProductionCameraParallax(cameraDeflection);this.activeGameplayCameraMode=model.presentation;this.advanceGameplayCameraTween(model.presentation,Number(frame.nowMs));this.lastModel=model;if(this.gameplayAssetLoader.describe().state==="error")this.gameplayAssetLoader.activateFallback("preload_error");if(!this.app||this.destroyed||this.contextLost||this.hosted?.parked)return{status:this.describe(),model,...(cursors===null?{}:{cursorCount:0,roles:Object.freeze([])}),...(equipment===null?{}:{equipmentCount:0,roles:Object.freeze([])})};try{this.clearOverlayEntities(!cursors?.length,!equipment?.length);this.syncShadowReceiverToTrack(model.objects);this.applyGameplayCamera(model);this.targetLanePoses=this.targetLanePosesFor(frame);const lanePreview=this.lanePreview(frame);this.laneSwitchView=lanePreview&&this.departingGlass?Object.freeze({fromYawDegrees:this.departingGlass.fromYaw,toYawDegrees:this.departingGlass.yaw,progress:lanePreview.newLength}):null;this.updateSceneObjects(model.objects,model.guidance,lanePreview);this.syncTransitionSign(frame,model);this.applyClearColor();if(model.presentation==="flow")this.warmFlowSlicePrograms();const cursorResult=cursors===null?null:(cursors.length===0?Object.freeze({cursorCount:0,roles:Object.freeze([])}):this.stageGameplayCursors(cursors,{...cursorOptions,noseMarkerVisible:frame.noseMarkerVisible,noseMarkerScale:frame.noseMarkerScale},false));const equipmentResult=equipment===null?null:(equipment.length===0?Object.freeze({equipmentCount:0,roles:Object.freeze([])}):this.stageGameplayEquipment(equipment,equipmentOptions,false,Number(frame.nowMs)));this.manualTick();this.frameCount+=1;this.drawCount+=model.objects.length+(cursorResult?.cursorCount??0)+(equipmentResult?.equipmentCount??0);this.state="running";return{status:this.describe(),model,...(cursorResult??{}),...(equipmentResult??{})};}catch(error){this.clearOverlayEntities();this.fail(error);return{status:this.describe(),model,...(cursors===null?{}:{cursorCount:0,roles:Object.freeze([])}),...(equipment===null?{}:{equipmentCount:0,roles:Object.freeze([])})};}}
  clear(options={}){this.transitionSign?.hide();if(!this.app||this.destroyed)return{status:this.describe()};const color=options.color??[0,0,0,0];if(!this.hosted){if(this.xr?.presenting&&this.xr.effectiveMode==="ar")this.applyClearColor();else this.cameraEntity.camera.clearColor=new pc.Color(...color);}this.clearSceneObjects();this.clearOverlayEntities();this.manualTick();this.frameCount+=1;this.state="running";return{status:this.describe()};}
  renderFrame(options={}){return this.clear(options);}
  renderGameplayCursors(cursors,options){const result=this.stageGameplayCursors(cursors,options,true);if(!this.app||this.destroyed||this.contextLost)return Object.freeze({status:this.describe(),cursorCount:0,roles:Object.freeze([])});this.manualTick();this.drawCount+=result.cursorCount;this.state="running";return Object.freeze({status:this.describe(),...result});}
  stageGameplayCursors(cursors,options,clear){normalizeCursorGrid(options?.grid);const noseMarkerVisible=options?.noseMarkerVisible!==false,noseMarkerScale=options?.noseMarkerScale??1;if(typeof noseMarkerScale!=="number"||!Number.isFinite(noseMarkerScale)||noseMarkerScale<0||noseMarkerScale>2)throw new TypeError("Nose marker scale is invalid");if(!Array.isArray(cursors)||cursors.length>12)throw new TypeError("Gameplay cursors cannot exceed 12 candidates");const min=Math.max(0,Math.min(1,Number.isFinite(options?.minConfidence)?options.minConfidence:0.5));const accepted=new Map();for(const cursor of cursors){if(!plainData(cursor)||!(Object.keys(cursor).length===4||(Object.keys(cursor).length===5&&typeof cursor.dimmed==="boolean"))||!cursorRoles.includes(cursor.role)||accepted.has(cursor.role)||![cursor.x,cursor.y,cursor.confidence].every(Number.isFinite)||cursor.x<0||cursor.x>1||cursor.y<0||cursor.y>1||cursor.confidence<min)continue;accepted.set(cursor.role,cursor);}
    if(!this.app||this.destroyed||this.contextLost)return Object.freeze({cursorCount:0,roles:Object.freeze([])});
    if(clear)this.clearOverlayEntities();const roles=[];if(this.gameplayAssetLoader.describe().state==="error")this.gameplayAssetLoader.activateFallback("preload_error");const mode=this.gameplayAssetLoader.describe().state;
    const sizeCssPx=clamp(Number.isFinite(options?.sizeCssPx)?Number(options.sizeCssPx):18,8,64)*this.tuning.markerScaleFactor,markerScales=[];
    for(const role of cursorRoles){const cursor=accepted.get(role);if(!cursor||(role==="nose"&&(!noseMarkerVisible||noseMarkerScale===0)))continue;const position=gridPositionForNormalized(cursor.x,cursor.y,0.45);position.x*=this.xr?.presenting?1:this.hosted?.flat?.lanePitch??1;const color=role==="nose"?"#F4C20D":this.effectiveHandColor(role==="left_wrist"?"left":"right");let entity=null;if(mode==="ready")entity=this.acquireMarkerEntity(roles.length);else if(mode==="fallback")entity=this.acquireFallbackMarker(roles.length);if(!entity)continue;const worldScale=this.worldScaleForCssPx(sizeCssPx,position,mode==="ready"?.18:1)*(role==="nose"?noseMarkerScale:1);entity.enabled=true;entity.name=`cursor-${role}`;entity.setLocalPosition(position.x,position.y,position.z);entity.setLocalScale(worldScale,worldScale,worldScale);entity.setLocalEulerAngles(0,0,0);const cursorAlpha=cursor.dimmed===true?CURSOR_LOST_DIM_ALPHA:1;if(mode==="ready")this.applyAssetAppearance(entity,"athlete-marker/sphere-v1",color,cursorAlpha,false);else this.updateMaterial(entity,color,cursorAlpha,null,false,true);roles.push(role);markerScales.push(worldScale);}
    for(let index=roles.length;index<this.markerPool.length;index+=1)this.markerPool[index].enabled=false;
    this.cursorDiagnostics=Object.freeze({instanceCount:roles.length,assetId:"athlete-marker/sphere-v1",roles:Object.freeze([...roles]),depthTest:true,depthWrite:true,sourceMode:mode,sizeCssPx,worldScales:Object.freeze(markerScales)});return Object.freeze({cursorCount:roles.length,roles:Object.freeze(roles)});
  }
  /** Standalone strict resolved-equipment staging. @param {ReadonlyArray<unknown>} equipment @param {unknown} options */
  renderGameplayEquipment(equipment,options){const result=this.stageGameplayEquipment(equipment,options,true);if(!this.app||this.destroyed||this.contextLost)return Object.freeze({status:this.describe(),equipmentCount:0,roles:Object.freeze([])});this.manualTick();this.drawCount+=result.equipmentCount;this.state="running";return Object.freeze({status:this.describe(),...result});}
  /**
   * One bounded pose root per role owns anchor, positive uniform scale, and final quaternion.
   * Axis-corrected GLB, fallback, and glow children all present canonical pose-local +X
   * geometry while inheriting that exact world matrix. Accepted input is intentionally centralized in
   * adaptResolvedEquipmentRecord so the shared-contract export can replace it atomically.
   * @param {ReadonlyArray<unknown>} equipment
   * @param {unknown} _options
   * @param {boolean} clear
   * @param {number} [nowMs] Song time of this frame (renderGameplayScene). Drives the thxi4 equipment swap;
   *   standalone staging passes none, so a mode change there lands instantly.
   */
  stageGameplayEquipment(equipment,_options,clear,nowMs=NaN){
    if(!Array.isArray(equipment)||equipment.length>4)throw new TypeError("Gameplay equipment cannot exceed 4 records");
    const accepted=new Map();
    for(const record of equipment){
      const normalized=adaptResolvedEquipmentRecord(record);
      if(!normalized||accepted.has(normalized.role))continue;
      accepted.set(normalized.role,normalized);
    }
    if(!this.app||this.destroyed||this.contextLost)return Object.freeze({equipmentCount:0,roles:Object.freeze([])});
    // Hysteresis memory survives the clear-and-restage of the standalone path.
    const clashWasActive=this.saberClash.active;
    // thxi4: undo last frame's swap transforms before restaging; advance the swap by song time.
    restoreEquipmentSwapFrame(this.equipmentSwap);advanceEquipmentSwap(this.equipmentSwap,accepted,nowMs);
    if(clear)this.clearOverlayEntities();
    // Entities staged again stay enabled (no layer remove/re-add); only the rest are disabled afterwards.
    const used=this.equipmentUsed??=new Set();used.clear();keepEquipmentSwapLeaving(this.equipmentSwap,this,accepted,used);
    try{for(const role of equipmentRoles){
      const record=accepted.get(role);if(!record)continue;
      const color=this.effectiveHandColor(role==="left_wrist"?"left":"right");
      const alpha=1;
      if(record.mode==="flow")this.stageSaber(role,record,color,alpha);
      else this.stageGlove(role,record,color,alpha);
    }}finally{for(const entries of this.equipmentPools.values())for(const entity of entries)if(!used.has(entity))entity.enabled=false;}
    this.updateSaberClash(accepted,used,clashWasActive);
    const staged=new Map();
    for(const role of equipmentRoles){
      const saberEntries=this.equipmentPools.get(`equipment/flow-saber-v1:${role}`)??[],leaving=equipmentSwapLeavingMode(this.equipmentSwap,role);
      // thxi4: a set still leaving on this hand is drawn by the swap, not staged.
      if(leaving!=="flow"&&saberEntries.slice(1).some((entity)=>entity.enabled)){staged.set(role,"flow");continue;}
      const gloveEntries=this.equipmentPools.get(`equipment/boxing-glove-v1:${role}`)??[];
      if(leaving!=="boxing"&&gloveEntries.slice(1).some((entity)=>entity.enabled))staged.set(role,"boxing");
    }
    const roles=equipmentRoles.filter((role)=>staged.has(role)),modes=roles.map((role)=>staged.get(role));
    const anyEquipmentGlb=roles.some((role)=>[...(this.equipmentPools.get(`equipment/flow-saber-v1:${role}`)??[]),...(this.equipmentPools.get(`equipment/boxing-glove-v1:${role}`)??[])].some((entity)=>entity.enabled&&Boolean(this.assetMaterials.get(entity)?.length)));
    const assetMode=anyEquipmentGlb?"glb":(roles.length>0?"primitive":"none");
    this.equipmentDiagnostics=Object.freeze({instanceCount:roles.length,roles:Object.freeze([...roles]),modes:Object.freeze(modes.map((mode,index)=>`${roles[index]}:${mode}`)),depthTest:true,depthWrite:anyEquipmentGlb,assetMode});
    // thxi4: last, so the clash test, colliders and diagnostics see only the staged (instant) equipment.
    applyEquipmentSwap(this.equipmentSwap,this,accepted);
    return Object.freeze({equipmentCount:roles.length,roles:Object.freeze(roles)});
  }
  /** 0.0.62 L-C (r2lb r2): flow saber v2 = two-cylinder GLB (hilt + blade + rounded tip)
    *   inheriting one wrist-anchored root. Canonical rendered geometry extends along pose-local +X for
    *   0.75 WU (== detection capsule length, what-you-see-is-what-hits). Two material slots:
    *     mat/saber_blade → bright EMISSIVE blade + rounded tip, per-hand TINTABLE (carries
    *                       the theme's hand colour, setGameplayTheme).
    *     mat/saber_hilt  → dark gunmetal structural hilt (NOT tintable, no emissive glow).
    *   MATERIAL CONSTRAINTS: the core is opaque normal blend with depth write/test.
    *   The halo is one shader-driven cylinder surface with depth test/write on/off,
    *   SRC_ALPHA,ONE composition, and bounded radial/endpoint attenuation.
    *
    *   The halo stays around the blade section only (from hilt tip to blade tip),
    *   derives its hue from the blade tint, and never covers the hilt.
    *
    *   The root consumes only the final resolved pose. The shipped local -Z GLB receives
    *   a fixed child-only -90° Y correction into pose-local +X; fallback and glow remain
    *   native local-Y cylinders with their own fixed Y-to-X child correction.
    * @param {string} role "left_wrist" | "right_wrist"
    * @param {Readonly<{anchor:Readonly<{x:number,y:number,z:number}>,scale:number,orientation:Readonly<{x:number,y:number,z:number,w:number}>}>} pose
    * @param {string} color Per-hand color token.
    * @param {number} alpha Dimming multiplier.
    */
   stageSaber(role,pose,color,alpha){
    const poolKey=`equipment/flow-saber-v1:${role}`,loaderMode=this.gameplayAssetLoader.describe().state;
    const glbEntity=loaderMode==="ready"?this.acquireEquipmentGlbEntity(poolKey,"flow-saber/flow-saber-v1"):null;
    if(!glbEntity&&loaderMode==="ready")return;
    const entries=glbEntity?(this.equipmentPools.get(poolKey)??[]):this.acquireEquipmentPrimitiveChildren(poolKey,["cylinder","cylinder"]);
    const root=entries[0];if(!root)return;
    this.applyResolvedEquipmentPose(root,pose);this.equipmentUsed?.add(root);
    root.setLocalRotation(pose.orientation.x,pose.orientation.y,pose.orientation.z,pose.orientation.w);
    if(glbEntity){
      glbEntity.enabled=true;this.equipmentUsed?.add(glbEntity);glbEntity.name=`equipment-${role}-model`;
      glbEntity.setLocalPosition(0,0,0);glbEntity.setLocalScale(role==="right_wrist"?-1:1,1,1);
      glbEntity.setLocalEulerAngles(0,-90,0);
      this.applyEquipmentGlbAppearance(glbEntity,"flow-saber/flow-saber-v1",color,alpha);
    }else{
      const hilt=entries[1],blade=entries[2];if(!hilt||!blade)return;
      hilt.enabled=true;this.equipmentUsed?.add(hilt);hilt.name=`equipment-${role}-hilt`;this.applyLocalCylinder(hilt,0.09,0.18,saberModel.hiltRadius);
      blade.enabled=true;this.equipmentUsed?.add(blade);blade.name=`equipment-${role}-core`;this.applyLocalCylinder(blade,0.465,0.57,saberModel.bladeRadius);
      this.updateEquipmentMaterial(hilt,"#2a3038",alpha,0.5,"equipment/flow-saber-v1");
      this.updateEquipmentMaterial(blade,color,alpha,1,"equipment/flow-saber-v1-core");
    }
    this.acquireSaberGlow(poolKey,role,color,alpha);
    this.equipmentDiagnostics=Object.freeze({instanceCount:1,roles:Object.freeze([role]),modes:Object.freeze([`${role}:flow`]),depthTest:true,depthWrite:Boolean(glbEntity),assetMode:glbEntity?"glb":"primitive"});
  }
  /** Acquire the single-surface saber halo. The custom response attenuates toward
    *   the cylinder silhouette and both endpoints, then uses SRC_ALPHA,ONE so
    *   alpha controls additive energy. A normal-facing gate rejects the back
    *   surface, preventing the former double contribution. Root, blade, and cylinder geometry remain
    *   canonical; only the halo material response changes. */
  acquireSaberGlow(poolKey,role,color,alpha){
    const entries=this.equipmentPools.get(poolKey),root=entries?.[0];if(!entries||!root)return null;
    let glow=entries.find((entity)=>entity.name===`equipment-${role}-glow`)??null;
    if(!glow){
      glow=this.makeDetachedEntity(`equipment-${role}-glow`,"cylinder");root.addChild(glow);entries.push(glow);
      const previous=this.entityMaterials.get(glow);
      const material=new pc.ShaderMaterial({
        uniqueName:`aero-saber-halo-${role}`,
        attributes:{a_position:pc.SEMANTIC_POSITION,a_normal:pc.SEMANTIC_NORMAL},
        vertexGLSL:"attribute vec3 a_position;attribute vec3 a_normal;uniform mat4 matrix_model;uniform mat4 matrix_viewProjection;uniform mat3 matrix_normal;varying vec3 vAeroHaloWorld;varying vec3 vAeroHaloNormal;varying float vAeroHaloAxis;varying vec2 vAeroHaloCross;varying float vAeroHaloCap;void main(){vec4 world=matrix_model*vec4(a_position,1.0);vAeroHaloWorld=world.xyz;vAeroHaloNormal=normalize(matrix_normal*a_normal);vAeroHaloAxis=abs(a_position.y)*2.0;vAeroHaloCross=a_position.xz*2.0;vAeroHaloCap=abs(a_normal.y);gl_Position=matrix_viewProjection*world;}",
        fragmentGLSL:"precision highp float;uniform vec3 view_position;uniform vec3 u_haloColor;uniform float u_haloGain;varying vec3 vAeroHaloWorld;varying vec3 vAeroHaloNormal;varying float vAeroHaloAxis;varying vec2 vAeroHaloCross;varying float vAeroHaloCap;void main(){vec3 viewDir=normalize(view_position-vAeroHaloWorld);float normalFacing=dot(normalize(vAeroHaloNormal),viewDir);float facing=pow(max(normalFacing,0.0),0.72);float endpoint=1.0-smoothstep(0.72,1.0,vAeroHaloAxis);float side=facing*endpoint;float cap=(1.0-smoothstep(0.08,1.0,length(vAeroHaloCross)))*0.55*step(0.0001,normalFacing);float energy=u_haloGain*mix(side,cap,smoothstep(0.5,0.9,vAeroHaloCap));gl_FragColor=vec4(u_haloColor,energy);}"
      });
      material.blendType=pc.BLEND_ADDITIVEALPHA;material.depthTest=true;material.depthWrite=false;material.cull=pc.CULLFACE_NONE;
      for(const component of glow.findComponents("render"))for(const meshInstance of component.meshInstances){meshInstance.material=material;meshInstance.castShadow=false;}
      if(previous&&this.ownedMaterials.delete(previous))previous.destroy();this.ownedMaterials.add(material);this.entityMaterials.set(glow,material);
    }
    glow.enabled=true;this.equipmentUsed?.add(glow);this.applyLocalCylinder(glow,0.48,0.60,saberModel.haloRadius);
    const material=this.entityMaterials.get(glow);if(!material)return glow;
    // Rebuilding the material every frame costs frame time in VR; only a new colour or alpha needs it.
    const applied=(this.haloInputs??=new WeakMap()).get(material);
    if(applied?.color===color&&applied.alpha===alpha)return glow;
    const rgba=colorTokenToRgba(color,[1,1,1,1]);
    material.setParameter("u_haloColor",new Float32Array([rgba[0],rgba[1],rgba[2]]));material.setParameter("u_haloGain",Math.min(1,Math.max(0,alpha))*.42);material.update();
    this.haloInputs.set(material,{color,alpha});
    return glow;
  }
  /** 0.0.62 L-C (r2lb): acquire (or lazily create) a GLB-backed equipment entity for the flow saber.
   *   Pool key: `<assetId>:<role>` (e.g. "equipment/flow-saber-v1:left_wrist"). Each role
   *   owns a distinct GLB entity (independent material clones via cloneAssetMaterials). */
  acquireEquipmentGlbEntity(assetId,resourceId){
    let entries=this.equipmentPools.get(assetId);
    if(!entries){const root=this.createEquipmentPoseRoot(assetId);entries=[root];this.equipmentPools.set(assetId,entries);}
    let entity=this.equipmentGlbEntities.get(assetId)??null;
    if(!entity){
      const resource=this.gameplayAssetLoader.resourceFor(resourceId);
      if(!resource?.instantiateRenderEntity)return null;
      entity=resource.instantiateRenderEntity({castShadows:true,receiveShadows:false});
      entity.enabled=false;this.cloneAssetMaterials(entity,assetId.endsWith(":right_wrist"));entries[0].addChild(entity);entries.push(entity);this.equipmentGlbEntities.set(assetId,entity);
    }
    return entity;
  }
  /** Tint the blade or masked glove surface, never the grip or labels. */
  applyEquipmentGlbAppearance(entity,assetId,colorToken,alpha){
    let rgba=null;
    for(const record of this.assetMaterials.get(entity)??[]){
      const material=record.meshInstance.material;
      if(material!==record.material){if(record.materialOwned)record.material.destroy();record.material=material;record.materialOwned=false;}
      const applied=record.applied;
      if(applied?.state&&applied.colorToken===colorToken&&applied.alpha===alpha&&applied.assetId===assetId&&this.materialStates.get(material)===applied.state&&materialMatches(material,applied.state))continue;
      rgba??=colorTokenToRgba(colorToken,[1,1,1,1]);
      const materialRole=gameplayAssetMaterialRole(assetId,record.name);
      let diffuseR,diffuseG,diffuseB,emissiveR,emissiveG,emissiveB,useLighting=false,emissiveMap=record.emissiveMap,dye=null;
      if(materialRole==="saber_blade_tint"){
        // Per-hand TINTABLE blade: diffuse = emissive = hand color (bright emissive).
        // The blade dims via opacity (alpha).
        diffuseR=rgba[0];diffuseG=rgba[1];diffuseB=rgba[2];
        emissiveR=rgba[0];emissiveG=rgba[1];emissiveB=rgba[2];
      }else if(materialRole==="saber_hilt_dark"){
        // Dark gunmetal hilt: authored color (no per-hand tint, no emissive).
        diffuseR=record.diffuse.r;diffuseG=record.diffuse.g;diffuseB=record.diffuse.b;
        emissiveR=record.emissive.r;emissiveG=record.emissive.g;emissiveB=record.emissive.b;
      }else if(materialRole==="glove_body_tint"){
        // The custom chunks mask both dye and glow. Stock GLB emission would light the whole shell.
        diffuseR=diffuseG=diffuseB=GLOVE_LIT_GAIN_SRGB;
        emissiveR=emissiveG=emissiveB=0;useLighting=true;emissiveMap=null;
        dye=[Math.pow(rgba[0],2.2),Math.pow(rgba[1],2.2),Math.pow(rgba[2],2.2)];
      }else{
        // Unrecognized part: keep authored source appearance.
        diffuseR=record.diffuse.r;diffuseG=record.diffuse.g;diffuseB=record.diffuse.b;
        emissiveR=record.emissive.r;emissiveG=record.emissive.g;emissiveB=record.emissive.b;
      }
      const state={kind:"equipment-glb",assetId,materialRole,sourceMaterial:record.sourceMaterial,diffuseR,diffuseG,diffuseB,emissiveR,emissiveG,emissiveB,dyeR:dye?.[0]??null,dyeG:dye?.[1]??null,dyeB:dye?.[2]??null,opacity:alpha,blendType:pc.BLEND_NORMAL,depthWrite:true,depthTest:true,useLighting,cull:materialRole==="glove_body_tint"?pc.CULLFACE_NONE:record.cull,diffuseMap:record.diffuseMap,emissiveMap,opacityMap:record.opacityMap,diffuseMapChannel:record.diffuseMapChannel,emissiveMapChannel:record.emissiveMapChannel,opacityMapChannel:record.opacityMapChannel};
      const previous=this.materialStates.get(material),inputs={state:previous,colorToken,alpha,assetId};
      record.applied=inputs;
      if(materialStateIsUnchanged(material,previous,state))continue;
      inputs.state=state;
      if(dye&&material instanceof pc.StandardMaterial){installGloveDye(material);material.setParameter("uAeroGloveDye",new Float32Array(dye));}
      material.diffuse.set(diffuseR,diffuseG,diffuseB);material.emissive.set(emissiveR,emissiveG,emissiveB);material.opacity=state.opacity;material.blendType=state.blendType;material.depthWrite=state.depthWrite;material.depthTest=state.depthTest;material.useLighting=state.useLighting;material.cull=state.cull;material.diffuseMap=state.diffuseMap;material.emissiveMap=state.emissiveMap;material.opacityMap=state.opacityMap;material.update();
      this.materialStates.set(material,state);
    }
  }
  /**
   * Glove size in immersive VR and AR (6vu.1, 223). At default calibration the glove model is ~0.17 m long in the
   * headset; the approved 1.5x size reads ~0.255 x 0.168 x 0.125 m at any calibration. Scale only the ready GLB child;
   * pose and offset are unchanged, and k=1 in flat views. The assembly sizes the Boxing collider from
   * xrGloveMetresPerModelUnit() so it matches.
   */
  xrGloveVisualScale(pose){
    const rig=this.xrRigState;
    if(!this.xr?.presenting||!rig||!(rig.scale>0)||!(pose?.scale>0))return 1;
    const k=XR_GLOVE_VISUAL_SCALE*rig.scale/pose.scale;
    return Number.isFinite(k)&&k>0?k:1;
  }
  /** True while this hand holds a tracked controller (not hand tracking): its pose is the grip, not the wrist. @param {"left"|"right"} hand */
  xrControllerHeld(hand){for(const source of this.app?.xr?.input?.inputSources??[])if(source.handedness===hand&&source.grip&&!source.hand)return true;return false;}
  /** Keep the wrist pose positive; offset and right-hand reflection are child-local. */
  stageGlove(role,pose,color,alpha){
    const poolKey=`equipment/boxing-glove-v1:${role}`,loaderMode=this.gameplayAssetLoader.describe().state,resourceId=gloveResourceId;
    const glbEntity=loaderMode==="ready"?this.acquireEquipmentGlbEntity(poolKey,resourceId):null;
    if(!glbEntity&&loaderMode==="ready")return;
    const entries=glbEntity?(this.equipmentPools.get(poolKey)??[]):this.acquireEquipmentPrimitiveChildren(poolKey,["box","box"]);
    const root=entries[0];if(!root)return;
    this.applyResolvedEquipmentPose(root,pose);this.equipmentUsed?.add(root);
    if(glbEntity){
      glbEntity.enabled=true;this.equipmentUsed?.add(glbEntity);glbEntity.name=`equipment-${role}-model`;
      const k=this.xrGloveVisualScale(pose),right=role==="right_wrist",grip=k!==1&&this.xrControllerHeld(right?"right":"left");
      glbEntity.setLocalScale(right?-k:k,k,k);
      if(grip){
        // Fist around the Touch grip: rotate grip axes to glove axes and put the fist centre on the grip origin
        // (assembly anchors held controllers on the grip itself, no knuckle offset).
        const q=XR_GRIP_TO_GLOVE[right?"right":"left"],c=XR_GLOVE_FIST_CENTRE;
        // The fist centre (model Y/Z, X 0) lands on the anchor: position = -(rotation x scaled centre).
        const centre=new pc.Quat(q[0],q[1],q[2],q[3]).transformVector(new pc.Vec3(0,k*c.y,k*c.z),new pc.Vec3());
        glbEntity.setLocalRotation(q[0],q[1],q[2],q[3]);glbEntity.setLocalPosition(-centre.x,-centre.y,-centre.z);
      }else{glbEntity.setLocalPosition(0,0,gloveGeometry.offsetZ);glbEntity.setLocalEulerAngles(0,0,0);}
      this.applyEquipmentGlbAppearance(glbEntity,resourceId,color,alpha);
    }else{
      const body=entries[1],accent=entries[2];if(!body||!accent)return;
      body.enabled=true;this.equipmentUsed?.add(body);body.name=`equipment-${role}-body`;this.applyLocalBox(body,0,0,gloveGeometry.offsetZ,gloveGeometry.x,gloveGeometry.y,gloveGeometry.z,role==="right_wrist");
      accent.enabled=true;this.equipmentUsed?.add(accent);accent.name=`equipment-${role}-accent`;this.applyLocalBox(accent,0,0,gloveGeometry.offsetZ,gloveGeometry.x*0.55,gloveGeometry.y*0.45,gloveGeometry.z*0.55,role==="right_wrist");
      this.updateEquipmentMaterial(body,color,alpha,1,"equipment/boxing-glove-v1");
      this.updateEquipmentMaterial(accent,"#F2F5FB",alpha,1,"equipment/boxing-glove-v1-accent");
    }
    this.equipmentDiagnostics=Object.freeze({instanceCount:1,roles:Object.freeze([role]),modes:Object.freeze([`${role}:boxing`]),depthTest:true,depthWrite:Boolean(glbEntity),assetMode:glbEntity?"glb":"primitive"});
  }
  /** Visual origin only. The host still aims and selects with the native XR pointer.
   * @param {string} hand */
  getXrEquipmentRayOrigin(hand){
    if(!this.xr?.presenting||this.hosted?.parked||(hand!=="left"&&hand!=="right"))return null;
    const role=`${hand}_wrist`,root=this.equipmentPoseRoots.get(role);
    if(!root?.enabled)return null;
    const leaving=equipmentSwapLeavingMode(this.equipmentSwap,role);
    const visible=(asset)=>!(asset==="flow-saber-v1"?leaving==="flow":leaving==="boxing")&&this.equipmentPools.get(`equipment/${asset}:${role}`)?.some((child,i)=>i>0&&child.enabled);
    const point=visible("flow-saber-v1")?new pc.Vec3(saberGeometry.length,0,0):
      visible("boxing-glove-v1")?new pc.Vec3(0,0,gloveGeometry.offsetZ):null;
    return point?root.getWorldTransform().transformPoint(point):null;
  }
  /** Two bounded role roots own all mode-specific GLB/fallback children. Resource-mode
   * transitions may retain one disabled GLB plus fallback children, but maps reuse those
   * identities and never grow after each role/mode combination has been staged once. */
  createEquipmentPoseRoot(assetId){const role=equipmentRoles.find((candidate)=>assetId.endsWith(`:${candidate}`));if(!role)throw new TypeError("Equipment pool role is invalid");let root=this.equipmentPoseRoots.get(role);if(!root){root=new pc.Entity(`equipment-${role}-pose-root`,this.app);root.enabled=false;(this.hosted?.flat?.equipmentGroup??this.gameplayRoot).addChild(root);this.equipmentPoseRoots.set(role,root);}return root;}
  acquireEquipmentPrimitiveChildren(assetId,types){let entries=this.equipmentPools.get(assetId);if(!entries){entries=[this.createEquipmentPoseRoot(assetId)];this.equipmentPools.set(assetId,entries);}let children=this.equipmentPrimitiveChildren.get(assetId);if(!children){children=types.map((type,index)=>{const child=this.makeDetachedEntity(`equipment-${index}`,type);for(const mi of child.render?.meshInstances??[])mi.castShadow=true;entries[0].addChild(child);entries.push(child);return child;});this.equipmentPrimitiveChildren.set(assetId,children);}return[entries[0],...children];}
  applyResolvedEquipmentPose(root,pose){const presentation=judgeToPresentationPoint(pose.anchor);root.enabled=true;root.setLocalPosition(presentation.x,presentation.y,pose.anchor.z);root.setLocalScale(pose.scale,pose.scale,pose.scale);root.setLocalRotation(pose.orientation.x,pose.orientation.y,pose.orientation.z,pose.orientation.w);}
  applyLocalCylinder(entity,midpointX,length,radius){entity.setLocalPosition(midpointX,0,0);entity.setLocalScale(2*radius,length,2*radius);entity.setLocalEulerAngles(0,0,-90);}
  applyLocalBox(entity,x,y,z,halfX,halfY,halfZ,mirrorX=false){entity.setLocalPosition(x,y,z);entity.setLocalScale((mirrorX?-1:1)*2*halfX,2*halfY,2*halfZ);entity.setLocalEulerAngles(0,0,0);}
  /**
   * 0.0.61 L-F3: lighting-independent equipment material (emissive-dominant,
   * marker-family treatment). gain>1 pushes a brighter beam core. Flow saber
   * parts use additive blending for the glow look; the boxing glove uses
   * normal blending + depth write so it reads as a solid object, not a glow.
   */
  updateEquipmentMaterial(entity,colorToken,alpha,gain,kind){const material=this.entityMaterials.get(entity);if(!material)return;const rgba=colorTokenToRgba(colorToken,[0.85,0.95,1,1]);const clamp01=(value)=>Math.min(1,Math.max(0,value));const isSaber=kind.startsWith("equipment/flow-saber-v1");const r=clamp01(rgba[0]*gain),g=clamp01(rgba[1]*gain),b=clamp01(rgba[2]*gain),emissive=isSaber?1:.4,opacity=clamp01(alpha*rgba[3]),state={kind,diffuseR:rgba[0],diffuseG:rgba[1],diffuseB:rgba[2],emissiveR:emissive*r,emissiveG:emissive*g,emissiveB:emissive*b,opacity,blendType:isSaber?pc.BLEND_ADDITIVE:pc.BLEND_NORMAL,depthTest:true,depthWrite:!isSaber,useLighting:false,cull:pc.CULLFACE_NONE,diffuseMap:null,emissiveMap:null,opacityMap:null,diffuseMapChannel:material.diffuseMapChannel,emissiveMapChannel:material.emissiveMapChannel,opacityMapChannel:material.opacityMapChannel};if(materialStateIsUnchanged(material,this.materialStates.get(material),state))return;material.diffuse.set(state.diffuseR,state.diffuseG,state.diffuseB);material.emissive.set(state.emissiveR,state.emissiveG,state.emissiveB);material.opacity=state.opacity;material.blendType=state.blendType;material.depthTest=state.depthTest;material.depthWrite=state.depthWrite;material.useLighting=state.useLighting;material.cull=state.cull;material.diffuseMap=null;material.emissiveMap=null;material.opacityMap=null;material.update();this.materialStates.set(material,state);}
  renderLandmarkOverlay(landmarks,options={}){if(!this.app||this.destroyed||this.contextLost)return{status:this.describe(),pointCount:0,lineVertexCount:0};this.clearOverlayEntities();const surface=normalizeOverlaySurfaceDescriptor({viewportWidth:this.canvas.width,viewportHeight:this.canvas.height,...options.surface});const min=options.minVisibility??0;const visible=landmarks.filter((entry)=>(typeof entry.v==="number"?entry.v:1)>=min);const byId=new Map(visible.map((entry)=>[entry.id,entry]));const color=rgbaToHex(options.color??[0.24,0.9,0.45,0.95]);for(const landmark of visible){const p=mapNormalizedLandmarkToViewport(landmark,surface);const position=gridPositionForNormalized(p.x/surface.viewportWidth,p.y/surface.viewportHeight,0.42);this.addOverlayDisc(`landmark-${landmark.id??this.overlayEntities.length}`,position.x,position.y,position.z,(options.pointSize??6)/42,color);}let lines=0;for(const [aId,bId] of options.connections??[]){const a=byId.get(aId),b=byId.get(bId);if(!a||!b)continue;const ap=mapNormalizedLandmarkToViewport(a,surface),bp=mapNormalizedLandmarkToViewport(b,surface);this.addOverlayLine(ap,bp,surface,color);lines+=2;}this.manualTick();this.drawCount+=visible.length+lines/2;this.state="running";return{status:this.describe(),pointCount:visible.length,lineVertexCount:lines};}
  setDebugCameraEnabled(enabled){
    const next=Boolean(enabled)&&!this.destroyed&&Boolean(this.canvas)&&Boolean(this.app);if(this.debugEnabled===next)return this.describe();
    if(!next){this.clearDebugInteractionState(true);this.debugEnabled=false;this.debugCameraAuthoringInputEnabled=true;this.removeDebugListeners();this.resetProductionCameraParallax();this.resetDebugCamera();return this.describe();}
    this.removeDebugListeners();this.clearDebugInteractionState(true);this.resetProductionCameraParallax();this.debugEnabled=true;this.debugCameraAuthoringInputEnabled=true;
    // 0.0.96: initialize the debug camera to the current production camera pose for the
    // active mode so Test mode starts at the same position/rotation as Play mode.
    // Without this, the debug camera retains its previous state (or constructor defaults),
    // causing a visible mismatch when entering Test mode.
    const activePose=this.gameplayCameraPoses[gameplayCameraModeForPresentation(this.activeGameplayCameraMode)]??defaultGameplayCameraPose;
    this.debugPosition={...activePose.position};this.debugPitch=activePose.rotationEulerDegrees.xPitch*Math.PI/180;this.debugYaw=activePose.rotationEulerDegrees.yYaw*Math.PI/180;this.debugProjection={...activePose.projection};this.debugLastFrameTimeMs=null;
    const canvas=this.canvas;const on=(target,type,listener,options)=>{target.addEventListener(type,listener,options);this.debugListeners.push(()=>target.removeEventListener(type,listener,options));};
    on(canvas,"contextmenu",(event)=>{if(this.debugCameraAuthoringInputEnabled)event.preventDefault();});
    on(canvas,"mousedown",(event)=>{if(event.button!==2||!this.debugCameraAuthoringInputEnabled)return;event.preventDefault();if(this.debugCaptureReleasePending)return;if(this.debugCaptureMode!=="none")this.exitDebugCapture(true);else this.enterDebugPointerCapture();});
    on(document,"pointerlockchange",()=>this.handleDebugPointerLockChange(canvas));
    on(document,"pointerlockerror",()=>this.handleDebugPointerLockError(canvas));
    on(document,"mousemove",(event)=>{if(!this.debugEnabled||!this.debugCameraAuthoringInputEnabled||this.debugCaptureReleasePending||!debugMouseCaptureModes.includes(this.debugCaptureMode))return;this.applyDebugLookDelta(event.movementX,event.movementY,0.0025);});
    on(window,"keydown",(event)=>{if(!this.debugEnabled||!this.debugCameraAuthoringInputEnabled)return;if(event.code==="Escape"&&this.debugCaptureMode!=="none"){event.preventDefault();this.exitDebugCapture(true);return;}if(event.code==="ShiftLeft"||event.code==="ShiftRight"){this.debugShiftActive=true;event.preventDefault();return;}const intent=debugKeyIntents[event.code];if(!intent)return;this.debugKeyboardIntents.add(intent);event.preventDefault();});
    on(window,"keyup",(event)=>{if(!this.debugCameraAuthoringInputEnabled)return;if(event.code==="ShiftLeft"||event.code==="ShiftRight"){this.debugShiftActive=false;return;}const intent=debugKeyIntents[event.code];if(intent)this.debugKeyboardIntents.delete(intent);});
    on(window,"blur",()=>this.clearDebugInteractionState(true));
    on(document,"visibilitychange",()=>{if(document.visibilityState==="hidden")this.clearDebugInteractionState(true);});
    on(canvas,"touchstart",(event)=>this.onDebugTouchStart(event),{passive:false});
    on(canvas,"touchmove",(event)=>this.onDebugTouchMove(event),{passive:false});
    on(canvas,"touchend",(event)=>this.onDebugTouchEnd(event),{passive:false});
    on(canvas,"touchcancel",(event)=>this.onDebugTouchCancel(event),{passive:false});
    return this.describe();
  }
  setDebugCameraAuthoringInputEnabled(enabled){if(typeof enabled!=="boolean")throw new TypeError("Debug camera authoring input enabled state must be boolean");if(this.destroyed)return this.describe();if(this.debugCameraAuthoringInputEnabled===enabled)return this.describe();this.debugCameraAuthoringInputEnabled=enabled;if(!enabled)this.clearDebugInteractionState(true);return this.describe();}
  setDebugCameraMovementIntent(intent,active){if(!debugMovementIntents.includes(intent))throw new TypeError(`Unknown debug camera movement intent: ${String(intent)}`);if(typeof active!=="boolean")throw new TypeError("Debug camera movement intent active state must be boolean");if(!this.debugEnabled||this.destroyed)return this.describe();if(active)this.debugDomIntents.add(intent);else this.debugDomIntents.delete(intent);return this.describe();}
  setDebugCameraSpeedMode(mode){if(!debugSpeedModes.includes(mode))throw new TypeError(`Unknown debug camera speed mode: ${String(mode)}`);if(!this.debugEnabled||this.destroyed)return this.describe();this.debugGuiSpeedMode=mode;return this.describe();}
  releaseDebugCameraAuthoringInput(){if(this.debugEnabled&&!this.destroyed)this.clearDebugInteractionState(true);return this.describe();}
  /** Strictly normalize unknown v1 data and apply it only to the live rendered debug camera after authoring input is released. @param {unknown} value */
  async loadDebugCameraPose(value){
    const pose=normalizeGameplayCameraPose(value),canvas=this.canvas,app=this.app,cameraEntity=this.cameraEntity;
    this.assertDebugCameraPoseAuthoringReady("load");
    this.clearDebugInteractionState(true);
    await this.waitForDebugCaptureRelease();
    if(canvas!==this.canvas||app!==this.app||cameraEntity!==this.cameraEntity)throw new Error("Debug camera pose load became stale");
    this.assertDebugCameraPoseAuthoringReady("load",true);
    this.debugPosition={...pose.position};this.debugPitch=pose.rotationEulerDegrees.xPitch*Math.PI/180;this.debugYaw=pose.rotationEulerDegrees.yYaw*Math.PI/180;this.debugProjection={...pose.projection};this.debugLastFrameTimeMs=null;this.applyPose(pose);
    return pose;
  }
  enterDebugPointerCapture(){
    if(!this.debugEnabled||!this.debugCameraAuthoringInputEnabled||!this.canvas||this.debugCaptureReleasePending||this.debugCaptureMode!=="none")return;const canvas=this.canvas;this.captureDebugCursor(canvas);this.debugCaptureMode="fallback";
    try{const pending=canvas.requestPointerLock?.();if(pending&&typeof pending.then==="function"){const request={canvas,promise:pending};this.debugPointerLockRequest=request;pending.then(()=>{if(this.debugPointerLockRequest===request)this.debugPointerLockRequest=null;if(this.debugCaptureReleasePending||!this.debugEnabled||this.destroyed)this.exitDebugCapture(true);}).catch(()=>{if(this.debugPointerLockRequest===request)this.debugPointerLockRequest=null;if(this.debugCaptureReleasePending)this.finalizeDebugCapture(canvas);});}}
    catch{this.debugPointerLockRequest=null;/* bounded fallback remains active */}
  }
  exitDebugCapture(exitPointerLock){
    const canvas=this.debugCaptureCursor?.canvas??this.canvas;if(!canvas){this.finalizeDebugCapture(null);return;}
    const locked=exitPointerLock&&typeof document!=="undefined"&&document.pointerLockElement===canvas,pendingRequest=this.debugPointerLockRequest?.canvas===canvas;
    if(locked||pendingRequest){if(!this.debugCaptureReleasePending){this.debugCaptureReleasePending={canvas};this.installDebugReleaseListener();}if(locked){try{document.exitPointerLock?.();}catch{this.finalizeDebugCapture(canvas);}}return;}
    this.finalizeDebugCapture(canvas);
  }
  handleDebugPointerLockChange(canvas){
    if(typeof document==="undefined")return;const locked=document.pointerLockElement===canvas;
    if(locked){if(this.debugCaptureMode==="none"||this.debugCaptureReleasePending||!this.debugEnabled||this.destroyed){if(!this.debugCaptureReleasePending){this.debugCaptureReleasePending={canvas};this.installDebugReleaseListener();}try{document.exitPointerLock?.();}catch{this.finalizeDebugCapture(canvas);}return;}if(this.debugCaptureMode!=="none"){this.debugCaptureMode="pointer";this.applyCapturedDebugCursor(canvas);}return;}
    if(this.debugCaptureReleasePending?.canvas===canvas||this.debugCaptureMode==="pointer")this.finalizeDebugCapture(canvas);
  }
  handleDebugPointerLockError(canvas){if(typeof document!=="undefined"&&document.pointerLockElement===canvas)return;if(this.debugCaptureReleasePending?.canvas===canvas)this.finalizeDebugCapture(canvas);else if(this.debugCaptureMode==="pointer")this.debugCaptureMode="fallback";}
  captureDebugCursor(canvas){if(this.debugCaptureCursor?.canvas!==canvas){const inline=canvas.style?.cursor??"",computed=typeof getComputedStyle==="function"?getComputedStyle(canvas).cursor:inline||"default";this.debugCaptureCursor={canvas,inline,computed};}this.applyCapturedDebugCursor(canvas);}
  applyCapturedDebugCursor(canvas){if(canvas.style)canvas.style.cursor="none";}
  restoreDebugCursor(canvas){const snapshot=this.debugCaptureCursor;if(!snapshot||snapshot.canvas!==canvas)return;if(canvas.style)canvas.style.cursor=snapshot.inline;const restored=typeof getComputedStyle==="function"?getComputedStyle(canvas).cursor:canvas.style?.cursor;if(canvas.style&&restored==="none"&&snapshot.computed!=="none")canvas.style.cursor=snapshot.computed||"default";this.debugCaptureCursor=null;}
  finalizeDebugCapture(canvas){this.debugCaptureMode="none";this.debugTouchToggle=null;this.debugTouchDrag=null;this.debugCaptureReleasePending=null;if(canvas)this.restoreDebugCursor(canvas);this.removeDebugReleaseListener();for(const resolve of this.debugReleaseWaiters.splice(0))resolve();}
  waitForDebugCaptureRelease(){if(!this.debugCaptureReleasePending&&!this.debugPointerLockRequest&&this.debugCaptureMode==="none"&&(!this.canvas||typeof document==="undefined"||document.pointerLockElement!==this.canvas))return Promise.resolve();return new Promise((resolve)=>this.debugReleaseWaiters.push(resolve));}
  installDebugReleaseListener(){if(this.debugReleaseListener||typeof document==="undefined")return;const listener=()=>{const pending=this.debugCaptureReleasePending;if(pending)this.handleDebugPointerLockChange(pending.canvas);};document.addEventListener("pointerlockchange",listener);this.debugReleaseListener=()=>document.removeEventListener("pointerlockchange",listener);}
  removeDebugReleaseListener(){const remove=this.debugReleaseListener;this.debugReleaseListener=null;remove?.();}
  clearDebugInteractionState(exitPointerLock){this.debugKeyboardIntents.clear();this.debugDomIntents.clear();this.debugShiftActive=false;this.debugLastFrameTimeMs=null;this.exitDebugCapture(exitPointerLock);}
  applyDebugLookDelta(deltaX,deltaY,sensitivity){if(!this.debugCameraAuthoringInputEnabled||!Number.isFinite(deltaX)||!Number.isFinite(deltaY))return;this.debugYaw=normalizeRadians(this.debugYaw-deltaX*sensitivity);this.debugPitch=clamp(this.debugPitch-deltaY*sensitivity,-1.35,1.35);this.applyDebugPose();}
  onDebugTouchStart(event){
    if(!this.debugEnabled||!this.debugCameraAuthoringInputEnabled)return;const touches=Array.from(event.touches);
    if(touches.length===2){this.debugTouchDrag=null;this.debugTouchToggle={startedAt:event.timeStamp,points:new Map(touches.map((touch)=>[touch.identifier,{x:touch.clientX,y:touch.clientY}])),moved:false,maxTouches:2};if(this.debugCaptureMode==="touch")event.preventDefault();return;}
    if(touches.length===1&&this.debugCaptureMode==="touch"){const touch=touches[0];this.debugTouchToggle=null;this.debugTouchDrag={identifier:touch.identifier,x:touch.clientX,y:touch.clientY};event.preventDefault();return;}
    if(touches.length>2){this.debugTouchToggle=null;this.debugTouchDrag=null;if(this.debugCaptureMode==="touch")event.preventDefault();}
  }
  onDebugTouchMove(event){
    if(!this.debugEnabled||!this.debugCameraAuthoringInputEnabled)return;const touches=Array.from(event.touches),toggle=this.debugTouchToggle;
    if(toggle){toggle.maxTouches=Math.max(toggle.maxTouches,touches.length);if(touches.length!==2)toggle.moved=true;for(const touch of touches){const start=toggle.points.get(touch.identifier);if(!start||Math.hypot(touch.clientX-start.x,touch.clientY-start.y)>DEBUG_TOUCH_TAP_MAX_MOVE_PX)toggle.moved=true;}if(this.debugCaptureMode==="touch")event.preventDefault();return;}
    const drag=this.debugTouchDrag;if(this.debugCaptureMode!=="touch"||!drag)return;const touch=touches.find((entry)=>entry.identifier===drag.identifier);if(!touch){this.debugTouchDrag=null;return;}const deltaX=touch.clientX-drag.x,deltaY=touch.clientY-drag.y;drag.x=touch.clientX;drag.y=touch.clientY;this.applyDebugLookDelta(deltaX,deltaY,0.006);event.preventDefault();
  }
  onDebugTouchEnd(event){
    if(!this.debugEnabled||!this.debugCameraAuthoringInputEnabled)return;const wasTouchCaptured=this.debugCaptureMode==="touch",toggle=this.debugTouchToggle;if(wasTouchCaptured)event.preventDefault();
    if(toggle&&event.touches.length===0){const duration=event.timeStamp-toggle.startedAt,valid=toggle.maxTouches===2&&!toggle.moved&&duration>=0&&duration<=DEBUG_TOUCH_TAP_MAX_MS;this.debugTouchToggle=null;if(valid){if(wasTouchCaptured)this.exitDebugCapture(true);else if(!this.debugCaptureReleasePending){this.exitDebugCapture(true);if(!this.debugCaptureReleasePending)this.debugCaptureMode="touch";}}}
    if(this.debugTouchDrag&&!Array.from(event.touches).some((touch)=>touch.identifier===this.debugTouchDrag.identifier))this.debugTouchDrag=null;
  }
  onDebugTouchCancel(event){if(!this.debugCameraAuthoringInputEnabled)return;if(this.debugCaptureMode==="touch")event.preventDefault();this.debugTouchToggle=null;this.debugTouchDrag=null;}
  /** Whether the requested immersive mode is available; never substitutes VR for AR. @param {"vr"|"ar"} [mode] */
  isXrAvailable(mode="vr"){if(mode!=="vr"&&mode!=="ar")throw new TypeError("xr_mode_invalid");return Boolean(this.app?.xr?.supported&&this.app.xr.isAvailable(mode==="ar"?pc.XRTYPE_AR:pc.XRTYPE_VR));}
  /** Subscribe to VR/AR availability changes. @param {()=>void} listener @returns {()=>void} */
  onXrAvailabilityChange(listener){const xr=this.app?.xr;if(!xr)return()=>{};const handler=()=>listener();xr.on("available",handler);return()=>xr.off("available",handler);}
  /**
   * Present gameplay in the requested immersive mode (default VR). AR requires actual alpha-blend.
   * Hosted callers own session requests and camera clear; this facade only joins a matching session.
   * While presenting, PlayCanvas owns the
   * frame loop (XRSession.requestAnimationFrame) and `onFrame` runs once per XRFrame, before the
   * scene renders; render calls made inside it stage the scene without ticking the app. The headset
   * pose drives the camera under a rig entity whose transform maps reference-space metres into
   * presentation world units: world = position + R_y(yawDegrees) * (metres * scale). Nose camera
   * parallax, the responsive FOV, the fixed camera pose and manual canvas sizing are all suspended.
   * Must be called from a user gesture.
   * @param {{rig:{position:{x:number,y:number,z:number},yawDegrees:number,scale:number},onFrame:(info:{frame:unknown,timestampMs:number})=>void,onEnd?:()=>void,spaceType?:string,mode?:"vr"|"ar"}} options
   * @returns {Promise<void>}
   */
  startXrPresentation(options){
    return new Promise((resolve,reject)=>{
      const app=this.app,camera=this.cameraEntity,mode=options?.mode===undefined?"vr":options.mode;
      if(mode!=="vr"&&mode!=="ar")throw new TypeError("xr_mode_invalid");
      if(!app||!camera||this.destroyed||this.contextLost||!app.xr){reject(new Error("xr_renderer_unavailable"));return;}
      if(this.xr){reject(new Error("xr_already_presenting"));return;}
      if(this.hosted){this.joinHostedXr(options,resolve,reject);return;}
      if(!this.isXrAvailable(mode)){reject(new Error("xr_unavailable"));return;}
      if(typeof options?.onFrame!=="function")throw new TypeError("xr_on_frame_required");
      const rig=new pc.Entity("aero-xr-rig",app);app.root.addChild(rig);
      const state={presenting:false,requestedMode:mode,effectiveMode:null,environmentBlendMode:null,restoreClearColor:mode==="ar"?camera.camera.clearColor.clone():null,rejectStart:reject,space:null,rig,onFrame:options.onFrame,onEnd:typeof options.onEnd==="function"?options.onEnd:null,offUpdate:null,offEnd:null};
      this.xr=state;try{this.setXrRig(options.rig);}catch(error){state.rejectStart=null;this.finishXrPresentation(state);reject(error);return;}
      this.setDebugCameraEnabled(false);this.resetProductionCameraParallax();
      camera.reparent(rig);camera.setLocalPosition(0,0,0);camera.setLocalEulerAngles(0,0,0);
      const onUpdate=(frame)=>{if(this.xr!==state||!state.presenting)return;try{state.onFrame({frame,timestampMs:globalThis.performance?.now?.()??Date.now()});}catch(error){console.error("xr frame failed:",error);}};
      const onEnd=()=>this.finishXrPresentation(state);
      app.xr.on("update",onUpdate);app.xr.on("end",onEnd);
      state.offUpdate=()=>app.xr?.off("update",onUpdate);state.offEnd=()=>app.xr?.off("end",onEnd);
      // Hand the loop back to PlayCanvas: the instance no-op shadows AppBase.requestAnimationFrame.
      delete app.requestAnimationFrame;
      const begin=(space,fallback)=>{state.space=space;try{camera.camera.startXr(mode==="ar"?pc.XRTYPE_AR:pc.XRTYPE_VR,space,{callback:(error)=>{if(this.xr!==state)return;if(error){if(fallback){fallback(error);return;}state.rejectStart=null;this.finishXrPresentation(state);reject(error);return;}
        const validationError=this.xrSessionError(mode);
        if(validationError){state.rejectStart=null;const finish=()=>{this.finishXrPresentation(state);reject(validationError);};if(app.xr.active){app.xr.end(finish);}else finish();return;}
        state.effectiveMode=mode;state.environmentBlendMode=app.xr.session?.environmentBlendMode??null;state.rejectStart=null;state.presenting=true;this.applyClearColor();this.syncXrHud();this.syncXrDevPanel();this.applyXrPerformance(true);resolve();}});}catch(error){state.rejectStart=null;this.finishXrPresentation(state);reject(error);}};
      const space=options.spaceType??pc.XRSPACE_LOCALFLOOR;
      begin(space,mode==="vr"&&space===pc.XRSPACE_LOCALFLOOR?()=>begin(pc.XRSPACE_LOCAL,null):null);
    });
  }
  /** PlayCanvas's manager type is authoritative; native XRSession exposes blend, not session type. */
  xrSessionError(mode){const xr=this.app?.xr;if(xr?.type!==(mode==="ar"?pc.XRTYPE_AR:pc.XRTYPE_VR))return new Error("xr_mode_mismatch");if(mode==="ar"&&xr.session?.environmentBlendMode!=="alpha-blend")return new Error("xr_ar_blend_unsupported");return null;}
  /** Hosted: join the host's running XR session (no new session; the host keeps the loop and the rig). */
  joinHostedXr(options,resolve,reject){
    const app=this.app,hosted=this.hosted;
    if(!app?.xr?.active||!hosted){reject(new Error("xr_host_not_presenting"));return;}
    if(typeof options?.onFrame!=="function")throw new TypeError("xr_on_frame_required");
    const mode=options.mode===undefined?"vr":options.mode;
    if(mode!=="vr"&&mode!=="ar")throw new TypeError("xr_mode_invalid");
    const validationError=this.xrSessionError(mode);if(validationError){reject(validationError);return;}
    const state={presenting:true,hosted:true,requestedMode:mode,effectiveMode:mode,environmentBlendMode:app.xr.session?.environmentBlendMode??null,space:app.xr.spaceType??null,rig:hosted.rig,onFrame:options.onFrame,onEnd:typeof options.onEnd==="function"?options.onEnd:null,offUpdate:null,offEnd:null};
    this.xr=state;try{this.setXrRig(options.rig);}catch(error){this.finishXrPresentation(state);reject(error);return;}this.setDebugCameraEnabled(false);this.resetProductionCameraParallax();
    const onUpdate=(frame)=>{if(this.xr!==state)return;try{state.onFrame({frame,timestampMs:globalThis.performance?.now?.()??Date.now()});}catch(error){console.error("xr frame failed:",error);}};
    const onEnd=()=>this.finishXrPresentation(state);
    app.xr.on("update",onUpdate);app.xr.on("end",onEnd);
    state.offUpdate=()=>app.xr?.off("update",onUpdate);state.offEnd=()=>app.xr?.off("end",onEnd);
    this.syncXrHud();this.syncXrDevPanel();this.applyXrPerformance(true);resolve();
  }
  /**
   * Quest performance while presenting: fixed foveated rendering, a 90 Hz request (72 Hz fallback) and no
   * dynamic shadow map (a 2048 PCF map is costly on mobile GPUs and barely visible in VR).
   * Restored on exit, so flat rendering is unchanged.
   * @param {boolean} on
   */
  applyXrPerformance(on){const xr=this.app?.xr,light=this.xr?.hosted?null:this.shadowLightEntity?.light;try{if(on&&xr){if(xr.fixedFoveation!==null&&xr.fixedFoveation!==undefined)xr.fixedFoveation=foveationRequestedByUrl()??1;const rates=xr.supportedFrameRates;if(rates?.includes(90))xr.updateTargetFrameRate(90);else if(rates?.includes(72))xr.updateTargetFrameRate(72);}}catch{}if(light){if(on){this.xrShadowsWere=light.castShadows;light.castShadows=false;}else if(this.xrShadowsWere!==undefined){light.castShadows=this.xrShadowsWere;this.xrShadowsWere=undefined;}}if(!this.xr?.hosted)this.warmPooledPrograms();}
  /**
   * Move the VR rig (reference-space metres to presentation world units). Optional `hitPlaneDistanceM` (metres from the
   * body centre to the hit plane along facing, finite >= 0) enables the VR track join onto the theme floor (setXrFloor).
   * @param {AeroXrRig} rig
   */
  setXrRig(rig){const entity=this.xr?.rig;if(!entity)return;const p=rig?.position;if(!p||![p.x,p.y,p.z,rig.yawDegrees,rig.scale].every(Number.isFinite)||rig.scale<=0||(rig.hitPlaneDistanceM!==undefined&&(typeof rig.hitPlaneDistanceM!=="number"||!Number.isFinite(rig.hitPlaneDistanceM)||rig.hitPlaneDistanceM<0)))throw new TypeError("xr_rig_invalid");this.xrRigState=Object.freeze({position:Object.freeze({x:p.x,y:p.y,z:p.z}),yawDegrees:rig.yawDegrees,scale:rig.scale,...(rig.hitPlaneDistanceM===undefined?{}:{hitPlaneDistanceM:rig.hitPlaneDistanceM})});if(this.xr?.hosted){this.placeHostedWorld(rig);}else{entity.setLocalPosition(p.x,p.y,p.z);entity.setLocalEulerAngles(0,rig.yawDegrees,0);entity.setLocalScale(rig.scale,rig.scale,rig.scale);}this.syncXrHud();}
  /** Hosted: the world root (child of the host rig, metres) is the inverse of the standalone rig, so presentation space lands on the athlete the same way. @param {{position:{x:number,y:number,z:number},yawDegrees:number,scale:number}} rig */
  placeHostedWorld(rig){const root=this.worldRoot;if(!root||!this.hosted)return;const m=new pc.Mat4().setTRS(new pc.Vec3(rig.position.x,rig.position.y,rig.position.z),new pc.Quat().setFromEulerAngles(0,rig.yawDegrees,0),new pc.Vec3(rig.scale,rig.scale,rig.scale)).invert();root.setLocalPosition(m.getTranslation(new pc.Vec3()));root.setLocalEulerAngles(0,-rig.yawDegrees,0);root.setLocalScale(1/rig.scale,1/rig.scale,1/rig.scale);}
  /**
   * Hosted, end of a run (m5ix.19): keep the gameplay world in the host scene, hidden, instead of destroying it.
   * Ends a joined XR presentation (never the host's session) or the flat frame driver, hides every pooled entity,
   * takes the gameplay layers off the host camera and gives back its colour settings and pose. Nothing is freed or
   * allocated; attachHosted with the same application brings the world back as it was. detach() still frees it.
   * keepScene (VR, next playlist song ready): the finished track and sabers stay drawn until the next song's first
   * frame replaces them. releaseHostedScene() hides them if that song does not follow at once.
   * @param {{keepScene?:boolean}} [options]
   */
  parkHosted({keepScene=false}={}){
    const hosted=this.hosted;if(!hosted||hosted.parked||this.destroyed)return this.describe();
    if(this.xr)this.finishXrPresentation(this.xr);
    this.stopHostedFlat();this.xrHudRequest=null;if(this.xrHud)this.xrHud.entity.enabled=false;this.xrDevPanelRequest=null;if(this.xrDevPanel)this.xrDevPanel.entity.enabled=false;
    if(this.hazardGlowEntity)this.hazardGlowEntity.enabled=false;this.disableBombExplosions();
    hosted.parked=true;hosted.sceneKept=keepScene;projectionReadyRenderers.delete(this);this.state="ready";
    if(keepScene)this.setSaberClashInactive();else this.hideParkedWorld();
    return this.describe();
  }
  /** Hide a scene kept by parkHosted({keepScene:true}), whether or not the next song has attached yet. */
  releaseHostedScene(){
    const hosted=this.hosted;if(!hosted?.sceneKept||this.destroyed)return;
    hosted.sceneKept=false;if(hosted.parked)this.hideParkedWorld();else{this.clearSceneObjects();this.clearOverlayEntities();}
  }
  hideParkedWorld(){
    const hosted=/** @type {NonNullable<typeof this.hosted>} */(this.hosted);
    this.clearSceneObjects();this.clearOverlayEntities();
    if(this.hostedWorldRoot)this.hostedWorldRoot.enabled=false;
    const cam=this.cameraEntity?.camera,ids=this.gameplayLayerIds();
    if(cam){cam.layers=cam.layers.filter((id)=>!ids.includes(id));cam.gammaCorrection=hosted.restore.gammaCorrection;cam.toneMapping=hosted.restore.toneMapping;}
    if(this.app){this.app.scene.ambientLight=hosted.restore.ambient;this.app.scene.exposure=hosted.restore.exposure;}
    this.removeEmptyLayerSkip();
  }
  /** Bring a parked hosted world back under (possibly another) camera and rig of the same application. @param {import("playcanvas").Entity} camera @param {import("playcanvas").Entity} rig */
  unparkHosted(camera,rig){
    const hosted=/** @type {NonNullable<typeof this.hosted>} */(this.hosted),cam=camera.camera,scene=/** @type {import("playcanvas").AppBase} */(this.app).scene,root=/** @type {import("playcanvas").Entity} */(this.hostedWorldRoot);
    // A kept scene never gave the host its settings back, so the saved ones are still right.
    if(!hosted.sceneKept)hosted.restore={gammaCorrection:cam.gammaCorrection,toneMapping:cam.toneMapping,ambient:scene.ambientLight.clone(),exposure:scene.exposure};
    cam.gammaCorrection=pc.GAMMA_SRGB;cam.toneMapping=pc.TONEMAP_LINEAR;scene.ambientLight.set(0.85,0.88,0.95);scene.exposure=1;
    this.cameraEntity=camera;const ids=this.gameplayLayerIds();cam.layers=[...cam.layers.filter((id)=>!ids.includes(id)),...ids];
    if(root.parent!==rig)root.reparent(rig);hosted.rig=rig;root.enabled=true;hosted.parked=false;this.installEmptyLayerSkip();this.hostedWorldReuses+=1;this.state="ready";
  }
  /** @returns {number[]} */
  gameplayLayerIds(){return[this.hitWordLayer,this.xrTurnInkLayer,this.gameplayGridLayer,this.gameplayGuidanceLayer,this.gameplayTargetLayer,this.gameplayColliderOverlayLayer,this.flowColliderOverlayLayer,this.gameplayHazardGlowLayer,this.shadowReceiverLayer].filter(Boolean).map((layer)=>/** @type {import("playcanvas").Layer} */(layer).id);}
  /** The host application is gone: drop the parked world's references without touching its (destroyed) objects. */
  forgetHostedWorld(){
    this.feedbackTextFrame=[];
    this.transitionSign=null;this.gameplayLaneRoot=null;this.removeEmptyLayerSkip();
    if(this.xr){this.xr.offUpdate?.();this.xr.offEnd?.();this.xr=null;}if(this.hosted?.flat){this.hosted.flat.offUpdate();}
    this.xrHud=null;this.xrDevPanel=null;this.xrRigState=null;this.hosted=null;this.hostedWorldRoot=null;this.app=null;this.cameraEntity=null;this.canvas=null;this.shadowLightEntity=null;this.shadowFloorEntity=null;this.hazardGlowEntity=null;this.hazardGlowMaterial=null;this.bombExplosionPool=[];this.saberClashEmitter=null;this.saberClash.active=false;this.gameplayGridLayer=null;this.gameplayGuidanceLayer=null;this.gameplayTargetLayer=null;this.gameplayColliderOverlayLayer=null;this.flowColliderOverlayLayer=null;this.gameplayHazardGlowLayer=null;this.shadowReceiverLayer=null;this.ownedMaterials.clear();this.assetPools=new Map();this.singleDrawMeshes.clear();this.aftermathAssetPools=new Map();this.pool=[];this.guidanceBatches=new Map();this.feedbackPool=[];this.markerPool=[];this.equipmentPools=new Map();this.overlayEntities=[];this.gameplayAssetLoader.dispose();this.environmentOwner.dispose();
  }
  /**
   * Flat hosted mode (m5ix.20, no XR): the host application's own "update" drives gameplay frames, and the host
   * camera views the gameplay world as the standalone flat camera would: the world root (child of the host rig) is
   * scaled so the track lies just above the host's ground (y = 0), and the camera takes the production gameplay
   * pose (parallax, responsive field of view) relative to the rig. The host's sky and world stay in view; the host
   * camera's pose and field of view come back at parkHosted/detach. Requires attachHosted first.
   * @param {{onFrame:(info:{timestampMs:number})=>void}} options
   */
  startHostedFlat(options){
    const hosted=this.hosted,app=this.app,camera=this.cameraEntity,root=this.hostedWorldRoot;
    if(!hosted||hosted.parked||!app||!camera?.camera||!root)throw new Error("hosted_renderer_not_attached");
    if(this.xr)throw new Error("xr_already_presenting");
    if(typeof options?.onFrame!=="function")throw new TypeError("hosted_on_frame_required");
    this.stopHostedFlat();
    const anchor=(/** @type {Record<string,ReturnType<typeof normalizeGameplayCameraPose>>} */(this.gameplayCameraPoses).flow??defaultGameplayCameraPose).position,rigY=hosted.rig.getPosition().y;
    // Rig height above the ground over the camera's height above the track surface (floorY - 0.08), less a 4 cm gap.
    const scale=Math.max(.2,(rigY-.04)/Math.max(.5,anchor.y-(gameplayWorldGrid.floorY-.08)));
    const restore={position:camera.getLocalPosition().clone(),euler:camera.getLocalEulerAngles().clone(),fov:camera.camera.fov};
    const flat={scale,rigY,lane:/** @type {ReturnType<typeof flatLaneGeometry>|null} */(null),anchor:{x:anchor.x,y:anchor.y,z:anchor.z},restore,offUpdate:()=>{}};
    const onUpdate=()=>{if(this.hosted?.flat!==flat)return;const canvas=/** @type {HTMLCanvasElement} */(app.graphicsDevice?.canvas);if(canvas?.clientWidth&&canvas.clientHeight){this.widthCssPx=canvas.clientWidth;this.heightCssPx=canvas.clientHeight;}try{options.onFrame({timestampMs:globalThis.performance?.now?.()??Date.now()});}catch(error){console.error("hosted frame failed:",error);}};
    app.on("update",onUpdate);flat.offUpdate=()=>app.off("update",onUpdate);hosted.flat=flat;placeHostedFlat(root,flat);
    this.resetProductionCameraParallax();
    return this.describe();
  }
  /** Compress after pose rotation, so even an angled blade tip follows its judge-space X. @param {number} pitch */
  setHostedFlatLanePitch(pitch){
    const flat=this.hosted?.flat;
    if(!flat)return;
    const k=!this.xr?.presenting&&(pitch===.85||pitch===.7)?pitch:1;
    if((flat.lanePitch??1)===k)return;
    flat.lanePitch=k;
    if(k===1){
      for(const root of this.equipmentPoseRoots.values())root.reparent(this.gameplayRoot);
      flat.equipmentGroup?.destroy();
      delete flat.equipmentGroup;
      return;
    }
    if(!flat.equipmentGroup){
      flat.equipmentGroup=new pc.Entity("flat-equipment-pitch",this.app);
      this.gameplayRoot.addChild(flat.equipmentGroup);
      for(const root of this.equipmentPoseRoots.values())root.reparent(flat.equipmentGroup);
    }
    flat.equipmentGroup.setLocalScale(k,1,1);
  }
  /** Give the flat hosted lane VR's real size: its metres per cell and contact distance set the scale, lane length and sign place.
   * @param {{cellMetres:number,hitPlaneDistanceM:number}} lane */
  setHostedFlatLane(lane){
    const {cellMetres,hitPlaneDistanceM}=lane??{};
    if(!Number.isFinite(cellMetres)||cellMetres<=0||!Number.isFinite(hitPlaneDistanceM)||hitPlaneDistanceM<0)throw new TypeError("hosted_flat_lane_invalid");
    const flat=this.hosted?.flat;if(!flat)return;
    if(flat.lane&&flat.scale===cellMetres&&flat.hitPlaneDistanceM===hitPlaneDistanceM)return;
    // The glass stays 4 cm above the host's ground at any scale.
    flat.lane=flatLaneGeometry(cellMetres,hitPlaneDistanceM,flat.anchor.y-(flat.rigY-.04)/cellMetres);
    flat.scale=cellMetres;flat.hitPlaneDistanceM=hitPlaneDistanceM;if(this.hostedWorldRoot)placeHostedFlat(this.hostedWorldRoot,flat);
  }
  /** Contact plane to the far lane end in world units, for the lane now showing (VR or flat hosted), else null. */
  currentLaneFarWorldUnits(){const join=this.currentXrTrackJoin();return join?join.depthWU-join.nearZ:this.xr?.presenting?null:this.hosted?.flat?.lane?.farWU??null;}
  /** Stop the flat hosted frame driver and give the host camera its pose back. */
  stopHostedFlat(){const flat=this.hosted?.flat;if(!flat||!this.hosted)return;this.setHostedFlatLanePitch(1);flat.offUpdate();this.hosted.flat=null;const camera=this.cameraEntity;if(camera?.camera){camera.setLocalPosition(flat.restore.position);camera.setLocalEulerAngles(flat.restore.euler);camera.camera.fov=flat.restore.fov;}}
  /** Flat hosted: the production pose relative to the rig, in the scaled world (see startHostedFlat). @param {ReturnType<typeof normalizeGameplayCameraPose>} pose */
  applyHostedFlatPose(pose){const flat=this.hosted?.flat,camera=this.cameraEntity;if(!flat||!camera?.camera)return;const p=pose.position,r=pose.rotationEulerDegrees;camera.setLocalPosition((p.x-flat.anchor.x)*flat.scale,(p.y-flat.anchor.y)*flat.scale,(p.z-flat.anchor.z)*flat.scale);camera.setLocalEulerAngles(r.xPitch,r.yYaw,r.zRoll);camera.camera.fov=pose.projection.verticalFovDegrees;}
  /**
   * Show (or hide with null) a small in-world text panel for VR. It floats in the athlete's frame at
   * the rig-metre pose (0, 1.9, -1.6), ~1 m wide, facing +Z before the shared gameplay lane transform.
   * It follows authored lane turns, not the headset; unlit, alpha blended and depth-test off.
   * Drawn only while presenting; the texture is re-uploaded only when the text changes. Ending the
   * session clears it. "countdown" draws the first line very large.
   * @param {{lines:string[],emphasis?:"normal"|"countdown"}|null} hud
   */
  setXrHud(hud){
    if(hud===null){this.xrHudRequest=null;if(this.xrHud)this.xrHud.entity.enabled=false;return;}
    if(typeof hud!=="object"||Array.isArray(hud))throw new TypeError("xr_hud_invalid");
    for(const key of Object.keys(hud))if(key!=="lines"&&key!=="emphasis")throw new TypeError(`xr_hud_unknown_field:${key}`);
    const lines=hud.lines;
    if(!Array.isArray(lines)||lines.length<1||lines.length>4||!lines.every((line)=>typeof line==="string"&&line.length<=48))throw new TypeError("xr_hud_lines_invalid");
    const emphasis=hud.emphasis??"normal";if(emphasis!=="normal"&&emphasis!=="countdown")throw new TypeError("xr_hud_emphasis_invalid");
    this.xrHudRequest=Object.freeze({lines:Object.freeze([...lines]),emphasis});
    this.syncXrHud();
  }
  /** Create/update the HUD quad for the current request; never runs outside VR presentation.
   * @param {boolean} [prepareOnly] Allocate the normal hidden quad, without text/visibility/request changes. */
  syncXrHud(prepareOnly=false){
    const request=this.xrHudRequest,rig=this.xr?.presenting?this.xr.rig:null;
    if((!request&&!prepareOnly)||!rig||!this.app||this.destroyed){if(this.xrHud)this.xrHud.entity.enabled=false;return;}
    if(!this.xrHud){
      /** @type {HTMLCanvasElement|OffscreenCanvas|null} */ let canvas=null;
      if(typeof document!=="undefined"&&typeof document.createElement==="function"){canvas=document.createElement("canvas");canvas.width=XR_HUD_CANVAS_WIDTH;canvas.height=XR_HUD_CANVAS_HEIGHT;}
      else if(typeof OffscreenCanvas!=="undefined")canvas=new OffscreenCanvas(XR_HUD_CANVAS_WIDTH,XR_HUD_CANVAS_HEIGHT);
      if(!canvas)return;
      const texture=new pc.Texture(this.app.graphicsDevice,{name:"aero-xr-hud",width:XR_HUD_CANVAS_WIDTH,height:XR_HUD_CANVAS_HEIGHT,format:pc.PIXELFORMAT_RGBA8,mipmaps:true,minFilter:pc.FILTER_LINEAR_MIPMAP_LINEAR,magFilter:pc.FILTER_LINEAR,addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE});
      const material=new pc.StandardMaterial();material.name="aero-xr-hud";material.useLighting=false;material.diffuse=new pc.Color(0,0,0);material.emissive=new pc.Color(1,1,1);material.emissiveMap=texture;material.opacityMap=texture;material.opacityMapChannel="a";material.blendType=pc.BLEND_NORMAL;material.depthTest=false;material.depthWrite=false;material.cull=pc.CULLFACE_NONE;material.update();
      const camera=this.cameraEntity?.camera,layer=camera?.layers.includes(pc.LAYERID_UI)?pc.LAYERID_UI:pc.LAYERID_WORLD;
      const entity=new pc.Entity("aero-xr-hud",this.app);entity.addComponent("render",{type:"plane",material,layers:[layer],castShadows:false,receiveShadows:false});
      entity.enabled=false;this.gameplayRoot.addChild(entity);
      this.xrHud={entity,material,texture,canvas,drawnKey:""};
    }
    if(prepareOnly||!request)return;
    const hud=this.xrHud,parent=this.gameplayRoot,key=`${request.emphasis}\n${request.lines.join("\n")}`;
    if(hud.entity.parent!==parent)hud.entity.reparent(parent);
    // Convert the unchanged metric panel into canonical lane coordinates before
    // inheriting the lane's one authoritative pivot/yaw (hosted world scale included).
    const pose=new pc.Mat4().mul2(new pc.Mat4().copy(this.worldRoot.getWorldTransform()).invert(),rig.getWorldTransform());
    // Plane lies in XZ; +90deg X faces +Z with the canvas top up.
    pose.mul(new pc.Mat4().setTRS(new pc.Vec3(0,1.9,-1.6),new pc.Quat().setFromEulerAngles(90,0,0),new pc.Vec3(XR_HUD_WIDTH_METRES,1,XR_HUD_WIDTH_METRES*XR_HUD_CANVAS_HEIGHT/XR_HUD_CANVAS_WIDTH)));
    hud.entity.setLocalPosition(pose.getTranslation());hud.entity.setLocalRotation(new pc.Quat().setFromMat4(pose));hud.entity.setLocalScale(pose.getScale());
    if(hud.drawnKey!==key){const context=xrHudContext(hud.canvas);if(context){drawXrHudCanvas(context,request.lines,request.emphasis);const pixels=context.getImageData(0,0,XR_HUD_CANVAS_WIDTH,XR_HUD_CANVAS_HEIGHT).data;hud.texture.lock().set(pixels);hud.texture.unlock();}hud.drawnKey=key;}
    hud.entity.enabled=true;
  }
  /**
   * Show (or hide with null) the developer text panel in VR (athlete score dev mode). It floats in the
   * athlete's frame to the right of the view (rig-local 0.75, 1.5, -1.3 m, turned to face the athlete),
   * 0.8 m wide, unlit, alpha blended, depth-test off; up to 18 left-aligned monospace lines of up to 72
   * characters. Read only: drawing it changes nothing else. Drawn only while presenting; the texture is
   * re-uploaded only when the text changes. Ending the session clears it.
   * @param {{lines:string[]}|null} panel
   */
  setXrDevPanel(panel){
    if(panel===null){this.xrDevPanelRequest=null;if(this.xrDevPanel)this.xrDevPanel.entity.enabled=false;return;}
    if(typeof panel!=="object"||Array.isArray(panel))throw new TypeError("xr_dev_panel_invalid");
    for(const key of Object.keys(panel))if(key!=="lines")throw new TypeError(`xr_dev_panel_unknown_field:${key}`);
    const lines=panel.lines;
    if(!Array.isArray(lines)||lines.length<1||lines.length>XR_DEV_PANEL_MAX_LINES||!lines.every((line)=>typeof line==="string"&&line.length<=XR_DEV_PANEL_MAX_CHARS))throw new TypeError("xr_dev_panel_lines_invalid");
    this.xrDevPanelRequest=Object.freeze({lines:Object.freeze([...lines])});
    this.syncXrDevPanel();
  }
  /** Create/update the developer panel quad for the current request; never runs outside VR presentation. */
  syncXrDevPanel(){
    const request=this.xrDevPanelRequest,rig=this.xr?.presenting?this.xr.rig:null;
    if(!request||!rig||!this.app||this.destroyed){if(this.xrDevPanel)this.xrDevPanel.entity.enabled=false;return;}
    if(!this.xrDevPanel){
      /** @type {HTMLCanvasElement|OffscreenCanvas|null} */ let canvas=null;
      if(typeof document!=="undefined"&&typeof document.createElement==="function"){canvas=document.createElement("canvas");canvas.width=XR_DEV_PANEL_CANVAS_WIDTH;canvas.height=XR_DEV_PANEL_CANVAS_HEIGHT;}
      else if(typeof OffscreenCanvas!=="undefined")canvas=new OffscreenCanvas(XR_DEV_PANEL_CANVAS_WIDTH,XR_DEV_PANEL_CANVAS_HEIGHT);
      if(!canvas)return;
      const texture=new pc.Texture(this.app.graphicsDevice,{name:"aero-xr-dev-panel",width:XR_DEV_PANEL_CANVAS_WIDTH,height:XR_DEV_PANEL_CANVAS_HEIGHT,format:pc.PIXELFORMAT_RGBA8,mipmaps:true,minFilter:pc.FILTER_LINEAR_MIPMAP_LINEAR,magFilter:pc.FILTER_LINEAR,addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE});
      const material=new pc.StandardMaterial();material.name="aero-xr-dev-panel";material.useLighting=false;material.diffuse=new pc.Color(0,0,0);material.emissive=new pc.Color(1,1,1);material.emissiveMap=texture;material.opacityMap=texture;material.opacityMapChannel="a";material.blendType=pc.BLEND_NORMAL;material.depthTest=false;material.depthWrite=false;material.cull=pc.CULLFACE_NONE;material.update();
      const camera=this.cameraEntity?.camera,layer=camera?.layers.includes(pc.LAYERID_UI)?pc.LAYERID_UI:pc.LAYERID_WORLD;
      const entity=new pc.Entity("aero-xr-dev-panel",this.app);entity.setLocalPosition(XR_DEV_PANEL_POSITION.x,XR_DEV_PANEL_POSITION.y,XR_DEV_PANEL_POSITION.z);entity.setLocalEulerAngles(0,XR_DEV_PANEL_YAW_DEGREES,0);
      const quad=new pc.Entity("aero-xr-dev-panel-quad",this.app);quad.addComponent("render",{type:"plane",material,layers:[layer],castShadows:false,receiveShadows:false});
      // Plane lies in XZ (+Y normal); +90 deg about X turns it upright facing +Z with the canvas top up.
      quad.setLocalEulerAngles(90,0,0);quad.setLocalScale(XR_DEV_PANEL_WIDTH_METRES,1,XR_DEV_PANEL_WIDTH_METRES*XR_DEV_PANEL_CANVAS_HEIGHT/XR_DEV_PANEL_CANVAS_WIDTH);
      for(const instance of quad.render?.meshInstances??[])instance.drawOrder=99999;
      entity.addChild(quad);rig.addChild(entity);
      this.xrDevPanel={entity,material,texture,canvas,drawnKey:""};
    }
    if(this.xrDevPanel.entity.parent!==rig)this.xrDevPanel.entity.reparent(rig);
    const panel=this.xrDevPanel,key=request.lines.join("\n");
    if(panel.drawnKey!==key){const context=xrHudContext(panel.canvas);if(context){drawXrDevPanelCanvas(context,request.lines);const pixels=context.getImageData(0,0,XR_DEV_PANEL_CANVAS_WIDTH,XR_DEV_PANEL_CANVAS_HEIGHT).data;panel.texture.lock().set(pixels);panel.texture.unlock();}panel.drawnKey=key;}
    panel.entity.enabled=true;
  }
  /** Destroy the developer panel quad, its material and texture (the request is kept). */
  destroyXrDevPanel(){const panel=this.xrDevPanel;if(!panel)return;this.xrDevPanel=null;try{panel.entity.destroy();}catch{}try{panel.material.destroy();}catch{}try{panel.texture.destroy();}catch{}}
  /** Destroy the HUD quad, its material and texture (the request is kept). */
  destroyXrHud(){const hud=this.xrHud;if(!hud)return;this.xrHud=null;try{hud.entity.destroy();}catch{}try{hud.material.destroy();}catch{}try{hud.texture.destroy();}catch{}}
  /**
   * Latest controller grip poses in reference-space metres, by handedness, or null per missing hand.
   * @returns {{left:{position:{x:number,y:number,z:number},orientation:{x:number,y:number,z:number,w:number}}|null,right:{position:{x:number,y:number,z:number},orientation:{x:number,y:number,z:number,w:number}}|null}}
   */
  getXrGripPoses(){const result={left:null,right:null};if(!this.xr?.presenting)return result;for(const source of this.app?.xr?.input?.inputSources??[]){const hand=source.handedness;if((hand!=="left"&&hand!=="right")||!source.grip||source.hand)continue;const p=source.getLocalPosition?.(),q=source.getLocalRotation?.();if(!p||!q)continue;result[hand]={position:{x:p.x,y:p.y,z:p.z},orientation:{x:q.x,y:q.y,z:q.z,w:q.w}};}return result;}
  /** Headset pose in reference-space metres while presenting, else null. @returns {{position:{x:number,y:number,z:number},orientation:{x:number,y:number,z:number,w:number}}|null} */
  getXrViewerPose(){if(!this.xr?.presenting||!this.cameraEntity||!this.app?.xr?.views?.list?.length)return null;const p=this.cameraEntity.getLocalPosition(),q=this.cameraEntity.getLocalRotation();return{position:{x:p.x,y:p.y,z:p.z},orientation:{x:q.x,y:q.y,z:q.z,w:q.w}};}
  /**
   * Tracked-hand poses in reference-space metres (VR slice 5), shaped like a controller grip:
   * position = palm centre (middle-finger metacarpal joint), orientation = wrist joint
   * (WebXR joints: -Z along the bones toward the fingers, so it matches the grip's -Z).
   * @returns {{left:{position:{x:number,y:number,z:number},orientation:{x:number,y:number,z:number,w:number}}|null,right:{position:{x:number,y:number,z:number},orientation:{x:number,y:number,z:number,w:number}}|null}}
   */
  getXrHandPoses(){const result={left:null,right:null};if(!this.xr?.presenting)return result;for(const source of this.app?.xr?.input?.inputSources??[]){const hand=source.handedness,tracked=source.hand;if((hand!=="left"&&hand!=="right")||!tracked||!tracked.tracking)continue;const wrist=tracked.getJointById?.("wrist"),palm=tracked.getJointById?.("middle-finger-metacarpal")??wrist;if(!wrist||!palm)continue;const inv=new pc.Mat4().copy(this.xr.rig.getWorldTransform()).invert(),p=inv.transformPoint(palm.getPosition(),new pc.Vec3()),q=new pc.Quat().copy(this.xr.rig.getRotation()).invert().mul(wrist.getRotation());if(![p.x,p.y,p.z,q.x,q.y,q.z,q.w].every(Number.isFinite)||(p.x===0&&p.y===0&&p.z===0))continue;result[hand]={position:{x:p.x,y:p.y,z:p.z},orientation:{x:q.x,y:q.y,z:q.z,w:q.w}};}return result;}
  /**
   * Comfort fade while presenting (VR slice 6 handoff): a black shell around the head, alpha 0..1.
   * Ignored outside VR; destroyed with the session.
   * @param {number} alpha
   */
  setXrFade(alpha){const a=Number.isFinite(alpha)?Math.max(0,Math.min(1,alpha)):0;const cam=this.cameraEntity;if(!this.xr?.presenting||!this.app||!cam){return;}let shell=this.xr.fade;if(!shell&&a>0){shell=this.makeDetachedEntity("aero-xr-fade","sphere");shell.setLocalScale(0.6,0.6,0.6);cam.addChild(shell);this.xr.fade=shell;}if(!shell)return;shell.enabled=a>0;const material=this.entityMaterials.get(shell);if(material){material.diffuse.set(0,0,0);material.emissive.set(0,0,0);material.opacity=a;material.blendType=pc.BLEND_NORMAL;material.depthTest=false;material.depthWrite=false;material.cull=pc.CULLFACE_NONE;material.useLighting=false;material.update();}for(const mi of shell.render?.meshInstances??[]){mi.drawOrder=100000;mi.castShadow=false;}}
  /** Pressed state of each controller's face buttons while presenting (WebXR xr-standard: 4 = A/X, 5 = B/Y). @returns {{left:{primary:boolean,secondary:boolean,menu:boolean,stick:boolean}|null,right:{primary:boolean,secondary:boolean,menu:boolean,stick:boolean}|null}} */
  getXrButtons(){const result={left:null,right:null};if(!this.xr?.presenting)return result;for(const source of this.app?.xr?.input?.inputSources??[]){const hand=source.handedness;const buttons=source.inputSource?.gamepad?.buttons;if((hand!=="left"&&hand!=="right")||!buttons)continue;result[hand]={primary:Boolean(buttons[4]?.pressed),secondary:Boolean(buttons[5]?.pressed),menu:Boolean(buttons[7]?.pressed),stick:Boolean(buttons[3]?.pressed)};}return result;}
  /** Pulse one controller's haptic actuator; silently ignored where unsupported. @param {"left"|"right"} hand @param {number} intensity 0..1 @param {number} durationMs */
  pulseXrHaptics(hand,intensity,durationMs){if(!this.xr?.presenting)return false;for(const source of this.app?.xr?.input?.inputSources??[]){if(source.handedness!==hand)continue;const actuator=source.inputSource?.gamepad?.hapticActuators?.[0]??source.inputSource?.gamepad?.vibrationActuator;try{if(actuator?.pulse){void Promise.resolve(actuator.pulse(clamp(intensity,0,1),Math.max(0,durationMs))).catch(ignoreRejection);return true;}if(actuator?.playEffect){void Promise.resolve(actuator.playEffect("dual-rumble",{duration:Math.max(0,durationMs),strongMagnitude:clamp(intensity,0,1),weakMagnitude:clamp(intensity,0,1)})).catch(ignoreRejection);return true;}}catch{}}return false;}
  /** End a private session or leave joined hosted AR. For compatibility, explicit hosted VR end still ends the host session. Flat camera, sizing and ticking are restored for private sessions. @returns {Promise<void>} */
  endXrPresentation(){const state=this.xr;if(!state)return Promise.resolve();if(state.hosted&&state.effectiveMode==="ar"){this.finishXrPresentation(state);return Promise.resolve();}return new Promise((resolve)=>{const xr=this.app?.xr;if(xr?.active){xr.end(()=>{this.finishXrPresentation(state);resolve();});}else{this.finishXrPresentation(state);resolve();}});}
  finishXrPresentation(state){
    if(this.xr!==state)return;try{state.fade?.destroy();}catch{}this.applyXrPerformance(false);this.xr=null;this.xrRigState=null;state.presenting=false;state.offUpdate?.();state.offEnd?.();
    state.rejectStart?.(new Error("xr_start_cancelled"));state.rejectStart=null;
    const app=this.app,camera=this.cameraEntity;
    // Hosted: the HUD quad is only hidden (reused by the next run in the same scene).
    if(state.hosted){this.xrHudRequest=null;if(this.xrHud)this.xrHud.entity.enabled=false;this.xrDevPanelRequest=null;if(this.xrDevPanel)this.xrDevPanel.entity.enabled=false;try{state.onEnd?.();}catch(error){console.error("xr end handler failed:",error);}return;}
    if(app){app.requestAnimationFrame=()=>{};if(app.frameRequestId){try{cancelAnimationFrame(app.frameRequestId);}catch{}app.frameRequestId=null;}}
    if(camera&&app){camera.reparent(app.root);}
    this.destroyXrHud();this.xrHudRequest=null;this.destroyXrDevPanel();this.xrDevPanelRequest=null;
    try{state.rig?.destroy();}catch{}
    if(app&&!this.destroyed){this.applySize();this.resetProductionCameraParallax();this.applyClearColor();}
    if(camera?.camera&&state.restoreClearColor)camera.camera.clearColor=state.restoreClearColor;
    try{state.onEnd?.();}catch(error){console.error("xr end handler failed:",error);}
  }
  integrateDebugCameraMotion(){
    if(!this.debugEnabled||(!this.debugCameraAuthoringInputEnabled&&!this.debugDomIntents.size)){this.debugLastFrameTimeMs=null;return;}const now=Number(this.debugNow());if(!Number.isFinite(now)){this.debugLastFrameTimeMs=null;return;}const previous=this.debugLastFrameTimeMs;this.debugLastFrameTimeMs=now;if(previous===null)return;const deltaSeconds=clamp(now-previous,0,DEBUG_MAX_DELTA_MS)/1000;if(deltaSeconds===0)return;
    const active=new Set([...this.debugKeyboardIntents,...this.debugDomIntents]),forward=(active.has("forward")?1:0)-(active.has("back")?1:0),right=(active.has("right")?1:0)-(active.has("left")?1:0),vertical=(active.has("up")?1:0)-(active.has("down")?1:0);let planarForward=forward,planarRight=right;const planarLength=Math.hypot(planarForward,planarRight);if(planarLength>1){planarForward/=planarLength;planarRight/=planarLength;}const sin=Math.sin(this.debugYaw),cos=Math.cos(this.debugYaw);let x=-sin*planarForward+cos*planarRight,z=-cos*planarForward-sin*planarRight,y=vertical;const totalLength=Math.hypot(x,y,z);if(totalLength>1){x/=totalLength;y/=totalLength;z/=totalLength;}const speed=(this.debugShiftActive||this.debugGuiSpeedMode==="boost")?DEBUG_BOOST_UNITS_PER_SECOND:DEBUG_NORMAL_UNITS_PER_SECOND;this.debugPosition.x=clamp(this.debugPosition.x+x*speed*deltaSeconds,-DEBUG_POSITION_BOUNDS.x,DEBUG_POSITION_BOUNDS.x);this.debugPosition.y=clamp(this.debugPosition.y+y*speed*deltaSeconds,DEBUG_POSITION_BOUNDS.yMin,DEBUG_POSITION_BOUNDS.yMax);this.debugPosition.z=clamp(this.debugPosition.z+z*speed*deltaSeconds,DEBUG_POSITION_BOUNDS.zMin,DEBUG_POSITION_BOUNDS.zMax);this.applyDebugPose();
  }
  resetDebugCamera(){this.debugYaw=defaultGameplayCameraPose.rotationEulerDegrees.yYaw*Math.PI/180;this.debugPitch=defaultGameplayCameraPose.rotationEulerDegrees.xPitch*Math.PI/180;this.debugPosition={...defaultGameplayCameraPose.position};this.debugProjection={...defaultGameplayCameraPose.projection};this.debugLastFrameTimeMs=null;this.applyPose(defaultGameplayCameraPose);return this.describe();}
  assertDebugCameraPoseAuthoringReady(operation,requireReleased=false){
    const released=this.debugCaptureMode==="none"&&!this.debugCaptureReleasePending&&!this.debugPointerLockRequest&&!this.debugKeyboardIntents.size&&!this.debugDomIntents.size&&!this.debugShiftActive&&!this.debugTouchToggle&&!this.debugTouchDrag&&(!this.canvas||typeof document==="undefined"||document.pointerLockElement!==this.canvas);
    if(!this.debugEnabled||!this.canvas||!this.app||!this.cameraEntity||this.destroyed||this.contextLost||this.frameCount<1||(requireReleased&&!released))throw new Error(`Debug camera pose ${operation} requires an active rendered debug camera${requireReleased?" with no capture or movement input":""}`);
  }
  exportDebugCameraPoseArtifact(){
    this.assertDebugCameraPoseAuthoringReady("export",true);
    const position=this.cameraEntity.getPosition(),camera=this.cameraEntity.camera;
    const data=normalizeGameplayCameraPose({schema:defaultGameplayCameraPose.schema,version:defaultGameplayCameraPose.version,coordinateSystem:{...defaultGameplayCameraPose.coordinateSystem},position:{x:position.x,y:position.y,z:position.z},rotationEulerDegrees:{xPitch:this.debugPitch*180/Math.PI,yYaw:this.debugYaw*180/Math.PI,zRoll:0},projection:{verticalFovDegrees:camera.fov,nearClip:camera.nearClip,farClip:camera.farClip}});
    this.debugPosition={...data.position};this.debugPitch=data.rotationEulerDegrees.xPitch*Math.PI/180;this.debugYaw=data.rotationEulerDegrees.yYaw*Math.PI/180;this.debugProjection={...data.projection};this.applyPose(data);
    const json=serializeGameplayCameraPose(data),bytes=Object.freeze(Array.from(new TextEncoder().encode(json)));
    return Object.freeze({filename:gameplayCameraPoseArtifactFilename,mimeType:gameplayCameraPoseArtifactMimeType,data,json,bytes});
  }
  removeDebugListeners(){for(const remove of this.debugListeners.splice(0))remove();}
  /** Explicit stop/pause/seek/XR start-end settle: camera parallax and tween, plus the equipment swap. */
  resetProductionCameraParallax(){this.settleEquipmentSwapNow();this.resetProductionCameraParallaxPose();}
  /** Per-frame parallax reset (XR presenting, no clock). Never settles the equipment swap, so VR swaps still animate. */
  resetProductionCameraParallaxPose(){const state=productionCameraStates.get(this);if(state){state.offset={x:0,y:0};state.lastTimeMs=null;}this.settleGameplayCameraTween();if(this.cameraEntity&&!this.debugEnabled)this.applyProductionCameraPose();}
  /** Per-frame camera parallax step from renderGameplayScene: flat follows deflection; XR/stopped resets the pose only. */
  syncProductionCameraParallax(cameraDeflection){if(this.app&&!this.destroyed&&!this.contextLost&&!this.xr?.presenting)this.updateProductionCameraParallax(cameraDeflection);else this.resetProductionCameraParallaxPose();}
  /** thxi4: land any equipment swap on its exact end state now (host pause/seek/stop, XR start/end, context loss). */
  settleEquipmentSwapNow(){settleEquipmentSwap(this.equipmentSwap);}
  updateProductionCameraParallax(value){
    const desired=normalizeCameraDeflection(value),config=this.gameplayVisualExperimentConfig,state=productionCameraStates.get(this);if(!state)return;const now=Number(this.productionCameraNow());if(!Number.isFinite(now)){this.resetProductionCameraParallaxPose();return;}
    const previous=state.lastTimeMs;state.lastTimeMs=now;if(previous===null)return;const deltaMs=clamp(now-previous,0,PRODUCTION_CAMERA_MAX_DELTA_MS);if(deltaMs<=0)return;
    const active=!this.debugEnabled&&config.noseCameraParallax&&desired.active,deadzone=config.deadzoneNormalized;
    const normalizedX=active?applyAxialDeadzone(desired.xDeflection,deadzone):0,normalizedY=active?applyAxialDeadzone(desired.yDeflection,deadzone):0;
    const targetX=normalizedX*config.horizontalRangeWorldUnits,targetY=-normalizedY*config.verticalRangeWorldUnits,tau=active?config.smoothingTimeConstantMs:config.recenterTimeConstantMs,alpha=tau===0?1:1-Math.exp(-deltaMs/tau),maxX=config.maximumHorizontalVelocityWorldUnitsPerSecond*deltaMs/1000,maxY=config.maximumVerticalVelocityWorldUnitsPerSecond*deltaMs/1000;
    state.offset={x:moveToward(state.offset.x,state.offset.x+(targetX-state.offset.x)*alpha,maxX),y:moveToward(state.offset.y,state.offset.y+(targetY-state.offset.y)*alpha,maxY)};
  }
  applyPose(pose){if(!this.cameraEntity||this.xr?.presenting)return;if(this.hosted){this.applyHostedFlatPose(pose);return;}const position=pose.position,rotation=pose.rotationEulerDegrees,projection=pose.projection;this.cameraEntity.setPosition(position.x,position.y,position.z);this.cameraEntity.setEulerAngles(rotation.xPitch,rotation.yYaw,rotation.zRoll);this.cameraEntity.camera.fov=projection.verticalFovDegrees;this.cameraEntity.camera.nearClip=projection.nearClip;this.cameraEntity.camera.farClip=projection.farClip;this.syncEnvironmentAnchor();}
  syncEnvironmentAnchor(){const position=this.cameraEntity?.getPosition();if(position)this.environmentOwner.setCameraPosition(position);}
  applyDebugPose(){if(!this.cameraEntity)return;this.applyPose(normalizeGameplayCameraPose({schema:defaultGameplayCameraPose.schema,version:defaultGameplayCameraPose.version,coordinateSystem:{...defaultGameplayCameraPose.coordinateSystem},position:{...this.debugPosition},rotationEulerDegrees:{xPitch:this.debugPitch*180/Math.PI,yYaw:this.debugYaw*180/Math.PI,zRoll:0},projection:{...this.debugProjection}}));}
  applyProductionCameraPose(){if(!this.cameraEntity)return;const mode=/** @type {string} */(gameplayCameraModeForPresentation(this.activeGameplayCameraMode)),camera=this.gameplayCameraPoses[mode]??defaultGameplayCameraPose,offset=productionCameraStates.get(this)?.offset??{x:0,y:0};const verticalFovDegrees=this.responsiveCameraFovDegrees(camera);
    const tween=this.gameplayCameraTween,last=tween.last;
    if(tween.active&&tween.mode===mode){
      // p1ril: blend the last rendered pose toward the new mode's pose; parallax rides on top. No allocation.
      const k=easeInOutCubic(tween.progress),f=tween.from,pose=tween.scratch,p=camera.position,r=camera.rotationEulerDegrees,j=camera.projection;
      last[0]=f[0]+(p.x-f[0])*k;last[1]=f[1]+(p.y-f[1])*k;last[2]=f[2]+(p.z-f[2])*k;
      last[3]=f[3]+(r.xPitch-f[3])*k;last[4]=lerpDegrees(f[4],r.yYaw,k);last[5]=f[5]+(r.zRoll-f[5])*k;
      last[6]=f[6]+(verticalFovDegrees-f[6])*k;last[7]=f[7]+(j.nearClip-f[7])*k;last[8]=f[8]+(j.farClip-f[8])*k;
      pose.position.x=last[0]+offset.x;pose.position.y=last[1]+offset.y;pose.position.z=last[2];
      pose.rotationEulerDegrees.xPitch=last[3];pose.rotationEulerDegrees.yYaw=last[4];pose.rotationEulerDegrees.zRoll=last[5];
      pose.projection.verticalFovDegrees=last[6];pose.projection.nearClip=last[7];pose.projection.farClip=last[8];
      this.applyPose(pose);return;
    }
    if(tween.mode!==null&&tween.mode!==mode&&tween.hasRendered&&Number.isFinite(tween.lastNowMs)&&!this.xr?.presenting){
      // A host projection call between frames that already names the next mode sees the presented pose (ease progress 0), not a snapped one.
      const f=tween.rendered,pose=tween.scratch;last.set(f);
      pose.position.x=f[0]+offset.x;pose.position.y=f[1]+offset.y;pose.position.z=f[2];
      pose.rotationEulerDegrees.xPitch=f[3];pose.rotationEulerDegrees.yYaw=f[4];pose.rotationEulerDegrees.zRoll=f[5];
      pose.projection.verticalFovDegrees=f[6];pose.projection.nearClip=f[7];pose.projection.farClip=f[8];
      this.applyPose(pose);return;
    }
    last[0]=camera.position.x;last[1]=camera.position.y;last[2]=camera.position.z;last[3]=camera.rotationEulerDegrees.xPitch;last[4]=camera.rotationEulerDegrees.yYaw;last[5]=camera.rotationEulerDegrees.zRoll;last[6]=verticalFovDegrees;last[7]=camera.projection.nearClip;last[8]=camera.projection.farClip;
    this.applyPose({...camera,position:{x:camera.position.x+offset.x,y:camera.position.y+offset.y,z:camera.position.z},projection:{...camera.projection,verticalFovDegrees}});}
  /**
   * p1ril: advance the flat Boxing<->Flow camera ease by song time (frame.nowMs), never wall time.
   * Gameplay timing is untouched; only the presented camera eases. A seek or restart (backward or
   * >250 ms song-time step) lands on the exact pose; an equal timestamp holds. Pause/seek also settle
   * through resetProductionCameraParallax (host stopFrameLoop; per-frame XR uses resetProductionCameraParallaxPose). VR and the debug camera never tween.
   * @param {string} presentation @param {number} nowMs
   */
  advanceGameplayCameraTween(presentation,nowMs){
    const tween=this.gameplayCameraTween,mode=gameplayCameraModeForPresentation(presentation),previousMode=tween.mode,step=nowMs-tween.lastNowMs;
    tween.mode=mode;tween.lastNowMs=nowMs;
    const continuous=previousMode!==null&&tween.hasRendered&&Number.isFinite(step)&&step>=0&&step<=GAMEPLAY_CAMERA_TWEEN_MAX_STEP_MS;
    if(this.xr?.presenting||this.debugEnabled||!continuous){tween.active=false;tween.progress=1;return;}
    if(mode!==previousMode){tween.from.set(tween.rendered);tween.active=true;tween.startMs=nowMs-step;}
    if(tween.active){tween.progress=Math.min(1,(nowMs-tween.startMs)/GAMEPLAY_CAMERA_TWEEN_MS);if(tween.progress>=1)tween.active=false;}
  }
  /**
   * Land on the exact current mode pose now and treat the next frame as discontinuous (a host seek,
   * restart or pause calls this so no ease crosses it). `forget` also drops rendered-mode memory (dispose).
   * @param {boolean} [forget]
   */
  settleGameplayCameraTween(forget=false){const tween=this.gameplayCameraTween;if(!tween)return;tween.active=false;tween.progress=1;tween.lastNowMs=NaN;if(forget){tween.mode=null;tween.hasRendered=false;}}
  /**
   * 0.0.92 lyof: responsive vertical FOV for the current viewport aspect ratio. Recomputed on every
   * frame (and thus every resize) so a dynamically-sized iframe (e.g. mobile portrait) frames the
   * whole play grid. Landscape guard: when the aspect already fits the grid width at the pose's
   * default fov, the default is returned byte-identical (no landscape change). Note size is
   * unaffected (only the fov changes). @param {typeof defaultGameplayCameraPose} camera @returns {number}
   */
  responsiveCameraFovDegrees(camera){const width=this.widthCssPx,height=this.heightCssPx;if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return camera.projection.verticalFovDegrees;const aspect=width/height;return responsiveGameplayCameraFovDegrees(aspect,RESPONSIVE_CAMERA_GRID,camera.projection.verticalFovDegrees,gameplayCameraPoseBounds.projection.verticalFovDegrees);}
  applyCamera(model){if(!this.cameraEntity)return;if(this.debugEnabled){this.applyDebugPose();return;}this.applyProductionCameraPose();}
  /** Apply the frame camera and remember the presented production pose (the start of any next Boxing<->Flow ease). @param {unknown} model */
  applyGameplayCamera(model){this.applyCamera(model);const tween=this.gameplayCameraTween;tween.rendered.set(tween.last);tween.hasRendered=true;}
  createGameplayLayers(){
    if(!this.app||!this.cameraEntity?.camera)return;const composition=this.app.scene.layers,world=composition.getLayerById(pc.LAYERID_WORLD);if(!world)throw new Error("PlayCanvas World layer is unavailable");
    const gridLayer=new pc.Layer({name:"Aero Gameplay Grid",clearColorBuffer:false,clearDepthBuffer:false,clearStencilBuffer:false,opaqueSortMode:pc.SORTMODE_MANUAL,transparentSortMode:pc.SORTMODE_MANUAL}),guidanceLayer=new pc.Layer({name:"Aero Gameplay Guidance Bands",clearColorBuffer:false,clearDepthBuffer:false,clearStencilBuffer:false,opaqueSortMode:pc.SORTMODE_MANUAL,transparentSortMode:pc.SORTMODE_MANUAL}),targetLayer=new pc.Layer({name:"Aero Gameplay Targets",clearColorBuffer:false,clearDepthBuffer:false,clearStencilBuffer:false,opaqueSortMode:pc.SORTMODE_FRONT2BACK,transparentSortMode:pc.SORTMODE_BACK2FRONT}),colliderOverlayLayer=new pc.Layer({name:"Aero Gameplay Collider Overlays",clearColorBuffer:false,clearDepthBuffer:false,clearStencilBuffer:false,opaqueSortMode:pc.SORTMODE_MANUAL,transparentSortMode:pc.SORTMODE_MANUAL}),flowColliderOverlayLayer=new pc.Layer({name:"Aero Flow Collider Outline",clearColorBuffer:false,clearDepthBuffer:false,clearStencilBuffer:false,opaqueSortMode:pc.SORTMODE_MANUAL,transparentSortMode:pc.SORTMODE_MANUAL}),hazardGlowLayer=new pc.Layer({name:"Aero Hazard Glow Vignette",clearColorBuffer:false,clearDepthBuffer:false,clearStencilBuffer:false,opaqueSortMode:pc.SORTMODE_MANUAL,transparentSortMode:pc.SORTMODE_MANUAL});
    const worldTransparentIndex=composition.getTransparentIndex(world);if(worldTransparentIndex<0)throw new Error("PlayCanvas World transparent layer is unavailable");composition.insertTransparent(gridLayer,worldTransparentIndex);composition.insertTransparent(guidanceLayer,worldTransparentIndex+1);composition.insert(targetLayer,worldTransparentIndex+2);composition.insertTransparent(colliderOverlayLayer,worldTransparentIndex+3);composition.insertTransparent(hazardGlowLayer,worldTransparentIndex+4);composition.insertTransparent(flowColliderOverlayLayer,composition.getTransparentIndex(world)+1);this.flowColliderOverlayLayer=flowColliderOverlayLayer;this.gameplayGridLayer=gridLayer;this.gameplayGuidanceLayer=guidanceLayer;this.gameplayTargetLayer=targetLayer;this.gameplayColliderOverlayLayer=colliderOverlayLayer;this.gameplayHazardGlowLayer=hazardGlowLayer;const receiverLayer=new pc.Layer({name:"Aero Shadow Receiver",clearColorBuffer:false,clearDepthBuffer:false,clearStencilBuffer:false,transparentSortMode:pc.SORTMODE_MANUAL});composition.insertTransparent(receiverLayer,composition.getTransparentIndex(world)+1);this.shadowReceiverLayer=receiverLayer;this.cameraEntity.camera.layers=[...this.cameraEntity.camera.layers,gridLayer.id,guidanceLayer.id,targetLayer.id,colliderOverlayLayer.id,flowColliderOverlayLayer.id,hazardGlowLayer.id,receiverLayer.id];
    // World translucency otherwise blends over the destination label. Keep depth
    // testing against opaque gameplay, and keep Flow outlines above the ink.
    const ink=new pc.Layer({name:"Aero XR Turn Ink",clearDepthBuffer:false});
    composition.insertTransparent(ink,composition.getTransparentIndex(world)+1);
    this.xrTurnInkLayer=ink;
    // Last in the composition: a host's panels are inserted right after World and would cover the hit words (wluzg).
    const words=new pc.Layer({name:"Aero Hit Words",clearDepthBuffer:false,transparentSortMode:pc.SORTMODE_MANUAL});
    composition.pushTransparent(words);
    this.hitWordLayer=words;
    this.cameraEntity.camera.layers=[...this.cameraEntity.camera.layers,ink.id,words.id];
    this.createHazardGlowQuad();this.createBombExplosionPool();this.createSaberClashEmitter();
    this.installEmptyLayerSkip();
  }
  /**
   * CPU cut for Quest 2 at 90 fps. PlayCanvas runs about 19 forward layer steps per camera per frame and about 6 have
   * anything to draw, yet every step sets camera uniforms and uploads a view uniform buffer for each XR view before it
   * looks at the draw list. A step with nothing culled, no immediate-mode content, no requested clear and no light cube
   * draws nothing, so it is not run (roughly 0.5 ms per frame). RenderPassForward still fires the layer events and
   * resets device state around the call, and every step that does draw sets its own viewport and uniforms.
   * The renderer belongs to the Application (shared with the menu when hosted), so this is removed on park and detach.
   */
  installEmptyLayerSkip(){
    const renderer=/** @type {any} */(this.app)?.renderer;
    quietEngineEvents(this.app);quietEngineEvents(this.app?.scene);
    if(!renderer?.renderForwardLayer||this.emptyLayerSkip?.renderer===renderer)return;
    this.removeEmptyLayerSkip();
    const original=renderer.renderForwardLayer,hadOwn=Object.prototype.hasOwnProperty.call(renderer,"renderForwardLayer"),syncedViews=new WeakMap();
    let active=true;
    const wrapper=function(/** @type {any} */camera,/** @type {any} */renderTarget,/** @type {any} */layer,/** @type {boolean} */transparent,/** @type {any} */shaderPass,/** @type {any} */options){
      const scene=this.scene;
      if(active&&layer&&!options?.clearColor&&!options?.clearDepth&&!options?.clearStencil&&!layer.requiresLightCube){
        const culled=layer.getCulledInstances(camera);
        if((transparent?culled.transparent:culled.opaque).length===0&&!scene.immediate.batchesMap.has(layer)&&!scene.immediate.layerMeshInstances.get(layer)?.length){
          // Keep the two effects that outlive the step: particles read the active camera, and the next frame's XR
          // culling frustum is built from view transforms that only this renderer refreshes (once per frame is enough).
          scene._activeCamera=camera;
          if(camera.xrActive&&syncedViews.get(camera)!==this.device.renderVersion){syncedViews.set(camera,this.device.renderVersion);camera.updateViewTransforms();}
          return undefined;
        }
      }
      return original.call(this,camera,renderTarget,layer,transparent,shaderPass,options);
    };
    renderer.renderForwardLayer=wrapper;
    // If someone else wrapped on top of this one it stays in the chain, passing everything through.
    this.emptyLayerSkip={renderer,restore:()=>{active=false;if(renderer.renderForwardLayer!==wrapper)return;if(hadOwn)renderer.renderForwardLayer=original;else delete renderer.renderForwardLayer;}};
  }
  removeEmptyLayerSkip(){const skip=this.emptyLayerSkip;if(!skip)return;this.emptyLayerSkip=null;skip.restore();}
  removeGameplayLayers(){
    this.removeEmptyLayerSkip();
    if(this.hitWordLayer){
      const words=this.hitWordLayer;
      if(this.cameraEntity?.camera)this.cameraEntity.camera.layers=this.cameraEntity.camera.layers.filter(id=>id!==words.id);
      this.app?.scene.layers.removeTransparent(words);
      this.hitWordLayer=null;
    }
    if(this.xrTurnInkLayer){
      const ink=this.xrTurnInkLayer;
      if(this.cameraEntity?.camera)this.cameraEntity.camera.layers=this.cameraEntity.camera.layers.filter(id=>id!==ink.id);
      this.app?.scene.layers.removeTransparent(ink);
      this.xrTurnInkLayer=null;
    }
    const gridLayer=this.gameplayGridLayer,guidanceLayer=this.gameplayGuidanceLayer,targetLayer=this.gameplayTargetLayer,colliderOverlayLayer=this.gameplayColliderOverlayLayer,flowColliderOverlayLayer=this.flowColliderOverlayLayer,hazardGlowLayer=this.gameplayHazardGlowLayer,receiverLayer=this.shadowReceiverLayer;this.shadowReceiverLayer=null;this.flowColliderOverlayLayer=null;this.gameplayGridLayer=null;this.gameplayGuidanceLayer=null;this.gameplayTargetLayer=null;this.gameplayColliderOverlayLayer=null;this.gameplayHazardGlowLayer=null;if(this.cameraEntity?.camera)this.cameraEntity.camera.layers=this.cameraEntity.camera.layers.filter((id)=>![gridLayer?.id,guidanceLayer?.id,targetLayer?.id,colliderOverlayLayer?.id,flowColliderOverlayLayer?.id,hazardGlowLayer?.id,receiverLayer?.id].includes(id));if(gridLayer)this.app?.scene.layers.removeTransparent(gridLayer);if(guidanceLayer)this.app?.scene.layers.removeTransparent(guidanceLayer);if(targetLayer)this.app?.scene.layers.remove(targetLayer);if(colliderOverlayLayer)this.app?.scene.layers.removeTransparent(colliderOverlayLayer);if(flowColliderOverlayLayer)this.app?.scene.layers.removeTransparent(flowColliderOverlayLayer);if(hazardGlowLayer)this.app?.scene.layers.removeTransparent(hazardGlowLayer);if(receiverLayer)this.app?.scene.layers.removeTransparent(receiverLayer);}
  /** Create a downward directional light with PCF3 shadows for equipment and live targets. With shadows off (the
   *  default) the same light still lights the scene but casts nothing, and there is no shadow map or receiver floor. */
  createShadowLight(){
    if(!this.app)return;
    this.destroyShadowLight();
    const entity=new pc.Entity("shadow-light",this.app);
    entity.addComponent("light",{type:"directional",color:new pc.Color(1,1,1),intensity:2,castShadows:this.shadowsEnabled,shadowType:pc.SHADOW_PCF3_32F,shadowResolution:2048,shadowIntensity:.4,shadowBias:0.001,normalOffsetBias:0.02,shadowDistance:12,layers:[pc.LAYERID_WORLD,this.gameplayTargetLayer?.id??pc.LAYERID_WORLD,this.shadowReceiverLayer?.id??pc.LAYERID_WORLD,/* same lights as World, so hit words keep their prepared shader */this.hitWordLayer?.id??pc.LAYERID_WORLD]});
    this.worldRoot.addChild(entity);
    this.shadowLightEntity=entity;
    if(!this.shadowsEnabled)return;
    // Hug the visible glass top, not its submerged volume bottom: the shared
    // opaque ocean writes depth below it. Keep the same native catcher and X ±2.1 extent.
    const floor=new pc.Entity("aero-shadow-floor",this.app);
    floor.addComponent("render",{type:"box",layers:[this.shadowReceiverLayer?.id??pc.LAYERID_WORLD]});
    this.gameplayRoot.addChild(floor);
    floor.render.castShadows=false;
    floor.render.receiveShadows=true;
    const floorMaterial=new pc.StandardMaterial();
    floorMaterial.name="aero-shadow-floor-mat";
    floorMaterial.shadowCatcher=true;
    floorMaterial.blendType=pc.BLEND_MULTIPLICATIVE;
    floorMaterial.depthTest=true;
    floorMaterial.depthWrite=false;
    floorMaterial.alphaWrite=false;
    floorMaterial.update();
    floor.render.material=floorMaterial;
    this.ownedMaterials.add(floorMaterial);
    const thickness=.02,receiverTop=gameplayWorldGrid.floorY-.08-.001,trackSideOverhang=.1;
    // One unscaled 72-WU GLB spans [extension-72, extension]; default extension is 4.
    floor.setLocalScale(gameplayWorldGrid.columns+2*trackSideOverhang,thickness,72);
    floor.setLocalPosition(0,receiverTop-thickness/2,-32);
    this.shadowFloorEntity=floor;
  }
  /** Keep the visual-only receiver flush with the single authored 72-WU GLB. */
  syncShadowReceiverToTrack(objects){
    const floor=this.shadowFloorEntity;if(!floor)return;
    let minZ=Infinity,maxZ=-Infinity,width=0,surfaceY=0,segments=0;
    for(const object of objects)if(object.kind==="track"){
      const halfDepth=36*object.scale.z;
      minZ=Math.min(minZ,object.position.z-halfDepth);
      maxZ=Math.max(maxZ,object.position.z+halfDepth);
      width=4.2*object.scale.x;
      surfaceY=object.position.y;
      segments++;
    }
    if(segments!==1||!(maxZ>minZ))throw new Error("Shadow receiver requires one authored 72-WU track");
    const {x:currentWidth,y:height,z:currentLength}=floor.getLocalScale(),{x,y:currentY,z:currentCenter}=floor.getLocalPosition();
    // Stay just below the transparent upper face, not .07WU below it where
    // the host's opaque sea depth-occludes the catcher. Retain actual XR/flat floor following.
    const length=maxZ-minZ,center=(minZ+maxZ)/2,y=surfaceY-.001-height/2;
    if(currentWidth===width&&currentLength===length&&currentCenter===center&&currentY===y)return;
    floor.setLocalScale(width,height,length);
    floor.setLocalPosition(x,y,center);
  }
  /** Destroy the shadow light entity if it exists. */
  destroyShadowLight(){
    if(this.shadowLightEntity){this.shadowLightEntity.destroy();this.shadowLightEntity=null;}
    if(this.shadowFloorEntity){this.shadowFloorEntity.destroy();this.shadowFloorEntity=null;}
  }
  useGameplayLayer(entity,kind){const layerId=kind==="grid"?this.gameplayGridLayer?.id:kind==="guidance"?this.gameplayGuidanceLayer?.id:kind==="target"?this.gameplayTargetLayer?.id:kind==="collider_overlay"?this.gameplayColliderOverlayLayer?.id:pc.LAYERID_WORLD;const id=layerId??pc.LAYERID_WORLD;for(const component of renderComponentsOf(entity)){const layers=component.layers;if(layers.length===1&&layers[0]===id)continue;component.layers=[id];}}
  lanePreview(frame){
    const destination=frame.transitionDestinationLaneFrame;
    if(!this.xr?.presenting)return null;
    // The spawn lead the notes actually use (Early Spawn and per-song distance included), not the Test setting.
    // The shortest lead seen bounds when every old-lane note has spawned. A spawn clipped at song start
    // understates it, so it is only a fallback. The assembly also marks each turn's chart-final old-lane
    // note(s) ">>" (laneChangeFinal); remember them, since one can pass before its warning starts.
    const seen=this.laneSwitchSeen;
    for(const target of frame.targets){
      if(target.kind==='obstacle'||!Number.isFinite(target.beatCenterMs))continue;
      const lead=noteSpawnLeadMs(target,this.tuning,this.testPresentationConfig);
      if(lead<target.beatCenterMs)seen.leadMs=Math.min(seen.leadMs??Infinity,lead);else seen.clippedLeadMs=Math.min(seen.clippedLeadMs??Infinity,lead);
      const turn=/** @type {{laneChangeFinal?:{turn?:string}}} */(target).laneChangeFinal?.turn;
      if(turn==='left'||turn==='right')seen.finals.set(target.id,{turn,ms:target.beatCenterMs});
    }
    // Assembly drops the destination frame at the cut. Finish both glass
    // animations after it, without rotating the player or the new notes.
    if(!destination){
      const tail=this.departingGlass;
      if(!tail||frame.nowMs<tail.cut||frame.gameplayLaneFrame?.yawDegrees!==tail.yaw)return null;
      const glass=this.laneSwitchGlass(tail,frame);
      if(frame.nowMs>=glass.end)return null;
      return {...tail,...glass,nowMs:frame.nowMs,arriving:new Set(),outgoing:true};
    }
    const cue=sampleTransitionCue(this.transitionCueTimeline,frame.nowMs)?.cue;
    if(!cue||(cue.kind!=='left'&&cue.kind!=='right'))return null;
    const yaw=destination.yawDegrees-(frame.gameplayLaneFrame?.yawDegrees??0);
    const rotation=new pc.Quat().setFromEulerAngles(0,yaw,0);
    const pivot=new pc.Vec3().copy(destination.pivot);
    // Projection drops resolved notes after their feedback. Remember each
    // departing note's scheduled arrival through this warning and past the cut.
    const prior=this.departingGlass,cues=this.transitionCueTimeline.cues;
    // The ">>" note(s) for this turn are chosen after the previous turn's cut and at most 6 s before this warning.
    const state=prior?.cue===cue?prior:{cue,floorMs:cue.endMs,finalMs:null,
      finalFromMs:Math.max(cue.startMs-6000,cues.slice(0,cues.indexOf(cue)).reduce((cut,c)=>c.kind==='left'||c.kind==='right'?c.endMs:cut,-Infinity)),
      pivot,notes:new Map(),cut:cue.endMs,yaw:destination.yawDegrees,fromYaw:frame.gameplayLaneFrame?.yawDegrees??0,rotation:rotation.clone().invert()};
    for(const final of seen.finals.values())if(final.turn===cue.kind&&final.ms>=state.finalFromMs&&final.ms<cue.endMs)state.finalMs=Math.max(state.finalMs??-Infinity,final.ms);
    const arriving=new Set(),departing=[];
    for(const target of frame.targets){
      if((target.intervalStartMs??target.beatCenterMs)>=cue.endMs)arriving.add(target.id);
      // Bombs and walls are never hit or missed, so they do not hold the old glass. Once the ">>"
      // final note is known it is the trigger: a later guard or knee does not flip the glass back.
      else if(target.kind!=='bomb'&&target.kind!=='obstacle'&&(state.finalMs===null||target.beatCenterMs<=state.finalMs))departing.push(target);
    }
    // Turn at the ">>" note's chart arrival; without one, once every old-lane note has spawned
    // (cut - real lead); before any note has spawned, at the cut. A newly learned earlier time (the
    // song's first notes appear mid-warning) only applies from now on, so the scene turns once, without a jump.
    const lead=seen.leadMs??seen.clippedLeadMs;
    const floorMs=state.finalMs!==null?Math.max(cue.startMs,state.finalMs):lead===null?cue.endMs:Math.max(cue.startMs,cue.endMs-lead);
    state.floorMs=state===prior&&floorMs<state.floorMs?Math.max(floorMs,Math.min(state.floorMs,frame.nowMs)):floorMs;
    this.departingGlass=state;
    const glass=this.laneSwitchGlass(state,frame,departing);
    return {rotation,pivot,arriving,cue,...glass,nowMs:frame.nowMs};
  }
  /** Old/new glass lengths from the old lane's final note's scheduled arrival (laneSwitchTiming).
   * Chart time, not the hit: the switch is the same on every run.
   * @param {{floorMs:number,notes:Map<string,number>}} state
   * @param {{nowMs:number}} frame @param {readonly any[]} [departing]
   */
  /** lss: the lane switch the athlete actually sees (new glass reveal 0..1), so the host can turn the
   * AR portal and the world-space HUD with it instead of at the cut. Null when no switch is showing. */
  currentLaneSwitch(){return this.xr?.presenting?this.laneSwitchView??null:null;}
  laneSwitchGlass(state,frame,departing=[]){
    const nowMs=frame.nowMs;
    for(const target of departing)state.notes.set(target.id,Number(target.intervalEndMs??target.endMs??target.beatCenterMs));
    let triggerMs=state.floorMs;
    for(const arrival of state.notes.values())triggerMs=Math.max(triggerMs,arrival);
    const t=laneSwitchTiming,progress=(start,duration)=>duration>0?Math.min(1,Math.max(0,(nowMs-start)/duration)):nowMs>=start?1:0;
    const withdrawStart=triggerMs+t.withdrawDelayMs,revealStart=triggerMs+t.revealDelayMs;
    const newLength=progress(revealStart,t.revealDurationMs);
    // Half/Full only. Incoming notes, bombs and walls share the glass reveal.
    // Airborne targets keep their trajectory. Landed ones fade across the cut.
    let noteOpacity=null;
    if(frame.earlySpawnDistanceWorldUnits!==undefined&&newLength<1){
      for(const target of frame.targets){
        if((target.intervalStartMs??target.beatCenterMs)<state.cut)continue;
        if(nowMs<revealStart||target.normalSpawnMs<=revealStart)(noteOpacity??=new Map()).set(target.id,newLength);
      }
    }
    return {triggerMs,noteOpacity,oldLength:1-progress(withdrawStart,t.withdrawDurationMs),newLength,
      end:Math.max(withdrawStart+t.withdrawDurationMs,revealStart+t.revealDurationMs)};
  }
  // Keep the shared lane root and judgement on the active heading. Only the
  // approaching destination objects need a relative rotation before the cut.
  /** Early Spawn shows notes several lane turns ahead. A target with its own lane yaw stays on
   * that lane, about the current pivot, from spawn until it is hit or missed.
   * @param {{gameplayLaneFrame?:{pivot:{x:number,y:number,z:number},yawDegrees:number},targets:readonly any[]}} frame */
  targetLanePosesFor(frame){
    if(!this.xr?.presenting)return null;
    const current=frame.gameplayLaneFrame?.yawDegrees??0,pivot=frame.gameplayLaneFrame?.pivot??{x:0,y:0,z:0};let poses=null;
    for(const target of frame.targets){
      const own=target.laneYawDegrees;
      if(own===undefined)continue;
      if(!Number.isFinite(own))throw new TypeError('Gameplay target lane yaw is invalid');
      if(own===current)continue;
      (poses??=new Map()).set(target.id,{rotation:new pc.Quat().setFromEulerAngles(0,own-current,0),pivot:new pc.Vec3(pivot.x,pivot.y,pivot.z)});
    }
    return poses;
  }
  poseOnDestination(entity,preview){
    const offset=entity.getLocalPosition().clone().sub(preview.pivot);
    entity.setLocalPosition(preview.rotation.transformVector(offset).add(preview.pivot));
    entity.setLocalRotation(new pc.Quat().mul2(preview.rotation,entity.getLocalRotation()));
  }
  previewTracks(objects,{oldLength,newLength,outgoing,noteOpacity}){
    if(noteOpacity){
      objects=objects.filter(o=>noteOpacity.get(o.targetId)!==0)
        .map(o=>noteOpacity.has(o.targetId)?{...o,alpha:o.alpha*noteOpacity.get(o.targetId)}:o);
    }
    const index=objects.findIndex(o=>o.kind==='track');
    if(index<0)return objects;
    const track=objects[index];
    // Scale the 72-unit glass about its platform end, not its centre.
    const segment=(id,fraction)=>{
      const length=Math.min(1,Math.max(0,fraction));
      const halfDepth=36*track.scale.z;
      return {...track,id,position:{...track.position,z:track.position.z+halfDepth*(1-length)},scale:{...track.scale,z:track.scale.z*length}};
    };
    // Before the cut the shared lane root is the old heading; after it, the new one.
    const [current,other]=outgoing?[newLength,oldLength]:[oldLength,newLength];
    // A fully withdrawn or not-yet-revealed glass is not drawn at all.
    const glass=[...(current>0?[segment(track.id,current)]:[]),...(other>0?[segment('track-preview',other)]:[])];
    // The playfield grid lines retract and extend with their glass: keep only
    // lines over the glass, and copy the current lines onto the other lane.
    const nearZ=track.position.z+36*track.scale.z,farZ=length=>nearZ-72*track.scale.z*Math.min(1,Math.max(0,length));
    const bands=objects.filter(o=>o.kind==='guidance_band');
    const onGlass=length=>bands.filter(o=>length>0&&o.position.z>=farZ(length));
    const copy=objects.filter(o=>o.kind!=='guidance_band');
    copy.splice(copy.findIndex(o=>o.kind==='track'),1,...glass);
    copy.push(...onGlass(current),...onGlass(other).map(o=>({...o,id:`${o.id}-preview`,onPreviewLane:true})));
    return copy;
  }
  updateSceneObjects(objects,guidance,preview=null){
    if(preview)objects=this.previewTracks(objects,preview);
    const loader=this.gameplayAssetLoader.describe(),mode=loader.state;if(mode==="ready"&&this.assetPoolGeneration!==loader.generation){this.destroyInstantiatedPools();this.assetPoolGeneration=loader.generation;}
    // Pooled entities used this frame stay enabled; only unused ones are disabled after staging (same end state as
    // disabling every pool first, without removing and re-adding each live mesh instance to its layers every frame).
    const used=this.scenePoolUsed??=new Set();used.clear();
    try{this.stageSceneObjects(objects,guidance,preview,loader,mode,used);}finally{this.disableUnusedScenePools(used);}
  }
  /** @param {Set<import("playcanvas").Entity>} used */
  disableUnusedScenePools(used){const off=(entity)=>{if(!used.has(entity))entity.enabled=false;};for(const entity of this.pool)off(entity);for(const entries of this.assetPools.values())for(const entity of entries)off(entity);for(const entries of this.aftermathAssetPools.values())for(const entity of entries)off(entity);for(const entry of this.feedbackPool)off(entry.root);for(const entity of this.colliderOverlayPrimitivePool??[])off(entity);for(const entity of this.flowColliderCapsulePool??[])off(entity);for(const entity of this.boxingColliderWirePool??[])off(entity);for(const entity of this.boxingColliderCylinderPool??[])off(entity);for(const entity of this.wristBombColliderPool??[])off(entity);for(const entity of this.colliderOverlayConePool??[])off(entity);}
  /** @param {Set<import("playcanvas").Entity>} used */
  stageSceneObjects(objects,guidance,preview,loader,mode,used){
    this.feedbackTextFrame=[];
    const assetCounts=new Map(),aftermathCounts=new Map(),renderedCounts=new Map();let primitiveIndex=0,wristBombIndex=0,feedbackIndex=0,fallbackCount=0,drawIndex=0;const guidanceBands=[];
    for(const object of objects){let entity=null;if(object.kind==="hazard_glow"||object.kind==="bomb_explosion")continue;
      // Knee art has no primitive substitute, including explicit loader fallback.
      if(object.kneeHand&&mode!=="ready")continue;
      if(object.kind==="feedback"){const trackY=objects.find((entry)=>entry.kind==="track")?.position.y??gameplayWorldGrid.floorY-.08,drawOrder=object.renderOrder*100+drawIndex;if(object.feedback)this.feedbackTextFrame.push({object,drawOrder,trackY});if(!this.feedbackTextVisible){if(object.feedback)drawIndex++;continue;}entity=this.acquireFeedbackEntity(feedbackIndex++,object,trackY);if(entity)used.add(this.feedbackPool[feedbackIndex-1].root);if(entity)this.applyDrawOrder(entity,object.renderOrder*100+drawIndex++);if(entity)renderedCounts.set("world-feedback",(renderedCounts.get("world-feedback")??0)+1);continue;}if(object.kind==="aftermath"){const aftermathAsset=object.assetId??"any-note/outlined-circle-v1",index=aftermathCounts.get(aftermathAsset)??0;aftermathCounts.set(aftermathAsset,index+1);entity=mode==="ready"?this.acquireAftermathAssetEntity(aftermathAsset,index):this.acquirePrimitiveEntity(primitiveIndex++);if(!entity)continue;entity.enabled=true;used.add(entity);entity.name=object.id;setPositionIfChanged(entity,object.position.x,object.position.y,object.position.z);setScaleIfChanged(entity,object.scale.x,object.scale.y,object.scale.z);setRollIfChanged(entity,object.rotationZRad*180/Math.PI);this.useGameplayLayer(entity,"target");this.applyDrawOrder(entity,object.renderOrder*100+drawIndex++);if(mode==="ready"&&object.aftermath?.sliceSign!=null)this.applyAftermathAppearance(object,entity);else if(mode==="ready")this.applyAftermathWholeAppearance(object,entity);else this.updateMaterial(entity,object.appearanceColor??this.roleColor(object.role),object.alpha,null,false,false);renderedCounts.set(aftermathAsset,(renderedCounts.get(aftermathAsset)??0)+1);continue;}if(object.kind==="collider_square"||object.kind==="collider_volume"||object.kind==="wrist_bomb_collider"||object.kind==="tolerance_cone"){entity=this.acquireColliderOverlayEntity(object,object.kind==="wrist_bomb_collider"?(wristBombIndex++):primitiveIndex++);if(!entity)continue;entity.enabled=true;used.add(entity);entity.name=object.id;this.applyColliderOverlayAppearance(object,entity);
      this.applyDrawOrder(entity,object.renderOrder*100+drawIndex++);if(object.kind==="collider_volume"&&object.shape==="cylinder")used.add(this.stageBoxingColliderWire(object));renderedCounts.set(object.kind,(renderedCounts.get(object.kind)??0)+1);continue;}if(object.kind==="guidance_band"){guidanceBands.push({object,order:object.renderOrder*100+drawIndex++,preview:object.onPreviewLane?preview:null});continue;}if(object.assetId){if(mode==="ready"){const index=assetCounts.get(object.assetId)??0;entity=this.acquireAssetEntity(object.assetId,index);assetCounts.set(object.assetId,index+1);}else if(mode==="fallback"){entity=this.acquirePrimitiveEntity(primitiveIndex++);fallbackCount+=1;}}else entity=this.acquirePrimitiveEntity(primitiveIndex++);if(!entity)continue;this.useGameplayLayer(entity,object.kind==="cell"||object.kind==="lane"||object.kind==="timing"?"grid":object.kind==="guidance_band"?"guidance":object.kind==="icon"?"target":"world");entity.enabled=true;used.add(entity);entity.name=object.id;setPositionIfChanged(entity,object.position.x,object.position.y,object.position.z);setScaleIfChanged(entity,object.scale.x,object.scale.y,object.scale.z);setRollIfChanged(entity,object.rotationZRad*180/Math.PI);
      const ownLane=object.targetId?this.targetLanePoses?.get(object.targetId):undefined;if(ownLane)this.poseOnDestination(entity,ownLane);else if(preview&&(object.id==='track-preview'||preview.arriving.has(object.targetId)))this.poseOnDestination(entity,preview);
      this.applyDrawOrder(entity,object.renderOrder*100+drawIndex++);const appearance=object.appearanceColor??this.roleColor(object.role);if(object.assetId&&mode==="ready"){this.applyAssetAppearance(entity,object.assetId,appearance,object.alpha,object.kind==="obstacle"&&object.tintMix>0);if(object.kneeHand)this.applyKneeHandAsset(entity,object);renderedCounts.set(object.assetId,(renderedCounts.get(object.assetId)??0)+1);}else this.updateMaterial(entity,appearance,object.alpha,null,object.state==="spent",false);}
    this.applyHazardGlow(objects.find((entry)=>entry.kind==="hazard_glow")??null);
    const bombExplosionCount=this.applyBombExplosions(objects);
    const guidanceBandCount=this.stageGuidanceBands(guidanceBands);this.activeCount=[...renderedCounts.values()].reduce((sum,value)=>sum+value,0)+primitiveIndex+guidanceBandCount+bombExplosionCount;this.readSceneDiagnostics=deferSceneDiagnostics(objects,guidance,mode,loader,renderedCounts,fallbackCount,bombExplosionCount,this.bombExplosionPool.length);
  }
  acquireAssetEntity(assetId,index){let entries=this.assetPools.get(assetId);if(!entries){entries=[];this.assetPools.set(assetId,entries);}while(entries.length<=index){const resource=this.gameplayAssetLoader.resourceFor(assetId);if(!resource?.instantiateRenderEntity)return null;const entity=resource.instantiateRenderEntity({castShadows:nativeTargetShadowAssets.has(assetId),receiveShadows:false});entity.enabled=false;this.cloneAssetMaterials(entity);if(singleDrawNoteAssets.has(assetId)){const note=createSingleDrawNote(this.app?.graphicsDevice,entity,this.assetMaterials.get(entity),this.singleDrawMeshes,stabilizeShaderVariants);if(note)this.singleDrawNotes.set(entity,note);}if(assetId==="track/blue-glass-v1"){
      const records=this.assetMaterials.get(entity)??[];
      if(this.hosted)applyHostedTrackDepthOrder(records);
      for(const record of records)if(gameplayAssetMaterialRole(assetId,record.name)==="track_glass")installFever(record.material,this.feverSignal,false);
    }
    if(assetId==="wall/red-glass-v1")for(const record of this.assetMaterials.get(entity)??[]){record.material.opacityShadowDither=pc.DITHER_BAYER8;installWallRim(record.material);}this.gameplayRoot.addChild(entity);entries.push(entity);}return entries[index];}
  /** 0.0.58 B11c: acquire (or lazily create) an aftermath half/whole in a DEDICATED pool isolated from the live-icon `assetPools` slots. The 0.0.57 bug: aftermath halves were indexed into the same per-asset pool as live icons with a separate counter starting at 0, so a live arrow/orb and an aftermath half could map to the SAME pooled entity (index 0) and fight for it mid-frame — the last write to position/material/appearance won, and one or both halves could vanish from the frame (the 0/1/2-halves symptom). The dedicated pool gives every aftermath piece its own entity for the lifetime of the frame; live-icon/B10 material-restore logic is untouched (slice variants created on aftermath entities are never acquired by live icons). */
  acquireAftermathAssetEntity(assetId,index){let entries=this.aftermathAssetPools.get(assetId);if(!entries){entries=[];this.aftermathAssetPools.set(assetId,entries);}while(entries.length<=index){const resource=this.gameplayAssetLoader.resourceFor(assetId);if(!resource?.instantiateRenderEntity)return null;const entity=resource.instantiateRenderEntity({castShadows:false,receiveShadows:false});entity.enabled=false;this.cloneAssetMaterials(entity);this.gameplayRoot.addChild(entity);entries.push(entity);}return entries[index];}
  /** Draw each signed, real GLB mesh on this application's graphics device before the first
   * eligible Flow cut. A separate camera/layer/target prevents even a transient canvas write;
   * the already-staged production scene is left intact for its one caller-owned manual tick.
   * Offscreen targets use the same non-sRGB forward shader pass as the production canvas.
   * Failure never masquerades as program readiness and never discards the staged scene.
   * @param {boolean} [prepareOnly] Prepare/link without finalizing or publishing readiness.
   * @returns {Set<pc.Shader>|undefined}
   */
  warmFlowSlicePrograms(prepareOnly=false){
    const loader=this.gameplayAssetLoader.describe(),generation=loader.generation;
    if(loader.state!=="ready"||!this.app||!this.cameraEntity||this.contextLost||this.destroyed||this.flowSliceWarmupGeneration===generation||this.flowSliceWarmupFailedGeneration===generation)return;
    // A new asset generation invalidates both pooled mesh ownership and material
    // shader keys. Establish the new generation before creating any warm entity.
    if(this.assetPoolGeneration!==generation){this.destroyInstantiatedPools();this.assetPoolGeneration=generation;}
    const app=this.app,device=app.graphicsDevice,renderTarget=device.getRenderTarget();
    if(device.contextLost)return;
    // Refuse to prewarm over an already-active scored corpse; that first-cut
    // deadline has passed and swapping its material would corrupt the frame.
    if(flowSliceWarmupAssets.some((assetId)=>(this.aftermathAssetPools.get(assetId)??[]).some((entity)=>entity.enabled)))return;
    let texture=null,target=null,cameraEntity=null,layer=null;
    const warmed=[],expectedVariants=[],expectedMeshes=[],transforms=[];
    try{
      // These are retained corpse slots, not disposable shader probes. The
      // scored Flow burst can show two Any cuts at once (four signed halves).
      for(const assetId of flowSliceWarmupAssets){
        const slotCount=assetId==="any-note/outlined-circle-v1"?4:2;
        const halves=Array.from({length:slotCount},(_,index)=>this.acquireAftermathAssetEntity(assetId,index));
        if(halves.some((entity)=>!entity||!(this.assetMaterials.get(entity)?.length)))throw new Error(`Flow slice warmup asset unavailable: ${assetId}`);
        for(let index=0;index<slotCount;index++){
          const entity=halves[index],sign=index%2===0?-1:1;
          this.applyAftermathAppearance({assetId,role:"left",alpha:1,aftermath:{sliceSign:sign}},entity);
          for(const record of this.assetMaterials.get(entity)){expectedVariants.push(record.meshInstance.material);expectedMeshes.push(record.meshInstance);}
          warmed.push(entity);transforms.push({position:entity.getLocalPosition().clone(),rotation:entity.getLocalRotation().clone(),scale:entity.getLocalScale().clone()});
        }
      }
      texture=new pc.Texture(device,{name:"aero-flow-slice-warmup",width:64,height:64,format:pc.PIXELFORMAT_RGBA8,mipmaps:false,minFilter:pc.FILTER_NEAREST,magFilter:pc.FILTER_NEAREST});
      target=new pc.RenderTarget({colorBuffer:texture,depth:true,samples:1,name:"aero-flow-slice-warmup"});
      layer=new pc.Layer({name:"Aero Flow Slice Warmup",clearColorBuffer:true,clearDepthBuffer:true,clearStencilBuffer:false});
      // This layer never enters the production scene composition. Register its
      // camera and mesh instances explicitly in the private composition below.
      // Keep production's directional-light shader flags identical on both
      // the offscreen draw and subsequent real target-layer draw. The isolated
      // camera sees its mesh layer but not the target layer's shadow caster pass.
      const warmupLight=this.shadowLightEntity?.light;
      if(warmupLight)layer.addLight(warmupLight);
      cameraEntity=new pc.Entity("aero-flow-slice-warmup-camera",app);
      cameraEntity.addComponent("camera",{layers:[layer.id],renderTarget:target,priority:-100,clearColorBuffer:true,clearDepthBuffer:true,clearStencilBuffer:false,fov:48,nearClip:.1,farClip:10});
      cameraEntity.setPosition(0,0,3);
      app.root.addChild(cameraEntity);
      layer.addCamera(cameraEntity.camera);
      for(const entity of warmed){
        entity.setPosition(0,0,0);entity.setLocalScale(1,1,1);entity.setEulerAngles(0,0,0);
        entity.enabled=true;
      }
      layer.addMeshInstances(expectedMeshes,true);
      // Render only this isolated layer/camera. Rendering the application's full
      // composition here would also write the gameplay camera to the canvas.
      // No tick, scene-model rebuild, gameplay clock update, or autonomous RAF occurs.
      app.root.syncHierarchy();
      const isolated=new pc.LayerComposition("Aero Flow Slice Warmup Only");
      isolated.pushOpaque(layer);
      if(prepareOnly)return prepareWarmupComposition(app,isolated);
      app.renderComposition(isolated);
      // A linked material without an actually submitted mesh is not a warmup.
      if(expectedMeshes.some((mesh)=>!mesh.visibleThisFrame))throw new Error("Flow slice meshes were not submitted");
      // PlayCanvas's forward draw synchronously finalizes GL links. Materials alone
      // carry no proof: require every signed mesh variant to own a ready program.
      if(device.contextLost||expectedVariants.some((material)=>![...material.variants.values()].some((shader)=>shader.ready&&!shader.failed&&shader.impl?.glProgram)))throw new Error("Flow slice GPU programs did not link");
      this.flowSliceWarmupGeneration=generation;
    }catch{
      this.flowSliceWarmupFailedGeneration=generation;
    }finally{
      warmed.forEach((entity,index)=>{entity.enabled=false;entity.setLocalPosition(transforms[index].position);entity.setLocalRotation(transforms[index].rotation);entity.setLocalScale(transforms[index].scale);});
      if(layer){
        layer.removeMeshInstances(expectedMeshes,true);
        if(cameraEntity?.camera)layer.removeCamera(cameraEntity.camera);
        const light=this.shadowLightEntity?.light;
        if(light)layer.removeLight(light);
      }
      cameraEntity?.destroy();
      target?.destroy();texture?.destroy();
      // The caller's next manual tick owns the production canvas; restore the
      // graphics device target without submitting a gameplay frame here.
      device.setRenderTarget(renderTarget);
      // Neither the temporary camera nor its framebuffer remains attached to the canvas.
    }
  }
  /** Once per GLB generation (aerobeat-web-assembly-m5ix.10): one entity per distinct live/corpse asset, one feedback glyph
   *  and the four tier textures, then link their programs offscreen so a first Boxing punch, guard, wall or corpse never
   *  compiles mid-song. Pool sizes stay lazy (grow to the live count, then reuse). */
  async prewarmGameplayPools(){
    const loader=this.gameplayAssetLoader.describe(),generation=loader.generation,app=this.app;
    if(loader.state!=="ready"||!app||!this.cameraEntity||this.contextLost||this.destroyed)return false;
    if(this.gameplayPoolPrewarmGeneration===generation&&this.assetPoolGeneration===generation)return true;
    const previous=this.gameplayPoolPrewarmTask;
    if(previous?.app===app&&previous.generation===generation&&previous.pending)return previous.promise;
    if(this.assetPoolGeneration!==generation){this.destroyInstantiatedPools();this.assetPoolGeneration=generation;}
    const task={app,generation,pending:true,promise:/** @type {Promise<boolean>|null} */(null)};
    this.gameplayPoolPrewarmTask=task;this.gameplayPoolPrewarmError=null;
    const current=()=>this.gameplayPoolPrewarmTask===task&&this.app===app&&!this.destroyed&&!this.contextLost&&!app.graphicsDevice?.contextLost&&this.assetPoolGeneration===generation&&this.gameplayAssetLoader.describe().generation===generation&&this.gameplayAssetLoader.describe().state==="ready";
    task.promise=(async()=>{
      try{
        // Each allocation and texture upload has its own task opportunity. Never
        // leave a temporarily enabled entity/material state across that boundary.
        for(const assetId of gameplayPoolPrewarm.live){await yieldGameplayWarmup();if(!current())return false;if(!this.acquireAssetEntity(assetId,0))throw new Error(`Gameplay warmup asset unavailable: ${assetId}`);}
        for(const assetId of gameplayPoolPrewarm.aftermath){await yieldGameplayWarmup();if(!current())return false;if(!this.acquireAftermathAssetEntity(assetId,0))throw new Error(`Gameplay warmup aftermath unavailable: ${assetId}`);}
        await yieldGameplayWarmup();if(!current())return false;
        if(!this.pool.length){const primitive=this.acquirePrimitiveEntity(0);primitive.enabled=false;}
        if(!this.markerPool.length){const marker=this.acquireMarkerEntity(0);if(!marker)throw new Error("Gameplay warmup marker unavailable");marker.enabled=false;this.applyAssetAppearance(marker,"athlete-marker/sphere-v1",this.effectiveHandColor("left"),1,false);}
        for(const [key,id,role] of [["flow-saber","flow-saber/flow-saber-v1","left_wrist"],["flow-saber","flow-saber/flow-saber-v1","right_wrist"],["boxing-glove",gloveResourceId,"left_wrist"],["boxing-glove",gloveResourceId,"right_wrist"]]){
          await yieldGameplayWarmup();if(!current())return false;
          const entity=this.acquireEquipmentGlbEntity(`equipment/${key}-v1:${role}`,id);
          if(!entity)throw new Error(`Gameplay warmup equipment unavailable: ${id}`);
          if(!entity.enabled)this.applyEquipmentGlbAppearance(entity,id,this.effectiveHandColor(role==="left_wrist"?"left":"right"),1);
        }
        await yieldGameplayWarmup();if(!current())return false;
        if(!this.feedbackPool.length)this.feedbackPool.push(this.createFeedbackGlyph());
        let glyph;
        for(const text of gameplayPoolPrewarm.feedbackTexts){await yieldGameplayWarmup();if(!current())return false;const texture=this.feedbackTextureFor(text);glyph??=texture;}
        // Feedback always uses a glyph; preserve its mapped shader variant.
        for(const entry of this.feedbackPool){const material=this.entityMaterials.get(entry.quad);if(material instanceof pc.StandardMaterial&&!material.diffuseMap){material.diffuseMap=glyph;material.emissiveMap=glyph;material.opacityMap=glyph;material.opacityMapChannel="a";material.update();}}
        await yieldGameplayWarmup();if(!current())return false;
        const slicePrograms=this.warmFlowSlicePrograms(true);
        if(slicePrograms&&!await waitWarmupPrograms(slicePrograms,current))return false;
        await yieldGameplayWarmup();if(!current())return false;
        this.warmFlowSlicePrograms();
        if(this.flowSliceWarmupFailedGeneration===generation)throw new Error("Flow slice GPU programs did not link");
        // r9y3j: the hazard vignette and bomb bursts exist before gameplay (normally since attach), never lazily mid-song.
        if(!this.hazardGlowEntity)this.createHazardGlowQuad();
        if(!this.bombExplosionPool.length)this.createBombExplosionPool();
        if(!this.saberClashEmitter)this.createSaberClashEmitter();
        await this.warmTransitionSign(current);if(!current())return false;
        // Spare sliced halves come first: this one warmup is the only one a parked world gets.
        for(const [assetId,count] of Object.entries(gameplayAftermathSpares))for(let index=0;index<count;index++){
          await yieldGameplayWarmup();if(!current())return false;
          const entity=this.acquireAftermathAssetEntity(assetId,index);if(!entity)throw new Error(`Gameplay warmup aftermath unavailable: ${assetId}`);
          if(!entity.enabled)this.applyAftermathAppearance({assetId,role:"left",alpha:1,aftermath:{sliceSign:index%2===0?-1:1}},entity);
        }
        // Program warmup can outlast a song on slow devices, so create the spares alongside it.
        const programsWarm=this.warmPooledPrograms();void this.growGameplayPools(current);
        if(!await programsWarm){if(current())throw new Error(this.gameplayPoolPrewarmError??"Gameplay pool GPU programs did not warm");return false;}
        if(!current())return false;
        this.prepareTransitionSign();
        this.gameplayPoolPrewarmGeneration=generation;
        return true;
      }catch(error){if(current())this.gameplayPoolPrewarmError=error instanceof Error?error.message:String(error);return false;}
      finally{task.pending=false;}
    })();
    return task.promise;
  }
  /** One entity per host task, never awaited, so spares never delay a start. @param {()=>boolean} current */
  async growGameplayPools(current){
    for(const [assetId,count] of Object.entries(gameplayPoolSpares))for(let index=1;index<count;index++){
      await yieldGameplayWarmup();if(!current())return;
      try{if(!this.acquireAssetEntity(assetId,index))return;}catch{return;}
    }
  }
  /** Parent-owned Preview/loading request. Call after attaching/configuring the real
   * hosted app and join this same promise before countdown. No frame, selection,
   * clock, production tick or RAF is created. Abort cancels this request's rewarm,
   * not the shared mandatory asset load; stale requests never report success.
   * @param {{signal?:AbortSignal}} [options] @returns {Promise<boolean>}
   */
  async prepareGameplayPrograms({signal}={}){
    const app=this.app,generation=this.gameplayAssetLoader.describe().generation;
    if(!app||this.destroyed||this.contextLost||signal?.aborted)return false;
    await this.gameplayAssetLoadPromise;
    if(this.app!==app||this.destroyed||this.contextLost||signal?.aborted||this.gameplayAssetLoader.describe().generation!==generation||this.describeGameplayAssets().state!=="ready")return false;
    this.syncXrHud(true);
    return this.warmPooledPrograms({signal});
  }
  /** Loader readiness includes the mandatory cooperative GPU preparation. */
  describeGameplayAssets(){
    const assets=this.gameplayAssetLoader.describe();
    if(assets.state!=="ready")return assets;
    if(this.gameplayPoolPrewarmError)return Object.freeze({...assets,state:"error",ready:false,terminal:true,errorMessage:this.gameplayPoolPrewarmError});
    if((this.gameplayPoolPrewarmTask&&(this.gameplayPoolPrewarmTask.pending||this.gameplayPoolPrewarmGeneration!==assets.generation))||this.pooledProgramWarmupCount>0)return Object.freeze({...assets,state:"loading",ready:false,terminal:false});
    return assets;
  }
  /** Warm idle pooled meshes offscreen, one entity/state per real host task.
   * A single native shader link remains atomic; never batch every pool's links
   * together, and never yield with production entities/materials mutated.
   * Re-run for standalone XR shadow-mode changes.
   * @param {{signal?:AbortSignal}} [options] @returns {Promise<boolean>} */
  async warmPooledPrograms({signal}={}){
    const app=this.app,device=app?.graphicsDevice,generation=this.gameplayAssetLoader.describe().generation,poolGeneration=this.assetPoolGeneration;
    const current=()=>!signal?.aborted&&this.app===app&&!this.destroyed&&!this.contextLost&&!device?.contextLost&&this.assetPoolGeneration===poolGeneration&&this.gameplayAssetLoader.describe().generation===generation&&this.gameplayAssetLoader.describe().state==="ready";
    if(!app||!device||!current())return false;
    // Copies of an asset share its programs: warm one idle copy of each.
    const entities=[...this.pool,...[...this.assetPools.values()].flatMap((entries)=>entries.find((entity)=>!entity.enabled)??[]),...[...this.aftermathAssetPools.values()].flat(),...this.markerPool,...this.equipmentGlbEntities.values(),...this.feedbackPool.map((entry)=>entry.root),...(this.xrHud?[this.xrHud.entity]:[]),...(this.shadowFloorEntity?[this.shadowFloorEntity]:[])].filter((entity)=>!entity.enabled||entity===this.shadowFloorEntity);
    if(!entities.length)return false;
    this.pooledProgramWarmupCount++;
    let texture=null,target=null,cameraEntity=null,layer=null,warmupLightEntity=null,light=null;
    const sourceLight=this.shadowLightEntity?.light;
    try{
      texture=new pc.Texture(device,{name:"aero-pool-warmup",width:64,height:64,format:pc.PIXELFORMAT_RGBA8,mipmaps:false,minFilter:pc.FILTER_NEAREST,magFilter:pc.FILTER_NEAREST});
      target=new pc.RenderTarget({colorBuffer:texture,depth:true,samples:1,name:"aero-pool-warmup"});
      layer=new pc.Layer({name:"Aero Pool Warmup",clearColorBuffer:true,clearDepthBuffer:true,clearStencilBuffer:false});
      if(sourceLight){
        // Clone the existing native component, not its shader settings by hand.
        // Its private shadow map/render-data never touches the production light.
        warmupLightEntity=new pc.Entity("aero-pool-warmup-light",app);warmupLightEntity.enabled=false;
        app.systems.light.cloneComponent(this.shadowLightEntity,warmupLightEntity);
        light=warmupLightEntity.light;light.layers=[layer.id];
        if(light.light.key!==sourceLight.light.key)throw new Error("Gameplay warmup light shader key mismatch");
        app.root.addChild(warmupLightEntity);warmupLightEntity.setRotation(this.shadowLightEntity.getRotation());
        layer.addLight(light);
      }
      cameraEntity=new pc.Entity("aero-pool-warmup-camera",app);
      cameraEntity.addComponent("camera",{layers:[layer.id],renderTarget:target,priority:-100,clearColorBuffer:true,clearDepthBuffer:true,clearStencilBuffer:false,fov:48,nearClip:.1,farClip:10});
      cameraEntity.setPosition(0,0,3);app.root.addChild(cameraEntity);layer.addCamera(cameraEntity.camera);cameraEntity.enabled=false;
      const isolated=new pc.LayerComposition("Aero Pool Warmup Only");isolated.pushOpaque(layer);isolated.pushTransparent(layer);
      // Everything modified by this draw is restored synchronously, even on a
      // render/link error. The host may update/render XR immediately afterwards.
      const draw=(entity,base,state,prepareOnly=false)=>{
        if(entity.enabled&&entity!==this.shadowFloorEntity)return;
        // Save each node's own flag, not the hierarchy-effective getter: a parked hosted world (root disabled)
        // reads false for every child, and restoring that turned the shadow receiver off for good (ircyr).
        const ownEnabled=(node)=>Boolean(Reflect.get(node,"_enabled")),enabled=ownEnabled(entity);
        const meshes=entity.findComponents("render").flatMap((component)=>component.meshInstances);
        if(!meshes.length)return;
        const records=this.assetMaterials.get(entity)??[],materialsBefore=records.map((record)=>record.meshInstance.material);
        const visibility=meshes.map((mesh)=>mesh.visible);
        const transform={position:entity.getLocalPosition().clone(),rotation:entity.getLocalRotation().clone(),scale:entity.getLocalScale().clone()},renderTarget=device.getRenderTarget();
        const saved=[],parents=[];
        for(let parent=entity.parent;parent&&parent!==this.gameplayRoot;parent=parent.parent){parents.push({parent,enabled:ownEnabled(parent)});}
        try{
          for(const {parent} of parents)parent.enabled=true;
          if(base)for(const record of records)record.meshInstance.material=record.material;
          if(this.singleDrawNotes.has(entity))for(const mesh of meshes)mesh.visible=true;
          const materials=[...new Set(meshes.map((mesh)=>mesh.material))];
          for(const material of materials){saved.push({material,blendType:material.blendType,depthWrite:material.depthWrite,useLighting:material.useLighting});if(state){if(state.faded){material.blendType=pc.BLEND_NORMAL;material.depthWrite=false;}if(state.unlit)material.useLighting=false;material.update();}}
          entity.setPosition(0,0,0);entity.setLocalScale(1,1,1);entity.setEulerAngles(0,0,0);entity.enabled=true;cameraEntity.enabled=true;
          if(warmupLightEntity){warmupLightEntity.enabled=true;layer.markLightsDirty();}
          layer.addMeshInstances(meshes,state!==null);app.root.syncHierarchy();
          if(prepareOnly)return prepareWarmupComposition(app,isolated);
          app.renderComposition(isolated);
        }finally{
          for(const {material,blendType,depthWrite,useLighting} of saved){if(material.blendType!==blendType||material.depthWrite!==depthWrite||material.useLighting!==useLighting){material.blendType=blendType;material.depthWrite=depthWrite;material.useLighting=useLighting;material.update();}}
          records.forEach((record,index)=>{record.meshInstance.material=materialsBefore[index];});
          if(this.singleDrawNotes.has(entity))meshes.forEach((mesh,index)=>{mesh.visible=visibility[index];});
          entity.enabled=enabled;entity.setLocalPosition(transform.position);entity.setLocalRotation(transform.rotation);entity.setLocalScale(transform.scale);cameraEntity.enabled=false;
          if(warmupLightEntity)warmupLightEntity.enabled=false;
          for(const {parent,enabled} of parents)parent.enabled=enabled;
          layer.removeMeshInstances(meshes,state!==null);device.setRenderTarget(renderTarget);
        }
      };
      const warmDraw=async(entity,base,state)=>{
        const shaders=draw(entity,base,state,true);
        if(shaders&&!await waitWarmupPrograms(shaders,current))return false;
        await yieldGameplayWarmup();if(!current())return false;
        draw(entity,base,state);
        if(shaders&&[...shaders].some((shader)=>shader.failed||!shader.ready))throw new Error("Gameplay pool GPU programs did not link");
        return true;
      };
      const passes=[{faded:false,unlit:false},{faded:true,unlit:false},{faded:false,unlit:true},{faded:true,unlit:true}];
      // Spare halves share the first pair's programs: they only need their own solid and fading variants looked up once.
      const spareHalves=new Set(Object.keys(gameplayAftermathSpares).flatMap((assetId)=>(this.aftermathAssetPools.get(assetId)??[]).slice(2)));
      for(const entity of entities){
        // Both the current signed-slice and the whole-corpse/base material need
        // all lit/unlit + opaque/faded variants. Keep the original complete set.
        const spare=spareHalves.has(entity);
        for(const base of spare?[false]:[false,true])for(const state of spare?passes.slice(-1):passes){await yieldGameplayWarmup();if(!current()||!await warmDraw(entity,base,state))return false;}
        await yieldGameplayWarmup();if(!current())return false;
        // Rebuild restored-current variants from cache before first gameplay use.
        if(!await warmDraw(entity,false,null))return false;
      }
      // Clip-space hazard glow has a distinct shader and must also submit.
      await yieldGameplayWarmup();if(!current())return false;
      if(this.hazardGlowEntity&&!this.hazardGlowEntity.enabled&&!await warmDraw(this.hazardGlowEntity,false,null))return false;
      // r9y3j: the bomb bursts share one program and one static mesh, so one slot submitting warms them all.
      const burst=this.bombExplosionPool[0];
      if(burst&&!burst.entity.enabled){await yieldGameplayWarmup();if(!current())return false;if(!await warmDraw(burst.entity,false,null))return false;}
      // eixjv: the looping clash spark program as well.
      const sparks=this.saberClashEmitter?.entity;
      if(sparks&&!sparks.enabled){await yieldGameplayWarmup();if(!current())return false;if(!await warmDraw(sparks,false,null))return false;}
      return true;
    }catch(error){if(current())this.gameplayPoolPrewarmError=error instanceof Error?error.message:String(error);return false;}
    finally{
      this.pooledProgramWarmupCount--;
      if(layer){if(cameraEntity?.camera)layer.removeCamera(cameraEntity.camera);if(light)layer.removeLight(light);}
      warmupLightEntity?.destroy();cameraEntity?.destroy();target?.destroy();texture?.destroy();
    }
  }
  /**
   * yq7nz: every guidance band of the frame in ONE draw per band alpha (arrival .32, continuation .16)
   * instead of one pooled box entity each. Same box geometry and vertex format as the pooled "box"
   * primitive, same pooled material state (updateMaterial), layer and draw order (the first band's),
   * so the shader is the already-warmed primitive variant. Bands are one colour with normal blending,
   * depth write off, so their blend result does not depend on draw order.
   * @param {{object:import("./gameplay-scene-model.js").AeroGameplaySceneObject,order:number}[]} bands @returns {number}
   */
  stageGuidanceBands(bands){
    /** @type {Map<number,{object:import("./gameplay-scene-model.js").AeroGameplaySceneObject,order:number}[]>} */ const byAlpha=new Map();for(const band of bands){const group=byAlpha.get(band.object.alpha);if(group)group.push(band);else byAlpha.set(band.object.alpha,[band]);}
    for(const [alpha,batch] of this.guidanceBatches)if(!byAlpha.has(alpha))batch.entity.enabled=false;
    let staged=0;
    for(const [alpha,group] of byAlpha){const batch=this.acquireGuidanceBatch(alpha);if(!batch)continue;const {entity,mesh,positions,base,vertices,indexCount,capacity}=batch,count=Math.min(group.length,capacity);let moved=false;
      for(let index=0;index<count;index++){const {object:{position,scale},preview}=group[index];for(let vertex=0;vertex<vertices;vertex++){const source=vertex*3,target=(index*vertices+vertex)*3;let x=Math.fround(position.x+scale.x*base[source]),y=Math.fround(position.y+scale.y*base[source+1]),z=Math.fround(position.z+scale.z*base[source+2]);
        // Grid lines on the other lane's glass take that glass's pose (poseOnDestination).
        if(preview){const point=preview.rotation.transformVector(bandVertex.set(x,y,z).sub(preview.pivot)).add(preview.pivot);x=Math.fround(point.x);y=Math.fround(point.y);z=Math.fround(point.z);}
        if(positions[target]!==x||positions[target+1]!==y||positions[target+2]!==z){positions[target]=x;positions[target+1]=y;positions[target+2]=z;moved=true;}}}
      if(!count){entity.enabled=false;continue;}if(moved)uploadBandPositions(mesh.vertexBuffer,positions,count*vertices*3);mesh.primitive[0].count=count*indexCount;
      const first=group[0].object;entity.enabled=true;entity.name=`guidance-bands-${alpha}`;this.applyDrawOrder(entity,group[0].order);this.updateMaterial(entity,first.appearanceColor??this.roleColor(first.role),alpha,null,first.state==="spent",false);staged+=count;}
    return staged;
  }
  /** @param {number} alpha */
  acquireGuidanceBatch(alpha){
    const existing=this.guidanceBatches.get(alpha);if(existing)return existing;if(!this.app)return null;
    const box=new pc.BoxGeometry(),capacity=GUIDANCE_BATCH_CAPACITY,vertices=box.positions.length/3,base=Float32Array.from(box.positions),normals=new Float32Array(box.normals.length*capacity),uvs=new Float32Array(box.uvs.length*capacity),uvs1=new Float32Array(box.uvs1.length*capacity),indices=[];
    for(let index=0;index<capacity;index++){normals.set(box.normals,index*box.normals.length);uvs.set(box.uvs,index*box.uvs.length);uvs1.set(box.uvs1,index*box.uvs1.length);for(const value of box.indices)indices.push(value+index*vertices);}
    const mesh=new pc.Mesh(this.app.graphicsDevice);mesh.clear(true,false,vertices*capacity,indices.length);mesh.setPositions(new Float32Array(base.length*capacity));mesh.setNormals(normals);mesh.setUvs(0,uvs);mesh.setUvs(1,uvs1);mesh.setIndices(indices);mesh.update();mesh.primitive[0].count=0;
    // The engine keeps each attribute in its own block, positions first: write them in place.
    const positions=new Float32Array(mesh.vertexBuffer.lock(),0,base.length*capacity);
    const material=this.makeMaterial(),entity=new pc.Entity(`guidance-bands-${alpha}`,this.app);entity.addComponent("render",{material});const meshInstance=new pc.MeshInstance(mesh,material);meshInstance.cull=false;/** @type {import("playcanvas").RenderComponent} */(entity.render).meshInstances=[meshInstance];this.entityMaterials.set(entity,material);entity.enabled=false;this.gameplayRoot.addChild(entity);this.useGameplayLayer(entity,"guidance");
    const batch={entity,mesh,positions,base,vertices,indexCount:box.indices.length,capacity};this.guidanceBatches.set(alpha,batch);return batch;
  }
  acquirePrimitiveEntity(index){while(this.pool.length<=index)this.pool.push(this.makeEntity(`pooled-${this.pool.length}`,"box"));return this.pool[index];}
  /** Acquire dedicated wrist spheres or the existing box/cone collider overlay geometry. */
  acquireColliderOverlayEntity(object,index){
    if(object.kind==="collider_volume"&&object.shape==="capsule"){
      // One retained mesh per hand; local cylinder centerline is L/r and caps
      // are unit hemispheres. Uniform world scale r also supports L=0.
      const pool=this.flowColliderCapsulePool??=[];
      while(pool.length<=index){
        const entity=new pc.Entity(`flow-collider-capsule-${pool.length}`,this.app);
        const material=this.makeMaterial(),mesh=createUnitFlowCapsuleMesh(this.app.graphicsDevice,0);
        // The shell preserves the translucent volume; a line mesh at the
        // same scored surface exposes its true radius and endpoint caps.
        const edgeMaterial=this.makeMaterial(),edgeMesh=createUnitFlowCapsuleEdgeMesh(this.app.graphicsDevice,0);
        this.ownedMaterials.add(mesh);this.ownedMaterials.add(edgeMesh);
        entity.addComponent("render",{material});
        entity.render.meshInstances=[new pc.MeshInstance(mesh,material),new pc.MeshInstance(edgeMesh,edgeMaterial)];
        this.entityMaterials.set(entity,material);
        this.gameplayRoot.addChild(entity);
        pool.push(entity);
      }
      this.flowColliderCapsulePool=pool;
      return pool[index];
    }
    if(object.kind==="collider_volume"&&object.shape==="cylinder"){
      const pool=this.boxingColliderCylinderPool??=[];
      while(pool.length<=index){
        const entity=new pc.Entity(`boxing-collider-cylinder-${pool.length}`,this.app);
        const material=this.makeMaterial(),mesh=createUnitBoxingCylinderMesh(this.app.graphicsDevice);
        this.ownedMaterials.add(mesh);
        entity.addComponent("render",{material,layers:[this.gameplayColliderOverlayLayer?.id??pc.LAYERID_WORLD]});
        entity.render.meshInstances=[new pc.MeshInstance(mesh,material)];
        this.entityMaterials.set(entity,material);
        this.gameplayRoot.addChild(entity);pool.push(entity);
      }
      this.boxingColliderCylinderPool=pool;
      return pool[index];
    }
    if(object.kind==="wrist_bomb_collider"){
      const pool=this.wristBombColliderPool??=[];
      while(pool.length<=index)pool.push(this.makeDetachedEntity(`wrist-bomb-collider-${pool.length}`,"sphere"));
      this.wristBombColliderPool=pool;
      const entity=pool[index];
      if(!this.gameplayRoot.children.includes(entity))this.gameplayRoot.addChild(entity);
      return entity;
    }
    if(object.kind==="collider_square"||object.kind==="collider_volume"||(object.kind==="tolerance_cone"&&object.aftermath===null)){
      const pool=this.colliderOverlayPrimitivePool??=[];
      while(pool.length<=index)pool.push(this.makeDetachedEntity(`collider-overlay-primitive-${pool.length}`,"box"));
      this.colliderOverlayPrimitivePool=pool;
      const entity=pool[index];
      if(!this.gameplayRoot.children.includes(entity))this.gameplayRoot.addChild(entity);
      return entity;
    }
    // Tolerance cone: one persistent fan mesh per entity, rebuilt when the sector geometry changes.
    const pool=this.colliderOverlayConePool??=[];
    while(pool.length<=index){
      const entity=new pc.Entity(`collider-overlay-cone-${pool.length}`,this.app);
      const material=new pc.StandardMaterial();material.useLighting=false;material.emissive=new pc.Color(1,1,1);material.diffuse=new pc.Color(1,1,1);material.opacity=1;material.blendType=pc.BLEND_NORMAL;material.depthTest=false;material.depthWrite=false;material.cull=pc.CULLFACE_NONE;material.update();
      this.ownedMaterials.add(material);
      const mesh=new pc.Mesh(this.app.graphicsDevice);mesh.update();
      this.ownedMaterials.add(mesh);
      const meshInstance=new pc.MeshInstance(mesh,material);
      entity.addComponent("render",{material});
      entity.render.meshInstances=[meshInstance];
      this.gameplayRoot.addChild(entity);
      pool.push(entity);
    }
    this.colliderOverlayConePool=pool;
    return pool[index];
  }
  /** Retain polygon cylinder edges per hand/part before World so beats stay readable. */
  stageBoxingColliderWire(object){
    const pool=this.boxingColliderWirePool??[];
    // Keep original hand slots 0/1; extra rear parts must never overwrite a front wire.
    const rearPart=Number(object.id.match(/-rear-(\d+)$/)?.[1]??0);
    const index=rearPart*2+(object.role==="left"?0:1);
    while(pool.length<=index){
      const wire=new pc.Entity(`boxing-collider-wire-${pool.length}`,this.app);
      const material=this.makeMaterial(),mesh=createUnitBoxingCylinderEdgeMesh(this.app.graphicsDevice);
      this.ownedMaterials.add(mesh);
      wire.addComponent("render",{material,layers:[this.gameplayColliderOverlayLayer?.id??pc.LAYERID_WORLD]});
      wire.render.meshInstances=[new pc.MeshInstance(mesh,material)];
      this.entityMaterials.set(wire,material);
      material.diffuse.set(.025,.032,.045);material.emissive.set(.025,.032,.045);
      material.opacity=.8;material.blendType=pc.BLEND_NORMAL;
      material.depthTest=false;material.depthWrite=false;material.useLighting=false;
      material.cull=pc.CULLFACE_NONE;material.update();
      wire.enabled=false;this.gameplayRoot.addChild(wire);pool.push(wire);
    }
    this.boxingColliderWirePool=pool;
    const wire=pool[index];wire.enabled=true;
    wire.setLocalPosition(object.position.x,object.position.y,object.position.z);
    wire.setLocalScale(object.scale.x,object.scale.y,object.scale.z);
    const {x,y,z,w}=object.capsule.orientation;
    wire.setLocalRotation(new pc.Quat(x,y,z,w));
    this.applyDrawOrder(wire,object.renderOrder*100);
    return wire;
  }
  /** 0.0.53 W2: apply appearance for one collider-overlay scene object (unlit, bounded alpha, dedicated transparent layer). */
  applyColliderOverlayAppearance(object,entity){
    const layerId=(object.kind==="collider_volume"&&object.shape==="capsule"?this.flowColliderOverlayLayer:this.gameplayColliderOverlayLayer)?.id??pc.LAYERID_WORLD;
    for(const component of entity.findComponents?.("render")??[])component.layers=[layerId];
    const equipmentColor=this.effectiveHandColor(object.role==="left"?"left":"right");
    const rgba=colorTokenToRgba(object.kind==="collider_volume"?equipmentColor:(object.appearanceColor??(object.kind==="collider_square"?"#9a67ea":"#39c96b")),[1,1,1,1]);
    const material=entity.findComponents?.("render")?.[0]?.meshInstances?.[0]?.material;
    if(!material)return;
    const alpha=object.alpha*rgba[3];
    material.diffuse.set(rgba[0],rgba[1],rgba[2]);
    material.emissive.set(rgba[0],rgba[1],rgba[2]);
    material.opacity=alpha;
    material.blendType=alpha<1?pc.BLEND_NORMAL:material.blendType;
    material.depthWrite=alpha<1?false:material.depthWrite;
    // 0.0.54 W1-C: depth-test OFF so the overlays (which ride the beat with a camera-side Z offset)
    // stay visible ON TOP of the approaching beat glyph; the dedicated transparent layer + render
    // orders 45/46/47 keep them above the targets layer.
    material.depthTest=object.kind==="wrist_bomb_collider"||object.kind==="collider_volume"&&object.shape!=="capsule";
    material.useLighting=false;
    material.cull=pc.CULLFACE_NONE;
    if(object.kind==="wrist_bomb_collider"){
      entity.setLocalPosition(object.position.x,object.position.y,object.position.z);
      entity.setLocalScale(object.scale.x,object.scale.y,object.scale.z);
      entity.setLocalEulerAngles(0,0,0);
    }else if(object.kind==="collider_volume"){
      entity.setLocalPosition(object.position.x,object.position.y,object.position.z);
      if(object.shape==="capsule"&&object.capsule){
        const start=object.capsule.start,end=object.capsule.end;
        const length=Math.hypot(end.x-start.x,end.y-start.y,end.z-start.z);
        const radius=object.capsule.radius;
        if(!(radius>0)||!Number.isFinite(length))throw new TypeError("Flow collider mesh geometry is invalid");
        // Keep poles in radius-sized local X units and scale the entire mesh uniformly.
        // Unlike r/L this also handles the zero-length centerline (a sphere) safely.
        const axialScale=length/radius;
        if(!Number.isFinite(axialScale))throw new TypeError("Flow collider mesh geometry is nonfinite");
        const mesh=entity.render?.meshInstances?.[0]?.mesh;
        if(mesh&&this.flowColliderAxialScales?.get(entity)!==axialScale){
          setFlowCapsuleMeshGeometry(mesh,axialScale);
          const edgeMesh=entity.render.meshInstances[1]?.mesh;
          if(edgeMesh)setFlowCapsuleEdgeGeometry(edgeMesh,axialScale);
          if(!this.flowColliderAxialScales)this.flowColliderAxialScales=new WeakMap();
          this.flowColliderAxialScales.set(entity,axialScale);
        }
        entity.setLocalScale(radius,radius,radius);
        const {x,y,z,w}=object.capsule.orientation;
        entity.setLocalRotation(new pc.Quat(x,y,z,w));
      }else if(object.shape==="cylinder"&&object.capsule){
        entity.setLocalScale(object.scale.x,object.scale.y,object.scale.z);
        const {x,y,z,w}=object.capsule.orientation;
        entity.setLocalRotation(new pc.Quat(x,y,z,w));
      }else{
        entity.setLocalScale(object.scale.x,object.scale.y,object.scale.z);
        entity.setLocalEulerAngles(0,0,0);
      }
    }else if(object.kind==="collider_square"){
      const half=object.aftermath?.halfExtent??0.495;
      entity.setLocalPosition(object.position.x,object.position.y,object.position.z);
      entity.setLocalScale(half*2,half*2,0.012);
      entity.setLocalEulerAngles(0,0,0);
    }else if(object.aftermath===null){
      // Target-point marker: a small box at the target center.
      entity.setLocalPosition(object.position.x,object.position.y,object.position.z);
      entity.setLocalScale(0.06,0.06,0.06);
      entity.setLocalEulerAngles(0,0,0);
    }else{
      // Tolerance cone: rebuild the fan mesh when the sector geometry changes.
      const visual=object.aftermath;
      if(!visual||!(visual.positions instanceof Float32Array))return;
      const mesh=entity.render?.meshInstances?.[0]?.mesh;
      if(!mesh)return;
      const signature=coneGeometrySignature(visual);
      const cache=this.colliderOverlayConeGeometry?this.colliderOverlayConeGeometry.get(entity):null;
      if(!cache||cache.signature!==signature){
        mesh.setPositions(visual.positions);
        mesh.setIndices(visual.indices);
        mesh.update();
        if(!this.colliderOverlayConeGeometry)this.colliderOverlayConeGeometry=new Map();
        this.colliderOverlayConeGeometry.set(entity,{signature});
      }
      entity.setLocalPosition(object.position.x,object.position.y,object.position.z);
      entity.setLocalScale(1,1,1);
      entity.setLocalEulerAngles(0,0,0);
    }
    material.update();
    if(object.kind==="collider_volume"&&object.shape==="capsule"){
      const edge=entity.render?.meshInstances?.[1]?.material;
      if(edge){
        // Charcoal contrasts with both handed blade pigments without
        // changing the scored radius or the GLB's luminous solid blade.
        edge.diffuse.set(.025,.032,.045);edge.emissive.set(.025,.032,.045);
        edge.opacity=.8;edge.blendType=pc.BLEND_NORMAL;
        edge.depthTest=false;edge.depthWrite=false;edge.useLighting=false;
        edge.cull=pc.CULLFACE_NONE;edge.update();
      }
    }
  }
  /** Fixed complementary local-X masks split each authored GLB from tail to tip; scored contact affects gameplay, never shader variants. */
  applyAftermathAppearance(object,entity){
    const records=this.assetMaterials.get(entity);if(!records?.length)return;
    const sliceSign=object.aftermath?.sliceSign??null;if(sliceSign===null)return;
    // The producer's exact crossing stays in the model for scoring/inspection;
    // arrow direction is represented by the authored GLB root rotation. Neither
    // changes this fixed local-X, full-length visual seam.
    // 0.0.58 B11b: the corpse keeps the note's ACTUAL glyph (white outline + silhouette)
    // but DESATURATED — it must read as the same arrow/orb with the color gone, NOT a flat
    // uniform gray blob (the 0.0.57 AFTERMATH_HIT_CORPSE_GRAY override force-set EVERY
    // part — outline AND fill — to one color, collapsing the glyph's contrast). The GLB
    // carries three parts per cue: mat/white (structural outline, ~0.97), mat/charcoal
    // (~0.04), mat/tint_base (the colored fill, tinted at runtime from the note's real
    // hand colour from the active theme). We restore the contrast:
    //   - mat/white  → bright neutral (keeps the "white outline" light; lifted slightly
    //                  above the mid-gray fill so the outline is clearly readable),
    //   - mat/charcoal → kept dark,
    //   - mat/tint_base (fill) → the note's REAL fill strongly lerped toward luminance
    //                  grayscale by AFTERMATH_CORPSE_DESATURATION (color gone, not flat),
    // so outline (light) / charcoal (dark) / fill (mid gray) are clearly distinct.
    // B10: this path applies ONLY to aftermath objects — live icons keep full color
    // through applyAssetAppearance. Shared with the whole (non-slice) aftermath branch.
    for(const record of records){
      const role=gameplayAssetMaterialRole(object.assetId??"",record.name);
      const baseRgba=this.aftermathCorpsePartColor(role,object,record);
      const variant=this.sliceVariantMaterial(record,sliceSign);
      // The engine's material setter drops the mesh's shader lookups even for the same material.
      if(record.meshInstance.material!==variant)record.meshInstance.material=variant;
      const state={kind:"aftermath-slice",sliceSign,part:role,diffuseR:baseRgba[0],diffuseG:baseRgba[1],diffuseB:baseRgba[2],emissiveR:baseRgba[0]*.32,emissiveG:baseRgba[1]*.32,emissiveB:baseRgba[2]*.32,opacity:baseRgba[3]*object.alpha,blendType:baseRgba[3]*object.alpha<1?pc.BLEND_NORMAL:record.blendType,depthWrite:baseRgba[3]*object.alpha<1?false:record.depthWrite,depthTest:true,useLighting:false,cull:record.cull,diffuseMap:record.diffuseMap,emissiveMap:record.emissiveMap,opacityMap:record.opacityMap,diffuseMapChannel:record.diffuseMapChannel,emissiveMapChannel:record.emissiveMapChannel,opacityMapChannel:record.opacityMapChannel};
      if(materialStateIsUnchanged(variant,this.materialStates.get(variant),state))continue;
      variant.diffuse.set(baseRgba[0],baseRgba[1],baseRgba[2]);variant.emissive.set(baseRgba[0]*.32,baseRgba[1]*.32,baseRgba[2]*.32);
      variant.opacity=baseRgba[3]*object.alpha;variant.blendType=state.blendType;variant.depthWrite=state.depthWrite;variant.depthTest=true;variant.useLighting=false;variant.cull=record.cull;
      variant.diffuseMap=record.diffuseMap;variant.emissiveMap=record.emissiveMap;variant.opacityMap=record.opacityMap;variant.diffuseMapChannel=record.diffuseMapChannel;variant.emissiveMapChannel=record.emissiveMapChannel;variant.opacityMapChannel=record.opacityMapChannel;variant.update();
      this.materialStates.set(variant,state);
    }
  }
  /** Whole (unsliced) corpses: Boxing punches, guard pairs, walls, bombs. Same colours as before, but like the Flow slice
   *  path a part whose state is unchanged is skipped; previously every live corpse part was rewritten and update()d every
   *  frame, which on Quest discarded and rebuilt its shader variants each frame (aerobeat-web-assembly-m5ix.10).
   *  @param {{assetId?:string|null,alpha:number,role:string}} object @param {import("playcanvas").Entity} entity */
  applyAftermathWholeAppearance(object,entity){
    this.restoreSliceMaterials(entity);
    for(const record of this.assetMaterials.get(entity)??[]){
      const m=record.meshInstance.material,part=gameplayAssetMaterialRole(object.assetId??"",record.name),base=this.aftermathCorpsePartColor(part,{role:object.role},record),faded=base[3]*object.alpha<1;
      const state={kind:"aftermath-whole",assetId:object.assetId??"",part,diffuseR:base[0],diffuseG:base[1],diffuseB:base[2],emissiveR:base[0]*.32,emissiveG:base[1]*.32,emissiveB:base[2]*.32,opacity:base[3]*object.alpha,blendType:faded?pc.BLEND_NORMAL:record.blendType,depthWrite:faded?false:record.depthWrite,depthTest:true,useLighting:false,cull:record.cull,diffuseMap:m.diffuseMap,emissiveMap:m.emissiveMap,opacityMap:m.opacityMap,diffuseMapChannel:m.diffuseMapChannel,emissiveMapChannel:m.emissiveMapChannel,opacityMapChannel:m.opacityMapChannel};
      if(materialStateIsUnchanged(m,this.materialStates.get(m),state))continue;
      m.diffuse.set(state.diffuseR,state.diffuseG,state.diffuseB);m.emissive.set(state.emissiveR,state.emissiveG,state.emissiveB);m.opacity=state.opacity;m.blendType=state.blendType;m.depthWrite=state.depthWrite;m.depthTest=true;m.useLighting=false;m.cull=state.cull;m.update();
      this.materialStates.set(m,state);
    }
  }
  /** 0.0.58 B11b: resolve the DESATURATED corpse color for ONE part of a note cue. Keeps the
   * glyph's contrast (the bug was collapsing all parts to one flat gray): mat/white → bright
   * neutral (the "white outline" stays light), mat/charcoal → kept dark, mat/tint_base (the
   * colored fill) → the note's HAND colour (roleColor: the active theme's note colour, m5ix.22)
   * lerped toward luminance grayscale by AFTERMATH_CORPSE_DESATURATION. Unrecognized parts
   * keep their authored source appearance. Returns [r,g,b,a] in linear-ish facade space.
   * @param {string|null} role Material role from gameplayAssetMaterialRole.
   * @param {{role:string}} object The aftermath scene object.
   * @param {{diffuse:{r:number,g:number,b:number}}} record Cloned pooled material record.
   * @returns {[number,number,number,number]}
   */
  aftermathCorpsePartColor(role,object,record){
    if(role==="guard_fill"){
      const rgba=colorTokenToRgba(this.roleColor(object.role),[1,1,1,1]);
      const gray=.2126*rgba[0]+.7152*rgba[1]+.0722*rgba[2];
      return [rgba[0]+(gray-rgba[0])*AFTERMATH_CORPSE_DESATURATION,rgba[1]+(gray-rgba[1])*AFTERMATH_CORPSE_DESATURATION,rgba[2]+(gray-rgba[2])*AFTERMATH_CORPSE_DESATURATION,1];
    }
    if(role==="note_fill"){
      const rgba=colorTokenToRgba(this.roleColor(object.role),[1,1,1,1]);
      const g=0.2126*rgba[0]+0.7152*rgba[1]+0.0722*rgba[2];
      return [rgba[0]+(g-rgba[0])*AFTERMATH_CORPSE_DESATURATION,rgba[1]+(g-rgba[1])*AFTERMATH_CORPSE_DESATURATION,rgba[2]+(g-rgba[2])*AFTERMATH_CORPSE_DESATURATION,1];
    }
    if(role==="outline_white"){
      // Brighten the authored white outline slightly so it clearly reads as the light
      // structural edge (the GLB mat/white is ~0.97; lift a touch above the mid-gray fill).
      return [Math.min(1,0.94+0.06),Math.min(1,0.97+0.03),1,1];
    }
    if(role==="outline_charcoal"){
      // Keep the authored charcoal structural part dark (it is already near-black).
      return [record.diffuse.r,record.diffuse.g,record.diffuse.b,1];
    }
    // Any other / unrecognized part: keep the authored source appearance unchanged.
    return [record.diffuse.r,record.diffuse.g,record.diffuse.b,1];
  }
  /** One fixed mask per sign and pooled material; the set grows with bounded entity slots, never with scored crossings or direction. */
  sliceVariantMaterial(record,sliceSign){
    const key=`${sliceSign}:${this.assetPoolGeneration}:${record.materialUid}`;
    let variant=this.sliceVariantMaterials.get(key);
    if(!variant){variant=stabilizeShaderVariants(record.material.clone());this.installSliceClipBlocks(variant,sliceSign);this.ownedMaterials.add(variant);this.sliceVariantMaterials.set(key,variant);}
    return variant;
  }
  /** Restore pooled materials after a slice entity is disabled (prevents cross-contamination when the next icon reuses the same pool slot). 0.0.56 B10: also called from `applyAssetAppearance` so that when a LIVE icon acquires a pool slot that still carries a clip-plane variant material from a previous aftermath use, the variant is swapped back to the pooled material BEFORE the live appearance is applied — without this, the live arrow/orb renders with the clip blocks installed and is cut in half. Only restores when the current material is a known slice variant (a value in `sliceVariantMaterials`); externally-installed borrowed materials are left for the normal reconciliation path. */
  restoreSliceMaterials(entity){
    const records=this.assetMaterials.get(entity);if(!records?.length)return;
    for(const record of records){const mat=record.meshInstance.material;if(mat===record.material)continue;let isSliceVariant=false;for(const v of this.sliceVariantMaterials.values())if(v===mat){isSliceVariant=true;break;}if(isSliceVariant){record.meshInstance.material=record.material;this.materialStates.delete(record.meshInstance.material);}}
  }
  /** Local X=0 is the authored arrow tail-center→tip-center line and a fixed orb diameter. Two constant fragment masks partition every part before root rotation/tumble. */
  installSliceClipBlocks(material,sliceSign){
    material.shaderChunks.glsl.set("litUserDeclarationVS","varying float vAeroSliceLocalX;\n");
    material.shaderChunks.glsl.set("litUserMainStartVS","vAeroSliceLocalX = vertex_position.x;\n");
    material.shaderChunks.glsl.set("litUserDeclarationPS","varying float vAeroSliceLocalX;\n");
    material.shaderChunks.glsl.set("litUserMainStartPS",sliceSign===1
      ? "if (vAeroSliceLocalX < 0.0) discard;\n"
      : "if (vAeroSliceLocalX >= 0.0) discard;\n");
    material.update();
  }
  /** 0.0.52 W1-C follow-up: fullscreen hazard-contact red vignette. One persistent unlit fullscreen quad on the topmost transparent gameplay layer (above Targets, below product-UI layers); driven per frame by the model's hazard_glow scene object; disabled (zero cost) at zero intensity. Uses a ShaderMaterial with screen-space UV vignette; depth-test OFF so it always composites on top of the gameplay scene. */
  createHazardGlowQuad(){
    if(!this.app||!this.cameraEntity)return;
    // Fullscreen clip-space quad (NDC ±1). `plane` assets carry no UVs, so the vignette position comes straight from the clip coords.
    const quadMesh=new pc.Mesh(this.app.graphicsDevice);
    quadMesh.setPositions([-1,-1,0, 1,-1,0, -1,1,0, 1,1,0]);
    quadMesh.setIndices([0,1,2, 2,1,3]);
    quadMesh.update();
    const material=new pc.ShaderMaterial({
      uniqueName:"aero-hazard-glow-vignette",
      attributes:{a_position:pc.SEMANTIC_POSITION},
      vertexGLSL:"attribute vec3 a_position;varying vec2 vAeroVignetteUv;void main(){vAeroVignetteUv=a_position.xy*0.5+0.5;gl_Position=vec4(a_position.xyz,1.0);}",
      fragmentGLSL:"precision highp float;varying vec2 vAeroVignetteUv;uniform float u_intensity;void main(){float d=distance(vAeroVignetteUv,vec2(0.5));float edge=smoothstep(0.15,0.6,d);vec3 red=vec3(0.90,0.28,0.30);gl_FragColor=vec4(red*edge*u_intensity,edge*u_intensity*0.85);}"
    });
    material.blendType=pc.BLEND_NORMAL;material.depthTest=false;material.depthWrite=false;material.cull=pc.CULLFACE_NONE;material.setParameter("u_intensity",0);
    this.ownedMaterials.add(material);this.ownedMaterials.add(quadMesh);
    const quad=new pc.Entity("aero-hazard-glow",this.app);
    // Set the mesh via render.meshInstances (the valid PlayCanvas API). Passing `mesh` as an
    // addComponent option is a no-op (not a recognized render-component option) that leaves the
    // quad without a mesh instance (renders nothing, leaks the mesh) and emits a console warning.
    quad.addComponent("render",{material,castShadows:false,receiveShadows:false});
    // Clip-space output: its mesh AABB is meaningless, so frustum culling (XR cameras especially) must never drop it.
    // Unculled, it draws in each XR eye as a head-locked edge vignette.
    const meshInstance=new pc.MeshInstance(quadMesh,material);meshInstance.cull=false;meshInstance.castShadow=false;
    quad.render.meshInstances=[meshInstance];
    const renderComp=quad.render;
    /** @type {import("playcanvas").RenderComponent[]} */ const renderComps=[renderComp];
    this.entityMaterials.set(quad,material);
    const layerId=this.gameplayHazardGlowLayer?.id??pc.LAYERID_WORLD;
    for(const component of renderComps)component.layers=[layerId];
    quad.enabled=false;
    this.hazardGlowEntity=quad;this.hazardGlowMaterial=material;
    this.gameplayRoot.addChild(quad);
  }
  destroyHazardGlow(){
    if(this.hazardGlowEntity){const meshInstance=this.hazardGlowEntity.render?.meshInstances?.[0];if(meshInstance?.mesh&&this.ownedMaterials.delete(meshInstance.mesh))meshInstance.mesh.destroy();const material=this.entityMaterials.get(this.hazardGlowEntity);if(material&&this.ownedMaterials.delete(material))material.destroy();this.hazardGlowEntity.destroy();this.hazardGlowEntity=null;}
    this.hazardGlowMaterial=null;
  }
  applyHazardGlow(object){
    if(!this.app||this.contextLost)return;
    // The hazard_glow scene object carries the model's computed envelope in `alpha` (AeroHazardGlowVisual rides `aftermath`).
    const intensity=object?.alpha??0;
    // r9y3j: created at attach/prewarm only; never compiled lazily mid-song.
    const entity=this.hazardGlowEntity;if(!entity)return;
    const active=intensity>0;
    if(entity.enabled!==active)entity.enabled=active;
    if(!active)return;
    const material=this.hazardGlowMaterial;if(!material)return;
    material.setParameter("u_intensity",intensity);
  }
  /** r9y3j: BOMB_EXPLOSION_MAX_ENTRIES disabled burst entities sharing one static particle mesh and one material, on the
   * target layer (depth-tested against notes). Built at load with the hazard vignette and warmed in warmPooledPrograms. */
  createBombExplosionPool(){
    if(!this.app||!this.cameraEntity||this.bombExplosionPool.length)return;
    const config=BOMB_EXPLOSION_PARTICLES,mesh=createBurstParticleMesh(this.app.graphicsDevice,config),material=createBurstParticleMaterial(config);
    this.ownedMaterials.add(mesh);this.ownedMaterials.add(material);
    const layerId=this.gameplayTargetLayer?.id??pc.LAYERID_WORLD;
    for(let index=0;index<BOMB_EXPLOSION_MAX_ENTRIES;index++){
      const {entity,meshInstance}=createBurstParticleEntity(this.app,`aero-bomb-explosion-${index}`,mesh,material,layerId,config);
      this.entityMaterials.set(entity,material);this.gameplayRoot.addChild(entity);
      this.bombExplosionPool.push({entity,meshInstance});
    }
  }
  destroyBombExplosionPool(){
    const first=this.bombExplosionPool[0];
    if(first){const mesh=first.meshInstance.mesh,material=this.entityMaterials.get(first.entity);for(const slot of this.bombExplosionPool)slot.entity.destroy();if(mesh&&this.ownedMaterials.delete(mesh))mesh.destroy();if(material&&this.ownedMaterials.delete(material))material.destroy();}
    this.bombExplosionPool=[];
  }
  disableBombExplosions(){for(const slot of this.bombExplosionPool)if(slot.entity.enabled)slot.entity.enabled=false;}
  /** Per-frame burst staging with no allocation: the k-th burst uses slot k (all slots share one mesh and program, and
   * a burst is a pure function of its time uniform), the rest are disabled. Only the transform and the slot's time change.
   * @param {readonly import("./gameplay-scene-model.js").AeroGameplaySceneObject[]} objects @returns {number} */
  applyBombExplosions(objects){
    const pool=this.bombExplosionPool,timeName=burstParticleTimeUniform(BOMB_EXPLOSION_PARTICLES);
    let active=0;
    for(let index=0;index<objects.length&&active<pool.length;index++){
      const object=objects[index];if(object.kind!=="bomb_explosion")continue;
      const slot=pool[active++],entity=slot.entity,visual=/** @type {import("./gameplay-scene-model.js").AeroBombExplosionVisual} */(object.aftermath);
      setPositionIfChanged(entity,object.position.x,object.position.y,object.position.z);setScaleIfChanged(entity,object.scale.x,object.scale.y,object.scale.z);
      slot.meshInstance.setParameter(timeName,visual.elapsedMs/1000);
      if(!entity.enabled)entity.enabled=true;
    }
    for(let index=active;index<pool.length;index++)if(pool[index].entity.enabled)pool[index].entity.enabled=false;
    return active;
  }
  /** eixjv: one looping spark emitter (one draw) on the target layer, built at load and warmed with the pools. */
  createSaberClashEmitter(){
    if(!this.app||!this.cameraEntity||this.saberClashEmitter)return;
    const config=SABER_CLASH_SPARKS,mesh=createBurstParticleMesh(this.app.graphicsDevice,config),material=createBurstParticleMaterial(config);
    this.ownedMaterials.add(mesh);this.ownedMaterials.add(material);
    const emitter=createBurstParticleEntity(this.app,"aero-saber-clash-sparks",mesh,material,this.gameplayTargetLayer?.id??pc.LAYERID_WORLD,config);
    this.entityMaterials.set(emitter.entity,material);this.gameplayRoot.addChild(emitter.entity);
    this.saberClashEmitter=emitter;
  }
  destroySaberClashEmitter(){
    const emitter=this.saberClashEmitter;this.saberClashEmitter=null;this.saberClash.active=false;if(!emitter)return;
    const mesh=emitter.meshInstance.mesh,material=this.entityMaterials.get(emitter.entity);emitter.entity.destroy();
    if(mesh&&this.ownedMaterials.delete(mesh))mesh.destroy();if(material&&this.ownedMaterials.delete(material))material.destroy();
  }
  setSaberClashInactive(){this.saberClash.active=false;const entity=this.saberClashEmitter?.entity;if(entity?.enabled)entity.enabled=false;}
  /** eixjv: cheap per-frame read for controller rumble (the assembly rate-limits; the renderer never pulses haptics). @returns {boolean} */
  saberClashActive(){return this.saberClash.active;}
  /**
   * eixjv: when both wrists are staged as Flow sabers, find the closest points between the two blades in world space
   * (pose-local x 0.18 → 0.75 through each staged root's world transform) and run the clash test with hysteresis.
   * The spark emitter sits at the midpoint while clashing. Preallocated scratch only; no per-frame allocation.
   * @param {Map<string,{mode:string}>} accepted @param {Set<import("playcanvas").Entity>} used @param {boolean} wasActive Clash state before this staging pass.
   */
  updateSaberClash(accepted,used,wasActive){
    const left=this.equipmentPoseRoots.get("left_wrist"),right=this.equipmentPoseRoots.get("right_wrist");
    if(!left||!right||accepted.get("left_wrist")?.mode!=="flow"||accepted.get("right_wrist")?.mode!=="flow"||!used.has(left)||!used.has(right)){this.setSaberClashInactive();return;}
    const scratch=this.saberClashScratch,leftWorld=left.getWorldTransform(),rightWorld=right.getWorldTransform();
    leftWorld.transformPoint(SABER_BLADE_LOCAL_START,scratch.p1);leftWorld.transformPoint(SABER_BLADE_LOCAL_END,scratch.q1);
    rightWorld.transformPoint(SABER_BLADE_LOCAL_START,scratch.p2);rightWorld.transformPoint(SABER_BLADE_LOCAL_END,scratch.q2);
    const distance=closestPointsBetweenSegments(scratch.p1,scratch.q1,scratch.p2,scratch.q2,scratch.a,scratch.b);
    // World blade scale includes the pose scale and any hosted world-root scale (mean of the two blades).
    const bladeLength=SABER_BLADE_END_X-SABER_BLADE_START_X,scale=(scratch.p1.distance(scratch.q1)+scratch.p2.distance(scratch.q2))/(2*bladeLength);
    const state=this.saberClash;
    state.active=nextSaberClashActive(wasActive,distance,scale);
    state.x=(scratch.a.x+scratch.b.x)/2;state.y=(scratch.a.y+scratch.b.y)/2;state.z=(scratch.a.z+scratch.b.z)/2;
    const emitter=this.saberClashEmitter;if(!emitter)return;
    // The clash state (rumble) is tracked in every mode; the sparks are drawn only in a headset.
    if(!state.active||!this.xr?.presenting){if(emitter.entity.enabled)emitter.entity.enabled=false;return;}
    emitter.entity.setPosition(state.x,state.y,state.z);
    emitter.meshInstance.setParameter(burstParticleTimeUniform(SABER_CLASH_SPARKS),burstParticleLoopSeconds(SABER_CLASH_SPARKS,this.lastModel?.nowMs??0));
    if(!emitter.entity.enabled)emitter.entity.enabled=true;
  }
  applyDrawOrder(entity,order){const records=this.assetMaterials.get(entity);if(records?.length){for(const record of records)record.meshInstance.drawOrder=order+(record.drawOrderOffset??=/edge/iu.test(record.name)?1:0);const note=this.singleDrawNotes.get(entity);if(note)note.meshInstance.drawOrder=order;return;}for(const component of renderComponentsOf(entity))for(const meshInstance of component.meshInstances??[])meshInstance.drawOrder=order;}
  /** Select only the required handed GLB group. Reset every pooled reuse.
   * @param {import("playcanvas").Entity} entity
   * @param {import("./gameplay-scene-model.js").AeroGameplaySceneObject} object */
  applyKneeHandAsset(entity,object){
    const hand=object.kneeHand;
    for(const side of ["left","right"]){
      const group=entity.findByName(side);
      if(!group)throw new Error(`Approved knee GLB missing ${side} group`);
      group.enabled=side===hand;
      // Authored +/- .5 are composition slots, not a second gameplay offset.
      group.setLocalPosition(0,0,0);
      // Positive X tips the strike face downward and toward the athlete (+Z), negative X upward.
      // Preserve the authored child-node Z spin; reset every pooled reuse.
      group.setLocalEulerAngles((object.kneeTiltXRad??0)*180/Math.PI,0,0);
      if(side!==hand||!object.kneeTrailPoints)continue;
      let sources=this.kneeTrailSources.get(group);
      if(!sources){
        sources=Array.from({length:21},(_,i)=>{
          const bead=group.findByName(`${side}/bead-${String(i).padStart(2,"0")}`);
          if(!bead)throw new Error("Approved C1 trail bead missing");
          // Evenly spaced along the guide line: bead i sits at i/20 of the way from ring to knee.
          const p=bead.getLocalPosition(),sign=side==="left"?-1:1;
          return {bead,t:i/20,deviation:p.x-sign*(.5+.25*p.y)};
        });
        this.kneeTrailSources.set(group,sources);
      }
      const points=object.kneeTrailPoints;
      const lengths=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y,(p.z??0)-(points[i].z??0)));
      // The knee guide is a straight line of evenly spaced beads: the authored C1 wiggle is not used.
      const total=lengths.reduce((a,b)=>a+b,0),phase=object.kneeTrailPhase??0,wiggle=0;
      for(const {bead,t,deviation} of sources){
        // Only wrap moving beads: at rest the authored last bead stays at t=1.
        let remaining=(phase>0?(t+phase)%1:t)*total,index=0;
        while(index<lengths.length-1&&remaining>lengths[index])remaining-=lengths[index++];
        // A collapsed guide (zero length) keeps every bead clustered on its start.
        const fraction=lengths[index]>0?remaining/lengths[index]:0,a=points[index],b=points[index+1];
        // Preserve the authored C1 lateral deviation and actual bead meshes;
        // only their positions follow the supplied calibrated polyline.
        bead.setLocalPosition(a.x+(b.x-a.x)*fraction+deviation*wiggle,a.y+(b.y-a.y)*fraction,(a.z??0)+((b.z??0)-(a.z??0))*fraction);
      }
    }
  }
  cloneAssetMaterials(entity,mirrored=false){const records=[];for(const component of entity.findComponents?.("render")??[]){for(const meshInstance of component.meshInstances??[]){const source=meshInstance.material,material=stabilizeShaderVariants(source.clone());
      if(mirrored&&source.name?.startsWith("decal/"))mirrorDecal(material);
      meshInstance.material=material;records.push({meshInstance,materialUid:++this.materialUidCounter,sourceMaterial:source,material,materialOwned:true,name:String(source.name??""),diffuse:source.diffuse?.clone?.()??new pc.Color(1,1,1),emissive:source.emissive?.clone?.()??new pc.Color(0,0,0),opacity:Number(source.opacity??1),blendType:source.blendType,depthWrite:source.depthWrite!==false,useLighting:source.useLighting,cull:source.cull,diffuseMap:source.diffuseMap,emissiveMap:source.emissiveMap,opacityMap:source.opacityMap,diffuseMapChannel:source.diffuseMapChannel,emissiveMapChannel:source.emissiveMapChannel,opacityMapChannel:source.opacityMapChannel});}}this.assetMaterials.set(entity,records);}
  applyAssetAppearance(entity,assetId,colorToken,alpha,forceTint){this.restoreSliceMaterials(entity);const playfieldColor=this.gameplayTheme?.playfieldColor;let rgba=null,changed=false;for(const record of this.assetMaterials.get(entity)??[]){const material=record.meshInstance.material;if(material!==record.material){if(record.materialOwned)record.material.destroy();record.material=material;record.materialOwned=false;}const applied=record.applied;if(applied?.state&&applied.colorToken===colorToken&&applied.alpha===alpha&&applied.forceTint===forceTint&&applied.playfieldColor===playfieldColor&&applied.assetId===assetId&&this.materialStates.get(material)===applied.state&&materialMatches(material,applied.state))continue;rgba??=colorTokenToRgba(colorToken,[1,1,1,1]);const materialRole=gameplayAssetMaterialRole(assetId,record.name),marker=assetId==="athlete-marker/sphere-v1",tint=materialRole==="note_fill"||materialRole==="marker_fill"||materialRole==="guard_fill"||materialRole==="knee_pad_tint"||forceTint&&assetId.startsWith("wall/");let diffuseR=record.diffuse.r,diffuseG=record.diffuse.g,diffuseB=record.diffuse.b,emissiveR=record.emissive.r,emissiveG=record.emissive.g,emissiveB=record.emissive.b;const playfield=materialRole==="track_glass"?this.gameplayTheme?.playfieldColor:undefined;if(playfield){const glass=colorTokenToRgba(playfield,[1,1,1,1]);diffuseR=glass[0];diffuseG=glass[1];diffuseB=glass[2];emissiveR=glass[0]*TRACK_GLASS_EMISSIVE_GAIN;emissiveG=glass[1]*TRACK_GLASS_EMISSIVE_GAIN;emissiveB=glass[2]*TRACK_GLASS_EMISSIVE_GAIN;}if(marker){if(materialRole==="marker_structure_charcoal"){diffuseR=.025;diffuseG=.032;diffuseB=.045;emissiveR=.025;emissiveG=.032;emissiveB=.045;}else if(materialRole==="marker_structure_white"){diffuseR=.88;diffuseG=.92;diffuseB=.98;emissiveR=.88;emissiveG=.92;emissiveB=.98;}else if(tint){diffuseR=rgba[0];diffuseG=rgba[1];diffuseB=rgba[2];emissiveR=diffuseR;emissiveG=diffuseG;emissiveB=diffuseB;}}else if(tint){diffuseR=rgba[0];diffuseG=rgba[1];diffuseB=rgba[2];emissiveR=rgba[0]*.32;emissiveG=rgba[1]*.32;emissiveB=rgba[2]*.32;}const state={kind:"asset",assetId,materialRole,sourceMaterial:record.sourceMaterial,diffuseR,diffuseG,diffuseB,emissiveR,emissiveG,emissiveB,opacity:(assetId==="wall/red-glass-v1"?WALL_BODY_OPACITY:record.opacity)*alpha*rgba[3],blendType:alpha<1?pc.BLEND_NORMAL:record.blendType,depthWrite:alpha<1?false:record.depthWrite,depthTest:true,useLighting:marker||assetId.startsWith("knee-strike/")?false:record.useLighting,cull:record.cull,diffuseMap:record.diffuseMap,emissiveMap:record.emissiveMap,opacityMap:record.opacityMap,diffuseMapChannel:record.diffuseMapChannel,emissiveMapChannel:record.emissiveMapChannel,opacityMapChannel:record.opacityMapChannel};const previous=this.materialStates.get(material),inputs={state:previous,colorToken,alpha,forceTint,playfieldColor,assetId};record.applied=inputs;if(materialStateIsUnchanged(material,previous,state))continue;changed=true;if(assetId==="wall/red-glass-v1")material.setParameter("uAeroWallRim",new Float32Array([Math.min(1,diffuseR*1.3+.3),Math.min(1,diffuseG*1.3+.3),Math.min(1,diffuseB*1.3+.3)]));material.diffuse.set(diffuseR,diffuseG,diffuseB);material.emissive.set(emissiveR,emissiveG,emissiveB);material.opacity=state.opacity;material.blendType=state.blendType;material.depthWrite=state.depthWrite;material.depthTest=state.depthTest;material.useLighting=state.useLighting;material.cull=state.cull;material.diffuseMap=state.diffuseMap;material.emissiveMap=state.emissiveMap;material.opacityMap=state.opacityMap;material.diffuseMapChannel=state.diffuseMapChannel;material.emissiveMapChannel=state.emissiveMapChannel;material.opacityMapChannel=state.opacityMapChannel;material.update();this.materialStates.set(material,state);inputs.state=state;}const note=changed?this.singleDrawNotes.get(entity):undefined;if(note)syncSingleDrawNote(note,this.assetMaterials.get(entity));}
  acquireMarkerEntity(index){if(this.markerPoolMode!=="ready"){this.destroyMarkerPool();this.markerPoolMode="ready";}while(this.markerPool.length<=index){const resource=this.gameplayAssetLoader.resourceFor("athlete-marker/sphere-v1");if(!resource?.instantiateRenderEntity)return null;const entity=resource.instantiateRenderEntity({castShadows:false,receiveShadows:false});this.cloneAssetMaterials(entity);this.gameplayRoot.addChild(entity);this.markerPool.push(entity);}return this.markerPool[index];}
  acquireFallbackMarker(index){if(this.markerPoolMode!=="fallback"){this.destroyMarkerPool();this.markerPoolMode="fallback";}while(this.markerPool.length<=index)this.markerPool.push(this.makeEntity(`fallback-marker-${this.markerPool.length}`,"sphere"));return this.markerPool[index];}
  worldScaleForCssPx(sizeCssPx,position,sourceWorldSize=1){const view=this.cameraInWorldRoot(),cameraPosition=view?.position,forward=view?.forward,distance=cameraPosition&&forward?Math.max(.1,(position.x-cameraPosition.x)*forward.x+(position.y-cameraPosition.y)*forward.y+(position.z-cameraPosition.z)*forward.z):5,cssHeight=Math.max(1,this.heightCssPx||((this.canvas?.height??390)/Math.max(.1,this.devicePixelRatio))),pixelsPerUnit=cssHeight/(2*Math.tan((this.cameraEntity?.camera?.fov??48)*Math.PI/360)*distance);return clamp(sizeCssPx/(pixelsPerUnit*Math.max(.001,sourceWorldSize)),.25,6);}
  acquireFeedbackEntity(index,object,trackY=gameplayWorldGrid.floorY-.08){while(this.feedbackPool.length<=index)this.feedbackPool.push(this.createFeedbackGlyph());const entry=this.feedbackPool[index],feedback=object.feedback;if(!feedback)return null;this.applyFeedbackLayer(entry.quad);entry.root.enabled=true;entry.root.name=object.id;const view=this.cameraInWorldRoot(),cameraForward=view?.forward,position={x:object.position.x+feedback.offsetX,y:object.position.y+feedback.offsetY,z:object.position.z};entry.root.setLocalPosition(position.x-(cameraForward?.x??0)*feedback.depthBias,position.y-(cameraForward?.y??0)*feedback.depthBias,position.z-(cameraForward?.z??-1)*feedback.depthBias);if(view)entry.root.setLocalRotation(view.rotation);const height=this.worldScaleForCssPx(feedback.apparentHeightCssPx*this.tuning.markerScaleFactor,position)*feedback.scale;const material=this.entityMaterials.get(entry.quad),texture=this.feedbackTextureFor(feedback.text);entry.quad.setLocalScale(height*texture.width/texture.height,1,height);
    // Keep the real hit root fixed; only lift an intersecting billboard's geometry above the track.
    // Camera tilt/roll makes both its width and height contribute to the lowest corner.
    const rotation=entry.root.getLocalRotation(),right=rotation.transformVector(new pc.Vec3(1,0,0)),up=rotation.transformVector(new pc.Vec3(0,1,0)),halfExtentY=(Math.abs(right.y)*height*texture.width/texture.height+Math.abs(up.y)*height)/2;
    const lift=Math.max(0,trackY+.006-(entry.root.getLocalPosition().y-halfExtentY));
    entry.quad.setLocalPosition(new pc.Quat().copy(rotation).invert().transformVector(new pc.Vec3(0,lift,0)));
    if(material){
      material.setParameter("uAeroFever",feedback.text==="Miss"?FEVER_OFF:this.feverSignal);
      // Great has a white texture; other tiers already have colored faces.
      const face=feedback.text==='Great'?feedback.faceColor:null,applied=entry.applied;
      // cg4q6: a word that looks the same as last frame keeps its material, so the engine does not rebuild its settings.
      if(applied?.face!==face||applied.state.diffuseMap!==texture||applied.state.opacity!==feedback.alpha||!materialMatches(material,applied.state)){
      if(face)material.diffuse.fromString(face);else material.diffuse.set(1,1,1);
      material.emissive.copy(material.diffuse);material.diffuseMap=texture;material.emissiveMap=texture;material.opacityMap=texture;material.opacityMapChannel="a";material.opacity=feedback.alpha;material.blendType=pc.BLEND_NORMAL;material.depthTest=true;material.depthWrite=false;material.cull=pc.CULLFACE_NONE;material.update();
      const {diffuse,emissive}=material;entry.applied={face,state:{diffuseR:diffuse.r,diffuseG:diffuse.g,diffuseB:diffuse.b,emissiveR:emissive.r,emissiveG:emissive.g,emissiveB:emissive.b,opacity:material.opacity,blendType:material.blendType,depthWrite:material.depthWrite,depthTest:material.depthTest,useLighting:material.useLighting,cull:material.cull,diffuseMap:texture,emissiveMap:texture,opacityMap:texture,diffuseMapChannel:material.diffuseMapChannel,emissiveMapChannel:material.emissiveMapChannel,opacityMapChannel:material.opacityMapChannel}};
      }}entry.text=feedback.text;entry.apparentHeightPx=feedback.apparentHeightCssPx*feedback.scale;return entry.root;}
  createFeedbackGlyph(){const root=new pc.Entity(`feedback-${this.feedbackPool.length}`,this.app),quad=this.makeDetachedEntity("feedback-quad","plane");
    const material=this.entityMaterials.get(quad);
    if(material)installFever(material,FEVER_OFF,true);
    quad.setLocalEulerAngles(90,0,0);root.addChild(quad);root.enabled=false;this.gameplayRoot.addChild(root);return{root,quad,text:"",apparentHeightPx:0,applied:null};}
  feedbackTextureFor(text){
    const cached=this.feedbackTextures.get(text);
    if(cached)return cached;
    // Hosted Split HUD: rasterize once at prewarm, keeping the same quad bounds.
    const canvas=this.hosted?this.canvas?.ownerDocument?.createElement("canvas"):null;
    const scale=canvas?3:1,width=Math.max(96,text.length*18+4)*scale,height=32*scale;
    let pixels;
    if(canvas){
      canvas.width=width;canvas.height=height;
      const ctx=xrHudContext(canvas);
      if(!ctx)throw new Error("Feedback canvas unavailable");
      ctx.font='800 100px "Aqua Sans", sans-serif';
      ctx.textAlign="center";ctx.textBaseline="alphabetic";
      const metrics=ctx.measureText(text),y=(height+metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2;
      ctx.lineJoin="round";ctx.lineWidth=10;ctx.strokeStyle="#171a22";
      ctx.strokeText(text,width/2,y,width-18);
      ctx.fillStyle=text==="Great"?"#ffffff":text==="Good"?"#6ec6ff":text==="Almost"?"#facc15":"#e5484d";
      ctx.fillText(text,width/2,y,width-18);
      pixels=ctx.getImageData(0,0,width,height).data;
    }else pixels=feedbackGlyphPixels(text,width,height);
    const created=new pc.Texture(this.app.graphicsDevice,{name:`aero-feedback-${text.toLowerCase()}`,width,height,format:pc.PIXELFORMAT_RGBA8,
      mipmaps:!!canvas,minFilter:canvas?pc.FILTER_LINEAR_MIPMAP_LINEAR:pc.FILTER_NEAREST,magFilter:canvas?pc.FILTER_LINEAR:pc.FILTER_NEAREST,
      addressU:pc.ADDRESS_CLAMP_TO_EDGE,addressV:pc.ADDRESS_CLAMP_TO_EDGE});
    created.lock().set(pixels);created.unlock();this.feedbackTextures.set(text,created);return created;
  }
  clearSceneObjects(){this.setFever(false);this.feedbackTextFrame=[];this.transitionSign?.hide();for(const entity of this.pool)entity.enabled=false;for(const batch of this.guidanceBatches.values())batch.entity.enabled=false;for(const entries of this.assetPools.values())for(const entity of entries)entity.enabled=false;for(const entries of this.aftermathAssetPools.values())for(const entity of entries)entity.enabled=false;for(const entity of this.colliderOverlayPrimitivePool??[])entity.enabled=false;for(const entity of this.flowColliderCapsulePool??[])entity.enabled=false;for(const entity of this.boxingColliderWirePool??[])entity.enabled=false;for(const entity of this.boxingColliderCylinderPool??[])entity.enabled=false;for(const entity of this.wristBombColliderPool??[])entity.enabled=false;for(const entity of this.colliderOverlayConePool??[])entity.enabled=false;for(const entry of this.feedbackPool)entry.root.enabled=false;this.disableBombExplosions();this.activeCount=0;this.sceneDiagnostics=emptySceneDiagnostics(this.bombExplosionPool.length);}
  destroyPrimitiveEntity(entity){const material=this.entityMaterials.get(entity);if(material&&this.ownedMaterials.delete(material))material.destroy();entity.destroy();}
  destroyMarkerPool(){for(const entity of this.markerPool){const records=this.assetMaterials.get(entity)??[];for(const record of records)if(record.materialOwned)record.material.destroy();if(records.length)entity.destroy();else this.destroyPrimitiveEntity(entity);}this.markerPool=[];this.markerPoolMode="none";}
  destroyEquipmentPools(){for(const entries of this.equipmentPools.values())for(const entity of entries.slice(1)){for(const record of this.assetMaterials.get(entity)??[])if(record.materialOwned)record.material.destroy();const material=this.entityMaterials.get(entity);if(material&&this.ownedMaterials.delete(material))material.destroy();}for(const root of this.equipmentPoseRoots.values())root.destroy();this.equipmentPools.clear();this.equipmentPoseRoots.clear();this.equipmentGlbEntities.clear();this.equipmentPrimitiveChildren.clear();resetEquipmentSwapState(this.equipmentSwap);}
  destroyInstantiatedPools(){this.gameplayPoolPrewarmTask=null;this.gameplayPoolPrewarmError=null;this.gameplayPoolPrewarmGeneration=-1;this.feedbackTextFrame=[];for(const entries of this.assetPools.values())for(const entity of entries){for(const record of this.assetMaterials.get(entity)??[])if(record.materialOwned)record.material.destroy();this.singleDrawNotes.get(entity)?.material.destroy();entity.destroy();}this.assetPools.clear();this.singleDrawMeshes.clear();for(const entries of this.aftermathAssetPools.values())for(const entity of entries){for(const record of this.assetMaterials.get(entity)??[])if(record.materialOwned)record.material.destroy();entity.destroy();}this.aftermathAssetPools.clear();this.destroyEquipmentPools();this.destroyMarkerPool();for(const entry of this.feedbackPool){this.destroyPrimitiveEntity(entry.quad);entry.root.destroy();}this.feedbackPool=[];for(const texture of this.feedbackTextures.values())texture.destroy();this.feedbackTextures.clear();this.assetPoolGeneration=-1;this.flowSliceWarmupGeneration=-1;this.flowSliceWarmupFailedGeneration=-1;for(const variant of this.sliceVariantMaterials.values())if(this.ownedMaterials.delete(variant))variant.destroy();this.sliceVariantMaterials.clear();this.materialStates=new WeakMap();this.destroyColliderOverlayPools();}
  /** 0.0.53 W2: destroy the collider-overlay entity pools (primitives + cone meshes). Cone meshes are owned and destroyed alongside their materials. */
  destroyColliderOverlayPools(){
    for(const entity of this.colliderOverlayPrimitivePool??[]){const material=this.entityMaterials.get(entity);if(material&&this.ownedMaterials.delete(material))material.destroy();entity.destroy();}
    this.colliderOverlayPrimitivePool=[];
    for(const entity of this.flowColliderCapsulePool??[]){for(const instance of entity.render?.meshInstances??[]){if(instance.mesh&&this.ownedMaterials.delete(instance.mesh))instance.mesh.destroy();if(instance.material&&this.ownedMaterials.delete(instance.material))instance.material.destroy();}entity.destroy();}
    this.flowColliderCapsulePool=[];
    for(const entity of this.boxingColliderWirePool??[]){const instance=entity.render?.meshInstances?.[0];if(instance?.mesh&&this.ownedMaterials.delete(instance.mesh))instance.mesh.destroy();const material=this.entityMaterials.get(entity);if(material&&this.ownedMaterials.delete(material))material.destroy();entity.destroy();}
    this.boxingColliderWirePool=[];
    for(const entity of this.boxingColliderCylinderPool??[]){const instance=entity.render?.meshInstances?.[0];if(instance?.mesh&&this.ownedMaterials.delete(instance.mesh))instance.mesh.destroy();const material=this.entityMaterials.get(entity);if(material&&this.ownedMaterials.delete(material))material.destroy();entity.destroy();}
    this.boxingColliderCylinderPool=[];
    for(const entity of this.wristBombColliderPool??[])this.destroyPrimitiveEntity(entity);
    this.wristBombColliderPool=[];
    for(const entity of this.colliderOverlayConePool??[]){const meshInstance=entity.render?.meshInstances?.[0];if(meshInstance?.mesh&&this.ownedMaterials.delete(meshInstance.mesh))meshInstance.mesh.destroy();const material=this.entityMaterials.get(entity);if(material&&this.ownedMaterials.delete(material))material.destroy();entity.destroy();}
    this.colliderOverlayConePool=[];
    if(this.colliderOverlayConeGeometry)this.colliderOverlayConeGeometry.clear();
  }
  /** The camera in world-root space (the world when not hosted). @returns {{position:import("playcanvas").Vec3,forward:import("playcanvas").Vec3,rotation:import("playcanvas").Quat}|null} */
  cameraInWorldRoot(){const camera=this.cameraEntity;if(!camera)return null;const root=this.gameplayLaneRoot??this.worldRoot;if(!root||root===this.app?.root)return{position:camera.getPosition(),forward:camera.forward,rotation:camera.getRotation()};const inverse=new pc.Mat4().copy(root.getWorldTransform()).invert();return{position:inverse.transformPoint(camera.getPosition(),new pc.Vec3()),forward:inverse.transformVector(camera.forward,new pc.Vec3()).normalize(),rotation:new pc.Quat().copy(root.getRotation()).invert().mul(camera.getRotation())};}
  makeDetachedEntity(name,type){const entity=new pc.Entity(name,this.app);const material=this.makeMaterial();entity.addComponent("render",{type,material});this.entityMaterials.set(entity,material);return entity;}
  makeEntity(name,type){const entity=this.makeDetachedEntity(name,type);this.gameplayRoot.addChild(entity);return entity;}
  makeMaterial(){const material=stabilizeShaderVariants(new pc.StandardMaterial());material.useLighting=false;material.emissive=new pc.Color(1,1,1);material.diffuse=new pc.Color(1,1,1);material.opacity=1;material.blendType=pc.BLEND_NORMAL;material.depthTest=true;material.depthWrite=false;material.cull=pc.CULLFACE_NONE;material.update();this.ownedMaterials.add(material);return material;}
  updateMaterial(entity,colorToken,alpha,iconId,spent,depthWrite=false){const mappedMaterial=this.entityMaterials.get(entity);if(!mappedMaterial)return;const material=renderComponentsOf(entity)[0]?.meshInstances?.[0]?.material??mappedMaterial;if(material!==mappedMaterial){if(this.ownedMaterials.delete(mappedMaterial))mappedMaterial.destroy();this.entityMaterials.set(entity,material);}const applied=this.appliedMaterialInputs.get(material);if(applied?.state&&applied.colorToken===colorToken&&applied.alpha===alpha&&applied.iconId===iconId&&applied.spent===spent&&applied.depthWrite===depthWrite&&this.materialStates.get(material)===applied.state&&materialMatches(material,applied.state))return;const rgba=colorTokenToRgba(colorToken,[0.85,0.95,1,1]),emissiveFactor=spent?.42:1,state={kind:"primitive",iconId,diffuseR:rgba[0],diffuseG:rgba[1],diffuseB:rgba[2],emissiveR:rgba[0]*emissiveFactor,emissiveG:rgba[1]*emissiveFactor,emissiveB:rgba[2]*emissiveFactor,opacity:alpha*rgba[3],blendType:pc.BLEND_NORMAL,depthTest:true,depthWrite,useLighting:false,cull:pc.CULLFACE_NONE,diffuseMap:null,emissiveMap:null,opacityMap:null,diffuseMapChannel:material.diffuseMapChannel,emissiveMapChannel:material.emissiveMapChannel,opacityMapChannel:material.opacityMapChannel};const previous=this.materialStates.get(material),inputs={state:previous,colorToken,alpha,iconId,spent,depthWrite};this.appliedMaterialInputs.set(material,inputs);if(materialStateIsUnchanged(material,previous,state))return;material.diffuse.set(state.diffuseR,state.diffuseG,state.diffuseB);material.emissive.set(state.emissiveR,state.emissiveG,state.emissiveB);material.opacity=state.opacity;material.blendType=state.blendType;material.depthTest=state.depthTest;material.depthWrite=state.depthWrite;material.useLighting=state.useLighting;material.cull=state.cull;material.diffuseMap=state.diffuseMap;material.emissiveMap=state.emissiveMap;material.opacityMap=state.opacityMap;material.update();this.materialStates.set(material,state);inputs.state=state;}
  /** Hand colour: the gameplay theme's note colour, else setTheme's. @param {string} role */
  effectiveHandColor(role){const theme=this.effectiveThemeTokens();return role==="left"?theme.leftHandColor:theme.rightHandColor;}
  /** @param {string} role */
  roleColor(role){const theme=this.effectiveThemeTokens();return role==="left"?theme.leftHandColor:role==="right"?theme.rightHandColor:role==="guard"?theme.guardColor:role==="obstacle"?theme.obstacleColor:role==="safe"?"#56d6c9":theme.receptorColor;}
  addOverlayDisc(name,x,y,z,scale,color){const entity=this.makeEntity(name,"sphere");entity.setLocalPosition(x,y,z);entity.setLocalScale(scale,scale,scale);this.updateMaterial(entity,color,1,null,false,false);this.overlayEntities.push(entity);}
  addOverlayLine(a,b,surface,color){const ap=gridPositionForNormalized(a.x/surface.viewportWidth,a.y/surface.viewportHeight,0.43),bp=gridPositionForNormalized(b.x/surface.viewportWidth,b.y/surface.viewportHeight,0.43),ax=ap.x,ay=ap.y,bx=bp.x,by=bp.y,dx=bx-ax,dy=by-ay,length=Math.hypot(dx,dy);const entity=this.makeEntity("landmark-line","box");entity.setLocalPosition((ax+bx)/2,(ay+by)/2,0.43);entity.setLocalScale(0.025,length,0.02);entity.setLocalEulerAngles(0,0,-Math.atan2(dx,dy)*180/Math.PI);this.updateMaterial(entity,color,0.9,null,false,false);this.overlayEntities.push(entity);}
  /** @param {boolean} [markers] @param {boolean} [equipment] False keeps those pools enabled because the caller restages them now. */
  clearOverlayEntities(markers=true,equipment=true){for(const entity of this.overlayEntities)this.destroyPrimitiveEntity(entity);if(this.overlayEntities.length)this.overlayEntities=[];if(markers)for(const entity of this.markerPool)entity.enabled=false;if(equipment){for(const entries of this.equipmentPools.values())for(const entity of entries)entity.enabled=false;this.setSaberClashInactive();}this.cursorDiagnostics=Object.freeze({instanceCount:0,assetId:"athlete-marker/sphere-v1",roles:Object.freeze([]),depthTest:true,depthWrite:true});this.equipmentDiagnostics=Object.freeze({instanceCount:0,roles:Object.freeze([]),modes:Object.freeze([]),depthTest:true,depthWrite:false,assetMode:"none"});}
  manualTick(){if(!this.app)return;this.syncEnvironmentAnchor();if(this.atlasRestorePending&&this.iconAtlasData){this.createAtlasTexture();this.atlasRestorePending=false;}if(this.xr?.presenting||this.hosted){this.app.renderNextFrame=true;projectionReadyRenderers.add(this);return;}const now=globalThis.performance?.now?.()??Date.now();if(!this.appStarted){this.app.renderNextFrame=true;this.app.tick(now);this.app.start();this.appStarted=true;this.app.renderNextFrame=true;this.app.tick(now);}this.app.renderNextFrame=true;this.app.tick(now);projectionReadyRenderers.add(this);}
  applyClearColor(){if(this.hosted)return;if(this.xr?.presenting&&this.xr.effectiveMode==="ar"){this.cameraEntity.camera.clearColor=new pc.Color(0,0,0,0);return;}const rgba=colorTokenToRgba(this.background.colors[0],[0,0,0,0]),alpha=this.xr?.presenting?1:this.background.kind==="solid"?rgba[3]:0,camera=this.cameraEntity.camera,current=camera.clearColor;if(!current||current.r!==rgba[0]||current.g!==rgba[1]||current.b!==rgba[2]||current.a!==alpha)camera.clearColor=new pc.Color(rgba[0],rgba[1],rgba[2],alpha);}
  getCapabilities(){const degradations=[];if(!this.app)degradations.push("playcanvas_unavailable");const assets=this.describeGameplayAssets();if(assets.state==="fallback")degradations.push(`gameplay_assets_fallback:${assets.fallbackReason??"unknown"}`);if(assets.state==="error")degradations.push("gameplay_assets_error");return Object.freeze({serviceId:aeroPlayCanvasRendererServiceId,playcanvas:Boolean(this.app),engineVersion:"2.21.4",exactContainerResize:true,dprAware:true,contextLossRecovery:true,alphaMaskIcons:Boolean(this.iconTexture),canonicalGameplayAssets:assets.state==="ready",manualRendering:true,secondAnimationFrame:false,liveTuning:true,maxDevicePixelRatio:this.tuning.dprCap,degradations:Object.freeze(degradations)});}
  /** Scene diagnostics of the latest staged frame, built on first read (aerobeat-web-assembly-cg4q6). */
  /** @returns {SceneDiagnostics} */
  get sceneDiagnostics(){return this.readSceneDiagnostics();}
  /** @param {SceneDiagnostics} value */
  set sceneDiagnostics(value){this.readSceneDiagnostics=()=>value;}
  describe(){const activeIntentCount=new Set([...this.debugKeyboardIntents,...this.debugDomIntents]).size,readSceneDiagnostics=this.readSceneDiagnostics,snapshot={serviceId:aeroPlayCanvasRendererServiceId,state:this.state,supported:Boolean(this.app),attached:Boolean(this.canvas&&this.app),contextLost:this.contextLost,destroyed:this.destroyed,frameCount:this.frameCount,drawCount:this.drawCount,contextRestoreCount:this.contextRestoreCount,feedbackTextVisible:this.feedbackTextVisible,viewportWidth:this.canvas?.width??0,viewportHeight:this.canvas?.height??0,widthCssPx:this.widthCssPx,heightCssPx:this.heightCssPx,devicePixelRatio:this.devicePixelRatio,renderScale:this.renderScale,themeId:this.themeId,themeVersion:this.themeVersion,themeHash:this.themeHash,gameplayTheme:this.gameplayTheme,tuningId:this.tuning.id,tuningVersion:this.tuning.version,tuningHash:this.tuning.hash,tuningRequiresRegeneration:false,visualProfile:this.visualProfile,visualProfileIdentity:this.visualProfile.identity,visualProfileSettings:this.visualProfile.settings,visualScalesId:[this.tuning.noteScaleFactor,this.tuning.obstacleScaleFactor,this.tuning.bombScaleFactor,this.tuning.markerScaleFactor].map((v)=>String(v)).join("|"),experimental:true,gameplayAssets:this.describeGameplayAssets(),environment:this.environmentOwner.describe(),cursors:this.cursorDiagnostics,equipment:Object.freeze({...this.equipmentDiagnostics,swap:describeEquipmentSwap(this.equipmentSwap),saberClash:Object.freeze({active:this.saberClash.active,x:this.saberClash.x,y:this.saberClash.y,z:this.saberClash.z})}),iconAtlasReady:Boolean(this.iconTexture),iconAtlasError:this.iconAtlasError,errorMessage:this.errorMessage,debugCameraEnabled:this.debugEnabled,debugListenerCount:this.debugListeners.length,debugCaptureMode:this.debugCaptureMode,debugCameraSpeedMode:this.debugGuiSpeedMode,debugCameraBoostActive:this.debugShiftActive||this.debugGuiSpeedMode==="boost",debugActiveIntentCount:activeIntentCount,pointerLockActive:Boolean(this.canvas&&typeof document!=="undefined"&&document.pointerLockElement===this.canvas),pooledEntityCount:this.pool.length,activeEntityCount:this.activeCount,engine:"playcanvas",engineVersion:"2.21.4",manualRendering:!this.xr?.presenting,hosted:Object.freeze({active:Boolean(this.hosted&&!this.hosted.parked),parked:Boolean(this.hosted?.parked),flat:Boolean(this.hosted?.flat),worldBuilds:this.hostedWorldBuilds,worldReuses:this.hostedWorldReuses}),applicationsCreated:this.applicationsCreated,xr:Object.freeze({presenting:Boolean(this.xr?.presenting),requestedMode:this.xr?.requestedMode??null,effectiveMode:this.xr?.presenting?this.xr.effectiveMode??null:null,environmentBlendMode:this.xr?.presenting?this.xr.environmentBlendMode??null:null,cameraClearAlpha:this.cameraEntity?.camera?.clearColor?.a??null,space:this.xr?.space??null,floor:this.xrFloor,trackJoin:this.currentXrTrackJoin(),hud:Object.freeze({visible:Boolean(this.xr?.presenting&&this.xrHud?.entity.enabled),lines:Object.freeze([...(this.xrHudRequest?.lines??[])])}),devPanel:Object.freeze({visible:Boolean(this.xr?.presenting&&this.xrDevPanel?.entity.enabled),lines:Object.freeze([...(this.xrDevPanelRequest?.lines??[])])})})};Object.defineProperty(snapshot,"sceneVisuals",sceneVisualsProperty);sceneVisualsReaders.set(snapshot,readSceneDiagnostics);return Object.freeze(/** @type {typeof snapshot&{readonly sceneVisuals:SceneDiagnostics}} */(snapshot));}
  destroy(){if(this.destroyed)return this.describe();this.destroyed=true;this.detach();for(const close of [...this.closingApps])close();this.iconEntries.clear();this.iconAtlasData=null;this.state="destroyed";return this.describe();}
  fail(error){this.state="error";this.errorMessage=error instanceof Error?error.message:"Renderer operation failed";}
}
export function createAeroPlayCanvasRenderer(options){return new AeroPlayCanvasRenderer(options);}
/** Hosted mode (m5ix.18): a menu camera's clip range (e.g. 0.05-600 m, Quest 2 depth buffer) leaves too little depth
 * precision for the track's opaque cyan lane edges, which share the glass top plane (y = 0), so the blended glass
 * flickered over and under them (z-fighting on the lanes). The edges stop writing depth: the glass, drawn after them,
 * always covers them, as it does in flat rendering. A polygon offset alone did not settle every pixel. Flat
 * rendering keeps the authored materials. @param {ReadonlyArray<{name:string,depthWrite:boolean,meshInstance:import("playcanvas").MeshInstance}>} records */
function applyHostedTrackDepthOrder(records){for(const record of records)if(/cyan_edge/u.test(record.name)){record.depthWrite=false;record.meshInstance.material.depthWrite=false;record.meshInstance.material.update();}}
/* t4ia3: PlayCanvas StandardMaterial colour getters mark the shader dirty on every read, which cleared every material's shader variants each frame; this read-only check uses the backing fields. */
function materialStateIsUnchanged(material,previous,state){if(!previous)return false;let count=0;for(const key in state){if(!Object.is(previous[key],state[key]))return false;count+=1;}for(const key in previous)count-=1;if(count!==0)return false;return materialMatches(material,state);}
/** Whether the live material still holds an applied state. StandardMaterial's generated getters build the field name on
 * every read, so the backing fields are read directly (plain objects without them use the public names). */
function materialMatches(material,state){const raw=material._diffuse!==undefined,diffuse=raw?material._diffuse:material.diffuse,emissive=raw?material._emissive:material.emissive;return Object.is(diffuse.r,state.diffuseR)&&Object.is(diffuse.g,state.diffuseG)&&Object.is(diffuse.b,state.diffuseB)&&Object.is(emissive.r,state.emissiveR)&&Object.is(emissive.g,state.emissiveG)&&Object.is(emissive.b,state.emissiveB)&&Object.is(raw?material._opacity:material.opacity,state.opacity)&&Object.is(material.blendType,state.blendType)&&Object.is(material.depthWrite,state.depthWrite)&&Object.is(material.depthTest,state.depthTest)&&Object.is(raw?material._useLighting:material.useLighting,state.useLighting)&&Object.is(material.cull,state.cull)&&Object.is(raw?material._diffuseMap:material.diffuseMap,state.diffuseMap)&&Object.is(raw?material._emissiveMap:material.emissiveMap,state.emissiveMap)&&Object.is(raw?material._opacityMap:material.opacityMap,state.opacityMap)&&Object.is(raw?material._diffuseMapChannel:material.diffuseMapChannel,state.diffuseMapChannel)&&Object.is(raw?material._emissiveMapChannel:material.emissiveMapChannel,state.emissiveMapChannel)&&Object.is(raw?material._opacityMapChannel:material.opacityMapChannel,state.opacityMapChannel);}
/** @param {number} [bombExplosionPoolSize] */
function emptySceneDiagnostics(bombExplosionPoolSize=0){return Object.freeze({sourceMode:"unavailable",assetRelease:null,assetGeneration:0,assetInstanceCounts:Object.freeze({}),fallbackInstanceCount:0,guidance:Object.freeze({mode:"off",visibleBandCount:0,culledBandCount:0}),guardPairs:Object.freeze([]),removals:Object.freeze([]),feedback:Object.freeze([]),renderOrder:Object.freeze([]),bombExplosions:Object.freeze({active:/** @type {number} */(0),poolSize:bombExplosionPoolSize})});}
/** One shared accessor: a getter written inside describe()'s literal makes V8 build a slow dictionary object per call.
 * @typedef {Readonly<Record<string,unknown>>} SceneDiagnostics
 * @type {WeakMap<object,()=>SceneDiagnostics>} */
const sceneVisualsReaders=new WeakMap();
const sceneVisualsProperty=Object.freeze({enumerable:true,get(){return sceneVisualsReaders.get(this)?.();}});
/** Every render call returns describe(), so build only when sceneVisuals is read. The inputs are this frame's own
 * values (frozen model objects, a per-frame count map), so a late read returns what an immediate one would.
 * @param {Parameters<typeof buildSceneDiagnostics>} input
 * @returns {() => SceneDiagnostics} */
function deferSceneDiagnostics(...input){let value=/** @type {SceneDiagnostics|null} */(null);const args=/** @type {unknown[]} */(input);return()=>{if(!value){value=buildSceneDiagnostics(.../** @type {Parameters<typeof buildSceneDiagnostics>} */(args));args.length=0;}return value;};}
function buildSceneDiagnostics(objects,guidance,mode,loader,renderedCounts,fallbackCount,bombExplosionCount=0,bombExplosionPoolSize=0){const guards=new Map();for(const object of objects)if(object.guardPairKey){const pair=guards.get(object.guardPairKey)??[];pair.push(object);guards.set(object.guardPairKey,pair);}const guardPairs=[...guards.entries()].slice(0,8).map(([targetId,pair])=>{const [left,right]=pair.sort((a,b)=>a.position.x-b.position.x);const same=Boolean(left&&right&&left.assetId===right.assetId&&left.scale.x===right.scale.x&&left.scale.y===right.scale.y&&left.scale.z===right.scale.z&&left.rotationZRad===right.rotationZRad&&left.position.y===right.position.y&&left.position.z===right.position.z&&left.position.x!==right.position.x);return Object.freeze({instanceCount:pair.length,assetId:left?.assetId??null,sameSourceAsset:same,sameMaterial:same,sameScale:same,sameOrientation:same,sameY:same,sameZ:same,xOnlyPlacementDifference:same});});const removals=[...new Map(objects.filter((entry)=>entry.removal&&entry.targetId).map((entry)=>[entry.targetId,entry])).values()].slice(0,8).map((entry)=>Object.freeze({elapsedMs:entry.removal.elapsedMs,durationMs:entry.removal.durationMs,progress:entry.removal.progress}));const feedback=objects.filter((entry)=>entry.feedback).slice(0,4).map((entry)=>Object.freeze({holdMs:entry.feedback.holdMs,fadeMs:entry.feedback.fadeMs,totalMs:entry.feedback.totalMs,elapsedMs:entry.feedback.elapsedMs,alpha:entry.feedback.alpha,depthBias:entry.feedback.depthBias,apparentHeightCssPx:entry.feedback.apparentHeightCssPx,offsetX:entry.feedback.offsetX,offsetY:entry.feedback.offsetY,scale:entry.feedback.scale,animation:entry.feedback.animation,depthTest:true,depthWrite:false}));return Object.freeze({sourceMode:mode,assetRelease:loader.release,assetGeneration:loader.generation,assetInstanceCounts:Object.freeze(Object.fromEntries([...renderedCounts.entries()].sort(([a],[b])=>a.localeCompare(b)))),fallbackInstanceCount:fallbackCount,guidance:Object.freeze({mode:guidance.mode,visibleBandCount:guidance.visibleBandCount,culledBandCount:guidance.culledBandCount}),guardPairs:Object.freeze(guardPairs),removals:Object.freeze(removals),feedback:Object.freeze(feedback),renderOrder:Object.freeze([...new Set(objects.map((entry)=>entry.renderOrder))]),bombExplosions:Object.freeze({active:bombExplosionCount,poolSize:bombExplosionPoolSize})});}
const GLYPHS=Object.freeze({A:["01110","10001","11111","10001","10001"],l:["10000","10000","10000","10000","01110"],m:["00000","11010","10101","10101","10101"],G:["01110","10000","10111","10001","01110"],r:["00000","10110","11001","10000","10000"],e:["00000","01110","11111","10000","01110"],a:["00000","01110","00001","01111","01111"],t:["00100","11111","00100","00100","00011"],M:["10001","11011","10101","10001","10001"],i:["00100","00000","00100","00100","00100"],s:["00000","01111","10000","01110","11110"],o:["00000","01110","10001","10001","01110"],d:["00001","00001","01111","10001","01110"]});
function glyphPatterns(text){return [...text].map((letter)=>GLYPHS[letter]??["11111","10001","00110","00000","00100"]);}
function feedbackGlyphPixels(text,width,height){const pixels=new Uint8Array(width*height*4),patterns=glyphPatterns(text),scaleX=3,scaleY=4,total=patterns.length*6*scaleX-scaleX,startX=Math.floor((width-total)/2),startY=Math.floor((height-5*scaleY)/2),face=text==="Great"?[255,255,255,255]:text==="Good"?[110,198,255,255]:text==="Almost"?[250,204,21,255]:[229,72,77,255],separation=[23,26,34,255],cells=[];patterns.forEach((pattern,charIndex)=>pattern.forEach((row,rowIndex)=>[...row].forEach((on,columnIndex)=>{if(on==="1")cells.push({x:startX+(charIndex*6+columnIndex)*scaleX,y:startY+rowIndex*scaleY});})));const paint=(x,y,color)=>{if(x<0||x>=width||y<0||y>=height)return;const offset=(y*width+x)*4;pixels.set(color,offset);};for(const cell of cells)for(let y=-1;y<=scaleY;y+=1)for(let x=-1;x<=scaleX;x+=1)paint(cell.x+x,cell.y+y,separation);for(const cell of cells)for(let y=0;y<scaleY;y+=1)for(let x=0;x<scaleX;x+=1)paint(cell.x+x,cell.y+y,face);return pixels;}
function normalizeCameraDeflection(value){if(value===null||value===undefined)return Object.freeze({active:false,xDeflection:0,yDeflection:0});if(!plainData(value)||Reflect.ownKeys(value).length!==3||!Object.hasOwn(value,"active")||!Object.hasOwn(value,"xDeflection")||!Object.hasOwn(value,"yDeflection")||typeof value.active!=="boolean"||![value.xDeflection,value.yDeflection].every((entry)=>typeof entry==="number"&&Number.isFinite(entry)&&entry>=-1&&entry<=1))throw new TypeError("Camera deflection must be an exact sanitized private record");return Object.freeze({active:value.active,xDeflection:Object.is(value.xDeflection,-0)?0:value.xDeflection,yDeflection:Object.is(value.yDeflection,-0)?0:value.yDeflection});}
function applyAxialDeadzone(value,deadzone){const magnitude=Math.abs(value);return magnitude<=deadzone?0:Math.sign(value)*(magnitude-deadzone)/(1-deadzone);}
function moveToward(from,to,maxDelta){return from+clamp(to-from,-maxDelta,maxDelta);}
/** Local +X cylinder centerline ±axialScale/2 and unit-radius hemispheres. */
function createUnitFlowCapsuleMesh(device,axialScale){
  const mesh=new pc.Mesh(device);
  setFlowCapsuleMeshGeometry(mesh,axialScale);
  return mesh;
}
/** @param {pc.Mesh} mesh @param {number} axialScale */
function setFlowCapsuleMeshGeometry(mesh,axialScale){
  const positions=[],indices=[],segments=20,capSteps=8;
  // Rings progress from the rear pole through the cylinder and front pole.
  const rings=[];
  for(let step=0;step<=capSteps;step++){
    const theta=-Math.PI/2+step*Math.PI/(2*capSteps);
    rings.push({x:-axialScale/2+Math.sin(theta),r:Math.cos(theta)});
  }
  rings.push({x:axialScale/2,r:1});
  for(let step=1;step<=capSteps;step++){
    const theta=step*Math.PI/(2*capSteps);
    rings.push({x:axialScale/2+Math.sin(theta),r:Math.cos(theta)});
  }
  for(const ring of rings)for(let side=0;side<segments;side++){
    const angle=side*2*Math.PI/segments;
    positions.push(ring.x,ring.r*Math.cos(angle),ring.r*Math.sin(angle));
  }
  for(let ring=0;ring<rings.length-1;ring++)for(let side=0;side<segments;side++){
    const a=ring*segments+side,b=ring*segments+(side+1)%segments,c=a+segments,d=b+segments;
    indices.push(a,c,b,b,c,d);
  }
  mesh.setPositions(positions);mesh.setIndices(indices);mesh.update();
}
/** A fixed-size wireframe at the same capsule surface: longitude contours and
 * cap/cylinder rings (no inflated halo or screen-space offset). */
function createUnitFlowCapsuleEdgeMesh(device,axialScale){
  const mesh=new pc.Mesh(device);
  setFlowCapsuleEdgeGeometry(mesh,axialScale);
  return mesh;
}
/** @param {pc.Mesh} mesh @param {number} axialScale */
function setFlowCapsuleEdgeGeometry(mesh,axialScale){
  const positions=[],indices=[],segments=20,capSteps=8,rings=[];
  for(let step=0;step<=capSteps;step++){
    const theta=-Math.PI/2+step*Math.PI/(2*capSteps);
    rings.push({x:-axialScale/2+Math.sin(theta),r:Math.cos(theta)});
  }
  rings.push({x:axialScale/2,r:1});
  for(let step=1;step<=capSteps;step++){
    const theta=step*Math.PI/(2*capSteps);
    rings.push({x:axialScale/2+Math.sin(theta),r:Math.cos(theta)});
  }
  for(const ring of rings)for(let side=0;side<segments;side++){
    const angle=side*2*Math.PI/segments;
    positions.push(ring.x,ring.r*Math.cos(angle),ring.r*Math.sin(angle));
  }
  // Four longitudes show the cross-section through arbitrary rotations;
  // the two cap rims delimit scored rear/front reach, including a sphere.
  for(let ring=0;ring<rings.length;ring++)for(let side=0;side<segments;side++){
    const current=ring*segments+side;
    if(ring<rings.length-1&&side%5===0)indices.push(current,current+segments);
    if(ring===capSteps||ring===capSteps+1)
      indices.push(current,ring*segments+(side+1)%segments);
  }
  mesh.setPositions(positions);mesh.setIndices(indices);mesh.update(pc.PRIMITIVE_LINES);
}
/** Unit flat-ended cylinder along local +Z: radius .5, ends ±.5. */
function createUnitBoxingCylinderMesh(device){
  const mesh=new pc.Mesh(device),positions=[0,0,-.5,0,0,.5],indices=[],segments=24;
  for(const z of [-.5,.5])for(let side=0;side<segments;side++){
    const angle=side*2*Math.PI/segments;
    positions.push(.5*Math.cos(angle),.5*Math.sin(angle),z);
  }
  for(let side=0;side<segments;side++){
    const next=(side+1)%segments,back=2+side,backNext=2+next,front=2+segments+side,frontNext=2+segments+next;
    indices.push(0,backNext,back,1,front,frontNext,back,backNext,front,front,backNext,frontNext);
  }
  mesh.setPositions(positions);mesh.setIndices(indices);mesh.update();return mesh;
}
/** Cap polygons and four longitudinal edges on the identical unit cylinder surface. */
function createUnitBoxingCylinderEdgeMesh(device){
  const mesh=new pc.Mesh(device),positions=[],indices=[],segments=24;
  for(const z of [-.5,.5])for(let side=0;side<segments;side++){
    const angle=side*2*Math.PI/segments;
    positions.push(.5*Math.cos(angle),.5*Math.sin(angle),z);
  }
  for(let side=0;side<segments;side++){
    const next=(side+1)%segments;
    indices.push(side,next,segments+side,segments+next);
    if(side%6===0)indices.push(side,segments+side);
  }
  mesh.setPositions(positions);mesh.setIndices(indices);mesh.update(pc.PRIMITIVE_LINES);return mesh;
}
function gridPositionForNormalized(x,y,z=0){return{x:GRID_LEFT+clamp(x,0,1)*gameplayWorldGrid.columns*GRID_COLUMN_PITCH,y:GRID_TOP-clamp(y,0,1)*gameplayWorldGrid.rows*GRID_ROW_PITCH,z};}
function normalizeCursorGrid(value){if(!plainData(value)||![value.x,value.y,value.width,value.height].every(Number.isFinite)||value.width<=0||value.height<=0||value.x<0||value.y<0||value.x+value.width>1||value.y+value.height>1)throw new TypeError("Gameplay cursor grid is required");return value;}
/** Project the same exact resolved equipment anchors used by staging; missing roles remain null. */
export function projectEquipmentColliderAnchors(equipment,presentation){
  const anchors={left:null,right:null};
  if(!Array.isArray(equipment))return anchors;
  const mode=presentation==="flow"?"flow":"boxing";
  for(const candidate of equipment){
    const pose=adaptResolvedEquipmentRecord(candidate);
    if(!pose||pose.mode!==mode)continue;
    const hand=pose.role==="left_wrist"?"left":pose.role==="right_wrist"?"right":null;
    if(!hand||anchors[hand])continue;
    const point=judgeToPresentationPoint(pose.anchor);
    anchors[hand]={x:point.x,y:point.y,z:pose.anchor.z};
  }
  return anchors;
}
/**
 * 0.0.92 im3p: per-hand floor-plane direction for the saber blade shadow. Projects each flow
 * saber's pose-local +X axis (the blade direction, `saberGeometry`) onto the floor (X-Z) plane
 * using the pose's world orientation quaternion, then normalizes in the plane. Returns null for
 * a hand with no flow saber (boxing glove / absent) — the scene model falls back to +X for that
 * case (glove shadows are circular and ignore direction). Deterministic per frame.
 * @param {ReadonlyArray<unknown>|null} equipment @param {string} presentation @returns {Readonly<{left:Readonly<{x:number,z:number}>|null,right:Readonly<{x:number,z:number}>|null}>}
 */
function equipmentShadowDirectionsForFrame(equipment,presentation){
  const directions={left:null,right:null};
  if(!Array.isArray(equipment))return directions;
  if(presentation!=="flow")return directions;
  for(const candidate of equipment){
    const pose=adaptResolvedEquipmentRecord(candidate);
    if(!pose||pose.mode!=="flow")continue;
    const hand=pose.role==="left_wrist"?"left":pose.role==="right_wrist"?"right":null;
    if(!hand||directions[hand])continue;
    const o=pose.orientation;
    // Rotate local +X (1,0,0) by the orientation quaternion q=(x,y,z,w).
    // v' = q * v * q^-1, with v=(1,0,0). Standard formula:
    //   t = 2 * cross(q.xyz, v) = 2*(y*0 - z*0, z*1 - x*0, x*0 - y*1) = 2*(0, z, -y)
    //   v' = v + w*t + cross(q.xyz, t)
    const tX=0,tY=2*o.z,tZ=-2*o.y;
    const vX=1+o.w*tX+(o.y*tZ-o.z*tY);
    const vY=o.w*tY+(o.z*tX-o.x*tZ);
    const vZ=o.w*tZ+(o.x*tY-o.y*tX);
    const length=Math.hypot(vX,vZ);
    directions[hand]=length<1e-6?{x:1,z:0}:{x:vX/length,z:vZ/length};
  }
  return directions;
}
function adaptResolvedEquipmentRecord(value){return isResolvedEquipmentPose(value)?value:null;}
function plainData(value){return value!==null&&typeof value==="object"&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype&&Object.values(Object.getOwnPropertyDescriptors(value)).every((entry)=>"value"in entry);}
/** Scale the flat world about the camera, so notes keep their place on screen at any scale.
 * @param {import("playcanvas").Entity} root @param {{scale:number,anchor:{x:number,y:number,z:number}}} flat */
function placeHostedFlat(root,{scale,anchor}){root.setLocalPosition(-anchor.x*scale,-anchor.y*scale,-anchor.z*scale);root.setLocalEulerAngles(0,0,0);root.setLocalScale(scale,scale,scale);}
/** The internal scene-model frame field for a VR track join, or undefined. @param {ReturnType<typeof xrTrackJoinGeometry>} join */
function xrTrackJoinFrame(join,pitch=1){
  // The host reports the displayed width. Scene layout needs canonical units before its X projection.
  return join?Object.freeze({nearZ:join.nearZ,edgeZ:join.edgeZ,floorTopY:join.floorTopY,trackY:join.trackY,joinWidth:join.joinWidthWU/pitch,depthWU:join.depthWU}):undefined;}
function finiteNonNegative(value){return Number.isFinite(value)?Math.max(0,value):0;}
function clamp(value,min,max){return Math.max(min,Math.min(max,value));}
function normalizeRadians(value){const full=Math.PI*2;return((value+Math.PI)%full+full)%full-Math.PI;}
/** 0.0.61 L-F3: brighten an equipment color token for the saber beam core (toward white, bounded alpha-irrelevant). */
function lightenEquipmentColor(token){const rgba=colorTokenToRgba(token,[0.85,0.95,1,1]);return rgbaToHex([rgba[0]+(1-rgba[0])*0.5,rgba[1]+(1-rgba[1])*0.5,rgba[2]+(1-rgba[2])*0.5,1]);}
function rgbaToHex(color){return`#${color.slice(0,3).map((entry)=>Math.round(clamp(entry,0,1)*255).toString(16).padStart(2,"0")).join("")}`;}
/** 0.0.53 W2: cheap stable signature for one tolerance-cone fan geometry (only rebuilt when it changes). */
function coneGeometrySignature(visual){return`${visual.directionX.toFixed(6)},${visual.directionY.toFixed(6)},${visual.toleranceDegrees},${visual.radius},${visual.vertexCount},${visual.positions[0].toFixed(5)},${visual.positions[1].toFixed(5)}`;}
