import test from "node:test";
import assert from "node:assert/strict";
import { SavedList } from "../demo/saved-list.js";

test("a drawing made after a delete gets its own preview at the same version", async () => {
  globalThis.document = { createElement: () => ({ setAttribute() {} }) };
  let reads = 0;
  const list = Object.create(SavedList.prototype);
  list.previews = new Map();
  list.canvas = {
    store: {
      async peek() {
        reads++;
        return { strokes: [] };
      },
    },
  };
  const row = { key: "demo:blank", version: 1, accessed: 1000 };
  const first = await list.preview(row);
  assert.equal(await list.preview(row), first);
  assert.equal(reads, 1);
  assert.notEqual(await list.preview({ ...row, accessed: 2000 }), first);
  delete globalThis.document;
});
