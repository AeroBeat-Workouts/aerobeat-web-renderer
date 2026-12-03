// @ts-check
import * as pc from "playcanvas";
import { judgeToPresentationPoint } from "@aerobeat/web-contracts/equipment-contracts";
import { isResolvedEquipmentPose, isNormalizedEquipmentQuaternion } from "@aerobeat/web-contracts/equipment-pose-contracts";

/** @typedef {Readonly<{mode:'flow'|'boxing',head:Readonly<{x:number,y:number,z:number,orientation?:Readonly<{x:number,y:number,z:number,w:number}>}>,equipmentPoses:ReadonlyArray<import('@aerobeat/web-contracts/equipment-pose-contracts').AeroResolvedEquipmentPose>,opacity:number}>} GhostFrame */
// Presentation-only companion placement, independent of recording/calibration and all judge geometry.
const presentationOffset=Object.freeze({x:-3.3,y:-.3,z:-1.5});
// Calibrated XR eyes sit much closer than the flat camera; retain the same lateral lane gap.
const xrPresentationOffset=Object.freeze({x:-3.3,y:-.3,z:-4.5});
const presentationScale=.6;
/** @param {unknown} value @param {string[]} keys */
function exact(value,keys){return typeof value==="object"&&value!==null&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));}
/** Copy caller data; no retained recording, score, target, collision or media state. @param {unknown} value @returns {GhostFrame|null} */
export function normalizeGhostFrame(value){
  if(value===null)return null;
  const frame=/** @type {GhostFrame} */(value);
  if(!exact(frame,["mode","head","equipmentPoses","opacity"])||!["flow","boxing"].includes(frame.mode)||!(exact(frame.head,["x","y","z"])||(exact(frame.head,["x","y","z","orientation"])&&isNormalizedEquipmentQuaternion(frame.head.orientation)))||![frame.head.x,frame.head.y,frame.head.z,frame.opacity].every(v=>typeof v==="number"&&Number.isFinite(v))||frame.opacity<0||frame.opacity>1||!Array.isArray(frame.equipmentPoses)||frame.equipmentPoses.length!==2||!Array.from(frame.equipmentPoses).every(p=>isResolvedEquipmentPose(p)&&p.mode===frame.mode)||new Set(frame.equipmentPoses.map(p=>p.role)).size!==2)throw new TypeError("ghost_frame_invalid");
  return Object.freeze({mode:frame.mode,head:Object.freeze({...frame.head,...(frame.head.orientation?{orientation:Object.freeze({...frame.head.orientation})}:{})}),opacity:frame.opacity,equipmentPoses:Object.freeze(frame.equipmentPoses.map(p=>Object.freeze({...p,anchor:Object.freeze({...p.anchor}),orientation:Object.freeze({...p.orientation}),configIdentity:Object.freeze({...p.configIdentity})})))});
}

