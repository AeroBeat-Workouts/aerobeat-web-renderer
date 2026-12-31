// @ts-check
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {buildGameplaySceneModel,defaultRendererTuning,kneeGuideProgress,timestampToWorldZ} from "../src/gameplay-scene-model.js";
import {defaultTestPresentationConfig,parseTestPresentationConfig} from "../src/test-presentation-config.js";
import {AeroPlayCanvasRenderer} from "../src/renderer-facade.js";
import {Entity,Vec3,StandardMaterial,BLEND_NONE,BLEND_NORMAL} from "playcanvas";

const phases={prepareStartMs:400,holdStartMs:2400,descentStartMs:3400,contactMs:4000,recoveryEndMs:4800};
const trails={left:[{x:1,y:2.8},{x:1.2,y:1.8},{x:1,y:.4}],right:[{x:2,y:2.8},{x:1.8,y:1.8},{x:2,y:.4}]};
const hand=(cuePosition,actualPosition=null,actualProgress=null)=>({cuePosition,actualPosition,actualProgress});
const view={cuePhase:"descent",sequencePhase:"descent",active:true,expectedProgress:.2,contactTimeMs:null,hands:{left:hand(trails.left[0]),right:hand(trails.right[0])}};
// One second of approach plus one second of fly-in, as for this song's ordinary notes.
const sequence={eventId:"drop",beatCenterMs:4000,normalSpawnMs:3000,skyPreludeStartMs:2000,endpointSide:"left",phases,trails,view};
const base={presentation:"boxing_collider",nowMs:3500,targets:[],kneeEnabled:true,timingWindowAfterMs:200,kneeHandSequences:[sequence]};
const model=(change={})=>buildGameplaySceneModel({...base,...change});
const objects=(change={})=>model(change).objects.filter(o=>o.targetId==="drop");
const at=(nowMs,row=sequence,change={})=>objects({nowMs,kneeHandSequences:[row],...change});
const find=(list,side,part)=>list.find(o=>o.id===`knee-hand-drop-${side}-${part}`);
const ready=at(3000,{...sequence,view:{...view,cuePhase:"hold",sequencePhase:"wait",expectedProgress:0}}),held=objects();
assert.equal(ready.length,5);assert.equal(held.length,5,"two rings, one guide-dot cluster per hand, one knee");
assert.deepEqual(objects({presentation:"flow"}),held,"Flow and Boxing consume identical helper geometry");
assert.deepEqual(objects({seated:true}),held,"Seated uses the same calibrated-upper-reach action");
const unchanged=JSON.stringify(sequence);objects();assert.equal(JSON.stringify(sequence),unchanged);
for(const side of ["left","right"]){
  const cue=find(held,side,"cue");
  assert.equal(cue.assetId,"knee-strike/grabber-v1");assert.equal(cue.kneeHand,side);
  assert.deepEqual(cue.position,{x:trails[side][0].x-1.5,y:2.8,z:0});
  assert.deepEqual(cue.scale,{x:1,y:1,z:1});assert.equal(cue.kneeTiltXRad,0);
  const single=at(3500,{...sequence,endpointSide:side,trails:{[side]:trails[side]},view:{...view,hands:{[side]:view.hands[side]}}});
  assert.equal(single.length,3);assert.ok(single.every(o=>o.kneeHand===side));
}
const near=(a,b,what,eps=1e-9)=>{for(const k of ["x","y","z"])assert.ok(Math.abs(a[k]-b[k])<eps,`${what} ${k}: ${a[k]} vs ${b[k]}`);};
// The judge's arc-length sampling of a trail, in presentation space.
const sample=(trail,p)=>{const lengths=trail.slice(1).map((q,i)=>Math.hypot(q.x-trail[i].x,q.y-trail[i].y));let r=p*lengths.reduce((a,b)=>a+b,0);
  for(let i=0;i<lengths.length;i++){if(r<=lengths[i]){const t=r/lengths[i];return {x:trail[i].x+(trail[i+1].x-trail[i].x)*t-1.5,y:trail[i].y+(trail[i+1].y-trail[i].y)*t};}r-=lengths[i];}
  return {x:trail.at(-1).x-1.5,y:trail.at(-1).y};};
{ // Guide dots: one short bead cluster per hand at its ring start, then straight down that hand's trail, eased, onto the knee at contact.
  for(const side of ["left","right"]){
    const dots=find(held,side,"trail");
    assert.equal(dots.assetId,"knee-strike/trail-v1");assert.equal(dots.kneeHand,side);
    const [a,b]=dots.kneeTrailPoints;assert.equal(dots.kneeTrailPoints.length,2);
    near({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z},{x:0,y:0,z:0},"cluster centred on the dot point");
    assert.ok(Math.abs(Math.hypot(b.x-a.x,b.y-a.y)-.36)<1e-9,"a short cluster, not the whole path");
    const end=trails[side].at(-1),start=trails[side][0],len=Math.hypot(end.x-start.x,end.y-start.y);
    assert.ok(Math.abs((b.x-a.x)/.36-(end.x-start.x)/len)<1e-9&&Math.abs((b.y-a.y)/.36-(end.y-start.y)/len)<1e-9,"cluster lies along the straight ring-to-knee line");
  }
  assert.equal(find(ready,"left","trail").kneeTrailPhase,0);
  assert.equal(find(at(3475),"left","trail").kneeTrailPhase,.25);
  assert.equal(find(at(3775),"left","trail").kneeTrailPhase,.25,"second streaming cycle");
  assert.equal(find(objects({reducedMotion:true}),"left","trail").kneeTrailPhase,0,"reduced motion: no streaming jitter");
  assert.deepEqual(find(objects({reducedMotion:true}),"left","trail").position,find(held,"left","trail").position,"reduced motion: the dots still move as a cue");
  // Before the slam the dots wait at each ring's upper position (its trail start), at ring depth.
  for(const nowMs of [1400,2400,3000,3399,3400])for(const side of ["left","right"]){
    const parts=at(nowMs),dots=find(parts,side,"trail"),ring=find(parts,side,"cue");
    near(dots.position,{x:trails[side][0].x-1.5,y:2.8,z:ring.position.z},`dots at ring start at ${nowMs}`);
  }
  // Contact: the dots land on the trail end, the knee.
  for(const side of ["left","right"])near(find(at(4000),side,"trail").position,{...sample(trails[side],1),z:0},"dots on the knee at contact");
  // Mid-slam the eased dots linger above the steady clock cue, then slam down late.
  for(const side of ["left","right"]){
    const dots=find(at(3700),side,"trail").position,linear=sample(trails[side],.5);
    near(dots,{...sample(trails[side],.5**1.5),z:timestampToWorldZ(4000,3700)*.5**1.5},"eased mid-slam: dots move from ring depth toward the knee's own depth");assert.ok(dots.y>linear.y+.1,"dots trail the linear cue high");
  }
  assert.equal(kneeGuideProgress(phases,3399),0);assert.equal(kneeGuideProgress(phases,3400),0);
  assert.equal(kneeGuideProgress(phases,3700),.5**1.5);assert.equal(kneeGuideProgress(phases,4000),1);assert.equal(kneeGuideProgress(phases,4500),1);
  // guideStartMs longer than the slam is clamped to the slam start: never leave before descent.
  assert.equal(kneeGuideProgress(phases,3400,{guideStartMs:4000,guideCurve:1}),0);assert.equal(kneeGuideProgress(phases,3700,{guideStartMs:4000,guideCurve:1}),.5);
  assert.equal(kneeGuideProgress(phases,3800,{guideStartMs:200}),0);assert.equal(kneeGuideProgress(phases,3900,{guideStartMs:200,guideCurve:1}),.5);
  const look=extra=>({kneePresentation:{sizeScale:1,speedScale:1,flyInHeightWorldUnits:null,...extra}});
  near(find(at(3700,sequence,look({guideCurve:1})),"left","trail").position,{...sample(trails.left,.5),z:timestampToWorldZ(4000,3700)*.5},"guideCurve 1 is linear");
  near(find(at(3700,sequence,look({guideStartMs:200})),"left","trail").position,{x:-.5,y:2.8,z:0},"a short guide start waits at the ring");
  // The old three-key look and the new five-key look are both accepted; bad guide values are not.
  assert.equal(at(3250,sequence,look({})).length,5);assert.equal(at(3250,sequence,look({guideStartMs:4000,guideCurve:.3})).length,5);
  for(const bad of [{guideStartMs:199},{guideStartMs:4001},{guideCurve:.29},{guideCurve:4.1},{guideCurve:"1"},{guideStartMs:null},{extra:1}])assert.throws(()=>at(3250,sequence,look(bad)),/knee presentation/,JSON.stringify(bad));
}
// The displayed leg uses its canonical cell, not a grabbing hand's trail end; it waits at ring depth below the rings.
const leftGrab=at(3500,{...sequence,endpointSide:"right",trails:{left:trails.left},view:{...view,hands:{left:view.hands.left}}});
assert.equal(leftGrab.length,3);
assert.deepEqual(find(leftGrab,"left","cue"),find(held,"left","cue"));assert.equal(find(leftGrab,"left","trail").kneeHand,"left");
assert.deepEqual(find(leftGrab,"right","endpoint").position,{x:.5,y:0,z:timestampToWorldZ(4000,3500)},"the knee keeps flying on its own beat");
for(const endpointSide of ["left","right","left","right","right","left"]){
  const parts=at(3500,{...sequence,endpointSide});
  const stars=parts.filter(o=>o.assetId==="knee-strike/target-v1");
  assert.equal(stars.length,1);assert.equal(stars[0].kneeHand,endpointSide);
  assert.deepEqual(stars[0].position,{x:endpointSide==="left"?-.5:.5,y:0,z:timestampToWorldZ(4000,3500)});
  assert.equal(stars[0].kneeTiltXRad,Math.PI/4);
}
for(const presentation of ["flow","boxing_collider"]){
  for(const skyMode of ["off","prelude"]){
    const config=parseTestPresentationConfig(JSON.stringify({...defaultTestPresentationConfig,skyMode}));
    const row={...sequence,view:{...view,active:false,cuePhase:"inactive"}};
    const parts=nowMs=>buildGameplaySceneModel({...base,presentation,nowMs,kneeHandSequences:[row]},undefined,undefined,config).objects.filter(o=>o.targetId==="drop");
    const appear=skyMode==="prelude"?400:1400;
    assert.equal(parts(appear-1).length,0);
    const first=parts(appear);assert.equal(first.length,5,"rings, dots and knee appear together, with the ordinary note lead before holdStart");
    // Same moment, own beats: rings on holdStart (2400), knee on contact (4000), 1600 ms apart on the lane.
    const ringZ=find(first,"left","cue").position.z,kneeZ=find(first,"left","endpoint").position.z;
    assert.notEqual(ringZ,kneeZ,"ring beat and knee beat are not collapsed");
    assert.equal(ringZ,timestampToWorldZ(2400,appear));assert.equal(kneeZ,timestampToWorldZ(4000,appear));
    assert.ok(Math.abs((ringZ-kneeZ)-(4000-2400)*defaultRendererTuning.worldUnitsPerMs)<1e-9,"spacing is the ring lead (contact - holdStart)");
  }
  for(const nowMs of [1000,2399,2400,3000,3399,3400,3999,4000,4100]){
    const parts=at(nowMs,sequence,{presentation});assert.equal(parts.length,5);
    for(const [side,part] of [["left","cue"],["right","cue"],["left","trail"],["right","trail"],["left","endpoint"]]){
      const o=find(parts,side,part),ringZ=nowMs<2400?timestampToWorldZ(2400,nowMs):Math.max(0,timestampToWorldZ(4000,nowMs)),kneeZ=timestampToWorldZ(4000,nowMs);
      const expected=part==="cue"?ringZ:part==="endpoint"?kneeZ:ringZ+(kneeZ-ringZ)*kneeGuideProgress(phases,nowMs);
      assert.ok(Math.abs(o.position.z-expected)<1e-9,`${side} ${part} depth at ${nowMs}: ${o.position.z} vs ${expected}`);
      assert.equal(o.alpha,1);assert.equal(o.sortDepth,o.position.z);
    }
  }
  for(const change of [{kneeHandSequences:[]},{kneeHandSequences:undefined},{kneeEnabled:false},{overlay:"tracking_lost"}])assert.deepEqual(objects({...change,presentation}),[]);
  const kneeTarget={id:"drop",kind:"knee",family:"knee_left",hand:"left",cell:9,cells:[],lane:"left",beatCenterMs:4000};
  assert.deepEqual(objects({presentation,targets:[kneeTarget]}),held,"no duplicate old knee target");
  assert.throws(()=>model({presentation,kneeHandSequences:[],targets:[kneeTarget]}),/knee/i);
}
const speed={...defaultRendererTuning,worldUnitsPerMs:.003};
const tuned=buildGameplaySceneModel({...base,nowMs:1000},undefined,speed);
assert.equal(find(tuned.objects,"left","cue").position.z,timestampToWorldZ(2400,1000,.003));
assert.deepEqual(objects({kneeHandSequences:[],kneeJoints:{left:{hip:{x:0,y:0},knee:{x:0,y:1},ankle:{x:0,y:2}},right:null},kneePreview:true}),[],"no leg fallback");
const ordinary={id:"punch",kind:"punch",family:"straight",hand:"left",cell:4,cells:[],lane:"left",beatCenterMs:3500};
const paused=model({overlay:"paused",targets:[ordinary]});
assert.equal(paused.overlay.kind,"paused");assert.ok(paused.objects.some(o=>o.targetId==="punch"&&o.kind==="icon"));assert.ok(paused.objects.some(o=>o.kind==="track"));

