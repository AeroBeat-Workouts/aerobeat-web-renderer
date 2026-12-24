// @ts-check

import assert from "node:assert/strict";
import * as pc from "playcanvas";
import { createEquipmentConfigIdentity, equipmentEulerDegreesToQuaternion, gloveObbGeometry, saberCapsuleGeometry } from "@aerobeat/web-contracts/equipment-pose-contracts";
import { createAeroPlayCanvasRenderer } from "../src/index.js";
import { tintGloveTrim } from "../src/gameplay-assets.js";

const configIdentity=createEquipmentConfigIdentity({schema:"aerobeat/equipment_config_identity",version:1,algorithm:"sha256",value:"1".repeat(64)});
const pose=(role,mode,anchor,scale,orientation)=>({role,mode,anchor,scale,orientation,geometryIdentity:mode==="flow"?saberCapsuleGeometry.identity:gloveObbGeometry.identity,configIdentity});
const identity=equipmentEulerDegreesToQuaternion({x:0,y:0,z:0});
const approx=(actual,expected,message,epsilon=1e-6)=>assert.ok(Math.abs(actual-expected)<=epsilon,`${message}: ${actual} != ${expected}`);
const vec=(value)=>[value.x,value.y,value.z];
const approxVec=(actual,expected,message)=>actual.forEach((value,index)=>approx(value,expected[index],`${message}[${index}]`));

function isolatedRenderer(loaderMode="fallback"){
  const renderer=createAeroPlayCanvasRenderer();
  const root=new pc.Entity("test-root");root._enabledInHierarchy=true;
  renderer.app={root};
  renderer.createEquipmentPoseRoot=(assetId)=>{const role=assetId.endsWith(":left_wrist")?"left_wrist":"right_wrist";let entity=renderer.equipmentPoseRoots.get(role);if(!entity){entity=new pc.Entity(`equipment-${role}-pose-root`);entity.enabled=false;root.addChild(entity);renderer.equipmentPoseRoots.set(role,entity);}return entity;};
  renderer.makeDetachedEntity=(name,type)=>{const entity=new pc.Entity(name);entity.type=type;return entity;};
  renderer.updateEquipmentMaterial=()=>{};
  renderer.applyEquipmentGlbAppearance=()=>{};
  renderer.gameplayAssetLoader.describe=()=>({state:loaderMode});
  if(loaderMode==="ready")renderer.gameplayAssetLoader.resourceFor=()=>({instantiateRenderEntity:()=>{const entity=new pc.Entity("shipped-glb");entity.findComponents=()=>[];return entity;}});
  return renderer;
}

for(const scale of[1,2]){
  const renderer=isolatedRenderer();
  const record=pose("left_wrist","flow",{x:1.5,y:1,z:.45},scale,identity);
  const result=renderer.stageGameplayEquipment([record],null,true);
  assert.deepEqual(result,{equipmentCount:1,roles:["left_wrist"]});
  const entries=renderer.equipmentPools.get("equipment/flow-saber-v1:left_wrist"),[root,hilt,blade,glow]=entries;
  assert.equal(entries.length,4,"fallback saber owns one root and exactly three bounded children");
  assert.equal(hilt.parent,root);assert.equal(blade.parent,root);assert.equal(glow.parent,root,"model/core/glow must share one ancestry root");
  approxVec(vec(root.getPosition()),[0,1,.45],"judge anchor projects to presentation world once at the root");
  approxVec(vec(root.getLocalScale()),[scale,scale,scale],"root owns positive uniform scale");
  approxVec(vec(hilt.getLocalPosition()),[.09,0,0],"hilt local midpoint");approxVec(vec(blade.getLocalPosition()),[.465,0,0],"blade local midpoint");approxVec(vec(glow.getLocalPosition()),[.48,0,0],"glow local midpoint");
  approxVec(vec(hilt.getLocalScale()),[.0412,.18,.0412],"PlayCanvas cylinder dimensions are [diameter,length,diameter]");
  approxVec(vec(blade.getLocalScale()),[.021,.57,.021],"blade local dimensions");approxVec(vec(glow.getLocalScale()),[.0394,.60,.0394],"glow local dimensions");
  renderer.xr=/** @type {never} */({presenting:true});renderer.stageGameplayEquipment([record],null,true);
  approxVec(vec(blade.getLocalScale()),[.021,.57,.021],"VR saber keeps the flat blade size");approxVec(vec(hilt.getLocalScale()),[.0412,.18,.0412],"VR saber keeps the flat handle size");approxVec(vec(glow.getLocalScale()),[.0394,.60,.0394],"VR saber keeps the flat halo size");
  renderer.xr=null;renderer.stageGameplayEquipment([record],null,true);
  const bladeWorld=blade.getPosition(),glowWorld=glow.getPosition();
  approx(bladeWorld.x,.465*scale,"blade midpoint inherits root scale");approx(glowWorld.x,.48*scale,"glow midpoint inherits root scale");
  renderer.stageGameplayEquipment([record],null,true);
  assert.equal(renderer.equipmentPools.get("equipment/flow-saber-v1:left_wrist").length,4,"repeated staging cannot grow the pool");
  renderer.stageGameplayEquipment([],null,true);assert.equal(root.enabled,false,"empty staging disables the complete pose root");
}

