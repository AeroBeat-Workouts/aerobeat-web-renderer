// @ts-check
// Pure geometry only: no engine, motion solver, textures, or runtime effect.
// Canonical bind TRS, column-major. Runtime skin = actual actor-part TRS * inverse bind.
// Arm bind X centers follow the splayed mesh, not the former primitive centers;
// this recenters hand geometry onto the authoritative runtime grip without changing motion.
const parts = [
  [0,2.95,0,.42,.52,.38,0], [0,2.61,0,.18,.2,.18,0],
  [0,2.05,0,.86,.92,.42,0], [0,1.46,0,.74,.34,.44,1],
  [-.2,1.04,0,.25,.64,.25,1],[-.2,.36,0,.19,.72,.19,1],[-.2,-.12,-.1,.25,.2,.46,0],
  [.2,1.04,0,.25,.64,.25,1],[.2,.36,0,.19,.72,.19,1],[.2,-.12,-.1,.25,.2,.46,0],
  [-.42,2.11,0,.18,.58,.18,1],[-.47,1.545,0,.145,.55,.145,1],[-.47,1.16,0,.18,.22,.18,0],
  [.42,2.11,0,.18,.58,.18,1],[.47,1.545,0,.145,.55,.145,1],[.47,1.16,0,.18,.22,.18,0]
];
// Overlapping organic volumes become ONE watertight implicit surface, not visible primitives.
// Chest, waist, pelvis, deltoid, knee and calf taper are independent of the old primitive shapes.
const volumes = [
  [0,2.95,0,.202,.26,.182,0], [0,2.64,0,.092,.17,.09,1],
  [0,2.19,0,.305,.29,.19,2], [0,1.92,0,.245,.30,.16,2],
  [0,1.52,0,.30,.255,.19,3]
];
for (const sign of [-1,1]) {
  const leg=sign<0?4:7,arm=sign<0?10:13;
  volumes.push([sign*.20,1.08,0,.139,.36,.145,leg],
    [sign*.20,.72,-.012,.103,.12,.11,leg],
    [sign*.20,.40,.012,.107,.31,.115,leg+1],
    [sign*.20,.08,0,.075,.15,.08,leg+1],
    [sign*.20,-.12,-.10,.118,.095,.225,leg+2],
    [sign*.335,2.345,0,.12,.145,.137,arm],
    [sign*.42,2.13,0,.096,.265,.105,arm],
    [sign*.46,1.81,0,.077,.10,.083,arm],
    [sign*.47,1.56,0,.082,.25,.09,arm+1],
    [sign*.47,1.165,0,.078,.118,.085,arm+2]);
}
function distance(p,v) {
  const q=p.map((x,i)=>(x-v[i])/v[i+3]);
  const a=Math.hypot(...q), b=Math.hypot(...q.map((x,i)=>x/v[i+3]));
  return b>1e-12?a*(a-1)/b:-Math.min(...v.slice(3,6));
}
function field(p) {
  let d=10;
  for(const v of volumes){const e=distance(p,v),h=Math.max(.035-Math.abs(d-e),0)/.035;d=Math.min(d,e)-h*h*.035*.25;}
  return d;
}
function normal(p) {
  const e=.0002,n=p.map((_,i)=>{const a=p.slice(),b=p.slice();a[i]+=e;b[i]-=e;return field(a)-field(b);});
  const l=Math.hypot(...n);return n.map(x=>x/l);
}
function skin(p) {
  // Establish anatomical ownership BEFORE blending. Hanging hands/forearms can
  // be spatially close to hips/thighs: global nearest-four weights cross-skinned
  // those regions by up to 51%. Proximity is only valid WITHIN an anatomical chain.
  let owner=0,nearest=Infinity;
  for(const v of volumes){const d=distance(p,v);if(d<nearest){nearest=d;owner=v[6];}}
  let allowed;
  if(owner===0)allowed=[0,1];
  else if(owner===1)allowed=[0,1,2];
  else if(owner===2)allowed=[1,2,3];
  else if(owner===3)allowed=[2,3,p[0]<0?4:7];
  else if(owner<10){const base=owner<7?4:7;allowed=owner===base?[3,base,base+1]:owner===base+1?[base,base+1,base+2]:[base+1,base+2];}
  else {const base=owner<13?10:13;allowed=owner===base?[base,base+1,...(p[1]>2.25?[2]:[])]:owner===base+1?[base,base+1,base+2]:[base+2];}
  const scores=new Array(16).fill(0);
  for(const v of volumes)if(allowed.includes(v[6])){const d=Math.max(0,distance(p,v));scores[v[6]]=Math.max(scores[v[6]],Math.exp(-d*d/.0072));}
  const top=allowed.map(j=>({w:scores[j],j})).sort((a,b)=>b.w-a.w||a.j-b.j).slice(0,4),sum=top.reduce((s,v)=>s+v.w,0);
  while(top.length<4)top.push({w:0,j:owner});
  return {owner,joints:top.map(v=>v.j),weights:top.map(v=>v.w/sum)};
}
function matrices() {
  const bind=new Float32Array(256),inverse=new Float32Array(256);
  parts.forEach((p,i)=>{const o=i*16,s=p[6]?-1:1;bind[o]=s*p[3];bind[o+5]=s*p[4];bind[o+10]=p[5];bind[o+15]=1;inverse[o]=s/p[3];inverse[o+5]=s/p[4];inverse[o+10]=1/p[5];inverse[o+15]=1;for(let j=0;j<3;j++){bind[o+12+j]=p[j];inverse[o+12+j]=-p[j]*inverse[o+j*5];}});
  return {bindMatrices:bind,inverseBindMatrices:inverse};
}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
/** Deterministic marching tetrahedra; exported for regression generation checks. */
export function generateGhostBodySurface() {
  const step=.095, nx=14,ny=38,nz=8,origin=[-.6637,-.2829,-.3793];
  const grid=[],values=[];
  const id=(x,y,z)=>(y*(nz+1)+z)*(nx+1)+x;
  for(let y=0;y<=ny;y++)for(let z=0;z<=nz;z++)for(let x=0;x<=nx;x++){const p=[origin[0]+x*step,origin[1]+y*step,origin[2]+z*step];grid.push(p);values.push(field(p));}
  const vertices=[],normals=[],indices=[],edges=new Map();
  const vertex=(a,b)=>{const key=a<b?`${a}:${b}`:`${b}:${a}`;if(edges.has(key))return edges.get(key);const t=values[a]/(values[a]-values[b]),p=grid[a].map((v,i)=>v+(grid[b][i]-v)*t),n=normal(p),index=vertices.length;vertices.push(p);normals.push(n);edges.set(key,index);return index;};
  const tets=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]];
  for(let y=0;y<ny;y++)for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
    const cube=[id(x,y,z),id(x+1,y,z),id(x,y+1,z),id(x+1,y+1,z),id(x,y,z+1),id(x+1,y,z+1),id(x,y+1,z+1),id(x+1,y+1,z+1)];
    for(const tet of tets){
      const ids=tet.map(i=>cube[i]),inside=ids.filter(i=>values[i]<0),outside=ids.filter(i=>values[i]>=0);if(!inside.length||!outside.length)continue;
      // Order by crossing-edge connectivity, avoiding gradient-based ambiguous quads.
      let poly;
      if(inside.length===1)poly=outside.map(b=>vertex(inside[0],b));
      else if(outside.length===1)poly=inside.map(a=>vertex(a,outside[0]));
      else {const [a,b]=inside,[c,d]=outside;poly=[vertex(a,c),vertex(a,d),vertex(b,d),vertex(b,c)];}
      const direction=[0,1,2].map(k=>outside.reduce((s,i)=>s+grid[i][k],0)/outside.length-inside.reduce((s,i)=>s+grid[i][k],0)/inside.length);
      for(let i=1;i<poly.length-1;i++){const tri=[poly[0],poly[i],poly[i+1]],face=cross(sub(vertices[tri[1]],vertices[tri[0]]),sub(vertices[tri[2]],vertices[tri[0]]));if(dot(face,direction)<0)tri.reverse();indices.push(...tri);}
    }
  }
  const joints=[],weights=[],anatomy=[];for(const p of vertices){const s=skin(p);joints.push(...s.joints);weights.push(...s.weights);anatomy.push(s.owner);}
  const surface={positions:new Float32Array(vertices.flat()),normals:new Float32Array(normals.flat()),indices:new Uint16Array(indices),joints:new Uint8Array(joints),weights:new Float32Array(weights),anatomy:new Uint8Array(anatomy),...matrices()};
  return {...surface,points:samplePoints(surface)};
}
// Deterministically sample every existing surface vertex in generation order (2,688).
// EXACT under arbitrary skin transforms: position, normal, joints and weights match
// the triangle vertex bit-for-bit. Interpolating rest positions AND skin weights
// would not commute with varying linear-blend skinning, so no synthesized points.
function samplePoints(surface) {
  return {positions:surface.positions.slice(),normals:surface.normals.slice(),joints:surface.joints.slice(),weights:surface.weights.slice()};
}
export const ghostBodySurface=generateGhostBodySurface();
/** Honest geometry/skin export. Runtime Fresnel/contour or point effects are NOT portable GLB materials.
 * @param {'shader'|'particles'} style @returns {Uint8Array} */
