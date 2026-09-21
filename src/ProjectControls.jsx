import {t,formatDate} from './i18n';
import React,{useRef,useState} from 'react';
import {download} from './geometry';
import {parseProject,serializeProject,projectFilename} from './project';
import {latestProject,hasDraftChanges} from './projectStorage';

export default function ProjectControls({name,setName,p,material,onOpen,onNew,storageError,projects,activeId,onSelect,onDelete,onRestore,onSaveVersion}){
 const input=useRef(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function open(event){
  const file=event.target.files[0];event.target.value='';if(!file)return;
  setError('');setBusy(true);
  try{if(file.size>2*1024*1024)throw new Error('Project file is too large (maximum 2 MB).');const project=parseProject(await file.text());onOpen(project);}
  catch(err){setError(err.message||'Could not open this project.');}
  finally{setBusy(false);}
 }
 return <section className="project-controls" aria-label={t("Project")}>
  <label>{t("Project name")}<input type="text" maxLength={200} value={name} onChange={e=>setName(e.target.value)}/></label>
  <button type="button" onClick={()=>{setError('');onNew();}}>{t("New project")}</button>
  <button type="button" onClick={onSaveVersion}>{t("Save version")}</button>
  <button type="button" onClick={()=>download(serializeProject(name,p,material),projectFilename(name),'application/json')}>{t("Download project")}</button>
  <button type="button" disabled={busy} onClick={()=>input.current.click()}>{t(busy?'Opening…':'Open project')}</button>
  <input ref={input} type="file" accept=".json,application/json" hidden onChange={open}/>
  <p>{t("Your working draft is saved automatically in this browser. Choose Save version to add a checkpoint to version history. New and imported projects are stored separately. Download copies to keep them outside this browser.")}</p>
  <details className="project-library">
   <summary>{t("Saved projects (")}{projects.length}{t(")")}</summary>
   {projects.map(entry=><SavedProject key={entry.id} entry={entry} active={entry.id===activeId} onSelect={onSelect} onDelete={onDelete} onRestore={onRestore}/>)}
   {!projects.length&&<p>{t("No saved projects yet.")}</p>}
  </details>
  {storageError&&<p className="project-error" role="alert">{t(storageError)}</p>}
  {error&&<p className="project-error" role="alert">{t(error)}</p>}
 </section>;
}

function SavedProject({entry,active,onSelect,onDelete,onRestore}){
 const [selected,setSelected]=useState(''),[confirmDelete,setConfirmDelete]=useState(false);
 const current=latestProject(entry),latest=entry.versions.at(-1);
 const version=entry.versions.find(v=>String(v.number)===selected)||latest;
 return <article className="saved-project" aria-label={current.name}>
  <div className="saved-project-heading"><strong>{current.name}</strong>{active&&<span>{t("Current project")}</span>}<small>{t(latest?`Latest saved version: ${latest.number} · ${formatDate(latest.savedAt)}`:'No saved versions yet')}{t(hasDraftChanges(entry)&&' · Draft changes — use Save version to keep a checkpoint')}</small></div>
  <div className="project-actions">
   <button type="button" disabled={active} onClick={()=>onSelect(entry)}>{t("Open")}</button>
   <button type="button" aria-label={t(`Download ${current.name}`)} onClick={()=>download(serializeProject(current.name,current.design,current.material),projectFilename(current.name),'application/json')}>{t("Download")}</button>
   <button type="button" aria-label={t(`Delete ${current.name}`)} onClick={()=>setConfirmDelete(true)}>{t("Delete")}</button>
  </div>
  {confirmDelete&&<div className="project-delete-confirm" role="group" aria-label={t("Confirm project deletion")}><p>{t("Delete “")}{current.name}{t("” and all ")}{entry.versions.length}{t(" versions? This cannot be undone.")}</p><button type="button" onClick={()=>onDelete(entry.id)}>{t("Delete permanently")}</button><button type="button" onClick={()=>setConfirmDelete(false)}>{t("Cancel")}</button></div>}
  <details className="project-history"><summary>{t("Version history (")}{entry.versions.length}{t(")")}</summary>
   {version?<><label>{t("Saved version")}<select value={version.number} onChange={e=>setSelected(e.target.value)}>{[...entry.versions].reverse().map(v=><option key={v.number} value={v.number}>{t("Version ")}{t(v.number)}{t(" · ")}{t(formatDate(v.savedAt))}{t(" · ")}{v.project.name}</option>)}</select></label>
   <button type="button" disabled={JSON.stringify(current)===JSON.stringify(version.project)} onClick={()=>{onRestore(entry,version);setSelected('');}}>{t("Restore version")}</button>
   <button type="button" onClick={()=>download(serializeProject(version.project.name,version.project.design,version.project.material),projectFilename(`${version.project.name} v${version.number}`),'application/json')}>{t("Download version")}</button>
   </>:<p>{t("No versions yet. Choose Save version to create your first checkpoint.")}</p>}
   <p>{t("Only Save version adds to this history. Restore replaces the working draft; existing versions stay available.")}</p>
  </details>
 </article>;
}
