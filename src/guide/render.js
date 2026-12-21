import * as THREE from "three";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { createModel, disposeModel, panelShape } from "../view3d/model3d.js";
import { partModels } from "../view3d/partModels.js";
import { mountDirection } from "../model/panelSides.js";
import { boardModel } from "../cutouts/electronics.js";
import { enclosureType } from "../cutouts/enclosures.js";
import { BOARD_COLOR } from "./colors.js";
import { asset } from "../assets.js";

// Draws the pictures of the assembly guide with an offscreen WebGL renderer.

const ARROW = 0xe8590c;
const VIEWS = { front: [0.8, 0.72, 1.15], back: [-0.8, 0.72, -1.15], below: [0.8, -0.72, 1.15] };

const loaded = new Map();
function loadModel(model) {
  if (!loaded.has(model.id))
    loaded.set(
      model.id,
      new STLLoader()
        .loadAsync(asset("reference/sensebox-layouts/" + model.file))
        .then(model.prepare)
        .catch(() => {
          loaded.delete(model.id); // allow a retry after a network failure
          throw new Error(`Could not load ${model.name}. Reload to try again. `);
        }),
    );
  return loaded.get(model.id);
}
/** The prepared STL geometry of every board and enclosure in design `p`. */
async function loadElectronics(p) {
  const ids = new Set(
    (p.cutouts || []).map((c) => enclosureType(c.type)?.model ?? boardModel(c)?.id),
  );
  const models = partModels.filter((m) => ids.has(m.id));
  const geometries = await Promise.all(models.map(loadModel));
  return Object.fromEntries(models.map((m, i) => [m.id, geometries[i]]));
}

/** Darker edges on light parts, lighter edges on dark ones, so every colour stays readable. */
function edgeColor(color) {
  const { l } = color.getHSL({}, THREE.SRGBColorSpace);
  return l < 0.25
    ? color.clone().lerp(new THREE.Color("#ffffff"), 0.28)
    : color.clone().multiplyScalar(l > 0.8 ? 0.3 : 0.36);
}

/**
 * Outline of a sheet panel from its drawing. EdgesGeometry would also draw the
 * seams of its triangulation where slot corners line up.
 */
function sheetOutline({ q, thickness }) {
  const { shape, holes } = panelShape(q).extractPoints(24),
    points = [];
  for (const loop of [shape, ...holes])
    loop.forEach((a, i) => {
      const before = loop[(i + loop.length - 1) % loop.length],
        b = loop[(i + 1) % loop.length];
      for (const z of [0, thickness])
        points.push(new THREE.Vector3(a.x, a.y, z), new THREE.Vector3(b.x, b.y, z));
      const turn = a.clone().sub(before).normalize().dot(b.clone().sub(a).normalize());
      if (turn < Math.cos(THREE.MathUtils.degToRad(28)))
        points.push(new THREE.Vector3(a.x, a.y, 0), new THREE.Vector3(a.x, a.y, thickness));
    });
  return new THREE.BufferGeometry().setFromPoints(points);
}

/** Apply the material colours and add outlines. `roles` maps part ids to colour roles. */
function dress(model, roles, colors) {
  const meshes = [];
  model.traverse((o) => {
    if (o.isMesh) meshes.push(o);
    else if (o.isLineSegments) o.userData.outline = true;
  });
  for (const mesh of meshes) {
    if (mesh.material.isMeshBasicMaterial) continue; // magnet pockets
    let part = mesh;
    while (part && !part.userData.partId) part = part.parent;
    const role = roles.get(part?.userData.partId);
    const color = new THREE.Color(colors[role] ?? BOARD_COLOR);
    mesh.material.color.copy(color);
    mesh.material.roughness = 0.75;
    // Keep faces just behind their own outlines.
    mesh.material.polygonOffset = true;
    mesh.material.polygonOffsetFactor = mesh.material.polygonOffsetUnits = 1;
    mesh.castShadow = mesh.receiveShadow = true;
    const outline = mesh.children.find((c) => c.userData.outline);
    // Generated solids share vertices between faces; shade each face on its own.
    if (mesh.geometry.index) mesh.material.flatShading = true;
    if (outline) {
      outline.geometry.dispose();
      outline.geometry = sheetOutline(mesh.userData.panel);
      outline.material.color.copy(edgeColor(color));
      outline.material.opacity = 0.9;
    } else if (role && role !== "electronics")
      mesh.add(
        new THREE.LineSegments(
          new THREE.EdgesGeometry(mesh.geometry, 28),
          new THREE.LineBasicMaterial({ color: edgeColor(color), transparent: true, opacity: 0.9 }),
        ),
      );
  }
}

