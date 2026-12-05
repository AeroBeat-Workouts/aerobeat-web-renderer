import assert from 'node:assert/strict';
import {ghostBodySurface as s,generateGhostBodySurface,exportGhostBodyGlb,normalizeGhostBodyProfile} from '../src/ghost-body.js';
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
  const owners=tri.map(i=>s.anatomy[i]);assert.ok(!(owners.some(x=>x>=10)&&owners.some(x=>x>=3&&x<=9)),'no arm/hip-leg contact bridge');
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
// A-pose controls establish actual segment direction, endpoints, and hand centers.
for(let side=0;side<2;side++){
  const sign=side===0?-1:1,{shoulder,elbow,hand}=s.armJoints[side],base=side===0?10:13;
  for(const [actual,expected] of [[shoulder,[sign*.335,2.4,0]],[elbow,[sign*.6,1.92,0]],[hand,[sign*.72,1.39,0]]])actual.forEach((v,k)=>near(v,expected[k]));
  assert.ok(Math.abs(hand[0])>.65&&Math.abs(elbow[0])>.55,'hands/elbows clear of hips');
  for(const [bone,a,b] of [[base,shoulder,elbow],[base+1,elbow,hand]]){
    const o=bone*16;
    for(let axis=0;axis<3;axis++){
      near(s.bindMatrices[o+12+axis]-.5*s.bindMatrices[o+4+axis],a[axis]);
      near(s.bindMatrices[o+12+axis]+.5*s.bindMatrices[o+4+axis],b[axis]);
    }
    near(Math.hypot(...s.bindMatrices.slice(o+4,o+7)),Math.hypot(...sub(b,a)));
    assert.ok(Math.abs(s.bindMatrices[o+4])>.1,'actual oblique A-pose axis, not recentered vertical bind');
  }
  const o=(base+2)*16;
  for(let axis=0;axis<3;axis++){
    near(s.bindMatrices[o+12+axis],hand[axis]);
    const local=s.inverseBindMatrices[o+axis]*hand[0]+s.inverseBindMatrices[o+4+axis]*hand[1]+s.inverseBindMatrices[o+8+axis]*hand[2]+s.inverseBindMatrices[o+12+axis];
    near(local,0);
  }
}
// Bind * inverseBind = identity for every actor part, including downward axes and scales.
for(let b=0;b<16;b++)for(let c=0;c<4;c++)for(let r=0;r<4;r++){
  let value=0;for(let k=0;k<4;k++)value+=s.bindMatrices[b*16+k*4+r]*s.inverseBindMatrices[b*16+c*4+k];near(value,r===c?1:0);
}
const regenerated=generateGhostBodySurface();for(const key of ['positions','normals','indices','joints','weights','bindMatrices','inverseBindMatrices'])assert.deepEqual(s[key],regenerated[key]);assert.deepEqual(s.points,regenerated.points);
// Bounded multipliers affect real 3D ellipsoids. Every accepted sample remains
// closed/connected/genus-zero, under budget, semantically weighted and point-exact.
const defaults=normalizeGhostBodyProfile();assert.ok(Object.isFrozen(defaults));
assert.deepEqual(Object.values(defaults),new Array(14).fill(1));
assert.equal(defaults.hipHeight,1);
for(const value of [.749,1.601,NaN,Infinity,'1'])assert.throws(()=>normalizeGhostBodyProfile({hipHeight:value}),/ghost_body_profile_invalid/);
for(const value of [.75,1.6])assert.equal(normalizeGhostBodyProfile({hipHeight:value}).hipHeight,value);
assert.equal(defaults.trapeziusRadius,1);
for(const value of [.749,1.401,NaN,Infinity,'1'])assert.throws(()=>normalizeGhostBodyProfile({trapeziusRadius:value}),/ghost_body_profile_invalid/);
for(const value of [.75,1.4])assert.equal(normalizeGhostBodyProfile({trapeziusRadius:value}).trapeziusRadius,value);
for(const invalid of [null,[],1,{unknown:1},{armRadius:NaN},{armRadius:Infinity},{hipWidth:.749},{calfRadius:1.401},{footWidth:1.601},{footLength:1.601},{kneeRadius:1.601},{shoulderCapHeight:1.401},{headWidth:'1'},{get headHeight(){throw new Error('getter executed');}}])assert.throws(()=>normalizeGhostBodyProfile(invalid),/ghost_body_profile_invalid/);
// Preserve all original32 generic profiles exactly: omitted hipHeight means1.
const originalKeys=Object.keys(defaults).filter(k=>k!=='hipHeight');
const originalProfiles=[Object.fromEntries(originalKeys.map(k=>[k,.75])),Object.fromEntries(originalKeys.map(k=>[k,1.4])),...originalKeys.flatMap(k=>[.75,1.4].map(v=>({[k]:v})))];
originalProfiles.push(...['footWidth','footLength','kneeRadius'].map(k=>({[k]:1.6})),{...Object.fromEntries(originalKeys.map(k=>[k,1.4])),footWidth:1.6,footLength:1.6,kneeRadius:1.6});
const profiles=[...originalProfiles,...[.75,1.4,1.6].map(hipHeight=>({hipHeight})),{...originalProfiles.at(-1),hipHeight:1.6}];
// Embedded anatomy snapshots: no dependency on external assembly/evidence at test time.
// COARSE012: runtime-candidate/design/ghosts/evidence/round4-calibration2-gpu-baseline-001/iteration-000/profile.json.
// BEST49: round4-parent-gpu-fit-calibration2-001/history.json bestProfile, bestIteration48 (49th sample).
const fittedSnapshots=[
  {name:'COARSE012',anatomy:{headWidth:1,headHeight:1.06,chestWidth:1.18,waistWidth:1.12,hipWidth:1.18,armRadius:1.3,thighRadius:1.36,calfRadius:1.36,footWidth:1,footLength:1,kneeRadius:1.08,shoulderCapHeight:1}},
  {name:'BEST49',anatomy:{headWidth:1.06,headHeight:1.06,chestWidth:1.24,waistWidth:1.1800000000000002,hipWidth:1.24,armRadius:1.36,thighRadius:1.4,calfRadius:1.4,footWidth:1.06,footLength:.94,kneeRadius:1.08,shoulderCapHeight:1.06}}
];
const fittedCases=fittedSnapshots.flatMap(snapshot=>[undefined,.75,1.4].map(radius=>({
  name:`${snapshot.name}/trapeziusRadius=${radius??'default'}`,
  profile:radius===undefined?{...snapshot.anatomy}:{...snapshot.anatomy,trapeziusRadius:radius}
})));
// Independent18 crossed hip cases; never inherit the original girdle ROI gates.
const hipFittedCases=fittedCases.flatMap(row=>[.75,1,1.6].map(hipHeight=>({name:`${row.name}/hipHeight=${hipHeight}`,profile:{...row.profile,hipHeight}})));
assert.equal(originalProfiles.length+fittedCases.length,38);
assert.equal(fittedCases.length,6);assert.equal(hipFittedCases.length,18);
const cases=[...profiles.map((profile,i)=>({name:`bounded-profile-${i}`,profile})),...fittedCases,...hipFittedCases];
const girdleMeasurements=[],hipMeasurements=[];
let maxProfileTriangles=0;
for(const {name,profile} of cases){
  let g;try{g=generateGhostBodySurface(profile);}catch(error){throw new Error(`${name}: surface generation failed`,{cause:error});}
  const n=g.positions.length/3,parent=Array.from({length:n},(_,i)=>i),edges=new Map(),root=i=>parent[i]===i?i:(parent[i]=root(parent[i]));
  maxProfileTriangles=Math.max(maxProfileTriangles,g.indices.length/3);assert.ok(g.indices.length/3<6000);assert.ok(Object.isFrozen(g.profile));
  for(let t=0;t<g.indices.length;t+=3)for(let k=0;k<3;k++){const a=g.indices[t+k],b=g.indices[t+(k+1)%3],key=a<b?`${a}:${b}`:`${b}:${a}`;edges.set(key,(edges.get(key)??0)+1);parent[root(a)]=root(b);}
  assert.equal(new Set(parent.map((_,i)=>root(i))).size,1);assert.equal(n-edges.size+g.indices.length/3,2);for(const v of edges.values())assert.equal(v,2);
  for(const key of ['positions','normals','joints','weights'])assert.deepEqual(g.points[key],g[key]);
  for(let i=0;i<n;i++){
    const owner=g.anatomy[i];near(g.weights.slice(i*4,i*4+4).reduce((a,b)=>a+b),1);
    for(let k=0;k<4;k++){const joint=g.joints[i*4+k],weight=g.weights[i*4+k];assert.ok(Number.isFinite(weight));if(owner>=3&&owner<=9&&joint>=10)assert.equal(weight,0);if((owner===12||owner===15)&&joint!==owner)assert.equal(weight,0);
      if(owner===2&&g.positions[i*3+1]>2.3&&joint!==1&&joint!==2)assert.equal(weight,0,`${name}: upper girdle has no hip/arm weights`);
      if(owner===3&&joint!==2&&joint!==3)assert.equal(weight,0,`${name}: pelvis has no leg/arm tether weights`);
    }
  }
  if([...fittedCases,...hipFittedCases].some(c=>c.name===name)){
    const hips=[],central=[];
    for(let i=0;i<n;i++)if(g.anatomy[i]===3){
      const rest=Array.from(g.positions.slice(i*3,i*3+3));hips.push(rest);
      if(Math.abs(rest[0])<.09*g.profile.hipWidth)central.push({i,rest});
    }
    assert.ok(central.length>10,`${name}: actual central crotch surface populated`);
    const bottom=Math.min(...central.map(p=>p.rest[1])),top=Math.max(...central.map(p=>p.rest[1]));
    const width=Math.max(...hips.map(p=>p[0]))-Math.min(...hips.map(p=>p[0]));
    const depth=Math.max(...central.map(p=>p.rest[2]))-Math.min(...central.map(p=>p.rest[2]));
    assert.ok(depth>.25,`${name}: crotch retains genuine 3D depth`);
    assert.ok(top>1.64&&top<1.81,`${name}: top-anchored upper hip remains coherent with waist`);
    const posedBottoms=[];
    // Observed actual042 calibration2 baseline: hip and torso skin matrices are
    // identity plus Y .105 Flow / .13 Boxing. Also retain observed dffee17
    // upper-chest capture: pelvis1.60/1.555 yields Y .14/.095 for hip+torso.
    // Snapshot: round4-upper-chest-gpu-dffee17-001/iteration-000/profile.json.
    // Evaluate actual weighted vertices, not only rest shape or part scales.
    for(const [mode,translationY] of [['flow',.1050000414],['boxing',.1300001293],['dffee17-flow',.14],['dffee17-boxing',.095]]){
      const posed=central.map(({i,rest})=>{
        const out=[0,0,0];
        for(let k=0;k<4;k++){
          const slot=i*4+k,w=g.weights[slot],j=g.joints[slot];if(w===0)continue;
          assert.ok(j===2||j===3,`${name}/${mode}: actual crotch has only torso/hip influence`);
          for(let a=0;a<3;a++)out[a]+=w*(rest[a]+(a===1?translationY:0));
        }
        near(out[0],rest[0]);near(out[2],rest[2]);near(out[1],rest[1]+translationY);return out;
      });
      const posedBottom=Math.min(...posed.map(p=>p[1]));near(posedBottom,bottom+translationY);
      posedBottoms.push({mode,bottom:posedBottom});
    }
    hipMeasurements.push({name,height:g.profile.hipHeight,bottom,top,width,depth,posedBottoms,bind:g.bindMatrices,inverse:g.inverseBindMatrices,armJoints:g.armJoints});
    // Retain the original six focused girdle probes at their pinned hipHeight1;
    // crossed height cases above exercise pelvis shape/topology/semantic weights.
    // Marching-grid step can change with total triangle budget, so a tiny sampled
    // upper-girdle bin is not an independent height acceptance criterion.
    if(fittedCases.some(c=>c.name===name)){
    const sides=[];
    for(const sign of [-1,1]){
      // Real owner2 surface, not an ellipsoid/bone proxy or 2D silhouette score.
      // The old torso ellipsoid tops out at y2.48; these bins require new filled
      // medial/lateral upper-girdle surface and a neck-to-shoulder downward slope.
      const bins=[[.12,.20],[.20,.26]].map(([lo,hi])=>{
        const points=[];
        for(let i=0;i<n;i++){
          const x=sign*g.positions[i*3]/g.profile.chestWidth,y=g.positions[i*3+1];
          if(g.anatomy[i]===2&&x>=lo&&x<=hi&&y>2.3&&y<2.75)points.push(Array.from(g.positions.slice(i*3,i*3+3)));
        }
        assert.ok(points.length>=3,`${name}/${sign}: actual upper-girdle vertices in ${lo}..${hi}`);
        return {vertices:points.length,top:Math.max(...points.map(p=>p[1])),depth:Math.max(...points.map(p=>p[2]))-Math.min(...points.map(p=>p[2]))};
      });
      assert.ok(bins[0].top>2.54,`${name}/${sign}: filled medial girdle above old torso cut`);
      assert.ok(bins[1].top>2.485,`${name}/${sign}: filled lateral girdle above old torso cut (coarse sampled surface)`);
      assert.ok(bins[0].top-bins[1].top>.015,`${name}/${sign}: actual neck-to-shoulder top slopes downward`);
      assert.ok(bins.every(b=>b.depth>.06),`${name}/${sign}: bridge has real 3D depth`);
      sides.push({sign,bins});
    }
    // Observed actual042 calibration2-baseline uploaded palettes, embedded here.
    // These are skin matrices (already include inverse bind), not logical bones.
    const observedPalettes=[
      {mode:'flow',torsoY:.1050000414,neckScaleY:1.199999928,neckY:-.4919998646},
      {mode:'boxing',torsoY:.1300001293,neckScaleY:1.700000048,neckY:-1.747000098}
    ];
    const observed=[];
    for(const palette of observedPalettes){
      const selected=new Map();
      for(let i=0;i<n;i++){
        const rest=Array.from(g.positions.slice(i*3,i*3+3)),x=Math.abs(rest[0])/g.profile.chestWidth;
        if(g.anatomy[i]!==2||x<.12||x>.26||rest[1]<2.48||rest[1]>2.75)continue;
        const posed=[0,0,0];
        for(let k=0;k<4;k++){
          const joint=g.joints[i*4+k],weight=g.weights[i*4+k];if(weight===0)continue;
          assert.ok(joint===1||joint===2,`${name}: observed palette girdle uses only neck/torso`);
          const transformed=joint===1?[rest[0],palette.neckScaleY*rest[1]+palette.neckY,rest[2]]:[rest[0],rest[1]+palette.torsoY,rest[2]];
          for(let axis=0;axis<3;axis++)posed[axis]+=weight*transformed[axis];
        }
        assert.ok(posed.every(Number.isFinite));
        near(posed[0],rest[0]);near(posed[2],rest[2]);
        assert.ok(posed[1]>rest[1]-.012,`${name}/${palette.mode}: high girdle does not fall into torso`);
        selected.set(i,{rest,posed});
      }
      const tops=[];
      for(const sign of [-1,1]){
        const points=[...selected.values()].filter(p=>sign*p.rest[0]>0);
        assert.ok(points.length>=3,`${name}/${palette.mode}: bilateral actual high girdle remains populated`);
        const span=(key,axis)=>Math.max(...points.map(p=>p[key][axis]))-Math.min(...points.map(p=>p[key][axis]));
        assert.ok(span('posed',0)>.045*g.profile.chestWidth,`${name}/${palette.mode}: broad high girdle stays filled`);
        near(span('posed',0),span('rest',0));near(span('posed',2),span('rest',2));
        const top=Math.max(...points.map(p=>p.posed[1]));
        assert.ok(top>2.59,`${name}/${palette.mode}: actual deformed crest stays high`);tops.push(top);
      }
      let triangles=0;
      for(let t=0;t<g.indices.length;t+=3){
        const points=Array.from(g.indices.slice(t,t+3),i=>selected.get(i));if(points.some(p=>!p))continue;
        const before=cross(sub(points[1].rest,points[0].rest),sub(points[2].rest,points[0].rest));
        const after=cross(sub(points[1].posed,points[0].posed),sub(points[2].posed,points[0].posed));
        assert.ok(before.reduce((sum,v,i)=>sum+v*after[i],0)>0,`${name}/${palette.mode}: actual high-girdle triangle does not flip`);triangles++;
      }
      assert.ok(triangles>=2,`${name}/${palette.mode}: inspect actual indexed girdle triangles`);
      observed.push({mode:palette.mode,vertices:selected.size,triangles,tops});
    }
    girdleMeasurements.push({name,sides,observed});
    }
  }
  for(let b=0;b<16;b++)for(let c=0;c<4;c++)for(let r=0;r<4;r++){let v=0;for(let k=0;k<4;k++)v+=g.bindMatrices[b*16+k*4+r]*g.inverseBindMatrices[b*16+c*4+k];near(v,c===r?1:0);}
}
for(const snapshot of fittedSnapshots){
  const low=girdleMeasurements.find(row=>row.name===`${snapshot.name}/trapeziusRadius=0.75`);
  const high=girdleMeasurements.find(row=>row.name===`${snapshot.name}/trapeziusRadius=1.4`);
  assert.ok(low&&high);
  for(let side=0;side<2;side++){
    const depth=row=>row.sides[side].bins.reduce((sum,bin)=>sum+bin.depth,0);
    assert.ok(depth(high)>depth(low)*1.1,`${snapshot.name}/${side}: trapeziusRadius expands actual upper-girdle 3D depth`);
  }
}
for(const base of fittedCases.filter(c=>c.profile.hipHeight===undefined)){
  const neutral=hipMeasurements.find(row=>row.name===base.name);
  const low=hipMeasurements.find(row=>row.name===`${base.name}/hipHeight=0.75`);
  const high=hipMeasurements.find(row=>row.name===`${base.name}/hipHeight=1.6`);
  assert.ok(neutral&&low&&high);
  assert.ok(low.bottom>neutral.bottom+.08,`${base.name}: short hip raises actual central crotch`);
  assert.ok(high.bottom<neutral.bottom-.20,`${base.name}: tall hip lowers actual central crotch`);
  for(const row of [low,high]){
    assert.ok(row.width<=neutral.width*1.08,`${row.name}: hipHeight does not widen pelvis`);
    assert.ok(Math.abs(row.depth-neutral.depth)<.04,`${row.name}: hipHeight preserves depth`);
    assert.ok(Math.abs(row.top-neutral.top)<.08,`${row.name}: upper hip stays anchored at waist`);
    assert.deepEqual(row.bind,neutral.bind,`${row.name}: geometry-only height never changes bind`);
    assert.deepEqual(row.inverse,neutral.inverse,`${row.name}: geometry-only height never changes inverse bind`);
    assert.deepEqual(row.armJoints,neutral.armJoints,`${row.name}: calibrated arm geometry unchanged`);
    row.posedBottoms.forEach((posed,i)=>near(posed.bottom-neutral.posedBottoms[i].bottom,row.bottom-neutral.bottom));
  }
}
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
console.log(JSON.stringify({result:'PASS',vertices:s.positions.length/3,triangles:s.indices.length/3,points:s.points.positions.length/3,profileCases:cases.length,originalProfileCases:originalProfiles.length+fittedCases.length,fittedProfileCases:fittedCases.length,hipFittedProfileCases:hipFittedCases.length,girdleMeasurements,hipMeasurements:hipMeasurements.map(({bind,inverse,armJoints,...row})=>row),maxProfileTriangles,bytes:sizes,checks:'finite unit normals, closed connected genus-zero surface, normalized skin, exact vertex samples with bit-identical position/normal/joints/weights, bind inverse, deterministic regeneration/export, GLB2 skin/accessors/one primitive'},null,2));
