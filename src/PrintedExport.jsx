import {removableWalls} from './mixedWalls';
import React from 'react';
import {download} from './geometry';
import {printedSTL} from './printedCase';
export default function PrintedExport({p,name,printed,error,busy}){
 const filename=(name.trim()||'case').replace(/[^\p{L}\p{N}._ -]/gu,'_');
 if(p.printedPanels)return <section className="material-export"><h2>Printed panels + slide-in corners</h2><p>Print each panel flat with its bosses facing up. Install the inserts before assembling the dividers and sliding the walls into the corner grooves. Secure the base and lid with screws.</p><p className="hint">Printed wall thickness matches the corner grooves; base/lid thickness is independent. Groove clearance defaults to 0.2 mm when this mode is first selected; adjust it in Corners after a fit test. Tabs and divider joints are retained. Download the corner below and print four copies. SVG engraving is not included in STLs.</p>{busy&&<p role="status">Generating printed panels…</p>}{error&&<div className="errors" role="alert"><p>{error}</p></div>}<div className="downloads">{printed?.panels?Object.entries(printed.panels).map(([id,data])=><button key={id} disabled={busy} onClick={()=>download(printedSTL(data),filename+'-'+id+'.stl','model/stl')}><div><strong>Download {data.name}</strong><span>STL · flat on the print bed</span></div></button>):<button disabled>Panel downloads available after generation</button>}</div></section>;
 return <section className="material-export" aria-labelledby="printed-heading">
  <h2 id="printed-heading">{p.mixedWalls?'Fused body + removable walls':'Fully printed case'}</h2>
  <p>One fused body with integrated {p.mixedWalls?'uncut walls':'walls'}, corners and dividers{p.lid?', plus a separate screw-on lid':'; lid is disabled'}. No laser cutter is required.</p>
  {p.mixedWalls&&<><p className="hint">Removable walls: {removableWalls(p).join(', ')||'none — no side-wall cutouts'}. Walls with through-cutouts or insert patterns automatically become separate parts; engraving alone does not detach a wall. Base and dividers stay fused.</p><p className="hint">Print removable walls flat and install their inserts first. Slide them down into the body’s top-entry corner grooves, then secure the lid to retain them. Groove clearance is adjustable in Corners (0.2 mm by default). Without a lid, the walls are not retained vertically. Check that components and bosses can pass the dividers during insertion.</p></>}
  <p className="hint">Panel thickness sets the base and lid thickness. Straight walls use the printed wall thickness; the corner posts remain thicker for screw support. Cutouts stay at their configured positions; laser kerf, assembly tabs and slots are omitted. Mounting patterns can have tapered insert bosses configured in Cutouts. SVG engraving objects are not included in these STLs.</p>
  <p className="hint">Print the body base-down and the lid flat. Check bridges and supports around side cutouts in your slicer. Lid holes match your selected screws; top corner pockets follow the insert setting. Without an insert preset, pockets use the original bore diameter.</p>
  {busy&&<p role="status">Generating the printed solids…</p>}
  {error&&<div className="errors" role="alert"><p>{error}</p></div>}
  <div className="downloads">
   <button disabled={!printed||busy} onClick={()=>download(printedSTL(printed.body),filename+'-body.stl','model/stl')}><div><strong>Download case body</strong><span>STL · one connected solid · base on Z = 0</span></div></button>
   {p.lid&&<button disabled={!printed?.lid||busy} onClick={()=>download(printedSTL(printed.lid),filename+'-lid.stl','model/stl')}><div><strong>Download lid</strong><span>STL · separate part · flat on Z = 0</span></div></button>}
   {p.mixedWalls&&Object.entries(printed?.panels||{}).map(([id,data])=><button key={id} disabled={busy} onClick={()=>download(printedSTL(data),filename+'-'+id+'.stl','model/stl')}><div><strong>Download {data.name} wall</strong><span>STL · slide-in panel · print flat</span></div></button>)}
  </div>
 </section>;
}
