import test from "node:test";
import assert from "node:assert/strict";
import { PortableCanvas } from "../src/widget.js";
import { InkDocument } from "../src/ink.js";
import { InkRenderer } from "../src/render.js";
import { TouchPan } from "../src/pan.js";
const stroke = {
  tool: "pen",
  color: "#123456",
  width: 4,
  points: [[1, 2, 0.5]],
};
function instance(store) {
  const c = Object.create(PortableCanvas.prototype);
  Object.assign(c, {
    store,
    key: "page:a",
    ink: new InkDocument([structuredClone(stroke)]),
    pan: new TouchPan(),
    revision: 1,
    savedRevision: 0,
    version: 0,
    queue: Promise.resolve(),
    settings: {},
    panel: { hidden: true },
    showHint(name) {
      this.hint = name;
    },
    hideHint() {
      this.hint = null;
    },
    status(text) {
      this.lastStatus = text;
    },
  });
  return c;
}
test("save remains dirty when edits arrive during transaction, then queued save commits newest revision", async () => {
  let release;
  const writes = [];
  const c = instance({
    async save(key, strokes, version) {
      writes.push({ key, strokes, version });
      if (writes.length === 1) await new Promise((r) => (release = r));
      return version + 1;
    },
  });
  const first = c.save();
  await new Promise((r) => setImmediate(r));
  assert.equal(c.lastStatus, "Saving…");
  c.strokes[0].points.push([3, 4, 0.5]);
  c.revision++;
  release();
  assert.equal(await first, true);
  assert.equal(c.savedRevision, 1);
  assert.equal(c.lastStatus, "Unsaved changes");
  assert.equal(writes[0].strokes[0].points.length, 1);
  assert.equal(await c.save(), true);
  assert.equal(c.version, 2);
  assert.equal(c.savedRevision, 2);
  assert.equal(c.lastStatus, "Saved locally");
});
test("save failure preserves dirty state and blocks page switch", async () => {
  const c = instance({
    async save() {
      throw new Error("quota");
    },
  });
  c.finish = () => {};
  assert.equal(await c.setPage("page:b"), false);
  assert.equal(c.key, "page:a");
  assert.equal(c.strokes.length, 1);
  assert.equal(c.savedRevision, 0);
  assert.equal(c.loading, false);
  assert.match(c.lastStatus, /Not saved/);
});
test("mutating controls are guarded during page transitions", () => {
  const c = instance({});
  c.loading = true;
  c.ink.redoStack = [{ stroke }];
  c.undo();
  c.redo();
  c.clear();
  assert.equal(c.strokes.length, 1);
  assert.throws(() => c.import({}), /Wait/);
});
test("failed page load preserves previous key and strokes", async () => {
  const c = instance({
    async load() {
      throw new Error("unavailable");
    },
  });
  assert.equal(await c.load("page:b"), false);
  assert.equal(c.key, "page:a");
  assert.equal(c.strokes.length, 1);
});

test("same-key page requests cannot bypass a pending transition", async () => {
  const c = instance({});
  c.loading = true;
  assert.equal(await c.setPage("page:a"), false);
});

test("continuing a checkpointed stroke marks new points unsaved only once", () => {
  const c = instance({});
  c.savedRevision = c.revision;
  c.active = { id: 1, stroke: c.strokes[0] };
  c.frame = 1;
  c.coords = (event) => [event.x, 2, 0.5];
  const statuses = [];
  c.status = (text) => statuses.push(text);
  c.move({ pointerId: 1, x: 10, preventDefault() {} });
  c.move({ pointerId: 1, x: 20, preventDefault() {} });
  assert.deepEqual(statuses, ["Unsaved changes"]);
  assert.equal(c.revision, c.savedRevision + 2);
  assert.equal(c.active.stroke.points.length, 3);
});

