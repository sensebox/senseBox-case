import { rolldown } from "rolldown";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const folder = new URL("../node_modules/.cache/case-ui-check/", import.meta.url);
await mkdir(folder, { recursive: true });
const entry = new URL("entry.jsx", folder),
  output = new URL("render.mjs", folder);
const root = new URL("../src/", import.meta.url).pathname;
await writeFile(
  entry,
  `
import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
import SettingsPanel,{workflowSteps} from '${root}ui/SettingsPanel.jsx';
import {FreeformHandles,CutoutDimensions} from '${root}ui/panelOverlays.jsx';
import {pathShape,cornerNode} from '${root}cutouts/freeform.js';
import PanelEditor from '${root}ui/PanelEditor.jsx';
import CutoutEditor,{PanelCutoutWorkspace} from '${root}ui/CutoutEditor.jsx';
import FeatureInspector from '${root}ui/FeatureInspector.jsx';
import {AssemblyEditor} from '${root}view3d/AssemblyEditor.jsx';
import {holderDefinition} from '${root}cutouts/mcuHolder.js';
import {catalog,outlets,extras} from '${root}cutouts/cutouts.js';
import ProjectControls from '${root}ui/ProjectControls.jsx';
import {ExportPanel,MaterialExport,BundleExport} from '${root}ui/ExportPanel.jsx';
import Viewer from '${root}ui/Viewer.jsx';
import Assembly from '${root}view3d/Assembly3D.jsx';
import {defaults,panels} from '${root}model/geometry.js';import {defaultMaterial} from '${root}model/material.js';import {setLanguage} from '${root}i18n.js';
const noop=()=>{};
const freeform=pathShape({id:'freeform',x:0,y:0,rotation:0},[cornerNode(0,0),cornerNode(20,0),cornerNode(10,20)]);
const customShapes=[{id:'shape',kind:'circle',x:0,y:0,width:12.34,height:12.34,rotation:0}];
for(const lang of ['en','de']){setLanguage(lang);
for(const flags of [{},{printedPanels:true},{fullPrint:true},{fullPrint:true,mixedWalls:true},{laserOnly:true}])for(const [tab] of workflowSteps){
const html=renderToStaticMarkup(<SettingsPanel p={{...defaults,...flags}} setP={noop} tab={tab} setTab={noop} setView={noop} projectRevision={0}/>);
assert(html.includes('aria-current="step"'));assert(!html.includes('undefined'));
if(tab==='dimensions')assert(html.includes(lang==='de'?'Außenbreite':'Overall width'));
if(tab==='method')assert(html.includes(lang==='de'?'Fertigungsverfahren':'Fabrication method'));
}
// Draw mode: shape tools, preview and one action bar.
const front=panels(defaults).find(q=>q.id==='front');
for(const initial of [undefined,{id:'c1',name:'Opening',x:50,y:25,rotation:0,customShapes},{id:'c2',name:'Path',x:50,y:25,rotation:0,customShapes:[freeform]}]){
 const html=renderToStaticMarkup(<PanelEditor drawing p={defaults} panel={front} initial={initial} onSave={noop} onCancel={noop}/>);
 for(const part of ['viewBox=','custom-cutout-preview','custom-cutout-inspector','shape-toolbar','draw-banner','draggable="true"','panel-backdrop'])assert(html.includes(part),part);
 assert(!html.includes('NaN'));assert(!html.includes('component-library'));
 if(initial?.name==='Opening')assert(html.includes('12.34'));
 if(initial?.name==='Path')assert(html.includes(lang==='de'?'Punkte bearbeiten':'Edit points'));
}
const presets=[...catalog.patterns,...outlets,...extras];
for(const flags of [{},{laserOnly:true},{fullPrint:true},{printedPanels:true},{fullPrint:true,mixedWalls:true}]){
 const p={...defaults,...flags};
 // Place mode: library, tabs for every panel, no drawing tools.
 const workspace=renderToStaticMarkup(<PanelCutoutWorkspace p={p} setP={noop}/>);
 for(const part of ['panel-backdrop','plate-dimensions','component-library','feature-inspector'])assert(workspace.includes(part),part);
 assert(!workspace.includes('shape-toolbar'));assert(!workspace.includes('draw-banner'));
 for(const preset of [...presets,holderDefinition])assert(workspace.includes('data-preset="'+preset.id+'"'),preset.id);
 for(const panel of panels(p))assert(workspace.includes('data-panel="'+panel.id+'"'),panel.id);
 // Every component type renders its settings without broken values.
 const cutouts=presets.map((d,i)=>({id:'f'+i,type:d.id,panel:'front',x:20,y:20,rotation:0,...(d.paths?{}:{width:d.width,height:d.height,clearance:0.3,...(d.count?{count:d.count,spacing:d.spacing}:{}),...(d.engrave?{text:'Hi'}:{})})}));
 const withItems={...p,cutouts},q=panels(withItems).find(x=>x.id==='front');
 const list=renderToStaticMarkup(<PanelCutoutWorkspace p={withItems} setP={noop}/>);
 assert(list.includes('placed-cutout-list'));assert(!list.includes('NaN'));
 const inspectorEdit={select:noop,update:noop,duplicate:noop,remove:noop,align:noop,center:noop,rotate:noop};
 const offPanel={...withItems,cutouts:withItems.cutouts.map((c,i)=>i?c:{...c,x:-500})};
 for(const c of cutouts){const html=renderToStaticMarkup(<FeatureInspector p={withItems} setP={noop} q={q} items={cutouts} selectedItems={[c]} edit={inspectorEdit} onEditShapes={noop}/>);assert(!html.includes('NaN'),c.type);assert(html.includes('data-rotate="90"'),c.type);assert(!html.includes('undefined'),c.type);assert(html.includes('data-center="both"'),c.type);}
 // 3D editing overlay: toolbar and inspector card for a selection on the front panel.
 const edit={selected:[cutouts[0].id],setSelected:noop,select:noop,update:noop,add:noop,importFile:noop,duplicate:noop,remove:noop,align:noop,center:noop,rotate:noop};
 const overlay=renderToStaticMarkup(<AssemblyEditor p={withItems} setP={noop} editor={{edit,all:panels(withItems),q,selectedItems:[cutouts[0]],setActivePanel:noop,canvas:{onDrop:noop}}}/>);
 for(const part of ['edit-toolbar','assembly-inspector','feature-inspector','data-center="x"','open-2d'])assert(overlay.includes(part),part);assert(!overlay.includes('NaN'));
 const many=renderToStaticMarkup(<FeatureInspector p={offPanel} setP={noop} q={q} items={offPanel.cutouts} selectedItems={offPanel.cutouts.slice(0,2)} edit={inspectorEdit} onEditShapes={noop}/>);
 assert(many.includes('placement-warnings'));assert(many.includes(lang==='de'?'Gruppe auf Platte zentrieren':'Centre group on panel'));
 const step=renderToStaticMarkup(<CutoutEditor p={withItems} setP={noop}/>);assert(step.includes('panel-summary'));assert(!step.includes('NaN'));
}
const handles=renderToStaticMarkup(<svg><FreeformHandles shape={freeform} index={0} size={1} onStart={noop}/></svg>);assert(handles.includes('freeform-handles'));assert(!handles.includes('NaN'));
const pair=[...customShapes,{...customShapes[0],id:'second',x:30,y:20}];
for(const reference of ['centres','edges']){const html=renderToStaticMarkup(<svg><CutoutDimensions shapes={pair} selected={['shape','second']} view={{width:100,height:80}} reference={reference} onCommit={noop}/></svg>);assert(html.includes('cutout-dimensions'));assert(html.includes('role="button"'));assert(html.includes('tabindex="0"'));assert(html.includes('mm'));assert(!html.includes('NaN'));}
for(const flags of [{},{laserOnly:true},{fullPrint:true},{printedPanels:true},{fullPrint:true,mixedWalls:true}]){
 const p={...defaults,...flags},parts=panels(p);
 for(const errors of [[],['Chamfer is too large.']]){
  const exportsHtml=renderToStaticMarkup(<ExportPanel p={p} name="Case" material={defaultMaterial} setMaterial={noop} parts={parts} errors={errors} printed={null} printError={null} busy={false} notify={noop}/>);
  assert(exportsHtml.includes('bundle-export'));assert(exportsHtml.includes('guide-export'));assert(exportsHtml.includes('type="color"'));assert(!exportsHtml.includes('undefined'));assert(!exportsHtml.includes('NaN'));
  if(errors.length)assert(exportsHtml.includes('role="alert"'));
  for(const view of ['assembly','panels']){const viewerHtml=renderToStaticMarkup(<Viewer p={p} setP={noop} editable parts={parts} mesh={[]} printed={null} busy={false} errors={errors} view={view} setView={noop} dimensionMode="outer"/>);
   assert(viewerHtml.includes('model-status'));assert(!viewerHtml.includes('NaN'));assert(!viewerHtml.includes('undefined'));
   if(view==='panels'&&!p.fullPrint)assert(viewerHtml.includes('panel-preview'));}
 }
}
for(const element of [<ProjectControls name="My project" projects={[]} material={defaultMaterial} p={defaults}/>,<MaterialExport p={defaults} material={defaultMaterial}/>,<BundleExport p={defaults}/>,<Assembly p={defaults} mesh={[]}/>])assert(renderToStaticMarkup(element).length>0);
}
console.log('Rendered every workflow step in both languages across all five manufacturing modes.');
`,
);
try {
  const bundle = await rolldown({
    input: entry.pathname,
    platform: "node",
    external: [
      "react",
      "react-dom/server",
      "node:assert/strict",
      "manifold-3d",
      "manifold-3d/manifold.wasm?url",
    ],
    transform: { jsx: { runtime: "automatic" } },
  });
  await bundle.write({ dir: folder.pathname, format: "es", entryFileNames: "render.mjs" });
  await bundle.close();
  await import(pathToFileURL(output.pathname).href);
} finally {
  await rm(folder, { recursive: true, force: true });
}
