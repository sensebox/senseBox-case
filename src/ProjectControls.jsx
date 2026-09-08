import React,{useRef,useState} from 'react';
import {download} from './geometry';
import {parseProject,serializeProject,projectFilename} from './project';

export default function ProjectControls({name,setName,p,material,onOpen}){
 const input=useRef(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function open(event){
  const file=event.target.files[0];event.target.value='';if(!file)return;
  setError('');setBusy(true);
  try{if(file.size>2*1024*1024)throw new Error('Project file is too large (maximum 2 MB).');const project=parseProject(await file.text());onOpen(project);}
  catch(err){setError(err.message||'Could not open this project.');}
  finally{setBusy(false);}
 }
 return <section className="project-controls" aria-label="Project">
  <label>Project name<input type="text" maxLength={200} value={name} onChange={e=>setName(e.target.value)}/></label>
  <button type="button" onClick={()=>download(serializeProject(name,p,material),projectFilename(name),'application/json')}>Download project</button>
  <button type="button" disabled={busy} onClick={()=>input.current.click()}>{busy?'Opening…':'Open project'}</button>
  <input ref={input} type="file" accept=".json,application/json" hidden onChange={open}/>
  <p>Save a project to continue editing later. Opening a file replaces the current design; download it first to keep a copy.</p>
  {error&&<p className="project-error" role="alert">{error}</p>}
 </section>;
}
