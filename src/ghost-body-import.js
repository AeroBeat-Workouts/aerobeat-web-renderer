// @ts-check
import { ghostBodySurface } from './ghost-body.js';

/** Private review surface; no animation, texture or container ownership.
 * @typedef {Pick<typeof ghostBodySurface,'positions'|'normals'|'joints'|'weights'|'bindMatrices'|'inverseBindMatrices'|'points'> & {indices:Uint16Array|Uint32Array}} GhostSurface
 * @typedef {{bufferView:number,byteOffset?:number,componentType:number,count:number,type:string,normalized?:boolean,sparse?:object}} Accessor
 * @typedef {{buffer:number,byteOffset?:number,byteLength:number,byteStride?:number}} BufferView
 * @typedef {{name?:string,matrix?:number[],translation?:number[],rotation?:number[],scale?:number[],children?:number[],mesh?:number,skin?:number}} Node
 */
const jointNames=['head','neck','torso','hips','left-thigh','left-shin','left-foot','right-thigh','right-shin','right-foot','left-upper-arm','left-forearm','left-hand','right-upper-arm','right-forearm','right-hand'];
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function invalid(){return new TypeError('ghost_body_glb_invalid');}
/** @param {number[]} a @param {ArrayLike<number>} b */
function same(a,b){return a.length===b.length&&a.every((v,i)=>Number.isFinite(v)&&Math.abs(v-b[i])<=2e-6);}
/** Matrix or glTF TRS, in root-local WU. @param {Node} node */
function matrix(node){
  if(node.matrix){if(node.translation||node.rotation||node.scale||node.matrix.length!==16)throw invalid();return node.matrix;}
  const t=node.translation??[0,0,0],q=node.rotation??[0,0,0,1],s=node.scale??[1,1,1];
  if(t.length!==3||q.length!==4||s.length!==3||![...t,...q,...s].every(Number.isFinite)||Math.abs(Math.hypot(...q)-1)>2e-6)throw invalid();
  const [x,y,z,w]=q,[sx,sy,sz]=s;
  return [(1-2*(y*y+z*z))*sx,2*(x*y+z*w)*sx,2*(x*z-y*w)*sx,0,2*(x*y-z*w)*sy,(1-2*(x*x+z*z))*sy,2*(y*z+x*w)*sy,0,2*(x*z+y*w)*sz,2*(y*z-x*w)*sz,(1-2*(x*x+y*y))*sz,0,...t,1];
}
/** Parse one embedded, uncompressed indexed triangle skin with the default 16 binds.
 * Joint order may differ in the file; names remap it to the actor palette.
 * Input is copied into owned streams. Incompatible rigs require offline preparation.
 * @param {ArrayBuffer|Uint8Array} bytes @returns {GhostSurface} */
