import {boardModels,boardModel,prepareBoardGeometry} from './electronics';
import {STLLoader} from 'three/addons/loaders/STLLoader.js';
import React,{useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createModel,disposeModel} from './model3d.js';
export default function Assembly3D({p,mesh,explode,showLid,angle,printed}){
 const host=useRef(null),runtime=useRef(null),latest=useRef(p),[error,setError]=useState(''),[electronics,setElectronics]=useState(null),[modelError,setModelError]=useState(''),[projection,setProjection]=useState('perspective');latest.current=p;
 useEffect(()=>{
  let cancelled=false;const geometries={};
  for(const model of boardModels)new STLLoader().load('/reference/sensebox-layouts/'+model.file,loaded=>{
   if(cancelled){loaded.dispose();return;}
   geometries[model.id]=prepareBoardGeometry(loaded,model);
   setElectronics({...geometries});
  },undefined,()=>{if(!cancelled)setModelError(previous=>previous+`Could not load ${model.name}. Reload to try again. `);});
  return()=>{cancelled=true;Object.values(geometries).forEach(g=>g.dispose());};
 },[]);
 useEffect(()=>{
  let renderer;try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});}catch{setError('3D needs WebGL. Enable hardware acceleration or use the Cut layout view.');return;}
  const container=host.current,scene=new THREE.Scene();scene.background=new THREE.Color('#fafafa');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;container.appendChild(renderer.domElement);
  renderer.domElement.tabIndex=0;renderer.domElement.setAttribute('aria-label','Interactive 3D case. Drag to orbit, scroll to zoom, right-drag to pan. Arrow keys pan. Home resets the view.');
  let camera=new THREE.PerspectiveCamera(40,1,.1,10000);const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.12;controls.listenToKeyEvents(renderer.domElement);controls.minDistance=5;controls.maxDistance=5000;
  scene.add(new THREE.HemisphereLight(0xffffff,0x687565,2.4));const light=new THREE.DirectionalLight(0xffffff,2.2);light.position.set(150,250,180);scene.add(light);
  const fill=new THREE.DirectionalLight(0xe8f1ff,1);fill.position.set(-150,80,-100);scene.add(fill);
  const fit=()=>{const p=latest.current;const center=new THREE.Vector3(p.width/2,p.height/2,-p.depth/2),size=Math.max(p.width,p.depth,p.height*1.3);controls.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(1,.85,1.15).normalize().multiplyScalar(size*2.4));camera.up.set(0,1,0);camera.zoom=1;if(camera.isOrthographicCamera){camera.top=size;camera.bottom=-size;camera.left=-size*(container.clientWidth/container.clientHeight||1);camera.right=-camera.left;}camera.near=.1;camera.far=Math.max(10000,size*30);camera.updateProjectionMatrix();controls.update();};
  const changeProjection=mode=>{
   const aspect=container.clientWidth/Math.max(1,container.clientHeight),offset=camera.position.clone().sub(controls.target);
   const halfHeight=camera.isOrthographicCamera?camera.top/camera.zoom:offset.length()*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/camera.zoom;
   const next=mode==='orthographic'?new THREE.OrthographicCamera(-halfHeight*aspect,halfHeight*aspect,halfHeight,-halfHeight,.1,camera.far):new THREE.PerspectiveCamera(40,aspect,.1,camera.far);
   next.position.copy(camera.position);next.up.copy(camera.up);next.quaternion.copy(camera.quaternion);
   if(mode==='perspective')next.position.copy(controls.target).add(offset.setLength(halfHeight/Math.tan(THREE.MathUtils.degToRad(20))));
   camera=next;controls.object=next;runtime.current.camera=next;controls.update();
  };
  const viewpoint=name=>{
   const directions={top:[0,1,0],front:[0,0,1],right:[1,0,0],isometric:[1,.85,1.15]};
   const distance=camera.position.distanceTo(controls.target);
   camera.up.set(0,name==='top'?0:1,name==='top'?-1:0);
   camera.position.copy(controls.target).add(new THREE.Vector3(...directions[name]).normalize().multiplyScalar(distance));
   camera.lookAt(controls.target);controls.update();
  };
  runtime.current={scene,camera,controls,renderer,fit,changeProjection,viewpoint,model:null};
  const resize=()=>{const w=container.clientWidth,h=container.clientHeight;if(!w||!h)return;renderer.setSize(w,h);if(camera.isOrthographicCamera){camera.left=-camera.top*w/h;camera.right=camera.top*w/h;}else camera.aspect=w/h;camera.updateProjectionMatrix();};const observer=new ResizeObserver(resize);observer.observe(container);resize();fit();
  const key=e=>{if(e.code==='Home'){e.preventDefault();fit();}};renderer.domElement.addEventListener('keydown',key);
  const lost=e=>{e.preventDefault();setError('The 3D graphics context was lost. Reload to restore it; SVG downloads remain available.');};renderer.domElement.addEventListener('webglcontextlost',lost);
  let frame;const animate=()=>{frame=requestAnimationFrame(animate);controls.update();renderer.render(scene,camera);};animate();
  return()=>{cancelAnimationFrame(frame);observer.disconnect();controls.dispose();renderer.domElement.removeEventListener('keydown',key);renderer.domElement.removeEventListener('webglcontextlost',lost);if(runtime.current.model)disposeModel(runtime.current.model);renderer.dispose();renderer.domElement.remove();runtime.current=null;};
 },[]);
 useEffect(()=>{const r=runtime.current;if(!r)return;try{const next=createModel(p,mesh,{explode,showLid,electronics,printed});if(r.model){r.scene.remove(r.model);disposeModel(r.model);}r.model=next;r.scene.add(next);}catch{setError('These dimensions could not be displayed. Check the dimensions below or reset the design.');}},[p,mesh,explode,showLid,electronics,printed]);
 useEffect(()=>{runtime.current?.fit();},[angle]);
 return <div className="three-view"><div className="camera-controls"><label>Projection<select aria-label="Camera projection" value={projection} onChange={e=>{setProjection(e.target.value);runtime.current?.changeProjection(e.target.value);}}><option value="perspective">Perspective</option><option value="orthographic">Orthographic</option></select></label>{[['top','Top'],['front','Front'],['right','Right'],['isometric','3D']].map(([name,label])=><button type="button" key={name} onClick={()=>runtime.current?.viewpoint(name)}>{label}</button>)}</div><div ref={host} className="three-canvas"/>{modelError&&p.cutouts.some(c=>boardModel(c))&&<div className="three-error" role="alert">{modelError}</div>}{error?<div className="three-error" role="alert">{error}</div>:<><span className="three-label">{explode?'EXPLODED ASSEMBLY':showLid&&p.lid?'ASSEMBLED CASE':'OPEN CASE'}</span><div className="three-instructions">Drag to orbit · Scroll / pinch to zoom · Right-drag to pan</div></>}</div>;
}
