// @ts-check
// Actual Aqua theme + shared menu runtime + real chart/audio. Local-only review media.
// Build locally with --build-only; run authorized Spark prebuilt with --skip-build.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile,writeFile,cp,access} from 'node:fs/promises';
import {dirname,resolve,extname,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {hostname} from 'node:os';
import {installReactiveAquaMedia} from './reactive-aqua-media.js';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),out=resolve(root,'.tmp/reactive-aqua'),dist=resolve(out,'dist');
const runtime=createRequire(process.env.AEROBEAT_RUNTIME_PACKAGE||resolve(root,'package.json'));
const result={host:hostname(),status:'not-run',checks:[],console:[],videos:[],limitations:['Actual Aqua/theme package harness, not assembled host Settings integration or physical Quest/performance acceptance. Real audio for local review only; do not publish or redistribute.']};
let browser,server;
await mkdir(out,{recursive:true});
try{
 if(!process.argv.includes('--skip-build')){
  const vite=process.env.AEROBEAT_VITE||resolve(root,'../aerobeat-web-assembly/node_modules/vite/dist/node/index.js');
  const {build}=await import(pathToFileURL(vite).href);
  await build({configFile:false,root,base:'/',publicDir:false,resolve:{alias:{
   '@aerobeat/menu':resolve(root,'../aerobeat-web-assembly-menu-integration/src/menu/index.js'),
   '@aerobeat/theme-frutiger-aqua':resolve(root,'../aerobeat-theme-frutiger-aqua/src/index.js'),
   '@aerobeat/web-renderer':resolve(root,'src/index.js'),
   'playcanvas':resolve(root,'node_modules/playcanvas/build/playcanvas.mjs')
  }},build:{outDir:dist,emptyOutDir:true,rollupOptions:{input:resolve(root,'.testbed/demo/reactive-aqua.html')}}});
  await cp(resolve(out,'input'),resolve(dist,'input'),{recursive:true});
  // Aqua uses runtime-relative URLs for its actual panorama/fonts.
  await cp(resolve(root,'../aerobeat-theme-frutiger-aqua/assets'),resolve(dist,'assets'),{recursive:true});
  await cp(resolve(root,'../aerobeat-theme-frutiger-aqua/fonts'),resolve(dist,'fonts'),{recursive:true});
  // Demo prototype art belongs to the shared menu, not to the music sampler.
  await cp(resolve(root,'../aerobeat-web-assembly-menu-integration/design/hand-ui/assets'),resolve(dist,'menu-assets'),{recursive:true});
  result.checks.push('Built actual public renderer sampler, owning Aqua and shared menu; real chart/audio input copied');
 }
 if(process.argv.includes('--build-only')){result.status='build-only';}
 else{
  if(process.env.AEROBEAT_EXPECT_CPUS){
   const group=(await readFile('/proc/self/cgroup','utf8')).trim().split('0::')[1];
   const cg='/sys/fs/cgroup'+group;
   const cpus=(await readFile(cg+'/cpuset.cpus.effective','utf8')).trim(),memory=(await readFile(cg+'/memory.max','utf8')).trim();
   assert.equal(cpus,process.env.AEROBEAT_EXPECT_CPUS);assert.equal(memory,'8589934592');result.containment={group,cpus,memory};
  }
  const iwer=process.env.AEROBEAT_IWER;assert.ok(iwer,'Existing authorized IWER runtime required');await access(iwer);
  const pw=await import(pathToFileURL(process.env.AEROBEAT_PLAYWRIGHT_MODULE||runtime.resolve('playwright')).href);
  server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;if(p==='/favicon.ico'){res.writeHead(204).end();return;}const file=resolve(dist,'.'+decodeURIComponent(p));if(!file.startsWith(dist+sep)){res.writeHead(403).end();return;}const bytes=await readFile(file);res.writeHead(200,{'content-type':({'.html':'text/html','.js':'text/javascript','.json':'application/json','.ogg':'audio/ogg','.egg':'audio/ogg','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.webp':'image/webp'})[extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(bytes);}catch{res.writeHead(404).end();}});
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  browser=await (pw.chromium??pw.default?.chromium).launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox','--autoplay-policy=no-user-gesture-required']});
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
  page.on('pageerror',e=>result.console.push({type:'pageerror',text:e.message}));page.on('console',m=>{if(['error','warning'].includes(m.type()))result.console.push({type:m.type(),text:m.text()});});
  await page.addInitScript({content:(await readFile(iwer,'utf8'))+`;(()=>{const d=new IWER.XRDevice(IWER.metaQuest3);d.installRuntime({forceInstall:true});d.position.set(0,1.65,0);d.stereoEnabled=true;window.__IWER_DEVICE__=d;})();`});
  const url=`http://127.0.0.1:${server.address().port}/.testbed/demo/reactive-aqua.html?audio=/input/song.ogg&timing=/input/timing.json&analysis=/input/analysis.json`;
  await page.goto(url);await page.waitForFunction(()=>window.__reactiveAqua?.ready||window.__reactiveAqua?.error,null,{timeout:60000});
  assert.equal(await page.evaluate(()=>window.__reactiveAqua.error),null,'Actual fixture initialization');
  const metadata=await page.evaluate(()=>window.__reactiveAqua.metadata);result.input=metadata;
  const startSeconds=Number(process.env.AEROBEAT_CLIP_START_SECONDS||96),durationMs=Number(process.env.AEROBEAT_CLIP_DURATION_MS||16000);
  async function clip(mode,enabled){
   const label=`aqua-${mode}-${enabled?'on':'off'}`;
   await page.evaluate(({startSeconds,enabled})=>{const f=window.__reactiveAqua;f.audio.pause();f.enabled=enabled;f.audio.currentTime=startSeconds;f.samples.length=0;},{startSeconds,enabled});
   // Each new clip deliberately seeks; audio remains the authoritative clock.
   await page.evaluate(async()=>{await window.__reactiveAqua.audio.play();});
   await page.waitForFunction(()=>window.__reactiveAqua.audio.currentTime>0&&!window.__reactiveAqua.audio.paused);
   const soundControls=await page.evaluate(()=>window.__reactiveAqua.verifySoundControls());
   assert.deepEqual(soundControls,{mutedSilent:true,zeroVolumeSilent:true,context:'running'});
   await page.evaluate(installReactiveAquaMedia,{fps:15,maxDurationMs:durationMs+4000});
   await page.waitForTimeout(durationMs/4);
   const pop=await page.evaluate(()=>{const f=window.__reactiveAqua,before=f.sound.played;for(let i=0;i<12&&f.sound.played===before;i++)f.popBubble();return{before,...f.sound};});
   assert.ok(pop.played>pop.before,'Actual successful bubble interaction schedules quiet sound');
   await page.waitForTimeout(durationMs/4);await page.evaluate(label=>window.__reactiveAquaMedia.still(label+'-middle'),label);
   await page.waitForTimeout(durationMs/2);
   const media=await page.evaluate(()=>window.__reactiveAquaMedia.stop());assert.equal(media.ok,true,JSON.stringify({...media,base64:undefined,stills:undefined}));assert.equal(media.audioTracks,1);
   const decodedAudio=await page.evaluate(base64=>window.__reactiveAqua.decodeReviewAudio(base64),media.base64);
   assert.ok(decodedAudio.duration>=durationMs/1000*.9&&decodedAudio.rms>.003&&decodedAudio.peak>0&&decodedAudio.peak<=1.01,'Recorded song/pop mix actually decodes to non-silent audio');
   const file=resolve(out,label+'.webm');await writeFile(file,Buffer.from(media.base64,'base64'));delete media.base64;
   for(const s of media.stills){const path=resolve(out,s.label+'.png');await writeFile(path,Buffer.from(s.png.split(',')[1],'base64'));s.path=path;delete s.png;}
   const samples=await page.evaluate(()=>window.__reactiveAqua.samples);await writeFile(resolve(out,label+'-samples.json'),JSON.stringify(samples,null,2));
   assert.ok(samples.length>5,'Actual render samples required');
   const signals=samples.map(s=>s.signal??s.musicSignal??s);
   if(enabled){assert.ok(signals.some(s=>s.beatPulse>0.3),'Actual beat impulse observed');assert.ok(signals.some(s=>s.dropPulse>0||s.sectionChangePulse>0),'Actual precomputed drop/section crossing observed');}
   else{assert.ok(signals.every(s=>s.enabled===false&&s.beatPulse===0&&s.sectionChangePulse===0&&s.dropPulse===0),'OFF must remain flat');}
   const p95=values=>values.sort((a,b)=>a-b)[Math.floor((values.length-1)*.95)];
   const costs={signalP95Ms:p95(samples.map(s=>s.signalMs)),themeUpdateP95Ms:p95(samples.map(s=>s.themeUpdateMs)),maxDrawCalls:Math.max(...samples.map(s=>s.drawCalls))};
   result.videos.push({file,...media,sampleCount:samples.length,decodedAudio,soundControls,pop,costs});await page.evaluate(()=>window.__reactiveAqua.audio.pause());
  }
  await clip('flat',true);await clip('flat',false);
  await page.evaluate(()=>{window.__reactiveAqua.audio.pause();window.__IWER_DEVICE__.quaternion.set(0,-Math.sin(Math.PI/4),0,Math.cos(Math.PI/4));});
  // Use the actual menu's normal gesture entry, not a fake presentation flag.
  const vrButton=page.getByRole('button',{name:'Enter VR',exact:true});await vrButton.click();
  await page.waitForFunction(()=>window.__reactiveAqua.menu.app.xr.active&&window.__reactiveAqua.menu.app.xr.views.list.length===2,null,{timeout:30000});
  result.xr=await page.evaluate(()=>({type:window.__reactiveAqua.menu.app.xr.type,eyes:window.__reactiveAqua.menu.app.xr.views.list.map(v=>({eye:v.eye,viewport:Array.from(v.viewport.data??[v.viewport.x,v.viewport.y,v.viewport.z,v.viewport.w])}))}));
  await clip('vr-stereo',true);await clip('vr-stereo',false);
  await page.evaluate(()=>new Promise(resolve=>window.__reactiveAqua.menu.app.xr.end(resolve)));
  assert.deepEqual(result.console,[],'Strict rendered shader/browser console');
  result.checks.push('Actual decoded song clock drives ON beat/drop and OFF flat signals in flat and real stereo IWER; four audio+video recordings');result.status='pass-local-harness';
 }
}catch(e){result.status='fail';result.error=String(e.stack??e);console.error(e);process.exitCode=1;}
finally{if(browser)await browser.close();if(server)await new Promise(done=>server.close(done));await writeFile(resolve(out,'result.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({...result,videos:result.videos.map(v=>({...v,stills:v.stills?.map(s=>s.path)}))},null,2));}
