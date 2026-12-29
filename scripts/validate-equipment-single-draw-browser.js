// @ts-check
// Single-draw sabers and gloves (aerobeat-web-assembly-cg4q6): the merged draw must match the authored parts pixel for
// pixel, a mid-swap hand must use the parts, no merged program may link after prewarm, and GL draw calls are counted.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {extname,resolve} from "node:path";
import {chromium} from "playwright";
import {createEquipmentConfigIdentity,createResolvedEquipmentPose,equipmentEulerDegreesToQuaternion,gloveObbGeometry,saberCapsuleGeometry} from "@aerobeat/web-contracts/equipment-pose-contracts";

const configIdentity=createEquipmentConfigIdentity({schema:"aerobeat/equipment_config_identity",version:1,algorithm:"sha256",value:"1".repeat(64)});
// y90 / y-90 point the saber almost along the view, where the draw order against the glow matters.
const eulers={identity:[0,0,0],up:[0,0,90],away:[0,90,0],toward:[0,-90,0],skew:[35,-20,55],under:[-60,140,-30]};
const cases=[];
for(const mode of /** @type {const} */(["flow","boxing"]))for(const role of /** @type {const} */(["left_wrist","right_wrist"]))for(const [name,[x,y,z]] of Object.entries(eulers))
  cases.push({name:`${mode}-${role}-${name}`,mode,role,pose:createResolvedEquipmentPose({role,mode,anchor:{x:role==="left_wrist"?1.2:1.8,y:1,z:.45},scale:2,orientation:equipmentEulerDegreesToQuaternion({x,y,z}),geometryIdentity:mode==="flow"?saberCapsuleGeometry.identity:gloveObbGeometry.identity,configIdentity})});
// Two hands at once. A merged model sorts as one object at its blade (or glove body) depth, so anything whose depth
// falls between a model's parts is where the merged and authored frames could differ.
const pairEulers={vertical:[0,0,90],diagonalA:[0,0,45],diagonalB:[0,0,135],flat:[0,0,0],tilted:[35,-20,55],toward30:[0,-30,10],toward60:[0,-60,15],toward75:[0,-75,-20],away60:[0,60,15]};
const templates=Object.fromEntries(/** @type {const} */(["left_wrist","right_wrist"]).flatMap((role)=>/** @type {const} */(["flow","boxing"]).flatMap((mode)=>Object.entries(pairEulers).map(([name,[x,y,z]])=>
  [`${mode}-${role}-${name}`,createResolvedEquipmentPose({role,mode,anchor:{x:1.5,y:1,z:.45},scale:2,orientation:equipmentEulerDegreesToQuaternion({x,y,z}),geometryIdentity:mode==="flow"?saberCapsuleGeometry.identity:gloveObbGeometry.identity,configIdentity})]))));
// Slow in software rendering: AERO_SHADOWS=0|1 and AERO_FRONT=left_wrist|right_wrist each run a part. Unset runs everything.
const only={queries:process.env.AERO_SHADOWS?[process.env.AERO_SHADOWS==="1"?"?shadows=1":""]:["","?shadows=1"],hands:process.env.AERO_FRONT?[process.env.AERO_FRONT]:["left_wrist","right_wrist"]};
const colors=[{left:"#2693FF",right:"#FF4B4B"},{left:"#35D07F",right:"#B45CFF"}];

