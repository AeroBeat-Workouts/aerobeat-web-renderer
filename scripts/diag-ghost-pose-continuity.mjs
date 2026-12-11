// Frame-to-frame pose continuity of the live standard-rig retarget (diagnostic, not a gate).
// For each real recording × body, steps frames in order exactly like the facade
// (actor.setFrame, then actor.setEffectTime(songMs)) and measures per joint the
// world-rotation change (deg) and world-position change (WU) between consecutive
// frames, plus the mapped hand-goal change.
// Classification of every joint change > --min degrees between frames k-1 and k:
// the actual retarget targets of both frames (actor.solvedTargets) are interpolated
// in SUB substeps (points/scalars lerp, quaternions hemisphere-aligned slerp) and
// re-solved. A continuous solver spreads the change over the substeps (input jump);
// a discontinuity keeps one substep carrying most of it (solver-induced jump).
// Usage: node scripts/diag-ghost-pose-continuity.mjs [--events N] [--min deg] [--json out.json]
import {readFileSync,writeFileSync,existsSync} from 'node:fs';import * as pc from 'playcanvas';
import {GhostActor,normalizeGhostFrame} from '../src/ghost-actor.js';
import {retargetStandardRig} from '../src/ghost-retarget.js';
import {standardSkinPalette} from '../src/ghost-standard-skin.js';
const args=process.argv.slice(2),opt=k=>{const i=args.indexOf(k);return i<0?null:args[i+1];};
const EVENTS=Number(opt('--events')??10),MIN=Number(opt('--min')??10),JSON_OUT=opt('--json'),SUB=64,SOLVER_STEP=6;
const fx='test/fixtures/ghost-layered/',meshy='/home/derrick/.dsh/projects/aerobeat/.ghosts-runtime-candidate/design/ghosts/evidence/meshy-remesh-001/bodies/';
const bodies=[['base',fx+'base.glb'],['meshy-male',meshy+'ghost-male-meshy-001.glb'],['meshy-female',meshy+'ghost-female-meshy-001.glb']].filter(([,p])=>existsSync(p));
const canvas={width:64,height:64,style:{},addEventListener(){},removeEventListener(){},getBoundingClientRect:()=>({left:0,top:0,width:64,height:64})};
const device=new pc.NullGraphicsDevice(canvas,{}),app=new pc.AppBase(canvas),o=new pc.AppOptions();o.graphicsDevice=device;o.componentSystems=[pc.RenderComponentSystem];app.init(o);
const R2D=180/Math.PI;
const qdeg=(a,b)=>2*Math.acos(Math.min(1,Math.abs(a.x*b.x+a.y*b.y+a.z*b.z+a.w*b.w)))*R2D;
const qa=a=>new pc.Quat(a[0],a[1],a[2],a[3]),V=a=>new pc.Vec3(a[0],a[1],a[2]);
const pct=(v,p)=>{const s=v.slice().sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*(s.length-1)+.5))]??0;};
/** Interpolate two retarget target objects (same shape). */
function mix(a,b,t){
  if(typeof a==='number')return a+(b-a)*t;
  if(a===null||typeof a!=='object')return a;
  if(Array.isArray(a)){
    if(a.length===4){const d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3],bb=d<0?b.map(v=>-v):b,q=new pc.Quat().slerp(qa(a),qa(bb),t);return [q.x,q.y,q.z,q.w];}
    return a.map((v,i)=>v+(b[i]-v)*t);
  }
  return Object.fromEntries(Object.entries(a).map(([k,v])=>[k,mix(v,b[k],t)]));
}
/** Root-local world rotations of every joint for one retarget. */
function solveWorld(rig,inverse,targets){
  const r=retargetStandardRig(rig,inverse,targets),{world}=standardSkinPalette(rig,inverse,{rotations:r.rotations});
  return rig.jointNodes.map(n=>new pc.Quat().setFromMat4(new pc.Mat4().set(Array.from(world.subarray(n*16,n*16+16)))));
}
const all={};
for(const mode of ['flow','boxing']){
  const rec=JSON.parse(readFileSync(fx+`recording-xr-${mode}.json`));
  for(const [bodyName,path] of bodies){
    const a=new GhostActor(),frames=rec.frames.filter(f=>f.frame);
    a.setFrame(app,app.root,normalizeGhostFrame(frames[0].frame));a.setLayeredBody(readFileSync(path),[]);a.resetFollow();
    const rig=a.surface.standardRig,inv=a.surface.inverseBindMatrices,names=rig.jointNodes.map(n=>rig.names[rig.jointNodes.indexOf(n)]);
    const stats={},events=[];let prev=null,flips=0;
    for(const [k,f] of frames.entries()){
      const frame=normalizeGhostFrame(f.frame);a.setFrame(app,app.root,frame);a.setEffectTime(f.songMs);
      const m=a.boneWorldMatrices,targets=structuredClone(a.solvedTargets),rt=a.body.retarget;
      const joints=names.map((n,i)=>{const mm=new pc.Mat4().set(Array.from(m.subarray(i*16,i*16+16)));return {q:new pc.Quat().setFromMat4(mm),p:mm.getTranslation()};});
      const cur={targets,joints,rot:rt.rotations,goal:{left:V(rt.handTargets.left),right:V(rt.handTargets.right)}};
      if(prev){
        const inp={};for(const s of ['left','right'])inp[s]={pos:+V(targets[s].hand).distance(V(prev.targets[s].hand)).toFixed(3),rot:+qdeg(qa(targets[s].handRotation),qa(prev.targets[s].handRotation)).toFixed(1),goal:+cur.goal[s].distance(prev.goal[s]).toFixed(3)};
        const head=+qdeg(qa(targets.headRotation),qa(prev.targets.headRotation)).toFixed(1),yaw=+(Math.abs(targets.yaw-prev.targets.yaw)*R2D).toFixed(1);
        for(const [node,q] of Object.entries(cur.rot)){const p=prev.rot[node];if(p&&q[0]*p[0]+q[1]*p[1]+q[2]*p[2]+q[3]*p[3]<0)flips++;}
        const dq=names.map((n,i)=>qdeg(joints[i].q,prev.joints[i].q)),big=names.map((n,i)=>i).filter(i=>dq[i]>MIN);
        /** Largest single-substep change per joint across SUB interpolated re-solves. */
        let sub=null;
        if(big.length){sub=names.map(()=>0);let w0=solveWorld(rig,inv,prev.targets);for(let j=1;j<=SUB;j++){const w1=solveWorld(rig,inv,mix(prev.targets,targets,j/SUB));w1.forEach((q,i)=>{sub[i]=Math.max(sub[i],qdeg(q,w0[i]));});w0=w1;}}
        names.forEach((n,i)=>{
          const st=(stats[n]??={dq:[],dp:[],solver:0,input:0});st.dq.push(dq[i]);st.dp.push(joints[i].p.distance(prev.joints[i].p));
          if(dq[i]<=MIN)return;
          const s=n.startsWith('Left')?'left':n.startsWith('Right')?'right':null,solver=sub[i]>SOLVER_STEP;st[solver?'solver':'input']++;
          events.push({frame:k,joint:n,deg:+dq[i].toFixed(1),maxSubstepDeg:+sub[i].toFixed(1),kind:solver?'solver':'input',...(s?{input:inp[s]}:{headDeg:head,yawDeg:yaw})});
        });
        for(const s of ['left','right'])(stats['goal:'+s]??={dq:[0],dp:[],solver:0,input:0}).dp.push(inp[s].goal);
      }
      prev=cur;
    }
    const key=`${mode}/${bodyName}`,table=Object.entries(stats).map(([n,v])=>({joint:n,p50:pct(v.dq,.5),p99:pct(v.dq,.99),max:Math.max(0,...v.dq),dpMax:Math.max(0,...v.dp),solver:v.solver,input:v.input}));
    table.sort((x,y)=>y.max-x.max);
    const solverEvents=events.filter(e=>e.kind==='solver').sort((x,y)=>y.deg-x.deg),inputEvents=events.filter(e=>e.kind==='input').sort((x,y)=>y.deg-x.deg);
    const worstSolver=Math.max(0,...solverEvents.map(e=>e.deg)),worstSub=Math.max(0,...events.map(e=>e.maxSubstepDeg));
    all[key]={table,solverEvents:solverEvents.slice(0,EVENTS),inputEvents:inputEvents.slice(0,EVENTS),solverCount:solverEvents.length,inputCount:inputEvents.length,solverFrames:[...new Set(solverEvents.map(e=>e.frame))].sort((x,y)=>x-y),worstSolver,worstSub,localHemisphereFlips:flips};
    console.log(`\n== ${key}  frames=${frames.length}  joint events >${MIN}°: solver=${solverEvents.length} (frames ${all[key].solverFrames.join(',')||'-'}) input=${inputEvents.length}  worst single-substep=${worstSub.toFixed(1)}°  local-quat sign flips=${flips}`);
    console.log('  joint'.padEnd(22),'p50°'.padStart(7),'p99°'.padStart(7),'max°'.padStart(7),'maxΔpos'.padStart(8),`  >${MIN}° solver/input`);
    for(const r of table.filter(r=>r.max>MIN/2||r.joint.startsWith('goal')).slice(0,18))console.log(' ',r.joint.padEnd(20),r.p50.toFixed(2).padStart(7),r.p99.toFixed(2).padStart(7),r.max.toFixed(2).padStart(7),r.dpMax.toFixed(3).padStart(8),`  ${r.solver}/${r.input}`);
    if(solverEvents.length){console.log('  worst solver-induced:');for(const e of solverEvents.slice(0,EVENTS))console.log('   ',JSON.stringify(e));}
    if(inputEvents.length){console.log('  worst input-driven:');for(const e of inputEvents.slice(0,Math.min(EVENTS,4)))console.log('   ',JSON.stringify(e));}
    a.destroy();
  }
}
console.log('\nsummary (worst solver-induced joint change per frame, deg / solver events):');
for(const [k,v] of Object.entries(all))console.log(' ',k.padEnd(22),v.worstSolver.toFixed(1).padStart(7),String(v.solverCount).padStart(5),' worst substep',v.worstSub.toFixed(1));
if(JSON_OUT)writeFileSync(JSON_OUT,JSON.stringify(all,null,1));
