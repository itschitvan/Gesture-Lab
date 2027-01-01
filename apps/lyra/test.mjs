import {detector} from '../../packages/gestures/cross.mjs'
import assert from 'node:assert/strict'
const point=(y,x=.5,id=1)=>({id,x,y})
function replay(ys,filter,gap){
 const d=detector(gap,filter)
 return ys.flatMap((y,i)=>d.frame(y==null?[]:[point(y)],i*33).hits.map(h=>h.i))
}
const l=4/9
const noise=Array.from({length:100},(_,i)=>l+.008*(-1)**i)
assert.deepEqual(replay(noise),[])
assert.deepEqual(replay([.02,.48,.94]),[7,6,5,4,3,2,1,0])
assert.deepEqual(replay([.94,.48,.02]),[0,1,2,3,4,5,6,7])
assert.deepEqual(replay([.41,.48,.48,.48,.41]),[4,4])
assert.deepEqual(replay([.41,null,.48]),[])
const d=detector()
const move=(t,y,x)=>d.frame([point(y,x)],t).hits.length
assert.equal(move(0,.41,-.1)+move(33,.48,-.1),0)
d.reset()
assert.equal(move(66,.41)+move(230,.48),0)
d.reset()
assert.equal(move(240,.41),0)
assert.equal(d.frame([point(.48,.5,2)],270).hits.length,0)
for(const filter of ['raw','ema','adaptive'])for(const gap of [0,.012]){
 console.log({filter,gap,falseTriggers:replay(noise,filter,gap).length,missed:8-replay([.02,.48,.94],filter,gap).length})
}
