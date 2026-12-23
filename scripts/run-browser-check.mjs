import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const existingSpace = Number(process.argv[2]);
const moduleURL = new URL("./browser-check.mjs", import.meta.url).href;
const penModuleURL = new URL("./pen-ui-check.mjs", import.meta.url).href;
// Override both to run beside another server or without touching tracked receipts.
const base = process.env.PC_BASE_URL || "http://127.0.0.1:4173/demo.html";
const featureModuleURL = new URL("./feature-check.mjs", import.meta.url).href;
const demoModuleURL = new URL("./demo-check.mjs", import.meta.url).href;
const outputDirectory =
  process.env.PC_EVIDENCE_DIR ||
  fileURLToPath(new URL("../evidence/", import.meta.url));
const script = `
const task = await taskSpace(${existingSpace || JSON.stringify("Portable Canvas regression")});
console.log({ spaceId: task.spaceId });
const page = task.page("p1");
await page.goto(${JSON.stringify(base)});
const settings = await page.evaluate(() => localStorage.getItem("portable-canvas-settings"));
try {
const { runBrowserChecks } = await import(${JSON.stringify(moduleURL)});
await runBrowserChecks({ taskSpace, spaceId: task.spaceId, base: ${JSON.stringify(base)}, outputDirectory: ${JSON.stringify(outputDirectory)} });
const { runPenUiChecks } = await import(${JSON.stringify(penModuleURL)});
await runPenUiChecks({ taskSpace, spaceId: task.spaceId, base: ${JSON.stringify(base)}, outputDirectory: ${JSON.stringify(outputDirectory)} });
const { runFeatureChecks } = await import(${JSON.stringify(featureModuleURL)});
await runFeatureChecks({ taskSpace, spaceId: task.spaceId, base: ${JSON.stringify(base)}, outputDirectory: ${JSON.stringify(outputDirectory)} });
const { runDemoChecks } = await import(${JSON.stringify(demoModuleURL)});
await runDemoChecks({ taskSpace, spaceId: task.spaceId, base: ${JSON.stringify(base)}, outputDirectory: ${JSON.stringify(outputDirectory)} });
} finally {
  // A failed check must not leave its tools or touch input to the next run.
  await page.cdp("Emulation.setTouchEmulationEnabled", { enabled: false });
  await page.evaluate((settings) => {
    if (settings === null) localStorage.removeItem("portable-canvas-settings");
    else localStorage.setItem("portable-canvas-settings", settings);
  }, settings);
}
${existingSpace ? "" : "await task.finish({ keep: [] });"}
`;
const result = spawnSync("ego-browser", ["nodejs"], {
  input: script,
  stdio: ["pipe", "inherit", "inherit"],
});
if (result.error) {
  console.error(result.error.message);
  process.exitCode = 1;
} else process.exitCode = result.status ?? 1;
