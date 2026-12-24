// @ts-check
// Pure layered-outfit composition: separate garment GLBs bind by canonical joint
// NAME onto the base body's skeleton. One skeleton and one palette; no garment
// rig is ever evaluated. Covered base triangles are hidden, never deleted.
import { importGhostLayerGlb } from './ghost-body-import.js';
import { importGhostPropGlb } from './ghost-prop-import.js';

/** Low-tier triangle budgets per layer and the body/clothing draw ceiling per view. */
export const ghostLayerBudgets=Object.freeze({body:4000,shirt:800,shorts:600,shoes:500,maxDraws:4});
/** Worn-equipment low-tier triangle budgets per instance, and at most 5 visible pieces per mode
 * (two hands, head, two knees); equipment draws are additional to maxDraws. */
/** Approved per-body low-tier exceptions (C4, Dec 11 10:42 ET): hand edge rings only,
 * on the two reviewed Meshy bodies, conditional on real Quest performance. Keyed by
 * the base GLB's `asset.extras.aerobeatBody` or the prop `body` tag; other targets unchanged. */
export const ghostBodyBudgetExceptions=Object.freeze({'ghost-male-meshy-001':5000,'ghost-female-meshy-001':5000});
export const ghostPropBudgets=Object.freeze({LeftHand:2000,RightHand:2000,Head:1200,LeftLeg:400,RightLeg:400,maxProps:5});
const slots=/** @type {const} */(['shirt','shorts','shoes']);
const fail=()=>new TypeError('ghost_layers_invalid');

/** @typedef {import('./ghost-body-import.js').GhostSurface} GhostSurface
 * @typedef {import('./ghost-prop-import.js').GhostProp & {slot:number,joints:Uint8Array,weights:Float32Array}} GhostBoundProp
 * @typedef {{base:GhostSurface,layers:GhostSurface[],props:GhostBoundProp[],bodyIndices:Uint16Array|Uint32Array,hiddenTriangles:number,triangleCounts:Record<string,number>,overBudget:string[]}} GhostLayeredBody */

/** Base triangles minus every coverage group named by worn garments. Unknown
 * group names are rejected rather than silently exposing skin.
 * @param {GhostSurface} base @param {string[]} groups @returns {Uint16Array|Uint32Array} */
export function visibleBaseIndices(base,groups){
  const hidden=new Set();
  for(const group of groups){
    const triangles=base.coverage?.[group];
    if(!triangles)throw fail();
    for(const t of triangles)hidden.add(t);
  }
  const source=base.indices,out=new (source.constructor===Uint32Array?Uint32Array:Uint16Array)(source.length-hidden.size*3);
  let n=0;
  for(let t=0;t<source.length/3;t++)if(!hidden.has(t)){out[n++]=source[t*3];out[n++]=source[t*3+1];out[n++]=source[t*3+2];}
  return out;
}

/** Remap one garment onto the base palette. Its joints are matched by name and
 * its inverse binds must equal the base's for the same joint (same rest skeleton).
 * The returned surface shares the base rig and inverse binds.
 * @param {GhostSurface} base @param {GhostSurface} garment @returns {GhostSurface} */
export function bindGarmentToBase(base,garment){
  const baseRig=base.standardRig,rig=garment.standardRig;
  if(!baseRig||!rig||!garment.garment)throw fail();
  const remap=rig.names.map((name,i)=>{
    const target=baseRig.names.indexOf(name);
    if(!name||target<0)throw fail();
    for(let k=0;k<16;k++)if(Math.abs(garment.inverseBindMatrices[i*16+k]-base.inverseBindMatrices[target*16+k])>1e-4)throw fail();
    return target;
  });
  const joints=garment.joints.map(j=>remap[j]);
  return {...garment,joints,standardRig:baseRig,inverseBindMatrices:base.inverseBindMatrices,bindMatrices:base.bindMatrices,
    points:{...garment.points,joints:joints.slice()}};
}

/** Map a fitted prop's skin to the base palette, or give rigid gear one joint.
 * Its vertices are already in the base's rest/mesh space.
 * @param {GhostSurface} base @param {import('./ghost-prop-import.js').GhostProp} prop @returns {GhostBoundProp} */
