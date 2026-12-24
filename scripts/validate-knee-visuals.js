// @ts-check
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {buildGameplaySceneModel,defaultRendererTuning,timestampToWorldZ} from "../src/gameplay-scene-model.js";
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
assert.equal(ready.length,4);assert.equal(held.length,4,"two rings, one shared guide path, one knee");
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
{ // One guide path from the ring centre; its beads still run down during the slam.
  const trail=find(held,"left","trail");
  assert.equal(trail.assetId,"knee-strike/trail-v1");assert.equal(trail.kneeHand,"left");assert.equal(find(held,"right","trail"),undefined);
  assert.equal(find(ready,"left","trail").kneeTrailPhase,0);
  assert.equal(find(at(3475),"left","trail").kneeTrailPhase,.25);
  assert.equal(find(at(3775),"left","trail").kneeTrailPhase,.25,"second downward cycle");
  assert.equal(find(objects({reducedMotion:true}),"left","trail").kneeTrailPhase,0);
  const near=(a,b,what)=>{for(const k of ["x","y","z"])assert.ok(Math.abs(a[k]-b[k])<1e-9,`${what} ${k}: ${a[k]} vs ${b[k]}`);};
  const tip=list=>{const t=find(list,"left","trail"),e=t.kneeTrailPoints.at(-1);return {x:t.position.x+e.x,y:t.position.y+e.y,z:t.position.z+e.z};};
  // Rings waiting, knee still far: the dots sit collapsed at the centre between the rings, at ring depth.
  for(const nowMs of [1400,2400,2499]){
    const parts=at(nowMs),l=find(parts,"left","cue").position,r=find(parts,"right","cue").position,t=find(parts,"left","trail");
    near(t.position,{x:(l.x+r.x)/2,y:(l.y+r.y)/2,z:l.z},`centre at ${nowMs}`);
    assert.ok(t.kneeTrailPoints.every(p=>p.x===0&&p.y===0&&p.z===0),`collapsed at ${nowMs}`);
    if(nowMs>=2000)assert.ok(find(parts,"left","endpoint").position.z< -3,"the knee is still far away");
  }
  // Within guideStartMs (default 1500, curve 1.5) of contact the path reaches toward the knee's current position.
  const mid=at(3250),midTip=tip(mid),star=find(mid,"left","endpoint").position,centre=find(mid,"left","trail").position;
  near(midTip,{x:centre.x+(star.x-centre.x)*.5**1.5,y:centre.y+(star.y-centre.y)*.5**1.5,z:centre.z+(star.z-centre.z)*.5**1.5},"mid-approach");
  // Progress 1: the path ends exactly on the knee target.
  for(const nowMs of [4000])near(tip(at(nowMs)),find(at(nowMs),"left","endpoint").position,"ends on the knee");
  {const t=tip(at(3950)),e=find(at(3950),"left","endpoint").position;const c=find(at(3950),"left","trail").position,gap=Math.hypot(t.x-e.x,t.y-e.y,t.z-e.z),span=Math.hypot(c.x-e.x,c.y-e.y,c.z-e.z);assert.ok(gap<.06*span,`just before contact the path nearly reaches the knee: ${gap} of ${span}`);}
  // The tunables change the result.
  const look=extra=>({kneePresentation:{sizeScale:1,speedScale:1,flyInHeightWorldUnits:null,...extra}});
  const linear=tip(at(3250,sequence,look({guideCurve:1})));
  near(linear,{x:centre.x+(star.x-centre.x)*.5,y:centre.y+(star.y-centre.y)*.5,z:centre.z+(star.z-centre.z)*.5},"guideCurve 1 is linear");
  assert.ok(find(at(3250,sequence,look({guideStartMs:200})),"left","trail").kneeTrailPoints.every(p=>p.x===0&&p.y===0&&p.z===0),"short guide start stays collapsed");
  // The old three-key look and the new five-key look are both accepted; bad guide values are not.
  assert.equal(at(3250,sequence,look({})).length,4);assert.equal(at(3250,sequence,look({guideStartMs:4000,guideCurve:.3})).length,4);
  for(const bad of [{guideStartMs:199},{guideStartMs:4001},{guideCurve:.29},{guideCurve:4.1},{guideCurve:"1"},{guideStartMs:null},{extra:1}])assert.throws(()=>at(3250,sequence,look(bad)),/knee presentation/,JSON.stringify(bad));
  // A miss or a contact hides the guide.
  assert.equal(find(at(4300),"left","trail"),undefined);
}
// The displayed leg uses its canonical cell, not a grabbing hand's trail end.
const leftGrab=at(3500,{...sequence,endpointSide:"right",trails:{left:trails.left},view:{...view,hands:{left:view.hands.left}}});
assert.equal(leftGrab.length,3);
assert.deepEqual(find(leftGrab,"left","cue"),find(held,"left","cue"));assert.equal(find(leftGrab,"right","trail").kneeHand,"right");
assert.deepEqual(find(leftGrab,"right","endpoint").position,{x:.5,y:0,z:timestampToWorldZ(4000,3500)});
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
    const count=nowMs=>buildGameplaySceneModel({...base,presentation,nowMs,kneeHandSequences:[row]},undefined,undefined,config).objects.filter(o=>o.targetId==="drop").length;
    const rings=skyMode==="prelude"?400:1400,knee=skyMode==="prelude"?2000:3000;
    assert.equal(count(rings-1),0);assert.equal(count(rings),3,"rings appear first, with the ordinary note lead before their own arrival");
    assert.equal(count(knee-1),3);assert.equal(count(knee),4,"the knee appears later by exactly the ring-to-knee gap");
  }
  for(const nowMs of [1000,2399,2400,3000,3399,3400,3999,4000,4100]){
    const parts=at(nowMs,sequence,{presentation});assert.equal(parts.length,nowMs<2000?3:4);
    for(const [side,part] of [["left","cue"],["right","cue"],["left","trail"]]){
      const o=find(parts,side,part);assert.equal(o.position.z,nowMs<2400?timestampToWorldZ(2400,nowMs):Math.max(0,timestampToWorldZ(4000,nowMs)));
      assert.equal(o.alpha,1);assert.equal(o.sortDepth,o.position.z);
    }
    const star=find(parts,"left","endpoint");
    if(nowMs<2000)assert.equal(star,undefined);else assert.equal(star.position.z,timestampToWorldZ(4000,nowMs));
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
for(const nowMs of [2400,3500]){
  const parts=at(nowMs,moving);assert.equal(parts.length,4);
  for(const side of ["left","right"]){
    const {x,y}=moving.view.hands[side].actualPosition,ring=find(parts,side,"cue");
    assert.deepEqual(ring.position,{x:x-1.5,y,z:0});assert.equal(ring.scale.x,1);assert.equal(find(parts,side,"progress"),undefined);
  }
}
for(const sequencePhase of ["failed","complete","recovery"]){
  const row={...moving,view:{...moving.view,active:false,cuePhase:"inactive",sequencePhase}};
  for(const nowMs of [3000,3500,4000,4199])assert.deepEqual(at(nowMs,row),at(nowMs,moving),"phase alone neither culls nor bonks");
  for(const missed of [at(4300,row),at(4051,row,{timingWindowAfterMs:50}),at(3500,row,{targets:[{id:"drop",kind:"knee",family:"knee_left",hand:"left",cell:9,cells:[],lane:"left",beatCenterMs:4000,judgement:"miss",tier:"miss",missCommitMs:3450}]}).filter(o=>o.kind==="icon")]){
    assert.equal(missed.length,3,"a missed strike stays visible without its guide trail");
    assert.ok(missed.every(o=>o.appearanceColor==="#2a3038"&&o.alpha===1));
  }
  for(const o of at(4700,row))assert.equal(o.position.z,timestampToWorldZ(4000,4700),"missed rings and knee pass the athlete");
  assert.deepEqual(at(4800,row),[]);
}
assert.deepEqual(at(3500,{...moving,view:{...moving.view,sequencePhase:"cancelled"}}),[]);
{ // Ordinary fly-in from above, then host knee settings.
  const high=find(at(900),"left","cue"),joined=find(at(1400),"left","cue");
  assert.ok(high.position.y>joined.position.y+10);assert.equal(joined.position.y,2.8);
  assert.ok(find(at(2500),"left","endpoint").position.y>10);assert.equal(find(at(3000),"left","endpoint").position.y,0);
  const kneePresentation={sizeScale:2,speedScale:.5,flyInHeightWorldUnits:0};
  assert.equal(find(at(900,sequence,{kneePresentation}),"left","cue").position.y,2.8);
  assert.equal(find(at(3000,sequence,{kneePresentation}),"left","endpoint").scale.x,2);
  assert.equal(find(at(3000,sequence,{kneePresentation}),"left","endpoint").position.z,-3);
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
assert.equal(impact.length,3);assert.equal(fall.length,3);assert.ok(impact.every(o=>!o.kneeTrailPoints));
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
assert.equal(at(4549,hit).length,3);assert.deepEqual(at(4550,hit),[]);
const late={...hit,view:{...hit.view,contactTimeMs:4250}};
assert.equal(at(4799,late).length,3);assert.deepEqual(at(4800,late),[]);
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
