import test from "node:test";
import assert from "node:assert/strict";
import { imageFrame, inkBounds, straightLine } from "../src/geometry.js";
import { TouchPan, isScrollGesture } from "../src/pan.js";

test("lines snap near level and upright, and keep other angles", () => {
  assert.deepEqual(straightLine([0, 0, 0.2], [100, 5, 0.6]), [
    [0, 0, 0.6],
    [100, 0, 0.6],
  ]);
  assert.deepEqual(straightLine([0, 0, 0.5], [-4, -100, 0.5])[1], [0, -100, 0.5]);
  assert.deepEqual(straightLine([0, 0, 0.5], [50, 50, 0.5])[1], [50, 50, 0.5]);
});
test("ink bounds ignore the eraser and are null without ink", () => {
  const eraser = { tool: "eraser", width: 24, points: [[900, 900, 1]] };
  const pen = { tool: "pen", width: 4, points: [[10, 20, 1]] };
  assert.equal(inkBounds([]), null);
  assert.equal(inkBounds([eraser]), null);
  assert.deepEqual(inkBounds([pen, eraser]), {
    left: 6,
    top: 16,
    right: 14,
    bottom: 24,
  });
});
test("images of very long pages shrink to the canvas limits", () => {
  const small = imageFrame({ left: 0, top: 0, right: 100, bottom: 50 });
  assert.deepEqual(small, { x: -24, y: -24, width: 148, height: 98, scale: 2 });
  const long = imageFrame({ left: 0, top: 0, right: 1000, bottom: 60000 });
  assert.ok(long.height * long.scale <= 8192);
  const large = imageFrame({ left: 0, top: 0, right: 5000, bottom: 5000 });
  assert.ok(large.width * large.height * large.scale ** 2 <= 12_000_001);
});
test("finger scrolling follows the middle of the fingers until all lift", () => {
  const pan = new TouchPan();
  const at = (pointerId, clientX, clientY) => ({ pointerId, clientX, clientY });
  pan.land(at(1, 0, 0));
  assert.equal(pan.move(at(1, 0, 10)), null);
  pan.land(at(2, 100, 10));
  pan.active = true;
  assert.deepEqual(pan.move(at(1, 0, 30)), [0, 10]);
  assert.equal(pan.move(at(7, 5, 5)), null);
  pan.lift(at(1));
  assert.equal(pan.active, true);
  pan.lift(at(2));
  assert.equal(pan.active, false);
  assert.equal(isScrollGesture(1000, 1100), true);
  assert.equal(isScrollGesture(1000, 2000), false);
});