const standard = (color, metalness = 0.15) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness });

/** A screw, threaded insert or magnet with its leading end at the origin, pointing along -Y. */
function fastenerObject({ kind, diameter, length }) {
  const group = new THREE.Group();
  const cylinder = (r, h, y, color) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32), standard(color));
    mesh.position.y = y;
    mesh.castShadow = true;
    group.add(mesh);
  };
  if (kind === "screw") {
    cylinder(diameter / 2, length, length / 2, 0x9aa0a6);
    cylinder(diameter * 0.95, diameter * 0.65, length + diameter * 0.32, 0x70777d);
  } else cylinder(diameter / 2, length, length / 2, kind === "magnet" ? 0xb9bfc5 : 0xc79a3a);
  return group;
}

function arrow(from, direction, length, size) {
  const group = new THREE.Group();
  const draw = (color, grow, order) => {
    const material = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true });
    const head = size * 3.4,
      shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(
          size * 0.55 + grow,
          size * 0.55 + grow,
          length - head + 2 * grow,
          20,
        ),
        material,
      ),
      cone = new THREE.Mesh(
        new THREE.ConeGeometry(size * 1.5 + 1.7 * grow, head + 2.8 * grow, 28),
        material,
      );
    shaft.position.y = (length - head) / 2;
    cone.position.y = length - head / 2 + 0.3 * grow;
    shaft.renderOrder = cone.renderOrder = order;
    group.add(shaft, cone);
  };
  draw(0xffffff, size * 0.3, 20);
  draw(ARROW, 0, 21);
  group.position.copy(from);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
  return group;
}

const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1, (i >> 1) & 1, (i >> 2) & 1]);
/** Bounding-box corners, in world space, of every visible mesh under `root`. */
function visiblePoints(root) {
  const points = [];
  const visit = (o) => {
    if (!o.visible) return;
    if (o.isMesh) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const { min, max } = o.geometry.boundingBox;
      for (const [x, y, z] of CORNERS)
        points.push(
          new THREE.Vector3(x ? max.x : min.x, y ? max.y : min.y, z ? max.z : min.z).applyMatrix4(
            o.matrixWorld,
          ),
        );
    }
    o.children.forEach(visit);
  };
  visit(root);
  return points;
}
const boundsOf = (root) => new THREE.Box3().setFromPoints(visiblePoints(root));

/**
 * Render the cover, every step and every part of the guide. Resolves to
 * {cover, steps: {id: url}, parts: {key: url}}, or null once `signal` aborts.
 */
