import test from "node:test";
import assert from "node:assert/strict";
import {
  fitCutoutView,
  moveShapes,
  resizeShape,
  alignShapes,
  centerShapes,
  selectionDimensions,
  editSelectionDimension,
} from "../src/cutouts/shapeEditing.js";
import { shapePoints } from "../src/cutouts/customCutout.js";
const rect = (patch = {}) => ({
  id: "a",
  kind: "rectangle",
  x: 0,
  y: 0,
  width: 20,
  height: 10,
  rotation: 0,
  ...patch,
});

test("fit view contains every rotated shape and remains usable for empty or tiny drawings", () => {
  for (const shapes of [
    [],
    [rect({ width: 0.1, height: 0.1 })],
    [rect({ x: -400, rotation: 47 }), rect({ id: "b", x: 200, y: 190, rotation: -80 })],
  ]) {
    const view = fitCutoutView(shapes);
    assert.ok(view.width >= 60);
    assert.ok(view.height > 0);
    for (const [x, y] of shapes.flatMap(shapePoints)) {
      assert.ok(x > view.x && x < view.x + view.width);
      assert.ok(y > view.y && y < view.y + view.height);
    }
  }
});

test("group dragging preserves offsets and clamps the entire selection at coordinate limits", () => {
  const shapes = [rect({ x: 9995 }), rect({ id: "b", x: 9990, y: 3 }), rect({ id: "c", x: 2 })];
  const moved = moveShapes(shapes, ["a", "b"], 20, -1.25);
  assert.equal(moved[0].x, 10000);
  assert.equal(moved[1].x, 9995);
  assert.equal(moved[1].y, 1.75);
  assert.equal(moved[2], shapes[2]);
  assert.equal(shapes[0].x, 9995);
  assert.deepEqual(moveShapes(shapes, [], 1, 1), shapes);
});

test("resize handles operate in rotated local coordinates and retain square and circle proportions", () => {
  const rotated = resizeShape(rect({ rotation: 90, x: 5, y: 8 }), { x: -5, y: 28 });
  assert.equal(rotated.width, 40);
  assert.equal(rotated.height, 20);
  assert.equal(rotated.x, 5);
  assert.equal(rotated.y, 8);
  for (const kind of ["square", "circle"]) {
    const s = resizeShape(rect({ kind, width: 10, height: 10 }), { x: 8.2, y: 4 }, true);
    assert.equal(s.width, 16);
    assert.equal(s.height, 16);
  }
  const tiny = resizeShape(rect(), { x: 0, y: 0 });
  assert.equal(tiny.width, 0.1);
  assert.equal(tiny.height, 0.1);
  assert.equal(resizeShape(rect(), { x: 2000, y: 2000 }).width, 1000);
});

test("alignment places selected centres on the same axis without changing dimensions or other shapes", () => {
  const shapes = [
    rect({ x: -5, y: 3 }),
    rect({ id: "b", x: 15, y: 11 }),
    rect({ id: "c", x: 50, y: 50 }),
  ];
  const horizontal = alignShapes(shapes, ["a", "b"], "x");
  assert.equal(horizontal[0].y, 7);
  assert.equal(horizontal[1].y, 7);
  assert.equal(horizontal[0].x, -5);
  const vertical = alignShapes(shapes, ["a", "b"], "y");
  assert.equal(vertical[0].x, 5);
  assert.equal(vertical[1].x, 5);
  assert.equal(vertical[0].width, 20);
  assert.equal(vertical[2], shapes[2]);
});

test("single selection dimensions retain local sizes and rotate their rulers with the shape", () => {
  const s = rect({ x: 4, y: 8, rotation: 90 }),
    d = selectionDimensions([s], ["a"], 3);
  assert.deepEqual(
    d.map((x) => x.value),
    [20, 10],
  );
  assert.ok(Math.abs(d[0].points[0][0] + 4) < 1e-8);
  assert.ok(Math.abs(d[0].points[0][1] + 2) < 1e-8);
  assert.ok(Math.abs(d[0].points[1][1] - 18) < 1e-8);
  assert.deepEqual(selectionDimensions([s], [], 3), []);
});

test("pair dimensions distinguish centre spacing, edge gaps, overlap and touching", () => {
  const shapes = [rect(), rect({ id: "b", x: 30, y: 4 })];
  assert.deepEqual(
    selectionDimensions(shapes, ["a", "b"], 3).map((d) => d.value),
    [30, 4],
  );
  const edges = selectionDimensions(shapes, ["a", "b"], 3, "edges");
  assert.deepEqual(
    edges.map((d) => [d.label, d.value]),
    [
      ["X gap", 10],
      ["Y overlap", 6],
    ],
  );
  const touching = [rect(), rect({ id: "b", x: 20, y: 10 })];
  assert.deepEqual(
    selectionDimensions(touching, ["a", "b"], 3, "edges").map((d) => d.value),
    [0, 0],
  );
  const contained = [rect(), rect({ id: "b", width: 4, height: 2 })];
  assert.deepEqual(
    selectionDimensions(contained, ["a", "b"], 3, "edges").map((d) => d.value),
    [4, 2],
  );
  assert.deepEqual(
    selectionDimensions(contained, ["a", "b"], 3).map((d) => d.value),
    [0, 0],
  );
});

