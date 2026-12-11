// @ts-check
import { ghostBodySurface } from './ghost-body.js';
import { standardRig, standardSkinPalette } from './ghost-standard-skin.js';

/** Private review surface; optional static authored rotations. Layered imports
 * additionally carry UV0, embedded PBR map bytes, coverage groups and garment slot.
 * @typedef {{bytes:Uint8Array,mimeType:string}} GhostImage
 * @typedef {{baseColorFactor:number[],metallicFactor:number,roughnessFactor:number,normalScale:number,emissiveFactor?:number[],alphaMode?:'OPAQUE'|'BLEND',maps:{baseColor?:GhostImage,normal?:GhostImage,metallicRoughness?:GhostImage,emissive?:GhostImage}}} GhostMaterial
 * @typedef {{slot:'shirt'|'shorts'|'shoes',covers:string[]}} GhostGarment
 * @typedef {Pick<typeof ghostBodySurface,'positions'|'normals'|'joints'|'weights'|'bindMatrices'|'inverseBindMatrices'|'points'> & {indices:Uint16Array|Uint32Array,standardRig?:import('./ghost-standard-skin.js').StandardRig,morphTargets?:{name:string,positions:Float32Array,normals:Float32Array}[],uvs?:Float32Array,material?:GhostMaterial,coverage?:Record<string,Uint32Array>,garment?:GhostGarment,bodyId?:string}} GhostSurface
 * @typedef {{bufferView:number,byteOffset?:number,componentType:number,count:number,type:string,normalized?:boolean,sparse?:object}} Accessor
 * @typedef {{buffer:number,byteOffset?:number,byteLength:number,byteStride?:number}} BufferView
 * @typedef {{name?:string,matrix?:number[],translation?:number[],rotation?:number[],scale?:number[],children?:number[],mesh?:number,skin?:number,weights?:number[]}} Node
 */
const jointNames=['head','neck','torso','hips','left-thigh','left-shin','left-foot','right-thigh','right-shin','right-foot','left-upper-arm','left-forearm','left-hand','right-upper-arm','right-forearm','right-hand'];
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function invalid(){return new TypeError('ghost_body_glb_invalid');}
/** @param {number[]} a @param {ArrayLike<number>} b */
/** Legacy/fixture tolerance; layered Blender exports carry float32 rest noise (observed 4.5e-6). */
let tolerance=2e-6;
function same(a,b){return a.length===b.length&&a.every((v,i)=>Number.isFinite(v)&&Math.abs(v-b[i])<=tolerance);}
/** Matrix or glTF TRS, in root-local WU. @param {Node} node */
function matrix(node){
  if(node.matrix){if(node.translation||node.rotation||node.scale||node.matrix.length!==16)throw invalid();return node.matrix;}
  const t=node.translation??[0,0,0],q=node.rotation??[0,0,0,1],s=node.scale??[1,1,1];
  if(t.length!==3||q.length!==4||s.length!==3||![...t,...q,...s].every(Number.isFinite)||Math.abs(Math.hypot(...q)-1)>tolerance)throw invalid();
  const [x,y,z,w]=q,[sx,sy,sz]=s;
  return [(1-2*(y*y+z*z))*sx,2*(x*y+z*w)*sx,2*(x*z-y*w)*sx,0,2*(x*y-z*w)*sy,(1-2*(x*x+z*z))*sy,2*(y*z+x*w)*sy,0,2*(x*z+y*w)*sz,2*(y*z-x*w)*sz,(1-2*(x*x+y*y))*sz,0,...t,1];
}
/** Parse one embedded, uncompressed indexed triangle skin. Legacy names remap
 * to the exact default16 binds. Explicit standard-v1 skins retain their own rig.
 * Input is copied into owned streams.
 * @param {ArrayBuffer|Uint8Array} bytes @returns {GhostSurface} */
export function importGhostBodyGlb(bytes){
  tolerance=2e-6;try{return parse(bytes,false);}catch{throw invalid();}
}
/** Layered standard-v1 body or garment: the same strict skin contract plus UV0,
 * embedded PNG/JPEG base-colour/normal/metallic-roughness maps, optional base
 * coverage groups (`mesh.extras.aerobeatCoverage`) or a garment slot
 * (`asset.extras.aerobeatGarment`). Flow/Boxing clips are optional here (both or
 * neither); garments carry none. Invalid input throws `ghost_body_glb_invalid`.
 * @param {ArrayBuffer|Uint8Array} bytes @returns {GhostSurface} */