const root=process.cwd();
const server=createServer(async(request,response)=>{try{const relative=new URL(request.url??"/","http://127.0.0.1").pathname.slice(1),branding=relative.startsWith("branding/"),base=branding?resolve(root,"../aerobeat-branding/icons/web-gameplay"):root,file=resolve(base,branding?relative.slice(9):relative);if(!file.startsWith(`${base}/`))throw Error("outside root");const bytes=await readFile(file);response.writeHead(200,{"content-type":({".js":"text/javascript",".glb":"model/gltf-binary",".html":"text/html",".json":"application/json",".svg":"image/svg+xml"})[extname(file)]??"application/octet-stream","cache-control":"no-store"}).end(bytes);}catch{response.writeHead(404).end();}});
await new Promise((done)=>server.listen(0,"127.0.0.1",()=>done(undefined)));const address=server.address();if(!address||typeof address==="string")throw Error("testbed listen failed");
const browser=await chromium.launch({headless:true});
const failedPairs=[];
try{
  for(const query of only.queries){
    const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1}),errors=[];
    page.on("pageerror",(error)=>errors.push(error.message));
    page.on("console",(message)=>{if(message.type()==="error"&&!message.location().url.endsWith("/favicon.ico"))errors.push(`${message.text()} ${message.location().url}`);});
    await page.goto(`http://127.0.0.1:${address.port}/.testbed/demo/index.html${query}`,{waitUntil:"networkidle"});
    await page.waitForFunction(()=>Reflect.get(globalThis,"__AERO_RENDERER_TEST__")?.renderers[0].describe().gameplayAssets.state==="ready");
    const result=await page.evaluate(({cases,colors,templates,hands})=>{
      const renderer=Reflect.get(globalThis,"__AERO_RENDERER_TEST__").renderers[0],canvas=/** @type {HTMLCanvasElement} */(document.querySelector("#primary canvas"));
      renderer.resize({widthCssPx:1280,heightCssPx:720,devicePixelRatio:1});renderer.setEnvironmentVisible(false);
      const gl=renderer.app.graphicsDevice.gl;let draws=0,lateLinks=0;
      for(const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced","drawRangeElements"]){const native=gl[name].bind(gl);gl[name]=(...args)=>{draws++;return native(...args);};}
      const link=gl.linkProgram.bind(gl);gl.linkProgram=(program)=>{if(gl.getAttachedShaders(program).some((shader)=>gl.getShaderSource(shader).includes("aeroGearPart")))lateLinks++;link(program);};
      const copy=new OffscreenCanvas(canvas.width,canvas.height),context=/** @type {OffscreenCanvasRenderingContext2D} */(copy.getContext("2d",{willReadFrequently:true}));
      const sample=()=>{context.clearRect(0,0,copy.width,copy.height);context.drawImage(canvas,0,0);return context.getImageData(0,0,copy.width,copy.height).data;};
      const differing=(a,b)=>{let count=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])count++;return count;};
      const tick=()=>{draws=0;renderer.manualTick();return{draws,pixels:sample()};};
      const stage=(poses,nowMs)=>renderer.renderGameplayFrameWithCursorsAndEquipment({presentation:poses[0]?.mode==="boxing"?"boxing_collider":"flow",nowMs,targets:[]},[],null,poses,null);
      const gear=(mode,role)=>{const entity=renderer.equipmentGlbEntities.get(`equipment/${mode==="flow"?"flow-saber":"boxing-glove"}-v1:${role}`);return{single:renderer.equipmentSingleDraws.get(entity),records:renderer.assetMaterials.get(entity)};};
      const state=({single,records})=>({merged:single.meshInstance.visible,parts:records.filter((record)=>record.meshInstance.visible).length,total:records.length});
      const rows=[];
      for(const [c,noteColors] of colors.entries()){
        renderer.setGameplayTheme({noteColors,playfieldColor:"#2693FF"});
        for(const {name,mode,role,pose} of cases){
          // An unchanged song time never starts a swap.
          stage([],1000);renderer.manualTick();const empty=sample();
          stage([pose],1000);
          const held=gear(mode,role);
          if(!held.single){rows.push({name,missing:true});continue;}
          const merged=tick(),shown=state(held);
          // Same frame forced back to the authored parts.
          held.single.meshInstance.visible=false;for(const record of held.records)record.meshInstance.visible=true;
          const parts=tick();
          held.single.meshInstance.visible=true;for(const record of held.records)record.meshInstance.visible=false;
          rows.push({name:`${name}-colour${c}`,mode,...shown,draws:merged.draws,partDraws:parts.draws,differing:differing(merged.pixels,parts.pixels),covered:differing(merged.pixels,empty)});
        }
      }
      // Mid-swap: saber to glove on each hand uses the authored parts, then returns to the merged draw.
      const swaps=[];
      for(const role of ["left_wrist","right_wrist"]){
        const flow=cases.find((entry)=>entry.mode==="flow"&&entry.role===role).pose,boxing=cases.find((entry)=>entry.mode==="boxing"&&entry.role===role).pose;
        let now=role==="left_wrist"?10000:20000;
        stage([flow],now);stage([flow],now+=100);const before=state(gear("flow",role));
        stage([boxing],now+=100);stage([boxing],now+=100);
        const during={saber:state(gear("flow",role)),glove:state(gear("boxing",role))};
        for(let i=0;i<4;i++)stage([boxing],now+=200);
        swaps.push({role,before,during,after:state(gear("boxing",role))});
      }
      // Two hands. Runs after the swaps have finished, on a song time of its own that never changes.
      renderer.setGameplayTheme({noteColors:colors[0],playfieldColor:"#2693FF"});
      const roles=["left_wrist","right_wrist"],other=(role)=>role===roles[0]?roles[1]:roles[0];
      let presentation="flow";
      const frame=(poses,targets=[])=>renderer.renderGameplayFrameWithCursorsAndEquipment({presentation,nowMs:30000,timingWindowBeforeMs:180,timingWindowAfterMs:180,overlay:"none",targets},[],null,poses,null);
      // A template pose with its anchor given in world (presentation) space.
      const placed=(mode,role,euler,point)=>({...templates[`${mode}-${role}-${euler}`],anchor:{x:point.x+1.5,y:point.y,z:point.z}});
      // The pose's local +X in world space.
      const axis=({orientation:{x,y,z,w}})=>({x:1-2*(y*y+z*z),y:2*(x*y+w*z),z:2*(x*z-w*y)});
      // The point at depth z that the camera sees in front of or behind `target`.
      const onRay=(target,z)=>{const eye=renderer.cameraEntity.getPosition(),t=(z-eye.z)/(target.z-eye.z);return{x:eye.x+(target.x-eye.x)*t,y:eye.y+(target.y-eye.y)*t,z};};
      // Anchor that puts the point `along` metres down the saber at `point`.
      const reaching=(role,euler,point,along)=>{const v=axis(templates[`flow-${role}-${euler}`]);return placed("flow",role,euler,{x:point.x-v.x*along,y:point.y-v.y*along,z:point.z-v.z*along});};
      const centre=(mode,role,part)=>gear(mode,role).records.find((record)=>record.name===part).meshInstance.aabb.center.clone();
      const glowCentre=(role)=>renderer.equipmentPools.get(`equipment/flow-saber-v1:${role}`).find((entity)=>entity.name===`equipment-${role}-glow`).render.meshInstances[0].aabb.center.clone();
      const depth=(point)=>renderer.cameraEntity.getPosition().z-point.z;
      const compare=(a,b)=>{let count=0,largest=0,left=Infinity,top=Infinity,right=-1,bottom=-1;for(let i=0;i<a.length;i+=4){let d=0;for(let c=0;c<4;c++)d=Math.max(d,Math.abs(a[i+c]-b[i+c]));if(!d)continue;count++;largest=Math.max(largest,d);const x=(i/4)%copy.width,y=Math.floor(i/4/copy.width);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}return{differing:count,largest,box:count?[left,top,right,bottom]:null};};
      const shared=(a,b,empty)=>{let count=0;const changed=(p,i)=>p[i]!==empty[i]||p[i+1]!==empty[i+1]||p[i+2]!==empty[i+2];for(let i=0;i<empty.length;i+=4)if(changed(a,i)&&changed(b,i))count++;return count;};
      // How far the staged hands are from each half of the split rule: the gap between their piece depth ranges, and
      // the smallest gap between their projected boxes beyond the eye margin, in pixels. Positive means clear.
      const thresholdDistance=()=>{
        const {hands:[a,b],view}=renderer.equipmentInterleave,scale=360/Math.tan(renderer.cameraEntity.camera.fov*Math.PI/360);
        const dot=(p,q)=>p.x*q.x+p.y*q.y+p.z*q.z;
        const project=(box)=>box.corners.map((c)=>{const o={x:c.x-view.position.x,y:c.y-view.position.y,z:c.z-view.position.z},d=dot(o,view.forward);return{x:dot(o,view.right)/d,y:dot(o,view.up)/d,d};});
        const gap=(p,q)=>{let best=-Infinity;for(const from of [p,q])for(let i=0;i<8;i++)for(const bit of [1,2,4]){if(i&bit)continue;const x=from[i].y-from[i|bit].y,y=from[i|bit].x-from[i].x,length=Math.hypot(x,y);if(length<1e-9)continue;const on=(point)=>(point.x*x+point.y*y)/length,u=p.map(on),v=q.map(on);best=Math.max(best,Math.min(...v)-Math.max(...u),Math.min(...u)-Math.max(...v));}return best;};
        let screen=Infinity;
        for(const first of a.boxes.slice(0,a.count))for(const second of b.boxes.slice(0,b.count)){const p=project(first),q=project(second),depths=[...p,...q].map((point)=>point.d);screen=Math.min(screen,gap(p,q)-view.eyeOffset*(1/Math.min(...depths)-1/Math.max(...depths)));}
        return{depthGapMm:+(1000*Math.max(a.near-b.far,b.near-a.far)).toFixed(2),screenGapPx:+(screen*scale).toFixed(2)};
      };
      const pairs=[];
      // Stage both hands (and any note), then compare the merged frame with the same frame drawn from authored parts.
      const pair=(name,first,second,targets=[],extra={},separate=false)=>{
        const shown=()=>{renderer.manualTick();return sample();};
        presentation=first.mode==="boxing"?"boxing_collider":"flow";
        frame([]);const empty=shown();
        frame([first]);const alone=shown();
        frame(second?[second]:[],second?[]:targets);const beside=shown();
        frame(second?[first,second]:[first],targets);
        const held=(second?[first,second]:[first]).map((pose)=>gear(pose.mode,pose.role));
        const forms=held.map((g)=>state(g).merged&&state(g).parts===0?"merged":!state(g).merged&&state(g).parts===state(g).total?"split":"mixed");
        const form=forms.every((f)=>f===forms[0])?forms[0]:"mixed",chosenPixels=shown(),was=held.map(({single})=>single.meshInstance.visible);
        for(const {single,records} of held){single.meshInstance.visible=false;for(const record of records)record.meshInstance.visible=true;}
        const partPixels=shown();
        held.forEach(({single,records},i)=>{single.meshInstance.visible=was[i];for(const record of records)record.meshInstance.visible=!was[i];});
        pairs.push({name,form,separate,overlap:shared(alone,beside,empty),...compare(chosenPixels,partPixels),...extra});
      };
      for(const front of roles.filter((role)=>hands.includes(role))){
        const back=other(front),side=front.split("_")[0];
        // Crossed in an X, at three depths.
        for(const dz of [-.12,0,.12])pair(`sabers-x-${side}-dz${dz}`,placed("flow",front,"diagonalA",{x:-.6,y:.5,z:dz}),placed("flow",back,"diagonalB",{x:.6,y:.5,z:0}));
        // One saber points towards (or away from) the camera; the other's blade and glow cross its hilt on screen,
        // behind the whole saber, between its hilt and blade in depth, or in front of it.
        for(const angle of ["toward30","toward60","toward75","away60"]){
          const under=placed("flow",back,angle,{x:-.2,y:.85,z:0});
          frame([under]);const hilt=centre("flow",back,"mat/saber_hilt"),blade=centre("flow",back,"mat/saber_blade");
          for(const [where,z] of [["behind",Math.min(hilt.z,blade.z)-.15],["between",(hilt.z+blade.z)/2],["front",Math.max(hilt.z,blade.z)+.15]]){
            const over=reaching(front,"vertical",onRay(hilt,z),.96);
            frame([over]);const glow=depth(glowCentre(front));
            pair(`sabers-${angle}-${side}Glow-${where}`,over,under,[],{between:(glow-depth(hilt))*(glow-depth(blade))<0,expectBetween:where==="between"});
          }
        }
        for(const euler of ["flat","tilted"])for(const dz of [-.15,-.04,0,.04,.15])pair(`gloves-${euler}-${side}-dz${dz}`,placed("boxing",front,euler,{x:-.04,y:1,z:dz}),placed("boxing",back,euler,{x:.04,y:1,z:0}));
        // Hands apart, and side by side at one depth, must keep the merged draws.
        const sign=front===roles[0]?-1:1;
        for(const mode of ["flow","boxing"])for(const [where,x,dz] of [["apart",.8,.2],["sideBySide",mode==="flow"?.3:.45,0]]){
          const euler=mode==="flow"?"vertical":"flat";
          pair(`${mode}-${where}-${side}`,placed(mode,front,euler,{x:sign*x,y:.8,z:dz}),placed(mode,back,euler,{x:-sign*x,y:.8,z:0}),[],{},true);
        }
        // Just outside the split threshold: the only merged rows where a wrong decision could show. Scan for the last split
        // placement, bisect to the merged one after it, then stage 2 mm past the last split placement.
        const decided=(poses)=>{presentation=poses[0].mode==="boxing"?"boxing_collider":"flow";frame(poses);return renderer.equipmentHandsMayInterleave();};
        const justOutside=(name,kind,at)=>{
          let split=NaN;
          for(let i=-60;i<=75;i++)if(decided(at(i/50)))split=i/50;
          let merged=split+.02;
          if(Number.isNaN(split)||decided(at(merged))){pairs.push({name,form:"no-threshold",near:kind,overlap:0,differing:0});return;}
          for(let i=0;i<20;i++){const middle=(split+merged)/2;if(decided(at(middle)))split=middle;else merged=middle;}
          const [first,second]=at(merged+.002);
          pair(name,first,second,[],{near:kind});
          Object.assign(pairs[pairs.length-1],thresholdDistance());
        };
        // Depth: the hands cover each other on screen; the front one moves towards the camera along its view ray.
        for(const [mode,a,b] of /** @type {const} */([["flow","vertical","vertical"],["flow","diagonalA","diagonalB"],["flow","toward30","vertical"],["flow","vertical","toward60"],["boxing","flat","flat"],["boxing","tilted","tilted"],["boxing","toward30","flat"]])){
          const base={x:0,y:mode==="flow"?.7:1,z:0},diagonal=a==="diagonalA";
          const under=placed(mode,back,b,diagonal?{x:.6,y:.5,z:0}:base),start=diagonal?{x:-.6,y:.5,z:0}:base;
          justOutside(`${mode}-depthGap-${a}-${b}-${side}`,"depth",(d)=>[placed(mode,front,a,onRay(start,d)),under]);
        }
        // Screen: the depth ranges overlap; the hands move apart sideways, the front one dz nearer.
        for(const [mode,euler,dz] of /** @type {const} */([["flow","vertical",0],["flow","diagonalA",0],["flow","toward30",.05],["flow","toward60",.05],["boxing","flat",.05],["boxing","tilted",.05],["boxing","toward30",.05]]))
          justOutside(`${mode}-screenGap-${euler}-${side}`,"screen",(x)=>[placed(mode,front,euler,{x:sign*x,y:.8,z:dz}),placed(mode,back,euler,{x:-sign*x,y:.8,z:0})]);
        // One saber across a visible note.
        const targets=[{id:"a",kind:"flow",hand:side,family:"flow",cell:front===roles[0]?5:6,cells:[],lane:null,beatCenterMs:30000,direction:"up"}];
        presentation="flow";
        frame([],targets);
        const notes=[...renderer.assetPools.values()].flat().filter((entity)=>entity.enabled&&renderer.singleDrawNotes.has(entity));
        if(!notes.length){pairs.push({name:`note-${side}`,form:"missing",overlap:0,differing:0});continue;}
        const note=renderer.assetMaterials.get(notes[0])[0].meshInstance.aabb.center.clone();
        for(const [where,dz] of [["behindSaber",.15],["inFrontOfSaber",-.15]])pair(`note-${side}-${where}`,reaching(front,"vertical",onRay(note,note.z+dz),.96),null,targets);
        pair(`note-${side}-hiltBehindBladeInFront`,reaching(front,"toward60",onRay(note,note.z-.3),.18),null,targets);
      }
      return{rows,pairs,swaps,lateLinks};
    },{cases,colors,templates,hands:only.hands});
    assert.deepEqual(errors,[]);
    const {pairs,...single}=result;
    console.log(JSON.stringify({query,...single}));
    for(const row of pairs){
      console.log(`${query}${row.name}: ${row.form} differing=${row.differing} largestChannel=${row.largest} box=${JSON.stringify(row.box)} overlap=${row.overlap}${row.near?` near=${row.near} depthGapMm=${row.depthGapMm} screenGapPx=${row.screenGapPx}`:""}`);
      // Asserted after both runs, so one failing case does not hide the others.
      // Separate hands stay merged and share no pixels; a lone saber (note cases) is always merged.
      const wrong=row.separate?row.form!=="merged"||!query&&row.overlap!==0:!(row.overlap>20)||row.form!=="merged"&&row.form!=="split"||row.name.startsWith("note-")&&row.form!=="merged";
      // Near-threshold rows stay merged, clear on the named half of the rule only.
      const wrongNear=row.form!=="merged"||(row.near==="depth"?!(row.depthGapMm>0&&row.screenGapPx<0&&row.overlap>20):!(row.screenGapPx>0&&row.depthGapMm<=0));
      if(row.differing||(row.near?wrongNear:wrong)||row.expectBetween&&(!row.between||row.form!=="split"))failedPairs.push({name:`${query}${row.name}`,...row});
    }
    assert.equal(result.lateLinks,0,"equipment frames must not link single-draw programs after prewarm");
    for(const row of result.rows){
      assert.ok(!row.missing,`${row.name}: no merged draw was built`);
      assert.ok(row.covered>200,`${row.name}: equipment must cover pixels`);
      assert.equal(row.differing,0,`${query}${row.name}: merged draw differs from the authored parts`);
      assert.ok(row.merged&&row.parts===0,`${row.name}: the merged draw replaces every part`);
      assert.equal(row.total,row.mode==="flow"?5:3);
      if(query)assert.ok(row.partDraws-row.draws>=row.total-1,`${row.name}: ${row.draws} draws against ${row.partDraws}`);
      else assert.equal(row.partDraws-row.draws,row.total-1,`${row.name}: ${row.draws} draws against ${row.partDraws}`);
    }
    for(const swap of result.swaps){
      assert.ok(swap.before.merged,`${swap.role}: merged before the swap`);
      for(const held of [swap.during.saber,swap.during.glove])assert.ok(!held.merged&&held.parts===held.total,`${swap.role}: mid-swap shows the authored parts`);
      assert.ok(swap.after.merged&&swap.after.parts===0,`${swap.role}: merged again after the swap`);
    }
    await page.close();
  }
  assert.deepEqual(failedPairs,[],"two-hand cases: merged and authored parts must match, and each case must overlap as described");
  console.log("Single-draw equipment pixel and draw-count evidence passed.");
}finally{await browser.close();server.close();}
