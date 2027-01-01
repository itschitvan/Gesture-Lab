// Geometry operates in normalized, top-left display coordinates.
const cross = (a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const dist = (a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const finite = p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y);
export function convexQuad(points, minArea=0.00008){
  if(points.length!==4 || !points.every(finite)) return null;
  const sorted=points.map(p=>({x:p.x,y:p.y})).sort((a,b)=>a.x-b.x||a.y-b.y);
  const side=list=>{
    const result=[];
    for (const p of list){
      while(result.length>=2 && cross(result.at(-2),result.at(-1),p)<=1e-8)result.pop();
      result.push(p);
    }
    result.pop(); return result;
  };
  const hull=[...side(sorted),...side([...sorted].reverse())];
  if(hull.length!==4)return null;
  const area=Math.abs(hull.reduce((n,p,i)=>n+p.x*hull[(i+1)%4].y-p.y*hull[(i+1)%4].x,0))/2;
  return area>=minArea?hull:null;
}
export function insideQuad(p,quad){
  if(!quad)return false;
  return quad.every((a,i)=>cross(a,quad[(i+1)%4],p)>=-1e-9);
}
export const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function normalizedPinch(hand){
  if(![0,4,8,9].every(i=>finite(hand[i])))return 0.5;
  const palm=dist(hand[0],hand[9]);
  if(palm<1e-5)return .5;
  return clamp(dist(hand[4],hand[8])/palm,0,1);
}
const permutations=list=>list.length===0?[[]]:list.flatMap((v,i)=>permutations([...list.slice(0,i),...list.slice(i+1)]).map(p=>[v,...p]));
const orders=permutations([0,1,2,3]);
export function geometryFilter(tau=52,maxGap=220){
  let last=null, t=-Infinity;
  return {
    reset(){last=null;t=-Infinity;},
    update(raw,now){
      if(raw?.length!==4 || !raw.every(finite)){this.reset();return null;}
      const dt=now-t;
      if(!last || dt<=0 || dt>=maxGap){last=raw.map(p=>({...p}));}
      else{
        let best=raw,bestCost=Infinity;
        for(const order of orders){
          const candidate=order.map(i=>raw[i]);
          const cost=last.reduce((s,p,i)=>s+dist(p,candidate[i])**2,0);
          if(cost<bestCost){best=candidate;bestCost=cost;}
        }
        if(bestCost>.42)last=best.map(p=>({...p}));
        else{
          const a=1-Math.exp(-dt/tau);
          last=last.map((p,i)=>({x:p.x+(best[i].x-p.x)*a,y:p.y+(best[i].y-p.y)*a}));
        }
      }
      t=now;
      return convexQuad(last);
    }
  };
}
export function demoQuad(center={x:.5,y:.5},halfWidth=.2,halfHeight=.18){
  const x=clamp(center.x,halfWidth,1-halfWidth),
        y=clamp(center.y,halfHeight,1-halfHeight);
  return [{x:x-halfWidth,y:y-halfHeight},{x:x+halfWidth,y:y-halfHeight},{x:x+halfWidth,y:y+halfHeight},{x:x-halfWidth,y:y+halfHeight}];
}
export function coverUV(p,source,view,mirror=true){
  const scale=Math.max(view.width/source.width,view.height/source.height);
  return {
    x:.5+(p.x-.5)*view.width/(source.width*scale)*(mirror?-1:1),
    y:.5+(p.y-.5)*view.height/(source.height*scale)
  };
}
