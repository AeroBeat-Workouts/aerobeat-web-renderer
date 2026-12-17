// @ts-check
// Rigid worn equipment for the layered ghost: one static textured mesh placed on
// the body's rest pose, riding exactly one contract joint. No skin, rig or clip
// of its own; the layered body binds every vertex to that joint's palette slot.
// Optionally a prop may be SKINNED (e.g. a knee pad whose upper strap follows the
// thigh): it is then exported like a garment (standard-v1 armature, same rest
// skeleton as the body) and binds by joint name; `joint` still names its anchor.
import { importGhostLayerGlb } from './ghost-body-import.js';

/** @typedef {import('./ghost-body-import.js').GhostImage} GhostImage
 * @typedef {import('./ghost-body-import.js').GhostMaterial} GhostMaterial
 * @typedef {{skin?:{joints:Uint8Array,weights:Float32Array,names:string[],inverseBindMatrices:Float32Array},joint:string,modes:('flow'|'boxing')[],body:string|null,scaleMode:'body'|'equipment',positions:Float32Array,normals:Float32Array,uvs:Float32Array,indices:Uint16Array|Uint32Array,material:GhostMaterial}} GhostProp
 * @typedef {{index:number,texCoord?:number,scale?:number}} TextureRef
 * @typedef {{asset?:{version?:string,extras?:{aerobeatProp?:{joint?:string,modes?:string[],body?:unknown,scale?:string}}},buffers?:{uri?:string,byteLength:number}[],bufferViews:{buffer:number,byteOffset?:number,byteLength:number,byteStride?:number}[],accessors:{bufferView:number,byteOffset?:number,componentType:number,count:number,type:string,normalized?:boolean,sparse?:object}[],nodes:{mesh?:number,skin?:number,children?:number[],translation?:number[],rotation?:number[],scale?:number[],matrix?:number[]}[],meshes?:{primitives?:{mode?:number,indices:number,material?:number,attributes:Record<string,number>,targets?:object[],extensions?:object}[]}[],materials?:{alphaMode?:string,emissiveFactor?:number[],emissiveTexture?:TextureRef,extensions?:{KHR_materials_emissive_strength?:{emissiveStrength?:number}},pbrMetallicRoughness?:{baseColorFactor?:number[],metallicFactor?:number,roughnessFactor?:number,baseColorTexture?:TextureRef,metallicRoughnessTexture?:TextureRef},normalTexture?:TextureRef}[],images?:{bufferView?:number,mimeType?:string,uri?:string}[],textures?:{source?:number}[],skins?:object[],animations?:object[],extensionsRequired?:string[]}} PropDoc */

/** Joints a prop may ride. Hands carry saber/glove, Head headgear, Leg (shin) knee pads. */
export const ghostPropJoints=Object.freeze(['LeftHand','RightHand','Head','LeftLeg','RightLeg']);
const invalid=()=>new TypeError('ghost_prop_glb_invalid');

/** Parse an `asset.extras.aerobeatProp = {joint, modes?, body?}` GLB: one node with
 * one identity-transform mesh and one indexed triangle primitive carrying
 * POSITION/NORMAL/TEXCOORD_0 (TANGENT ignored), one optional PBR material with
 * embedded PNG/JPEG maps. `modes` defaults to both Flow and Boxing.
 * @param {ArrayBuffer|Uint8Array} input @returns {GhostProp} */