const moving={...sequence,view:{...view,hands:{left:hand(trails.left[0],{x:1.1,y:2.2},.3),right:hand(trails.right[0],{x:1.8,y:1.4},.7)}}};
assert.equal(find(at(2399,moving),"left","cue").position.y,2.8);
// Catch: before the grab the ring waits at its trail start; it never chases the hand or slides down the clock cue.
const sliding={...sequence,view:{...view,hands:{left:hand({x:1.1,y:1.2}),right:hand({x:1.9,y:1.2})}}};
for(const nowMs of [2000,2400,3700])for(const side of ["left","right"])assert.deepEqual(find(at(nowMs,sliding),side,"cue").position,{x:trails[side][0].x-1.5,y:2.8,z:nowMs<2400?timestampToWorldZ(2400,nowMs):0},"an ungrabbed ring stays at its trail start");
for(const nowMs of [2400,3500]){
  const parts=at(nowMs,moving);assert.equal(parts.length,5);
  for(const side of ["left","right"]){
    const {x,y}=moving.view.hands[side].actualPosition,ring=find(parts,side,"cue");
    assert.deepEqual(ring.position,{x:x-1.5,y,z:0});assert.equal(ring.scale.x,1);assert.equal(find(parts,side,"progress"),undefined);
  }
}
for(const sequencePhase of ["failed","complete","recovery"]){
  const row={...moving,view:{...moving.view,active:false,cuePhase:"inactive",sequencePhase}};
  for(const nowMs of [3000,3500,4000,4199])assert.deepEqual(at(nowMs,row),at(nowMs,moving),"phase alone neither culls nor bonks");
  for(const missed of [at(4300,row),at(4051,row,{timingWindowAfterMs:50}),at(3500,row,{targets:[{id:"drop",kind:"knee",family:"knee_left",hand:"left",cell:9,cells:[],lane:"left",beatCenterMs:4000,judgement:"miss",tier:"miss",missCommitMs:3450}]}).filter(o=>o.kind==="icon")]){
    assert.equal(missed.length,5,"a missed strike keeps rings, dots and knee together");
    assert.ok(missed.every(o=>o.appearanceColor==="#2a3038"&&o.alpha===1));
  }
  const passing=at(4700,row);assert.equal(passing.length,5);
  for(const o of passing)assert.equal(o.position.z,timestampToWorldZ(4000,4700),"missed rings, dots and knee pass the athlete together");
  assert.deepEqual(at(4800,row),[]);
}
assert.deepEqual(at(3500,{...moving,view:{...moving.view,sequencePhase:"cancelled"}}),[]);
{ // Ordinary fly-in from above, then host knee settings.
  const high=find(at(900),"left","cue"),joined=find(at(1400),"left","cue");
  assert.ok(high.position.y>joined.position.y+10);assert.equal(joined.position.y,2.8);
  const highStar=find(at(900),"left","endpoint"),highDots=find(at(900),"left","trail");
  assert.equal(highStar.position.y-0,high.position.y-2.8,"the knee flies in with the rings");assert.equal(highDots.position.y,high.position.y);
  assert.equal(find(at(1400),"left","endpoint").position.y,0);
  const kneePresentation={sizeScale:2,speedScale:.5,flyInHeightWorldUnits:0};
  assert.equal(find(at(900,sequence,{kneePresentation}),"left","cue").position.y,2.8);
  assert.equal(find(at(3000,sequence,{kneePresentation}),"left","endpoint").scale.x,2);
  { const r=find(at(1000,sequence,{kneePresentation}),"left","cue").position.z,k=find(at(1000,sequence,{kneePresentation}),"left","endpoint").position.z;
    assert.equal(r,timestampToWorldZ(2400,1000,defaultRendererTuning.worldUnitsPerMs*.5));assert.equal(k,timestampToWorldZ(4000,1000,defaultRendererTuning.worldUnitsPerMs*.5),"the knee keeps its own beat at any speed"); }
  for(const bad of [null,{},{...kneePresentation,sizeScale:0},{...kneePresentation,flyInHeightWorldUnits:51}])assert.throws(()=>at(3000,sequence,{kneePresentation:bad}),/knee presentation/);
}
for(const presentation of ["flow","boxing_collider"])for(const [judgement,tier,extra,text] of [["hit","great",{feedbackProgress:0},"Great"],["hit","good",{feedbackProgress:0},"Good"],["miss","miss",{missCommitMs:3500},"Miss"]]){
  const target={id:"drop",kind:"knee",family:"knee_left",hand:"left",cell:9,cells:[],lane:"left",beatCenterMs:4000,judgement,tier,...extra};
  const list=objects({presentation,targets:[target]}),words=list.filter(o=>o.kind==="feedback");
  assert.deepEqual(words.map(o=>o.feedback.text),[text]);
  assert.ok(list.filter(o=>o.kind==="icon").every(o=>o.assetId.startsWith("knee-strike/")),"no ordinary note body for a knee");
}
const hit={...moving,view:{...moving.view,active:false,cuePhase:"recovery",sequencePhase:"complete",contactTimeMs:3950}};
const impact=at(3950,hit),pop=at(4025,hit),fall=at(4450,hit);
assert.equal(impact.length,5);assert.equal(fall.length,5);
for(const side of ["left","right"]){
  const dots=find(impact,side,"trail");assert.equal(dots.kneeTrailPhase,0);
  assert.deepEqual(dots.position,{x:trails[side].at(-1).x-1.5,y:trails[side].at(-1).y,z:0},"a hit lands the dots on the knee");
  assert.ok(find(fall,side,"trail").alpha===find(fall,"left","endpoint").alpha,"dots fade with the knee");
}
for(const side of ["left","right"]){
  const ring=find(impact,side,"cue"),down=find(fall,side,"cue");
  assert.deepEqual(ring.position,find(at(3950,moving),side,"cue").position);
  assert.equal(ring.appearanceColor,"#808080");assert.equal(ring.state,null);
  assert.ok(find(pop,side,"cue").scale.x>ring.scale.x);
  assert.ok(down.position.y<ring.position.y&&down.alpha>0&&down.alpha<1&&Math.abs(down.rotationZRad)>0);
}
const star=find(impact,"left","endpoint"),bonk=find(pop,"left","endpoint");
assert.equal(star.position.z,0);assert.ok(bonk.position.y>star.position.y&&bonk.scale.y<star.scale.y&&bonk.scale.x>star.scale.x);
assert.ok(find(fall,"left","endpoint").position.y<star.position.y);
assert.equal(star.kneeTiltXRad,Math.PI/4,"star faces down toward the incoming knee at contact");
assert.ok(bonk.kneeTiltXRad<star.kneeTiltXRad&&find(fall,"left","endpoint").kneeTiltXRad<bonk.kneeTiltXRad,"the bonk knocks the star face back up");
for(const o of at(4450,hit,{reducedMotion:true})){
  const initial=impact.find(i=>i.id===o.id);assert.deepEqual(o.position,initial.position);assert.deepEqual(o.scale,initial.scale);
  assert.equal(o.kneeTiltXRad,initial.kneeTiltXRad);assert.equal(o.appearanceColor,initial.appearanceColor);assert.ok(o.alpha<1);
}
assert.equal(at(4549,hit).length,5);assert.deepEqual(at(4550,hit),[]);
const late={...hit,view:{...hit.view,contactTimeMs:4250}};
assert.equal(at(4799,late).length,5);assert.deepEqual(at(4800,late),[]);
assert.deepEqual(at(3500,hit),at(3500,moving),"rewind before contact cannot replay a future hit");
assert.deepEqual(objects({nowMs:4025,kneeHandSequences:[]}),[],"caller cancellation clears the tail");
assert.deepEqual(at(4025,hit),pop,"absolute-time seek is repeatable");
for(const bad of [null,{},[sequence,sequence],[{...sequence,eventId:""}],[{...sequence,endpointSide:"both"}],[{...sequence,phases:{...phases,holdStartMs:3400}}],[{...sequence,phases:{...phases,contactMs:4001}}],[{...sequence,trails:{...trails,left:[trails.left[0],trails.left[0]]}}],[{...sequence,trails:{...trails,left:[{x:NaN,y:2},trails.left[1]]}}],[{...sequence,view:{...view,hands:{...view.hands,left:hand({x:Infinity,y:1})}}}],[{...sequence,view:{...view,hands:{...view.hands,left:hand({x:1,y:2},{x:1,y:2},2)}}}]])assert.throws(()=>model({kneeHandSequences:bad}),/knee|sequence|trail|hand/i);
for(const contactTimeMs of [undefined,NaN,3399,4800])assert.throws(()=>at(3500,{...sequence,view:{...view,contactTimeMs}}),/view/i);
for(const beatCenterMs of [undefined,NaN,Infinity,-1])assert.throws(()=>at(3500,{...sequence,beatCenterMs}),/contact time/i);
for(const timing of [{normalSpawnMs:4001},{normalSpawnMs:-1},{normalSpawnMs:NaN},{normalSpawnMs:undefined,skyPreludeStartMs:0},{normalSpawnMs:500,skyPreludeStartMs:501}])assert.throws(()=>at(3500,{...sequence,...timing}),/spawn|prelude/i);

