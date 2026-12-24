// @ts-check
// Testbed component check: supplied sequence views, not gesture or installed-game evidence.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {extname,resolve} from "node:path";
import {chromium} from "playwright";
import {isExpectedReadPixelsWarning} from "./browser-console-policy.js";

const root=process.cwd(),branding=resolve(root,"../aerobeat-branding/icons/web-gameplay");
const capture=process.env.KNEE_SCREENSHOTS==="1",output=resolve(root,"screenshots");
const server=createServer(async(request,response)=>{
  try{
    const path=new URL(request.url??"/","http://127.0.0.1").pathname;
    const branded=path.startsWith("/branding/"),base=branded?branding:root,file=resolve(base,path.slice(branded?10:1));
    if(!file.startsWith(`${base}/`)){response.writeHead(403).end();return;}
    const types={".html":"text/html",".js":"text/javascript",".json":"application/json",".svg":"image/svg+xml",".glb":"model/gltf-binary"};
    const bytes=await readFile(file);
    response.writeHead(200,{"content-type":types[extname(file)]??"application/octet-stream","cache-control":"no-store"}).end(bytes);
  }catch{response.writeHead(404).end();}
});
const phases={prepareStartMs:400,holdStartMs:2400,descentStartMs:3400,contactMs:4000,recoveryEndMs:4800};
const trails={left:[{x:1,y:2},{x:1,y:0}],right:[{x:2,y:2},{x:2,y:0}]};
const hazards=[
  {id:"bomb",kind:"bomb",family:"bomb",hand:"neutral",cell:6,cells:[],lane:null,beatCenterMs:4000},
  {id:"wall",kind:"obstacle",family:"obstacle",hand:"neutral",cell:null,cells:[0],lane:null,beatCenterMs:4000,intervalStartMs:4000,intervalEndMs:4500,gameplayGeometry:{schema:"aerobeat/obstacle_gameplay_geometry",version:1,coordinateSpace:"aerobeat_top_left_grid",x:0,y:0,width:1,height:1}}
];
function frame(presentation,name,nowMs){
  const ready=name==="ready",single=name==="single",hit=["impact","pop","fall","expired","ghostHit"].includes(name);
  const terminal=["failed","cancelled","miss"].includes(name),ghostNotes=name.startsWith("ghost");
  const paths=single?{left:trails.left}:trails;
  const hands=Object.fromEntries(Object.entries(paths).map(([side,[cuePosition]])=>[side,{
    cuePosition,actualPosition:{x:cuePosition.x,y:ready?2:1.25},actualProgress:ready?0:.375
  }]));
  const view={cuePhase:ready?"hold":hit?"recovery":"descent",active:!terminal&&!hit,
    sequencePhase:ready?"wait":hit?"complete":terminal?(name==="cancelled"?"cancelled":"failed"):"descent",
    expectedProgress:ready?0:.5,contactTimeMs:hit?3950:null,hands};
  const sequence={eventId:"strike",beatCenterMs:4000,normalSpawnMs:400,ghostStartMs:400,phases,
    endpointSide:single||name==="rewind"?"right":"left",trails:paths,view};
  return {presentation,nowMs,timingWindowBeforeMs:200,timingWindowAfterMs:200,ghostNotes,
    targets:ghostNotes?hazards:[],kneeEnabled:true,kneeHandSequences:[sequence]};
}

