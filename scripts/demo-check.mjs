// Real-browser checks for the demo shell: notices, website frame, saved list.
// Uses the demo's own database and puts the two drawings it touches back.
const PAGES = ["demo:blank", "demo:reading"];

export async function runDemoChecks({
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
  const open = async (hash) => {
    await p.goto("about:blank");
    await p.goto(base + hash);
    await p.waitForFunction(
      () => window.portableCanvas && !portableCanvas.loading,
    );
  };
  const saved = () =>
    p.waitForFunction(
      () => !portableCanvas.loading && !portableCanvas.isDirty,
    );
  const draw = async ([x1, y1], [x2, y2]) => {
    await p.evaluate(() => portableCanvas.toggle(true));
    await saved();
    await p.mouse.move(x1, y1);
    await p.mouse.down();
    await p.mouse.move(x2, y2);
    await p.mouse.up();
    await saved();
  };
  const notice = () =>
    p.evaluate(() =>
      document.querySelector("#toast").matches(":popover-open")
        ? document.querySelector("#toast-text").textContent
        : null,
    );
  const strokeCount = () => p.evaluate(() => portableCanvas.strokes.length);

  await p.cdp("Emulation.setDeviceMetricsOverride", {
    width: 1200,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await open("");
  const originals = await p.evaluate(async (keys) => {
    const { store } = portableCanvas;
    const drawings = [];
    for (const key of keys) {
      drawings.push(await store.peek(key));
      await store.remove(key);
    }
    return drawings;
  }, PAGES);

  await open("#blank");
  assert.equal(await p.evaluate(() => scrollY), 0);
  pass("Reopening the blank page by its address starts at the top");
  await draw([500, 300], [700, 300]);
  await p.evaluate(() => portableCanvas.toggle(false));
  await p.click("#clear");
  assert.match(await notice(), /모두 지웠습니다/);
  await p.evaluate(() => portableCanvas.toggle(true));
  await saved();
  assert.match(await notice(), /모두 지웠습니다/);
  await p.click("#toast-action");
  assert.equal(await strokeCount(), 1);
  pass("The clear notice brings the drawing back after the pen is turned on");

  await p.evaluate(() => portableCanvas.toggle(false));
  await p.click("#clear");
  await draw([500, 400], [700, 400]);
  assert.equal(await notice(), null);
  assert.equal(await strokeCount(), 1);
  pass("The clear notice closes as soon as a new stroke starts");

  const chooseBackup = () =>
    p.evaluate(() => {
      const files = new DataTransfer();
      files.items.add(
        new File([JSON.stringify(portableCanvas.export())], "backup.json"),
      );
      const input = document.querySelector("#import");
      input.files = files.files;
      input.dispatchEvent(new Event("change"));
    });
  await chooseBackup();
  await p.waitForFunction(() =>
    document.querySelector("#toast-text").textContent.includes("가져왔습니다"),
  );
  await draw([500, 450], [700, 450]);
  assert.equal(await notice(), null);
  assert.equal(await strokeCount(), 2);
  pass("The import notice closes as soon as a new stroke starts");

  // The notice and the panel share the bottom of narrow screens.
  const coveredColors = () =>
    p.evaluate(() =>
      [...portableCanvas.root.querySelectorAll("[data-color]")].filter((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        const top = document.elementFromPoint(x + width / 2, y + height / 2);
        return top !== portableCanvas.host;
      }).length,
    );
  const press = (action) =>
    p.evaluate((name) => portableCanvas.toolButton(name).click(), action);
  for (const [width, height] of [
    [390, 844],
    [820, 1180],
  ]) {
    await p.cdp("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await press("image");
    await p.waitForFunction(() =>
      document.querySelector("#toast").matches(":popover-open"),
    );
    await press("color");
    await p.waitForFunction(
      () => !document.querySelector("#toast").matches(":popover-open"),
    );
    assert.equal(await coveredColors(), 0);
    await press("color");
  }
  await p.cdp("Emulation.setDeviceMetricsOverride", {
    width: 1200,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  pass("Every color can be picked right after saving an image");

  // A deleted drawing and a new one on the same page share version 1.
  const drawOnBlank = async (from, to) => {
    await open("#blank");
    await draw(from, to);
    await p.evaluate(() => portableCanvas.toggle(false));
    await p.waitForFunction(
      () => document.querySelector('.saved-open[aria-current="page"] canvas'),
    );
    return p.evaluate(() => {
      const { width, height } = document.querySelector(
        '.saved-open[aria-current="page"] canvas',
      );
      return width > height ? "level" : "upright";
    });
  };
  await p.evaluate(() => portableCanvas.store.remove("demo:blank"));
  assert.equal(await drawOnBlank([500, 400], [700, 400]), "level");
  await p.click('[data-page="reading"]');
  await p.click('[aria-label="빈 종이 그림 삭제"]');
  await p.waitForFunction(
    () => !document.querySelector('[aria-label="빈 종이 그림 삭제"]'),
  );
  await p.click('aside [data-page="blank"]');
  await p.waitForFunction(
    () => document.body.dataset.page === "blank" && !portableCanvas.loading,
  );
  await draw([600, 300], [600, 500]);
  await p.waitForFunction(() => {
    const image = document.querySelector(
      '.saved-open[aria-current="page"] canvas',
    );
    return image && image.height > image.width;
  });
  pass("A new drawing never shows the preview of a deleted one");

  await open("#web=" + encodeURIComponent("https://example.com/"));
  const frameReady = (url) =>
    p.waitForFunction(
      (expected) =>
        document.querySelector("iframe").src === expected &&
        document.querySelector("#web").dataset.frame === "ready",
      url,
    );
  await frameReady("https://example.com/");
  const historyLength = await p.evaluate(() => history.length);
  await p.fill("#url", "https://example.org/");
  await p.click("#address button");
  await frameReady("https://example.org/");
  assert.equal(await p.evaluate(() => history.length), historyLength + 1);
  await p.evaluate(() => history.back());
  await frameReady("https://example.com/");
  await p.evaluate(() => history.forward());
  await frameReady("https://example.org/");
  pass("Back and forward follow the opened websites");

  // A link followed inside the frame leaves its src alone, so only a new
  // element is sure to show the site that the ink belongs to.
  const followLink = () =>
    p.evaluate(() => {
      const frame = (window.leftFrame = document.querySelector("iframe"));
      const loaded = new Promise((resolve) =>
        frame.addEventListener("load", resolve, { once: true }),
      );
      frame.contentWindow.location.href = "https://example.com/";
      return loaded.then(() => {});
    });
  const reopened = async () => {
    await p.waitForFunction(
      () => document.querySelector("iframe") !== window.leftFrame,
    );
    await frameReady("https://example.org/");
  };
  await followLink();
  await p.click("#address button");
  await reopened();
  await followLink();
  await p.click('aside [data-page="blank"]');
  await p.waitForFunction(
    () => document.body.dataset.page === "blank" && !portableCanvas.loading,
  );
  await p.click('[data-page="web"]');
  await reopened();
  pass("Opening a website again returns from links followed inside the frame");

  await open("");
  await p.evaluate(async (drawings) => {
    const { store, settings } = portableCanvas;
    for (const { key, strokes } of drawings) {
      await store.remove(key);
      if (strokes.length) await store.save(key, strokes, 0, settings);
    }
  }, originals);
  await fs.mkdir(outputDirectory, { recursive: true });
  await fs.writeFile(
    path.join(outputDirectory, "demo-checks.json"),
    JSON.stringify(
      { date: new Date().toISOString(), browser: "Ego Lite Chromium", receipts },
      null,
      2,
    ) + "\n",
  );
}
