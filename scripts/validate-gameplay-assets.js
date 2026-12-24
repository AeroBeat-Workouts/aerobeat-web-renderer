// @ts-check

import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {gameplayAssetMaterialRole} from "../src/gameplay-assets.js";
import {readFile} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {PlayCanvasGameplayAssetPreloader,gameplayAssetAuditCommit,gameplayAssetAuditTree,gameplayAssetForRole,gameplayAssetIds,gameplayAssetInventorySha256,gameplayAssetProofSha256,gameplayAssetRawTree,gameplayAssetReleaseVersion,gameplayAssetSet,gameplayAssetSourceCommit,gameplayAssetSourceTree,gameplayAssets,resolveGameplayAssetUrl} from "../src/index.js";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const baseUrl=pathToFileURL(path.join(root,"src/gameplay-assets.js")).href;
assert.equal(gameplayAssetReleaseVersion,"0.0.13");assert.equal(gameplayAssetSourceCommit,"54e83d89264b2cedbdcc616ddd7c8b386ac9e204");assert.equal(gameplayAssetSourceTree,"3122baa63d481173992a637ad275d2aec6f3ec37");assert.equal(gameplayAssetAuditCommit,"cf38fa7c61030f4a9f38e228563d5dd820b5ed04");assert.equal(gameplayAssetAuditTree,"3da9af7827efb93d0a7f6a25d61769ed6fce9910");assert.equal(gameplayAssetRawTree,"e01a56f3b1f1dd53444a8cbcb1b7fa7f21f45faf");assert.equal(gameplayAssetInventorySha256,"77e90badd35b8e21460045f05ab669d624bd6249b1b248609f32778b48660123");assert.equal(gameplayAssetProofSha256,"0bbf78d723babd15150b8dfbf544f5b289673bdf98f9ddc738c46fa682d1ebdb");
const releaseRoot=path.join(root,"assets/gameplay/0.0.13"),releaseInventory=JSON.parse(await readFile(path.join(releaseRoot,"inventory.v1.json"),"utf8")),releaseProof=JSON.parse(await readFile(path.join(releaseRoot,"proof.v1.json"),"utf8")),wallManifest=JSON.parse(await readFile(path.join(releaseRoot,"manifests/wall/red-glass-v1.v1.json"),"utf8")),markerManifest=JSON.parse(await readFile(path.join(releaseRoot,"manifests/athlete-marker/sphere-v1.v1.json"),"utf8"));assert.equal(releaseInventory.payload.find(({path:relative})=>relative==="sets/default-v1.json").sha256,"50a9c8cf1a59e23338a08bb6b08f4c879467294ef86e4f4d869a9ca3673b1363");assert.equal(releaseProof.release,"0.0.13");
const wallContract={adjacent_gap:[.06,.06],adjacent_instances_overlap:false,body_triangles:12,cell_pitch:[1,1],centered_pivot:true,closed_body:true,edge_cage:false,material_primitives:1,source_dimensions:[.94,.94,1],uniform_surface:true,unit_cell_footprint:[.94,.94],xy_scale_authoritative:[1,1],z_scale_authoritative:true};assert.deepEqual(wallManifest.geometry.dimensions,[.94,.94,1]);assert.deepEqual(wallManifest.geometry.measured_aabb,[[-.47,-.47,-.5],[.47,.47,.5]]);assert.deepEqual(wallManifest.geometry.collision_free_bound,wallManifest.geometry.measured_aabb);assert.deepEqual(wallManifest.materials.contract.unit_cell_footprint,[.94,.94]);assert.deepEqual(wallManifest.materials.contract.cell_pitch,[1,1]);assert.deepEqual(wallManifest.materials.contract.adjacent_gap,[.06,.06]);assert.deepEqual(wallManifest.materials.contract.xy_scale_authoritative,[1,1]);assert.equal(wallManifest.materials.contract.z_scale_authoritative,true);assert.deepEqual(wallManifest.geometry.pivot,[0,0,0]);
assert.deepEqual(JSON.parse(await readFile(path.join(root,"assets/gameplay/0.0.12/proof.v1.json"),"utf8")).claims.athlete_marker,{all_camera_directions:["+X","-X","+Y","-Y","+Z","-Z"],alpha_mode:"OPAQUE",canonical_identity:"athlete-marker/sphere-v1",canonical_instances:["nose","left-wrist","right-wrist"],coplanar_overlapping_faces:false,depth_test:true,depth_write:true,dimensions:[.18,.18,.18],explicit_normals:true,geometric_normal_agreement:true,keyline:"thin polar band (charcoal cap + white seam at each pole)",opacity:1.0,runtime_tint_material:"mat/tint_base",source_backface_culling:true,structural_materials:["mat/white","mat/charcoal"],tint_dominant:true,winding:"outward-ccw"});assert.equal(markerManifest.materials.contract.runtime_tint_material,"mat/tint_base");assert.equal(markerManifest.materials.contract.tint_dominant,true);assert.deepEqual(markerManifest.materials.contract.structural_materials,["mat/white","mat/charcoal"]);assert.equal(markerManifest.geometry.triangle_count,1128);assert.equal(markerManifest.geometry.triangle_budget,1200);assert.deepEqual(markerManifest.geometry.dimensions,[.18,.18,.18]);
assert.equal(gameplayAssets.length,16);assert.equal(new Set(gameplayAssetIds).size,16);
const kneeAssets=[
 {id:"knee-strike/grabber-v1",role:"knee-grabber",name:"grabber",bytes:444468,sha256:"2e659e1dcbb7098bdd9ab64ac8c78ab23fcc9b090206a296293df61a8886b072",nodes:5,meshes:2},
 {id:"knee-strike/target-v1",role:"knee-endpoint",name:"target",bytes:174444,sha256:"64f7b7e069b590a6b472e409e8ad41371ff335d4039f18b55131e009b392efcd",nodes:7,meshes:4},
 {id:"knee-strike/trail-v1",role:"knee-trail",name:"trail",bytes:25740,sha256:"5649696805a7a86e35f4ebaeea6a8787961aab237c7239022556ba1a00cd2fa8",nodes:45,meshes:2}
];
const equipment=[
 {role:"boxing-glove",name:"boxing-glove-v1",bytes:1274912,sha256:"465ce5e421bbc587f8377c1404255fa35c3cbb501a60c8ddeaa684a9649745e2",
  materials:{"mat/glove_body":"glove_body_tint","decal/knuckle":null,"decal/cuff":null}},
 {role:"flow-saber",name:"flow-saber-v1",bytes:1145700,sha256:"812a2b845059b346024b9be782a5098acf3b19c48984b3c5878599c04d2446c9",
  materials:{"mat/saber_hilt":"saber_hilt_dark","mat/saber_blade":"saber_blade_tint","mat/saber_webbing":null,"decal/aerobeat":null,"decal/pulse":null}},
 {role:"knee-pad",name:"segmented-lightwrap-v1",bytes:2784224,sha256:"46021c60e164a5212b933982b6fa5d65afd6de9d57f7648eefe6ac3227787cf1",
  materials:{"pad/pearl-knit":"knee_pad_tint","decal/pulse":null}}
];
const releaseGlbs=releaseInventory.payload.filter(({path})=>path.endsWith(".glb"));
assert.equal(releaseGlbs.length,11);
assert.equal(createHash("sha256").update(await readFile(path.join(releaseRoot,"inventory.v1.json"))).digest("hex"),gameplayAssetInventorySha256);
const legacyAssets=gameplayAssets.filter(({packagePath})=>!packagePath);
assert.equal(legacyAssets.length,8);
assert.deepEqual(legacyAssets.map(({path,bytes,sha256})=>({path,bytes,sha256})),releaseGlbs.filter(({path})=>!equipment.some(({role,name})=>path===`${role}/${name}.glb`)));
for(const {role,name,bytes:expectedBytes,sha256} of equipment){
 const asset=gameplayAssetForRole(role),packagePath=`assets/gameplay/approved/${role}.glb`;
 assert.equal(asset.id,`${role}/${name}`);assert.equal(gameplayAssetSet.roles[role],name);
 assert.equal(asset.bytes,expectedBytes);assert.equal(asset.sha256,sha256);
 assert.equal(asset.packagePath,packagePath);assert.equal(resolveGameplayAssetUrl(asset.id),pathToFileURL(path.join(root,packagePath)).href);
 const original=releaseGlbs.find(({path})=>path===`${asset.id}.glb`);
 const bytes=await readFile(path.join(releaseRoot,original.path));
 assert.equal(bytes.byteLength,original.bytes);assert.equal(createHash("sha256").update(bytes).digest("hex"),original.sha256);
 assert.notEqual(asset.sha256,original.sha256);
}
assert.throws(()=>gameplayAssetForRole("boxing-glove-right"),/Unknown gameplay asset role/);
// a21gi: lane-change ">>" final note and its follow-through orb ship beside 0.0.13, tinted like notes.
for(const [id,role,name,bytes,sha256] of [["lane-change-arrow/double-chevron-v1","lane-change-arrow","double-chevron-v1",198812,"332d89e2bb1c3ed4635a674befe884aebd6fd9f2ec42e0c4f735580cb997aedf"],["lane-change-orb/outlined-orb-v1","lane-change-orb","outlined-orb-v1",13512,"f1191cb09df83db48e14bd4944cf224349fd34863fafba334dfa4cb9c3eae334"]]){const asset=gameplayAssetForRole(role);assert.equal(asset.id,id);assert.equal(asset.bytes,bytes);assert.equal(asset.sha256,sha256);assert.equal(asset.packagePath,`assets/lane-change/v1/${name}.glb`);for(const [material,materialRole] of [["mat/charcoal","outline_charcoal"],["mat/white","outline_white"],["mat/tint_base","note_fill"]])assert.equal(gameplayAssetMaterialRole(id,material),materialRole);}
for(const expected of kneeAssets){const asset=gameplayAssetForRole(expected.role);assert.equal(asset.id,expected.id);assert.equal(asset.bytes,expected.bytes);assert.equal(asset.sha256,expected.sha256);assert.equal(asset.packagePath,`assets/knee-strike/dcad70e4/${expected.name}.glb`);assert.equal(gameplayAssetSet.roles[expected.role],`${expected.name}-v1`);}
assert.ok(Object.isFrozen(gameplayAssets)&&gameplayAssets.every(Object.isFrozen));assert.ok(Object.isFrozen(gameplayAssetSet)&&Object.isFrozen(gameplayAssetSet.roles)&&Object.isFrozen(gameplayAssetSet.constraints));assert.equal(gameplayAssetSet.constraints.guardCanonicalAsset,"guard/outlined-shield-v1");assert.equal(gameplayAssetSet.constraints.guardInstancesPerBeat,2);assert.equal(gameplayAssetForRole("guard").id,"guard/outlined-shield-v1");assert.throws(()=>gameplayAssetForRole("unknown"),/Unknown gameplay asset role/);assert.throws(()=>resolveGameplayAssetUrl("unknown"),/Unknown gameplay asset identity/);
for(const asset of gameplayAssets)assert.equal(resolveGameplayAssetUrl(asset.id,"https://packages.example/@aerobeat/web-renderer/src/gameplay-assets.js"),`https://packages.example/@aerobeat/web-renderer/${asset.packagePath??`assets/gameplay/0.0.13/${asset.path}`}`);

