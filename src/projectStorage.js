import {parseProject,serializeProject} from './project.js';
export const storageKey='sensebox-case.current-project.v1';
export function restoreProject(storage){
 try{const text=storage.getItem(storageKey);return {project:text?parseProject(text):null,error:''};}
 catch{return {project:null,error:'Could not restore the browser project. Open a downloaded project or start a new one.'};}
}
export function saveCurrentProject(storage,name,design,material){
 try{storage.setItem(storageKey,serializeProject(name,design,material));return '';}
 catch{return 'Autosave failed: browser storage is unavailable or full. Download your project to keep a copy.';}
}
