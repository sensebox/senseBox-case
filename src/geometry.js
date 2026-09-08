import {placedCuts,cutMarkup,validateCutouts} from './cutouts.js';
import {cornerDimensions,transformCornerVertex} from './corner.js';
export const defaults={cutouts:[],width:115,depth:50,height:50,thickness:3,cornerSize:11,cornerClearance:0,overlap:8,chamfer:4,hole:3.2,inset:4.5,kerf:0,gap:5,clearance:0.2,divThickness:3,divHeight:40,nx:1,ny:0,xPositions:null,yPositions:null,lid:true,wallTabs:true,tabHeight:4,tabInset:5};
const f=n=>+n.toFixed(4);
export function tabLevels(p){return [p.tabInset,p.divHeight-p.tabInset-p.tabHeight];}
export function divPositions(p,axis){const inside=cornerDimensions(p).interior;const custom=p[axis+'Positions'];if(Array.isArray(custom))return custom.map(v=>inside+v*(p[axis==='x'?'width':'depth']-2*inside)).sort((a,b)=>a-b);let n=p[axis==='x'?'nx':'ny'];let len=p[axis==='x'?'width':'depth']-2*inside;return Array.from({length:n},(_,i)=>inside+len*(i+1)/(n+1));}
export function panels(p){let {width:w,depth:d,height:h,thickness:t,overlap:o,kerf:k}=p;const cd=cornerDimensions(p),inside=cd.interior;o=cd.setback;let data=[{id:'base',name:'Base',w,h:d,ch:p.chamfer},{id:'lid',name:'Lid',w,h:d,ch:p.chamfer},{id:'front',name:'Front',w:w-2*o,h},{id:'back',name:'Back',w:w-2*o,h},{id:'left',name:'Left',w:d-2*o,h},{id:'right',name:'Right',w:d-2*o,h}].filter(x=>x.id!=='lid'||p.lid);divPositions(p,'x').forEach((v,i)=>data.push({id:'dx'+i,name:`X divider ${i+1}`,w:d-2*inside-p.clearance+(p.wallTabs?2*t:0),h:p.divHeight,axis:'x',at:v}));divPositions(p,'y').forEach((v,i)=>data.push({id:'dy'+i,name:`Y divider ${i+1}`,w:w-2*inside-p.clearance+(p.wallTabs?2*t:0),h:p.divHeight,axis:'y',at:v}));
let y=0;return data.map(q=>{q.x=p.gap;q.y=y+p.gap;y+=q.h+p.gap;let holes=[];if(q.ch!==undefined)for(let x of [cd.screwInset,q.w-cd.screwInset])for(let yy of [cd.screwInset,q.h-cd.screwInset])holes.push({x,y:yy,r:p.hole/2});
q.holes=holes;
// Export and 3D preview share this outline and these cutouts.
q.rects=[];
if(p.wallTabs&&!q.axis){
 const axis=['front','back'].includes(q.id)?'x':['left','right'].includes(q.id)?'y':null;
 if(axis)for(const at of divPositions(p,axis))for(const yy of tabLevels(p))q.rects.push({x:at-o-(p.divThickness+p.clearance)/2,y:h-p.divHeight+yy-p.clearance/2,w:p.divThickness+p.clearance,h:p.tabHeight+p.clearance,r:0,joint:true});
}
let slots=q.axis?divPositions(p,q.axis==='x'?'y':'x').map(v=>v-inside-p.clearance/2+(p.wallTabs?t:0)):[];
let sw=p.divThickness+p.clearance-k,top=-k/2,bot=q.h+k/2,pts=[];
if(q.axis){
 const tab=p.wallTabs?t:0,a=tab-k/2,b=q.w-tab+k/2;
 pts=[[a,top]];
 if(q.axis==='x')for(const v of slots)pts.push([v-sw/2,top],[v-sw/2,q.h/2+p.clearance/2-k/2],[v+sw/2,q.h/2+p.clearance/2-k/2],[v+sw/2,top]);
 pts.push([b,top]);
 if(p.wallTabs)for(const yy of tabLevels(p))pts.push([b,yy-k/2],[q.w+k/2,yy-k/2],[q.w+k/2,yy+p.tabHeight+k/2],[b,yy+p.tabHeight+k/2]);
 pts.push([b,bot]);
 if(q.axis==='y')for(const v of slots.slice().reverse())pts.push([v+sw/2,bot],[v+sw/2,q.h/2-p.clearance/2+k/2],[v-sw/2,q.h/2-p.clearance/2+k/2],[v-sw/2,bot]);
 pts.push([a,bot]);
 if(p.wallTabs)for(const yy of tabLevels(p).slice().reverse())pts.push([a,yy+p.tabHeight+k/2],[-k/2,yy+p.tabHeight+k/2],[-k/2,yy-k/2],[a,yy-k/2]);
}else{let a=-k/2,b=q.w+k/2,c=q.ch||0;pts=[[a+c,top],[b-c,top],[b,top+c],[b,bot-c],[b-c,bot],[a+c,bot],[a,bot-c],[a,top+c]];}
q.outline=pts;
q.path='M'+pts.map(pt=>pt.map(f).join(',')).join('L')+'Z';
q.extra=q.rects.map(r=>`<rect x="${f(r.x+k/2)}" y="${f(r.y+k/2)}" width="${f(r.w-k)}" height="${f(r.h-k)}" rx="${f(Math.max(0,r.r-k/2))}"/>`).join('');
q.customCuts=(p.cutouts||[]).filter(c=>c.panel===q.id).flatMap(c=>placedCuts(c));q.customSVG=cutMarkup((p.cutouts||[]).filter(c=>c.panel===q.id).flatMap(c=>placedCuts(c,k)));
return q;});}
export function panelMarkup(q,p){return `<path d="${q.path}"/>`+q.holes.map(v=>`<circle cx="${f(v.x)}" cy="${f(v.y)}" r="${f(Math.max(.01,v.r-p.kerf/2))}"/>`).join('')+q.extra+(q.customSVG||'');}
export function svg(p,selected){let all=panels(p);if(selected)all=all.filter(q=>q.id===selected).map(q=>({...q,x:p.gap,y:p.gap}));let w=Math.max(...all.map(q=>q.w))+2*p.gap,h=Math.max(...all.map(q=>q.y+q.h))+p.gap;return `<svg xmlns="http://www.w3.org/2000/svg" width="${f(w)}mm" height="${f(h)}mm" viewBox="0 0 ${f(w)} ${f(h)}"><title>Case Lab — millimetres; red cut, blue engrave</title><g id="CUT" fill="none" stroke="#ff0000" stroke-width="0.05">${all.map(q=>`<g id="${q.id}" transform="translate(${q.x} ${q.y})">${panelMarkup(q,p)}</g>`).join('')}</g><g id="ENGRAVE" fill="none" stroke="#0000ff" stroke-width="0.1"></g></svg>`;}
export function validate(p){const cd=cornerDimensions(p);let e=[];if(p.width<=2*cd.footprint+10||p.depth<=2*cd.footprint+10)e.push('Increase width or depth: corners need at least 10 mm between them.');if(p.height<16)e.push('Corner height must be at least 16 mm to preserve its end features.');if(cd.setback>=cd.footprint||cd.setback<cd.interior)e.push('Panel overlap must be at least the panel thickness and less than the corner footprint.');if(p.divHeight>p.height||p.divHeight<5)e.push('Divider height must be between 5 mm and the body height.');if(p.kerf>=Math.min(p.hole,p.divThickness))e.push('Kerf must be smaller than holes and divider thickness.');if(p.chamfer>Math.min(p.width,p.depth)/2)e.push('Chamfer is too large.');for(let axis of ['x','y']){let pos=divPositions(p,axis),length=p[axis==='x'?'width':'depth'];if(pos.some((v,i)=>!Number.isFinite(v)||v-p.divThickness/2<cd.interior||v+p.divThickness/2>length-cd.interior))e.push('A divider is outside the usable interior. Move it away from the wall.');if(pos.some((v,i)=>i>0&&v-pos[i-1]<=p.divThickness+p.clearance+1))e.push('Dividers are too closely spaced. Leave at least 1 mm between joints.');}if(p.wallTabs&&(p.nx+p.ny)>0){
 if(p.tabInset<1||p.tabHeight<1||2*(p.tabInset+p.tabHeight)+p.clearance>=p.divHeight)e.push('Tabs need at least 1 mm end margins and space between them. Reduce tab height or increase divider height.');
 if(p.clearance>=p.thickness)e.push('End clearance must be smaller than the wall thickness for tab engagement.');
 for(const axis of ['x','y'])for(const at of divPositions(p,axis))if(Math.min(at,p[axis==='x'?'width':'depth']-at)<cd.footprint+(p.divThickness+p.clearance)/2+1)e.push('A divider attachment is too close to a printed corner. Use fewer dividers or enlarge the case.');
}
for(const c of p.cutouts||[]){if(!Number.isFinite(c.x)||!Number.isFinite(c.y)||!Number.isFinite(c.rotation))e.push('Cutout positions must be finite numbers.');if(c.width!==undefined&&(c.width+2*c.clearance<=p.kerf||c.height+2*c.clearance<=p.kerf))e.push('Cable outlet dimensions must exceed laser kerf.');}
let ps=panels(p);
for(const q of ps){
 e.push(...validateCutouts(q,p,cd));
 const rects=q.rects||[];
 for(const r of rects.filter(r=>r.joint)){
 if(r.x<1||r.y<1||r.x+r.w>q.w-1||r.y+r.h>q.h-1)e.push(`${q.name}: a wall slot needs at least 1 mm of material to the panel edge.`);
 for(const c of q.holes){let dx=c.x-Math.max(r.x,Math.min(c.x,r.x+r.w)),dy=c.y-Math.max(r.y,Math.min(c.y,r.y+r.h));if(Math.hypot(dx,dy)<c.r+0.5)e.push(`${q.name}: a wall slot overlaps or is too close to a reference hole. Disable reference cutouts or adjust tab placement.`);}
 for(const b of rects.filter(b=>!b.joint))if(r.x<b.x+b.w+.5&&r.x+r.w>b.x-.5&&r.y<b.y+b.h+.5&&r.y+r.h>b.y-.5)e.push(`${q.name}: a wall slot intersects a reference cutout. Disable reference cutouts or adjust tab placement.`);
 }
}
if(ps.some(q=>q.holes.some(c=>c.x-c.r<0||c.y-c.r<0||c.x+c.r>q.w||c.y+c.r>q.h)))e.push('A cutout falls outside a panel. Increase dimensions or disable reference cutouts.');return [...new Set(e)];}
export async function cornerSTL(p){let bytes=await (await fetch('/reference/corner.stl')).arrayBuffer();let view=new DataView(bytes);let count=view.getUint32(80,true);for(let i=0;i<count;i++){let start=84+i*50,vs=[];for(let j=0;j<3;j++){let at=start+12+j*12;let [x,y,z]=transformCornerVertex(p,[view.getFloat32(at,true),view.getFloat32(at+4,true),view.getFloat32(at+8,true)]);vs.push([x,y,z]);[x,y,z].forEach((v,k)=>view.setFloat32(at+k*4,v,true));}let a=vs[1].map((v,k)=>v-vs[0][k]),b=vs[2].map((v,k)=>v-vs[0][k]),n=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],l=Math.hypot(...n);n.forEach((v,k)=>view.setFloat32(start+k*4,v/l,true));}return bytes;}
export function download(data,name,type){let url=URL.createObjectURL(new Blob([data],{type}));let a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