export function importGhostPropGlb(input){
  try{return parse(input);}catch{throw invalid();}
}
/** @param {ArrayBuffer|Uint8Array} input @returns {GhostProp} */
function parse(input){
  const bytes=input instanceof Uint8Array?input:new Uint8Array(input),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(bytes.length<28||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==bytes.length)throw invalid();
  const jsonLength=view.getUint32(12,true),binHeader=20+jsonLength;
  if(jsonLength%4||view.getUint32(16,true)!==0x4e4f534a||binHeader+8>bytes.length||view.getUint32(binHeader+4,true)!==0x004e4942)throw invalid();
  const binStart=binHeader+8,binLength=view.getUint32(binHeader,true);
  if(binStart+binLength!==bytes.length)throw invalid();
  /** @type {PropDoc} */ const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(20,binHeader)));
  const extra=doc.asset?.extras?.aerobeatProp,modes=extra?.modes??['flow','boxing'],joint=extra?.joint??'';
  if(doc.asset?.version!=='2.0'||!ghostPropJoints.includes(joint)||!Array.isArray(modes)||!modes.length||!modes.every(m=>m==='flow'||m==='boxing')||new Set(modes).size!==modes.length||(extra?.body!==undefined&&typeof extra?.body!=='string')||!['body','equipment',undefined].includes(extra?.scale)||(extra?.scale==='equipment'&&!joint.endsWith('Hand')))throw invalid();
  const buffer=doc.buffers?.[0],primitives=doc.meshes?.[0]?.primitives;
  // Skinned variant: reuse the strict layered skin importer, then keep prop metadata.
  if(doc.skins?.length){
    const s=importGhostLayerGlb(bytes);
    if(s.garment||Object.keys(s.coverage??{}).length||!s.standardRig||!s.standardRig.names.includes(joint)||extra?.scale==='equipment'||!s.uvs||!s.material)throw invalid();
    return {joint,scaleMode:'body',modes:/** @type {('flow'|'boxing')[]} */(modes.slice()),body:/** @type {string|undefined} */(extra?.body)??null,positions:s.positions,normals:s.normals,uvs:s.uvs,indices:s.indices,material:{...s.material,alphaMode:'OPAQUE'},skin:{joints:s.joints,weights:s.weights,names:s.standardRig.names,inverseBindMatrices:s.inverseBindMatrices}};
  }
  if(doc.buffers?.length!==1||!buffer||buffer.uri||buffer.byteLength>binLength||doc.meshes?.length!==1||primitives?.length!==1||doc.skins?.length||doc.animations?.length||doc.extensionsRequired?.some(e=>e!=='KHR_materials_emissive_strength'))throw invalid();
  const meshNodes=doc.nodes.filter(n=>n.mesh!==undefined);
  if(meshNodes.length!==1||meshNodes[0].skin!==undefined||meshNodes[0].children?.length)throw invalid();
  for(const n of doc.nodes){
    // Placement is authored on the body's rest pose: no node may move the mesh.
    const t=n.translation??[0,0,0],r=n.rotation??[0,0,0,1],s=n.scale??[1,1,1],m=n.matrix;
    if(m?m.some((v,i)=>Math.abs(v-(i%5===0?1:0))>1e-6):t.some(v=>Math.abs(v)>1e-6)||Math.abs(r[3]-1)>1e-6||s.some(v=>Math.abs(v-1)>1e-6))throw invalid();
  }
  const p=/** @type {NonNullable<typeof primitives>} */(primitives)[0];
  if((p.mode??4)!==4||p.targets||p.extensions||Object.keys(p.attributes).filter(k=>k!=='TANGENT').sort().join(',')!=='NORMAL,POSITION,TEXCOORD_0')throw invalid();
  /** @param {number} id @param {string} type @param {number[]} allowed @returns {number[]} */
  const read=(id,type,allowed)=>{
    const a=doc.accessors[id],v=a?doc.bufferViews[a.bufferView]:undefined,size=type==='VEC3'?3:type==='VEC2'?2:1;
    if(!a||!v||a.type!==type||!allowed.includes(a.componentType)||a.sparse||a.normalized||v.buffer!==0||!Number.isSafeInteger(a.count)||a.count<1)throw invalid();
    const width=a.componentType===5126||a.componentType===5125?4:a.componentType===5123?2:1,stride=v.byteStride??size*width,base=(v.byteOffset??0)+(a.byteOffset??0);
    if(base%width||stride%width||(a.byteOffset??0)+(a.count-1)*stride+size*width>v.byteLength||(v.byteOffset??0)+v.byteLength>binLength)throw invalid();
    const out=[];
    for(let i=0;i<a.count;i++)for(let k=0;k<size;k++){const at=binStart+base+i*stride+k*width;const n=width===4?(a.componentType===5126?view.getFloat32(at,true):view.getUint32(at,true)):width===2?view.getUint16(at,true):view.getUint8(at);if(!Number.isFinite(n))throw invalid();out.push(n);}
    return out;
  };
  const positions=new Float32Array(read(p.attributes.POSITION,'VEC3',[5126])),count=positions.length/3;
  const normals=new Float32Array(read(p.attributes.NORMAL,'VEC3',[5126])),uvs=new Float32Array(read(p.attributes.TEXCOORD_0,'VEC2',[5126]));
  if(normals.length!==positions.length||uvs.length!==count*2)throw invalid();
  for(let i=0;i<count;i++)if(Math.abs(Math.hypot(normals[i*3],normals[i*3+1],normals[i*3+2])-1)>1e-3)throw invalid();
  const raw=read(p.indices,'SCALAR',[5121,5123,5125]);
  if(raw.length%3||raw.some(i=>i>=count))throw invalid();
  const indices=count>65535?new Uint32Array(raw):new Uint16Array(raw);
  // Material: same embedded-map rules as the layered body.
  const m=p.material===undefined?{}:doc.materials?.[p.material];if(!m)throw invalid();
  const pbr=m.pbrMetallicRoughness??{},factor=pbr.baseColorFactor??[1,1,1,1],metallic=pbr.metallicFactor??1,roughness=pbr.roughnessFactor??1,scale=m.normalTexture?.scale??1;
  const strength=m.extensions?.KHR_materials_emissive_strength?.emissiveStrength??1,emissive=(m.emissiveFactor??[0,0,0]).map(v=>v*strength);
  if(!['OPAQUE','BLEND',undefined].includes(m.alphaMode)||factor.length!==4||emissive.length!==3||![...factor,metallic,roughness,scale,...emissive].every(Number.isFinite)||emissive.some(v=>v<0))throw invalid();
  /** @param {TextureRef|undefined} ref @returns {GhostImage|undefined} */
  const image=ref=>{
    if(!ref)return undefined;
    const source=doc.textures?.[ref.index]?.source,img=source===undefined?undefined:doc.images?.[source],v=img?.bufferView===undefined?undefined:doc.bufferViews[img.bufferView];
    if((ref.texCoord??0)!==0||!img||img.uri||!v||!['image/png','image/jpeg'].includes(img.mimeType??''))throw invalid();
    const start=binStart+(v.byteOffset??0);return {bytes:bytes.slice(start,start+v.byteLength),mimeType:/** @type {string} */(img.mimeType)};
  };
  /** @type {GhostMaterial['maps']} */ const maps={};
  const bc=image(pbr.baseColorTexture),nm=image(m.normalTexture),mr=image(pbr.metallicRoughnessTexture),em=image(m.emissiveTexture);
  if(bc)maps.baseColor=bc;if(nm)maps.normal=nm;if(mr)maps.metallicRoughness=mr;if(em)maps.emissive=em;
  return {joint,scaleMode:extra?.scale==='equipment'?'equipment':'body',modes:/** @type {('flow'|'boxing')[]} */(modes.slice()),body:/** @type {string|undefined} */(extra?.body)??null,positions,normals,uvs,indices,material:{baseColorFactor:factor.slice(),metallicFactor:metallic,roughnessFactor:roughness,normalScale:scale,emissiveFactor:emissive,alphaMode:m.alphaMode==='BLEND'?'BLEND':'OPAQUE',maps}};
}