const fetchLocal=async(url,{signal}={})=>{if(signal?.aborted)throw new DOMException("Aborted","AbortError");const bytes=await readFile(fileURLToPath(url));return new Response(bytes);};
const makeHarness=(options={})=>{const assets={added:[],removed:[],add(asset){this.added.push(asset);},remove(asset){this.removed.push(asset);}};const app={assets};const unloaded=[];const assetFactory=(definition,url,contents)=>({definition,url,contents,unload(){unloaded.push(definition.id);}});return{app,assets,unloaded,loader:new PlayCanvasGameplayAssetPreloader({fetch:options.fetch??fetchLocal,baseUrl,assetFactory,loadContainer:options.loadContainer??(async()=>{})})};};
{
 const {app,assets,loader}=makeHarness();assert.equal(loader.describe().state,"idle");const pending=loader.preload(app);assert.equal(loader.describe().state,"loading");const ready=await pending;assert.equal(ready.state,"ready");assert.equal(ready.ready,true);assert.deepEqual(ready.loadedAssetIds,gameplayAssetIds);assert.equal(assets.added.length,16);
 loader.dispose();assert.equal(loader.describe().state,"disposed");assert.equal(assets.removed.length,16);
}
{
 const {app,loader}=makeHarness({fetch:async()=>new Response("missing",{status:404})});const failed=await loader.preload(app);assert.equal(failed.state,"error");assert.equal(failed.ready,false);assert.match(failed.errorMessage,/request failed/);const fallback=loader.activateFallback("test_fallback");assert.equal(fallback.state,"fallback");assert.equal(fallback.ready,true);assert.equal(fallback.fallbackReason,"test_fallback");
}
{
 let first=true,releaseFirst;const delayed=new Promise((resolve)=>{releaseFirst=resolve;});const fetch=async(url,options)=>{if(first){first=false;await delayed;if(options.signal.aborted)throw new DOMException("Aborted","AbortError");}return fetchLocal(url,options);};const {app,loader}=makeHarness({fetch});const stale=loader.preload(app);const current=loader.preload(app);releaseFirst();const currentResult=await current,staleResult=await stale;assert.equal(currentResult.state,"ready");assert.equal(staleResult.state,"loading","stale generation must return without claiming terminal readiness");assert.equal(loader.describe().generation,2);assert.deepEqual(loader.describe().loadedAssetIds,gameplayAssetIds);
}
{
 const a=makeHarness(),b=makeHarness();await Promise.all([a.loader.preload(a.app),b.loader.preload(b.app)]);a.loader.handleContextLost();assert.equal(a.loader.describe().state,"fallback");assert.equal(a.assets.removed.length,16);assert.equal(b.loader.describe().state,"ready");assert.equal(b.assets.removed.length,0);await a.loader.preload(a.app);assert.equal(a.loader.describe().state,"ready");assert.equal(a.loader.describe().generation,3);
}
assert.equal(gameplayAssetForRole("knee-target").sha256,"ab9237a84cb01a4965a0aa7b929c4300652548b043655ec2998b9772e0c6fbb6");
assert.equal(releaseGlbs.find(({path})=>path==="knee-pad/segmented-lightwrap-v1.glb").sha256,"2dc4a861acb672d177654123bcb06a9b7155ac5a9cedc4fe860fa24e644a1326");
for(const asset of gameplayAssets){
 const bytes=await readFile(fileURLToPath(resolveGameplayAssetUrl(asset.id,baseUrl))),jsonLength=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+jsonLength).toString("utf8")),explicitNormals=["athlete-marker","directional-arrow","any-note","guard","wall","flow-saber","boxing-glove","knee-pad","knee-target","knee-grabber","knee-endpoint","knee-trail","lane-change-arrow","lane-change-orb"].includes(asset.role);
 assert.equal(bytes.byteLength,asset.bytes);assert.equal(createHash("sha256").update(bytes).digest("hex"),asset.sha256);
 const shared=equipment.find(({role})=>role===asset.role);
 if(shared){
  assert.deepEqual(gltf.materials.map(({name})=>name),Object.keys(shared.materials));
  for(const [name,role] of Object.entries(shared.materials))assert.equal(gameplayAssetMaterialRole(asset.id,name),role,`${asset.id}: ${name}`);
 }
 const knee=kneeAssets.find(({id})=>id===asset.id);
 if(knee){
  assert.equal(gltf.nodes.length,knee.nodes);assert.equal(gltf.meshes.length,knee.meshes);assert.equal(gltf.nodes[0].name,`knee-review/${knee.name}`);
  assert.deepEqual(gltf.materials.map(({name})=>name),["mat/charcoal","mat/white","mat/left/note_fill","mat/right/note_fill"]);
  for(const material of gltf.materials){assert.equal(gameplayAssetMaterialRole(asset.id,material.name),material.name.endsWith("/note_fill")?"note_fill":null);assert.equal(material.alphaMode,"OPAQUE");assert.equal(material.doubleSided,false);assert.equal(material.pbrMetallicRoughness.baseColorFactor[3],1);}
  const left=gltf.nodes.find(({name})=>name==="left"),right=gltf.nodes.find(({name})=>name==="right");assert.deepEqual(gltf.nodes[0].children.map((index)=>gltf.nodes[index].name),["left","right"]);
  if(knee.name==="trail"){for(const side of [left,right]){assert.equal(side.children.length,21);assert.equal(side.extras.endpointRemapRequired,true);assert.deepEqual(side.children.map((index)=>gltf.nodes[index].extras.curveT),Array.from({length:21},(_,index)=>index/20));}}
  else {assert.deepEqual(left.translation,[-.5,0,0]);assert.deepEqual(right.translation,[.5,0,0]);assert.equal(left.children.length,knee.name==="grabber"?1:2);assert.equal(right.children.length,left.children.length);}
  if(knee.name==="target"){for(const node of gltf.nodes.filter(({name})=>name.endsWith("/starburst"))){assert.equal(node.extras.points,12);assert.equal(node.extras.outerRadius,.35);assert.equal(node.extras.faceRotationDegrees,45);}}
 }
