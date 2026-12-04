// @ts-check
import * as pc from "playcanvas";
import { solveGhostArm } from "./ghost-pose.js";
import { judgeToPresentationPoint } from "@aerobeat/web-contracts/equipment-contracts";
import { isResolvedEquipmentPose, isNormalizedEquipmentQuaternion } from "@aerobeat/web-contracts/equipment-pose-contracts";

/** @typedef {Readonly<{mode:'flow'|'boxing',head:Readonly<{x:number,y:number,z:number,orientation?:Readonly<{x:number,y:number,z:number,w:number}>}>,equipmentPoses:ReadonlyArray<import('@aerobeat/web-contracts/equipment-pose-contracts').AeroResolvedEquipmentPose>,opacity:number}>} GhostFrame */
// Presentation-only companion placement, independent of recording/calibration and all judge geometry.
// Retain the reviewed placement; real-size flat/XR fit is checked by assembly.
const presentationOffset=Object.freeze({x:-3.3,y:-.3,z:-4.5});
const presentationScale=1;

/** Small closed eight-sided ring mesh. Front is local -Z, as with tracked head orientation.
 * @param {pc.GraphicsDevice} device @param {number[][]} rings */
function silhouetteMesh(device,rings){
  const positions=[],indices=[];
  for(const [y,width,depth,nose=0] of rings)for(let i=0;i<8;i++){
    const angle=i*Math.PI/4;
    positions.push(Math.sin(angle)*width,y,-Math.cos(angle)*depth-(i===0?nose:0));
  }
  for(let r=0;r<rings.length-1;r++)for(let i=0;i<8;i++){
    const a=r*8+i,b=r*8+(i+1)%8,c=b+8,d=a+8;
    indices.push(a,c,b,a,d,c);
  }
  // End caps share the small mesh; no extra material or face decal.
  for(let i=1;i<7;i++){indices.push(0,i,i+1);const top=(rings.length-1)*8;indices.push(top,top+i+1,top+i);}
  const mesh=new pc.Mesh(device);mesh.setPositions(positions);mesh.setNormals(pc.calculateNormals(positions,indices));mesh.setIndices(indices);mesh.update();return mesh;
}
const clampLean=(v)=>Math.max(-.22,Math.min(.22,v));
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
 * Four shared low-poly meshes and ONE material; no postprocessing or shadows.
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
    const sphere=pc.createSphere(app.graphicsDevice,{radius:.5,latitudeBands:6,longitudeBands:8}),cylinder=pc.createCylinder(app.graphicsDevice,{radius:.5,height:1,heightSegments:1,capSegments:8});
    const torso=silhouetteMesh(device,[[-.5,.34,.38],[-.1,.39,.46],[.3,.5,.5],[.5,.42,.40]]);
    const head=silhouetteMesh(device,[[-.5,.22,.32],[-.28,.40,.43],[.05,.48,.46,.16],[.32,.46,.46],[.5,.28,.32]]);
    this.meshes=[sphere,cylinder,torso,head];
    /** @param {string} name @param {pc.Entity} parent @param {pc.Mesh} mesh */
    const part=(name,parent,mesh)=>{const entity=new pc.Entity(name,app);parent.addChild(entity);const instance=new pc.MeshInstance(mesh,material,entity);instance.castShadow=false;instance.receiveShadow=false;entity.addComponent("render",{castShadows:false,receiveShadows:false});if(entity.render)entity.render.meshInstances=[instance];this.parts.push(entity);return entity;};
    // Connected tapered trunk, shaped jaw/nose (no face graphic), cylindrical limbs.
    const names=["head","neck","torso","hips","left-thigh","left-shin","left-foot","right-thigh","right-shin","right-foot","left-upper-arm","left-forearm","left-hand","right-upper-arm","right-forearm","right-hand"];
    for(const [i,name] of names.entries())part(`ghost-${name}`,root,i===0?head:i===2||i===3?torso:[1,4,5,7,8,10,11,13,14].includes(i)?cylinder:sphere);
    for(const role of ["left","right"]){const wrist=new pc.Entity(`ghost-${role}-equipment`,app);root.addChild(wrist);this.wrists.push(wrist);part(`ghost-${role}-hilt`,wrist,cylinder);part(`ghost-${role}-blade`,wrist,cylinder);part(`ghost-${role}-glove`,wrist,sphere);}
    // Thin held equipment needs a readable cyan core at assembly's 0.65 opacity cap.
    // Per-instance uniform, still the same single material/program and no extra geometry.
    for(const entity of this.parts.slice(16))entity.render?.meshInstances[0].setParameter("u_equipment",.75);
  }
  /** @param {number} index @param {number[]} p @param {number[]} scale */
  pose(index,p,scale){const entity=this.parts[index];entity.setLocalPosition(p[0],p[1],p[2]);entity.setLocalScale(scale[0],scale[1],scale[2]);entity.setLocalRotation(0,0,0,1);}
  /** Unit cylinder connecting inferred joints without length padding/stretch. @param {number} index @param {number[]} a @param {number[]} b @param {number} width */
  limb(index,a,b,width){const delta=new pc.Vec3(b[0]-a[0],b[1]-a[1],b[2]-a[2]),length=delta.length();this.pose(index,a.map((v,i)=>v+(b[i]-v)/2),[width,length,width]);if(length>1e-8)this.parts[index].setLocalRotation(new pc.Quat().setFromDirections(pc.Vec3.UP,delta.normalize()));}
  /** @param {pc.AppBase} app @param {pc.Entity} worldRoot @param {GhostFrame} frame */
  setFrame(app,worldRoot,frame){
    if(frame.opacity===0){this.hide();return;}
    if(!this.root)this.create(app,worldRoot);
    const root=/** @type {pc.Entity} */(this.root),material=/** @type {pc.ShaderMaterial} */(this.material),h=judgeToPresentationPoint(frame.head),x=h.x,y=h.y,z=frame.head.z;
    // ~3.43 WU neutral full height, unshrunk. Body/legs are cosmetic inference.
    // Pelvis follows head translation but lags its displacement/tilt spatially, not in time.
    const up=frame.head.orientation?new pc.Quat(frame.head.orientation.x,frame.head.orientation.y,frame.head.orientation.z,frame.head.orientation.w).transformVector(pc.Vec3.UP):pc.Vec3.UP;
    const leanX=clampLean(x*.18+up.x*.18),leanZ=clampLean((z-.2)*.25+up.z*.18);
    const chest=[x-leanX*.15,y-.44,z-leanZ*.15],waist=[x-leanX*.85,y-1.36,z-leanZ*.85];
    this.pose(0,[x,y,z],[.42,.52,.38]);if(frame.head.orientation){const q=frame.head.orientation;this.parts[0].setLocalRotation(q.x,q.y,q.z,q.w);}
    this.limb(1,[x,y-.24,z],chest,.18);
    this.limb(2,waist,chest,.86);this.parts[2].setLocalScale(.86,Math.hypot(...chest.map((v,i)=>v-waist[i])),.42);
    this.pose(3,[x-leanX,y-1.49,z-leanZ],[.74,.34,.44]);this.parts[3].setLocalEulerAngles(0,0,180);
    for(let side=0;side<2;side++){
      const sign=side===0?-1:1,hip=[x-leanX+sign*.20,y-1.59,z-leanZ],knee=[x-leanX*.8+sign*.22,y-2.23,z-leanZ*.8-.06],ankle=[x-leanX*.65+sign*.24,y-2.95,z-leanZ*.65];
      this.limb(4+side*3,hip,knee,.25);this.limb(5+side*3,knee,ankle,.19);this.pose(6+side*3,[ankle[0],ankle[1]-.12,ankle[2]-.10],[.25,.20,.46]);
      const p=frame.equipmentPoses.find(p=>p.role===(side===0?"left_wrist":"right_wrist"));if(!p)continue;
      const anchor=judgeToPresentationPoint(p.anchor),shoulder=[chest[0]+sign*.39,y-.55,chest[2]];
      // Retarget only this cosmetic hand/equipment when unreachable. Never change caller poses.
      const {hand,elbow}=solveGhostArm(shoulder,[anchor.x,anchor.y,p.anchor.z],sign);
      this.limb(10+side*3,shoulder,elbow,.18);this.limb(11+side*3,elbow,hand,.145);this.pose(12+side*3,hand,[.18,.22,.18]);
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
