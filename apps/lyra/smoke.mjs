// Simulated controls only. No audio, pixels or actual browser.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const html=readFileSync(new URL('LYRA.html',import.meta.url),'utf8')
const script=html.split('<script type=module>')[1].split('</script>')[0]
let tick,osc=0
const listeners={}, dom={}, noop=()=>{}
const ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]||noop})
const select=q=>dom[q]??={value:55,getContext:()=>ctx,click(){return this.onclick()},hasPointerCapture:()=>true,setPointerCapture:noop}
const param=()=>({setTargetAtTime:noop,setValueAtTime:noop,linearRampToValueAtTime:noop,exponentialRampToValueAtTime:noop})
const node=()=>({connect:x=>x,disconnect:noop,gain:param(),frequency:param(),pan:param(),threshold:param(),ratio:param(),start:()=>osc++,stop:noop})
Object.assign(globalThis,{innerWidth:1100,innerHeight:700,devicePixelRatio:1,document:{querySelector:select},addEventListener:(k,f)=>listeners[k]=f,requestAnimationFrame:f=>tick=f,AudioContext:class{currentTime=0;resume=noop;createGain=node;createStereoPanner=node;createDynamicsCompressor=node;createOscillator=node}})
await import('data:text/javascript,'+encodeURIComponent(script))
tick(100)
await select('#demo').click()
tick(120)
const key=key=>listeners.keydown({key,preventDefault:noop})
key('1');assert.equal(osc,5)
key('m');key('2');assert.equal(osc,5)
key('m');select('#pause').click();key('3');assert.equal(osc,5)
select('#pause').click()
let time=100;performance.now=()=>time+=11
for(const y of [70,320,570])select('canvas').onpointermove({clientX:550,clientY:y,pointerId:1})
assert.equal(osc,45)
tick(140);listeners.resize();key('r');select('#exit').click()
await select('#start').click()
assert.match(select('#status').textContent,/Could not start/)
console.log('Simulated controls passed')
