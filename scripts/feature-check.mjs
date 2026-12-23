// Real-browser checks for scrolling, lines, history, images and recovery.
export async function runFeatureChecks({
  taskSpace,
  spaceId,
  base,
  outputDirectory,
}) {
  const assert = await import("node:assert/strict");
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const task = await taskSpace(spaceId),
    p = task.page("p1"),
    receipts = [];
  const pass = (check, detail = {}) => {
    const row = { check, passed: true, ...detail };
    receipts.push(row);
    console.log(row);
  };
  const saved = () =>
    p.waitForFunction(
      () => !portableCanvas.loading && !portableCanvas.isDirty,
    );
  const touch = (type, points) =>
    p.cdp("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
  await p.cdp("Emulation.setDeviceMetricsOverride", {
    width: 1200,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await p.goto(base);
  await p.waitForFunction(
    () => window.portableCanvas && !portableCanvas.loading,
  );
  const originalSettings = await p.evaluate(() =>
    localStorage.getItem("portable-canvas-settings"),
  );
  await p.evaluate(async (name) => {
    await portableCanvas.destroy();
    localStorage.removeItem("portable-canvas-settings");
    const { mount } = await import("./src/widget.js");
    const { DrawingStore } = await import("./src/storage.js");
    window.portableCanvas = mount({
      key: "qa:features",
      locale: "en",
      store: new DrawingStore(name),
    });
    await portableCanvas.ready;
    portableCanvas.toggle(true);
    await portableCanvas.ready;
  }, "portable-canvas-features-" + Date.now());

  // Straight line, nearly level, so it snaps.
  await p.click('loc=css:button[data-action="pen"]');
  await p.click('loc=css:button[data-action="straight"]');
  await p.click('loc=css:button[data-action="close-panel"]');
  await p.mouse.move(400, 300);
  await p.mouse.down();
  await p.mouse.move(500, 360);
  await p.mouse.move(700, 310);
  await p.mouse.up();
  await saved();
  const line = await p.evaluate(() => portableCanvas.strokes[0].points);
  assert.deepEqual(
    line.map(([x, y]) => [x, y]),
    [
      [400, 300],
      [700, 300],
    ],
  );
  pass("Straight-line tool draws two points and snaps to level");

  await p.keyboard.press("ControlOrMeta+z");
  assert.equal(await p.evaluate(() => portableCanvas.strokes.length), 0);
  await p.keyboard.press("ControlOrMeta+Shift+z");
  assert.equal(await p.evaluate(() => portableCanvas.strokes.length), 1);
  pass("Keyboard undo and redo");

  await p.evaluate(() => portableCanvas.clear());
  assert.equal(await p.evaluate(() => portableCanvas.strokes.length), 0);
  await saved();
  await p.click('loc=css:button[data-action="undo"]');
  await saved();
  assert.deepEqual(
    await p.evaluate(() => portableCanvas.strokes[0].points),
    line,
  );
  pass("Undo restores a cleared and saved drawing");

  const image = await p.evaluate(async () => {
    const blob = await portableCanvas.toImage({ background: "#ffffff" });
    const bitmap = await createImageBitmap(blob);
    return { type: blob.type, width: bitmap.width, height: bitmap.height };
  });
  // 300 px of ink, 4 px of pen and margin on each side, 24 px padding, 2x.
  assert.deepEqual(image, { type: "image/png", width: 712, height: 112 });
  pass("PNG contains only the inked area", image);

  await p.cdp("Emulation.setTouchEmulationEnabled", {
    enabled: true,
    maxTouchPoints: 5,
  });
  // The browser sometimes keeps synthetic touches from the page for a while.
  // It then scrolls by itself, which says nothing about the widget.
  await p.evaluate(() => {
    window.fingersSeen = 0;
    window.addEventListener("pointerdown", () => fingersSeen++, true);
  });
  const before = await p.evaluate(() => ({
    strokes: portableCanvas.strokes.length,
    scroll: scrollY,
  }));
  await touch("touchStart", [[500, 600]]);
  await touch("touchStart", [
    [500, 600],
    [600, 600],
  ]);
  for (const y of [560, 500, 440])
    await touch("touchMove", [
      [500, y],
      [600, y],
    ]);
  await touch("touchEnd", []);
  const after = await p.evaluate(() => ({
    strokes: portableCanvas.strokes.length,
    scroll: scrollY,
  }));
  assert.equal(
    await p.evaluate(() => fingersSeen),
    2,
    "This tab does not deliver touch events; run the suite again later",
  );
  assert.equal(after.strokes, before.strokes);
  assert.equal(after.scroll - before.scroll, 160);
  pass("Two fingers scroll the page and leave no ink");

  // Nothing to erase means no stroke, but the page must still scroll.
  await p.evaluate(() => {
    portableCanvas.clear();
    portableCanvas.selectTool("eraser");
    window.scrollTo(0, 200);
  });
  await touch("touchStart", [[500, 600]]);
  await touch("touchStart", [
    [500, 600],
    [600, 600],
  ]);
  for (const y of [560, 500, 440])
    await touch("touchMove", [
      [500, y],
      [600, y],
    ]);
  await touch("touchEnd", []);
  assert.equal(await p.evaluate(() => scrollY), 360);
  pass("Two fingers scroll with the eraser on a page without ink");
  await p.evaluate((y) => {
    portableCanvas.undo();
    portableCanvas.selectTool("pen");
    window.scrollTo(0, y);
  }, after.scroll);
  await p.evaluate(() => {
    portableCanvas.settings.input = "pen";
  });
  await touch("touchStart", [[500, 400]]);
  await touch("touchMove", [[500, 460]]);
  await touch("touchEnd", []);
  assert.equal(await p.evaluate(() => scrollY), after.scroll - 60);
  pass("One finger scrolls in pen-only mode");

  // The hand rests on the screen first and moves along with the pen.
  const pen = (type, x, y) =>
    p.cdp("Input.dispatchMouseEvent", {
      type,
      x,
      y,
      button: "left",
      buttons: type === "mouseReleased" ? 0 : 1,
      clickCount: type === "mouseMoved" ? 0 : 1,
      pointerType: "pen",
      force: 0.6,
    });
  await p.evaluate(() => window.scrollTo(0, 200));
  await touch("touchStart", [[700, 650]]);
  await pen("mousePressed", 400, 400);
  for (let step = 1; step <= 6; step++) {
    await touch("touchMove", [[700 + step * 15, 650 - step * 15]]);
    await pen("mouseMoved", 400 + step * 20, 400);
  }
  await pen("mouseReleased", 520, 400);
  await touch("touchMove", [[800, 500]]);
  await touch("touchEnd", []);
  const written = await p.evaluate(() => ({
    scroll: scrollY,
    levels: [...new Set(portableCanvas.strokes.at(-1).points.map(([, y]) => y))],
  }));
  assert.deepEqual(written, { scroll: 200, levels: [600] });
  await p.evaluate(() => portableCanvas.undo());
  await saved();
  pass("A palm that lands before the pen neither scrolls nor bends the line");
  await p.cdp("Emulation.setTouchEmulationEnabled", { enabled: false });

  // Another window saves first; the reader can take that version and undo it.
  await p.evaluate(async () => {
    const c = portableCanvas;
    c.settings.input = "all";
    const { DrawingStore } = await import("./src/storage.js");
    const peer = new DrawingStore(c.store.name);
    const remote = await peer.load(c.key);
    await peer.save(c.key, [], remote.version, c.settings);
    peer.close();
    c.changed();
    await c.save();
  });
  // A conflict cannot fix itself, so nothing may change under the reader.
  const focusedAction = () =>
    p.evaluate(() => portableCanvas.root.activeElement?.dataset.action);
  const watchStatus = (action) =>
    p.evaluate(async (action) => {
      const c = portableCanvas;
      const states = [];
      const onStatus = c.onStatus;
      c.onStatus = (_text, { state }) => states.push(state);
      c.toolButton(action).focus();
      await new Promise((resolve) => setTimeout(resolve, 5500));
      c.onStatus = onStatus;
      return states;
    }, action);
  assert.deepEqual(await watchStatus("openLatest"), []);
  assert.equal(await focusedAction(), "openLatest");
  pass("A conflict is not retried and its button keeps keyboard focus");
  await p.click('loc=css:button[data-action="openLatest"]');
  await saved();
  assert.equal(await p.evaluate(() => portableCanvas.strokes.length), 0);
  await p.click('loc=css:button[data-action="undo"]');
  await saved();
  assert.equal(await p.evaluate(() => portableCanvas.strokes.length), 1);
  pass("Conflict offers the other version and undo keeps this one");

  await p.evaluate(async () => {
    const c = portableCanvas,
      save = c.store.save;
    c.store.save = async () => {
      throw new DOMException("Injected full disk", "QuotaExceededError");
    };
    c.changed();
    await c.save();
    window.restoreSave = () => (c.store.save = save);
  });
  assert.ok((await watchStatus("retry")).includes("save-failed"));
  assert.equal(await focusedAction(), "retry");
  pass("Automatic retries keep the message, its buttons and keyboard focus");
  // The automatic retry would otherwise succeed and take the button away.
  await p.evaluate(() => {
    clearInterval(portableCanvas.interval);
    restoreSave();
  });
  await p.click('loc=css:button[data-action="retry"]');
  await saved();
  assert.equal(await focusedAction(), await p.evaluate(() => portableCanvas.tool));
  pass("A failed save can be retried from the message");

  await p.evaluate((settings) => {
    portableCanvas.toggle(false);
    if (settings === null) localStorage.removeItem("portable-canvas-settings");
    else localStorage.setItem("portable-canvas-settings", settings);
  }, originalSettings);
  await fs.mkdir(outputDirectory, { recursive: true });
  await fs.writeFile(
    path.join(outputDirectory, "feature-checks.json"),
    JSON.stringify(
      {
        date: new Date().toISOString(),
        browser: "Ego Lite Chromium",
        receipts,
        limitations: ["Synthetic touch input; no physical device was used."],
      },
      null,
      2,
    ) + "\n",
  );
}
