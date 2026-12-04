// Node regression: real source methods with recorded Canvas/GPU adapters, not browser rendering evidence.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createAeroPlayCanvasRenderer } from '../src/index.js';
import { createTransitionCueTimeline } from '../src/transition-cue-model.js';
import { TransitionSignComponent } from '../src/transition-sign-component.js';
import { saberPath,gloveSource,footPaths,arrowSource,transitionLabels,transitionPalettes } from '../src/transition-sign-art.js';
const reference=readFileSync(process.env.TRANSITION_CUE_V6_REFERENCE??new URL('../../.mixed-direction-plan/.plans/mockups/transition-cue-v6.html',import.meta.url),'utf8');
const expected=vm.runInNewContext(reference.slice(reference.indexOf('const saberPath='),reference.indexOf('const paths='))+';JSON.stringify({saberPath,gloveSource,footPaths,arrowSource})');
assert.equal(JSON.stringify({saberPath,gloveSource,footPaths,arrowSource}),expected);
assert.deepEqual(Object.values(transitionLabels),['FLOW','BOXING','TURN LEFT','TURN RIGHT','SWITCH STANCE']);
assert.deepEqual(transitionPalettes,{aqua:['#39dcff','#ff639c','#101c2c'],winter:['#dcefff','#e9ca86','#10243d'],newyear:['#ffd972','#f79cc9','#251c39']});
const renderer=createAeroPlayCanvasRenderer();assert.deepEqual(renderer.transitionCueTimeline.cues,[]);
const timeline=[{id:'box',kind:'boxing',startMs:1000,endMs:4000}];renderer.setTransitionCueTimeline(timeline);const retained=renderer.transitionCueTimeline;assert.throws(()=>renderer.setTransitionCueTimeline([{...timeline[0],endMs:0}]));assert.equal(renderer.transitionCueTimeline,retained);
let hidden=0,disposed=0;renderer.transitionSign={hide(){hidden++;},dispose(){disposed++;}};
renderer.setTransitionCueTimeline([]);assert.equal(hidden,1);renderer.clear();assert.equal(hidden,2);renderer.detach();assert.equal(disposed,1);assert.equal(renderer.transitionSign,null);renderer.destroy();
// Exercise production update/hide/dispose while recording resource operations.
const oldPath=globalThis.Path2D;globalThis.Path2D=class {constructor(path){this.path=path;}};
try{
 const calls=[],ctx=new Proxy({measureText:()=>({width:4.8})},{get:(target,key)=>key in target?target[key]:(...args)=>calls.push([key,...args])});
 const root={enabled:false,setLocalPosition(...p){this.position=p;},setLocalEulerAngles(...a){this.euler=a;},setLocalScale(...s){this.scale=s;},destroy(){calls.push(['destroy-root']);}};
 const component=Object.assign(Object.create(TransitionSignComponent.prototype),{root,context:ctx,canvas:{},texture:{setSource(){calls.push(['upload']);},destroy(){calls.push(['destroy-texture']);}},material:{destroy(){calls.push(['destroy-material']);}},frameMaterial:{destroy(){calls.push(['destroy-frame-material']);}},mesh:{destroy(){calls.push(['destroy-mesh']);}},theme:'aqua',drawnKey:'',disposed:false});
 const prepared=createTransitionCueTimeline(timeline);
 component.update(prepared,999,undefined,-56);assert.equal(root.enabled,false);
 component.update(prepared,1288,undefined,-56);assert.equal(root.enabled,true);assert.ok(root.position[2]<-56);assert.equal(root.euler[1],0);assert.ok(root.scale[0]>1);assert.equal(component.active.phase,.12);assert.equal(calls.filter(([key])=>key==='upload').length,1);
 component.update(prepared,1288,undefined,-56);assert.equal(calls.filter(([key])=>key==='upload').length,1,'paused clock reuses uploaded ink');
 component.update(prepared,1000,{origin:{x:2,y:3,z:4},yawDegrees:90},-56);assert.equal(root.euler[1],90);assert.ok(Math.abs(root.position[2]-4)<1e-8);assert.ok(root.position[0]<2-56);assert.equal(component.active.phase,0,'seek/restart recomputes from true clock');
 assert.ok(calls.some(([key,text])=>key==='strokeText'&&text==='BOXING'));assert.ok(calls.some(([key,text])=>key==='fillText'&&text==='BOXING'));assert.ok(!calls.some(([key])=>key==='fillRect'||key==='strokeRect'),'no label backing or border');
 component.update(prepared,4000,undefined,-56);assert.equal(root.enabled,false);assert.equal(component.active,null);
 component.dispose();component.dispose();assert.equal(calls.filter(([key])=>key==='destroy-texture').length,1);assert.equal(calls.filter(([key])=>key==='destroy-root').length,1);assert.equal(calls.filter(([key])=>key==='destroy-mesh').length,1);
}finally{if(oldPath===undefined)delete globalThis.Path2D;else globalThis.Path2D=oldPath;}
console.log('PASS native artwork/palette/labels parity; facade atomic configuration/hide/detach; recorded production update absolute-time pause/seek/lane/depth/outline/resource disposal. Source-only, no browser/GPU acceptance.');