test("opacity is applied once when compositing a stroke mask and reset afterward", () => {
  const c = Object.create(InkRenderer.prototype);
  c.mask = {};
  const calls = [];
  const context = {
    setTransform() {},
    drawImage() {
      calls.push({
        alpha: this.globalAlpha,
        operation: this.globalCompositeOperation,
      });
    },
  };
  c.composite(context, { ...stroke, opacity: 0.35 });
  c.composite(context, { ...stroke, tool: "eraser", opacity: 0.2 });
  assert.deepEqual(calls, [
    { alpha: 0.35, operation: "source-over" },
    { alpha: 1, operation: "destination-out" },
  ]);
  assert.equal(context.globalAlpha, 1);
  assert.equal(context.globalCompositeOperation, "source-over");
});

test("invalid optional brush fields reject before replacing existing work", () => {
  const c = instance({});
  const before = structuredClone(c.strokes);
  assert.throws(() =>
    c.import({
      format: "portable-canvas",
      version: 1,
      strokes: [{ ...stroke, opacity: Infinity }],
    }),
  );
  assert.deepEqual(c.strokes, before);
  assert.equal(c.revision, 1);
});

test("status text follows the page language while hosts always get English", async () => {
  const { resolveLocale, statusText, TEXT } = await import("../src/messages.js");
  assert.equal(resolveLocale(undefined, "ko-KR"), "ko");
  assert.equal(resolveLocale(undefined, "kok"), "en");
  assert.equal(resolveLocale("en", "ko"), "en");
  assert.equal(resolveLocale("fr", ""), "en");
  const conflict = { state: "save-failed", reason: "conflict" };
  assert.equal(statusText("en", "Not saved: x", conflict), "Not saved: x");
  assert.match(statusText("ko", "Not saved: x", conflict), /다른 창/);
  assert.deepEqual(Object.keys(TEXT.ko), Object.keys(TEXT.en));
});

test("a pen stroke ends finger scrolling by a palm that landed first", () => {
  const c = instance({});
  const scrolled = [];
  globalThis.window = { scrollBy: (by) => scrolled.push(by) };
  Object.assign(c, {
    enabled: true,
    mode: "document",
    tool: "pen",
    settings: { input: "pen", tools: { pen: { width: 4 } } },
    canvas: { setPointerCapture() {} },
    renderer: { drawActive() {} },
    present() {},
    changed() {},
    frame: 1,
    coords: (event) => [event.clientX, event.clientY, 0.5],
  });
  const event = (pointerType, pointerId, clientX, clientY) => ({
    pointerType,
    pointerId,
    clientX,
    clientY,
    button: 0,
    timeStamp: 0,
    preventDefault() {},
  });
  c.down(event("touch", 1, 700, 650));
  c.move(event("touch", 1, 700, 640));
  assert.equal(scrolled.length, 1, "one finger scrolls before the pen lands");
  c.down(event("pen", 2, 400, 400));
  c.move(event("touch", 1, 710, 600));
  c.move(event("pen", 2, 440, 400));
  c.move(event("touch", 1, 720, 560));
  assert.equal(scrolled.length, 1);
  assert.deepEqual(c.active.stroke.points, [
    [400, 400, 0.5],
    [440, 400, 0.5],
  ]);
  delete globalThis.window;
});

test("two fingers scroll where the first one cannot start a stroke", () => {
  const event = (pointerId, clientY, timeStamp) => ({
    pointerType: "touch",
    pointerId,
    clientX: pointerId * 100,
    clientY,
    button: 0,
    timeStamp,
    preventDefault() {},
  });
  const drag = (ink, tool, landings) => {
    const c = instance({});
    let scrolled = 0;
    globalThis.window = { scrollBy: ({ top }) => (scrolled += top) };
    Object.assign(c, { ink, tool, enabled: true, mode: "document" });
    c.settings = { input: "all", tools: { [tool]: {} } };
    landings.forEach((time, index) => c.down(event(index + 1, 600, time)));
    landings.forEach((_, index) => c.move(event(index + 1, 560, 900)));
    landings.forEach((_, index) => c.up(event(index + 1, 560, 900)));
    delete globalThis.window;
    assert.equal(c.pan.active, false);
    return scrolled;
  };
  const full = Object.assign(new InkDocument([structuredClone(stroke)]), {
    pointCount: Infinity,
  });
  assert.equal(full.isFull, true);
  assert.equal(drag(new InkDocument(), "eraser", [0, 60]), 40);
  assert.equal(drag(full, "pen", [0, 60]), 40);
  assert.equal(drag(new InkDocument(), "eraser", [0, 400]), 0);
  // A hand that rested before does not take the gesture from two new fingers.
  assert.ok(drag(new InkDocument(), "eraser", [0, 400, 460]) > 0);
});

