import { holders, holderMesh, holderDefinition } from "./mcuHolder.js";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { panelThickness, isPrintedPanel } from "./thickness.js";
import { bossSettings } from "./mountingBosses.js";
import { boardModel } from "./electronics.js";
import { enclosureType, enclosures } from "./enclosures.js";
import { interiorSide, mountDirection } from "./mountSide.js";
import { drawnFace, mirrorAxis } from "./panelFaces.js";
import { cornerDimensions, transformCornerVertex, wallInterior, wallOutside } from "./corner.js";
import * as THREE from "three";
import { panels } from "./geometry.js";

// Local panel X is horizontal, local Y is upward (SVG Y is downward).
export function panelShape(q) {
  const shape = new THREE.Shape(q.outline.map(([x, y]) => new THREE.Vector2(x, -y)));
  for (const c of q.holes) {
    const hole = new THREE.Path();
    hole.absarc(c.x, -c.y, c.r, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }
  for (const r of q.rects) {
    const hole = new THREE.Path(),
      x = r.x,
      y = -r.y,
      w = r.w,
      h = r.h,
      rad = Math.min(r.r, w / 2, h / 2);
    hole.moveTo(x + rad, y);
    hole.lineTo(x + w - rad, y);
    hole.quadraticCurveTo(x + w, y, x + w, y - rad);
    hole.lineTo(x + w, y - h + rad);
    hole.quadraticCurveTo(x + w, y - h, x + w - rad, y - h);
    hole.lineTo(x + rad, y - h);
    hole.quadraticCurveTo(x, y - h, x, y - h + rad);
    hole.lineTo(x, y - rad);
    hole.quadraticCurveTo(x, y, x + rad, y);
    shape.holes.push(hole);
  }
  for (const cut of q.customCuts || []) {
    const hole = new THREE.Path(cut.points.map(([x, y]) => new THREE.Vector2(x, -y)));
    hole.closePath();
    shape.holes.push(hole);
  }
  return shape;
}
export function panelGeometry(q, p) {
  return new THREE.ExtrudeGeometry(panelShape(q), {
    depth: panelThickness(p, q),
    bevelEnabled: false,
    curveSegments: 24,
    steps: 1,
  });
}
export function disposeModel(group) {
  group.traverse((o) => {
    o.geometry?.dispose();
    if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
    else o.material?.dispose();
  });
  group.clear();
}
export function createModel(
  p,
  triangles,
  { explode = false, showLid = false, electronics = null, printed = null } = {},
) {
  const cd = cornerDimensions(p);
  const group = new THREE.Group(),
    e = explode && !p.fullPrint ? Math.max(12, p.thickness * 3) : 0;
  const horizontal = [
      [1, 0, 0],
      [0, 0, 1],
      [0, 1, 0],
    ],
    long = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, -1],
    ],
    short = [
      [0, 0, -1],
      [0, 1, 0],
      [1, 0, 0],
    ],
    // The lid's drawing shows its inner face, seen from inside the case (see
    // panelFaces.js). From above it appears mirrored left to right, with the
    // drawing's top edge at the back of the case.
    lidBasis = [
      [-1, 0, 0],
      [0, 0, -1],
      [0, 1, 0],
    ];
  for (const q of panels({ ...p, kerf: 0 })) {
    if (q.id === "lid" && !showLid) continue;
    let basis, origin;
    if (q.level) {
      basis = horizontal;
      origin = [0, q.elevation + e, 0];
    } else if (q.id === "base") {
      basis = horizontal;
      origin = [0, -p.thickness - e, 0];
    } else if (q.id === "lid") {
      basis = lidBasis;
      origin = [mirrorAxis(q), p.height + e * 2, -p.depth];
    } else if (q.id === "front") {
      basis = long;
      origin = [cd.setback, p.height, e - wallOutside(p, q.id)];
    } else if (q.id === "back") {
      basis = long;
      origin = [cd.setback, p.height, -p.depth + wallInterior(p, q.id) - e];
    } else if (q.id === "left") {
      basis = short;
      origin = [wallOutside(p, q.id) - e, p.height, -cd.setback];
    } else if (q.id === "right") {
      basis = short;
      origin = [p.width - wallInterior(p, q.id) + e, p.height, -cd.setback];
    } else {
      const start = q.origin;
      if (q.axis === "x") {
        basis = short;
        origin = [q.at - p.divThickness / 2, p.divHeight + e, -start];
      } else {
        basis = long;
        origin = [start, p.divHeight + e * 1.5, -q.at + p.divThickness / 2];
      }
    }
    const geometry = isPrintedPanel(p, q) ? null : panelGeometry(q, p),
      material = isPrintedPanel(p, q)
        ? null
        : new THREE.MeshStandardMaterial({
            color: q.axis ? 0xffdd35 : 0x62a044,
            roughness: 0.7,
            metalness: 0,
            side: THREE.DoubleSide,
          });
    const object = isPrintedPanel(p, q) ? new THREE.Group() : new THREE.Mesh(geometry, material);
    object.name = q.name;
    object.userData.partId = q.id;
    // Lets the 3D editor map pointer rays onto panel coordinates.
    object.userData.panel = { q, thickness: panelThickness(p, q) };
    const m = new THREE.Matrix4().makeBasis(...basis.map((v) => new THREE.Vector3(...v))),
      handedness = Math.sign(m.determinant());
    m.setPosition(...origin);
    object.applyMatrix4(m);
    if (!isPrintedPanel(p, q))
      object.add(
        new THREE.LineSegments(
          new THREE.EdgesGeometry(geometry, 25),
          new THREE.LineBasicMaterial({
            color: q.axis ? 0x9b8000 : 0x46752f,
            transparent: true,
            opacity: 0.65,
          }),
        ),
      );
    if ((p.printedPanels || p.mixedWalls || q.level) && printed?.panels?.[q.id]) {
      const data = printed.panels[q.id],
        side = ["lid", "back", "right"].includes(q.id) ? -1 : 1,
        thickness = panelThickness(p, q);
      const positions = data.positions.slice(),
        indices = data.indices.slice(),
        // Printed solids use the outside view; mirror the lid back to its drawing.
        flipX = drawnFace(q) === "inner",
        axis = mirrorAxis(q);
      for (let i = 0; i < positions.length; i += 3) {
        if (flipX) positions[i] = axis - positions[i];
        positions[i + 1] *= -1;
        positions[i + 2] = side > 0 ? positions[i + 2] : thickness - positions[i + 2];
      }
      if (side > 0 !== flipX)
        for (let i = 0; i < indices.length; i += 3)
          [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setIndex(new THREE.BufferAttribute(indices, 1));
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.MeshStandardMaterial({ color: q.axis ? 0xffdd35 : 0x62a044, roughness: 0.7 }),
      );
      mesh.name = "Printed " + q.name;
      object.add(mesh);
    }
    if (q.id === "base" && !(p.printedPanels || p.fullPrint))
      for (const holder of holders(p)) {
        const data = holderMesh(),
          positions = data.positions;
        for (let i = 1; i < positions.length; i += 3) positions[i] *= -1;
        const indices = data.indices;
        for (let i = 0; i < indices.length; i += 3)
          [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        geometry.setIndex(new THREE.BufferAttribute(indices, 1));
        geometry.computeVertexNormals();
        const rails = new THREE.Mesh(
          geometry,
          new THREE.MeshStandardMaterial({ color: 0x00b4e4, roughness: 0.7 }),
        );
        rails.name = holderDefinition.name;
        rails.userData.partId = "holder-" + holder.id;
        rails.position.set(holder.x, -holder.y, p.thickness);
        rails.rotation.z = (-holder.rotation * Math.PI) / 180;
        object.add(rails);
      }
    if (electronics)
      for (const cutout of (p.cutouts || []).filter(
        (c) => c.panel === q.id && boardModel(c) && c.showModel !== false,
      )) {
        const model = boardModel(cutout),
          source =
            electronics[model.id] ||
            (model.id === "mcu-s2" && electronics.isBufferGeometry ? electronics : null);
        if (!source) continue;
        const board = new THREE.Mesh(
          source.clone(),
          new THREE.MeshStandardMaterial({
            color: 0x23766b,
            roughness: 0.7,
            side: THREE.DoubleSide,
          }),
        );
        board.name = model.name;
        board.userData.partId = "board-" + cutout.id;
        // Inside or outside: the board stands off the face on its mounting side.
        const side = mountDirection(cutout);
        board.position.set(
          cutout.x,
          -cutout.y,
          (side > 0 ? panelThickness(p, q) : 0) +
            side *
              ((isPrintedPanel(p, q) ? bossSettings(cutout)?.height : undefined) ??
                cutout.standoff ??
                3),
        );
        board.rotation.z = (-cutout.rotation * Math.PI) / 180;
        // Rotate about the model's mounting centre, after the cutout orientation.
        for (const axis of ["X", "Y", "Z"])
          if (cutout["modelRotation" + axis])
            board["rotate" + axis]((cutout["modelRotation" + axis] * Math.PI) / 180);
        // Face the components away from the panel, and mirror the board back across
        // its own X axis wherever the panel frame or the prepared geometry is mirrored.
        board.scale.set(side * handedness * (source.userData.handedness ?? 1), 1, side);
        object.add(board);
      }
    // Blind magnet pockets on sheet panels: a dark disc on the face they open
    // from. Printed panels show the real pockets in their generated geometry.
    if (q.pockets?.length && !isPrintedPanel(p, q)) {
      const side = interiorSide(q.id),
        thickness = panelThickness(p, q),
        material = new THREE.MeshBasicMaterial({ color: 0x2b3a2b, side: THREE.DoubleSide });
      for (const c of q.pockets) {
        const disc = new THREE.Mesh(new THREE.CircleGeometry(c.r, 32), material),
          inner = c.face === "inner";
        // Panel interior lies towards +Z on side 1 panels and towards -Z otherwise.
        disc.position.set(c.x, -c.y, inner === side > 0 ? thickness + 0.05 : -0.05);
        disc.name = "Magnet pocket";
        object.add(disc);
      }
    }
    // Magnet-mounted enclosures sit on the face of their side, display facing away.
    for (const c of enclosures(p).filter((c) => c.panel === q.id && c.showModel !== false)) {
      const e = enclosureType(c.type),
        shell = electronics?.[e.model];
      if (shell?.isBufferGeometry) {
        const side = mountDirection(c),
          mesh = new THREE.Mesh(
            shell.clone(),
            new THREE.MeshStandardMaterial({ color: 0x3f86b5, roughness: 0.6 }),
          );
        mesh.name = e.name;
        mesh.userData.partId = "board-" + c.id;
        mesh.position.set(c.x, -c.y, side > 0 ? panelThickness(p, q) : 0);
        mesh.rotation.z = (-c.rotation * Math.PI) / 180;
        // STL Y follows panel Y (SVG down) so the magnets match the pockets;
        // X is mirrored back wherever that would leave the part mirrored.
        mesh.scale.set(-side * handedness, -1, side);
        object.add(mesh);
      }
    }
    group.add(object);
  }
  if (p.fullPrint) {
    for (const [id, data] of Object.entries(printed || {})) {
      if (!data || !["body", "lid"].includes(id) || (id === "lid" && !showLid)) continue;
      const geometry = new THREE.BufferGeometry();
      const positions = new Float32Array(data.positions.length);
      const offset =
        id === "body" ? -p.thickness : p.height + (explode ? Math.max(24, p.thickness * 6) : 0);
      for (let i = 0; i < positions.length; i += 3) {
        positions[i] = data.positions[i];
        positions[i + 1] =
          id === "lid"
            ? p.thickness - data.positions[i + 2] + offset
            : data.positions[i + 2] + offset;
        // The lid solid uses the outside view and prints inner face up; turned
        // over onto the case, its top edge is at the back.
        positions[i + 2] = id === "lid" ? data.positions[i + 1] - p.depth : -data.positions[i + 1];
      }
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setIndex(new THREE.BufferAttribute(data.indices.slice(), 1));
      geometry.computeVertexNormals();
      const object = new THREE.Mesh(
        geometry,
        new THREE.MeshStandardMaterial({ color: 0x62a044, roughness: 0.7, flatShading: true }),
      );
      object.name = id === "body" ? "Printed body" : "Printed lid";
      object.userData.partId = "solid-" + id;
      group.add(object);
    }
    // Invisible panel anchors carry the electronics, including a lifted lid.
    if (explode) {
      const lid = group.children.find((o) => o.name === "Lid");
      if (lid) lid.position.y += Math.max(24, p.thickness * 6);
    }
    return group;
  }
  if (p.laserOnly) return group;
  for (let corner = 0; corner < 4; corner++) {
    if (printed?.levelCorner) {
      const data = printed.levelCorner,
        positions = data.positions.slice(),
        indices = data.indices.slice();
      for (let i = 0; i < positions.length; i += 3) {
        const x = positions[i],
          y = positions[i + 1],
          z = positions[i + 2];
        positions[i] = corner % 2 ? p.width - x : x;
        positions[i + 1] = z;
        positions[i + 2] = -(corner > 1 ? p.depth - y : y);
      }
      if (!!(corner % 2) !== corner > 1)
        for (let i = 0; i < indices.length; i += 3)
          [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      g.setIndex(new THREE.BufferAttribute(indices, 1));
      g.computeVertexNormals();
      const crisp = toCreasedNormals(g, Math.PI / 6);
      if (crisp !== g) g.dispose();
      const object = new THREE.Mesh(
        crisp,
        new THREE.MeshStandardMaterial({ color: 0x00b4e4, roughness: 0.7 }),
      );
      object.name = "Corner " + (corner + 1);
      object.userData.partId = "corner-" + corner;
      group.add(object);
      continue;
    }
    const vertices = [];
    for (const triangle of triangles)
      for (let [x, y, z] of triangle) {
        [x, y, z] = transformCornerVertex(p, [x, y, z]);
        vertices.push(corner % 2 ? p.width - x : x, z, -(corner > 1 ? p.depth - y : y));
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    const crisp = toCreasedNormals(geometry, Math.PI / 6);
    if (crisp !== geometry) geometry.dispose();
    const cornerMesh = new THREE.Mesh(
      crisp,
      new THREE.MeshStandardMaterial({ color: 0x00b4e4, roughness: 0.55, side: THREE.DoubleSide }),
    );
    cornerMesh.name = `Corner ${corner + 1}`;
    cornerMesh.userData.partId = "corner-" + corner;
    group.add(cornerMesh);
  }
  return group;
}