// Pinned native node hierarchies, not a GPU or visual acceptance test.
async function nativeAsset(asset){
  const bytes=await readFile(`assets/knee-strike/dcad70e4/${asset}.glb`);
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString("utf8"));
  const nodes=json.nodes.map(node=>{const e=new Entity(node.name);if(node.translation)e.setLocalPosition(...node.translation);if(node.rotation)e.setLocalRotation(...node.rotation);return e;});
  for(const [i,node] of json.nodes.entries())for(const child of node.children??[])nodes[i].addChild(nodes[child]);
  const scene=new Entity("fixture-scene");scene._notifyHierarchyStateChanged(scene,true);
  const native=new Entity(`native-${asset}`);native.addChild(nodes[0]);scene.addChild(native);
  return {scene,native,json};
}
const {scene:trailScene,native:root}=await nativeAsset("trail");
const context={kneeTrailSources:new WeakMap()};
const apply=object=>AeroPlayCanvasRenderer.prototype.applyKneeHandAsset.call(context,root,object);
for(const side of ["left","right","left"]){
  const trail={...find(ready,"left","trail"),kneeHand:side};apply(trail);
  assert.equal(root.findByName(side).enabled,true);assert.equal(root.findByName(side==="left"?"right":"left").enabled,false);
  const points=trail.kneeTrailPoints;
  for(const [index,point] of [[0,points[0]],[20,points.at(-1)]]){
    const p=root.findByName(`${side}/bead-${String(index).padStart(2,"0")}`).getLocalPosition();
    assert.ok(Math.abs(p.x-point.x)<1e-12);assert.ok(Math.abs(p.y-point.y)<1e-12);assert.ok(Math.abs(p.z-point.z)<1e-12);
  }
  assert.deepEqual([...root.findByName(side).getLocalPosition().toArray()],[0,0,0]);
  const bead=i=>root.findByName(`${side}/bead-${i}`).getLocalPosition();
  const before=bead("10").clone();
  const vertical={...trail,kneeTrailPoints:[{x:0,y:2,z:0},{x:0,y:0,z:0}]};
  apply(vertical);const middle=bead("10").clone();
  apply({...vertical,kneeTrailPhase:.25});
  assert.equal(bead("00").y,1.5);assert.equal(bead("10").y,middle.y-.5,"moving authored t=.4925 advances downward by half a world unit");
  assert.equal(bead("10").x,middle.x,"moving beads retain their C1 deviation");
  assert.equal(bead("20").y,1.5,"last moving bead wraps down from the start");
  apply(vertical);assert.equal(bead("00").y,2);assert.ok(bead("10").equals(middle));assert.equal(bead("20").y,0);
  apply(trail);assert.ok(before.equals(bead("10")),"pooled remap never accumulates deviation");
  // The short guide cluster keeps its beads in a tight straight run; bead meshes are never scaled.
  const [a,b]=trail.kneeTrailPoints;
  for(let i=0;i<21;i++){const p=bead(String(i).padStart(2,"0")),t=i/20,off=Math.hypot(p.x-(a.x+(b.x-a.x)*t),p.y-(a.y+(b.y-a.y)*t));assert.ok(off<.03,`cluster bead ${i} off the line by ${off}`);}
  assert.ok(root.findByName(side).children.every(c=>c.getLocalScale().equals(new Vec3(1,1,1))));
}
trailScene.destroy();
// Stage real scene objects through the same native pool slot, including both hidden and visible groups.
for(const [asset,part] of [["grabber","cue"],["target","endpoint"]]){
  const {native,scene,json}=await nativeAsset(asset);
  const renderer=new AeroPlayCanvasRenderer(),loader=renderer.gameplayAssetLoader.describe();
  renderer.gameplayAssetLoader.describe=()=>({...loader,state:"ready",generation:1});
  renderer.assetPoolGeneration=1;renderer.gameplayTargetLayer={id:77};
  renderer.roleColor=side=>side==="left"?"#2693FF":"#FF8020";
  const sources=json.materials.map(({name})=>{
    const source=new StandardMaterial();source.name=name;source.diffuse.set(.1,.2,.3);source.emissive.set(.01,.02,.03);
    source.useLighting=true;source.opacity=.8;source.blendType=BLEND_NONE;source.depthWrite=true;return source;
  });
  const component={meshInstances:sources.map(material=>({material})),layers:[]};
  native.findComponents=()=>[component];renderer.cloneAssetMaterials(native);
  renderer.assetPools.set(`knee-strike/${asset}-v1`,[native]);
  const guidance=model().guidance,opposite=at(3500,{...sequence,endpointSide:"right"});
  for(const parts of [held,pop,fall,opposite,held]){
    const side=parts===opposite?"right":"left",object=find(parts,side,part),tilt=object.kneeTiltXRad;
    const gray=(parts===pop||parts===fall)&&asset==="grabber";
    renderer.updateSceneObjects([object],guidance);
    assert.equal(native.enabled,true);assert.deepEqual(component.layers,[77]);
    for(const axis of ["x","y","z"]){
      assert.equal(native.getLocalPosition()[axis],object.position[axis]);assert.equal(native.getLocalScale()[axis],object.scale[axis]);
    }
    assert.ok(Math.abs(native.getLocalEulerAngles().z-object.rotationZRad*180/Math.PI)<1e-5);
    for(const hand of ["left","right"]){
      const group=native.findByName(hand);assert.equal(group.enabled,hand===side);
      assert.deepEqual([...group.getLocalPosition().toArray()],[0,0,0]);
      const angles=group.getLocalEulerAngles();assert.ok(Math.abs(angles.x-tilt*180/Math.PI)<1e-5);
      assert.ok(Math.abs(angles.y)+Math.abs(angles.z)<1e-5);
    }
    const rgb=gray?[128,128,128]:side==="left"?[38,147,255]:[255,128,32];
    for(const [i,{material}] of component.meshInstances.entries()){
      const source=sources[i],fill=source.name.endsWith("/note_fill");
      assert.notEqual(material,source);assert.equal(source.useLighting,true);assert.equal(source.opacity,.8);
      assert.equal(material.useLighting,false);assert.equal(material.depthTest,true);
      assert.equal(material.opacity,.8*object.alpha);assert.equal(material.depthWrite,parts!==fall);
      assert.equal(material.blendType,parts===fall?BLEND_NORMAL:BLEND_NONE);
      for(const [j,key] of ["r","g","b"].entries()){
        assert.equal(source.diffuse[key],[.1,.2,.3][j]);assert.equal(source.emissive[key],[.01,.02,.03][j]);
        assert.ok(Math.abs(material.diffuse[key]-(fill?rgb[j]/255:source.diffuse[key]))<1e-7);
        assert.ok(Math.abs(material.emissive[key]-(fill?rgb[j]/255*.32:source.emissive[key]))<1e-7);
      }
    }
    if(parts===pop||parts===fall)continue;
    const face=native.findByName(`${side}/${asset==="target"?"starburst":"ring"}`);
    const normal=face.getWorldTransform().transformVector(new Vec3(0,0,1)).normalize();
    assert.ok(Math.abs(normal.x)<1e-6);assert.ok(Math.abs(normal.y+Math.sin(tilt))<1e-6);
    assert.ok(Math.abs(normal.z-Math.cos(tilt))<1e-6,"star face tips toward athlete +Z by the tilt");
    if(asset==="target"){
      if(parts===held)assert.ok(normal.y<-.7&&normal.z>.7,"star faces down and toward the athlete, where the rising knee comes from");
      assert.equal(json.nodes.find(n=>n.name===`${side}/starburst`).extras.points,12);
      assert.ok(Math.abs(face.getLocalRotation().z-Math.sin(Math.PI/8))<1e-7,"authored in-plane45° remains separate");
    }
  }
  for(const {material} of component.meshInstances)material.destroy();
  for(const source of sources)source.destroy();
  scene.destroy();
}
console.log("Knee scene and native pooled GLB checks passed. Source-only; no installed visual acceptance.");
