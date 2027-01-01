import "./style.css";
import {openCamera,cameraMessage} from "../../packages/camera/index.ts";
import {project} from "../../packages/gestures/index.ts";
import {scheduleFrames} from "../../packages/vision/frames.ts";
import {geometryFilter,demoQuad,normalizedPinch,clamp} from "./geometry.mjs";
import {createRenderer} from "./renderer.mjs";

const $=q=>document.querySelector(q);
const surface=$("#surface"), video=$("video"), image=$(".image"), overlay=$(".overlay"), ctx=overlay.getContext("2d");
const status=$("#status"), intro=$("#intro"), hud=$("#hud"), frame=$("#frame"), diagnostics=$("#diagnostics"), guide=$("#guide");
const sourceDemo=document.createElement("canvas");
sourceDemo.width=960;sourceDemo.height=640;
const dc=sourceDemo.getContext("2d");
let renderer, controller, detector, mode="idle", runId=0, raf=0, preset=0, strength=.68;
let shape=null, raw=[], lastSeen=-Infinity, lastFrame=-1, uploadedMode="";
let freeze=false, technical=false, hidden=false, demoCenter={x:.57,y:.48}, demoWidth=.21,demoHeight=.18;
let inferenceMs=0, frameMs=0, fps=0, lastFrameTime=0, lastDiag=0, handCount=0, frameCount=0;
const trackerFilter=geometryFilter(50,220);
const say=t=>{if(status.value!==t)status.value=t;};
function initRenderer(){
  try{renderer?.dispose();renderer=createRenderer(image);return true;}
  catch(error){renderer=undefined;say(error?.message||"Unable to start WebGL2.");return false;}
}
function reset(){
  freeze=false;$("#freeze").textContent="Freeze";$("#freeze").setAttribute("aria-pressed","false");
  trackerFilter.reset();shape=null;raw=[];lastSeen=-Infinity;strength=.68;
  demoCenter={x:.57,y:.48};demoWidth=.21;demoHeight=.18;
}
function releaseCamera(){
  runId++;controller?.abort();controller=undefined;detector?.close();detector=undefined;
  video.srcObject=null;
}
function setMode(next){
  mode=next;intro.hidden=next!=="idle";hud.hidden=next==="idle";
  $("#mode").textContent=next==="camera"?"LIVE · LOCAL":"DEMO · SYNTHETIC";
  $("#start").disabled=false;
  setHidden(false);reset();handCount=0;inferenceMs=0;lastFrame=-1;uploadedMode="";
}
function stop(message="Camera off · ready to explore."){
  releaseCamera();setMode("idle");say(message);
}
function setHidden(next){
  hidden=next;frame.hidden=next;$("#show-controls").hidden=!next;
}
function startDemo(){
  releaseCamera();setMode("demo");
  if(!renderer && !initRenderer()){setMode("idle");return;}
  say("Drag the window · scroll or +/− to resize.");
}
async function startCamera(){
  if(!renderer&&!initRenderer())return;
  releaseCamera();reset();
  const id=++runId;
  controller=new AbortController();const signal=controller.signal;
  $("#start").disabled=true;say("Allow camera access to begin…");
  try{
    await openCamera(video,signal,()=>{if(id===runId)stop("Camera disconnected. Try again.");});
    if(signal.aborted||id!==runId)return;
    say("Loading two-hand tracker locally…");
    const {FilesetResolver,HandLandmarker}=await import("@mediapipe/tasks-vision");
    const base=import.meta.env.BASE_URL;
    const vision=await FilesetResolver.forVisionTasks(base+"wasm");
    if(signal.aborted||id!==runId)return;
    const model=await HandLandmarker.createFromOptions(vision,{
      baseOptions:{modelAssetPath:base+"models/hand.task",delegate:"CPU"},
      runningMode:"VIDEO",numHands:2,
      minHandDetectionConfidence:.5,minHandPresenceConfidence:.5,minTrackingConfidence:.5,
    });
    if(signal.aborted||id!==runId){model.close();return;}
    detector=model;setMode("camera");say("Raise both hands · thumbs and index fingers form a window.");
    scheduleFrames(video,signal,time=>{
      try{
        const start=performance.now(),result=model.detectForVideo(video,time);
        inferenceMs=performance.now()-start;
        const hands=result.landmarks||[];
        handCount=hands.length;
        if(freeze)return;
        if(hands.length!==2){
          trackerFilter.reset();shape=null;raw=[];lastSeen=-Infinity;
          say("Show two complete hands to form a window.");return;
        }
        const view={width:image.clientWidth,height:image.clientHeight};
        const source={width:video.videoWidth,height:video.videoHeight};
        if(!view.width||!view.height||!source.width||!source.height)return;
        raw=hands.flatMap(hand=>[4,8].map(i=>{
          const p=project(hand[i],source,view,true);return{x:p.x/view.width,y:p.y/view.height};
        }));
        shape=trackerFilter.update(raw,time);
        strength=clamp((normalizedPinch(hands[0])+normalizedPinch(hands[1]))/2,.12,1);
        lastSeen=time;
        say(shape?"Two hands tracked · move the four corners.":"Spread your fingers to open the window.");
      }catch(e){console.error(e);stop("Hand tracking interrupted. Restart or try the demo.");}
    },24);
  }catch(error){
    if(signal.aborted||id!==runId)return;
    console.error(error);stop(cameraMessage(error)+" You can try the demo without camera access.");
  }
}
function drawDemo(time){
  const w=sourceDemo.width,h=sourceDemo.height;
  const g=dc.createLinearGradient(0,0,w,h);g.addColorStop(0,"#131324");g.addColorStop(.52,"#66616b");g.addColorStop(1,"#1c182d");dc.fillStyle=g;dc.fillRect(0,0,w,h);
  // Original geometric still-life simulation (not camera footage).
  const light=dc.createRadialGradient(w*.64,h*.38,20,w*.64,h*.38,w*.55);
  light.addColorStop(0,"#faeed6");light.addColorStop(.19,"#ccc0ba");light.addColorStop(.55,"#625d78");light.addColorStop(1,"#17182b");
  dc.fillStyle=light;dc.fillRect(w*.34,0,w*.66,h);
  const p=time*.00045;
  for(let i=0;i<23;i++){
    dc.strokeStyle=i%5===0?"#dce3e79e":"#c0b2d842";dc.lineWidth=i%5===0?2:1;dc.beginPath();
    for(let x=0;x<=w;x+=8){const t=x/w;const y=h*(.16+i*.028)+Math.sin(t*6.7+p+i*.1)*52+Math.cos(t*3.8-p)*28;if(x===0)dc.moveTo(x,y);else dc.lineTo(x,y);}
    dc.stroke();
  }
  const x=w*.65,y=h*.47;dc.save();dc.translate(x,y);dc.rotate(Math.sin(p*.8)*.14);
  const sphere=dc.createRadialGradient(-22,-45,7,0,0,120);
  sphere.addColorStop(0,"#fffdf0");sphere.addColorStop(.36,"#cdbbb4");sphere.addColorStop(1,"#332946");
  dc.fillStyle=sphere;dc.beginPath();dc.arc(0,0,111,0,Math.PI*2);dc.fill();
  dc.strokeStyle="#f5e4c988";dc.lineWidth=1;dc.beginPath();dc.ellipse(0,0,155,48,-.3,0,Math.PI*2);dc.stroke();
  dc.restore();
  dc.fillStyle="#e5d7f1b8";dc.font="13px monospace";dc.fillText("STUDY 003 / SYNTHETIC ARTWORK",w*.43,h*.9);
}
function drawOverlay(points,quad){
  const dpr=Math.min(window.devicePixelRatio||1,1.75), w=overlay.clientWidth,h=overlay.clientHeight;
  const bw=Math.max(1,Math.round(w*dpr)),bh=Math.max(1,Math.round(h*dpr));
  if(overlay.width!==bw||overlay.height!==bh){overlay.width=bw;overlay.height=bh;}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  if(mode==="idle"||!w||!h)return;
  if(quad){
    ctx.lineWidth=technical?1.5:.8;ctx.strokeStyle=technical?"#9de7ff":"#f6e9ffbb";ctx.beginPath();
    quad.forEach((p,i)=>i?ctx.lineTo(p.x*w,p.y*h):ctx.moveTo(p.x*w,p.y*h));ctx.closePath();ctx.stroke();
    quad.forEach((p,i)=>{
      const x=p.x*w,y=p.y*h;ctx.beginPath();ctx.arc(x,y,technical?5:3,0,Math.PI*2);
      ctx.fillStyle=i%2?"#ecabff":"#b4dfff";ctx.fill();
      if(technical){
        ctx.font="11px monospace";ctx.fillStyle="#ccf5ff";
        ctx.fillText((i+1)+" "+p.x.toFixed(2)+", "+p.y.toFixed(2),x+8,y-8);
      }
    });
  }
  if(technical){
    ctx.fillStyle="#ffd997bb";
    for(const p of points){ctx.beginPath();ctx.arc(p.x*w,p.y*h,2,0,Math.PI*2);ctx.fill();}
  }
}
function loop(time){
  const start=performance.now();
  const dt=time-lastFrameTime;lastFrameTime=time;
  if(dt>0&&dt<500)fps=fps?fps*.92+(1000/dt)*.08:1000/dt;
  let source=sourceDemo,size={width:sourceDemo.width,height:sourceDemo.height},fresh=false;
  if(mode==="camera"&&video.readyState>=2&&video.videoWidth){
    source=video;size={width:video.videoWidth,height:video.videoHeight};
    fresh=video.currentTime!==lastFrame;lastFrame=video.currentTime;
    if(!freeze&&time-lastSeen>260){shape=null;raw=[];}
  }else{
    if(frameCount++%2===0||uploadedMode!==mode){drawDemo(time);fresh=true;}
    if(mode==="demo"&&!freeze){shape=demoQuad(demoCenter,demoWidth,demoHeight);raw=[];}
  }
  if(uploadedMode!==mode){fresh=true;uploadedMode=mode;}
  try{
    renderer?.render(source,size,mode==="idle"?null:shape,{fresh,preset,mirror:mode==="camera",strength,time});
  }catch(e){console.error(e);renderer?.dispose();renderer=undefined;stop("Rendering interrupted. Reload or enable WebGL2 to retry.");}
  drawOverlay(raw,shape);
  frameMs=performance.now()-start;
  if(technical&&time-lastDiag>300){
    lastDiag=time;
    diagnostics.textContent=[
      "PRISM / TECHNICAL",
      "mode: "+mode+" · "+(freeze?"frozen geometry":"live geometry"),
      "render: "+fps.toFixed(1)+" fps (measured)",
      "frame CPU: "+frameMs.toFixed(1)+" ms",
      "inference: "+(mode==="camera"?inferenceMs.toFixed(1)+" ms":"not running"),
      "hands: "+(mode==="camera"?handCount:"—")+" · window: "+(shape?"valid":"neutral"),
      "resolution: "+image.width+" × "+image.height,
      "strength: "+strength.toFixed(2),
    ].join("\n");
  }
  raf=requestAnimationFrame(loop);
}
function selectPreset(n){
  preset=(n+3)%3;
  for(const b of document.querySelectorAll("[data-preset]"))b.setAttribute("aria-pressed",String(+b.dataset.preset===preset));
}
function toggleFreeze(){
  if(mode==="idle")return;freeze=!freeze;
  $("#freeze").textContent=freeze?"Resume":"Freeze";
  $("#freeze").setAttribute("aria-pressed",String(freeze));
  if(!freeze){trackerFilter.reset();lastSeen=-Infinity;shape=null;raw=[];}
}
function toggleTechnical(){
  technical=!technical;diagnostics.hidden=!technical;$("#technical").setAttribute("aria-pressed",String(technical));
}
async function full(){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{say("Fullscreen is unavailable in this browser.");}}
function resizeDemo(delta){
  if(mode!=="demo"||freeze)return;
  demoWidth=clamp(demoWidth+delta,.045,.47);demoHeight=clamp(demoHeight+delta*.85,.04,.47);
  strength=clamp(demoWidth*2.6,.12,1);
}
let dragging=false;
function pointer(e){
  if(mode!=="demo"||freeze)return;
  const r=surface.getBoundingClientRect();demoCenter={x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};
}
surface.addEventListener("pointerdown",e=>{if(mode!=="demo")return;dragging=true;surface.setPointerCapture(e.pointerId);pointer(e);});
surface.addEventListener("pointermove",e=>{if(dragging)pointer(e);});
for(const event of ["pointerup","pointercancel","lostpointercapture"])surface.addEventListener(event,()=>{dragging=false;});
surface.addEventListener("wheel",e=>{if(mode==="demo"){e.preventDefault();resizeDemo(e.deltaY>0?-.012:.012);}},{passive:false});
$("#start").onclick=startCamera;$("#demo").onclick=startDemo;$("#stop").onclick=()=>stop();
$("#freeze").onclick=toggleFreeze;$("#technical").onclick=toggleTechnical;$("#fullscreen").onclick=full;
$("#show-controls").onclick=()=>setHidden(false);
$("#help").onclick=()=>guide.showModal();$("#close-guide").onclick=()=>guide.close();
for(const b of document.querySelectorAll("[data-preset]"))b.onclick=()=>selectPreset(+b.dataset.preset);
document.addEventListener("keydown",e=>{
  if(guide.open)return;if(e.ctrlKey||e.metaKey||e.altKey)return;
  const key=e.key.toLowerCase();
  if(["1","2","3","arrowleft","arrowright"," ","+","=","-","f","h","d","r","escape"].includes(key)){
    if(e.target instanceof HTMLButtonElement&&key===" ")return;
    e.preventDefault();if(e.repeat&&key!=="+"&&key!=="="&&key!=="-")return;
    if("123".includes(key)&&key.length===1)selectPreset(+key-1);
    else if(key==="arrowleft")selectPreset(preset-1);
    else if(key==="arrowright")selectPreset(preset+1);
    else if(key===" ")toggleFreeze();else if(key==="r")reset();
    else if(key==="h")setHidden(!hidden);else if(key==="d")toggleTechnical();
    else if(key==="f")void full();else if(key==="escape"){if(hidden)setHidden(false);else if(mode!=="idle"||controller)stop();}
    else if(key==="-"||key==="+"||key==="=")resizeDemo(key==="-"?-.02:.02);
  }
});
image.addEventListener("webglcontextlost",e=>{e.preventDefault();stop("WebGL context lost. Waiting for graphics recovery…");renderer=undefined;});
image.addEventListener("webglcontextrestored",()=>{if(initRenderer())say("Graphics recovered. Restart the demo or camera.");});
function shutdown(){releaseCamera();cancelAnimationFrame(raf);renderer?.dispose();renderer=undefined;}
document.addEventListener("visibilitychange",()=>{if(document.hidden&&(controller||mode==="camera"))stop("Camera stopped while the page was hidden.");});
window.addEventListener("pagehide",shutdown);
if(import.meta.hot)import.meta.hot.dispose(shutdown);
if(initRenderer())say("Ready to explore.");
raf=requestAnimationFrame(loop);
