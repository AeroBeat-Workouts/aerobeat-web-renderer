// @ts-check
import * as pc from "playcanvas";
import { ghostBodySurface } from "./ghost-body.js";
import { standardSkinPalette } from './ghost-standard-skin.js';

// Both treatments execute the same four-weight skin on the GPU. These matrices
// come from legacy actor part nodes or the opt-in authored glTF hierarchy.
const vertexGLSL=`
attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec4 aJoints;
attribute vec4 aWeights;
uniform mat4 matrix_model;
uniform mat4 matrix_viewProjection;
uniform mat4 uBones[32];
uniform float uEffectTime;
varying float vShimmer;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vRest;
void main(void){
  mat4 skin=uBones[int(aJoints.x)]*aWeights.x+uBones[int(aJoints.y)]*aWeights.y+uBones[int(aJoints.z)]*aWeights.z+uBones[int(aJoints.w)]*aWeights.w;
  vec4 p=matrix_model*skin*vec4(aPosition,1.0);
  mat3 m=mat3(matrix_model*skin);
  // Cofactor normal transform preserves smooth normals under calibrated scales.
  vec3 n=cross(m[1],m[2])*aNormal.x+cross(m[2],m[0])*aNormal.y+cross(m[0],m[1])*aNormal.z;
  vNormal=dot(n,n)>1e-12?normalize(n):vec3(0.0,1.0,0.0);vWorld=p.xyz;vRest=aPosition;
  gl_Position=matrix_viewProjection*p;
  // Quiet spatial light flow, not pose jitter. Absolute song time freezes on pause.
  vShimmer=sin(aPosition.y*7.0+aPosition.x*4.0-uEffectTime*2.2);
  gl_PointSize=clamp(28.0/max(.5,gl_Position.w),2.5,5.25)*(1.0+.035*vShimmer);
}`;
const fragmentGLSL=`
precision highp float;
uniform float uOpacity;
uniform float uParticles;
uniform float uSolidMask;
uniform float uMesh;
uniform vec3 view_position;
varying float vShimmer;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vRest;
void main(void){
  // Diagnostic silhouette uses this exact production skin/triangles, not a proxy.
  if(uSolidMask>.5){gl_FragColor=vec4(1.0);return;}
  float coverage=1.0;
  vec3 n=normalize(vNormal),v=normalize(view_position-vWorld);
  // Private solid-mesh review: same skin, no contour seams or animated effect.
  if(uMesh>.5){gl_FragColor=vec4(vec3(.12,.85,.92)*(.35+.65*abs(dot(n,normalize(vec3(.4,.7,.6))))),1.0);return;}
  float rim=pow(1.0-abs(dot(n,v)),2.4);
  // Sparse contour seams echo B's cyan suit lines without textures or time.
  float chest=abs(vRest.y-(2.10+.22*cos(vRest.x*7.0)));
  float side=abs(abs(vRest.x)-(.23+.06*sin(vRest.y*3.0)));
  float seams=(1.0-smoothstep(.009,.024,min(chest,side)))*step(1.42,vRest.y)*step(vRest.y,2.48);
  vec3 base=vec3(.028,.095,.115),cyan=vec3(.20,.94,1.0);
  vec3 color=mix(base,cyan,clamp(.18+rim*.82+seams*.65+uParticles*.50,0.0,1.0));
  if(uParticles>.5){
    float r=length(gl_PointCoord-vec2(.5));if(r>.5)discard;
    coverage=1.0-smoothstep(.35,.50,r);
    // Bright center plus a dark cyan edge survives the actual bright-water world.
    // This is one textureless point, not another pass or an offset particle layer.
    color=mix(vec3(.015,.16,.21),vec3(.78,.98,1.0),1.0-smoothstep(.25,.40,r));
  }
  color*=1.0+uParticles*.06*vShimmer;
  gl_FragColor=vec4(color,min(1.0,uOpacity*(1.0+.25*uParticles))*coverage);
}`;

