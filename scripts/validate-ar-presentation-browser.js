// Built PUBLIC renderer entry + actual PlayCanvas host + installed IWER runtime.
// Run ONLY on the parent's authorized browser machine. --build-only never launches.
// AEROBEAT_IWER=/existing/iwer/build/iwer.min.js PLAYWRIGHT_EXECUTABLE_PATH=/existing/brave
// node scripts/validate-ar-presentation-browser.js [--build-only] [--skip-build]
// --skip-build serves existing .tmp/ar-browser/dist; no source, Vite or local node_modules needed.
// Optional AEROBEAT_RUNTIME_PACKAGE=/existing/assembly/package.json resolves external Vite/Playwright.
// Or AEROBEAT_VITE=/existing/vite/dist/node/index.js and AEROBEAT_PLAYWRIGHT_MODULE=/existing/playwright/index.mjs.
// AEROBEAT_RENDERER_BUNDLE=/existing/.tmp/ar-library-build/renderer.js tests that built public library.
// Evidence: .tmp/ar-browser/{state}-{left,right}.png and result.json.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {access,cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,extname,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {hostname} from 'node:os';
import {createRequire} from 'node:module';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const out=resolve(root,'.tmp/ar-browser'),dist=resolve(out,'dist');
const result={fixture:'synthetic native renderer-package fixture; NOT composed host/Pro/physical acceptance',host:hostname(),status:'not-run',checks:[],limitations:[],screenshots:[],console:[]};
let browser,server;
await mkdir(out,{recursive:true});
try{
 const runtimeRequire=createRequire(resolve(process.env.AEROBEAT_RUNTIME_PACKAGE||resolve(root,'package.json')));
 if(process.argv.includes('--skip-build')){
  await access(resolve(dist,'.testbed/demo/ar-presentation.html'));await access(resolve(dist,'assets'));
  await access(resolve(dist,'assets/gameplay/0.0.13/track/blue-glass-v1.glb'));
  result.build='prebuilt';result.checks.push('Prebuilt fixture HTML and packaged assets accessible; no build performed');
 }else{
  const viteFile=process.env.AEROBEAT_VITE||(process.env.AEROBEAT_RUNTIME_PACKAGE?runtimeRequire.resolve('vite'):resolve(root,'../aerobeat-web-assembly/node_modules/vite/dist/node/index.js'));
  const rendererEntry=resolve(process.env.AEROBEAT_RENDERER_BUNDLE||resolve(root,'src/index.js'));
  await access(rendererEntry);result.rendererEntry=rendererEntry;result.viteModule=viteFile;
  const {build}=await import(pathToFileURL(viteFile).href);
  await build({configFile:false,root,base:'/',publicDir:false,resolve:{alias:{'@aerobeat/web-renderer':rendererEntry}},build:{outDir:dist,emptyOutDir:true,rollupOptions:{input:resolve(root,'.testbed/demo/ar-presentation.html')}}});
  // Preserve the package-relative GLB URLs used by its actual public loader.
  await cp(resolve(root,'assets'),resolve(dist,'assets'),{recursive:true});
  result.build='built-now';result.checks.push('Vite built public package entry and fixture; actual packaged gameplay assets copied');
 }
 if(process.argv.includes('--build-only')){result.status=result.build==='prebuilt'?'prebuilt-check-only':'build-only';console.log(`AR fixture ${result.build} check PASS; browser NOT launched`);}
 else{
  const playwrightModule=process.env.AEROBEAT_PLAYWRIGHT_MODULE||runtimeRequire.resolve('playwright');
  const playwright=await import(pathToFileURL(playwrightModule).href);
  const chromium=playwright.chromium??playwright.default?.chromium;assert.ok(chromium,'external Playwright module has no chromium export');result.playwrightModule=playwrightModule;
  const iwer=process.env.AEROBEAT_IWER,executablePath=process.env.PLAYWRIGHT_EXECUTABLE_PATH;
  assert.ok(iwer,'AEROBEAT_IWER must point to an existing IWER iwer.min.js');
  assert.ok(executablePath,'PLAYWRIGHT_EXECUTABLE_PATH must point to the authorized remote Brave');
  await access(iwer);await access(executablePath);result.iwer=iwer;result.browserExecutable=executablePath;
  server=createServer(async(req,res)=>{try{
   const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if(pathname==='/favicon.ico'){res.writeHead(204).end();return;}
    const file=resolve(dist,`.${pathname}`);
   if(!file.startsWith(dist+sep)){res.writeHead(403).end();return;}
   const bytes=await readFile(file);res.writeHead(200,{'content-type':({'.html':'text/html','.js':'text/javascript','.glb':'model/gltf-binary','.json':'application/json','.png':'image/png'})[extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(bytes);
  }catch{res.writeHead(404).end();}});
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  browser=await chromium.launch({executablePath,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1000,height:720},deviceScaleFactor:1});
  page.on('pageerror',e=>result.console.push({type:'pageerror',text:e.message}));
  page.on('console',m=>{if(['error','warning'].includes(m.type()))result.console.push({type:m.type(),text:m.text()});});
  const source=await readFile(iwer,'utf8');
  await page.addInitScript({content:`${source}\n;(()=>{if(!globalThis.IWER?.XRDevice)throw new Error('IWER_UMD_exports_missing');const device=new IWER.XRDevice(IWER.metaQuest3);device.installRuntime({forceInstall:true});device.position.set(0,1.6,0);device.stereoEnabled=true;globalThis.__IWER_DEVICE__=device;})();`});
  await page.goto(`http://127.0.0.1:${server.address().port}/.testbed/demo/ar-presentation.html`);
  await page.waitForFunction(()=>globalThis.__AR_FIXTURE__?.state.ready,null,{timeout:60000});
  await page.waitForFunction(()=>globalThis.__AR_FIXTURE__.available('ar')&&globalThis.__AR_FIXTURE__.available('vr'),null,{timeout:15000});
  const run=fn=>page.evaluate(fn);
  async function enter(mode){
   await page.locator(`#${mode}`).click();
   await page.waitForFunction(mode=>{const s=globalThis.__AR_FIXTURE__.state;return s.entered===mode||s.error;},mode,{timeout:30000});
   const state=await run(()=>globalThis.__AR_FIXTURE__.state);assert.equal(state.error,null,JSON.stringify(state));assert.equal(state.entered,mode);
   assert.equal(state.blend,mode==='ar'?'alpha-blend':'opaque','actual session blend mode');
  }
  async function capture(name){
   const data=await run(()=>globalThis.__AR_FIXTURE__.capture());
   assert.deepEqual(data.captures.map(c=>c.eye).sort(),['left','right'],'two actual XR eye views');
   for(const c of data.captures){const path=resolve(out,`${name}-${c.eye}.png`);await writeFile(path,Buffer.from(c.png.split(',')[1],'base64'));delete c.png;result.screenshots.push(path);}
   result[name]=data;return data;
  }
  function perEye(data,check){for(const eye of data.captures)check(eye.probes,eye.eye);}
  function assertMask(data){
   assert.equal(data.layerEnabled,true);
   perEye(data,(p,eye)=>{
    assert.ok(p.inside.rgba[3]>248,`${eye}: theme inside alpha ~1`);
    assert.ok(p.outside.rgba.every(c=>c<4),`${eye}: destination RGBA outside ~0: ${JSON.stringify(p.outside)}`);
    assert.ok(p.feather.rgba[3]>35&&p.feather.rgba[3]<220,`${eye}: partial feather alpha: ${JSON.stringify(p.feather)}`);
    const ratio=p.feather.rgba[3]/p.inside.rgba[3];
    for(let k=0;k<3;k++)assert.ok(Math.abs(p.feather.rgba[k]-p.inside.rgba[k]*ratio)<12,`${eye}: premultiplied RGB also multiplied`);
   });
  }
  await enter('ar');
  await run(()=>{globalThis.__AR_FIXTURE__.native(false);globalThis.__AR_FIXTURE__.setWindow(false);});
  const baseline=await capture('ar-unmasked');
  perEye(baseline,p=>assert.ok(p.outside.rgba[3]>248,'unmasked theme outside alpha=1'));
  await run(()=>globalThis.__AR_FIXTURE__.setWindow(true));
  const masked=await capture('ar-aperture');assertMask(masked);
  assert.notEqual(masked.captures[0].eyePosition[0],masked.captures[1].eyePosition[0],'actual eye separation');
  assert.notDeepEqual(masked.captures[0].probes.inside.xy,masked.captures[1].probes.inside.xy,'each eye independently projects world window');
  result.checks.push('actual alpha AR; each eye inside/outside/feather and premultiplied RGBA');
  await run(()=>globalThis.__AR_FIXTURE__.foreground(true));
  const foreground=await capture('ar-foreground');
  perEye(foreground,(p,eye)=>{for(const key of ['foregroundInside','foregroundOutside']){const c=p[key].rgba;assert.ok(c[0]>200&&c[1]<30&&c[2]>200&&c[3]>248,`${eye}: ${key} survives mask AND closer theme depth: ${JSON.stringify(c)}`);}});
  result.checks.push('synthetic native foreground survives outside aperture and closer theme depth, both eyes');
  const staged=await run(()=>globalThis.__AR_FIXTURE__.native(true));result.nativeStaged=staged;
  assert.notEqual(staged.status.state,'error','public native render did not catch an internal error');
  assert.equal(staged.noteCount,2,'actual native model stages two notes');assert.equal(staged.trackCount,1,'actual native model stages one track');
  const native=await capture('ar-native-track-notes-hud');
  assert.notEqual(native.renderer.state,'error','renderer remains healthy after native frame');
  assert.equal(native.renderer.gameplayAssets.state,'ready','actual packaged GLBs ready');assert.equal(native.renderer.xr.presenting,true);
  for(const eye of native.captures)assert.ok(eye.changedPixels>100,`${eye.eye}: native public frame/HUD changes actual XR framebuffer (${eye.changedPixels})`);
  result.checks.push('actual public renderGameplayFrame/setXrFloor/setXrHud changes both XR eye framebuffers with packaged GLBs ready (not composed-host acceptance)');
  await run(()=>{globalThis.__AR_FIXTURE__.native(false);globalThis.__AR_FIXTURE__.foreground(false);globalThis.__AR_FIXTURE__.heading(12);});
  const shifted=await capture('ar-head-shift');assertMask(shifted);
  assert.notDeepEqual(shifted.captures[0].probes.inside.xy,masked.captures[0].probes.inside.xy,'heading/translation changes projection while aperture stays world anchored');
  await run(()=>globalThis.__AR_FIXTURE__.setWindow(false));
  const disabled=await capture('ar-disabled');assert.equal(disabled.layerEnabled,false);perEye(disabled,p=>assert.ok(p.outside.rgba[3]>248));
  await run(()=>globalThis.__AR_FIXTURE__.setWindow(true));
  // Session.end needs no user activation; the emulator overlay intercepts DOM pointer hits.
   await page.locator('#end').evaluate(button=>button.click());
  await page.waitForFunction(()=>globalThis.__AR_FIXTURE__.state.ends===1);
  assert.equal(await run(()=>globalThis.__AR_FIXTURE__.layerEnabled()),false,'actual XR end disables mask');
  await enter('vr');
  const vr=await capture('vr-after-ar');assert.equal(vr.layerEnabled,false);perEye(vr,p=>assert.ok(p.outside.rgba[3]>248,'VR theme remains unmasked'));
  const rejection=await run(()=>{try{globalThis.__AR_FIXTURE__.setWindow(true);return null;}catch(e){return e.message;}});
  assert.equal(rejection,'ar_aperture_requires_alpha_ar','actual VR session cannot enable AR mask');
  result.checks.push('disable and actual session end disable mask; sequential explicit-gesture VR unchanged; VR mask enable rejected');
  // Session.end needs no user activation; the emulator overlay intercepts DOM pointer hits.
   await page.locator('#end').evaluate(button=>button.click());await page.waitForFunction(()=>globalThis.__AR_FIXTURE__.state.ends===2);
  await run(()=>globalThis.__AR_FIXTURE__.destroy());
  assert.deepEqual(result.console,[],'strict actual shader/program/browser console');
  const asymmetric=masked.captures.some(c=>Math.abs(c.projection[8])>1e-5||Math.abs(c.projection[9])>1e-5);
  if(!asymmetric)result.limitations.push('Installed IWER supplied symmetric eye projections: translated stereo/heading tested, asymmetric projection offsets remain unverified. This is an emulator coverage gap, not a product failure; physical asymmetric-frustum acceptance remains external.');
  result.limitations.push('No physical Quest passthrough/compositor/performance/comfort/input/Pro entitlement or actual composed-host acceptance. Theme and magenta depth probes are synthetic native fixture geometry.');
  result.status=asymmetric?'pass-package-boundary':'partial-symmetric-iwer';
  console.log(JSON.stringify({status:result.status,checks:result.checks,limitations:result.limitations,screenshots:result.screenshots},null,2));
 }
}catch(error){result.status='fail';result.error=String(error.stack||error);console.error(error);process.exitCode=1;}
finally{
 if(browser)await browser.close();if(server)await new Promise(done=>server.close(done));
 await writeFile(resolve(out,'result.json'),JSON.stringify(result,null,2)+'\n');
}