export async function renderGuide({ p, steps, parts, colors, mesh, printed, signal }) {
  const design = {
    ...p,
    kerf: 0,
    cutouts: (p.cutouts || []).map((c) => ({ ...c, showModel: true })),
  };
  const electronics = await loadElectronics(design);
  if (signal?.aborted) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
  } catch {
    throw new Error("The guide needs WebGL to draw its pictures. Enable hardware acceleration.");
  }
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene(),
    pivot = new THREE.Group(),
    model = createModel(design, mesh, { showLid: true, electronics, printed });
  scene.add(pivot);
  pivot.add(model);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c2b4, 1.75));
  const sun = new THREE.DirectionalLight(0xffffff, 1.9),
    fill = new THREE.DirectionalLight(0xffffff, 0.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5;
  scene.add(sun, sun.target, fill, fill.target);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShadowMaterial({ opacity: 0.16 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const roles = new Map(parts.flatMap((part) => part.ids.map((id) => [id, part.role])));
  dress(model, roles, colors);
  model.updateMatrixWorld(true);
  const objects = new Map(),
    home = new Map();
  model.traverse((o) => {
    if (!o.userData.partId) return;
    objects.set(o.userData.partId, o);
    home.set(o, o.position.clone());
  });

  const show = (ids) => {
    const shown = new Set(ids);
    for (const [id, o] of objects) {
      o.visible = shown.has(id);
      o.position.copy(home.get(o));
    }
    pivot.quaternion.identity();
    scene.updateMatrixWorld(true);
  };
  /** Move a part by a world-space offset, whatever its parent's orientation. */
  const shift = (o, offset) => {
    const world = o.getWorldPosition(new THREE.Vector3()).add(offset);
    o.position.copy(o.parent.worldToLocal(world));
    o.updateMatrixWorld(true);
  };
  /** World direction out of a face of panel `id`: towards the case interior or away from it. */
  const faceNormal = (id, outside) => {
    const z = new THREE.Vector3().setFromMatrixColumn(objects.get(id).matrixWorld, 2).normalize();
    return z.multiplyScalar(
      mountDirection({ panel: id, mountSide: outside ? "outside" : "inside" }),
    );
  };

  const camera = new THREE.PerspectiveCamera(22, 1, 1, 100000);
  function shoot(
    width,
    height,
    { view = "front", floor = true, margin = 1.06, type = "image/png" } = {},
  ) {
    scene.updateMatrixWorld(true);
    const points = visiblePoints(pivot),
      box = new THREE.Box3().setFromPoints(points),
      centre = box.getCenter(new THREE.Vector3()),
      radius = Math.max(1, box.getSize(new THREE.Vector3()).length() / 2),
      back = new THREE.Vector3(...VIEWS[view]).normalize(),
      right = new THREE.Vector3(0, 1, 0).cross(back).normalize(),
      up = back.clone().cross(right);
    // Centre what is visible, then step back until every corner is inside the frame.
    const spread = (axis) => {
      const d = points.map((v) => v.clone().sub(centre).dot(axis));
      return (Math.min(...d) + Math.max(...d)) / 2;
    };
    const target = centre
      .clone()
      .addScaledVector(right, spread(right))
      .addScaledVector(up, spread(up));
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)),
      aspect = width / height;
    let distance = 0;
    for (const v of points) {
      const r = v.clone().sub(target);
      distance = Math.max(
        distance,
        r.dot(back) +
          margin * Math.max(Math.abs(r.dot(right)) / (tan * aspect), Math.abs(r.dot(up)) / tan),
      );
    }
    camera.aspect = aspect;
    camera.position.copy(target).addScaledVector(back, distance);
    camera.near = Math.max(0.5, distance - 3 * radius);
    camera.far = distance + 6 * radius;
    camera.lookAt(target);
    camera.updateProjectionMatrix();

    // The light follows the camera side so that the faces in view are lit.
    const side = view === "back" ? -1 : 1,
      low = view === "below" ? -1 : 1;
    sun.target.position.copy(centre);
    sun.position
      .copy(centre)
      .add(new THREE.Vector3(-0.3 * side, 2 * low, 0.75 * side).setLength(radius * 4));
    fill.target.position.copy(centre);
    fill.position
      .copy(centre)
      .add(new THREE.Vector3(side, 0.2 * low, 0.1 * side).setLength(radius * 4));
    const lens = sun.shadow.camera;
    lens.left = lens.bottom = -radius * 1.25;
    lens.right = lens.top = radius * 1.25;
    lens.near = radius;
    lens.far = radius * 9;
    lens.updateProjectionMatrix();
    sun.shadow.normalBias = radius * 0.004;
    sun.shadow.bias = -0.0004;
    ground.visible = floor && view !== "below";
    ground.position.set(centre.x, box.min.y - 0.05, centre.z);
    ground.scale.setScalar(radius * 12);
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL(type);
  }

  const extras = [];
  const clearExtras = () => {
    for (const o of extras.splice(0)) {
      pivot.remove(o);
      disposeModel(o);
    }
  };
  const addExtra = (o) => {
    extras.push(o);
    pivot.add(o);
  };

  function drawStep(step) {
    show([...step.placed, ...step.adds.flatMap((a) => a.ids)]);
    const normal = step.focus && faceNormal(step.focus.panel, step.focus.outside);
    const moves = [];
    for (const { ids, offset, lift } of step.adds) {
      const by = lift
        ? normal.clone().multiplyScalar(lift)
        : offset && new THREE.Vector3(...offset);
      const moved = ids.map((id) => objects.get(id)).filter(Boolean);
      if (!by || !moved.length) continue;
      // A part travels with its panel; only move what is not carried along.
      const roots = moved.filter((o) => !moved.includes(o.parent));
      roots.forEach((o) => shift(o, by));
      moves.push({ roots, by });
    }
    scene.updateMatrixWorld(true);
    const size = boundsOf(pivot).getSize(new THREE.Vector3()).length() * 0.0085;
    for (const { roots, by } of moves) {
      const box = new THREE.Box3();
      roots.forEach((o) => box.union(boundsOf(o)));
      if (box.isEmpty()) continue;
      const length = Math.max(size * 6, Math.min(by.length() * 0.62, size * 16)),
        direction = by.clone().negate().normalize();
      addExtra(
        arrow(
          box.getCenter(new THREE.Vector3()).addScaledVector(direction, by.length() * 0.12),
          direction,
          length,
          size,
        ),
      );
    }
    const down = new THREE.Vector3(0, -1, 0);
    for (const f of step.fasteners) {
      const direction = new THREE.Vector3(...f.direction),
        target = new THREE.Vector3(...f.at),
        start = target.clone().addScaledVector(direction, -f.distance),
        object = fastenerObject(f);
      object.position.copy(start);
      object.quaternion.setFromUnitVectors(down, direction);
      addExtra(object);
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([start, target]),
        new THREE.LineDashedMaterial({ color: ARROW, dashSize: size * 1.4, gapSize: size }),
      );
      line.computeLineDistances();
      addExtra(line);
    }
    // A loose panel lies on the table with the side being worked on facing up.
    if (normal) pivot.quaternion.setFromUnitVectors(normal, new THREE.Vector3(0, 1, 0));
    const url = shoot(1200, 1200, { view: step.view });
    clearExtras();
    return url;
  }

  function drawPart(part) {
    const id = part.ids.find((x) => objects.has(x));
    if (!part.pictured || !id) return null;
    const object = objects.get(id),
      parent = object.parent;
    show(part.key === "lid" ? part.ids : [id]);
    if (part.panel) {
      const outside = ["lid", "front", "back", "left", "right"].includes(part.panel);
      pivot.quaternion.setFromUnitVectors(
        faceNormal(part.panel, outside),
        new THREE.Vector3(0, 1, 0),
      );
    }
    // Components hang on their panel; lift them out so that they show without it.
    const nested = parent !== model;
    if (nested) model.attach(object);
    const url = shoot(360, 280, { margin: 1.1 });
    if (nested) {
      pivot.quaternion.identity();
      scene.updateMatrixWorld(true);
      parent.attach(object);
    }
    return url;
  }

  // Let the page stay responsive between pictures.
  const pause = () => new Promise((resolve) => setTimeout(resolve));
  const images = { cover: null, steps: {}, parts: {} };
  try {
    show(objects.keys());
    images.cover = shoot(1800, 1350, { margin: 1.16 });
    for (const step of steps) {
      await pause();
      if (signal?.aborted) return null;
      images.steps[step.id] = drawStep(step);
    }
    for (const part of parts) {
      await pause();
      if (signal?.aborted) return null;
      const url = drawPart(part);
      if (url) images.parts[part.key] = url;
    }
    if (renderer.getContext().isContextLost())
      throw new Error("The 3D graphics context was lost. Please try again.");
    return images;
  } finally {
    clearExtras();
    disposeModel(scene);
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