export function importGhostBodyGlb(bytes){
  try{return parse(bytes);}catch{throw invalid();}
}
/** @param {ArrayBuffer|Uint8Array} input @returns {GhostSurface} */
function parse(input){
  if(!(input instanceof ArrayBuffer)&&!(input instanceof Uint8Array))throw invalid();
  const bytes=input instanceof Uint8Array?input:new Uint8Array(input),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(bytes.length<28||view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==bytes.length)throw invalid();
  const jsonLength=view.getUint32(12,true),binHeader=20+jsonLength;
  if(jsonLength%4||binHeader+8>bytes.length||view.getUint32(16,true)!==0x4e4f534a||view.getUint32(binHeader+4,true)!==0x004e4942)throw invalid();
  const binLength=view.getUint32(binHeader,true),binStart=binHeader+8;
  if(binLength%4||binStart+binLength!==bytes.length)throw invalid();
  /** @type {{asset:{version:string},buffers:{byteLength:number,uri?:string}[],bufferViews:BufferView[],accessors:Accessor[],nodes:Node[],skins:{joints:number[],inverseBindMatrices:number}[],meshes:{primitives:{mode?:number,indices:number,attributes:Record<string,number>,extensions?:object,targets?:object}[]}[],scenes:{nodes:number[]}[],scene?:number,animations?:object[],images?:object[],textures?:object[],extensionsRequired?:string[]}} */
  const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(20,binHeader)));
  if(doc.asset.version!=='2.0'||doc.buffers.length!==1||doc.buffers[0].uri||doc.buffers[0].byteLength>binLength||binLength-doc.buffers[0].byteLength>3||doc.meshes.length!==1||doc.meshes[0].primitives.length!==1||doc.skins.length!==1||doc.animations?.length||doc.images?.length||doc.textures?.length||doc.extensionsRequired?.some(v=>v!=='KHR_materials_unlit'))throw invalid();
  const primitive=doc.meshes[0].primitives[0],skin=doc.skins[0];
  if((primitive.mode??4)!==4||primitive.extensions||primitive.targets||skin.joints.length!==16||new Set(skin.joints).size!==16||Object.keys(primitive.attributes).sort().join(',')!=='JOINTS_0,NORMAL,POSITION,WEIGHTS_0')throw invalid();
  // Exact flat hierarchy: mesh plus 16 sibling joints, no hidden parent transforms.
  const roots=doc.scenes[doc.scene??0]?.nodes;
  if(doc.nodes.length!==17||!roots||roots.length!==17||new Set(roots).size!==17||roots.some(i=>!Number.isInteger(i)||i<0||i>=17)||doc.nodes.some(n=>n.children?.length))throw invalid();
  const bodies=doc.nodes.filter(n=>n.mesh!==undefined);
  if(bodies.length!==1||bodies[0].mesh!==0||bodies[0].skin!==0||!same(matrix(bodies[0]),identity))throw invalid();
  /** Read packed or interleaved accessors, never reinterpret across a view boundary.
   * @param {number} id @param {string} type @param {number[]} allowed */
  function read(id,type,allowed){
    const a=doc.accessors[id],v=doc.bufferViews[a?.bufferView],size=type==='MAT4'?16:type==='VEC4'?4:type==='VEC3'?3:1;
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
    let index=jointNames.findIndex(name=>node.name===`ghost-${name}`);
    if(index<0)index=Array.from({length:16},(_,i)=>`actor-part-${i}`).indexOf(node.name??'');
    if(index<0||!same(matrix(node),ghostBodySurface.bindMatrices.subarray(index*16,index*16+16)))throw invalid();return index;
  });
  if(new Set(remap).size!==16)throw invalid();
  const inverse=read(skin.inverseBindMatrices,'MAT4',[5126]);if(inverse.length!==256)throw invalid();
  const inverseBindMatrices=new Float32Array(256);
  remap.forEach((joint,i)=>{
    const m=inverse.slice(i*16,i*16+16);
    if(!same(m,ghostBodySurface.inverseBindMatrices.subarray(joint*16,joint*16+16)))throw invalid();
    inverseBindMatrices.set(m,joint*16);
  });
  const attr=primitive.attributes,positions=new Float32Array(read(attr.POSITION,'VEC3',[5126])),normals=new Float32Array(read(attr.NORMAL,'VEC3',[5126])),rawJoints=read(attr.JOINTS_0,'VEC4',[5121,5123]),weights=new Float32Array(read(attr.WEIGHTS_0,'VEC4',[5126])),count=positions.length/3;
  if(normals.length!==positions.length||rawJoints.length!==count*4||weights.length!==count*4)throw invalid();
  const joints=new Uint8Array(rawJoints.length);
  for(let i=0;i<count;i++){
    if(Math.abs(Math.hypot(...normals.subarray(i*3,i*3+3))-1)>1e-4)throw invalid();
    let sum=0;for(let k=0;k<4;k++){const n=i*4+k,j=rawJoints[n];if(!Number.isInteger(j)||j<0||j>=16||weights[n]<0)throw invalid();joints[n]=remap[j];sum+=weights[n];}
    if(Math.abs(sum-1)>1e-5)throw invalid();
  }
  const rawIndices=read(primitive.indices,'SCALAR',[5121,5123,5125]);let max=0;
  if(rawIndices.length%3)throw invalid();
  for(const index of rawIndices){if(index>=count)throw invalid();max=Math.max(max,index);}
  const indices=max>=65536?new Uint32Array(rawIndices):new Uint16Array(rawIndices);
  return {positions,normals,joints,weights,indices,bindMatrices:ghostBodySurface.bindMatrices.slice(),inverseBindMatrices,points:{positions:positions.slice(),normals:normals.slice(),joints:joints.slice(),weights:weights.slice()}};
}
