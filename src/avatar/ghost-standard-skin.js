// @ts-check
import * as pc from 'playcanvas';

/** @typedef {{name?:string,matrix?:number[],translation?:number[],rotation?:number[],scale?:number[],children?:number[],mesh?:number,skin?:number}} RigNode
 * @typedef {{parents:number[],localMatrices:Float32Array,jointNodes:number[],clips:Record<string,Record<number,number[]>>,clipRootTranslations:Record<string,number[]>,names:string[]}} StandardRig
 */
const fail=()=>new TypeError('ghost_body_glb_invalid');
/** Actual glTF hierarchy, root-local. Root placement is NOT part of this palette.
 * `pose` is a clip name, null (rest), or a per-frame override such as
 * `retargetStandardRig(...)` output: local quaternions keyed by node index.
 * @param {StandardRig} rig @param {Float32Array} inverse @param {string|null|{rotations:Record<number,number[]>}} [pose]
 * @returns {{palette:Float32Array,world:Float32Array}} */
export function standardSkinPalette(rig,inverse,pose=null){
  if(typeof pose==='string'&&!Object.hasOwn(rig.clips,pose))throw new TypeError('ghost_body_pose_invalid');
  if(pose!==null&&typeof pose==='object'&&(typeof pose.rotations!=='object'||pose.rotations===null||Object.entries(pose.rotations).some(([k,q])=>!(/^\d+$/.test(k)&&Number(k)<rig.parents.length)||!Array.isArray(q)||q.length!==4||!q.every(Number.isFinite))))throw new TypeError('ghost_body_pose_invalid');
  if(pose!==null&&typeof pose!=='string'&&typeof pose!=='object')throw new TypeError('ghost_body_pose_invalid');
  /** @type {Record<number,number[]>} */
  const rotations=pose===null?{}:typeof pose==='string'?rig.clips[pose]:pose.rotations,world=new Float32Array(rig.parents.length*16),done=new Set();
  /** @param {number} i @returns {pc.Mat4} */
  function visit(i){
    if(done.has(i))return new pc.Mat4().set(Array.from(world.subarray(i*16,i*16+16)));
    const local=new pc.Mat4().set(Array.from(rig.localMatrices.subarray(i*16,i*16+16))),q=rotations[i];
    if(q)local.setTRS(local.getTranslation(),new pc.Quat(...q),pc.Vec3.ONE);
    const parent=rig.parents[i],m=parent<0?local:new pc.Mat4().mul2(visit(parent),local);
    world.set(m.data,i*16);done.add(i);return m;
  }
  const palette=new Float32Array(rig.jointNodes.length*16);
  rig.jointNodes.forEach((node,i)=>palette.set(new pc.Mat4().mul2(visit(node),new pc.Mat4().set(Array.from(inverse.subarray(i*16,i*16+16)))).data,i*16));
  return {palette,world};
}
/** Validate rigid rest nodes and a tree, allowing non-joint hierarchy nodes.
 * @param {RigNode[]} nodes @param {number[]} roots @param {number[]} joints @param {(node:RigNode)=>number[]} matrix @param {number} [tolerance] float32 rest noise allowance
 * @returns {StandardRig} */
export function standardRig(nodes,roots,joints,matrix,tolerance=2e-6){
  const parents=nodes.map(()=>-1),localMatrices=new Float32Array(nodes.length*16);
  nodes.forEach((node,i)=>{
    const values=matrix(node),m=new pc.Mat4().set(values),scale=m.getScale();
    if(values.length!==16||!values.every(Number.isFinite)||Math.abs(scale.x-1)>tolerance||Math.abs(scale.y-1)>tolerance||Math.abs(scale.z-1)>tolerance||Math.abs(values[3])+Math.abs(values[7])+Math.abs(values[11])+Math.abs(values[15]-1)>tolerance)throw fail();
    // Require a proper rotation, not unit-length sheared/reflected axes.
    const q=new pc.Quat().setFromMat4(m),rebuilt=new pc.Mat4().setTRS(m.getTranslation(),q,pc.Vec3.ONE);
    if(values.some((v,k)=>Math.abs(v-rebuilt.data[k])>tolerance))throw fail();
    localMatrices.set(values,i*16);
    for(const child of node.children??[]){if(!Number.isInteger(child)||child<0||child>=nodes.length||parents[child]!==-1)throw fail();parents[child]=i;}
  });
  const visited=new Set(),visiting=new Set();
  /** @param {number} i */
  function walk(i){if(visiting.has(i)||visited.has(i))throw fail();visiting.add(i);for(const c of nodes[i].children??[])walk(c);visiting.delete(i);visited.add(i);}
  for(const root of roots){if(!Number.isInteger(root)||root<0||root>=nodes.length||parents[root]!==-1)throw fail();walk(root);}
  if(visited.size!==nodes.length||joints.some(i=>!Number.isInteger(i)||!nodes[i]||nodes[i].mesh!==undefined))throw fail();
  return {parents,localMatrices,jointNodes:joints.slice(),clips:{},clipRootTranslations:{},names:joints.map(i=>nodes[i].name??'')};
}
