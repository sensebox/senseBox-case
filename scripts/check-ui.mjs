import {rolldown} from 'rolldown';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const folder=new URL('../node_modules/.cache/case-ui-check/',import.meta.url);await mkdir(folder,{recursive:true});
const entry=new URL('entry.jsx',folder),output=new URL('render.mjs',folder);
const root=new URL('../src/',import.meta.url).pathname;
await writeFile(entry,`
import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import assert from 'node:assert/strict';
import SettingsPanel,{workflowSteps} from '${root}SettingsPanel.jsx';
import ProjectControls from '${root}ProjectControls.jsx';
import MaterialExport from '${root}MaterialExport.jsx';
import BundleExport from '${root}BundleExport.jsx';
import Assembly from '${root}Assembly3D.jsx';
import {defaults} from '${root}geometry.js';import {defaultMaterial} from '${root}material.js';import {setLanguage} from '${root}i18n.js';
const noop=()=>{};
for(const lang of ['en','de']){setLanguage(lang);
for(const flags of [{},{printedPanels:true},{fullPrint:true},{fullPrint:true,mixedWalls:true},{laserOnly:true}])for(const [tab] of workflowSteps){
const html=renderToStaticMarkup(<SettingsPanel p={{...defaults,...flags}} setP={noop} tab={tab} setTab={noop} setView={noop} projectRevision={0}/>);
assert(html.includes('aria-current="step"'));assert(!html.includes('undefined'));
if(tab==='dimensions')assert(html.includes(lang==='de'?'Außenbreite':'Overall width'));
if(tab==='method')assert(html.includes(lang==='de'?'Fertigungsverfahren':'Fabrication method'));
}
for(const element of [<ProjectControls name="My project" projects={[]} material={defaultMaterial} p={defaults}/>,<MaterialExport p={defaults} material={defaultMaterial}/>,<BundleExport p={defaults}/>,<Assembly p={defaults} mesh={[]}/>])assert(renderToStaticMarkup(element).length>0);
}
console.log('Rendered every workflow step in both languages across all five manufacturing modes.');
`);
try{const bundle=await rolldown({input:entry.pathname,platform:'node',external:['react','react-dom/server','node:assert/strict'],transform:{jsx:{runtime:'automatic'}}});await bundle.write({file:output.pathname,format:'es'});await bundle.close();await import(pathToFileURL(output.pathname).href);}finally{await rm(folder,{recursive:true,force:true});}
