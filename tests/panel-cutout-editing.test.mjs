import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,panels} from '../src/geometry.js';
import {shapePoints,shapeBounds,generateCustomCutout} from '../src/customCutout.js';
import {placedCuts,assemblyObstacles} from '../src/cutouts.js';
import {cornerDimensions} from '../src/corner.js';
import {panelView,shapesOnPanel,panelCutoutPlacement} from '../src/panelCutoutEditing.js';
import Module from 'manifold-3d';
const wasm=await Module();wasm.setup();
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} != ${b}`);
const shapes=[{id:'rect',kind:'rectangle',x:12,y:8,width:10,height:6,rotation:15},{id:'circle',kind:'circle',x:30,y:18,width:4,height:4,rotation:0}];

test('reopening placed custom shapes preserves their rotated panel coordinates',()=>{
 const source=generateCustomCutout(shapes,wasm);
 for(const rotation of [0,37,90,180,270]){
  const item={...source,id:'placed',panel:'front',x:65,y:24,rotation};
  const editing=shapesOnPanel(item);
  const saved={...generateCustomCutout(editing,wasm),...panelCutoutPlacement(editing),id:item.id,panel:item.panel};
  const before=placedCuts(item).flatMap(c=>c.points),after=placedCuts(saved).flatMap(c=>c.points);
  for(const pt of before)assert.ok(after.some(other=>Math.hypot(pt[0]-other[0],pt[1]-other[1])<1e-5));
  const reopened=shapesOnPanel(saved);
  editing.forEach((shape,i)=>{close(reopened[i].x,shape.x);close(reopened[i].y,shape.y);close(reopened[i].rotation,shape.rotation);});
 }
});
test('new custom drawings save at their drawn position on the panel',()=>{
 const placement=panelCutoutPlacement(shapes);
 const b=shapeBounds(shapes.map(shapePoints));
 close(placement.x,b.x+b.width/2);close(placement.y,b.y+b.height/2);
 const result={...generateCustomCutout(shapes,wasm),...placement};
 const actual=shapeBounds(placedCuts(result).map(c=>c.points));
 close(actual.x,b.x);close(actual.y,b.y);close(actual.width,b.width);close(actual.height,b.height);
});
test('panel view contains the full outline and clearance zones across manufacturing modes',()=>{
 for(const flags of [{},{laserOnly:true},{fullPrint:true},{printedPanels:true},{fullPrint:true,mixedWalls:true}]){
  const p={...defaults,...flags};
  for(const q of panels(p)){
   const view=panelView(q);
   for(const [x,y] of q.outline){assert.ok(x>view.x&&x<view.x+view.width);assert.ok(y>view.y&&y<view.y+view.height);}
   for(const r of assemblyObstacles(q,p,cornerDimensions(p))){assert.ok(r.x-1>=view.x);assert.ok(r.y-1>=view.y);assert.ok(r.x+r.w+1<=view.x+view.width);assert.ok(r.y+r.h+1<=view.y+view.height);}
  }
 }
});