{
  const renderer=isolatedRenderer();
  const combined=equipmentEulerDegreesToQuaternion({x:35,y:-20,z:70});
  renderer.stageGameplayEquipment([
    pose("left_wrist","flow",{x:.5,y:2,z:.45},1,combined),
    pose("right_wrist","flow",{x:2.5,y:0,z:.45},2,equipmentEulerDegreesToQuaternion({x:0,y:0,z:90}))
  ],null,true);
  const left=renderer.equipmentPools.get("equipment/flow-saber-v1:left_wrist"),right=renderer.equipmentPools.get("equipment/flow-saber-v1:right_wrist");
  assert.notEqual(left[0],right[0],"roles own isolated roots");assert.notEqual(left[3],right[3],"roles own isolated glow children");
  const actual=left[0].getLocalRotation();approx(actual.x,combined.x,"combined quaternion x");approx(actual.y,combined.y,"combined quaternion y");approx(actual.z,combined.z,"combined quaternion z");approx(actual.w,combined.w,"combined quaternion w");
  approxVec(vec(right[0].getLocalScale()),[2,2,2],"right scale 2");
}

{
  const renderer=isolatedRenderer(),record=pose("left_wrist","flow",{x:1.5,y:1,z:.45},1,identity);
  renderer.stageGameplayEquipment([record],null,true);const before=renderer.equipmentPools.get("equipment/flow-saber-v1:left_wrist"),root=before[0];
  renderer.gameplayAssetLoader.describe=()=>({state:"ready"});renderer.gameplayAssetLoader.resourceFor=()=>({instantiateRenderEntity:()=>{const entity=new pc.Entity("transition-glb");entity.findComponents=()=>[];return entity;}});
  renderer.stageGameplayEquipment([record],null,true);const ready=renderer.equipmentPools.get("equipment/flow-saber-v1:left_wrist"),model=renderer.equipmentGlbEntities.get("equipment/flow-saber-v1:left_wrist");
  assert.equal(ready[0],root);assert.equal(ready.length,5,"fallback-to-GLB transition remains bounded to root + fallback pair + glow + model");assert.equal(model.parent,root);assert.ok(before.slice(1,3).every((entity)=>entity.enabled===false));
  renderer.gameplayAssetLoader.describe=()=>({state:"fallback"});renderer.stageGameplayEquipment([record],null,true);assert.equal(model.enabled,false);assert.equal(renderer.equipmentPools.get("equipment/flow-saber-v1:left_wrist").length,5,"mode transitions do not grow pools");assert.equal(renderer.equipmentDiagnostics.assetMode,"primitive","disabled resident GLB cannot falsify active fallback diagnostics");
}

