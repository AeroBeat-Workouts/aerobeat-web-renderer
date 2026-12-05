// @ts-check
import * as pc from "playcanvas";
import { solveGhostArm } from "./ghost-pose.js";
import { GhostBodyRender } from "./ghost-body-render.js";
import { ghostBodySurface } from "./ghost-body.js";
import { judgeToPresentationPoint } from "@aerobeat/web-contracts/equipment-contracts";
import { isResolvedEquipmentPose, isNormalizedEquipmentQuaternion } from "@aerobeat/web-contracts/equipment-pose-contracts";

/** @typedef {Readonly<{mode:'flow'|'boxing',head:Readonly<{x:number,y:number,z:number,orientation?:Readonly<{x:number,y:number,z:number,w:number}>}>,equipmentPoses:ReadonlyArray<import('@aerobeat/web-contracts/equipment-pose-contracts').AeroResolvedEquipmentPose>,opacity:number,rig?:Readonly<{eyeHeight:number,shoulderWidth:number,armLength:number}>,stance?:'orthodox'|'southpaw'}>} GhostFrame */
// Presentation-only companion placement, independent of recording/calibration and all judge geometry.
// Retain the reviewed placement; real-size flat/XR fit is checked by assembly.
const presentationOffset=Object.freeze({x:-3.3,y:-.3,z:-4.5});
const presentationScale=1;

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
    /** @type {'shader'|'particles'} */ this.style="shader";
    /** @type {GhostBodyRender|null} */ this.body=null;
    this.effectTimeMs=0;
    /** @type {(()=>void)|null} */ this.offDeviceLost=null;
  }
  /** @param {pc.AppBase} app @param {pc.Entity} worldRoot */
  create(app,worldRoot){
    const device=app.graphicsDevice,onLost=()=>this.destroy();device.on("devicelost",onLost);app.on("destroy",onLost);this.offDeviceLost=()=>{device.off("devicelost",onLost);app.off("destroy",onLost);};
    const root=new pc.Entity("aero-ghost-visual-only",app);worldRoot.addChild(root);root.setLocalPosition(presentationOffset.x,presentationOffset.y,presentationOffset.z);root.setLocalScale(presentationScale,presentationScale,presentationScale);root.enabled=false;this.root=root;
    const material=new pc.ShaderMaterial({uniqueName:"aero-ghost-rim-bands",attributes:{a_position:pc.SEMANTIC_POSITION,a_normal:pc.SEMANTIC_NORMAL},vertexGLSL:"attribute vec3 a_position;attribute vec3 a_normal;uniform mat4 matrix_model;uniform mat4 matrix_viewProjection;uniform mat3 matrix_normal;varying vec3 vWorld;varying vec3 vNormal;void main(){vec4 world=matrix_model*vec4(a_position,1.0);vWorld=world.xyz;vNormal=normalize(matrix_normal*a_normal);gl_Position=matrix_viewProjection*world;}",fragmentGLSL:"precision highp float;uniform vec3 view_position;uniform float u_opacity;uniform float u_bandSpacing;uniform float u_equipment;varying vec3 vWorld;varying vec3 vNormal;void main(){float facing=abs(dot(normalize(vNormal),normalize(view_position-vWorld)));float rim=pow(1.0-facing,1.4);float band=1.0-smoothstep(0.012,0.032,abs(fract(vWorld.y/u_bandSpacing+0.5)-0.5)*0.58);float signal=max(max(rim,band*0.9),u_equipment);gl_FragColor=vec4(mix(vec3(0.07,0.20,0.25),vec3(0.62,1.0,1.0),signal),u_opacity*(0.18+0.82*signal));}"});
    material.blendType=pc.BLEND_NORMAL;material.depthTest=true;material.depthWrite=false;material.cull=pc.CULLFACE_BACK;material.setParameter("u_equipment",0);this.material=material;
    const sphere=pc.createSphere(app.graphicsDevice,{radius:.5,latitudeBands:6,longitudeBands:8}),cylinder=pc.createCylinder(app.graphicsDevice,{radius:.5,height:1,heightSegments:1,capSegments:8});
    this.meshes=[sphere,cylinder];
    /** @param {string} name @param {pc.Entity} parent @param {pc.Mesh} mesh */
    const part=(name,parent,mesh)=>{const entity=new pc.Entity(name,app);parent.addChild(entity);const instance=new pc.MeshInstance(mesh,material,entity);instance.castShadow=false;instance.receiveShadow=false;entity.addComponent("render",{castShadows:false,receiveShadows:false});if(entity.render)entity.render.meshInstances=[instance];this.parts.push(entity);return entity;};
    // Same verified pose nodes, now bones only. No old visible mannequin in parallel.
    const names=["head","neck","torso","hips","left-thigh","left-shin","left-foot","right-thigh","right-shin","right-foot","left-upper-arm","left-forearm","left-hand","right-upper-arm","right-forearm","right-hand"];
    for(const name of names){const bone=new pc.Entity(`ghost-${name}`,app);root.addChild(bone);this.parts.push(bone);}
    this.body=new GhostBodyRender(device,root,app);this.body.setStyle(this.style);this.body.setEffectTime(this.effectTimeMs);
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
    if(!this.root)this.create(app,worldRoot);
    const root=/** @type {pc.Entity} */(this.root),material=/** @type {pc.ShaderMaterial} */(this.material),h=judgeToPresentationPoint(frame.head),x=h.x,y=h.y,z=frame.head.z;
    // Defaults are legacy/inferred, never measured camera anatomy. Calibration
    // scales the body, not the truthful controller anchors or equipment scale.
    const rig=frame.rig??{eyeHeight:2.95,shoulderWidth:.78,armLength:1.13},s=rig.eyeHeight/2.95;
    const headQ=frame.head.orientation?new pc.Quat(frame.head.orientation.x,frame.head.orientation.y,frame.head.orientation.z,frame.head.orientation.w):new pc.Quat();
    const up=headQ.transformVector(pc.Vec3.UP),forward=headQ.transformVector(pc.Vec3.FORWARD);
    const facing=Math.hypot(forward.x,forward.z)>1e-6?Math.atan2(-forward.x,-forward.z):0;
    const boxing=frame.mode==="boxing",lead=frame.stance==="southpaw"?1:-1;
    const yaw=facing+(boxing?lead*.22:0),c=Math.cos(yaw),sn=Math.sin(yaw);
    const offset=(origin,dx,dy,dz)=>[origin[0]+c*dx+sn*dz,origin[1]+dy,origin[2]-sn*dx+c*dz];
    const anchors=frame.equipmentPoses.map(p=>({...judgeToPresentationPoint(p.anchor),z:p.anchor.z}));
    // Small spatial shoulder follow uses current hands, not wall-clock smoothing.
    // It helps normal reach without chasing physically inconsistent controllers.
    const followX=clampLean(((anchors[0].x/2+anchors[1].x/2)-x)/s)*s*.35;
    const followZ=clampLean(((anchors[0].z/2+anchors[1].z/2)-z)/s)*s*.35;
    const leanX=clampLean(x/s*.18+up.x*.18)*s,leanZ=clampLean((z-.2)/s*.25+up.z*.18)*s;
    const chest=[x-leanX*.15+followX,y-.44*s,z-leanZ*.15+followZ];
    const trunkDirection=new pc.Vec3(-leanX*.70-followX,-.92*s,-leanZ*.70-followZ).normalize().toArray();
    const waist=chest.map((v,i)=>v+trunkDirection[i]*.92*s);
    this.pose(0,[x,y,z],[.42*s,.52*s,.38*s]);this.parts[0].setLocalRotation(headQ);
    this.limb(1,[x,y-.24*s,z],chest,.18*s);
    this.limb(2,waist,chest,rig.shoulderWidth);this.parts[2].setLocalScale(rig.shoulderWidth/.78*.86,Math.hypot(...chest.map((v,i)=>v-waist[i])),.42*s);
    this.parts[2].setLocalRotation(this.parts[2].getLocalRotation().clone().mul(new pc.Quat().setFromEulerAngles(0,yaw*180/Math.PI,0)));
    const pelvis=[waist[0]-leanX*.15,waist[1]-.13*s,waist[2]-leanZ*.15];
    this.pose(3,pelvis,[.74*s,.34*s,.44*s]);this.parts[3].setLocalEulerAngles(0,yaw*180/Math.PI,180);
    const lengths={upper:rig.armLength*.58/1.13,lower:rig.armLength*.55/1.13};
    for(let side=0;side<2;side++){
      const sign=side===0?-1:1,stagger=boxing?(sign===lead?-.22:.22)*s:0;
      // Fixed thigh/shin lengths and a small forward knee bend. No tracked feet.
      const hip=offset(pelvis,sign*.20*s,-.10*s,stagger*.35);
      const bend=boxing?.18:.22,spread=boxing?.045:.10;
      const knee=offset(hip,sign*spread*s,-Math.sqrt(.64**2-spread**2-bend**2)*s,-bend*s);
      const ankle=offset(knee,sign*spread*s,-Math.sqrt(.72**2-spread**2-(bend+stagger/s*.65)**2)*s,(bend+stagger/s*.65)*s);
      this.limb(4+side*3,hip,knee,.25*s);this.limb(5+side*3,knee,ankle,.19*s);this.pose(6+side*3,offset(ankle,0,-.12*s,-.10*s),[.25*s,.20*s,.46*s]);this.parts[6+side*3].setLocalEulerAngles(0,yaw*180/Math.PI,0);
      const p=frame.equipmentPoses.find(p=>p.role===(side===0?"left_wrist":"right_wrist"));if(!p)continue;
      const anchor=judgeToPresentationPoint(p.anchor),shoulder=offset(chest,sign*rig.shoulderWidth/2,-.11*s,0);
      // Only inferred arm joints clamp. Impossible source anatomy may leave a gap;
      // never hide it by moving a controller or stretching a limb.
      // Canonical Flow hilt occupies local +X 0..0.18. Its center is
      // the grip, not the supplied tool root (XR deliberately offsets that root).
      const gripOffset=frame.mode==="flow"?new pc.Quat(p.orientation.x,p.orientation.y,p.orientation.z,p.orientation.w).transformVector(new pc.Vec3(.09*p.scale,0,0)):pc.Vec3.ZERO;
      const target=[anchor.x+gripOffset.x,anchor.y+gripOffset.y,p.anchor.z+gripOffset.z],{hand,elbow}=solveGhostArm(shoulder,target,sign,lengths);
      this.limb(10+side*3,shoulder,elbow,.18*s);this.limb(11+side*3,elbow,hand,.145*s);this.pose(12+side*3,target,[.18*s,.22*s,.18*s]);
      this.parts[12+side*3].setLocalRotation(p.orientation.x,p.orientation.y,p.orientation.z,p.orientation.w);
      const wrist=this.wrists[side];wrist.setLocalPosition(anchor.x,anchor.y,p.anchor.z);wrist.setLocalScale(p.scale,p.scale,p.scale);wrist.setLocalRotation(p.orientation.x,p.orientation.y,p.orientation.z,p.orientation.w);
      const start=16+side*3,hilt=this.parts[start],blade=this.parts[start+1],glove=this.parts[start+2];hilt.enabled=true;blade.enabled=frame.mode==="flow";glove.enabled=frame.mode==="boxing";
      hilt.setLocalPosition(.09,0,0);hilt.setLocalScale(.06,.18,.06);hilt.setLocalEulerAngles(0,0,-90);blade.setLocalPosition(.465,0,0);blade.setLocalScale(.048,.57,.048);blade.setLocalEulerAngles(0,0,-90);
      if(frame.mode==="boxing"){hilt.setLocalPosition(0,0,.20);hilt.setLocalScale(.32,.16,.32);hilt.setLocalEulerAngles(90,0,0);}
      glove.setLocalPosition(0,0,-.05);glove.setLocalScale(.48,.42,.58);
    }
    this.body?.update(this.parts,frame.opacity);
    material.setParameter("u_opacity",frame.opacity);material.setParameter("u_bandSpacing",.58*root.getWorldTransform().getScale(new pc.Vec3()).y);root.enabled=true;this.visible=true;this.mode=frame.mode;
  }
  /** Private comparison only; never changes recorded motion or equipment. @param {'shader'|'particles'} style */
  setStyle(style){if(!["shader","particles"].includes(style))throw new TypeError("ghost_style_invalid");this.style=style;this.body?.setStyle(style);}
  /** Concrete posed body handles for private studio framing, not diagnostic serialization. */
  get bodyEntity(){return this.body?.entity??null;}
  get bodyInstance(){return this.body?.instance??null;}
  /** Absolute original song time; pause/seek is deterministic, no effect timer. @param {number} songMs */
  setEffectTime(songMs){if(typeof songMs!=="number"||!Number.isFinite(songMs)||songMs<0)throw new TypeError("ghost_effect_time_invalid");this.effectTimeMs=songMs;this.body?.setEffectTime(songMs);}
  hide(){if(this.root)this.root.enabled=false;this.visible=false;this.mode=null;}
  describe(){const offset=this.root?.getLocalPosition();return Object.freeze({visible:this.visible,mode:this.mode,actorCount:this.visible?1:0,pooledActorCount:this.root?1:0,meshCount:this.meshes.length+(this.body?.meshes.length??0),materialCount:(this.material?1:0)+(this.body?1:0),pooledPartCount:this.parts.length,visiblePartCount:this.visible?this.parts.filter(p=>p.enabled&&p.render).length+1:0,style:this.style,effectTimeMs:this.effectTimeMs,bodyDrawCalls:this.visible?1:0,bodyTriangleCount:this.body&&this.style==="shader"?ghostBodySurface.indices.length/3:0,bodyPointCount:this.body&&this.style==="particles"?ghostBodySurface.points.positions.length/3:0,bodyVertexCount:this.body?(this.style==="shader"?ghostBodySurface.positions.length/3:ghostBodySurface.points.positions.length/3):0,bodyBoneCount:this.body?16:0,bodyTextureCount:0,presentationOffsetWorldUnits:offset?Object.freeze({x:offset.x,y:offset.y,z:offset.z}):presentationOffset,presentationScale});}
  destroy(){this.offDeviceLost?.();this.offDeviceLost=null;this.hide();this.body?.destroy();this.body=null;this.root?.destroy();this.root=null;for(const mesh of this.meshes)mesh.destroy();this.material?.destroy();this.material=null;this.meshes=[];this.parts=[];this.wrists=[];this.effectTimeMs=0;}
  /** Host has already destroyed its graphics resources. Drop references only. */
  forget(){this.offDeviceLost?.();this.offDeviceLost=null;this.root=null;this.material=null;this.body=null;this.meshes=[];this.parts=[];this.wrists=[];this.visible=false;this.mode=null;this.effectTimeMs=0;}
}
