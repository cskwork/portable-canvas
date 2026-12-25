// The notice once stayed on top of the color panel until it was closed by hand.
import test from "node:test";
import assert from "node:assert/strict";
import { Notice } from "../demo/notice.js";

function setup(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let changed;
  globalThis.MutationObserver = class {
    constructor(callback) {
      changed = callback;
    }
    observe() {}
  };
  t.after(() => delete globalThis.MutationObserver);
  const toast = {
    children: [{}, {}, {}],
    visible: false,
    matches: () => toast.visible,
    showPopover: () => (toast.visible = true),
    hidePopover: () => (toast.visible = false),
  };
  const panel = { hidden: true };
  const setPanel = (open) => {
    panel.hidden = !open;
    changed();
  };
  const notice = new Notice({ toast, panel, closePanel: () => setPanel(false) });
  return { notice, toast, panel, setPanel };
}

test("a message with nothing to do closes by itself, on new ink and for a panel", (t) => {
  const { notice, toast, setPanel } = setup(t);
  notice.show("saved", { brief: true });
  t.mock.timers.tick(6999);
  assert.equal(toast.visible, true);
  t.mock.timers.tick(1);
  assert.equal(toast.visible, false);

  notice.show("saved", { brief: true });
  notice.drawingChanged({ edited: true });
  assert.equal(toast.visible, false);

  notice.show("saved", { brief: true });
  setPanel(true);
  assert.equal(toast.visible, false);
  setPanel(false);
  assert.equal(toast.visible, false);
});

test("an offer or a failure makes room for a panel and comes back", (t) => {
  const { notice, toast, setPanel } = setup(t);
  for (const options of [{ action: { label: "undo", run() {} } }, {}]) {
    notice.show("text", options);
    t.mock.timers.tick(60000);
    assert.equal(toast.visible, true);
    setPanel(true);
    assert.equal(toast.visible, false);
    setPanel(false);
    assert.equal(toast.visible, true);
  }
});

test("an offer stays through new ink only while it still works", (t) => {
  const { notice, toast } = setup(t);
  let available = true;
  const action = { label: "undo", isAvailable: () => available, run() {} };
  notice.show("cleared", { action });
  notice.drawingChanged({ edited: true });
  assert.equal(toast.visible, true);
  available = false;
  notice.drawingChanged({ edited: false }); // Another window's drawing opened.
  assert.equal(toast.visible, false);

  notice.show("failed");
  notice.drawingChanged({ edited: false });
  assert.equal(toast.visible, true);
  notice.drawingChanged({ edited: true });
  assert.equal(toast.visible, false);
});

test("a new message closes an open panel instead of covering it", (t) => {
  const { notice, toast, panel, setPanel } = setup(t);
  setPanel(true);
  notice.show("saved", { brief: true });
  assert.equal(panel.hidden, true);
  assert.equal(toast.visible, true);
});
