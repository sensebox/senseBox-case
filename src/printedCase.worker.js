import {createPrintedPanels} from './printedPanels.js';
import Module from 'manifold-3d';
import wasmURL from 'manifold-3d/manifold.wasm?url';
import {createPrintedCase} from './printedCase.js';
const ready=Module({locateFile:()=>wasmURL}).then(wasm=>{wasm.setup();return wasm;});
self.onmessage=async({data})=>{
 try{const result=(data.printedPanels?createPrintedPanels:createPrintedCase)(data,await ready);self.postMessage({result});}
 catch(error){self.postMessage({error:error.message||'Could not generate the printed case.'});}
};
