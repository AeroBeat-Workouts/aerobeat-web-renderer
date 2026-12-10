import {readFileSync} from 'node:fs';import * as pc from 'playcanvas';
import {GhostActor,normalizeGhostFrame} from '../src/ghost-actor.js';
const d='test/fixtures/ghost-layered/';const read=n=>readFileSync(d+n);
const canvas={width:64,height:64,style:{},addEventListener(){},removeEventListener(){},getBoundingClientRect:()=>({left:0,top:0,width:64,height:64})};
const device=new pc.NullGraphicsDevice(canvas,{}),app=new pc.AppBase(canvas),o=new pc.AppOptions();o.graphicsDevice=device;o.componentSystems=[pc.RenderComponentSystem];app.init(o);
const ang=(a,b)=>Math.acos(Math.max(-1,Math.min(1,a.clone().normalize().dot(b.clone().normalize()))))*180/Math.PI;
for(const mode of ['flow','boxing']){
  const rec=JSON.parse(readFileSync(d+`recording-xr-${mode}.json`));const a=new GhostActor();
  a.setFrame(app,app.root,normalizeGhostFrame(rec.frames[0].frame));a.setLayeredBody(read('base.glb'),[]);
  const st={};const push=(k,v)=>(st[k]??=[]).push(v);
  for(const f of rec.frames){if(!f.frame)continue;a.setFrame(app,app.root,normalizeGhostFrame(f.frame));
    const m=a.boneWorldMatrices,n=a.surface.standardRig.names,P=j=>new pc.Vec3(m[n.indexOf(j)*16+12],m[n.indexOf(j)*16+13],m[n.indexOf(j)*16+14]);
    const Q=j=>{const i=n.indexOf(j)*16;return new pc.Quat().setFromMat4(new pc.Mat4().set(Array.from(m.subarray(i,i+16))));};
    const t=a.solvedTargets,root=a.root.getPosition(),k=a.body.retarget.scale;
    const hips=P('Hips'),head=P('Head'),neck=P('Neck');
    push('spineLeanDeg',ang(neck.clone().sub(hips),pc.Vec3.UP));
    push('headAboveHips(WU)',head.y-hips.y);
    push('inferredArmLen/rigArmLen',(f.frame.rig.armLength)/((1.42-0.34)*k));
    for(const pre of ['Right','Left']){
      const sh=P(pre+'Arm'),el=P(pre+'ForeArm'),wr=P(pre+'Wrist'),hd=P(pre+'Hand'),up=P(pre+'UpLeg'),kn=P(pre+'Leg'),an=P(pre+'Foot');
      { const side=t[pre==='Right'?'right':'left'],rootV=new pc.Vec3(root.x,root.y,root.z),aLen=f.frame.rig.armLength,reach=1.08*k;
        push('recordedReach/armLength',new pc.Vec3(...side.hand).distance(new pc.Vec3(...side.shoulder))/aLen);
        push('avatarWristReach/reach',wr.distance(sh)/reach);
        push('handGapToRecorded(WU)',hd.distance(new pc.Vec3(...side.hand).add(rootV)));
        const goal=a.body.retarget.handTargets?.[pre==='Right'?'right':'left'];if(goal)push('handGapToMappedGoal(WU)',hd.distance(new pc.Vec3(...goal).add(rootV))); }
      push('elbowFlexDeg',ang(el.clone().sub(sh),wr.clone().sub(el)));
      // Corrected: the bone axis is local +Y (rest LeftHand +Y = world +X); diag2's local ±X reads ~90° at rest.
      const fa=wr.clone().sub(el),hy=Q(pre+'Hand').transformVector(new pc.Vec3(0,1,0));push('wristSwingDeg(boneY)',ang(fa,hy));
      { const r=Q(pre+'ForeArm').invert().mul(Q(pre+'Hand')),tw=2*Math.atan2(r.y,r.w)*180/Math.PI;push('forearmRollDeg(|twist|)',Math.abs(((tw+540)%360)-180)); }
      const yawFwd=Q('Hips').transformVector(new pc.Vec3(1,0,0));push('elbowOutsideShoulderLine(WU,bodyX)',Math.abs(el.clone().sub(hips).dot(yawFwd))-Math.abs(sh.clone().sub(hips).dot(yawFwd)));
      push('elbowBelowShoulder(WU)',sh.y-el.y);
      push('ankleAboveFloor(WU)',an.y-(a.floorY+root.y));
      push('wristDevDeg',ang(wr.clone().sub(el),hd.clone().sub(wr).length()>1e-6?Q(pre+'Hand').transformVector(new pc.Vec3(pre==='Left'?1:-1,0,0)):wr.clone().sub(el)));
      const tw=Q(pre+'ForeArm').invert().mul(Q(pre+'Hand'));push('forearmToHandRotDeg',2*Math.acos(Math.min(1,Math.abs(tw.w)))*180/Math.PI);
      push('kneeFlexDeg',ang(kn.clone().sub(up),an.clone().sub(kn)));
      push('thighFromVerticalDeg',ang(kn.clone().sub(up),new pc.Vec3(0,-1,0)));
      push('upperArmElevDeg',90-ang(el.clone().sub(sh),new pc.Vec3(0,-1,0))*1); // 0=horizontal,-90 down
      push('elbowLateralOut(WU)',Math.abs(el.x-hips.x)-Math.abs(sh.x-hips.x));
      push('wristTargetHeightAboveShoulder/len',(t[pre==='Right'?'right':'left'].hand[1]+root.y-sh.y)/((1.42-0.34)*k));
    }}
  const s=a=>{a=a.slice().sort((x,y)=>x-y);return [a[0],a[a.length>>2],a[a.length>>1],a[(3*a.length)>>2],a[a.length-1]].map(v=>+v.toFixed(2)).join(' / ')};
  console.log(`\n${mode} (min / p25 / med / p75 / max)`);for(const [k,v] of Object.entries(st))console.log(' ',k.padEnd(36),s(v));
  a.destroy();
}