await new Promise(done=>server.listen(0,"127.0.0.1",done));
const address=server.address();if(!address||typeof address==="string")throw Error("testbed listen failed");
const url=`http://127.0.0.1:${address.port}/.testbed/demo/index.html`;
let browser;
try{
  if(capture)await mkdir(output,{recursive:true});
  browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width:960,height:600},deviceScaleFactor:1}),noise=[],rows=[];
  page.on("pageerror",error=>noise.push(error.message));
  page.on("console",message=>{
    const type=message.type(),text=message.text(),loc=message.location();
    if((type==="warning"||type==="error")&&!isExpectedReadPixelsWarning(type,text,loc.url,loc.lineNumber,loc.columnNumber,url))noise.push(`${type}: ${text}`);
  });
  await page.goto(url,{waitUntil:"networkidle"});
  await page.waitForFunction(()=>globalThis.__AERO_RENDERER_TEST__?.ready===true&&globalThis.__AERO_RENDERER_TEST__.renderers[0].describe().gameplayAssets.state==="ready");
  await page.evaluate(()=>{
    const renderer=globalThis.__AERO_RENDERER_TEST__.renderers[0];
    renderer.resize({widthCssPx:960,heightCssPx:600,devicePixelRatio:1});
    renderer.setBackgroundProjection({kind:"solid",colors:["#080D16"],angleDeg:0});renderer.setEnvironmentVisible(false);
    renderer.setGameplayTheme({noteColors:{left:"#FF0000",right:"#00FF00"},playfieldColor:"#204060"});
  });
  for(const presentation of ["flow","boxing_collider"]){
    async function check(name,nowMs,expected){
      const label=`${presentation}-${name}`;
      const result=await page.evaluate(({input,capture})=>{
        const renderer=globalThis.__AERO_RENDERER_TEST__.renderers[0],canvas=document.querySelector("#primary canvas");
        if(!(canvas instanceof HTMLCanvasElement))throw Error("Missing gameplay canvas");
        const copy=new OffscreenCanvas(canvas.width,canvas.height),ctx=copy.getContext("2d",{willReadFrequently:true});
        const sample=frame=>{
          renderer.renderGameplayFrameWithCursorsAndEquipment(frame,[],null,[],null);
          if(renderer.describe().gameplayAssets.state!=="ready")throw Error("GLBs not ready");
          ctx.drawImage(canvas,0,0);return ctx.getImageData(0,0,copy.width,copy.height).data;
        };
        // Compare the actual framebuffer to the same song time without the tested actors.
        const baseline=sample({...input,kneeHandSequences:[],targets:[]}),pixels=sample(input);
        let changed=0;
        for(let i=0;i<pixels.length;i+=4)if(Math.abs(pixels[i]-baseline[i])+Math.abs(pixels[i+1]-baseline[i+1])+Math.abs(pixels[i+2]-baseline[i+2])>40)changed++;
        const actors=[],hazards=[];
        for(const [id,pool] of renderer.assetPools)for(const entity of pool){
          if(!entity.enabled)continue;
          if(id==="bomb/urchin-v1"||id==="wall/red-glass-v1")hazards.push(id);
          if(!id.startsWith("knee-strike/"))continue;
          const sides=["left","right"].filter(side=>entity.findByName(side)?.enabled);
          if(sides.length!==1)throw Error(`Invalid enabled groups: ${entity.name}`);
          const side=sides[0],group=entity.findByName(side),p=entity.getLocalPosition(),s=entity.getLocalScale();
          const fill=renderer.assetMaterials.get(entity).find(record=>record.name===`mat/${side}/note_fill`).meshInstance.material;
          actors.push({asset:id.split("/")[1].split("-")[0],side,x:p.x,y:p.y,z:p.z,sx:s.x,sy:s.y,tilt:group.getLocalEulerAngles().x,
            rgb:[fill.diffuse.r,fill.diffuse.g,fill.diffuse.b].map(v=>Math.round(v*255)),opacity:fill.opacity,depthTest:fill.depthTest,depthWrite:fill.depthWrite});
        }
        return {actors,hazards,changed,png:capture?canvas.toDataURL("image/png").split(",")[1]:null};
      },{input:frame(presentation,name,nowMs),capture});
      const {actors,hazards,changed,png}=result;
      const counts=["grabber","trail","target"].map(asset=>actors.filter(a=>a.asset===asset).length);
      const screenshot=png?resolve(output,`knee-${label}.png`):null;
      if(screenshot)await writeFile(screenshot,Buffer.from(png,"base64"));
      rows.push({label,nowMs,counts,changed,hazards,screenshot});
      assert.deepEqual(counts,expected,label);assert.equal(actors.length,counts.reduce((a,b)=>a+b,0),label);
      assert.ok(actors.every(a=>a.depthTest),`${label}: normal depth testing`);
      if(name.startsWith("ghost"))assert.deepEqual(hazards.sort(),["bomb/urchin-v1","wall/red-glass-v1"],label);
      if(name!=="expired"&&name!=="cancelled")assert.ok(changed>100,`${label}: only ${changed} changed framebuffer pixels`);
      return (asset,side="left")=>actors.find(a=>a.asset===asset&&a.side===side);
    }
    const ready=await check("ready",3000,[2,1,1]);
    assert.equal(ready("grabber").y,2);assert.equal(ready("grabber","right").z,0);
    const descent=await check("descent",3700,[2,1,1]);
    assert.equal(descent("grabber").y,1.25);assert.deepEqual(descent("grabber").rgb,[255,0,0]);
    assert.ok(descent("target").z<0&&Math.abs(descent("target").tilt-45)<.001);
    // A cancelled strike is removed outright (1f569e8); failed and missed strikes keep passing.
    await check("cancelled",3900,[0,0,0]);
    for(const name of ["failed","miss"]){
      const miss=await check(name,name==="miss"?4100:3900,[2,1,1]);
      assert.deepEqual(miss("grabber").rgb,[255,0,0]);assert.equal(miss("target").sy,descent("target").sy);
    }
    const impact=await check("impact",3950,[2,0,1]),pop=await check("pop",4025,[2,0,1]),fall=await check("fall",4450,[2,0,1]);
    for(const side of ["left","right"]){
      assert.deepEqual(impact("grabber",side).rgb,[128,128,128]);
      assert.ok(pop("grabber",side).sx>impact("grabber",side).sx);
      assert.ok(fall("grabber",side).y<impact("grabber",side).y&&fall("grabber",side).opacity<impact("grabber",side).opacity);
    }
    assert.equal(impact("target").z,0);assert.ok(pop("target").y>0&&pop("target").sy<impact("target").sy);
    assert.ok(Math.abs(impact("target").tilt-45)<.001&&pop("target").tilt<impact("target").tilt,"star faces down at contact; the bonk knocks it back up");
    assert.ok(fall("target").y<0);await check("expired",4550,[0,0,0]);
    await check("ghost",3700,[0,0,0]);await check("ghostHit",4025,[0,0,0]);
    const rewind=await check("rewind",3700,[2,1,1]);
    assert.deepEqual(rewind("grabber","right").rgb,[0,255,0]);assert.ok(rewind("grabber","right").depthWrite);
    assert.equal(rewind("target","right").x,.5);
    const single=await check("single",3700,[1,1,1]);
    assert.equal(single("grabber").x,-.5);assert.equal(single("target","right").x,.5);assert.equal(single("target","right").y,0);
  }
  assert.deepEqual(noise,[],"Unexpected browser warning, error or page exception");
  console.log(JSON.stringify({scope:"renderer component only; supplied contact times",rows,noise}));
}finally{
  await browser?.close();await new Promise(done=>server.close(done));
}