assert.ok(explicitNormals?gltf.meshes.every((mesh)=>mesh.primitives.every((primitive)=>primitive.attributes.NORMAL!==undefined)):gltf.meshes.every((mesh)=>mesh.primitives.every((primitive)=>!primitive.attributes.NORMAL)),`${asset.id} normal contract drifted`);
 if(asset.role==="wall"){
  assert.equal(bytes.byteLength,2316);assert.equal(asset.sha256,"6a336116709c2f3c1d92453fe1b3a2821e03d31128dae72d0fc700627fa94cd7");assert.equal(gltf.meshes.length,1);assert.equal(gltf.meshes[0].primitives.length,1);assert.equal(gltf.materials.length,1);assert.equal(gltf.materials[0].name,"mat/red_glass");assert.equal(gltf.materials[0].pbrMetallicRoughness.baseColorFactor[3],.24);assert.equal(gltf.materials[0].extras.aerobeat.depthWrite,false);assert.equal(gltf.nodes.length,1);assert.equal(gltf.nodes[0].name,"wall/red-glass-v1");const positionAccessor=gltf.accessors[gltf.meshes[0].primitives[0].attributes.POSITION];assert.deepEqual(positionAccessor.min.slice(2),[-.5]);assert.deepEqual(positionAccessor.max.slice(2),[.5]);for(const value of [...positionAccessor.min.slice(0,2),...positionAccessor.max.slice(0,2)])assert.ok(Math.abs(Math.abs(value)-.47)<1e-8,"wall GLB X/Y bounds must be exactly +/-0.47 within float32 precision");assert.ok(Math.abs(positionAccessor.max[0]-positionAccessor.min[0]-.94)<1e-8&&Math.abs(positionAccessor.max[1]-positionAccessor.min[1]-.94)<1e-8,"wall GLB structural X/Y footprint must be 0.94 x 0.94");
 }
 if(asset.role==="athlete-marker"){
  assert.equal(bytes.byteLength,90520);assert.equal(asset.sha256,"f376934f218a25c11f2f31928c67684611aaf9c73aa1724548682ae280b5cbcc");assert.deepEqual(gltf.materials.map(({name})=>name),["mat/charcoal","mat/white","mat/tint_base"]);assert.equal(gltf.materials.filter((material)=>material.extras.aerobeat.runtimeTintable).length,1);assert.equal(gltf.materials.find((material)=>material.extras.aerobeat.runtimeTintable)?.name,"mat/tint_base");const triangleCounts=gltf.meshes.flatMap((mesh)=>mesh.primitives.map((primitive)=>gltf.accessors[primitive.indices].count/3)).map(Number);assert.deepEqual(triangleCounts.slice().sort((a,b)=>a-b),[48,120,960],"tint-dominant marker partition must remain exact per material");assert.ok(triangleCounts.reduce((sum,count,index)=>index===2?sum+count:sum,0)/triangleCounts.reduce((sum,count)=>sum+count,0)>=.8,"tint material must own the dominant share of marker triangles");
 }
 if(["directional-arrow","any-note","guard"].includes(asset.role)){
  const fillRole=asset.role==="guard"?"guard_fill":"note_fill",fillName=asset.role==="guard"?"mat/green":"mat/tint_base";assert.deepEqual(gltf.materials.map(({name})=>name),["mat/charcoal","mat/white",fillName]);
  for(const material of gltf.materials){const expectedRole=material.name==="mat/charcoal"?"outline_charcoal":material.name==="mat/white"?"outline_white":fillRole;assert.equal(material.alphaMode,"OPAQUE");assert.equal(material.doubleSided,false);assert.equal(material.pbrMetallicRoughness.baseColorFactor[3],1);assert.deepEqual(material.extras.aerobeat,{blend:"opaque",cull:"back",depthTest:true,depthWrite:true,materialRole:expectedRole,runtimeTintable:expectedRole==="note_fill"});}
  assert.equal(gltf.materials.filter(({extras})=>extras.aerobeat.runtimeTintable).length,asset.role==="guard"?0:1);assert.ok(gltf.meshes[0].primitives.every(({indices})=>gltf.accessors[indices].count>0),"rounded cue material surfaces must remain nonempty");
 }
 if(asset.role==="track"){
  assert.equal(bytes.byteLength,2652);assert.equal(asset.sha256,"93e8dc45f7f6be58aa90ddc7a2def16b54b830ad6882b881fe72dc558f42dfba");assert.equal(gltf.meshes.length,1);assert.deepEqual(gltf.materials.map(({name})=>name),["mat/blue_glass","mat/cyan_edge"]);const bounds=gltf.meshes[0].primitives.map((primitive)=>gltf.accessors[primitive.attributes.POSITION]);assert.ok(bounds.every((accessor)=>accessor.min[2]>=-36&&accessor.max[2]<=36));assert.equal(Math.min(...bounds.map((accessor)=>accessor.min[2])),-36);assert.equal(Math.max(...bounds.map((accessor)=>accessor.max[2])),36);assert.ok(Math.abs(Math.min(...bounds.map((accessor)=>accessor.min[0]))+2.1)<1e-6);assert.ok(Math.abs(Math.max(...bounds.map((accessor)=>accessor.max[0]))-2.1)<1e-6);
  const glass=gltf.materials.find(({name})=>name==="mat/blue_glass");assert(glass);assert.equal(glass.alphaMode,"BLEND");assert.equal(glass.doubleSided,false);assert.equal(glass.pbrMetallicRoughness.baseColorFactor[3],.52);assert.deepEqual(glass.extras.aerobeat,{blend:"alpha",cull:"back",depthTest:true,depthWrite:false,order:"after-grid-before-wall"});
 }
}
const parser=await readFile(path.join(root,"node_modules/playcanvas/build/playcanvas/src/framework/parsers/glb-parser.js"),"utf8");assert.match(parser,/if \(!sourceDesc\.hasOwnProperty\(SEMANTIC_NORMAL\)\) \{\s*generateNormals\(sourceDesc, indices\);/u,"pinned PlayCanvas must synthesize omitted GLB normals");
console.log("Pinned gameplay contract, URLs, hashes, lifecycle states, stale rejection, independence, disposal, context reload, and PlayCanvas normal synthesis validation passed.");