{
  const renderer=isolatedRenderer();
  renderer.stageGameplayEquipment([pose("left_wrist","flow",{x:1.5,y:1,z:.45},1,identity)],null,true);const flowRoot=renderer.equipmentPools.get("equipment/flow-saber-v1:left_wrist")[0];
  renderer.stageGameplayEquipment([pose("left_wrist","boxing",{x:1.5,y:1,z:.45},.75,identity)],null,true);const boxingRoot=renderer.equipmentPools.get("equipment/boxing-glove-v1:left_wrist")[0];
  assert.deepEqual(renderer.equipmentDiagnostics.modes,["left_wrist:boxing"],"shared root diagnostics derive mode from enabled children");
  assert.equal(flowRoot,boxingRoot,"one role owns exactly one pose root across equipment modes");assert.equal(renderer.equipmentPoseRoots.size,1);
  assert.ok(renderer.equipmentPools.get("equipment/flow-saber-v1:left_wrist").slice(1).every((entity)=>entity.enabled===false),"mode switch disables prior mode children");
}

{
  const renderer=isolatedRenderer("ready");
  const roles=["left_wrist","right_wrist"];
  renderer.stageGameplayEquipment(roles.map(role=>pose(role,"flow",{x:1.5,y:1,z:.45},1,identity)),null,true);
  for(const role of roles){
    const [root,model,glow]=renderer.equipmentPools.get(`equipment/flow-saber-v1:${role}`);
    assert.equal(model.parent,root);assert.equal(glow.parent,root,"GLB and shared glow must inherit the same root");
    approxVec(vec(root.getLocalScale()),[1,1,1],"positive saber root");
    approxVec(vec(model.getLocalScale()),[role==="right_wrist"?-1:1,1,1],"saber reflection is child-local");
    const tip=model.getLocalTransform().transformPoint(new pc.Vec3(0,0,-.75));
    approxVec(vec(tip),[.75,0,0],"X reflection preserves corrected saber reach");
  }
}

{
  const renderer=isolatedRenderer("ready"),requested=[],resourceFor=renderer.gameplayAssetLoader.resourceFor;renderer.gameplayAssetLoader.resourceFor=(id)=>{requested.push(id);return resourceFor(id);};
  const combined=equipmentEulerDegreesToQuaternion({x:-25,y:40,z:15});
  renderer.stageGameplayEquipment([
    pose("left_wrist","boxing",{x:1,y:1,z:.45},.75,combined),
    pose("right_wrist","boxing",{x:2,y:1,z:.45},.75,combined)
  ],null,true);
  const left=renderer.equipmentPools.get("equipment/boxing-glove-v1:left_wrist"),right=renderer.equipmentPools.get("equipment/boxing-glove-v1:right_wrist");
  approxVec(vec(left[0].getLocalScale()),[.75,.75,.75],"left boxing scale");approxVec(vec(right[0].getLocalScale()),[.75,.75,.75],"right boxing scale");
  assert.ok(left[0].getLocalScale().x>0&&right[0].getLocalScale().x>0,"pose roots never mirror with negative scale");
  approxVec(vec(left[1].getLocalScale()),[1,1,1],"left glove child scale");approxVec(vec(right[1].getLocalScale()),[-1,1,1],"only the right glove child reflects across X");
  assert.deepEqual(requested,["boxing-glove/boxing-glove-v1","boxing-glove/boxing-glove-v1"],"both hands instantiate the same glove asset");
  approxVec(vec(right[1].getLocalPosition()),[0,0,.05],"mirrored glove retains the wrist offset");
  approxVec(vec(left[1].getLocalPosition()),[0,0,.05],"glove child offset");
}

// Reuse the same glove models while recalibrating and leaving immersive VR.
{
  const renderer=isolatedRenderer("ready"),roles=["left_wrist","right_wrist"];
  const records=roles.map(role=>pose(role,"boxing",{x:1.5,y:1,z:.45},.75,identity));
  for(const [presenting,effectiveMode,rigScale,k] of [
    [true,"vr",2.5,1.65], [true,"vr",2,1.32], [true,"ar",2.5,1.65],
    [true,"vr",2.5,1.65], [false,"vr",2.5,1]
  ]){
    renderer.xr=/** @type {never} */({presenting,effectiveMode});
    renderer.xrRigState=/** @type {never} */({scale:rigScale});
    renderer.stageGameplayEquipment(records,null,true);
    for(const role of roles){
      const [root,model]=renderer.equipmentPools.get(`equipment/boxing-glove-v1:${role}`);
      approxVec(vec(root.getLocalScale()),[.75,.75,.75],"VR sizing must not change pose scale");
      approxVec(vec(model.getLocalPosition()),[0,0,.05],"VR sizing must not shift the wrist");
      approxVec(vec(model.getLocalScale()),[role==="right_wrist"?-k:k,k,k],`${role} in ${presenting?effectiveMode:"flat"}`);
    }
  }
  renderer.xr=/** @type {never} */({presenting:true,effectiveMode:"vr"});
  renderer.stageGameplayEquipment(roles.map(role=>pose(role,"flow",{x:1.5,y:1,z:.45},2,identity)),null,true);
  for(const role of roles){
    const [root,model]=renderer.equipmentPools.get(`equipment/flow-saber-v1:${role}`);
    approxVec(vec(root.getLocalScale()),[2,2,2],"VR saber retains pose scale");
    approxVec(vec(model.getLocalScale()),[role==="right_wrist"?-1:1,1,1],"VR saber stays unscaled");
  }
}

