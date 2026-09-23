import {rolldown} from 'rolldown';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const folder=new URL('../node_modules/.cache/case-ui-check/',import.meta.url);await mkdir(folder,{recursive:true});
const entry=new URL('entry.jsx',folder),output=new URL('render.mjs',folder);
const root=new URL('../src/',import.meta.url).pathname;
await writeFile(entry,`
import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
import SettingsPanel,{workflowSteps} from '${root}SettingsPanel.jsx';
import FreeformHandles from '${root}FreeformHandles.jsx';
import {pathShape,cornerNode} from '${root}freeform.js';
import CutoutDimensions from '${root}CutoutDimensions.jsx';
import CustomCutoutEditor from '${root}CustomCutoutEditor.jsx';
import ProjectControls from '${root}ProjectControls.jsx';
import MaterialExport from '${root}MaterialExport.jsx';
import BundleExport from '${root}BundleExport.jsx';
import Assembly from '${root}Assembly3D.jsx';
import {defaults} from '${root}geometry.js';import {defaultMaterial} from '${root}material.js';import {setLanguage} from '${root}i18n.js';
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
const handles=renderToStaticMarkup(<svg><FreeformHandles shape={freeform} index={0} size={1} onStart={noop}/></svg>);assert(handles.includes('freeform-handles'));assert(!handles.includes('NaN'));
const pair=[...customShapes,{...customShapes[0],id:'second',x:30,y:20}];
for(const reference of ['centres','edges']){const html=renderToStaticMarkup(<svg><CutoutDimensions shapes={pair} selected={['shape','second']} view={{width:100,height:80}} reference={reference} onCommit={noop}/></svg>);assert(html.includes('cutout-dimensions'));assert(html.includes('role="button"'));assert(html.includes('tabindex="0"'));assert(html.includes('mm'));assert(!html.includes('NaN'));}
for(const element of [<ProjectControls name="My project" projects={[]} material={defaultMaterial} p={defaults}/>,<MaterialExport p={defaults} material={defaultMaterial}/>,<BundleExport p={defaults}/>,<Assembly p={defaults} mesh={[]}/>])assert(renderToStaticMarkup(element).length>0);
}
console.log('Rendered every workflow step in both languages across all five manufacturing modes.');
`);
try{const bundle=await rolldown({input:entry.pathname,platform:'node',external:['react','react-dom/server','node:assert/strict','manifold-3d','manifold-3d/manifold.wasm?url'],transform:{jsx:{runtime:'automatic'}}});await bundle.write({file:output.pathname,format:'es'});await bundle.close();await import(pathToFileURL(output.pathname).href);}finally{await rm(folder,{recursive:true,force:true});}
