// Standalone layered-ghost review page for a real headset (Quest Browser).
// Serves the renderer source + fixture GLBs and an auto-playing page that replays
// the recorded XR motion on the dressed/equipped ghost; "Enter VR" starts WebXR.
// Reach it on the headset as http://localhost:PORT (adb reverse + ssh tunnel), a
// secure context. Renderer-owner review only, not the game build.
// Env: AEROBEAT_GHOST_FIXTURES, AEROBEAT_GHOST_BASE, AEROBEAT_GHOST_GARMENTS,
//      AEROBEAT_GHOST_PROPS (comma lists without .glb), PORT (default 5291).
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join,extname,normalize,resolve} from 'node:path';

const root=process.cwd(),fixtures=resolve(process.env.AEROBEAT_GHOST_FIXTURES??join(root,'test/fixtures/ghost-layered'));
const list=v=>(v??'').split(',').map(s=>s.trim()).filter(Boolean);
const cfg={base:process.env.AEROBEAT_GHOST_BASE??'base.glb',garments:list(process.env.AEROBEAT_GHOST_GARMENTS),props:list(process.env.AEROBEAT_GHOST_PROPS)};
const port=Number(process.env.PORT??5291);
const page=async()=>{
  const html=(await readFile(join(root,'.testbed/demo/index.html'),'utf8'))
    .replace('<script type="module" src="./main.js"></script>','')
    .replace(/<main>.*<\/main>/s,`<button id="enter" style="position:fixed;right:12px;top:12px;z-index:2;font:20px sans-serif;padding:12px 20px">Enter VR</button>
<div style="position:fixed;left:12px;top:60px;z-index:2;font:18px sans-serif"><button id="flow">Flow</button> <button id="boxing">Boxing</button></div>
<canvas id="canvas" style="width:100vw;height:100vh;display:block"></canvas><pre id="hud" style="position:fixed;left:8px;top:8px;margin:0;color:#fff;font:13px monospace"></pre>`);
  return html.replace('</body>',`<script type="module">
const cfg=${JSON.stringify(cfg)};
const {createAeroPlayCanvasRenderer}=await import('/src/index.js');
const get=async p=>new Uint8Array(await (await fetch(p)).arrayBuffer());
const rec={flow:await (await fetch('/fixtures/recording-xr-flow.json')).json(),boxing:await (await fetch('/fixtures/recording-xr-boxing.json')).json()};
const r=createAeroPlayCanvasRenderer({contextAttributes:{alpha:true,antialias:true}});
const cv=document.querySelector('#canvas');r.attach(cv);
const fit=()=>r.resize({widthCssPx:innerWidth,heightCssPx:innerHeight,devicePixelRatio:Math.min(devicePixelRatio,2)});fit();addEventListener('resize',fit);
await r.gameplayAssetLoadPromise;
const a=r.ghostActor,t=window.review={r,a,mode:'flow',i:0,frames:0,xr:false,startError:null,fps:[]};
const apply=()=>{const e=rec[t.mode].frames[t.i%rec[t.mode].frames.length];
  if(e.frame)r.setGhostFrame({...e.frame,opacity:1});r.renderGameplayFrame({presentation:t.mode==='flow'?'flow':'boxing_collider',nowMs:e.songMs,targets:[]});
  const d=r.describe().ghost;document.querySelector('#hud').textContent='ghost '+t.mode+' song '+Math.round(e.songMs)+' draws '+d.bodyDrawCalls+'+'+(d.bodyPropDrawCalls??0)+' tris '+d.bodyTriangleCount+' pose '+d.bodyPoseSource+(t.xr?' XR':' flat');t.frames++;};
apply();
t.report=a.setLayeredBody(await get('/fixtures/'+cfg.base),await Promise.all(cfg.garments.map(s=>get('/fixtures/'+s+'.glb'))),await Promise.all(cfg.props.map(s=>get('/fixtures/'+s+'.glb'))));
a.setStyle('textured');t.maps=await a.body.mapsReady;apply();
// 30 fps playback of the recorded clock in both flat and XR.
let last=performance.now(),acc=0;
const step=now=>{acc+=now-last;last=now;while(acc>=1000/30){acc-=1000/30;t.i++;}};
const loop=now=>{if(!t.xr){step(now);apply();}requestAnimationFrame(loop);};requestAnimationFrame(loop);
for(const m of ['flow','boxing'])document.querySelector('#'+m).onclick=()=>{t.mode=m;t.i=0;};
document.querySelector('#enter').onclick=()=>{
  const b=a.bodyInstance.aabb,c=b.center,k=1/.6;
  r.startXrPresentation({rig:{position:{x:c.x+2.6,y:c.y+.4-1.6*k,z:c.z-5.6},yawDegrees:155,scale:k},onFrame:()=>{const now=performance.now();t.fps.push(now);if(t.fps.length>300)t.fps.shift();step(now);apply();}})
    .then(()=>{t.xr=true;},e=>{t.startError=String(e?.message??e);});
};
t.ready=true;
</script></body>`);
};
createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/'){res.writeHead(200,{'content-type':'text/html'}).end(await page());return;}
    if(path==='/favicon.ico'){res.writeHead(204).end();return;}
    const file=path.startsWith('/fixtures/')?normalize(join(fixtures,path.slice(10))):normalize(join(root,path.slice(1)));
    if(!file.startsWith(root+'/')&&!file.startsWith(fixtures+'/')){res.writeHead(403).end();return;}
    res.writeHead(200,{'content-type':({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.glb':'model/gltf-binary'})[extname(file)]??'application/octet-stream'}).end(await readFile(file));
  }catch{res.writeHead(404).end();}
}).listen(port,'127.0.0.1',()=>console.log('ghost review on http://127.0.0.1:'+port));