// Exercise the real material clone and appearance paths with a shared texture source.
for(const [assetId,names] of [
  ["boxing-glove/boxing-glove-v1",["mat/glove_body","decal/knuckle","decal/cuff"]],
  ["flow-saber/flow-saber-v1",["mat/saber_blade","mat/saber_hilt","mat/saber_webbing","decal/pulse","decal/aerobeat"]]
]){
  const renderer=createAeroPlayCanvasRenderer(),maps=["diffuseMap","opacityMap","emissiveMap"];
  const sources=names.map(name=>{const material=new pc.StandardMaterial();material.name=name;for(const map of maps)material[map]={};return material;});
  for(const reflected of [false,true]){
    const meshInstances=sources.map(material=>({material})),entity={findComponents:()=>[{meshInstances}]};
    renderer.cloneAssetMaterials(entity,reflected);
    for(const color of ["#0000ff","#00ff00"]){
      renderer.applyEquipmentGlbAppearance(entity,assetId,color,1);
    }
    for(const [i,{material}] of meshInstances.entries()){
      const name=names[i],flip=reflected&&name.startsWith("decal/"),v=flip&&name==="decal/aerobeat",u=flip&&!v;
      assert.notEqual(material,sources[i]);
      for(const map of maps){
        const tiling=material[`${map}Tiling`],offset=material[`${map}Offset`];
        assert.deepEqual([tiling.x,tiling.y,offset.x,offset.y],[u?-1:1,v?-1:1,u?1:0,v?1:0],`${name} ${map}`);
        assert.ok(sources[i][`${map}Tiling`].equals(pc.Vec2.ONE)&&sources[i][`${map}Offset`].equals(pc.Vec2.ZERO));
      }
      if(name==="mat/glove_body"){
        assert.equal(material.useLighting,true);assert.equal(material.emissiveMap,null);
        assert.deepEqual([...material.getParameter("uAeroGloveDye").data],[0,1,0]);
      }else if(name==="mat/saber_blade"){
        assert.equal(material.diffuse.toString(),"#00ff00");assert.equal(material.emissive.toString(),"#00ff00");
      }else{
        assert.ok(material.diffuse.equals(sources[i].diffuse)&&material.emissive.equals(sources[i].emissive),`${name} must stay authored`);
      }
    }
  }
}

{
  const renderer=isolatedRenderer(),calls=[];renderer.updateEquipmentMaterial=(entity,colorToken)=>calls.push({name:entity.name,colorToken});
  const combined=equipmentEulerDegreesToQuaternion({x:15,y:30,z:-40});
  renderer.stageGameplayEquipment([
    pose("left_wrist","boxing",{x:1,y:1,z:.45},.75,combined),
    pose("right_wrist","boxing",{x:2,y:1,z:.45},.75,combined)
  ],null,true);
  const left=renderer.equipmentPools.get("equipment/boxing-glove-v1:left_wrist"),right=renderer.equipmentPools.get("equipment/boxing-glove-v1:right_wrist");
  assert.equal(left[1].parent,left[0]);assert.equal(left[2].parent,left[0]);assert.notEqual(left[0],right[0]);
  approxVec(vec(left[0].getLocalScale()),[.75,.75,.75],"fallback glove root scale");approxVec(vec(right[0].getLocalScale()),[.75,.75,.75],"fallback mirrored glove root scale");
  const actual=left[0].getLocalRotation();approx(actual.x,combined.x,"fallback glove quaternion x");approx(actual.y,combined.y,"fallback glove quaternion y");approx(actual.z,combined.z,"fallback glove quaternion z");approx(actual.w,combined.w,"fallback glove quaternion w");
  assert.ok(left[0].getLocalScale().x>0&&right[0].getLocalScale().x>0);assert.ok(right[1].getLocalScale().x<0,"fallback right mirror remains child-local");
  assert.ok(calls.some((entry)=>entry.name==="equipment-left_wrist-body"&&entry.colorToken==="#2693ff"));assert.ok(calls.some((entry)=>entry.name==="equipment-right_wrist-body"&&entry.colorToken==="#39c96b"),"fallback preserves per-role colors");
}

