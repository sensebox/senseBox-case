import * as THREE from "three";

/**
 * Render a small isometric picture of each loaded board model, for the
 * toolbox. Returns {modelId: dataURL}; an empty object without WebGL.
 */
export function renderThumbnails(geometries, size = 160) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return {};
  }
  renderer.setPixelRatio(1);
  renderer.setSize(size, size);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x687565, 2.6));
  const light = new THREE.DirectionalLight(0xffffff, 2);
  light.position.set(1, 2, 3);
  scene.add(light);
  const material = new THREE.MeshStandardMaterial({
    color: 0x23766b,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
  const result = {};
  for (const [id, geometry] of Object.entries(geometries)) {
    // Board geometry lies in the XY plane (PCB face up along +Z).
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.x = geometry.userData.handedness ?? 1;
    scene.add(mesh);
    const box = new THREE.Box3().setFromObject(mesh),
      centre = box.getCenter(new THREE.Vector3()),
      radius = box.getSize(new THREE.Vector3()).length() / 2;
    camera.left = camera.bottom = -radius * 1.05;
    camera.right = camera.top = radius * 1.05;
    camera.position.copy(centre).add(new THREE.Vector3(0.9, -1.1, 1.6).setLength(radius * 4));
    camera.up.set(0, 0, 1);
    camera.lookAt(centre);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    result[id] = renderer.domElement.toDataURL("image/png");
    scene.remove(mesh);
  }
  material.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return result;
}
