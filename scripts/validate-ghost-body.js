import assert from 'node:assert/strict';
import {ghostBodySurface as s,generateGhostBodySurface,exportGhostBodyGlb} from '../src/ghost-body.js';
const near=(a,b,e=2e-5)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const p=v=>Array.from(s.positions.slice(v*3,v*3+3));
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
assert.ok(s.positions instanceof Float32Array);
assert.ok(s.indices instanceof Uint16Array);
assert.ok(s.joints instanceof Uint8Array);
assert.ok(s.indices.length/3<6000);
assert.equal(s.points.positions.length,s.positions.length);
assert.ok(s.points.positions.length/3>=2000&&s.points.positions.length/3<=3000);
for(const geometry of [s,s.points]){
  const count=geometry.positions.length/3;
  assert.equal(geometry.normals.length,count*3);assert.equal(geometry.joints.length,count*4);assert.equal(geometry.weights.length,count*4);
  for(const key of ['positions','normals','weights','joints'])for(const v of geometry[key])assert.ok(Number.isFinite(v));
  for(let i=0;i<count;i++){
    near(Math.hypot(...geometry.normals.slice(i*3,i*3+3)),1);
    near(geometry.weights.slice(i*4,i*4+4).reduce((a,b)=>a+b),1);
    for(let k=0;k<4;k++){assert.ok(geometry.joints[i*4+k]<16);assert.ok(geometry.weights[i*4+k]>=0);}
  }
}
// Closed, connected, consistently wound, genus-zero body (no fused hand/thigh handles).
const edges=new Map(),neighbors=Array.from({length:s.positions.length/3},()=>[]);
for(let t=0;t<s.indices.length;t+=3){
  const tri=Array.from(s.indices.slice(t,t+3));for(const v of tri)assert.ok(v<s.positions.length/3);
  const face=cross(sub(p(tri[1]),p(tri[0])),sub(p(tri[2]),p(tri[0])));
  assert.ok(Math.hypot(...face)>1e-12);
  for(let i=0;i<3;i++){const a=tri[i],b=tri[(i+1)%3],key=a<b?`${a}:${b}`:`${b}:${a}`,edge=edges.get(key)??{count:0,winding:0};edge.count++;edge.winding+=a<b?1:-1;edges.set(key,edge);neighbors[a].push(b);}
}
for(const e of edges.values()){assert.equal(e.count,2);assert.equal(e.winding,0);}
const seen=new Set([0]),queue=[0];for(let i=0;i<queue.length;i++)for(const n of neighbors[queue[i]])if(!seen.has(n)){seen.add(n);queue.push(n);}
assert.equal(seen.size,s.positions.length/3);assert.equal(seen.size-edges.size+s.indices.length/3,2);
// Every point IS an existing triangle vertex, including identical skin inputs.
// Equality therefore holds after arbitrary LBS transforms, not merely at rest.
for(const key of ['positions','normals','joints','weights'])assert.deepEqual(s.points[key],s[key]);
const referenced=new Set(s.indices);
for(let i=0;i<s.points.positions.length/3;i++)assert.ok(referenced.has(i));
// Apply 16 distinct nontrivial affine bone matrices (rotation, nonuniform scale,
// shear and translation), so this verifies deformed equality rather than rest only.
const arbitraryBones=Array.from({length:16},(_,i)=>{
  const a=(i+1)*.37,c=Math.cos(a),q=Math.sin(a),scale=1+i*.031;
  return [c*scale,q*scale,.013*i,0,-q*.83,c*.83,.007*i,0,.009*i,-.011*i,1.1+i*.017,0,.13*i,-.07*i,.023*i*i,1];
});
function deformVertex(g,v){
  const out=[0,0,0],p=g.positions.slice(v*3,v*3+3);
  for(let influence=0;influence<4;influence++){
    const m=arbitraryBones[g.joints[v*4+influence]],w=g.weights[v*4+influence];
    for(let axis=0;axis<3;axis++)out[axis]+=w*(m[axis]*p[0]+m[4+axis]*p[1]+m[8+axis]*p[2]+m[12+axis]);
  }
  return out;
}
for(let i=0;i<s.points.positions.length/3;i++)assert.deepEqual(deformVertex(s.points,i),deformVertex(s,i));
// Mesh-centered arm binds must recenter each volume onto its actual actor bone.
for(const sign of [-1,1])for(const [bone,x,y] of [[sign<0?10:13,.42,2.11],[sign<0?11:14,.47,1.545],[sign<0?12:15,.47,1.16]]){
  const center=[sign*x,y,0],offset=bone*16,actual=arbitraryBones[bone];
  near(s.bindMatrices[offset+12],center[0]);near(s.bindMatrices[offset+13],center[1]);
  const local=[0,1,2].map(axis=>s.inverseBindMatrices[offset+axis]*center[0]+s.inverseBindMatrices[offset+4+axis]*center[1]+s.inverseBindMatrices[offset+8+axis]*center[2]+s.inverseBindMatrices[offset+12+axis]);
  for(let axis=0;axis<3;axis++){
    near(local[axis],0);
    const posed=actual[axis]*local[0]+actual[4+axis]*local[1]+actual[8+axis]*local[2]+actual[12+axis];
    near(posed,actual[12+axis]);
  }
}
// Bind * inverseBind = identity for every actor part, including downward axes and scales.
for(let b=0;b<16;b++)for(let c=0;c<4;c++)for(let r=0;r<4;r++){
  let value=0;for(let k=0;k<4;k++)value+=s.bindMatrices[b*16+k*4+r]*s.inverseBindMatrices[b*16+c*4+k];near(value,r===c?1:0);
}
const regenerated=generateGhostBodySurface();for(const key of ['positions','normals','indices','joints','weights','bindMatrices','inverseBindMatrices'])assert.deepEqual(s[key],regenerated[key]);assert.deepEqual(s.points,regenerated.points);
const sizes={};
for(const style of ['shader','particles']){
  const glb=exportGhostBodyGlb(style);assert.deepEqual(glb,exportGhostBodyGlb(style));sizes[style]=glb.length;
  const view=new DataView(glb.buffer);assert.equal(view.getUint32(0,true),0x46546c67);assert.equal(view.getUint32(4,true),2);assert.equal(view.getUint32(8,true),glb.length);
  const length=view.getUint32(12,true);assert.equal(view.getUint32(16,true),0x4e4f534a);
  const doc=JSON.parse(new TextDecoder().decode(glb.slice(20,20+length))),binary=28+length;
  assert.equal(view.getUint32(binary-4,true),0x004e4942);assert.equal(doc.buffers[0].byteLength,glb.length-binary);
  assert.equal(doc.meshes.length,1);assert.equal(doc.meshes[0].primitives.length,1);assert.equal(doc.skins.length,1);assert.equal(doc.skins[0].joints.length,16);
  assert.equal(doc.images,undefined);assert.equal(doc.textures,undefined);
  const primitive=doc.meshes[0].primitives[0];assert.equal(primitive.mode,style==='shader'?4:0);
  const count=(style==='shader'?s.positions:s.points.positions).length/3;
  for(const key of ['POSITION','NORMAL','JOINTS_0','WEIGHTS_0'])assert.equal(doc.accessors[primitive.attributes[key]].count,count);
  for(const accessor of doc.accessors){const buffer=doc.bufferViews[accessor.bufferView];assert.equal(buffer.byteOffset%4,0);assert.ok(buffer.byteOffset+buffer.byteLength<=doc.buffers[0].byteLength);}
  const ibm=doc.accessors[doc.skins[0].inverseBindMatrices];assert.equal(ibm.type,'MAT4');assert.equal(ibm.count,16);assert.equal(ibm.componentType,5126);
  const ibmView=doc.bufferViews[ibm.bufferView];assert.deepEqual(new Float32Array(glb.buffer,binary+ibmView.byteOffset,256),s.inverseBindMatrices);
  for(let i=0;i<16;i++)assert.deepEqual(doc.nodes[doc.skins[0].joints[i]].matrix,Array.from(s.bindMatrices.slice(i*16,i*16+16)));
}
assert.throws(()=>exportGhostBodyGlb('unknown'),/ghost_body_style_invalid/);
console.log(JSON.stringify({result:'PASS',vertices:s.positions.length/3,triangles:s.indices.length/3,points:s.points.positions.length/3,bytes:sizes,checks:'finite unit normals, closed connected genus-zero surface, normalized skin, exact vertex samples with bit-identical position/normal/joints/weights, bind inverse, deterministic regeneration/export, GLB2 skin/accessors/one primitive'},null,2));
