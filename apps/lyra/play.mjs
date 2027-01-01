const $=q=>document.querySelector(q), canvas=$('canvas'), c=canvas.getContext('2d'), video=$('video'), diag=$('pre')
const engine=detector(), notes=['C4','D4','E4','G4','A4','C5','D5','E5']
let ac,master,compress,voices=[],muted=false,active='',paused=false,model,session=0, tips=[],waves=[],wrists=[],W,H,X,Y,A,B
function resize(){
 W=innerWidth;H=innerHeight
 const r=Math.min(devicePixelRatio,2)
 canvas.width=W*r;canvas.height=H*r;c.scale(r,r)
 X=W*.115;A=W-2*X;Y=H*.08;B=H*(W<680?.68:.78)
 clearMotion()
}
function clearMotion(){engine.reset();tips=[];wrists=[];waves=[]}
resize();addEventListener('resize',resize)
function volume(){
 if(ac)master.gain.setTargetAtTime(muted?0:$('input').value/100,ac.currentTime,.009)
 $('#mute').textContent=muted?'Unmute':'Mute'
}
$('input').oninput=volume
function initAudio(){
 if(!ac){
  ac=new AudioContext({latencyHint:'interactive'})
  master=ac.createGain();compress=ac.createDynamicsCompressor()
  compress.threshold.value=-14;compress.ratio.value=8
  compress.connect(master).connect(ac.destination);volume()
 }
 return ac.resume()
}
function stopVoice(v){
 v.g.gain.setTargetAtTime(0,ac.currentTime,.005)
 v.osc.forEach(o=>o.stop(ac.currentTime+.035))
}
function reset(){clearMotion();voices.forEach(stopVoice);voices=[]}
function pluck({i,x=.5,v=2},delay=0){
 if(!active||paused||$('dialog').open)return
 const power=Math.min(1,.23+Math.abs(v)*.21)
 waves.push({i,x,v:power*Math.sign(v),t:performance.now()+delay})
 if(muted)return
 if(voices.length>=16)stopVoice(voices.shift())
 const t=ac.currentTime+delay/1000,g=ac.createGain(),pan=ac.createStereoPanner()
 pan.pan.value=(x-.5)*.85;g.connect(pan).connect(compress)
 const voice={g,osc:[]};voices.push(voice)
 const f=261.6256*2**([0,2,4,7,9,12,14,16][i]/12)
 ;[1,.39,.18,.09,.04].forEach((amp,k)=>{
  const o=ac.createOscillator(),e=ac.createGain()
  o.frequency.value=f*(k+1)*(1+k*k*.00022)
  e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(.19*amp*power*(k?power:1),t+.004)
  e.gain.exponentialRampToValueAtTime(.00001,t+3.1/(1+k*.86))
  o.connect(e).connect(g);o.start(t);o.stop(t+3.15);voice.osc.push(o)
  if(!k)o.onended=()=>{g.disconnect();pan.disconnect();voices=voices.filter(a=>a!==voice)}
 })
}
let infer=0,gesture=0,lastVideo=-1,lastScan=0
function processPoints(points,t){
 const start=performance.now(), result=engine.frame(points,t)
 tips=result.tips
 for(const h of result.hits)pluck(h,Math.min(32,h.t-result.hits[0].t))
 gesture=performance.now()-start
}
function scan(t){
 if(video.readyState<2||video.currentTime===lastVideo||t-lastScan<32)return
 lastScan=t;lastVideo=video.currentTime
 const start=performance.now(),hands=model.detectForVideo(video,start).landmarks
 infer=performance.now()-start
 const scale=Math.max(W/video.videoWidth,H/video.videoHeight)
 const point=p=>({x:.5+(.5-p.x)*video.videoWidth*scale/A,y:(H/2-Y+(p.y-.5)*video.videoHeight*scale)/B})
 const now=hands.map(h=>point(h[0])),dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)
 if(now.length!==wrists.length)engine.reset()
 else if(now.length===2){
  const cost=j=>dist(now[j],wrists[0])+dist(now[1-j],wrists[1])
  if(Math.abs(cost(0)-cost(1))<.08)engine.reset()
  if(cost(1)<cost(0)){now.reverse();hands.reverse()}
 }
 if(now.some((p,j)=>wrists[j]&&dist(p,wrists[j])>.2))engine.reset()
 wrists=now
 processPoints(hands.flatMap((h,j)=>[4,8,12,16,20].map(k=>({...point(h[k]),id:j*21+k}))),t)
}
const status=$('#status')
function release(){video.srcObject?.getTracks().forEach(track=>track.stop());video.srcObject=null}
function exit(message='Camera frames stay on your device.'){
 session++;active='';reset();release();model?.close();model=null
 $('nav').hidden=true;$('main').hidden=$('footer').hidden=$('header').hidden=false
 $('#mode').textContent='Experiment  01 / 03';status.textContent=message
 diag.hidden=true;$('#start').disabled=false
}
async function start(camera){
 const id=++session
 try{
  await initAudio()
  if(id!==session)return
  release()
  if(camera){
   $('#start').disabled=true
   status.textContent='Allow camera access or choose the demo.'
   const stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:960}},audio:false})
   if(id!==session){stream.getTracks().forEach(t=>t.stop());return}
   video.srcObject=stream
   stream.getVideoTracks()[0].onended=()=>{if(id===session)exit('Camera disconnected. Try again.')}
   await video.play()
   if(id!==session)return
   status.textContent='Loading hand tracking… You can still switch to demo.'
   const base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14'
   const {FilesetResolver,HandLandmarker}=await import(base+'/vision_bundle.mjs')
   const vision=await FilesetResolver.forVisionTasks(base+'/wasm')
   const tracker=await HandLandmarker.createFromOptions(vision,{runningMode:'VIDEO',numHands:2,baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'}})
   if(id!==session){tracker.close();return}
   model=tracker
  }
  active=camera?'Camera':'Demo';paused=false;$('#pause').textContent='Pause'
  $('#mode').textContent=camera?'LYRA / Move up or down':'LYRA / Drag or play 1–8'
  $('main').hidden=$('footer').hidden=true;$('nav').hidden=false;$('#start').disabled=false
  clearMotion()
 }catch(e){if(id===session)exit(e.name==='NotAllowedError'?'Camera blocked. Allow access in site settings or try demo.':'Could not start. Check camera, HTTPS and internet access, or try demo. '+e.name)}
}
$('#start').onclick=()=>start(true);$('#demo').onclick=()=>start(false)
$('#exit').onclick=()=>exit()
$('#reset').onclick=reset
$('#mute').onclick=()=>{muted=!muted;volume()}
$('#pause').onclick=()=>{paused=!paused;reset();$('#pause').textContent=paused?'Resume':'Pause'}
$('#full').onclick=async()=>{try{await(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen())}catch{$('#full').textContent='Use F11'}}
$('#help').onclick=()=>{reset();$('dialog').showModal()}
$('dialog button').onclick=()=>$('dialog').close()
addEventListener('keydown',e=>{
 if(!active||e.repeat||$('dialog').open)return
 const k=e.key.toLowerCase()
 if(k===' '&&e.target.matches('button:focus-visible')&&e.target!==$('#pause'))return
 const action={' ':'pause',m:'mute',r:'reset',f:'full'}[k]
 if(action){e.preventDefault();$('#'+action).click()}
 if(k==='h'||k==='escape')$('header').hidden=$('nav').hidden=k==='h'&&!$('nav').hidden
 if(k==='d')diag.hidden=!diag.hidden
 if(/^[1-8]$/.test(k))pluck({i:+k-1})
})
canvas.onpointerdown=e=>{
 if(active!=='Demo'||paused)return
 canvas.setPointerCapture(e.pointerId);engine.reset();canvas.onpointermove(e)
}
canvas.onpointermove=e=>{
 if(active==='Demo'&&!paused&&canvas.hasPointerCapture(e.pointerId))
 processPoints([{x:(e.clientX-X)/A,y:(e.clientY-Y)/B,id:e.pointerId}],performance.now())
}
canvas.onlostpointercapture=()=>{if(active==='Demo'){tips=[];engine.reset()}}
video.onresize=clearMotion
addEventListener('pagehide',()=>exit())
document.onvisibilitychange=()=>{if(document.hidden)exit()}
function dot(x,y,r,color){
 c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
}
function intro(t){
 const mobile=W<680
 c.save()
 if(mobile){c.translate(-.32*W,0);c.scale(1,.5)}
 c.globalCompositeOperation='lighter'
 const gradient=c.createLinearGradient(.44*W,0,W,0)
 gradient.addColorStop(0,'#45558600');gradient.addColorStop(.33,'#79dafa');gradient.addColorStop(.67,'#a491fb');gradient.addColorStop(1,'#ffbc8a')
 c.strokeStyle=gradient
 for(let j=0;j<120;j++){
  const u=j/120
  c.globalAlpha=j%15===0?.94:.17
  c.lineWidth=j%15===0?1.25:.65;c.beginPath()
  for(let k=0;k<=180;k++){
   const x=k/180,y=.48+.35*Math.sin(5*x+u*2.8+t*.00033)*Math.sin(3.14*x)+.14*(u-.5)
   const px=W*(.42+.69*x),py=y*H
   c.lineTo(px,py)
   if(j%15===0&&k===55+j/3){c.stroke();dot(px,py,2.5,'#e4eeff');c.beginPath();c.moveTo(px,py)}
  }
  c.stroke()
 }
 c.restore()
}
function draw(t){
 waves=waves.filter(w=>t-w.t<1400)
 c.font='12px monospace'
 notes.forEach((note,i)=>{
  const y=Y+B*(8-i)/9, list=waves.filter(w=>w.i===i&&w.t<=t)
  const color=['#ffd5ad','#e7c6ff','#cebaff','#b3baff','#accfff','#b4e5ff','#a8f2f9','#f3fbff'][i]
  c.strokeStyle=color;c.shadowColor=color;c.shadowBlur=list.length?14:4;c.lineWidth=list.length?1.8:1
  c.beginPath()
  for(let j=0;j<=120;j++){
   const u=j/120
   let d=0
   for(const w of list){
    const a=(t-w.t)/1000
    for(let n=1;n<=7;n++)d+=.05*B*w.v*Math.sin(Math.PI*n*u)*Math.sin(Math.PI*n*w.x)*Math.cos(52*n*a)*Math.exp(-(4+n)*a)/(n*n)
   }
   c.lineTo(X+A*u,y+Math.max(-.05*B,Math.min(.05*B,d)))
  }
  c.stroke();dot(X,y,2.7,color);dot(X+A,y,2.7,color);c.shadowBlur=0
  c.fillText(note,X-29,y+4);c.fillText(i+1,X+A+13,y+4)
  for(const w of list)if(t-w.t<300){c.globalAlpha=1-(t-w.t)/300;dot(X+A*w.x,y,3+(t-w.t)*.035,color);c.globalAlpha=1}
 })
 for(const p of tips){
  dot(X+p.x*A,Y+p.y*B,10,'#b7e7ff33');dot(X+p.x*A,Y+p.y*B,3,'white')
  if(!diag.hidden)dot(X+p.rx*A,Y+p.ry*B,2,'orange')
 }
}
let frames=0,last=0
function render(t){
 requestAnimationFrame(render)
 c.clearRect(0,0,W,H)
 if(!active){intro(t);return}
 if(model&&!paused&&!$('dialog').open)try{scan(t)}catch{exit('Tracking interrupted. Restart or try demo.');return}
 draw(t)
 if(paused){c.fillStyle='#060919aa';c.fillRect(0,0,W,H);c.fillStyle='white';c.fillText('PAUSED  /  Space to resume',W/2-90,H/2)}
 frames++
 if(t-last>=1000){
  diag.textContent=Math.round(1000*frames/(t-last))+' fps   inference '+infer.toFixed(1)+' ms   gestures '+gesture.toFixed(2)+' ms   voices '+voices.length
  frames=0;last=t
 }
}
requestAnimationFrame(render)
