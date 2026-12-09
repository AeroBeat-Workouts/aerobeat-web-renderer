// @ts-check
// Browser-side extension of the existing feature-proof postrender capture path.
// Records actual flat canvas or both actual XR eye viewports, with decoded song audio.
export function installReactiveAquaMedia({fps=15,maxDurationMs=35000}={}) {
 const fixture=window.__reactiveAqua, app=fixture?.menu?.app, audio=fixture?.audio;
 if(!app||!audio)throw new Error('Actual Aqua app/audio unavailable');
 if(window.__reactiveAquaMedia&&!window.__reactiveAquaMedia.settled)throw new Error('Recording already active');
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 const mime=['video/webm;codecs=vp8,opus','video/webm'].find(x=>MediaRecorder.isTypeSupported(x));
 if(!ctx||!mime||!canvas.captureStream)throw new Error('Canvas/audio recording unavailable');
 const chunks=[],errors=[],stills=[];let recorder,stream,audioStream,pixels,image,frames=0,last=-Infinity,ended=false,settled=false,timer,resolveResult;
 const resultPromise=new Promise(resolve=>{resolveResult=resolve;});
 const started=performance.now();
 const cleanup=()=>{app.off('postrender',capture);clearTimeout(timer);for(const t of stream?.getTracks()??[])t.stop();};
 const finish=async()=>{
  cleanup();const bytes=new Uint8Array(await new Blob(chunks,{type:mime}).arrayBuffer());
  const parts=[];for(let i=0;i<bytes.length;i+=32768)parts.push(String.fromCharCode(...bytes.subarray(i,i+32768)));
  settled=true;resolveResult({ok:errors.length===0&&frames>0&&bytes.length>0,base64:btoa(parts.join('')),mime,frames,errors,stills,width:canvas.width,height:canvas.height,durationMs:performance.now()-started,audioTracks:audioStream?.getAudioTracks().length??0,source:app.xr.active?'actual XR left+right viewports':'actual flat Aqua canvas'});
 };
 const stop=()=>{if(!ended){ended=true;app.off('postrender',capture);clearTimeout(timer);if(recorder?.state==='recording')recorder.stop();else void finish();}return resultPromise;};
 function capture(){
  if(ended||performance.now()-last<1000/fps)return;last=performance.now();
  try{
   const gl=app.graphicsDevice.gl;
   if(app.xr.active){
    const layer=app.xr.session.renderState.baseLayer,views=['left','right'].map(eye=>app.xr.views.list.find(v=>v.eye===eye));
    if(!layer||views.some(v=>!v))throw new Error('Two actual XR eye views unavailable');
    const w=layer.framebufferWidth,h=layer.framebufferHeight;
    if(!pixels){canvas.width=w;canvas.height=h;pixels=new Uint8Array(w*h*4);image=ctx.createImageData(w,h);}
    const target=gl.READ_FRAMEBUFFER??gl.FRAMEBUFFER,old=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING??gl.FRAMEBUFFER_BINDING);
    const pack=gl.PIXEL_PACK_BUFFER!==undefined?gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING):null;
    const packing=[gl.PACK_ALIGNMENT,...(gl.READ_FRAMEBUFFER!==undefined?[gl.PACK_ROW_LENGTH,gl.PACK_SKIP_PIXELS,gl.PACK_SKIP_ROWS]:[])].map(key=>[key,gl.getParameter(key)]);
    try{gl.bindFramebuffer(target,layer.framebuffer);if(gl.PIXEL_PACK_BUFFER!==undefined)gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);for(const[key]of packing)gl.pixelStorei(key,key===gl.PACK_ALIGNMENT?1:0);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);}finally{for(const[key,value]of packing)gl.pixelStorei(key,value);if(gl.PIXEL_PACK_BUFFER!==undefined)gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pack);gl.bindFramebuffer(target,old);}
    const row=w*4;for(let y=0;y<h;y++)image.data.set(pixels.subarray((h-y-1)*row,(h-y)*row),y*row);ctx.putImageData(image,0,0);
   }else{const source=app.graphicsDevice.canvas;if(!canvas.width||canvas.width!==source.width){canvas.width=source.width;canvas.height=source.height;}ctx.drawImage(source,0,0);}
   if(!recorder){
    stream=canvas.captureStream(fps);audioStream=fixture.audioStream??audio.captureStream();
    if(audioStream.getAudioTracks().length!==1)throw new Error('One decoded song + interaction mix audio track required');
    stream.addTrack(audioStream.getAudioTracks()[0].clone());recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:4000000});
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};recorder.onerror=e=>{errors.push(String(e.error));void stop();};recorder.onstop=()=>{void finish();};recorder.start(1000);
   }
   frames++;
  }catch(e){errors.push(String(e.stack??e));void stop();}
 }
 const api={get settled(){return settled;},stop,still(label){if(!frames)throw new Error('No rendered video frame');const s={label,frame:frames,positionSeconds:audio.currentTime,png:canvas.toDataURL('image/png')};stills.push(s);return s;}};
 window.__reactiveAquaMedia=api;app.on('postrender',capture);timer=setTimeout(()=>{void stop();},maxDurationMs);return{mime,fps,maxDurationMs};
}