export function importGhostLayerGlb(bytes){
  tolerance=1e-5;try{return parse(bytes,true);}catch{throw invalid();}finally{tolerance=2e-6;}
}
/** @param {ArrayBuffer|Uint8Array} input @param {boolean} layer @returns {GhostSurface} */
function parse(input,layer){
  if(!(input instanceof ArrayBuffer)&&!(input instanceof Uint8Array))throw invalid();
  const bytes=input instanceof Uint8Array?input:new Uint8Array(input),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(bytes.length<28||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==bytes.length)throw invalid();
  const jsonLength=view.getUint32(12,true),binHeader=20+jsonLength;
  if(jsonLength%4||binHeader+8>bytes.length||view.getUint32(16,true)!==0x4e4f534a||view.getUint32(binHeader+4,true)!==0x004e4942)throw invalid();
  const binLength=view.getUint32(binHeader,true),binStart=binHeader+8;
  if(binLength%4||binStart+binLength!==bytes.length)throw invalid();
  /** @type {{asset:{version:string,extras?:{aerobeatRig?:string,aerobeatBody?:string,aerobeatGarment?:{slot?:unknown,covers?:unknown}}},buffers:{byteLength:number,uri?:string}[],bufferViews:BufferView[],accessors:Accessor[],nodes:Node[],skins:{joints:number[],inverseBindMatrices:number}[],meshes:{weights?:number[],extras?:{targetNames?:string[],aerobeatCoverage?:Record<string,number>},primitives:{mode?:number,indices:number,material?:number,attributes:Record<string,number>,extensions?:object,targets?:Record<string,number>[]}[]}[],materials?:{pbrMetallicRoughness?:{baseColorFactor?:number[],metallicFactor?:number,roughnessFactor?:number,baseColorTexture?:{index:number,texCoord?:number},metallicRoughnessTexture?:{index:number,texCoord?:number}},normalTexture?:{index:number,texCoord?:number,scale?:number}}[],scenes:{nodes:number[]}[],scene?:number,animations?:{name?:string,extras?:{rootTranslation?:number[]},samplers:{input:number,output:number,interpolation?:string}[],channels:{sampler:number,target:{node:number,path:string}}[]}[],images?:{bufferView?:number,mimeType?:string,uri?:string}[],textures?:{source?:number}[],extensionsRequired?:string[]}} */
  const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(20,binHeader)));
  const standard=doc.asset.extras?.aerobeatRig==='standard-v1';
  if(layer&&!standard)throw invalid();
  if(doc.asset.version!=='2.0'||doc.buffers.length!==1||doc.buffers[0].uri||doc.buffers[0].byteLength>binLength||binLength-doc.buffers[0].byteLength>3||doc.meshes.length!==1||doc.meshes[0].primitives.length!==1||doc.skins.length!==1||(!standard&&doc.animations?.length)||(!layer&&(doc.images?.length||doc.textures?.length))||doc.extensionsRequired?.some(v=>v!=='KHR_materials_unlit'))throw invalid();
  const primitive=doc.meshes[0].primitives[0],skin=doc.skins[0];
  // Layered layers add UV0 and may carry an exporter tangent, which is ignored
  // (normal maps use a derivative tangent frame in the shader).
  const attributeKeys=Object.keys(primitive.attributes).filter(k=>!(layer&&k==='TANGENT')).sort().join(',');
  if((primitive.mode??4)!==4||primitive.extensions||(!standard&&primitive.targets)||(standard?(skin.joints.length<1||skin.joints.length>32):skin.joints.length!==16)||new Set(skin.joints).size!==skin.joints.length||attributeKeys!==(layer?'JOINTS_0,NORMAL,POSITION,TEXCOORD_0,WEIGHTS_0':'JOINTS_0,NORMAL,POSITION,WEIGHTS_0'))throw invalid();
  // Exact flat hierarchy: mesh plus 16 sibling joints, no hidden parent transforms.
  const roots=doc.scenes[doc.scene??0]?.nodes;
  if(!roots||(!standard&&(doc.nodes.length!==17||roots.length!==17||new Set(roots).size!==17||roots.some(i=>!Number.isInteger(i)||i<0||i>=17)||doc.nodes.some(n=>n.children?.length))))throw invalid();
  const rig=standard?standardRig(doc.nodes,roots,skin.joints,matrix,tolerance):undefined;
  const bodies=doc.nodes.filter(n=>n.mesh!==undefined);
  if(bodies.length!==1||bodies[0].mesh!==0||bodies[0].skin!==0||!same(matrix(bodies[0]),identity))throw invalid();
  /** Read packed or interleaved accessors, never reinterpret across a view boundary.
   * @param {number} id @param {string} type @param {number[]} allowed */
  function read(id,type,allowed){
    const a=doc.accessors[id],v=doc.bufferViews[a?.bufferView],size=type==='MAT4'?16:type==='VEC4'?4:type==='VEC3'?3:type==='VEC2'?2:1;
    if(!a||!v||a.type!==type||!allowed.includes(a.componentType)||a.normalized||a.sparse||!Number.isSafeInteger(a.count)||a.count<1||v.buffer!==0)throw invalid();
    const width=a.componentType===5126||a.componentType===5125?4:a.componentType===5123?2:1,offset=a.byteOffset??0,base=v.byteOffset??0,stride=v.byteStride??size*width;
    if(![offset,base,v.byteLength,stride].every(Number.isSafeInteger)||offset<0||base<0||v.byteLength<0||stride<size*width||stride%width||offset%width||base%width||base+v.byteLength>doc.buffers[0].byteLength||offset+(a.count-1)*stride+size*width>v.byteLength)throw invalid();
    const out=[];
    for(let i=0;i<a.count;i++)for(let k=0;k<size;k++){
      const p=binStart+base+offset+i*stride+k*width;
      const n=a.componentType===5126?view.getFloat32(p,true):a.componentType===5125?view.getUint32(p,true):a.componentType===5123?view.getUint16(p,true):view.getUint8(p);
      if(!Number.isFinite(n))throw invalid();out.push(n);
    }
    return out;
  }
  const remap=skin.joints.map(nodeIndex=>{
    const node=doc.nodes[nodeIndex];if(!node||node.mesh!==undefined)throw invalid();
    if(standard)return skin.joints.indexOf(nodeIndex);
    let index=jointNames.findIndex(name=>node.name===`ghost-${name}`);
    if(index<0)index=Array.from({length:16},(_,i)=>`actor-part-${i}`).indexOf(node.name??'');
    if(index<0||!same(matrix(node),ghostBodySurface.bindMatrices.subarray(index*16,index*16+16)))throw invalid();return index;
  });
  if(new Set(remap).size!==skin.joints.length)throw invalid();
  const inverse=read(skin.inverseBindMatrices,'MAT4',[5126]);if(inverse.length!==skin.joints.length*16)throw invalid();
  const inverseBindMatrices=new Float32Array(inverse.length);
  remap.forEach((joint,i)=>{
    const m=inverse.slice(i*16,i*16+16);
    if(!standard&&!same(m,ghostBodySurface.inverseBindMatrices.subarray(joint*16,joint*16+16)))throw invalid();
    inverseBindMatrices.set(m,joint*16);
  });
  let bindMatrices=ghostBodySurface.bindMatrices.slice();
  if(rig){
    const rest=standardSkinPalette(rig,inverseBindMatrices);
    if(!same(Array.from(rest.palette),Array.from({length:skin.joints.length},()=>identity).flat()))throw invalid();
    bindMatrices=new Float32Array(skin.joints.flatMap(node=>Array.from(rest.world.subarray(node*16,node*16+16))));
    // Mesh-space skinning requires an identity mesh world transform.
    const meshIndex=doc.nodes.indexOf(bodies[0]);
    const meshAncestors=new Set([meshIndex]);
    let parent=rig.parents[meshIndex];
    while(parent>=0){meshAncestors.add(parent);if(!same(Array.from(rig.localMatrices.subarray(parent*16,parent*16+16)),identity))throw invalid();parent=rig.parents[parent];}
    for(const clip of doc.animations??[]){
      if(!clip.name||!['Flow','Boxing'].includes(clip.name)||Object.hasOwn(rig.clips,clip.name)||!clip.channels.length)throw invalid();
      /** @type {Record<number,number[]>} */ const rotations={};
      for(const channel of clip.channels){
        const {node,path}=channel.target,sampler=clip.samplers[channel.sampler];
        if(path!=='rotation'||!Number.isInteger(node)||!doc.nodes[node]||meshAncestors.has(node)||Object.hasOwn(rotations,node)||!sampler||!['LINEAR','STEP'].includes(sampler.interpolation??'LINEAR'))throw invalid();
        const times=read(sampler.input,'SCALAR',[5126]),values=read(sampler.output,'VEC4',[5126]);
        if(values.length!==times.length*4||times.some((t,i)=>t<0||(i>0&&t<=times[i-1])))throw invalid();
        const q=values.slice(0,4);
        if(Math.abs(Math.hypot(...q)-1)>tolerance)throw invalid();
        for(let i=0;i<times.length;i++){const v=values.slice(i*4,i*4+4);if(!same(v,q)&&!same(v,q.map(n=>-n)))throw invalid();}
        rotations[node]=q;
      }
      const placement=clip.extras?.rootTranslation===undefined?[0,0,0]:clip.extras.rootTranslation;
      if(!Array.isArray(placement)||placement.length!==3||!placement.every(Number.isFinite)||placement[0]!==0||placement[2]!==0)throw invalid();
      rig.clipRootTranslations[clip.name]=placement.slice();
      rig.clips[clip.name]=rotations;
    }
    if(layer?Boolean(rig.clips.Flow)!==Boolean(rig.clips.Boxing):(!rig.clips.Flow||!rig.clips.Boxing))throw invalid();
  }
  const attr=primitive.attributes,positions=new Float32Array(read(attr.POSITION,'VEC3',[5126])),normals=new Float32Array(read(attr.NORMAL,'VEC3',[5126])),rawJoints=read(attr.JOINTS_0,'VEC4',[5121,5123]),weights=new Float32Array(read(attr.WEIGHTS_0,'VEC4',[5126])),count=positions.length/3;
  if(normals.length!==positions.length||rawJoints.length!==count*4||weights.length!==count*4)throw invalid();
  const joints=new Uint8Array(rawJoints.length);
  for(let i=0;i<count;i++){
    if(Math.abs(Math.hypot(...normals.subarray(i*3,i*3+3))-1)>1e-4)throw invalid();
    let sum=0;for(let k=0;k<4;k++){const n=i*4+k,j=rawJoints[n];if(!Number.isInteger(j)||j<0||j>=skin.joints.length||weights[n]<0)throw invalid();joints[n]=remap[j];sum+=weights[n];}
    if(Math.abs(sum-1)>1e-5)throw invalid();
  }
  // This private path supports only the two approved static hand shapes, not
  // animated weights, extra bones or the engine's generic morph implementation.
  let morphTargets;
  if(primitive.targets!==undefined){
    const targets=primitive.targets,names=doc.meshes[0].extras?.targetNames;
    if(!Array.isArray(targets)||targets.length!==2||!Array.isArray(names)||names.length!==2||names.slice().sort().join(',')!=='fist,grip')throw invalid();
    for(const initial of [doc.meshes[0].weights,bodies[0].weights])if(initial!==undefined&&(!Array.isArray(initial)||initial.length!==2||initial.some(v=>v!==0)))throw invalid();
    morphTargets=targets.map((target,index)=>{
      if(!target||Object.keys(target).sort().join(',')!=='NORMAL,POSITION')throw invalid();
      const deltaPositions=new Float32Array(read(target.POSITION,'VEC3',[5126])),deltaNormals=new Float32Array(read(target.NORMAL,'VEC3',[5126]));
      if(deltaPositions.length!==positions.length||deltaNormals.length!==normals.length)throw invalid();
      for(let i=0;i<positions.length;i++)if(!Number.isFinite(Math.fround(positions[i]+deltaPositions[i]))||!Number.isFinite(Math.fround(normals[i]+deltaNormals[i])))throw invalid();
      for(let i=0;i<count;i++)if(Math.hypot(normals[i*3]+deltaNormals[i*3],normals[i*3+1]+deltaNormals[i*3+1],normals[i*3+2]+deltaNormals[i*3+2])<1e-8)throw invalid();
      return {name:names[index],positions:deltaPositions,normals:deltaNormals};
    });
  }
  const rawIndices=read(primitive.indices,'SCALAR',[5121,5123,5125]);let max=0;
  if(rawIndices.length%3)throw invalid();
  for(const index of rawIndices){if(index>=count)throw invalid();max=Math.max(max,index);}
  const indices=max>=65536?new Uint32Array(rawIndices):new Uint16Array(rawIndices);
  /** @type {Partial<GhostSurface>} */ const extra={};
  if(layer){
    const uvs=new Float32Array(read(attr.TEXCOORD_0,'VEC2',[5126]));
    if(uvs.length!==count*2)throw invalid();
    extra.uvs=uvs;extra.material=material();
    const bodyTag=doc.asset.extras?.aerobeatBody;if(typeof bodyTag==='string'&&bodyTag)extra.bodyId=bodyTag;
    const garment=doc.asset.extras?.aerobeatGarment,groups=doc.meshes[0].extras?.aerobeatCoverage;
    if(garment!==undefined){
      if(groups!==undefined||!['shirt','shorts','shoes'].includes(/** @type {string} */(garment?.slot))||!Array.isArray(garment.covers)||!garment.covers.every(v=>typeof v==='string'&&v)||new Set(garment.covers).size!==garment.covers.length)throw invalid();
      extra.garment={slot:/** @type {'shirt'|'shorts'|'shoes'} */(garment.slot),covers:garment.covers.slice()};
    }else{
      /** @type {Record<string,Uint32Array>} */ const coverage={};
      for(const [name,id] of Object.entries(groups??{})){
        const triangles=read(id,'SCALAR',[5121,5123,5125]);
        if(!name||triangles.some(t=>t>=rawIndices.length/3)||new Set(triangles).size!==triangles.length)throw invalid();
        coverage[name]=new Uint32Array(triangles).sort();
      }
      extra.coverage=coverage;
    }
  }
  return {positions,normals,joints,weights,indices,bindMatrices,inverseBindMatrices,...(rig?{standardRig:rig}:{}),...(morphTargets?{morphTargets}:{}),...extra,points:{positions:positions.slice(),normals:normals.slice(),joints:joints.slice(),weights:weights.slice()}};
  /** One optional PBR material; textures must be embedded PNG/JPEG on UV0. @returns {GhostMaterial} */
  function material(){
    const id=primitive.material,m=id===undefined?{}:doc.materials?.[id];
    if(!m)throw invalid();
    const pbr=m.pbrMetallicRoughness??{},factor=pbr.baseColorFactor??[1,1,1,1];
    const metallic=pbr.metallicFactor??1,roughness=pbr.roughnessFactor??1,scale=m.normalTexture?.scale??1;
    if(factor.length!==4||![...factor,metallic,roughness,scale].every(Number.isFinite)||[...factor,metallic,roughness].some(v=>v<0||v>1))throw invalid();
    /** @param {{index:number,texCoord?:number}|undefined} ref @returns {GhostImage|undefined} */
    const image=ref=>{
      if(!ref)return undefined;
      const source=doc.textures?.[ref.index]?.source,img=source===undefined?undefined:doc.images?.[source],view=img?.bufferView===undefined?undefined:doc.bufferViews[img.bufferView];
      if((ref.texCoord??0)!==0||!img||img.uri||!view||view.buffer!==0||!['image/png','image/jpeg'].includes(img.mimeType??''))throw invalid();
      const start=view.byteOffset??0;
      if(!Number.isSafeInteger(start)||start<0||start+view.byteLength>doc.buffers[0].byteLength)throw invalid();
      return {bytes:bytes.slice(binStart+start,binStart+start+view.byteLength),mimeType:/** @type {string} */(img.mimeType)};
    };
    /** @type {GhostMaterial['maps']} */ const maps={};
    const baseColor=image(pbr.baseColorTexture),normal=image(m.normalTexture),metallicRoughness=image(pbr.metallicRoughnessTexture);
    if(baseColor)maps.baseColor=baseColor;if(normal)maps.normal=normal;if(metallicRoughness)maps.metallicRoughness=metallicRoughness;
    return {baseColorFactor:factor.slice(),metallicFactor:metallic,roughnessFactor:roughness,normalScale:scale,maps};
  }
}
