// @ts-check
// Pure geometry only: no engine, motion solver, textures, or runtime effect.
const profileKeys=['headWidth','headHeight','chestWidth','waistWidth','hipWidth','hipHeight','armRadius','thighRadius','calfRadius','footWidth','footLength','kneeRadius','shoulderCapHeight','trapeziusRadius'];
const profileMaximum={hipHeight:1.6,footWidth:1.6,footLength:1.6,kneeRadius:1.6};
/** Scalar anatomical multipliers, not reference pixels or a second motion solver.
 * @param {object} [profile] */
export function normalizeGhostBodyProfile(profile={}) {
  if(!profile||typeof profile!=='object'||Array.isArray(profile)||![Object.prototype,null].includes(Object.getPrototypeOf(profile)))throw new TypeError('ghost_body_profile_invalid');
  const out=Object.fromEntries(profileKeys.map(key=>[key,1]));
  for(const key of Reflect.ownKeys(profile))if(typeof key!=='string'||!profileKeys.includes(key))throw new TypeError('ghost_body_profile_invalid');
  for(const key of profileKeys){const d=Object.getOwnPropertyDescriptor(profile,key),value=d?.value??1;if(d&&(!Object.hasOwn(d,'value')||typeof d.value!=='number'||!Number.isFinite(d.value)||d.value<.75||d.value>(profileMaximum[key]??1.4)))throw new TypeError('ghost_body_profile_invalid');out[key]=value;}
  return Object.freeze(out);
}
// Bind records: center XYZ, positive scale XYZ, Z rotation in radians. Segment
// local +Y follows shoulder->elbow->wrist, not an old vertical primitive axis.
function createAnatomy(profile) {
  const h=profile, parts=[
    [0,2.95,0,.42*h.headWidth,.52*h.headHeight,.38,0],[0,2.61,0,.18,.2,.18,0],
    [0,2.05,0,.86*h.chestWidth,.92,.42,0],[0,1.46,0,.74*h.hipWidth,.34,.44,Math.PI]
  ];
  const volumes=[
    [0,2.95,0,.202*h.headWidth,.26*h.headHeight,.182,0,0],[0,2.64,0,.092,.17,.09,1,0],
    [0,2.19,0,.305*h.chestWidth,.29,.19,2,0],[0,1.92,0,.245*h.waistWidth,.30,.16,2,0],
    // Anchor the waist-facing top at1.775; add length only below that plane.
    // Bone/bind scales stay fixed, so runtime skin cannot cancel this shape.
    [0,1.52-.255*(h.hipHeight-1),0,.30*h.hipWidth,.255*h.hipHeight,.19,3,0]
  ];
  const armJoints=[];
  for(const sign of [-1,1]) {
    // Small sloping shoulder girdle, not separate muscle anatomy. Both ends
    // overlap the existing neck/chest/cap; it belongs to the torso chain only.
    const medial=[sign*.065*h.chestWidth,2.59,0],lateral=[sign*.31*h.chestWidth,2.36,0];
    const dx=lateral[0]-medial[0],dy=lateral[1]-medial[1];
    volumes.push([...(medial.map((v,i)=>(v+lateral[i])/2)),.10*h.trapeziusRadius,Math.hypot(dx,dy)*.62,.125*h.trapeziusRadius,2,Math.atan2(-dx,dy)]);
    const leg=sign<0?4:7,x=sign*(.20+.10*(h.thighRadius-1)+.12*Math.max(0,h.footWidth-1)+.11*Math.max(0,h.kneeRadius-1));
    parts[leg]=[x,1.04,0,.25*h.thighRadius,.64,.25*h.thighRadius,Math.PI];
    parts[leg+1]=[x,.36,0,.19*h.calfRadius,.72,.19*h.calfRadius,Math.PI];
    parts[leg+2]=[x,-.12,-.1,.25,.2,.46,0];
    volumes.push([x,1.08,0,.139*h.thighRadius,.36,.145*h.thighRadius,leg,0],
      [x,.72,-.012,.103*h.kneeRadius,.12,.11*h.kneeRadius,leg,0],[x,.40,.012,.107*h.calfRadius,.31,.115*h.calfRadius,leg+1,0],
      [x,.08,0,.075,.15,.08,leg+1,0],[x,-.12,-.10,.118*h.footWidth,.095,.225*h.footLength,leg+2,0]);
    const arm=sign<0?10:13,shoulder=[sign*.335*h.chestWidth,2.4,0],elbow=[sign*(.335*h.chestWidth+.265),1.92,0],hand=[sign*(.335*h.chestWidth+.385),1.39,0];
    armJoints.push({shoulder,elbow,hand});
    /** @type {Array<[number,number[],number[],number]>} */
    const segments=[[arm,shoulder,elbow,.096],[arm+1,elbow,hand,.082]];
    for(const [bone,a,b,radius] of segments) {
      const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy),angle=Math.atan2(-dx,dy),center=a.map((v,k)=>(v+b[k])/2);
      parts[bone]=[...center,radius*2*h.armRadius,length,radius*2*h.armRadius,angle];
      volumes.push([...center,radius*h.armRadius,length*.60,radius*1.08*h.armRadius,bone,angle]);
    }
    parts[arm+2]=[...hand,.18*h.armRadius,.22,.18*h.armRadius,parts[arm+1][6]];
    volumes.push([shoulder[0]-sign*.025*h.chestWidth,2.345,0,.13*h.armRadius,.17*h.shoulderCapHeight,.137*h.armRadius,arm,0],
      [...elbow,.09*h.armRadius,.115,.095*h.armRadius,arm,parts[arm][6]],
      [...hand,.078*h.armRadius,.13,.085*h.armRadius,arm+2,parts[arm+1][6]]);
  }
  return {parts,volumes,armJoints};
}
function distance(p,v) {
  const c=Math.cos(v[7]),s=Math.sin(v[7]),dx=p[0]-v[0],dy=p[1]-v[1];
  const q=[(c*dx+s*dy)/v[3],(-s*dx+c*dy)/v[4],(p[2]-v[2])/v[5]];
  const a=Math.hypot(...q), b=Math.hypot(...q.map((x,i)=>x/v[i+3]));
  return b>1e-12?a*(a-1)/b:-Math.min(...v.slice(3,6));
}
function field(p,volumes) {
  let d=10;
  for(const v of volumes){const e=distance(p,v),h=Math.max(.035-Math.abs(d-e),0)/.035;d=Math.min(d,e)-h*h*.035*.25;}
  return d;
}
function normal(p,volumes) {
  const e=.0002,n=p.map((_,i)=>{const a=p.slice(),b=p.slice();a[i]+=e;b[i]-=e;return field(a,volumes)-field(b,volumes);});
  const l=Math.hypot(...n);return n.map(x=>x/l);
}
function skin(p,volumes) {
  // Establish anatomical ownership BEFORE blending. Hanging hands/forearms can
  // be spatially close to hips/thighs: global nearest-four weights cross-skinned
  // those regions by up to 51%. Proximity is only valid WITHIN an anatomical chain.
  let owner=0,nearest=Infinity;
  for(const v of volumes){const d=distance(p,v);if(d<nearest){nearest=d;owner=v[6];}}
  let allowed;
  if(owner===0)allowed=[0,1];
  else if(owner===1)allowed=[0,1,2];
  else if(owner===2)allowed=p[1]>2.3?[1,2]:[1,2,3];
  else if(owner===3)allowed=[2,3]; // Pelvis stays on the torso/hip chain; thighs own their leg blend.
  else if(owner<10){const base=owner<7?4:7;allowed=owner===base?[3,base,base+1]:owner===base+1?[base,base+1,base+2]:[base+1,base+2];}
  else {const base=owner<13?10:13;allowed=owner===base?[base,base+1,...(p[1]>2.25?[2]:[])]:owner===base+1?[base,base+1,base+2]:[base+2];}
  const scores=new Array(16).fill(0);
  for(const v of volumes)if(allowed.includes(v[6])){const d=Math.max(0,distance(p,v));scores[v[6]]=Math.max(scores[v[6]],Math.exp(-d*d/.0072));}
  const top=allowed.map(j=>({w:scores[j],j})).sort((a,b)=>b.w-a.w||a.j-b.j).slice(0,4),sum=top.reduce((s,v)=>s+v.w,0);
  while(top.length<4)top.push({w:0,j:owner});
  return {owner,joints:top.map(v=>v.j),weights:top.map(v=>v.w/sum)};
}
function matrices(parts) {
  const bind=new Float32Array(256),inverse=new Float32Array(256);
  parts.forEach((p,i)=>{
    const o=i*16,c=Math.cos(p[6]),s=Math.sin(p[6]);
    bind[o]=c*p[3];bind[o+1]=s*p[3];bind[o+4]=-s*p[4];bind[o+5]=c*p[4];bind[o+10]=p[5];bind[o+15]=1;
    inverse[o]=c/p[3];inverse[o+4]=s/p[3];inverse[o+1]=-s/p[4];inverse[o+5]=c/p[4];inverse[o+10]=1/p[5];inverse[o+15]=1;
    for(let j=0;j<3;j++){bind[o+12+j]=p[j];inverse[o+12+j]=-(inverse[o+j]*p[0]+inverse[o+4+j]*p[1]+inverse[o+8+j]*p[2]);}
  });
  for(const buffer of [bind,inverse])for(let i=0;i<buffer.length;i++)if(buffer[i]===0)buffer[i]=0;
  return {bindMatrices:bind,inverseBindMatrices:inverse};
}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
/** Deterministic marching tetrahedra; exported for regression generation checks. */
export function generateGhostBodySurface(profile={}) {
  const normalized=normalizeGhostBodyProfile(profile);
  for(const step of [.10,.105,.11,.115,.12]) {
    const surface=buildSurface(normalized,step);
    if(surface.indices.length/3>=6000)continue;
    // Refuse clipped/disconnected surfaces or new limb-contact handles rather
    // than returning a malformed profile. This also bounds index-buffer size.
    const parent=Array.from({length:surface.positions.length/3},(_,i)=>i),edges=new Map();
    const root=i=>parent[i]===i?i:(parent[i]=root(parent[i]));
    for(let t=0;t<surface.indices.length;t+=3)for(let k=0;k<3;k++) {
      const a=surface.indices[t+k],b=surface.indices[t+(k+1)%3],key=a<b?`${a}:${b}`:`${b}:${a}`;
      edges.set(key,(edges.get(key)??0)+1);parent[root(a)]=root(b);
    }
    if(!parent.length||new Set(parent.map((_,i)=>root(i))).size!==1||parent.length-edges.size+surface.indices.length/3!==2||[...edges.values()].some(n=>n!==2))throw new TypeError('ghost_body_profile_invalid');
    return surface;
  }
  throw new TypeError('ghost_body_profile_invalid');
}
function buildSurface(normalized,step) {
  const {parts,volumes,armJoints}=createAnatomy(normalized);
  const origin=[-1.1437,-.2829,-.4793],nx=Math.ceil(2.3/step),ny=Math.ceil(3.8/step),nz=Math.ceil(1/step);
  const grid=[],values=[];
  const id=(x,y,z)=>(y*(nz+1)+z)*(nx+1)+x;
  for(let y=0;y<=ny;y++)for(let z=0;z<=nz;z++)for(let x=0;x<=nx;x++){const p=[origin[0]+x*step,origin[1]+y*step,origin[2]+z*step];grid.push(p);values.push(field(p,volumes));}
  const vertices=[],normals=[],indices=[],edges=new Map();
  const vertex=(a,b)=>{const key=a<b?`${a}:${b}`:`${b}:${a}`;if(edges.has(key))return edges.get(key);const t=values[a]/(values[a]-values[b]),p=grid[a].map((v,i)=>v+(grid[b][i]-v)*t),n=normal(p,volumes),index=vertices.length;vertices.push(p);normals.push(n);edges.set(key,index);return index;};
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
  const joints=[],weights=[],anatomy=[];for(const p of vertices){const s=skin(p,volumes);joints.push(...s.joints);weights.push(...s.weights);anatomy.push(s.owner);}
  const surface={positions:new Float32Array(vertices.flat()),normals:new Float32Array(normals.flat()),indices:new Uint16Array(indices),joints:new Uint8Array(joints),weights:new Float32Array(weights),anatomy:new Uint8Array(anatomy),profile:normalized,armJoints,...matrices(parts)};
  return {...surface,points:samplePoints(surface)};
}
// Deterministically sample every existing surface vertex in generation order.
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
  const doc={asset:{version:'2.0',generator:'AeroBeat B contour pure geometry',extras:{effectPortability:'Geometry and skin only; runtime shader/point treatment is not embedded.'}},extensionsUsed:['KHR_materials_unlit'],scene:0,scenes:[{nodes:Array.from({length:17},(_,i)=>i)}],nodes:[{name:'B contour body',mesh:0,skin:0},...Array.from({length:16},(_,i)=>({name:`actor-part-${i}`,matrix:Array.from(s.bindMatrices.slice(i*16,i*16+16))}))],meshes:[{primitives:[primitive]}],skins:[{joints:Array.from({length:16},(_,i)=>i+1),inverseBindMatrices:ibm}],materials:[{name:'Cyan unlit export (runtime effect not embedded)',extensions:{KHR_materials_unlit:{}},pbrMetallicRoughness:{baseColorFactor:[.12,.85,.92,1],metallicFactor:0,roughnessFactor:1}}],buffers:[{byteLength:offset}],bufferViews:views,accessors};
  const json=new TextEncoder().encode(JSON.stringify(doc)),jsonLength=(json.length+3)&~3,out=new Uint8Array(12+8+jsonLength+8+offset),dv=new DataView(out.buffer);
  dv.setUint32(0,0x46546c67,true);dv.setUint32(4,2,true);dv.setUint32(8,out.length,true);dv.setUint32(12,jsonLength,true);dv.setUint32(16,0x4e4f534a,true);out.fill(32,20,20+jsonLength);out.set(json,20);const bin=20+jsonLength;dv.setUint32(bin,offset,true);dv.setUint32(bin+4,0x004e4942,true);let cursor=bin+8;for(const chunk of chunks){out.set(chunk,cursor);cursor+=chunk.length;}return out;
}
