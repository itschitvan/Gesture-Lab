import assert from "node:assert/strict";
import {test} from "node:test";
import {convexQuad,insideQuad,geometryFilter,normalizedPinch,demoQuad,coverUV} from "../apps/prism/geometry.mjs";

const rect=[{x:.2,y:.2},{x:.8,y:.2},{x:.8,y:.8},{x:.2,y:.8}];
test("arbitrary crossed ordering yields stable convex window",()=>{
  const q=convexQuad([rect[0],rect[2],rect[1],rect[3]]);
  assert.equal(q.length,4);assert(insideQuad({x:.5,y:.5},q));assert(!insideQuad({x:.9,y:.5},q));
});
test("collapsed, repeated, concave and invalid points return neutral",()=>{
  assert.equal(convexQuad(rect.map(p=>({...p,y:.5}))),null);
  assert.equal(convexQuad([rect[0],rect[0],rect[2],rect[3]]),null);
  assert.equal(convexQuad([rect[0],rect[1],rect[2],{x:.5,y:.4}]),null);
  assert.equal(convexQuad([rect[0],rect[1],rect[2],{x:NaN,y:1}]),null);
});
test("quad outside and edges remain precise",()=>{
  const q=convexQuad(rect);
  assert(insideQuad({x:.2,y:.4},q));assert(!insideQuad({x:.199,y:.4},q));
});
test("filter stabilizes permuted identities and resets absent data",()=>{
  const f=geometryFilter();
  assert.deepEqual(f.update(rect,1),convexQuad(rect));assert.deepEqual(f.update([rect[3],rect[2],rect[0],rect[1]],34),convexQuad(rect));
  assert.equal(f.update([],80),null);
  assert.deepEqual(f.update(rect,300),convexQuad(rect));
});
test("filter smooths nearby movement and resets gap",()=>{
  const f=geometryFilter(50,220);f.update(rect,1);
  const moved=rect.map(p=>({x:p.x+.1,y:p.y}));
  const q=f.update(moved,20);assert(q[0].x>.2&&q[0].x<.3);
  assert.deepEqual(f.update(moved,250),convexQuad(moved));
});
test("pinch normalized by palm independent of camera scale",()=>{
  const h=Array.from({length:21},()=>({x:0,y:0}));
  h[9]={x:0,y:1};h[4]={x:.2,y:.1};h[8]={x:.7,y:.1};
  assert(Math.abs(normalizedPinch(h)-.5)<1e-8);
  assert(Math.abs(normalizedPinch(h.map(p=>({x:p.x*3,y:p.y*3})))-normalizedPinch(h))<1e-8);
});
test("pointer demo bounded at edges",()=>{
  const q=demoQuad({x:1,y:0},.21,.18);assert(q.every(p=>p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1));
  assert(insideQuad({x:.79,y:.18},q));
});
test("cover texture mapping mirrors only once and matches centered crop",()=>{
  const source={width:1920,height:1080}, view={width:1000,height:1000};
  const a=coverUV({x:0,y:0},source,view,true),b=coverUV({x:1,y:1},source,view,true);
  assert(Math.abs(a.x-(.5+.28125))<1e-8);assert.equal(a.y,0);assert.equal(b.y,1);assert(Math.abs(a.x+b.x-1)<1e-8);
});
