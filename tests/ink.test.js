import test from "node:test";
import assert from "node:assert/strict";
import { InkDocument, MAX_POINTS } from "../src/ink.js";
const stroke = (x, points = 1) => ({
  tool: "pen",
  color: "#123456",
  width: 4,
  points: Array.from({ length: points }, (_, i) => [x, i, 0.5]),
});
const xs = (ink) => ink.strokes.map((s) => s.points[0][0]);

test("strokes undo and redo in order and keep the point count", () => {
  const ink = new InkDocument([stroke(1, 3)]);
  ink.begin(stroke(2, 2));
  assert.equal(ink.pointCount, 5);
  ink.undo();
  ink.undo();
  assert.equal(ink.pointCount, 0);
  assert.equal(ink.undo(), false);
  ink.redo();
  ink.redo();
  assert.deepEqual(xs(ink), [1, 2]);
  assert.equal(ink.pointCount, 5);
  assert.equal(ink.redo(), false);
});
test("clear and import are single undo steps between strokes", () => {
  const ink = new InkDocument([stroke(1), stroke(2)]);
  ink.replaceAll([]);
  ink.begin(stroke(3));
  ink.replaceAll([stroke(4), stroke(5)]);
  const history = [];
  while (ink.replacements.length) {
    ink.undo();
    history.push(xs(ink));
  }
  assert.deepEqual(history, [[3], [], [1, 2]]);
  while (ink.redo());
  assert.deepEqual(xs(ink), [4, 5]);
  assert.equal(ink.pointCount, 2);
});
test("a new stroke drops redo, a cancelled one gives it back", () => {
  const ink = new InkDocument([stroke(1), stroke(2)]);
  ink.undo();
  const accidental = stroke(9, 4);
  ink.begin(accidental);
  assert.equal(ink.canRedo, false);
  ink.cancel(accidental);
  assert.equal(ink.pointCount, 1);
  ink.redo();
  assert.deepEqual(xs(ink), [1, 2]);
});
test("points stop at the limit and reshaping keeps the count exact", () => {
  const ink = new InkDocument();
  const open = stroke(1, 10);
  ink.begin(open);
  ink.reshape(open, open.points.slice(0, 2));
  assert.equal(ink.pointCount, 2);
  ink.pointCount = MAX_POINTS;
  assert.equal(ink.isFull, true);
  assert.equal(ink.extend(open, [0, 0, 0.5]), false);
  assert.equal(open.points.length, 2);
});
