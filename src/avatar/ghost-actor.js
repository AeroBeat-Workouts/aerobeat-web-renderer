// @ts-check
import * as pc from "playcanvas";
import { solveGhostArm, solveGhostLeg } from "./ghost-pose.js";
import { stepGhostSpring } from "./ghost-spring.js";
import { GhostBodyRender } from "./ghost-body-render.js";
import { importGhostBodyGlb } from "./ghost-body-import.js";
import { importGhostLayeredBody } from "./ghost-layered-body.js";
import { standardSkinPalette } from './ghost-standard-skin.js';
import { retargetStandardRig } from './ghost-retarget.js';
import { ghostBodySurface, generateGhostBodySurface, normalizeGhostBodyProfile } from "./ghost-body.js";
import { judgeToPresentationPoint } from "@aerobeat/web-contracts/equipment-contracts";
import { isResolvedEquipmentPose, isNormalizedEquipmentQuaternion } from "@aerobeat/web-contracts/equipment-pose-contracts";

/** @typedef {Readonly<{mode:'flow'|'boxing',head:Readonly<{x:number,y:number,z:number,orientation?:Readonly<{x:number,y:number,z:number,w:number}>}>,equipmentPoses:ReadonlyArray<import('@aerobeat/web-contracts/equipment-pose-contracts').AeroResolvedEquipmentPose>,opacity:number,rig?:Readonly<{eyeHeight:number,shoulderWidth:number,armLength:number}>,stance?:'orthodox'|'southpaw'}>} GhostFrame */
// Presentation-only companion placement, independent of recording/calibration and all judge geometry.
// Retain the reviewed placement; real-size flat/XR fit is checked by assembly.
const presentationOffset=Object.freeze({x:-3.3,y:-.3,z:-4.5});
const presentationScale=1;

/** Coherent cosmetic leg frames: preserve centers/scales/endpoints and the foot pose.
 * Use after posing all three parts; also used by the private matched-pose fixture.
 * @param {pc.Entity} thigh @param {pc.Entity} shin @param {pc.Entity} foot */
export function alignGhostLegFrames(thigh,shin,foot){
  const upper=thigh.getLocalRotation().transformVector(pc.Vec3.UP),lower=shin.getLocalRotation().transformVector(pc.Vec3.UP);
  const footRotation=foot.getLocalRotation().clone(),down=footRotation.transformVector(pc.Vec3.DOWN);
  const lowerRotation=new pc.Quat().setFromDirections(down,lower).mul(footRotation).mul(new pc.Quat(0,0,1,0));
  shin.setLocalRotation(lowerRotation);
  thigh.setLocalRotation(new pc.Quat().setFromDirections(lower,upper).mul(lowerRotation));
}

const clampLean=(v)=>Math.max(-.22,Math.min(.22,v));
/** @param {unknown} value @param {string[]} keys */
function exact(value,keys){return typeof value==="object"&&value!==null&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));}
/** Copy caller data; no retained recording, score, target, collision or media state. @param {unknown} value @returns {GhostFrame|null} */
export function normalizeGhostFrame(value){
  if(value===null)return null;
  const frame=/** @type {GhostFrame} */(value);
  const keys=["mode","head","equipmentPoses","opacity",...(Object.hasOwn(frame??{},"rig")?["rig"]:[]),...(Object.hasOwn(frame??{},"stance")?["stance"]:[])];
  if((Object.hasOwn(frame??{},"rig")&&(!exact(frame.rig,["eyeHeight","shoulderWidth","armLength"])||!Object.values(frame.rig??{}).every(v=>typeof v==="number"&&Number.isFinite(v)&&v>0)))||(Object.hasOwn(frame??{},"stance")&&!["orthodox","southpaw"].includes(frame.stance??"")))throw new TypeError("ghost_frame_invalid");
  if(!exact(frame,keys)||!["flow","boxing"].includes(frame.mode)||!(exact(frame.head,["x","y","z"])||(exact(frame.head,["x","y","z","orientation"])&&isNormalizedEquipmentQuaternion(frame.head.orientation)))||![frame.head.x,frame.head.y,frame.head.z,frame.opacity].every(v=>typeof v==="number"&&Number.isFinite(v))||frame.opacity<0||frame.opacity>1||!Array.isArray(frame.equipmentPoses)||frame.equipmentPoses.length!==2||!Array.from(frame.equipmentPoses).every(p=>isResolvedEquipmentPose(p)&&p.mode===frame.mode)||new Set(frame.equipmentPoses.map(p=>p.role)).size!==2)throw new TypeError("ghost_frame_invalid");
  return Object.freeze({...(frame.rig?{rig:Object.freeze({...frame.rig})}:{}),...(frame.stance?{stance:frame.stance}:{}),mode:frame.mode,head:Object.freeze({...frame.head,...(frame.head.orientation?{orientation:Object.freeze({...frame.head.orientation})}:{})}),opacity:frame.opacity,equipmentPoses:Object.freeze(frame.equipmentPoses.map(p=>Object.freeze({...p,anchor:Object.freeze({...p.anchor}),orientation:Object.freeze({...p.orientation}),configIdentity:Object.freeze({...p.configIdentity})})))});
}