test("spacing uses rotated bounding extents and does not depend on shape order", () => {
  const shapes = [rect({ rotation: 90 }), rect({ id: "b", x: 30, rotation: 90 })];
  const first = selectionDimensions(shapes, ["a", "b"], 3, "edges");
  assert.ok(Math.abs(first[0].value - 20) < 1e-8);
  assert.deepEqual(first, selectionDimensions([...shapes].reverse(), ["a", "b"], 3, "edges"));
  assert.deepEqual(selectionDimensions([...shapes, rect({ id: "c" })], ["a", "b", "c"], 3), []);
});

test("editing a local dimension preserves placement and keeps squares and circles proportional", () => {
  const shapes = [rect({ rotation: 37, x: 5, y: -3 }), rect({ id: "b" })];
  const resized = editSelectionDimension(shapes, ["a"], "height", 12.345);
  assert.deepEqual(resized[0], { ...shapes[0], height: 12.345 });
  assert.equal(resized[1], shapes[1]);
  for (const kind of ["square", "circle"]) {
    const result = editSelectionDimension(
      [rect({ kind, width: 10, height: 10 })],
      ["a"],
      "height",
      8.5,
    );
    assert.equal(result[0].width, 8.5);
    assert.equal(result[0].height, 8.5);
  }
  for (const value of [0, -1, 1001, NaN, Infinity])
    assert.throws(() => editSelectionDimension(shapes, ["a"], "width", value));
});

test("spacing edits anchor the first selected shape regardless of drawing order", () => {
  const shapes = [rect({ x: -30, y: 12 }), rect({ id: "b", x: 5, y: 7 })];
  const moved = editSelectionDimension(shapes, ["b", "a"], "x", 20);
  assert.equal(moved[1], shapes[1]);
  assert.equal(moved[0].x, -15);
  assert.equal(moved[0].y, 12);
  assert.equal(selectionDimensions(moved, ["a", "b"], 3)[0].value, 20);
  const coincident = editSelectionDimension([rect(), rect({ id: "b" })], ["a", "b"], "y", 8);
  assert.equal(coincident[1].y, 8);
});

test("edge spacing edits invert measured gaps and overlaps on rotated shapes", () => {
  for (const x of [-35, -8, 8, 35]) {
    const shapes = [rect({ rotation: 31, kind: "triangle" }), rect({ id: "b", rotation: 65, x })];
    const dimension = selectionDimensions(shapes, ["a", "b"], 3, "edges")[0];
    const target = dimension.label === "X overlap" ? 3 : 12;
    const result = editSelectionDimension(shapes, ["a", "b"], "x", target, "edges");
    assert.equal(result[0], shapes[0]);
    assert.ok(
      Math.abs(selectionDimensions(result, ["a", "b"], 3, "edges")[0].value - target) < 1e-8,
    );
  }
  const contained = [rect(), rect({ id: "b", width: 4, height: 2 })];
  assert.deepEqual(editSelectionDimension(contained, ["a", "b"], "x", 4, "edges"), contained);
  const reduced = editSelectionDimension(contained, ["a", "b"], "x", 2, "edges");
  assert.equal(selectionDimensions(reduced, ["a", "b"], 3, "edges")[0].value, 2);
  assert.throws(() => editSelectionDimension(contained, ["a", "b"], "x", 5, "edges"), /Overlap/);
  assert.throws(() => editSelectionDimension(contained, ["a", "b"], "x", -1), /zero/);
  assert.throws(() => editSelectionDimension(contained, ["a", "b"], "x", 10001), /limits/);
});

test("centering moves the selection as a group onto the panel centre", () => {
  const shapes = [
    rect({ id: "a", x: 10, y: 10 }),
    rect({ id: "b", x: 30, y: 20 }),
    rect({ id: "c", x: 5, y: 5 }),
  ];
  const both = centerShapes(shapes, ["a", "b"], { x: 50, y: 40 });
  assert.deepEqual([both[0].x, both[0].y, both[1].x, both[1].y], [40, 35, 60, 45]);
  assert.equal(both[2], shapes[2]);
  const horizontal = centerShapes(shapes, ["a"], { x: 50, y: 40 }, "x");
  assert.deepEqual([horizontal[0].x, horizontal[0].y], [50, 10]);
  const vertical = centerShapes(shapes, ["a"], { x: 50, y: 40 }, "y");
  assert.deepEqual([vertical[0].x, vertical[0].y], [10, 40]);
  assert.equal(centerShapes(shapes, [], { x: 0, y: 0 }), shapes);
});
