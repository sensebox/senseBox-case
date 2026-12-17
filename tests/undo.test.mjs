import test from "node:test";
import assert from "node:assert/strict";
import {
  HISTORY_LIMIT,
  MERGE_MS,
  emptyHistory,
  record,
  redoStep,
  undoStep,
} from "../src/project/useUndoable.js";

test("undo and redo walk back and forth through design changes", () => {
  let h = emptyHistory();
  h = record(h, "a", 0);
  h = record(h, "b", 10 * MERGE_MS);
  let step = undoStep(h, "c");
  assert.equal(step.value, "b");
  step = undoStep(step.history, step.value);
  assert.equal(step.value, "a");
  assert.equal(undoStep(step.history, step.value), null);
  step = redoStep(step.history, step.value);
  assert.equal(step.value, "b");
  step = redoStep(step.history, step.value);
  assert.equal(step.value, "c");
  assert.equal(redoStep(step.history, step.value), null);
});

test("a new change after undoing drops the redo steps", () => {
  let h = record(emptyHistory(), "a", 0);
  const back = undoStep(h, "b");
  h = record(back.history, back.value, 10 * MERGE_MS);
  assert.deepEqual(h.future, []);
  assert.equal(undoStep(h, "c").value, "a");
});

test("rapid changes such as a drag undo as one step, and history is capped", () => {
  let h = emptyHistory();
  for (let i = 0; i < 20; i++) h = record(h, i, i * (MERGE_MS / 4));
  assert.deepEqual(h.past, [0]);
  // Undoing ends the merge, so the next change is its own step again.
  const back = undoStep(h, 20);
  assert.equal(record(back.history, back.value, back.history.at + 1).past.length, 1);
  let long = emptyHistory();
  for (let i = 0; i < HISTORY_LIMIT + 10; i++) long = record(long, i, i * 10 * MERGE_MS);
  assert.equal(long.past.length, HISTORY_LIMIT);
  assert.equal(long.past[0], 10);
});
