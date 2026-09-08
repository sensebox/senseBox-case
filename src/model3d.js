import {boardModel} from './electronics.js';
import {cornerDimensions,transformCornerVertex} from './corner.js';
import * as THREE from 'three';
import {panels} from './geometry.js';

// Local panel X is horizontal, local Y is upward (SVG Y is downward).
export function panelShape(q){
 const shape=new THREE.Shape(q.outline.map(([x,y])=>new THREE.Vector2(x,-y)));
 for(const c of q.holes){const hole=new THREE.Path();hole.absarc(c.x,-c.y,c.r,0,Math.PI*2,true);shape.holes.push(hole);}
 for(const r of q.rects){const hole=new THREE.Path(),x=r.x,y=-r.y,w=r.w,h=r.h,rad=Math.min(r.r,w/2,h/2);
 hole.moveTo(x+rad,y);hole.lineTo(x+w-rad,y);hole.quadraticCurveTo(x+w,y,x+w,y-rad);hole.lineTo(x+w,y-h+rad);hole.quadraticCurveTo(x+w,y-h,x+w-rad,y-h);hole.lineTo(x+rad,y-h);hole.quadraticCurveTo(x,y-h,x,y-h+rad);hole.lineTo(x,y-rad);hole.quadraticCurveTo(x,y,x+rad,y);shape.holes.push(hole);
 }
 for(const cut of q.customCuts||[]){const hole=new THREE.Path(cut.points.map(([x,y])=>new THREE.Vector2(x,-y)));hole.closePath();shape.holes.push(hole);}
 return shape;
}
export function panelGeometry(q,p){return new THREE.ExtrudeGeometry(panelShape(q),{depth:q.axis?p.divThickness:p.thickness,bevelEnabled:false,curveSegments:24,steps:1});}
export function disposeModel(group){group.traverse(o=>{o.geometry?.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material?.dispose();});group.clear();}
export function createModel(p,triangles,{explode=false,showLid=false,electronics=null}={}){
 const cd=cornerDimensions(p);const group=new THREE.Group(),e=explode?Math.max(12,p.thickness*3):0;
 const horizontal=[[1,0,0],[0,0,1],[0,1,0]],long=[[1,0,0],[0,1,0],[0,0,-1]],short=[[0,0,-1],[0,1,0],[1,0,0]];
 for(const q of panels({...p,kerf:0})){
  if(q.id==='lid'&&!showLid)continue;
  let basis,origin;
  if(q.id==='base'){basis=horizontal;origin=[0,-p.thickness-e,0];}
  else if(q.id==='lid'){basis=horizontal;origin=[0,p.height+e*2,0];}
  else if(q.id==='front'){basis=long;origin=[cd.setback,p.height,e-cd.wallOffset];}
  else if(q.id==='back'){basis=long;origin=[cd.setback,p.height,-p.depth+cd.interior-e];}
  else if(q.id==='left'){basis=short;origin=[cd.wallOffset-e,p.height,-cd.setback];}
  else if(q.id==='right'){basis=short;origin=[p.width-cd.interior+e,p.height,-cd.setback];}
  else {const start=q.origin;
   if(q.axis==='x'){basis=short;origin=[q.at-p.divThickness/2,p.divHeight+e,-start];}
   else{basis=long;origin=[start,p.divHeight+e*1.5,-q.at+p.divThickness/2];}
  }
  const geometry=panelGeometry(q,p),material=new THREE.MeshStandardMaterial({color:q.axis?0xffdd35:0x62a044,roughness:.7,metalness:0,side:THREE.DoubleSide});
  const object=new THREE.Mesh(geometry,material);object.name=q.name;
  const m=new THREE.Matrix4().makeBasis(...basis.map(v=>new THREE.Vector3(...v)));m.setPosition(...origin);object.applyMatrix4(m);
  object.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry,25),new THREE.LineBasicMaterial({color:q.axis?0x9b8000:0x46752f,transparent:true,opacity:.65})));
  if(electronics)for(const cutout of (p.cutouts||[]).filter(c=>c.panel===q.id&&boardModel(c)&&c.showModel!==false)){
   const model=boardModel(cutout),source=electronics[model.id]||(model.id==='mcu-s2'&&electronics.isBufferGeometry?electronics:null);
   if(!source)continue;
   const board=new THREE.Mesh(source.clone(),new THREE.MeshStandardMaterial({color:0x23766b,roughness:.7,side:THREE.DoubleSide}));
   board.name=model.name;
   const side=['lid','back','right'].includes(q.id)?-1:1;
   board.position.set(cutout.x,-cutout.y,(side>0?(q.axis?p.divThickness:p.thickness):0)+side*(cutout.standoff??3));
   board.rotation.z=-cutout.rotation*Math.PI/180;
   // Rotate about the model's mounting centre, after the cutout orientation.
   for(const axis of ['X','Y','Z'])if(cutout['modelRotation'+axis])board['rotate'+axis](cutout['modelRotation'+axis]*Math.PI/180);
   board.scale.z=side;
   object.add(board);
  }
  group.add(object);
 }
 for(let corner=0;corner<4;corner++){
  const vertices=[];for(const triangle of triangles)for(let [x,y,z] of triangle){[x,y,z]=transformCornerVertex(p,[x,y,z]);vertices.push(corner%2?p.width-x:x,z,-(corner>1?p.depth-y:y));}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.computeVertexNormals();
  const cornerMesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x00b4e4,roughness:.55,side:THREE.DoubleSide}));cornerMesh.name=`Corner ${corner+1}`;group.add(cornerMesh);
 }
 return group;
}