/** One render-only actor. All dimensions are presentation/judge WU, not metres.
 * Shared low-poly sphere/cylinder meshes and ONE material; no postprocessing or shadows.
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
    /** @type {(()=>void)|null} */ this.offDeviceLost=null;
  }
  /** @param {pc.AppBase} app @param {pc.Entity} worldRoot */
  create(app,worldRoot){
    const device=app.graphicsDevice,onLost=()=>this.destroy();device.on("devicelost",onLost);app.on("destroy",onLost);this.offDeviceLost=()=>{device.off("devicelost",onLost);app.off("destroy",onLost);};
    const root=new pc.Entity("aero-ghost-visual-only",app);worldRoot.addChild(root);root.setLocalPosition(presentationOffset.x,presentationOffset.y,presentationOffset.z);root.setLocalScale(presentationScale,presentationScale,presentationScale);root.enabled=false;this.root=root;
    const material=new pc.ShaderMaterial({uniqueName:"aero-ghost-rim-bands",attributes:{a_position:pc.SEMANTIC_POSITION,a_normal:pc.SEMANTIC_NORMAL},vertexGLSL:"attribute vec3 a_position;attribute vec3 a_normal;uniform mat4 matrix_model;uniform mat4 matrix_viewProjection;uniform mat3 matrix_normal;varying vec3 vWorld;varying vec3 vNormal;void main(){vec4 world=matrix_model*vec4(a_position,1.0);vWorld=world.xyz;vNormal=normalize(matrix_normal*a_normal);gl_Position=matrix_viewProjection*world;}",fragmentGLSL:"precision highp float;uniform vec3 view_position;uniform float u_opacity;uniform float u_bandSpacing;uniform float u_equipment;varying vec3 vWorld;varying vec3 vNormal;void main(){float facing=abs(dot(normalize(vNormal),normalize(view_position-vWorld)));float rim=pow(1.0-facing,1.4);float band=1.0-smoothstep(0.012,0.032,abs(fract(vWorld.y/u_bandSpacing+0.5)-0.5)*0.58);float signal=max(max(rim,band*0.9),u_equipment);gl_FragColor=vec4(mix(vec3(0.07,0.20,0.25),vec3(0.62,1.0,1.0),signal),u_opacity*(0.18+0.82*signal));}"});
    material.blendType=pc.BLEND_NORMAL;material.depthTest=true;material.depthWrite=false;material.cull=pc.CULLFACE_BACK;material.setParameter("u_equipment",0);this.material=material;
    const sphere=pc.createSphere(app.graphicsDevice,{radius:.5,latitudeBands:6,longitudeBands:8}),cylinder=pc.createCylinder(app.graphicsDevice,{radius:.5,height:1,heightSegments:1,capSegments:8});this.meshes=[sphere,cylinder];
    /** @param {string} name @param {pc.Entity} parent @param {pc.Mesh} mesh */
    const part=(name,parent,mesh)=>{const entity=new pc.Entity(name,app);parent.addChild(entity);const instance=new pc.MeshInstance(mesh,material,entity);instance.castShadow=false;instance.receiveShadow=false;entity.addComponent("render",{castShadows:false,receiveShadows:false});if(entity.render)entity.render.meshInstances=[instance];this.parts.push(entity);return entity;};
    // Head, neck, torso, hips, two legs/feet, and two three-segment inferred arms.
    for(const name of ["head","neck","torso","hips","left-thigh","left-shin","left-foot","right-thigh","right-shin","right-foot","left-upper-arm","left-forearm","left-hand","right-upper-arm","right-forearm","right-hand"])part(`ghost-${name}`,root,sphere);
    for(const role of ["left","right"]){const wrist=new pc.Entity(`ghost-${role}-equipment`,app);root.addChild(wrist);this.wrists.push(wrist);part(`ghost-${role}-hilt`,wrist,cylinder);part(`ghost-${role}-blade`,wrist,cylinder);part(`ghost-${role}-glove`,wrist,sphere);}
    // Thin held equipment needs a readable cyan core at assembly's 0.65 opacity cap.
    // Per-instance uniform, still the same single material/program and no extra geometry.
    for(const entity of this.parts.slice(16))entity.render?.meshInstances[0].setParameter("u_equipment",.75);
  }
  /** @param {number} index @param {number[]} p @param {number[]} scale */
  pose(index,p,scale){const entity=this.parts[index];entity.setLocalPosition(p[0],p[1],p[2]);entity.setLocalScale(scale[0],scale[1],scale[2]);entity.setLocalRotation(0,0,0,1);}
  /** Capsule-like ellipsoid connecting inferred joints. @param {number} index @param {number[]} a @param {number[]} b @param {number} width */
  limb(index,a,b,width){const delta=new pc.Vec3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),length=delta.length();this.pose(index,a.map((v,i)=>(v+b[i])/2),[width,length+width*.3,width]);if(length>1e-8)this.parts[index].setLocalRotation(new pc.Quat().setFromDirections(pc.Vec3.UP,delta.normalize()));}
  /** @param {pc.AppBase} app @param {pc.Entity} worldRoot @param {GhostFrame} frame */
  setFrame(app,worldRoot,frame){
    if(frame.opacity===0){this.hide();return;}
    if(!this.root)this.create(app,worldRoot);
    const root=/** @type {pc.Entity} */(this.root),material=/** @type {pc.ShaderMaterial} */(this.material),h=judgeToPresentationPoint(frame.head),x=h.x,y=h.y,z=frame.head.z;
    const offset=app.xr?.active?xrPresentationOffset:presentationOffset;
    root.setLocalPosition(offset.x,offset.y,offset.z);
    // Fixed neutral proportions preserve the 1-WU grid pitch; no claim of tracked legs.
    this.pose(0,[x,y,z],[.40,.52,.34]);if(frame.head.orientation){const q=frame.head.orientation;this.parts[0].setLocalRotation(q.x,q.y,q.z,q.w);}this.pose(1,[x,y-.36,z],[.20,.22,.20]);this.pose(2,[x,y-.87,z],[.78,.90,.36]);this.pose(3,[x,y-1.47,z],[.60,.38,.36]);
    for(let side=0;side<2;side++){
      const sign=side===0?-1:1,hip=[x+sign*.19,y-1.55,z],knee=[x+sign*.22,y-2.22,z],ankle=[x+sign*.24,y-2.95,z];
      this.limb(4+side*3,hip,knee,.26);this.limb(5+side*3,knee,ankle,.20);this.pose(6+side*3,[ankle[0],ankle[1]-.12,z-.10],[.26,.20,.48]);
      const p=frame.equipmentPoses.find(p=>p.role===(side===0?"left_wrist":"right_wrist"));if(!p)continue;
      const anchor=judgeToPresentationPoint(p.anchor),hand=[anchor.x,anchor.y,p.anchor.z],shoulder=[x+sign*.43,y-.57,z],elbow=[(shoulder[0]+hand[0])/2+sign*.12,(shoulder[1]+hand[1])/2-.18,(z+hand[2])/2];
      this.limb(10+side*3,shoulder,elbow,.19);this.limb(11+side*3,elbow,hand,.16);this.pose(12+side*3,hand,[.19,.23,.19]);
      const wrist=this.wrists[side];wrist.setLocalPosition(hand[0],hand[1],hand[2]);wrist.setLocalScale(p.scale,p.scale,p.scale);wrist.setLocalRotation(p.orientation.x,p.orientation.y,p.orientation.z,p.orientation.w);
      const start=16+side*3,hilt=this.parts[start],blade=this.parts[start+1],glove=this.parts[start+2];hilt.enabled=true;blade.enabled=frame.mode==="flow";glove.enabled=frame.mode==="boxing";
      hilt.setLocalPosition(.09,0,0);hilt.setLocalScale(.06,.18,.06);hilt.setLocalEulerAngles(0,0,-90);blade.setLocalPosition(.465,0,0);blade.setLocalScale(.048,.57,.048);blade.setLocalEulerAngles(0,0,-90);
      if(frame.mode==="boxing"){hilt.setLocalPosition(0,0,.20);hilt.setLocalScale(.32,.16,.32);hilt.setLocalEulerAngles(90,0,0);}
      glove.setLocalPosition(0,0,-.05);glove.setLocalScale(.48,.42,.58);
    }
    material.setParameter("u_opacity",frame.opacity);material.setParameter("u_bandSpacing",.58*root.getWorldTransform().getScale(new pc.Vec3()).y);root.enabled=true;this.visible=true;this.mode=frame.mode;
  }
  hide(){if(this.root)this.root.enabled=false;this.visible=false;this.mode=null;}
  describe(){const offset=this.root?.getLocalPosition();return Object.freeze({visible:this.visible,mode:this.mode,actorCount:this.visible?1:0,pooledActorCount:this.root?1:0,meshCount:this.meshes.length,materialCount:this.material?1:0,pooledPartCount:this.parts.length,visiblePartCount:this.visible?this.parts.filter(p=>p.enabled).length:0,presentationOffsetWorldUnits:offset?Object.freeze({x:offset.x,y:offset.y,z:offset.z}):presentationOffset,presentationScale});}
  destroy(){this.offDeviceLost?.();this.offDeviceLost=null;this.hide();this.root?.destroy();this.root=null;for(const mesh of this.meshes)mesh.destroy();this.material?.destroy();this.material=null;this.meshes=[];this.parts=[];this.wrists=[];}
  /** Host has already destroyed its graphics resources. Drop references only. */
  forget(){this.offDeviceLost?.();this.offDeviceLost=null;this.root=null;this.material=null;this.meshes=[];this.parts=[];this.wrists=[];this.visible=false;this.mode=null;}
}
