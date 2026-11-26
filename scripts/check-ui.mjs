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
import SettingsPanel,{workflowSteps} from '${root}SettingsPanel.jsx';
import FreeformHandles from '${root}FreeformHandles.jsx';
import {pathShape,cornerNode} from '${root}freeform.js';
import CutoutDimensions from '${root}CutoutDimensions.jsx';
import CustomCutoutEditor from '${root}CustomCutoutEditor.jsx';
import {PanelCutoutWorkspace} from '${root}CutoutEditor.jsx';
import {catalog,outlets,extras} from '${root}cutouts.js';
import ProjectControls from '${root}ProjectControls.jsx';
import MaterialExport from '${root}MaterialExport.jsx';
import BundleExport from '${root}BundleExport.jsx';
import ExportPanel from '${root}ExportPanel.jsx';
import Viewer from '${root}Viewer.jsx';
import Assembly from '${root}Assembly3D.jsx';
import {defaults,panels} from '${root}geometry.js';import {defaultMaterial} from '${root}material.js';import {setLanguage} from '${root}i18n.js';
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
for(const initial of [undefined,{name:'Opening',customShapes},{name:'Path',customShapes:[freeform]}]){const html=renderToStaticMarkup(<CustomCutoutEditor initial={initial} onSave={noop} onCancel={noop}/>);assert(html.includes('viewBox='));assert(html.includes('<dialog'));assert(html.includes('custom-cutout-preview'));assert(html.includes('custom-cutout-inspector'));assert(html.includes('draggable="true"'));assert(!html.includes('NaN'));if(initial?.name==='Opening')assert(html.includes('12.34'));if(initial?.name==='Path')assert(html.includes(lang==='de'?'Punkte bearbeiten':'Edit points'));}
for(const flags of [{},{laserOnly:true},{fullPrint:true},{printedPanels:true},{fullPrint:true,mixedWalls:true}]){
 const p={...defaults,...flags};
 const workspace=renderToStaticMarkup(<PanelCutoutWorkspace p={p} setP={noop}/>);
 assert(workspace.includes('panel-backdrop'));assert(workspace.includes('shape-toolbar'));assert(workspace.includes('plate-dimensions'));assert(!workspace.includes('Create custom cutout'));assert(!workspace.includes('Eigenen Ausschnitt erstellen'));
 for(const preset of [...catalog.patterns,...outlets,...extras])assert(workspace.includes('value="'+preset.id+'"'));
 for(const panel of panels(p))assert(workspace.includes('value="'+panel.id+'"'));
 const embedded=renderToStaticMarkup(<CustomCutoutEditor embedded p={p} panel={panels(p)[0]} onSave={noop} onCancel={noop}/>);
 assert(embedded.includes('panel-backdrop'));assert(!embedded.includes('<dialog'));
}
const handles=renderToStaticMarkup(<svg><FreeformHandles shape={freeform} index={0} size={1} onStart={noop}/></svg>);assert(handles.includes('freeform-handles'));assert(!handles.includes('NaN'));
const pair=[...customShapes,{...customShapes[0],id:'second',x:30,y:20}];
for(const reference of ['centres','edges']){const html=renderToStaticMarkup(<svg><CutoutDimensions shapes={pair} selected={['shape','second']} view={{width:100,height:80}} reference={reference} onCommit={noop}/></svg>);assert(html.includes('cutout-dimensions'));assert(html.includes('role="button"'));assert(html.includes('tabindex="0"'));assert(html.includes('mm'));assert(!html.includes('NaN'));}
for(const flags of [{},{laserOnly:true},{fullPrint:true},{printedPanels:true},{fullPrint:true,mixedWalls:true}]){
 const p={...defaults,...flags},parts=panels(p);
 for(const errors of [[],['Chamfer is too large.']]){
  const exportsHtml=renderToStaticMarkup(<ExportPanel p={p} name="Case" material={defaultMaterial} setMaterial={noop} parts={parts} errors={errors} printed={null} printError={null} busy={false} notify={noop}/>);
  assert(exportsHtml.includes('bundle-export'));assert(!exportsHtml.includes('undefined'));assert(!exportsHtml.includes('NaN'));
  if(errors.length)assert(exportsHtml.includes('role="alert"'));
  for(const view of ['assembly','panels']){const viewerHtml=renderToStaticMarkup(<Viewer p={p} parts={parts} mesh={[]} printed={null} busy={false} errors={errors} view={view} setView={noop} dimensionMode="outer"/>);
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