{
  const renderer=isolatedRenderer();
  const valid=pose("left_wrist","flow",{x:1.5,y:1,z:.45},1,identity);
  for(const invalid of[
    {...valid,direction:{x:1,y:0}},
    {...valid,rotationZDeg:0},
    {...valid,scale:0},
    {...valid,orientation:{x:0,y:0,z:0,w:.9}},
    {...valid,geometryIdentity:gloveObbGeometry.identity}
  ])assert.equal(renderer.stageGameplayEquipment([invalid],null,true).equipmentCount,0,"strict pose adapter rejects aliases or invalid authority");
}

// Only cyan glass takes the hand colour and emits light. Dimming still uses opacity.
{
  const renderer=createAeroPlayCanvasRenderer(),texture={id:7},material=new pc.StandardMaterial();material.name="mat/glove_body";material.diffuseMap=texture;material.emissiveMap=texture;
  const entity=new pc.Entity("glove-glb"),meshInstance={material};entity.findComponents=()=>[{meshInstances:[meshInstance]}];
  renderer.cloneAssetMaterials(entity);const glove=meshInstance.material;assert.notEqual(glove,material);
  renderer.applyEquipmentGlbAppearance(entity,"boxing-glove/boxing-glove-v1","#39c96b",1);
  assert.equal(glove.useLighting,true,"glove is lit");assert.equal(glove.diffuseMap,texture,"glove keeps its authored texture");assert.equal(glove.emissiveMap,null,"no texture glow");
  assert.deepEqual([glove.emissive.r,glove.emissive.g,glove.emissive.b],[0,0,0]);assert.ok(glove.diffuse.r===glove.diffuse.g&&glove.diffuse.g===glove.diffuse.b,"diffuse is a neutral gain, not a whole-glove tint");
  const chunk=glove.shaderChunks.glsl.get("diffusePS");
  assert.match(chunk,/uAeroGloveDye/);
  if(tintGloveTrim){
    assert.match(chunk,/min\(base.g, base.b\) - base.r/,"select cyan rather than white");
    assert.match(chunk,/mix\(base, glass, trim\)/,"leave the shell authored");
    assert.match(chunk,/aeroTrimGlow = glass \* trim/,"share the trim mask with emission");
    assert.match(glove.shaderChunks.glsl.get("emissivePS"),/dEmission = aeroTrimGlow/);
  }else{
    assert.match(chunk,/smoothstep\(\.28, \.55, aeroChroma\)/,"fabric-only chroma mask");
    assert.match(chunk,/smoothstep\(\.18, \.52, aeroMetal\)/,"metal keeps its colour");
    assert.match(chunk,/mix\(vec3\(\.045\), vec3\(1\.0\), uAeroGloveDye\)/,"dyeFabric value x mix(.045,1,dye)");
  }
  const dye=Array.from(glove.parameters.uAeroGloveDye.data);approx(dye[0],Math.pow(0x39/255,2.2),"linear hand dye r");approx(dye[1],Math.pow(0xc9/255,2.2),"linear hand dye g");approx(dye[2],Math.pow(0x6b/255,2.2),"linear hand dye b");
  renderer.applyEquipmentGlbAppearance(entity,"boxing-glove/boxing-glove-v1","#39c96b",.4);assert.equal(glove.opacity,.4,"dimming through opacity still works");assert.equal(glove.useLighting,true);
}

console.log("Resolved equipment pose-root validation passed.");