/** One pooled body mesh instance; switching styles never draws both bodies. */
export class GhostBodyRender {
  /** @param {pc.GraphicsDevice} device @param {pc.Entity} root @param {pc.AppBase} app
   * @param {import('./ghost-body-import.js').GhostSurface} [surface] */
  constructor(device,root,app,surface=ghostBodySurface){
    this.surface=surface;
    this.positions=surface.positions;this.normals=surface.normals;
    /** @type {'flow'|'boxing'|null} */ this.handMode=null;
    this.morphWeights=new Float32Array(surface.morphTargets?.length??0);
    this.morphRevision=0;
    /** @type {'shader'|'particles'|'mesh'} */ this.style="shader";
    this.solidMask=false;
    this.palette=new Float32Array(32*16);
    /** @type {string|null} */ this.bodyPose=null;
    this.opacity=1;
    this.inverseBind=Array.from({length:surface.inverseBindMatrices.length/16},(_,i)=>new pc.Mat4().set(Array.from(surface.inverseBindMatrices.subarray(i*16,i*16+16))));
    this.scratch=new pc.Mat4();
    this.localBounds=new pc.BoundingBox();this.boundsValid=false;this.boundsRevision=0;
    this.meshes=[surface,surface.points].map((surface,index)=>{
      const mesh=new pc.Mesh(device);mesh.setPositions(surface.positions);mesh.setNormals(surface.normals);
      mesh.setVertexStream(pc.SEMANTIC_ATTR8,surface.joints,4,surface.joints.length/4,pc.TYPE_UINT8);
      mesh.setVertexStream(pc.SEMANTIC_ATTR9,surface.weights,4);
      if(index===0)mesh.setIndices(this.surface.indices);
      mesh.update(index===0?pc.PRIMITIVE_TRIANGLES:pc.PRIMITIVE_POINTS);return mesh;
    });
    this.material=new pc.ShaderMaterial({uniqueName:"aerobeat-ghost-contour-v1",attributes:{aPosition:pc.SEMANTIC_POSITION,aNormal:pc.SEMANTIC_NORMAL,aJoints:pc.SEMANTIC_ATTR8,aWeights:pc.SEMANTIC_ATTR9},vertexGLSL,fragmentGLSL});
    this.material.blendType=pc.BLEND_NORMAL;this.material.depthWrite=false;this.material.depthTest=true;this.material.cull=pc.CULLFACE_NONE;
    this.material.setParameter("uBones[0]",this.palette);this.material.setParameter("uOpacity",1);this.material.setParameter("uParticles",0);this.material.setParameter("uSolidMask",0);this.material.setParameter("uMesh",0);this.setEffectTime(0);
    this.instance=new pc.MeshInstance(this.meshes[0],this.material);
    // Custom local bounds below mirror the GPU skin, not the static bind mesh.
    this.instance.cull=true;this.instance.castShadow=false;this.instance.receiveShadow=false;
    this.entity=new pc.Entity("GhostContourBody",app);this.entity.addComponent("render",{meshInstances:[this.instance],castShadows:false,receiveShadows:false});root.addChild(this.entity);
    if(surface.standardRig)this.setBodyPose(null);
  }
  /** @param {'shader'|'particles'|'mesh'} style */
  setStyle(style){
    if(!['shader','particles','mesh'].includes(style))throw new TypeError('ghost_style_invalid');
    this.style=style;this.instance.mesh=this.meshes[!this.solidMask&&style==='particles'?1:0];
    this.material.setParameter('uParticles',!this.solidMask&&style==='particles'?1:0);
    this.material.setParameter('uMesh',style==='mesh'?1:0);
    this.material.depthWrite=this.solidMask||style==='mesh';
    this.material.blendType=style==='mesh'?pc.BLEND_NONE:pc.BLEND_NORMAL;
  }
  /** White opaque actual triangle skin, never a second draw or proxy. @param {boolean} enabled */
  setSolidMask(enabled){this.solidMask=enabled;this.material.setParameter("uSolidMask",enabled?1:0);this.setStyle(this.style);}
  /** Absolute caller-owned song clock only. @param {number} songMs */
  setEffectTime(songMs){this.material.setParameter("uEffectTime",songMs/1000);}
  /** Direct production review seam; no actor/native16 fixture is required.
   * Null restores rest and zero scene placement. @param {string|null} name */
  setBodyPose(name){
    const rig=this.surface.standardRig;
    if(!rig||(name!==null&&!Object.hasOwn(rig.clips,name)))throw new TypeError('ghost_body_pose_invalid');
    this.bodyPose=name;
    this.setHandMode(name===null?null:name==='Flow'?'flow':'boxing');
    const placement=name===null?[0,0,0]:rig.clipRootTranslations[name];
    this.entity.setLocalPosition(placement[0],placement[1],placement[2]);
    this.update([],this.opacity);
  }
  /** Static mesh-space deltas are resolved only on mode changes, BEFORE the
   * unchanged GPU bone skin. Mesh, shader and points share the same streams.
   * @param {'flow'|'boxing'|null} mode */
  setHandMode(mode){
    if(mode!==null&&mode!=='flow'&&mode!=='boxing')throw new TypeError('ghost_hand_mode_invalid');
    const targets=this.surface.morphTargets;
    if(!targets||mode===this.handMode)return;
    const name=mode===null?null:mode==='flow'?'grip':'fist';
    this.morphWeights.fill(0);
    this.positions=this.surface.positions;this.normals=this.surface.normals;
    if(name!==null){
      const index=targets.findIndex(target=>target.name===name),target=targets[index];
      this.morphWeights[index]=1;
      this.positions=this.surface.positions.map((v,i)=>v+target.positions[i]);
      this.normals=this.surface.normals.map((v,i)=>v+target.normals[i]);
      for(let i=0;i<this.normals.length;i+=3){
        const length=Math.hypot(this.normals[i],this.normals[i+1],this.normals[i+2]);
        for(let k=0;k<3;k++)this.normals[i+k]/=length;
      }
    }
    this.meshes.forEach((mesh,index)=>{
      mesh.setPositions(this.positions);mesh.setNormals(this.normals);
      mesh.update(index===0?pc.PRIMITIVE_TRIANGLES:pc.PRIMITIVE_POINTS);
    });
    this.handMode=mode;this.morphRevision++;this.boundsValid=false;
  }
  /** @param {pc.Entity[]} parts @param {number} opacity */
  update(parts,opacity){
    this.opacity=opacity;
    let changed=!this.boundsValid;
    const rig=this.surface.standardRig;
    const authored=rig?standardSkinPalette(rig,this.surface.inverseBindMatrices,this.bodyPose).palette:null;
    for(let i=0;i<this.inverseBind.length;i++){
      if(!authored)this.scratch.mul2(parts[i].getLocalTransform(),this.inverseBind[i]);
      for(let j=0;j<16;j++){const index=i*16+j,v=authored?authored[index]:this.scratch.data[j];if(this.palette[index]!==v)changed=true;this.palette[index]=v;}
    }
    if(changed)this.updateBounds();
    this.material.setParameter("uBones[0]",this.palette);this.material.setParameter("uOpacity",opacity);
  }
  // CPU bounds only, never another pose solver or position upload. Vertices use
  // exactly the same palette/weights as GPU triangles and point samples. Cached
  // during paused/unchanged poses; world transform is applied by MeshInstance.
  updateBounds(){
    const {joints:j,weights:w}=this.surface,p=this.positions,m=this.palette;
    let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
    for(let i=0;i<p.length/3;i++){
      const x=p[i*3],y=p[i*3+1],z=p[i*3+2];let px=0,py=0,pz=0;
      for(let k=0;k<4;k++){const n=i*4+k,b=j[n]*16,a=w[n];px+=a*(m[b]*x+m[b+4]*y+m[b+8]*z+m[b+12]);py+=a*(m[b+1]*x+m[b+5]*y+m[b+9]*z+m[b+13]);pz+=a*(m[b+2]*x+m[b+6]*y+m[b+10]*z+m[b+14]);}
      minX=Math.min(minX,px);minY=Math.min(minY,py);minZ=Math.min(minZ,pz);maxX=Math.max(maxX,px);maxY=Math.max(maxY,py);maxZ=Math.max(maxZ,pz);
    }
    this.localBounds.center.set((minX+maxX)/2,(minY+maxY)/2,(minZ+maxZ)/2);
    // Small conservative padding includes the soft dot footprint for framing.
    this.localBounds.halfExtents.set((maxX-minX)/2+.04,(maxY-minY)/2+.04,(maxZ-minZ)/2+.04);
    this.instance.setCustomAabb(this.localBounds);this.boundsValid=true;this.boundsRevision++;
  }
  destroy(){
    // Drop the instance reference first: entity teardown otherwise destroys its
    // selected mesh implicitly, then our two owned meshes would destroy it twice.
    this.instance.mesh=null;this.entity.destroy();for(const mesh of this.meshes)mesh.destroy();this.material.destroy();
  }
}
