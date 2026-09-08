import {cornerDimensions} from './corner';
import React,{useRef} from 'react';
import {divPositions} from './geometry';
export default function DividerLayout({p,setP}){
 const svg=useRef(null),drag=useRef(null);
 const inside=cornerDimensions(p).interior;
 const size=axis=>p[axis==='x'?'width':'depth']-2*inside;
 const values=axis=>divPositions(p,axis).map(v=>(v-inside)/size(axis));
 function put(axis,list){setP(s=>({...s,[axis+'Positions']:list,[axis==='x'?'nx':'ny']:list.length}));}
 function move(axis,index,mm){let list=values(axis),v=mm/size(axis);list[index]=Math.min((list[index+1]??1)-.001,Math.max((list[index-1]??0)+.001,v));put(axis,list);}
 function add(axis){let list=values(axis),edges=[0,...list,1],i=0;for(let j=1;j<edges.length-1;j++)if(edges[j+1]-edges[j]>edges[i+1]-edges[i])i=j;list.push((edges[i]+edges[i+1])/2);put(axis,list.sort((a,b)=>a-b));}
 function pointer(e){if(!drag.current)return;let pt=svg.current.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;pt=pt.matrixTransform(svg.current.getScreenCTM().inverse());const{axis,index}=drag.current;move(axis,index,(axis==='x'?pt.x:pt.y)-inside);}
 const xs=divPositions(p,'x'),ys=divPositions(p,'y');
 return <div className="divider-editor"><p className="hint">Drag a divider in the top view, or enter its centre distance from the inside left / front wall. Positions scale proportionally when you resize the case.</p><svg ref={svg} className="divider-plan" viewBox={`-4 -4 ${p.width+8} ${p.depth+8}`} aria-label="Top view of custom divider positions" onPointerMove={pointer} onPointerUp={()=>drag.current=null} onPointerCancel={()=>drag.current=null}>
 <rect width={p.width} height={p.depth} fill="#62a044" stroke="#46752f" strokeWidth=".5"/><rect x={inside} y={inside} width={size('x')} height={size('y')} fill="#ffffff"/>
 {['x','y'].flatMap(axis=>divPositions(p,axis).map((v,i)=><g key={axis+i} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current={axis,index:i};}} style={{cursor:axis==='x'?'ew-resize':'ns-resize'}}><line x1={axis==='x'?v:inside} x2={axis==='x'?v:p.width-inside} y1={axis==='y'?v:inside} y2={axis==='y'?v:p.depth-inside} stroke="#c29e00" strokeWidth={p.divThickness}/><line x1={axis==='x'?v:inside} x2={axis==='x'?v:p.width-inside} y1={axis==='y'?v:inside} y2={axis==='y'?v:p.depth-inside} stroke="transparent" strokeWidth={Math.max(p.divThickness,6)}/></g>))}
 </svg><div className="plan-axis">LEFT → WIDTH · FRONT ↓ DEPTH</div>
 {['x','y'].map(axis=><section className="divider-axis" key={axis}><div className="divider-axis-title"><strong>{axis==='x'?'Across width':'Across depth'}</strong><button type="button" disabled={values(axis).length>=12} onClick={()=>add(axis)}>+ Add</button></div>{values(axis).length===0&&<p className="hint">No dividers in this direction.</p>}{values(axis).map((v,i)=><div className="divider-position" key={i}><label>{axis.toUpperCase()}{i+1}<input aria-label={`${axis.toUpperCase()}${i+1} centre distance in millimetres`} type="number" min="0" max={size(axis)} step=".1" value={+(v*size(axis)).toFixed(2)} onChange={e=>move(axis,i,+e.target.value)}/><span>mm</span></label><button type="button" aria-label={`Remove ${axis.toUpperCase()}${i+1}`} onClick={()=>put(axis,values(axis).filter((_,j)=>j!==i))}>×</button></div>)}{values(axis).length>0&&<button className="equal-spacing" type="button" onClick={()=>setP(s=>({...s,[axis+'Positions']:null,[axis==='x'?'nx':'ny']:values(axis).length}))}>Space evenly</button>}</section>)}
 <p className="hint">Clear compartment sizes (mm):<br/>Width: {clearSizes(xs,p.width,p).join(' / ')}<br/>Depth: {clearSizes(ys,p.depth,p).join(' / ')}</p></div>;
}
function clearSizes(pos,length,p){let edges=[cornerDimensions(p).interior,...pos,length-cornerDimensions(p).interior];return edges.slice(1).map((v,i)=>Math.max(0,v-edges[i]-(i>0?p.divThickness/2:0)-(i<pos.length?p.divThickness/2:0)).toFixed(1));}
