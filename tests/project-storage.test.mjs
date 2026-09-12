import test from 'node:test';
import assert from 'node:assert/strict';
import {restoreProject,saveCurrentProject,storageKey} from '../src/projectStorage.js';
import {defaults} from '../src/geometry.js';
import {defaultMaterial} from '../src/material.js';
test('autosave restores edits and new project replaces the current save',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 assert.equal(restoreProject(storage).project,null);
 const design={...defaults,width:234,baseFront:20,baseProfiles:{front:[0,.5,1,.5,0]}};
 assert.equal(saveCurrentProject(storage,'My case',design,defaultMaterial),'');
 const restored=restoreProject(storage);assert.equal(restored.error,'');
 assert.equal(restored.project.name,'My case');assert.equal(restored.project.design.width,234);
 assert.deepEqual(restored.project.design.baseProfiles,design.baseProfiles);
 saveCurrentProject(storage,'Untitled case',defaults,defaultMaterial);
 assert.equal(restoreProject(storage).project.design.width,defaults.width);
 map.set(storageKey,'invalid');assert(restoreProject(storage).error);
 assert.equal(map.get(storageKey),'invalid');
});
test('unavailable storage and quota errors are reported without crashing',()=>{
 const storage={getItem(){throw Error();},setItem(){throw Error();}};
 assert(restoreProject(storage).error);
 assert(saveCurrentProject(storage,'case',defaults,defaultMaterial));
});