/** Load fitted gear without loading an editor clip. The pad GLBs include each
 * body's bind pose and thigh/shin weights; they are not rigid wrist props.
 * @param {{style:string, helmet?:boolean, shoes?:boolean, pads?:boolean}} appearance
 * @param {'flow'|'boxing'} mode */
export async function loadGhostOutfit(appearance,mode){
  const style=appearance.style==='A'?'male':'female';
  const art=async name=>{
    const path=`ghost-${style}-${name}.glb`;
    const response=await fetch(new URL(`../../assets/avatar/${path}`,import.meta.url));
    if(!response.ok)throw Error(`Avatar ${path}: ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  };
  const garments=['shirt','shorts'];
  if(appearance.shoes)garments.push('shoes');
  const props=appearance.helmet?['headgear']:[];
  for(const side of ['left','right']){
    props.push(`${side}-${mode==='flow'?'saber':'glove'}`);
    if(appearance.pads)props.push(`${side}-pad`);
  }
  const [base,layers,gear]=await Promise.all([
    art(appearance.helmet?'boxing-meshy-001':'meshy-001'),
    Promise.all(garments.map(g=>art(`${g}-meshy-001`))),Promise.all(props.map(art))
  ]);
  return {base,layers,gear,props};
}

/** One render-only actor. All dimensions are presentation/judge WU, not metres.
 * One shared skinned body draw plus retained held tools; no maps, shadows or postprocessing.
 * Head and hands alone are supplied motion. Torso/feet/elbows are cosmetic inference.
 */
export class GhostActor {
  constructor(){
    /** @type {pc.Entity|null} */ this.root=null;
    /** @type {pc.ShaderMaterial|null} */ this.material=null;
    /** @type {pc.Mesh[]} */ this.meshes=[];
    /** @type {pc.Entity[]} */ this.parts=[];
    /** @type {pc.Entity[]} */ this.wrists=[];
    /** @type {'flow'|'boxing'|null} */ this.mode=null;
    this.visible=false;
    /** @type {'shader'|'particles'|'mesh'|'textured'} */ this.style="shader";
    /** @type {import('./ghost-layered-body.js').GhostLayeredBody|null} */ this.layered=null;
    /** @type {GhostBodyRender|null} */ this.body=null;
    this.effectTimeMs=0;
    /** @type {import('./ghost-body-import.js').GhostSurface} */ this.surface=ghostBodySurface;
    /** @type {'Flow'|'Boxing'|null} */ this.bodyPose=null;
    // Null is an explicit authored neutral choice, not absence of authority.
    this.authoredBodyPose=false;
    this.importedBody=false;this.profile=normalizeGhostBodyProfile({});this.solidMask=false;
    /** @type {pc.AppBase|null} */ this.app=null;
    /** @type {pc.Entity|null} */ this.worldRoot=null;
    /** @type {GhostFrame|null} */ this.currentFrame=null;
    /** Last root-local retarget targets from the inferred solve (diagnostics). @type {object|null} */ this.solvedTargets=null;
    /** @type {ReturnType<typeof stepGhostSpring>|null} */ this.bodyFollow=null;
    /** @type {number[]|null} */ this.followTarget=null;
    /** @type {number|null} */ this.floorY=null;
    this.followKey="";
    /** @type {'flow'|'boxing'|null} */ this.conceptPose=null;
    /** @type {Readonly<{stanceWidth:number,pelvisDrop:number,bodyYaw:number}>} */
    this.poseOptions=Object.freeze({stanceWidth:1,pelvisDrop:0,bodyYaw:0});
    /** @type {(()=>void)|null} */ this.offDeviceLost=null;
  }
  /** @param {pc.AppBase} app @param {pc.Entity} worldRoot */
  create(app,worldRoot){
    this.app=app;this.worldRoot=worldRoot;
    const device=app.graphicsDevice,onLost=()=>this.destroy();device.on("devicelost",onLost);app.on("destroy",onLost);this.offDeviceLost=()=>{device.off("devicelost",onLost);app.off("destroy",onLost);};
    const root=new pc.Entity("aero-ghost-visual-only",app);worldRoot.addChild(root);root.setLocalPosition(presentationOffset.x,presentationOffset.y,presentationOffset.z);root.setLocalScale(presentationScale,presentationScale,presentationScale);root.enabled=false;this.root=root;
    const material=new pc.ShaderMaterial({uniqueName:"aero-ghost-rim-bands",attributes:{a_position:pc.SEMANTIC_POSITION,a_normal:pc.SEMANTIC_NORMAL},vertexGLSL:"attribute vec3 a_position;attribute vec3 a_normal;uniform mat4 matrix_model;uniform mat4 matrix_viewProjection;uniform mat3 matrix_normal;varying vec3 vWorld;varying vec3 vNormal;void main(){vec4 world=matrix_model*vec4(a_position,1.0);vWorld=world.xyz;vNormal=normalize(matrix_normal*a_normal);gl_Position=matrix_viewProjection*world;}",fragmentGLSL:"precision highp float;uniform vec3 view_position;uniform float u_opacity;uniform float u_bandSpacing;uniform float u_equipment;uniform float u_mask;varying vec3 vWorld;varying vec3 vNormal;void main(){if(u_mask>.5){gl_FragColor=vec4(1.0);return;}float facing=abs(dot(normalize(vNormal),normalize(view_position-vWorld)));float rim=pow(1.0-facing,1.4);float band=1.0-smoothstep(0.012,0.032,abs(fract(vWorld.y/u_bandSpacing+0.5)-0.5)*0.58);float signal=max(max(rim,band*0.9),u_equipment);gl_FragColor=vec4(mix(vec3(0.07,0.20,0.25),vec3(0.62,1.0,1.0),signal),u_opacity*(0.18+0.82*signal));}"});
    material.blendType=pc.BLEND_NORMAL;material.depthTest=true;material.depthWrite=false;material.cull=pc.CULLFACE_BACK;material.setParameter("u_equipment",0);material.setParameter("u_mask",this.solidMask?1:0);material.depthWrite=this.solidMask;this.material=material;
    const sphere=pc.createSphere(app.graphicsDevice,{radius:.5,latitudeBands:6,longitudeBands:8}),cylinder=pc.createCylinder(app.graphicsDevice,{radius:.5,height:1,heightSegments:1,capSegments:8});
    this.meshes=[sphere,cylinder];
    /** @param {string} name @param {pc.Entity} parent @param {pc.Mesh} mesh */
    const part=(name,parent,mesh)=>{const entity=new pc.Entity(name,app);parent.addChild(entity);const instance=new pc.MeshInstance(mesh,material,entity);instance.castShadow=false;instance.receiveShadow=false;entity.addComponent("render",{castShadows:false,receiveShadows:false});if(entity.render)entity.render.meshInstances=[instance];this.parts.push(entity);return entity;};
    // Same verified pose nodes, now bones only. No old visible mannequin in parallel.
    const names=["head","neck","torso","hips","left-thigh","left-shin","left-foot","right-thigh","right-shin","right-foot","left-upper-arm","left-forearm","left-hand","right-upper-arm","right-forearm","right-hand"];
    for(const name of names){const bone=new pc.Entity(`ghost-${name}`,app);root.addChild(bone);this.parts.push(bone);}
    this.body=new GhostBodyRender(device,root,app,this.surface,this.layered);if(this.surface.standardRig)this.body.setBodyPose(this.bodyPose);this.body.setStyle(this.style);this.body.setSolidMask(this.solidMask);this.body.setEffectTime(this.effectTimeMs);
    for(const role of ["left","right"]){const wrist=new pc.Entity(`ghost-${role}-equipment`,app);root.addChild(wrist);this.wrists.push(wrist);part(`ghost-${role}-hilt`,wrist,cylinder);part(`ghost-${role}-blade`,wrist,cylinder);part(`ghost-${role}-glove`,wrist,sphere);}
    // Thin held equipment needs a readable cyan core at assembly's 0.65 opacity cap.
    // Tools share one material/program; the skinned body has its own program.
    for(const entity of this.parts.slice(16))entity.render?.meshInstances[0].setParameter("u_equipment",.75);
  }
  /** @param {number} index @param {number[]} p @param {number[]} scale */
  pose(index,p,scale){const entity=this.parts[index];entity.setLocalPosition(p[0],p[1],p[2]);entity.setLocalScale(scale[0],scale[1],scale[2]);entity.setLocalRotation(0,0,0,1);}
  /** Segment bone connecting inferred joints without length padding/stretch. @param {number} index @param {number[]} a @param {number[]} b @param {number} width */
  limb(index,a,b,width){const delta=new pc.Vec3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),length=delta.length();this.pose(index,a.map((v,i)=>v+(b[i]-v)/2),[width,length,width]);if(length>1e-8)this.parts[index].setLocalRotation(new pc.Quat().setFromDirections(pc.Vec3.UP,delta.normalize()));}
  /** @param {pc.AppBase} app @param {pc.Entity} worldRoot @param {GhostFrame} frame */
  setFrame(app,worldRoot,frame){
    if(frame.opacity===0){this.hide();return;}
    const key=JSON.stringify([frame.mode,frame.rig,frame.stance,this.conceptPose]);
    if(key!==this.followKey){this.resetFollow();this.floorY=null;this.followKey=key;}
    this.currentFrame=frame;
    this.applyFrame(app,worldRoot,frame);
  }
  /** Apply current inferred body state; head and equipment always use raw supplied data.
   * @param {pc.AppBase} app @param {pc.Entity} worldRoot @param {GhostFrame} frame */
  applyFrame(app,worldRoot,frame){
    if(!this.root)this.create(app,worldRoot);
    const root=/** @type {pc.Entity} */(this.root),material=/** @type {pc.ShaderMaterial} */(this.material),h=judgeToPresentationPoint(frame.head),x=h.x,y=h.y,z=frame.head.z;
    // Defaults are legacy/inferred, never measured camera anatomy. Calibration
    // scales the body, not the truthful controller anchors or equipment scale.
    const rig=frame.rig??{eyeHeight:2.95,shoulderWidth:.78,armLength:1.13},s=rig.eyeHeight/2.95,profile=this.profile;
    const headQ=frame.head.orientation?new pc.Quat(frame.head.orientation.x,frame.head.orientation.y,frame.head.orientation.z,frame.head.orientation.w):new pc.Quat();
    const up=headQ.transformVector(pc.Vec3.UP),forward=headQ.transformVector(pc.Vec3.FORWARD);
    const facing=Math.hypot(forward.x,forward.z)>1e-6?Math.atan2(-forward.x,-forward.z):0;
    const boxing=(this.conceptPose??frame.mode)==="boxing",lead=frame.stance==="southpaw"?1:-1;
    let targetYaw=facing+(boxing?lead*.22:0)+this.poseOptions.bodyYaw;
    // Unwrap body yaw only. Never filter or rewrite the authoritative head quaternion.
    if(this.bodyFollow){const previous=this.bodyFollow.position[7];while(targetYaw-previous>Math.PI)targetYaw-=Math.PI*2;while(targetYaw-previous<-Math.PI)targetYaw+=Math.PI*2;}
    const anchors=frame.equipmentPoses.map(p=>({...judgeToPresentationPoint(p.anchor),z:p.anchor.z}));
    const target=[x,y,z,
      clampLean(((anchors[0].x/2+anchors[1].x/2)-x)/s)*s*.35,
      clampLean(((anchors[0].z/2+anchors[1].z/2)-z)/s)*s*.35,
      clampLean(x/s*.18+up.x*.18)*s,clampLean((z-.2)/s*.25+up.z*.18)*s,targetYaw];
    this.followTarget=target;
    // setFrame stages the target; ONLY current-song setEffectTime advances lag.
    // Before the first clock (and in explicit concept diagnostics), use a snap.
    const followed=this.conceptPose?target:(this.bodyFollow?.position??target);
    const [followX,followZ,leanX,leanZ]=followed.slice(3,7),yaw=followed[7],c=Math.cos(yaw),sn=Math.sin(yaw);
    const offset=(origin,...delta)=>{const [dx,dy,dz]=delta;return [origin[0]+c*dx+sn*dz,origin[1]+dy,origin[2]-sn*dx+c*dz];};
    // Keep the inferred chest below the authoritative head underside even during
    // a fast crouch; an inverted neck would cancel adjacent LBS axes into a needle.
    const verticalLag=Math.min(.22,Math.max(.02,.44-.24*profile.headHeight-.03))*s;
    const bodyHead=[x,y,z].map((v,i)=>{const limit=i===1?verticalLag:.22*s;return v+Math.max(-limit,Math.min(limit,followed[i]-v));});
    const chest=[bodyHead[0]-leanX*.15+followX,bodyHead[1]-.44*s,bodyHead[2]-leanZ*.15+followZ];
    const trunkDirection=new pc.Vec3(-leanX*.70-followX,-.92*s,-leanZ*.70-followZ).normalize().toArray();
    const waist=chest.map((v,i)=>v+trunkDirection[i]*.92*s);
    this.pose(0,[x,y,z],[.42*s*profile.headWidth,.52*s*profile.headHeight,.38*s]);this.parts[0].setLocalRotation(headQ);
    const headBase=[x-up.x*.24*s*profile.headHeight,y-up.y*.24*s*profile.headHeight,z-up.z*.24*s*profile.headHeight];
    this.limb(1,chest,headBase,.18*s);
    this.limb(2,waist,chest,rig.shoulderWidth);this.parts[2].setLocalScale(rig.shoulderWidth/.78*.86*profile.chestWidth,Math.hypot(...chest.map((v,i)=>v-waist[i])),.42*s);
    this.parts[2].setLocalRotation(this.parts[2].getLocalRotation().clone().mul(new pc.Quat().setFromEulerAngles(0,yaw*180/Math.PI,0)));
    const pelvis=[waist[0]-leanX*.15,waist[1]-(.13+this.poseOptions.pelvisDrop)*s,waist[2]-leanZ*.15];
    this.pose(3,pelvis,[.74*s*profile.hipWidth,.34*s,.44*s]);this.parts[3].setLocalEulerAngles(0,yaw*180/Math.PI,180);
    // The floor is cosmetic inference from the first calibrated pose, not tracked
    // feet. Hold its Y during playback so lowering the head bends legs, not lifts feet.
    if(this.floorY===null)this.floorY=y-rig.eyeHeight;
    // Recorded left_wrist sits at presentation -X: drive whichever named chain rests
    // at -X (contract-005 mirrors names; Meshy rigs do not).
    // true when the recorded left_wrist (presentation -X) drives the Right* chain.
    const leftDrivesRight=this.minusXChain()==='Right';
    // Root-local joint targets from this same solve; the standard rig retargets onto them.
    /** Recorded left_wrist (-X) drives the chain resting at -X (see minusXChain).
     * Recorded eye height + the held root-local floor select rig-proportioned body placement
     * (legacy pelvis/chest/neck become stance and lean hints only). Calibrated armLength/shoulderWidth
     * rescale recorded reach to the avatar; uncalibrated frames use the retarget's grid-span fallback.
     * @type {{mode:'flow'|'boxing',pelvis:number[],yaw:number,chest:number[],neckBase:number[],head:number[],headRotation:number[],eyeHeight:number,floorY:number,armLength?:number,shoulderWidth?:number,left:Record<string,number[]|null>,right:Record<string,number[]|null>}} */
    const rigTargets={mode:frame.mode,pelvis,yaw,chest,neckBase:headBase,head:[x,y,z],headRotation:[headQ.x,headQ.y,headQ.z,headQ.w],eyeHeight:rig.eyeHeight,floorY:this.floorY,...(frame.rig?{armLength:frame.rig.armLength,shoulderWidth:frame.rig.shoulderWidth}:{}),left:{},right:{}};
    const lengths={upper:rig.armLength*.58/1.13,lower:rig.armLength*.55/1.13};
    for(let side=0;side<2;side++){
      const sign=side===0?-1:1,stagger=boxing?(sign===lead?-.22:.22)*s:0;
      const localHip=[sign*.20*s,-.10*s,stagger*.35];
      const ankleTarget=[sign*(boxing?.43:.55)*s*this.poseOptions.stanceWidth,this.floorY+.22*s-pelvis[1],stagger];
      const solved=solveGhostLeg(localHip,ankleTarget,sign,{upper:.64*s,lower:.72*s});
      const hip=offset(pelvis,...localHip),knee=offset(pelvis,...solved.knee),ankle=offset(pelvis,...solved.ankle);
      this.limb(4+side*3,hip,knee,.25*s*profile.thighRadius);this.limb(5+side*3,knee,ankle,.19*s*profile.calfRadius);this.pose(6+side*3,offset(ankle,0,-.12*s,-.10*s),[.25*s,.20*s,.46*s]);this.parts[6+side*3].setLocalEulerAngles(0,yaw*180/Math.PI,0);
      alignGhostLegFrames(this.parts[4+side*3],this.parts[5+side*3],this.parts[6+side*3]);
      const limbs=(side===0)===leftDrivesRight?rigTargets.right:rigTargets.left;limbs.hip=hip;limbs.knee=knee;limbs.ankle=ankle;limbs.toe=offset(ankle,0,-.12*s,-.30*s);
      const p=frame.equipmentPoses.find(p=>p.role===(side===0?"left_wrist":"right_wrist"));if(!p)continue;
      const anchor=judgeToPresentationPoint(p.anchor),shoulder=offset(chest,sign*rig.shoulderWidth/2,-.11*s,0);
      // Only inferred arm joints clamp. Impossible source anatomy may leave a gap;
      // never hide it by moving a controller or stretching a limb.
      // Canonical Flow hilt occupies local +X 0..0.18. Its center is
      // the grip, not the supplied tool root (XR deliberately offsets that root).
      const gripOffset=frame.mode==="flow"?new pc.Quat(p.orientation.x,p.orientation.y,p.orientation.z,p.orientation.w).transformVector(new pc.Vec3(.09*p.scale,0,0)):pc.Vec3.ZERO;
      const target=[anchor.x+gripOffset.x,anchor.y+gripOffset.y,p.anchor.z+gripOffset.z],{hand,elbow}=solveGhostArm(shoulder,target,sign,lengths);
      Object.assign((side===0)===leftDrivesRight?rigTargets.right:rigTargets.left,{shoulder,elbow,hand:target,handRotation:[p.orientation.x,p.orientation.y,p.orientation.z,p.orientation.w]});
      // Canonical bind widths already contain armRadius; apply rig scale only.
      const bind=this.surface.standardRig?ghostBodySurface.bindMatrices:this.surface.bindMatrices,upperBind=(10+side*3)*16,lowerBind=upperBind+16;
      this.limb(10+side*3,shoulder,elbow,Math.hypot(bind[upperBind],bind[upperBind+1],bind[upperBind+2])*s);this.limb(11+side*3,elbow,hand,Math.hypot(bind[lowerBind],bind[lowerBind+1],bind[lowerBind+2])*s);this.pose(12+side*3,target,[.18*s*profile.armRadius,.22*s,.18*s*profile.armRadius]);
      this.parts[12+side*3].setLocalRotation(p.orientation.x,p.orientation.y,p.orientation.z,p.orientation.w);
      const wrist=this.wrists[side];wrist.setLocalPosition(anchor.x,anchor.y,p.anchor.z);wrist.setLocalScale(p.scale,p.scale,p.scale);wrist.setLocalRotation(p.orientation.x,p.orientation.y,p.orientation.z,p.orientation.w);
      const start=16+side*3,hilt=this.parts[start],blade=this.parts[start+1],glove=this.parts[start+2];hilt.enabled=!this.solidMask||frame.mode==="boxing";blade.enabled=!this.solidMask&&frame.mode==="flow";glove.enabled=frame.mode==="boxing";
      hilt.setLocalPosition(.09,0,0);hilt.setLocalScale(.06,.18,.06);hilt.setLocalEulerAngles(0,0,-90);blade.setLocalPosition(.465,0,0);blade.setLocalScale(.048,.57,.048);blade.setLocalEulerAngles(0,0,-90);
      if(frame.mode==="boxing"){hilt.setLocalPosition(0,0,.20);hilt.setLocalScale(.32,.16,.32);hilt.setLocalEulerAngles(90,0,0);}
      glove.setLocalPosition(0,0,-.05);glove.setLocalScale(.48,.42,.58);
    }
    if(!this.authoredBodyPose)this.body?.setHandMode(frame.mode);
    // Equipment follows the live mode even under an authored neutral hand shape.
    this.body?.setPropMode(frame.mode);
    // Real worn hand equipment replaces that hand's legacy proxy tool. Recorded
    // left_wrist drives the -X chain (Right*), see the retarget side mapping.
    const props=this.layered?.props??[];
    /** @type {Partial<Record<'LeftHand'|'RightHand',number>>} */ const handScale={};
    for(const p of frame.equipmentPoses){
      const joint=(p.role==='left_wrist')===leftDrivesRight?'RightHand':'LeftHand',worn=props.some(q=>q.joint===joint&&q.modes.includes(frame.mode));
      handScale[joint]=p.scale;
      if(worn){const start=16+(p.role==='left_wrist'?0:1)*3;for(let k=0;k<3;k++)this.parts[start+k].enabled=false;}
    }
    this.solvedTargets=rigTargets;
    // Live recorded motion drives standard rigs unless an authored clip was chosen.
    if(this.surface.standardRig&&this.body)this.body.setRetarget(this.bodyPose===null?retargetStandardRig(this.surface.standardRig,this.surface.inverseBindMatrices,/** @type {import('./ghost-retarget.js').RetargetTargets} */(rigTargets)):null);
    // After the current retarget, so the saber ratio uses this frame's body scale.
    this.body?.setPropEquipmentScale(handScale);
    this.body?.update(this.parts,frame.opacity);
    material.setParameter("u_opacity",frame.opacity);material.setParameter("u_bandSpacing",.58*root.getWorldTransform().getScale(new pc.Vec3()).y);root.enabled=true;this.visible=true;this.mode=frame.mode;
  }
  /** Which named arm chain rests at -X in the current standard rig ('Right' for
   * contract-005, 'Left' for Meshy rigs facing -Z). @returns {'Left'|'Right'} */
  minusXChain(){
    const rig=this.surface.standardRig;if(!rig)return 'Right';
    const i=rig.names.indexOf('LeftHand');if(i<0)return 'Right';
    return this.surface.bindMatrices[i*16+12]<0?'Left':'Right';
  }
  /** Private comparison only; never changes recorded motion or equipment. @param {'shader'|'particles'|'mesh'|'textured'} style */
  setStyle(style){if(!["shader","particles","mesh","textured"].includes(style))throw new TypeError("ghost_style_invalid");this.style=style;this.body?.setStyle(style);}
  /** Private layered outfit: textured standard-v1 base plus up to three garment
   * GLBs bound by joint name onto its skeleton, plus optional rigid gear
   * and weighted knee pads (`aerobeatProp`). Parsing completes
   * before the actor changes; null restores the default generated body.
   * @param {ArrayBuffer|Uint8Array|null} baseBytes @param {(ArrayBuffer|Uint8Array)[]} [garmentBytes] @param {(ArrayBuffer|Uint8Array)[]} [propBytes] */
  setLayeredBody(baseBytes,garmentBytes=[],propBytes=[]){
    if(baseBytes===null){this.layered=null;this.replaceBodySurface(ghostBodySurface,normalizeGhostBodyProfile({}),false);return null;}
    const layered=importGhostLayeredBody(baseBytes,garmentBytes,propBytes);
    this.layered=layered;this.replaceBodySurface(layered.base,normalizeGhostBodyProfile({}),true);
    return Object.freeze({triangleCounts:Object.freeze({...layered.triangleCounts}),hiddenTriangles:layered.hiddenTriangles,overBudget:Object.freeze(layered.overBudget.slice())});
  }
  /** Private review import. Null restores the original default surface, not an adopted model.
   * Parsing completes before mutation; replacement preserves pose history, tools and song time.
   * @param {ArrayBuffer|Uint8Array|null} bytes */
  setBodyGlb(bytes){
    if(bytes===null&&!this.importedBody&&this.surface===ghostBodySurface)return;
    const surface=bytes===null?ghostBodySurface:importGhostBodyGlb(bytes);
    this.layered=null;
    this.replaceBodySurface(surface,normalizeGhostBodyProfile({}),bytes!==null);
  }
  /** Explicit authored static local rotations; null restores the GLB rest pose.
   * Never retargets a recording. @param {'Flow'|'Boxing'|null} name */
  setBodyPose(name){
    if((name!==null&&!['Flow','Boxing'].includes(name))||!this.surface.standardRig||(name!==null&&!Object.hasOwn(this.surface.standardRig.clips,name)))throw new TypeError('ghost_body_pose_invalid');
    this.bodyPose=name;this.authoredBodyPose=true;
    this.body?.setBodyPose(name);
  }
  /** Private anatomical fitting; rebuild only body buffers, never tools or tracking.
   * @param {object} profile */
  setBodyProfile(profile){
    const normalized=normalizeGhostBodyProfile(profile);
    if(!this.importedBody&&JSON.stringify(normalized)===JSON.stringify(this.profile))return;
    const surface=generateGhostBodySurface(normalized);
    this.layered=null;this.resetFollow();this.replaceBodySurface(surface,normalized,false);
  }
  /** @private @param {import('./ghost-body-import.js').GhostSurface} surface
   * @param {ReturnType<typeof normalizeGhostBodyProfile>} profile @param {boolean} imported */
  replaceBodySurface(surface,profile,imported){
    if(this.body&&this.root&&this.app){
      const replacement=new GhostBodyRender(this.app.graphicsDevice,this.root,this.app,surface,this.layered&&this.layered.base===surface?this.layered:null);
      replacement.setStyle(this.style);replacement.setSolidMask(this.solidMask);replacement.setEffectTime(this.effectTimeMs);
      this.body.destroy();this.body=replacement;
    }
    this.surface=surface;this.profile=profile;this.importedBody=imported;
    if(!surface.standardRig){this.bodyPose=null;this.authoredBodyPose=false;}
    if(this.body){if(surface.standardRig)this.body.setBodyPose(this.bodyPose);this.body.update(this.parts,this.currentFrame?.opacity??1);}
    if(this.currentFrame&&this.app&&this.worldRoot)this.applyFrame(this.app,this.worldRoot,this.currentFrame);
  }
  /** Diagnostic stance only; caller supplies explicit head/wrist concept anchors.
   * Never generates a recording, changes tools, or substitutes for original motion.
   * @param {'flow'|'boxing'|null} mode
   * @param {{stanceWidth?:number,pelvisDrop?:number,bodyYaw?:number}} [options] */
  setConceptPose(mode,options={}){
    if(mode!==null&&!["flow","boxing"].includes(mode))throw new TypeError("ghost_concept_pose_invalid");
    const next={stanceWidth:1,pelvisDrop:0,bodyYaw:0},limits={stanceWidth:[.75,1.4],pelvisDrop:[-.2,.25],bodyYaw:[-Math.PI,Math.PI]};
    if(!options||typeof options!=="object"||Array.isArray(options))throw new TypeError("ghost_concept_pose_invalid");
    for(const [key,value] of Object.entries(options)){const range=limits[key];if(!range||typeof value!=="number"||!Number.isFinite(value)||value<range[0]||value>range[1]||mode===null)throw new TypeError("ghost_concept_pose_invalid");next[key]=value;}
    this.conceptPose=mode;this.poseOptions=Object.freeze(next);this.resetFollow();this.floorY=null;
    if(this.currentFrame&&this.app&&this.worldRoot)this.applyFrame(this.app,this.worldRoot,this.currentFrame);
  }
  /** Actual production triangles, white/opaque; Flow tools excluded, Boxing gloves included.
   * @param {boolean} enabled */
  setSolidMask(enabled){
    if(typeof enabled!=="boolean")throw new TypeError("ghost_solid_mask_invalid");
    this.solidMask=enabled;this.body?.setSolidMask(enabled);this.material?.setParameter("u_mask",enabled?1:0);
    if(this.material)this.material.depthWrite=enabled;
    if(this.currentFrame&&this.app&&this.worldRoot)this.applyFrame(this.app,this.worldRoot,this.currentFrame);
  }
  /** Explicit seek reset, including small forward scrubs indistinguishable from frame gaps. */
  resetFollow(){this.bodyFollow=null;this.followTarget=null;}
  /** Concrete posed body handles for private studio framing, not diagnostic serialization. */
  get bodyEntity(){return this.body?.entity??null;}
  get bodyInstance(){return this.body?.instance??null;}
  /** Actual production WORLD matrices in active skin palette order; world LBS is
   * worldMatrix * surface.inverseBind. Includes the presentation root exactly once.
   * These are posed fixtures/diagnostics, not anatomical acceptance by themselves. */
  get boneWorldMatrices(){
    if(this.surface.standardRig&&this.root){
      const rig=this.surface.standardRig,retarget=this.bodyPose===null?this.body?.retarget:null,{world}=standardSkinPalette(rig,this.surface.inverseBindMatrices,this.bodyPose??(retarget?{rotations:retarget.rotations}:null));
      return new Float32Array(rig.jointNodes.flatMap(node=>Array.from(new pc.Mat4().mul2((this.body?.entity??this.root).getWorldTransform(),new pc.Mat4().set(Array.from(world.subarray(node*16,node*16+16)))).data)));
    }
    return this.parts.length<16?null:new Float32Array(this.parts.slice(0,16).flatMap(part=>Array.from(part.getWorldTransform().data)));
  }
  /** Absolute original song time; pause/seek is deterministic, no effect timer. @param {number} songMs */
  setEffectTime(songMs){
    if(typeof songMs!=="number"||!Number.isFinite(songMs))throw new TypeError("ghost_effect_time_invalid");
    this.effectTimeMs=songMs;
    if(this.currentFrame&&this.app&&this.worldRoot){
      if(!this.followTarget)this.applyFrame(this.app,this.worldRoot,this.currentFrame);
      if(this.followTarget)this.bodyFollow=stepGhostSpring(this.conceptPose?null:this.bodyFollow,this.followTarget,songMs);
      this.applyFrame(this.app,this.worldRoot,this.currentFrame);
    }
    this.body?.setEffectTime(songMs);
  }
  hide(){if(this.root)this.root.enabled=false;this.visible=false;this.mode=null;this.currentFrame=null;this.resetFollow();this.floorY=null;this.followKey="";}
  describe(){const offset=this.root?.getLocalPosition();return Object.freeze({visible:this.visible,mode:this.mode,actorCount:this.visible?1:0,pooledActorCount:this.root?1:0,meshCount:this.meshes.length+(this.body?.meshes.length??0),materialCount:(this.material?1:0)+(this.body?1:0)+(this.body?.blendMaterial?1:0),pooledPartCount:this.parts.length,visiblePartCount:this.visible?this.parts.filter(p=>p.enabled&&p.render).length+1:0,style:this.style,bodyDrawCalls:this.visible?(this.body?.drawCount??1):0,bodyTriangleCount:this.body&&(this.solidMask||this.style!=="particles")?(this.layered?this.layered.bodyIndices.length/3+this.layered.layers.reduce((n,l)=>n+l.indices.length/3,0):this.surface.indices.length/3):0,bodyPointCount:this.body&&!this.solidMask&&this.style==="particles"?this.surface.points.positions.length/3:0,bodyVertexCount:this.body?this.surface.positions.length/3:0,bodyBoneCount:this.body?this.surface.inverseBindMatrices.length/16:0,bodyTextureCount:this.layered?[this.layered.base,...this.layered.layers,...this.layered.props].reduce((n,l)=>n+Object.keys(l.material?.maps??{}).length,0):0,...(this.layered?{bodyLayers:Object.freeze(this.layered.layers.map(l=>l.garment?.slot)),bodyHiddenTriangles:this.layered.hiddenTriangles,bodyProps:Object.freeze(this.layered.props.map((p,i)=>Object.freeze({joint:p.joint,modes:Object.freeze(p.modes.slice()),visible:Boolean(this.visible&&this.body?.propInstances[i]?.visible),triangles:p.indices.length/3}))),bodyPropDrawCalls:this.visible?(this.body?.propDrawCount??0):0}:{}),...(this.surface.standardRig?{bodyPose:this.bodyPose,bodyPoseSource:this.bodyPose?'authored-rotation-clip':this.body?.retarget?'recorded-retarget':'gltf-rest'}:{}),presentationOffsetWorldUnits:offset?Object.freeze({x:offset.x,y:offset.y,z:offset.z}):presentationOffset,presentationScale});}
  destroy(){this.offDeviceLost?.();this.offDeviceLost=null;this.hide();this.body?.destroy();this.body=null;this.root?.destroy();this.root=null;for(const mesh of this.meshes)mesh.destroy();this.material?.destroy();this.material=null;this.meshes=[];this.parts=[];this.wrists=[];this.app=null;this.worldRoot=null;}
  /** Host has already destroyed its graphics resources. Drop references only. */
  forget(){this.offDeviceLost?.();this.offDeviceLost=null;this.root=null;this.material=null;this.body=null;this.meshes=[];this.parts=[];this.wrists=[];this.visible=false;this.mode=null;this.currentFrame=null;this.resetFollow();this.floorY=null;this.followKey="";this.app=null;this.worldRoot=null;}
}
