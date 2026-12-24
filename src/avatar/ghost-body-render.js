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
attribute vec2 aUv0;
uniform mat4 matrix_model;
uniform mat4 matrix_viewProjection;
uniform mat4 uBones[32];
uniform float uEffectTime;
uniform vec4 uPropScale;
varying float vShimmer;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vRest;
varying vec2 vUv;
void main(void){
  vUv=aUv0;
  mat4 skin=uBones[int(aJoints.x)]*aWeights.x+uBones[int(aJoints.y)]*aWeights.y+uBones[int(aJoints.z)]*aWeights.z+uBones[int(aJoints.w)]*aWeights.w;
  // Rigid equipment may rescale about its rest joint pivot (xyz) by w; 1 = none.
  vec3 local=uPropScale.xyz+(aPosition-uPropScale.xyz)*uPropScale.w;
  vec4 p=matrix_model*skin*vec4(local,1.0);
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
uniform float uTextured;
uniform vec4 uBaseColorFactor;
uniform vec3 uAvatarRgb;
uniform float uClothMask;
// Rebuild hue from the picker, retaining painted value and surface detail.
// Limit dye to diffuse fabric: dark trim, saturated insignia and metal stay original.
vec3 dyeFabric(vec3 source,float metal){
  float peak=max(source.r,max(source.g,source.b));
  float chroma=(peak-min(source.r,min(source.g,source.b)))/max(.0001,peak);
  float mask=uClothMask*smoothstep(.008,.045,peak)*(1.0-smoothstep(.28,.55,chroma))*(1.0-smoothstep(.18,.52,metal));
  vec3 dye=pow(uAvatarRgb,vec3(2.2));
  float value=dot(source,vec3(.2126,.7152,.0722));
  return mix(source,value*mix(vec3(.045),vec3(1.0),dye),mask);
}
uniform vec3 uSurface;
uniform sampler2D uBaseColorMap;
uniform sampler2D uNormalMap;
uniform sampler2D uMetallicRoughnessMap;
uniform sampler2D uEmissiveMap;
uniform vec3 uEmissiveFactor;
uniform float uAlphaBlend;
uniform vec3 view_position;
varying float vShimmer;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vRest;
varying vec2 vUv;
void main(void){
  // Diagnostic silhouette uses this exact production skin/triangles, not a proxy.
  if(uSolidMask>.5){gl_FragColor=vec4(1.0);return;}
  float coverage=1.0;
  vec3 n=normalize(vNormal),v=normalize(view_position-vWorld);
  // Textured athlete: glTF base colour (sRGB) x factor, tangent-space normal map
  // on a derivative frame (no exporter tangents), metallic/roughness from B/G.
  if(uTextured>.5){
    vec4 albedo=texture2D(uBaseColorMap,vUv);albedo.rgb=pow(albedo.rgb,vec3(2.2));albedo*=uBaseColorFactor;
    vec3 dp1=dFdx(vWorld),dp2=dFdy(vWorld);vec2 duv1=dFdx(vUv),duv2=dFdy(vUv);
    float det=duv1.x*duv2.y-duv1.y*duv2.x,handed=det<0.0?-1.0:1.0;
    // Mirrored UV islands flip the tangent frame; degenerate UVs fall back to the geometric normal below.
    vec3 t=(dp1*duv2.y-dp2*duv1.y)*handed,b=(dp2*duv1.x-dp1*duv2.x)*handed;float scale=inversesqrt(max(max(dot(t,t),dot(b,b)),1e-20));
    vec3 tn=texture2D(uNormalMap,vUv).xyz*2.0-1.0;tn.xy*=uSurface.z;
    if(!gl_FrontFacing)n=-n;
    vec3 mapped=normalize(mat3(t*scale,b*scale,n)*tn);if(dot(mapped,mapped)>0.0&&abs(det)>1e-12)n=mapped;
    vec2 mr=texture2D(uMetallicRoughnessMap,vUv).bg;float metallic=mr.x*uSurface.x,rough=clamp(mr.y*uSurface.y,.04,1.0);
    vec3 key=normalize(vec3(.4,.8,.6)),fill=normalize(vec3(-.6,.3,-.5)),h=normalize(key+v);
    albedo.rgb=dyeFabric(albedo.rgb,metallic);
    vec3 diffuse=albedo.rgb*(1.0-metallic);
    float spec=pow(max(dot(n,h),0.0),2.0/(rough*rough*rough*rough+.001))*(1.0-rough)*.5;
    vec3 f0=mix(vec3(.04),albedo.rgb,metallic);
    vec3 emissive=pow(texture2D(uEmissiveMap,vUv).rgb,vec3(2.2))*uEmissiveFactor;
    vec3 lit=diffuse*(.28+.85*max(dot(n,key),0.0)+.30*max(dot(n,fill),0.0))+f0*spec*2.0+emissive;
    gl_FragColor=vec4(pow(lit,vec3(1.0/2.2)),uOpacity*mix(1.0,albedo.a,uAlphaBlend));return;
  }
  // Keep thin edges and small points visible on teal without rotating the picked hue.
  float luma=dot(uAvatarRgb,vec3(.2126,.7152,.0722));
  vec3 effectRgb=mix(uAvatarRgb,vec3(1.0),max(0.0,.68-luma)/max(.001,1.0-luma));
  if(uMesh>.5){gl_FragColor=vec4(effectRgb*(.72+.28*abs(dot(n,normalize(vec3(.4,.7,.6))))),1.0);return;}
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
    // A darker edge preserves separation between neighboring points.
    color=mix(effectRgb*.55,mix(effectRgb,vec3(1.0),.28),1.0-smoothstep(.25,.40,r));
  }
  color*=1.0+uParticles*.06*vShimmer;
  gl_FragColor=vec4(color,min(1.0,uOpacity*(1.0+.25*uParticles))*coverage);
}`;

/** One pooled body mesh instance; switching styles never draws both bodies. */
export class GhostBodyRender {
  /** @param {pc.GraphicsDevice} device @param {pc.Entity} root @param {pc.AppBase} app
   * @param {import('./ghost-body-import.js').GhostSurface} [surface]
   * @param {import('./ghost-layered-body.js').GhostLayeredBody|null} [layered] Optional outfit; its base replaces `surface`. */
  constructor(device,root,app,surface=ghostBodySurface,layered=null){
    if(layered)surface=layered.base;
    this.surface=surface;this.layered=layered;
    /** @type {{rotations:Record<number,number[]>,rootTranslation:number[],scale:number}|null} */ this.retarget=null;
    /** @type {pc.Texture[]} */ this.textures=[];this.device=device;this.destroyed=false;
    this.positions=surface.positions;this.normals=surface.normals;
    /** @type {'flow'|'boxing'|null} */ this.handMode=null;
    /** @type {'flow'|'boxing'|null} */ this.propMode=null;
    this.morphWeights=new Float32Array(surface.morphTargets?.length??0);
    this.morphRevision=0;
    /** @type {'shader'|'particles'|'mesh'|'textured'} */ this.style="shader";
    this.solidMask=false;
    this.palette=new Float32Array(32*16);
    /** @type {string|null} */ this.bodyPose=null;
    this.opacity=1;
    this.inverseBind=Array.from({length:surface.inverseBindMatrices.length/16},(_,i)=>new pc.Mat4().set(Array.from(surface.inverseBindMatrices.subarray(i*16,i*16+16))));
    this.scratch=new pc.Mat4();
    this.localBounds=new pc.BoundingBox();this.boundsValid=false;this.boundsRevision=0;
    // Every mesh carries UV0 (zeros for untextured legacy surfaces) so one
    // program serves every style; garments are extra triangle meshes only.
    /** @param {{positions:Float32Array,normals:Float32Array,joints:Uint8Array,weights:Float32Array}} data @param {Float32Array|undefined} uvs @param {Uint16Array|Uint32Array|null} indices */
    const build=(data,uvs,indices)=>{
      const mesh=new pc.Mesh(device);mesh.setPositions(data.positions);mesh.setNormals(data.normals);
      mesh.setUvs(0,uvs??new Float32Array(data.positions.length/3*2));
      mesh.setVertexStream(pc.SEMANTIC_ATTR8,data.joints,4,data.joints.length/4,pc.TYPE_UINT8);
      mesh.setVertexStream(pc.SEMANTIC_ATTR9,data.weights,4);
      if(indices)mesh.setIndices(indices);
      mesh.update(indices?pc.PRIMITIVE_TRIANGLES:pc.PRIMITIVE_POINTS);return mesh;
    };
    const props=layered?.props??[];
    this.meshes=[build(surface,surface.uvs,layered?layered.bodyIndices:surface.indices),build(surface.points,surface.uvs,null),...(layered?.layers??[]).map(l=>build(l,l.uvs,l.indices)),...props.map(p=>build(p,p.uvs,p.indices))];
    this.material=new pc.ShaderMaterial({uniqueName:"aerobeat-ghost-contour-v2",attributes:{aPosition:pc.SEMANTIC_POSITION,aNormal:pc.SEMANTIC_NORMAL,aUv0:pc.SEMANTIC_TEXCOORD0,aJoints:pc.SEMANTIC_ATTR8,aWeights:pc.SEMANTIC_ATTR9},vertexGLSL,fragmentGLSL});
    this.material.blendType=pc.BLEND_NORMAL;this.material.depthWrite=false;this.material.depthTest=true;this.material.cull=pc.CULLFACE_NONE;
    this.material.setParameter("uBones[0]",this.palette);this.material.setParameter("uOpacity",1);this.material.setParameter("uParticles",0);this.material.setParameter("uSolidMask",0);this.material.setParameter("uMesh",0);this.material.setParameter("uTextured",0);this.setEffectTime(0);
    // Neutral 1x1 maps until embedded images decode: white albedo, flat normal, MR=1.
    const pixel=(/** @type {number[]} */ rgba)=>{const t=new pc.Texture(device,{width:1,height:1,format:pc.PIXELFORMAT_RGBA8,mipmaps:false});const p=t.lock();if(p)p.set(rgba);t.unlock();this.textures.push(t);return t;};
    this.whiteMap=pixel([255,255,255,255]);
    this.defaultMaps={baseColor:pixel([255,255,255,255]),normal:pixel([128,128,255,255]),metallicRoughness:pixel([255,255,255,255]),emissive:pixel([0,0,0,255])};
    this.material.setParameter('uBaseColorMap',this.defaultMaps.baseColor);this.material.setParameter('uNormalMap',this.defaultMaps.normal);this.material.setParameter('uMetallicRoughnessMap',this.defaultMaps.metallicRoughness);this.material.setParameter('uEmissiveMap',this.defaultMaps.emissive);
    this.material.setParameter('uEmissiveFactor',[0,0,0]);this.material.setParameter('uAlphaBlend',0);this.material.setParameter('uPropScale',[0,0,0,1]);
    this.material.setParameter('uBaseColorFactor',[1,1,1,1]);this.material.setParameter('uSurface',[1,1,1]);
    this.instance=new pc.MeshInstance(this.meshes[0],this.material);
    // Garments: one extra draw each, same material/program and the SAME palette
    // uniform; only their own maps/factors are per-instance parameters.
    this.layerInstances=(layered?.layers??[]).map((_,i)=>new pc.MeshInstance(this.meshes[2+i],this.material));
    // Rigid gear and weighted knee pads share the same palette, one draw each.
    // glTF alphaMode BLEND props (e.g. a translucent saber blade around an opaque
    // core, indexed opaque-first) use one blended clone of the same program.
    this.blendMaterial=props.some(p=>p.material.alphaMode==='BLEND')?this.material.clone():null;
    this.propInstances=props.map((p,i)=>new pc.MeshInstance(this.meshes[2+this.layerInstances.length+i],p.material.alphaMode==='BLEND'&&this.blendMaterial?this.blendMaterial:this.material));
    this.propInstances.forEach((inst,i)=>{if(props[i].material.alphaMode==='BLEND')inst.setParameter('uAlphaBlend',1);});
    /** @type {number[]} */ this.propRatios=props.map(()=>1);
    this.propPivots=props.map(p=>{const b=surface.bindMatrices;return [b[p.slot*16+12],b[p.slot*16+13],b[p.slot*16+14]];});
    this.instances=[this.instance,...this.layerInstances,...this.propInstances];
    [surface,...(layered?.layers??[]),...props].forEach((layer,i)=>{const inst=this.instances[i],m=layer.material;
      // Custom local bounds below mirror the GPU skin, not the static bind mesh.
      inst.cull=true;inst.castShadow=false;inst.receiveShadow=false;
      if(m){inst.setParameter('uBaseColorFactor',m.baseColorFactor);inst.setParameter('uSurface',[m.metallicFactor,m.roughnessFactor,m.normalScale]);if(m.emissiveFactor){inst.setParameter('uEmissiveFactor',m.emissiveFactor);if(!m.maps.emissive)inst.setParameter('uEmissiveMap',this.whiteMap);}}
    });
    this.entity=new pc.Entity("GhostContourBody",app);this.entity.addComponent("render",{meshInstances:this.instances,castShadows:false,receiveShadows:false});root.addChild(this.entity);
    this.mapsReady=this.loadMaps([surface,...(layered?.layers??[]),...props]);
    this.applyPropVisibility();
    if(surface.standardRig)this.setBodyPose(null);
  }
  /** Decode embedded maps where the platform can (browser createImageBitmap);
   * until then, or in Node, the neutral 1x1 defaults remain bound.
   * @param {{material?:import('./ghost-body-import.js').GhostMaterial}[]} layers @returns {Promise<number>} decoded map count */
  async loadMaps(layers){
    if(typeof createImageBitmap!=='function'||typeof Blob!=='function')return 0;
    let decoded=0;
    await Promise.all(layers.map(async(layer,i)=>{
      for(const [key,uniform] of /** @type {const} */([['baseColor','uBaseColorMap'],['normal','uNormalMap'],['metallicRoughness','uMetallicRoughnessMap'],['emissive','uEmissiveMap']])){
        const map=layer.material?.maps[key];if(!map)continue;
        const bitmap=await createImageBitmap(new Blob([new Uint8Array(map.bytes)],{type:map.mimeType}),{imageOrientation:'none',premultiplyAlpha:'none',colorSpaceConversion:'none'});
        if(this.destroyed){bitmap.close();return;}
        const texture=new pc.Texture(this.device,{name:`ghost-${i}-${key}`,width:bitmap.width,height:bitmap.height,format:pc.PIXELFORMAT_RGBA8,mipmaps:true,minFilter:pc.FILTER_LINEAR_MIPMAP_LINEAR,magFilter:pc.FILTER_LINEAR,addressU:pc.ADDRESS_REPEAT,addressV:pc.ADDRESS_REPEAT,anisotropy:4});
        texture.setSource(/** @type {HTMLImageElement} */(/** @type {unknown} */(bitmap)));this.textures.push(texture);this.instances[i].setParameter(uniform,texture);decoded++;
      }
    }));
    return decoded;
  }
  /** @param {'shader'|'particles'|'mesh'|'textured'} style */
  setStyle(style){
    if(!['shader','particles','mesh','textured'].includes(style))throw new TypeError('ghost_style_invalid');
    const points=!this.solidMask&&style==='particles',opaque=style==='mesh'||style==='textured';
    this.style=style;this.instance.mesh=this.meshes[points?1:0];
    // Particles sample the nude master's vertices only: one point draw.
    for(const inst of this.layerInstances)inst.visible=!points;
    this.applyPropVisibility();
    this.material.setParameter('uParticles',points?1:0);
    this.material.setParameter('uMesh',style==='mesh'?1:0);
    this.material.setParameter('uTextured',style==='textured'?1:0);
    this.material.depthWrite=this.solidMask||opaque;
    this.material.blendType=opaque?pc.BLEND_NONE:pc.BLEND_NORMAL;
    if(this.blendMaterial){for(const [k,v] of Object.entries(this.material.parameters))this.blendMaterial.setParameter(k,v.data);this.blendMaterial.blendType=pc.BLEND_NORMAL;this.blendMaterial.depthWrite=true;this.blendMaterial.depthTest=true;this.blendMaterial.cull=pc.CULLFACE_NONE;this.blendMaterial.update();}
  }
  /** Body/clothing mesh submissions per view for the current style. */
  get drawCount(){return 1+(this.instance.mesh===this.meshes[1]?0:this.layerInstances.length);}
  /** Worn-equipment draws for the current mode/style (additional to drawCount). */
  get propDrawCount(){return this.propInstances.filter(i=>i.visible).length;}
  /** Keep equipped triangles visible even on a dot body, in preview and playback. */
  applyPropVisibility(){
    const points=this.instance.mesh===this.meshes[1];
    const mode=this.propMode??this.handMode;
    (this.layered?.props??[]).forEach((p,i)=>{
      const part=this.propInstances[i];
      part.visible=mode?p.modes.includes(mode):p.modes.length===2;
      if(points){
        part.setParameter('uTextured',1);
        part.setParameter('uParticles',0);
      }else{
        part.deleteParameter('uTextured');
        part.deleteParameter('uParticles');
      }
    });
  }
  /** Live gameplay mode for equipment visibility, independent of the authored hand shape.
   * @param {'flow'|'boxing'|null} mode */
  setPropMode(mode){if(this.propMode!==mode){this.propMode=mode;this.applyPropVisibility();}}
  /** Rescale `scale:'equipment'` props about their rest joint so their world size
   * equals the gameplay equipment pose scale despite the ghost body scale.
   * @param {Partial<Record<'LeftHand'|'RightHand',number>>} worldScaleByJoint desired world scale per hand joint */
  setPropEquipmentScale(worldScaleByJoint){
    const body=this.retarget?.scale??1;
    (this.layered?.props??[]).forEach((p,i)=>{
      const want=p.scaleMode==='equipment'?worldScaleByJoint[/** @type {'LeftHand'} */(p.joint)]:undefined;
      const ratio=want===undefined?1:want/body;
      if(this.propRatios[i]!==ratio){this.propRatios[i]=ratio;this.boundsValid=false;}
      this.propInstances[i].setParameter('uPropScale',[...this.propPivots[i],ratio]);
    });
  }
  /** Live recorded-motion pose for the standard rig, or null for rest/clip.
   * An explicit authored clip (`setBodyPose`) wins over this retarget.
   * @param {{rotations:Record<number,number[]>,rootTranslation:number[],scale:number}|null} result */
  setRetarget(result){
    this.retarget=result;
    if(this.bodyPose===null){
      const t=result?.rootTranslation??[0,0,0],k=result?.scale??1;
      this.entity.setLocalPosition(t[0],t[1],t[2]);this.entity.setLocalScale(k,k,k);
    }
  }
  /** White opaque actual triangle skin, never a second draw or proxy. @param {boolean} enabled */
  setSolidMask(enabled){this.solidMask=enabled;this.material.setParameter("uSolidMask",enabled?1:0);this.setStyle(this.style);}
  /** Absolute caller-owned song clock only. @param {number} songMs */
  setEffectTime(songMs){this.material.setParameter("uEffectTime",songMs/1000);this.blendMaterial?.setParameter("uEffectTime",songMs/1000);}
  /** Direct production review seam; no actor/native16 fixture is required.
   * Null restores rest and zero scene placement. @param {string|null} name */
  setBodyPose(name){
    const rig=this.surface.standardRig;
    if(!rig||(name!==null&&!Object.hasOwn(rig.clips,name)))throw new TypeError('ghost_body_pose_invalid');
    this.bodyPose=name;
    this.setHandMode(name===null?null:name==='Flow'?'flow':'boxing');
    const placement=name===null?[0,0,0]:rig.clipRootTranslations[name];
    this.entity.setLocalPosition(placement[0],placement[1],placement[2]);this.entity.setLocalScale(1,1,1);
    if(name===null&&this.retarget)this.setRetarget(this.retarget);
    this.update([],this.opacity);
  }
  /** Static mesh-space deltas are resolved only on mode changes, BEFORE the
   * unchanged GPU bone skin. Mesh, shader and points share the same streams.
   * @param {'flow'|'boxing'|null} mode */
  setHandMode(mode){
    if(mode!==null&&mode!=='flow'&&mode!=='boxing')throw new TypeError('ghost_hand_mode_invalid');
    const targets=this.surface.morphTargets;
    if(mode===this.handMode)return;
    if(!targets){this.handMode=mode;this.applyPropVisibility();return;}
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
    // Only the body's own triangle and point meshes carry the morphed streams;
    // garment and equipment meshes keep their own vertices.
    this.meshes.slice(0,2).forEach((mesh,index)=>{
      mesh.setPositions(this.positions);mesh.setNormals(this.normals);
      mesh.update(index===0?pc.PRIMITIVE_TRIANGLES:pc.PRIMITIVE_POINTS);
    });
    this.handMode=mode;this.morphRevision++;this.boundsValid=false;this.applyPropVisibility();
  }
  /** @param {pc.Entity[]} parts @param {number} opacity */
  update(parts,opacity){
    this.opacity=opacity;
    let changed=!this.boundsValid;
    const rig=this.surface.standardRig;
    const pose=this.bodyPose??(this.retarget?{rotations:this.retarget.rotations}:null);
    const authored=rig?standardSkinPalette(rig,this.surface.inverseBindMatrices,pose).palette:null;
    for(let i=0;i<this.inverseBind.length;i++){
      if(!authored)this.scratch.mul2(parts[i].getLocalTransform(),this.inverseBind[i]);
      for(let j=0;j<16;j++){const index=i*16+j,v=authored?authored[index]:this.scratch.data[j];if(this.palette[index]!==v)changed=true;this.palette[index]=v;}
    }
    if(changed)this.updateBounds();
    this.material.setParameter("uBones[0]",this.palette);this.material.setParameter("uOpacity",opacity);this.blendMaterial?.setParameter("uBones[0]",this.palette);this.blendMaterial?.setParameter("uOpacity",opacity);
  }
  // CPU bounds only, never another pose solver or position upload. Vertices use
  // exactly the same palette/weights as GPU triangles and point samples. Cached
  // during paused/unchanged poses; world transform is applied by MeshInstance.
  updateBounds(){
    const m=this.palette;
    let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
    // Props apply the same rest-pivot rescale as the GPU (uPropScale) before skinning.
    /** @type {[Float32Array,Uint8Array,Float32Array,number[]|null,number][]} */
    const sets=[[this.positions,this.surface.joints,this.surface.weights,null,1],...(this.layered?.layers??[]).map(l=>/** @type {[Float32Array,Uint8Array,Float32Array,null,number]} */([l.positions,l.joints,l.weights,null,1])),...(this.layered?.props??[]).map((l,i)=>/** @type {[Float32Array,Uint8Array,Float32Array,number[],number]} */([l.positions,l.joints,l.weights,this.propPivots[i],this.propRatios[i]]))];
    for(const [p,j,w,pivot,k] of sets)
    for(let i=0;i<p.length/3;i++){
      let x=p[i*3],y=p[i*3+1],z=p[i*3+2];
      if(pivot&&k!==1){x=pivot[0]+(x-pivot[0])*k;y=pivot[1]+(y-pivot[1])*k;z=pivot[2]+(z-pivot[2])*k;}
      let px=0,py=0,pz=0;
      for(let k=0;k<4;k++){const n=i*4+k,b=j[n]*16,a=w[n];px+=a*(m[b]*x+m[b+4]*y+m[b+8]*z+m[b+12]);py+=a*(m[b+1]*x+m[b+5]*y+m[b+9]*z+m[b+13]);pz+=a*(m[b+2]*x+m[b+6]*y+m[b+10]*z+m[b+14]);}
      minX=Math.min(minX,px);minY=Math.min(minY,py);minZ=Math.min(minZ,pz);maxX=Math.max(maxX,px);maxY=Math.max(maxY,py);maxZ=Math.max(maxZ,pz);
    }
    this.localBounds.center.set((minX+maxX)/2,(minY+maxY)/2,(minZ+maxZ)/2);
    // Small conservative padding includes the soft dot footprint for framing.
    this.localBounds.halfExtents.set((maxX-minX)/2+.04,(maxY-minY)/2+.04,(maxZ-minZ)/2+.04);
    for(const inst of this.instances)inst.setCustomAabb(this.localBounds);this.boundsValid=true;this.boundsRevision++;
  }
  destroy(){
    // Drop the instance reference first: entity teardown otherwise destroys its
    // selected mesh implicitly, then our two owned meshes would destroy it twice.
    this.destroyed=true;
    for(const inst of this.instances)inst.mesh=null;this.entity.destroy();for(const mesh of this.meshes)mesh.destroy();this.material.destroy();this.blendMaterial?.destroy();
    for(const texture of this.textures)texture.destroy();this.textures=[];
  }
}