export function exportGhostBodyGlb(style='shader') {
  if(style!=='shader'&&style!=='particles')throw new TypeError('ghost_body_style_invalid');
  const s=ghostBodySurface,g=style==='shader'?s:s.points,views=[],accessors=[],chunks=[];let offset=0;
  function add(array,type,componentType,target) {
    const pad=(4-offset%4)%4;if(pad){chunks.push(new Uint8Array(pad));offset+=pad;}
    const view=views.length,bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);views.push({buffer:0,byteOffset:offset,byteLength:bytes.length,...(target?{target}:{})});chunks.push(bytes);offset+=bytes.length;
    const size={SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[type],accessor={bufferView:view,componentType,count:array.length/size,type};
    if(type==='VEC3'){accessor.min=[0,1,2].map(k=>{let v=Infinity;for(let i=k;i<array.length;i+=3)v=Math.min(v,array[i]);return v;});accessor.max=[0,1,2].map(k=>{let v=-Infinity;for(let i=k;i<array.length;i+=3)v=Math.max(v,array[i]);return v;});}
    accessors.push(accessor);return accessors.length-1;
  }
  const attributes={POSITION:add(g.positions,'VEC3',5126,34962),NORMAL:add(g.normals,'VEC3',5126,34962),JOINTS_0:add(g.joints,'VEC4',5121,34962),WEIGHTS_0:add(g.weights,'VEC4',5126,34962)};
  const primitive={attributes,material:0,mode:style==='shader'?4:0,...(style==='shader'?{indices:add(s.indices,'SCALAR',5123,34963)}:{})},ibm=add(s.inverseBindMatrices,'MAT4',5126,0);
  const endPad=(4-offset%4)%4;if(endPad){chunks.push(new Uint8Array(endPad));offset+=endPad;}
  const doc={asset:{version:'2.0',generator:'AeroBeat B contour pure geometry',extras:{effectPortability:'Geometry and skin only; runtime shader/point treatment is not embedded.'}},extensionsUsed:['KHR_materials_unlit'],scene:0,scenes:[{nodes:Array.from({length:17},(_,i)=>i)}],nodes:[{name:'B contour body',mesh:0,skin:0},...parts.map((_,i)=>({name:`actor-part-${i}`,matrix:Array.from(s.bindMatrices.slice(i*16,i*16+16))}))],meshes:[{primitives:[primitive]}],skins:[{joints:Array.from({length:16},(_,i)=>i+1),inverseBindMatrices:ibm}],materials:[{name:'Cyan unlit export (runtime effect not embedded)',extensions:{KHR_materials_unlit:{}},pbrMetallicRoughness:{baseColorFactor:[.12,.85,.92,1],metallicFactor:0,roughnessFactor:1}}],buffers:[{byteLength:offset}],bufferViews:views,accessors};
  const json=new TextEncoder().encode(JSON.stringify(doc)),jsonLength=(json.length+3)&~3,out=new Uint8Array(12+8+jsonLength+8+offset),dv=new DataView(out.buffer);
  dv.setUint32(0,0x46546c67,true);dv.setUint32(4,2,true);dv.setUint32(8,out.length,true);dv.setUint32(12,jsonLength,true);dv.setUint32(16,0x4e4f534a,true);out.fill(32,20,20+jsonLength);out.set(json,20);const bin=20+jsonLength;dv.setUint32(bin,offset,true);dv.setUint32(bin+4,0x004e4942,true);let cursor=bin+8;for(const chunk of chunks){out.set(chunk,cursor);cursor+=chunk.length;}return out;
}
