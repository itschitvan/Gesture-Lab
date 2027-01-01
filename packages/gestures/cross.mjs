// Coordinates are fractions of the playable rectangle. Time is in ms.
export function detector(gap=.012,filter='adaptive'){
 const tracks=new Map(), last=new Map()
 function reset(){tracks.clear();last.clear()}
 function frame(points,t){
  const hits=[], tips=[], seen=new Set()
  for(const p of points){
   seen.add(p.id)
   let s=tracks.get(p.id)
   if(!s || t-s.t>140 || Math.hypot(p.x-s.rx,p.y-s.ry)>.52){
    s={x:p.x,y:p.y,t,side:[],pending:[]}
    tracks.set(p.id,s)
   }
   const dt=Math.max(1,t-s.t), speed=Math.hypot(p.x-s.x,p.y-s.y)/dt
   const a=filter==='raw'?1:1-Math.exp(-dt/(filter==='ema'?42:Math.max(8,65-speed*35000)))
   const x=s.x+a*(p.x-s.x), y=s.y+a*(p.y-s.y)
   for(let i=0;i<8;i++){
    const line=(8-i)/9, side=Math.sign(y-line), prev=s.side[i]
    if(prev && prev*(s.y-line)>=0 && prev*(y-line)<0){
     const u=(line-s.y)/(y-s.y)
     const contact=s.x+(x-s.x)*u
     s.pending[i]=contact>=0&&contact<=1 ? {i,x:contact,t:s.t+dt*u,v:(y-s.y)/dt*1000}:null
    }
    if(Math.abs(y-line)<=gap)continue
    const h=s.pending[i]
    if(prev && side!==prev && h && t-h.t<125 && Math.abs(h.v)>.12)hits.push(h)
    s.side[i]=side
    s.pending[i]=null
   }
   Object.assign(s,{x,y,t,rx:p.x,ry:p.y})
   tips.push({...p,x,y,rx:p.x,ry:p.y})
  }
  for(const id of tracks.keys())if(!seen.has(id))tracks.delete(id)
  return {tips,hits:hits.sort((a,b)=>a.t-b.t).filter(h=>{
   if(h.t-(last.get(h.i)??-Infinity)<64)return false
   last.set(h.i,h.t);return true
  })}
 }
 return {frame,reset}
}