test("a resting finger does not turn the next quick strokes into scrolling", () => {
  const c = instance({});
  Object.assign(c, {
    enabled: true,
    mode: "document",
    tool: "pen",
    settings: { input: "all", tools: { pen: { width: 4 } } },
    canvas: { setPointerCapture() {} },
    renderer: { drawActive() {}, extendActive() {}, commitActive() {} },
    present() {},
    changed() {},
    coords: () => [1, 1, 0.5],
  });
  const event = (pointerId, timeStamp) => ({
    pointerType: "touch",
    pointerId,
    clientX: 0,
    clientY: 0,
    button: 0,
    timeStamp,
    preventDefault() {},
  });
  c.frame = 1;
  c.down(event(1, 0));
  c.down(event(2, 400));
  c.up(event(1, 500));
  const before = c.strokes.length;
  c.down(event(3, 700));
  c.up(event(3, 750));
  c.down(event(4, 800));
  assert.equal(c.pan.active, false);
  assert.equal(c.strokes.length, before + 2);
});

test("background saves leave a conflict alone and retry other failures quietly", async () => {
  let reason = "conflict",
    writes = 0;
  const c = instance({
    async save() {
      writes++;
      throw Object.assign(new Error("no"), { reason });
    },
  });
  const states = [];
  c.status = (_text, detail) => {
    states.push(detail.state);
    c.statusState = detail.state;
    c.statusReason = detail.reason;
  };
  await c.checkpoint();
  await c.checkpoint();
  assert.equal(writes, 1);
  assert.deepEqual(states, ["saving", "save-failed"]);
  reason = undefined;
  await c.save();
  await c.checkpoint();
  assert.equal(writes, 3);
  assert.deepEqual(states.slice(2), ["saving", "save-failed", "save-failed"]);
});

test("lifting the pen keeps the width of a light straight line", () => {
  const c = instance({});
  c.active = { stroke: { points: [[0, 0, 0.2]] } };
  c.ink = new InkDocument([c.active.stroke]);
  c.edited = () => {};
  c.coords = (e) => [e.x, 0, e.pressure || 0.5];
  c.stretchLine({ x: 50, pressure: 0.2 });
  c.stretchLine({ x: 60, pressure: 0 });
  assert.deepEqual(c.active.stroke.points, [
    [0, 0, 0.2],
    [60, 0, 0.2],
  ]);
});

test("a finger that cannot draw is told why until a stylus is used", () => {
  const c = instance({});
  Object.assign(c, {
    enabled: true,
    mode: "viewport",
    tool: "pen",
    settings: { input: "pen", tools: { pen: { width: 4 } } },
    canvas: { setPointerCapture() {} },
    renderer: { drawActive() {}, extendActive() {}, commitActive() {} },
    present() {},
    changed() {},
    coords: () => [1, 1, 0.5],
  });
  const event = (pointerType) => ({
    pointerType,
    pointerId: 1,
    button: 0,
    timeStamp: 0,
    preventDefault() {},
  });
  const before = c.strokes.length;
  c.down(event("touch"));
  assert.equal(c.strokes.length, before);
  assert.equal(c.hint, "penOnly");
  c.down(event("pen"));
  assert.equal(c.strokes.length, before + 1);
  assert.equal(c.hint, null);
  c.active = null;
  c.down(event("touch")); // A palm beside a working stylus needs no advice.
  assert.equal(c.hint, null);
});

test("the image button uses the host's page image when there is one", async () => {
  const c = instance({});
  let calls = 0;
  c.onSaveImage = () => calls++;
  await c.saveImage();
  assert.equal(calls, 1);
  c.onSaveImage = undefined;
  c.toImage = async () => null;
  await c.saveImage();
  assert.equal(c.hint, "noInk");
});