export function bindPropToBase(base,prop){
  const names=base.standardRig?.names,slot=names?.indexOf(prop.joint)??-1;
  if(!names||slot<0)throw fail();
  if(prop.skin){
    // Skinned prop: same rule as garments, matched by joint NAME onto the base rest skeleton.
    const remap=prop.skin.names.map((name,i)=>{const t=names.indexOf(name);if(t<0)throw fail();
      for(let k=0;k<16;k++)if(Math.abs(prop.skin.inverseBindMatrices[i*16+k]-base.inverseBindMatrices[t*16+k])>1e-4)throw fail();return t;});
    return {...prop,slot,joints:prop.skin.joints.map(j=>remap[j]),weights:prop.skin.weights};
  }
  const count=prop.positions.length/3,joints=new Uint8Array(count*4),weights=new Float32Array(count*4);
  for(let i=0;i<count;i++){joints[i*4]=slot;weights[i*4]=1;}
  return {...prop,slot,joints,weights};
}
/** Compose an outfit: at most one garment per slot. Budgets are reported, not
 * enforced, because high review meshes legitimately exceed the low tier.
 * At most one worn prop per primary joint and mode, including weighted pads.
 * @param {GhostSurface} base @param {GhostSurface[]} garments
 * @param {import('./ghost-prop-import.js').GhostProp[]} [props]
 * @param {string|null} [bodyId] reviewed body identity for an approved budget exception;
 *   defaults to the props' shared `body` tag @returns {GhostLayeredBody} */
export function composeGhostLayers(base,garments,props=[],bodyId=null){
  if(!base.standardRig||base.garment||!Array.isArray(garments)||garments.length>ghostLayerBudgets.maxDraws-1)throw fail();
  const seen=new Set(),layers=garments.map(g=>{if(!g.garment||seen.has(g.garment.slot))throw fail();seen.add(g.garment.slot);return bindGarmentToBase(base,g);});
  layers.sort((a,b)=>slots.indexOf(/** @type {GhostSurface['garment'] & {}} */(a.garment).slot)-slots.indexOf(/** @type {GhostSurface['garment'] & {}} */(b.garment).slot));
  const bodyIndices=visibleBaseIndices(base,layers.flatMap(l=>l.garment?.covers??[]));
  /** @type {Record<string,number>} */ const triangleCounts={body:base.indices.length/3};
  for(const l of layers)triangleCounts[/** @type {string} */(l.garment?.slot)]=l.indices.length/3;
  // Explicit ID, then the base's own aerobeatBody tag, then a shared prop body tag.
  const id=bodyId??base.bodyId??(props.length&&props.every(p=>p.body===props[0].body)?props[0].body:null);
  const bodyBudget=(id&&ghostBodyBudgetExceptions[/** @type {'ghost-male-meshy-001'} */(id)])||ghostLayerBudgets.body;
  const overBudget=Object.entries(triangleCounts).filter(([k,v])=>v>(k==='body'?bodyBudget:ghostLayerBudgets[/** @type {'shirt'|'shorts'|'shoes'} */(k)])).map(([k])=>k);
  // The cap is per mode: Flow and Boxing sets share the knee pads but swap hand equipment.
  if(!Array.isArray(props)||['flow','boxing'].some(m=>props.filter(p=>p.modes.includes(/** @type {'flow'} */(m))).length>ghostPropBudgets.maxProps))throw fail();
  const worn=new Set(),bound=props.map(p=>{for(const m of p.modes){const k=p.joint+':'+m;if(worn.has(k))throw fail();worn.add(k);}return bindPropToBase(base,p);});
  for(const p of bound){const k=`prop:${p.joint}:${p.modes.join('+')}`;triangleCounts[k]=p.indices.length/3;if(triangleCounts[k]>ghostPropBudgets[/** @type {'Head'} */(p.joint)])overBudget.push(k);}
  return {base,layers,props:bound,bodyIndices,hiddenTriangles:(base.indices.length-bodyIndices.length)/3,triangleCounts,overBudget};
}

/** Parse base + garment + prop GLB bytes and compose. @param {ArrayBuffer|Uint8Array} baseBytes
 * @param {(ArrayBuffer|Uint8Array)[]} [garmentBytes] @param {(ArrayBuffer|Uint8Array)[]} [propBytes] @param {string|null} [bodyId] @returns {GhostLayeredBody} */
export function importGhostLayeredBody(baseBytes,garmentBytes=[],propBytes=[],bodyId=null){
  return composeGhostLayers(importGhostLayerGlb(baseBytes),garmentBytes.map(b=>importGhostLayerGlb(b)),propBytes.map(b=>importGhostPropGlb(b)),bodyId);
}
