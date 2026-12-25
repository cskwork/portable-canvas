import {
  DEFAULTS,
  pageKey,
  validateDrawing,
  validatedSettings,
  toolSettings,
  TOOLS,
} from "./model.js";
import { InkDocument } from "./ink.js";
import { straightLine } from "./geometry.js";
import { InkRenderer, renderImage } from "./render.js";
import { TouchPan, isScrollGesture } from "./pan.js";
import { DrawingStore } from "./storage.js";
import { createUI } from "./ui.js";
import { resolveLocale, statusText, TEXT } from "./messages.js";
import { downloadBackup, downloadBlob } from "./download.js";

const SETTINGS_KEY = "portable-canvas-settings";
const SAVE_DELAY = 400;
const CHECKPOINT_INTERVAL = 5000;
const MIN_POINT_DISTANCE = 0.4;
const HINT_MS = 7000;

export function mount(options = {}) {
  return new PortableCanvas(options);
}

export class PortableCanvas {
  constructor({
    target = document.body,
    key = pageKey(),
    mode = "document",
    store = new DrawingStore(),
    onStatus = () => {},
    onToggle = () => {},
    onSaveImage,
    locale,
  } = {}) {
    this.key = key;
    this.mode = mode;
    this.store = store;
    this.onStatus = onStatus;
    this.onToggle = onToggle;
    this.onSaveImage = onSaveImage;
    this.locale = resolveLocale(locale, document.documentElement.lang);
    this.ink = new InkDocument();
    this.pan = new TouchPan();
    this.revision = 0;
    this.savedRevision = 0;
    this.version = 0;
    this.enabled = false;
    this.loading = true;
    this.queue = Promise.resolve();
    this.tool = "pen";
    this.settings = this.readSettings();

    this.host = document.createElement("portable-canvas");
    this.host.lang = this.locale;
    this.host.style.cssText =
      "position:fixed;inset:0;pointer-events:none;z-index:2147483000";
    target.append(this.host);
    this.root = this.host.attachShadow({ mode: "open" });
    this.root.append(createUI(this.locale, { inkOnly: !onSaveImage }));
    this.panel = this.root.querySelector(".panel");
    this.statusEl = this.root.querySelector(".status");
    this.hintEl = this.root.querySelector(".hint");
    this.toolbar = this.root.querySelector(".controls");
    this.toggleButton = this.root.querySelector(".toggle");
    this.canvas = this.root.querySelector("canvas");
    this.renderer = new InkRenderer(this.canvas);
    this.ctx = this.renderer.ctx;

    this.abort = new AbortController();
    this.bindControls();
    this.bindPointer();
    this.bindPage();
    this.updateTools();
    this.updateHistory();
    this.interval = setInterval(() => this.checkpoint(), CHECKPOINT_INTERVAL);
    this.resize();
    this.ready = this.load(key);
  }

  get strokes() {
    return this.ink.strokes;
  }
  get pointCount() {
    return this.ink.pointCount;
  }
  get isDirty() {
    return this.revision !== this.savedRevision;
  }
  get dpr() {
    return this.renderer.scale;
  }

  // --- Wiring ---------------------------------------------------------------

  listen(element, event, handler, options = {}) {
    element.addEventListener(event, handler, {
      ...options,
      signal: this.abort.signal,
    });
  }
  bindControls() {
    this.listen(this.toggleButton, "click", () => this.toggle());
    for (const button of this.root.querySelectorAll("[data-action]"))
      this.listen(button, "click", () => this.runAction(button));
    for (const field of ["width", "opacity", "sensitivity"])
      this.listen(this.root.querySelector(`#${field}`), "input", (event) =>
        this.changeTool({
          [field]: Number(event.target.value) / (field === "width" ? 1 : 100),
        }),
      );
    this.listen(this.root.querySelector("input[type=color]"), "input", (e) =>
      this.changeTool({ color: e.target.value }),
    );
    for (const button of this.root.querySelectorAll("[data-color]"))
      this.listen(button, "click", () => {
        this.changeTool({ color: button.dataset.color });
        // The small palette was opened for one choice, so go back to drawing.
        if (this.panel.dataset.view === "color") this.closePanel();
      });
  }
  bindPointer() {
    this.listen(this.canvas, "pointerdown", (e) => this.down(e));
    this.listen(this.canvas, "pointermove", (e) => this.move(e));
    this.listen(this.canvas, "pointerup", (e) => this.up(e));
    this.listen(this.canvas, "pointercancel", (e) => {
      this.pan.lift(e);
      if (e.pointerId === this.active?.id) this.finish();
    });
    this.listen(this.canvas, "lostpointercapture", (e) => {
      if (e.pointerId === this.active?.id) this.finish();
    });
  }
  bindPage() {
    this.listen(window, "keydown", (event) => this.keydown(event));
    this.listen(window, "resize", () => this.resize());
    this.listen(window, "scroll", () => this.scheduleRender(), {
      passive: true,
    });
    this.listen(document, "visibilitychange", () => {
      if (document.hidden) this.checkpoint();
    });
    this.listen(window, "pagehide", () => this.checkpoint());
  }
  runAction(button) {
    const action = button.dataset.action;
    if (TOOLS.includes(action)) this.selectTool(action);
    else if (action === "color") this.togglePalette();
    else if (action === "image") this.saveImage();
    else if (action === "close-panel") this.closePanel();
    else if (action === "close") this.toggle(false);
    else if (action === "straight")
      this.changeTool({ straight: !this.settings.tools[this.tool].straight });
    else if (action === "input") {
      const penOnly = this.settings.input !== "pen";
      this.setInput(penOnly ? "pen" : "all");
      if (penOnly && !this.penSeen) this.showHint("penOnly");
    } else if (action === "allowFingers") {
      this.setInput("all");
      this.focusMainControl();
    } else if (action === "backup") downloadBackup(this.export());
    else if (["undo", "redo", "clear", "retry", "openLatest"].includes(action))
      this[action]();
  }
  keydown(event) {
    if (!this.enabled) return;
    // The host's own text fields keep their shortcuts; our sliders have none.
    const path = event.composedPath();
    const editing =
      !path.includes(this.host) &&
      path.some(
        (element) =>
          element instanceof HTMLElement &&
          (element.matches("input, select, textarea") ||
            element.isContentEditable),
      );
    if (editing) return;
    if (event.key === "Escape") {
      if (!this.panel.hidden) this.closePanel();
      else this.toggle(false);
      return;
    }
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    // Under a Korean layout `key` is a jamo, so fall back to the physical key.
    const letter = /^[a-z]$/i.test(event.key)
      ? event.key.toLowerCase()
      : event.code.replace("Key", "").toLowerCase();
    if (letter !== "z" && letter !== "y") return;
    event.preventDefault();
    if (letter === "y" || event.shiftKey) this.redo();
    else this.undo();
  }

  // --- Tools and settings ---------------------------------------------------

  readSettings() {
    let settings = { ...DEFAULTS };
    try {
      settings = validatedSettings(
        JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"),
      );
    } catch {}
    settings.tools = toolSettings(settings.tools, settings);
    return settings;
  }
  persistSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      this.status("Settings could not be stored.", {
        state: "settings-failed",
      });
    }
  }
  selectTool(tool) {
    this.finish();
    const settingsOpen =
      !this.panel.hidden && this.panel.dataset.view === "settings";
    this.panel.hidden = this.tool !== tool || settingsOpen;
    this.panel.dataset.view = "settings";
    this.tool = tool;
    this.updateTools();
  }
  togglePalette() {
    if (this.tool === "eraser") return;
    this.finish();
    const open = !this.panel.hidden && this.panel.dataset.view === "color";
    this.panel.hidden = open;
    this.panel.dataset.view = "color";
    this.updateTools();
  }
  setInput(input) {
    this.settings.input = input;
    this.hideHint("penOnly");
    this.updateTools();
    this.persistSettings();
  }
  changeTool(change) {
    Object.assign(this.settings.tools[this.tool], change);
    this.updateTools();
    this.persistSettings();
  }
  closePanel() {
    if (this.panel.hidden) return;
    const hadFocus = this.panel.contains(this.root.activeElement);
    this.panel.hidden = true;
    this.updateTools();
    if (hadFocus)
      this.toolButton(
        this.panel.dataset.view === "color" ? "color" : this.tool,
      ).focus();
  }
  toolButton(action) {
    return this.root.querySelector(`[data-action=${action}]`);
  }
  updateTools() {
    const settings = this.settings.tools[this.tool];
    const erasing = this.tool === "eraser";
    const press = (button, on) =>
      button.setAttribute("aria-pressed", String(on));
    this.panel.querySelector("h2").textContent = TEXT[this.locale][this.tool];
    this.panel.querySelector(".sensitivity").hidden = this.tool !== "fountain";
    this.panel.querySelector(".opacity").hidden = erasing;
    this.panel.querySelector(".colors").hidden = erasing;
    this.toolButton("clear").hidden = !erasing;
    for (const tool of TOOLS) press(this.toolButton(tool), tool === this.tool);
    const colorButton = this.toolButton("color");
    colorButton.ariaDisabled = String(erasing);
    colorButton.ariaExpanded = String(
      !this.panel.hidden && this.panel.dataset.view === "color",
    );
    press(this.toolButton("input"), this.settings.input === "pen");
    press(this.toolButton("straight"), settings.straight);
    for (const field of ["width", "opacity", "sensitivity"]) {
      const input = this.root.querySelector(`#${field}`);
      if (field === "width") input.max = erasing ? 100 : 64;
      input.value = settings[field] * (field === "width" ? 1 : 100);
      input.style.setProperty(
        "--fill",
        `${((input.value - input.min) / (input.max - input.min)) * 100}%`,
      );
      this.root.querySelector(`#${field}-value`).textContent =
        `${Math.round(input.value)}${field === "width" ? "px" : "%"}`;
    }
    const color = settings.color.toLowerCase();
    const text = TEXT[this.locale];
    let colorName = text.customColor;
    let isSwatch = false;
    for (const button of this.root.querySelectorAll("[data-color]")) {
      const selected = button.dataset.color === color;
      isSwatch ||= selected;
      if (selected) colorName = button.ariaLabel;
      press(button, selected);
    }
    colorButton.style.setProperty("--color", color);
    colorButton.ariaLabel = `${text.colorButton}: ${colorName}`;
    const custom = this.root.querySelector(".custom");
    custom.classList.toggle("selected", !isSwatch);
    custom.style.setProperty("--color", color);
    this.root.querySelector("input[type=color]").value = color;
  }
  updateHistory() {
    // aria-disabled keeps keyboard focus on the button after the last step.
    this.toolButton("undo").ariaDisabled = String(!this.ink.canUndo);
    this.toolButton("redo").ariaDisabled = String(!this.ink.canRedo);
    this.toolButton("clear").ariaDisabled = String(!this.strokes.length);
    this.toolButton("image").ariaDisabled = String(!this.strokes.length);
  }
  /** A note next to the save state. `duration` hides it again by itself. */
  showHint(name, duration) {
    clearTimeout(this.hintTimer);
    this.hint = name;
    this.hintEl.querySelector(".hint-text").textContent =
      TEXT[this.locale].hints[name];
    this.toolButton("allowFingers").hidden = name !== "penOnly";
    this.hintEl.hidden = false;
    if (duration)
      this.hintTimer = setTimeout(() => this.hideHint(name), duration);
  }
  hideHint(name = this.hint) {
    if (!name || name !== this.hint) return;
    clearTimeout(this.hintTimer);
    this.hint = null;
    this.hintEl.hidden = true;
  }
  /** "Saved" is news only while drawing and once there is something to save. */
  updateStatusVisibility() {
    this.statusEl.hidden =
      this.statusState === "saved" && !(this.enabled && this.strokes.length);
  }
  status(text, detail = {}) {
    const label = this.statusEl.querySelector(".status-text");
    const message = statusText(this.locale, text, detail);
    // Writing the same text again would make screen readers repeat it.
    if (label.textContent !== message) label.textContent = message;
    this.statusState = detail.state;
    this.statusReason = detail.reason;
    this.statusEl.dataset.state = detail.state;
    this.updateStatusVisibility();
    this.updateRecovery(detail);
    this.onStatus(text, detail);
  }
  updateRecovery({ state, reason }) {
    // Until the next save ends, the last failure is still the current one.
    if (state === "dirty" || state === "saving") return;
    const focused = this.root.activeElement;
    const storageFailed = state === "save-failed" || state === "load-failed";
    this.toolButton("retry").hidden =
      !storageFailed || ["conflict", "budget"].includes(reason);
    this.toolButton("openLatest").hidden = reason !== "conflict";
    this.toolButton("backup").hidden =
      !storageFailed && !state?.endsWith("-limit");
    if (focused?.hidden) this.focusMainControl();
  }
  focusMainControl() {
    (this.enabled ? this.toolButton(this.tool) : this.toggleButton).focus();
  }
  setRetention(maxPages, maxBytes) {
    if (
      !Number.isInteger(maxPages) ||
      maxPages < 1 ||
      maxPages > 10000 ||
      !Number.isFinite(maxBytes) ||
      maxBytes < 1024 ||
      maxBytes > 1024 * 1024 * 1000
    )
      throw new Error(
        "Enter a positive page limit and a budget of at least 1 KB.",
      );
    Object.assign(this.settings, { maxPages, maxBytes });
    this.persistSettings();
  }

  // --- Pages and saving -----------------------------------------------------

  async load(key) {
    this.loading = true;
    try {
      const data = await this.store.load(key);
      // Reopening an unchanged page keeps its undo history.
      const unchanged =
        this.loadedKey === key && data.version === this.version && !this.isDirty;
      this.key = key;
      this.loadedKey = key;
      this.version = data.version;
      if (!unchanged) this.ink.reset(data.strokes);
      this.revision = 0;
      this.savedRevision = 0;
      this.status("Saved locally", { state: "saved" });
      this.updateHistory();
      this.render();
      return true;
    } catch (e) {
      this.status(
        `Storage unavailable: ${e.message}. Export your work before leaving.`,
        { state: "load-failed", reason: e.reason },
      );
      return false;
    } finally {
      this.loading = false;
    }
  }
  /** After a conflict: takes the stored drawing; undo brings this one back. */
  async openLatest() {
    if (this.loading) return false;
    this.finish();
    this.loading = true;
    try {
      const data = await this.store.load(this.key);
      this.version = data.version;
      this.ink.replaceAll(data.strokes);
      clearTimeout(this.debounce);
      this.savedRevision = this.revision;
      this.status("Saved locally", { state: "saved" });
      this.updateHistory();
      this.render();
      return true;
    } catch (e) {
      this.status(
        `Storage unavailable: ${e.message}. Export your work before leaving.`,
        { state: "load-failed", reason: e.reason },
      );
      return false;
    } finally {
      this.loading = false;
    }
  }
  retry() {
    if (this.loading) return;
    return this.isDirty ? this.save() : this.load(this.key);
  }
  async setPage(key) {
    if (this.loading) return false;
    if (key === this.key) return true;
    this.finish();
    this.loading = true;
    const ok = await this.save();
    if (!ok) {
      this.loading = false;
      return false;
    }
    return this.load(key);
  }
  changed() {
    this.revision++;
    this.status("Unsaved changes", { state: "dirty" });
    this.updateHistory();
    clearTimeout(this.debounce);
    this.debounce = setTimeout(() => this.checkpoint(), SAVE_DELAY);
  }
  /** Saves in the background. A version conflict needs the reader's choice. */
  checkpoint() {
    if (!this.isDirty || this.statusReason === "conflict") return;
    return this.save({ quiet: this.statusState === "save-failed" });
  }
  /** `quiet` leaves a failure message on screen while saving again. */
  save({ quiet = false } = {}) {
    const operation = async () => {
      if (this.revision === this.savedRevision) return true;
      const revision = this.revision,
        key = this.key,
        snapshot = structuredClone(this.strokes);
      if (!quiet) this.status("Saving…", { state: "saving" });
      try {
        this.version = await this.store.save(
          key,
          snapshot,
          this.version,
          this.settings,
        );
        this.savedRevision = revision;
        if (this.isDirty) this.status("Unsaved changes", { state: "dirty" });
        else this.status("Saved locally", { state: "saved" });
        return true;
      } catch (e) {
        this.status(
          `Not saved: ${e.message} Export your work before leaving.`,
          { state: "save-failed", reason: e.reason },
        );
        return false;
      }
    };
    this.queue = this.queue.then(operation, operation);
    return this.queue;
  }
  toggle(force = !this.enabled) {
    if (force && !this.enabled && !this.loading && !this.isDirty)
      this.ready = this.load(this.key);
    const focused = this.root.activeElement;
    const changed = this.enabled !== force;
    this.enabled = force;
    this.updateStatusVisibility();
    this.canvas.style.pointerEvents = force ? "auto" : "none";
    this.canvas.style.touchAction = force ? "none" : "auto";
    this.toolbar.hidden = !force;
    this.toggleButton.setAttribute("aria-pressed", String(force));
    this.toggleButton.hidden = force;
    if (!force) {
      this.panel.hidden = true;
      this.pan.reset();
      this.finish();
      this.hideHint();
    } else if (changed && this.canPan && !this.hasPanned)
      this.showHint("scroll", HINT_MS);
    // The focused control just disappeared, so move to its counterpart.
    if (focused) this.focusMainControl();
    if (changed) this.onToggle(force);
  }

  // --- Drawing --------------------------------------------------------------

  scrollOrigin() {
    return this.mode === "document" ? [window.scrollX, window.scrollY] : [0, 0];
  }
  coords(e) {
    const rect = this.canvas.getBoundingClientRect();
    const [scrollX, scrollY] = this.scrollOrigin();
    return [
      Math.round((e.clientX - rect.left + scrollX) * 10) / 10,
      Math.round((e.clientY - rect.top + scrollY) * 10) / 10,
      Math.round((e.pressure > 0 ? e.pressure : 0.5) * 100) / 100,
    ];
  }
  get canPan() {
    return (
      this.mode === "document" &&
      this.settings.input === "all" &&
      matchMedia("(pointer: coarse)").matches &&
      document.documentElement.scrollHeight > innerHeight
    );
  }
  /** Two fingers scroll the page; in pen-only mode one finger is enough. */
  startPan(e) {
    if (e.pointerType !== "touch" || this.mode !== "document") return false;
    if (this.active && this.active.pointerType !== "touch") return false;
    // The first finger may have no stroke: nothing to erase, or a full page.
    const firstLandedAt = this.active?.startedAt ?? this.pan.lastLanding;
    this.pan.land(e);
    if (this.pan.active) return true;
    const oneFinger = this.settings.input === "pen" && !this.active;
    if (!oneFinger && !isScrollGesture(firstLandedAt, e.timeStamp))
      return false;
    if (this.active) this.cancelStroke();
    this.pan.active = true;
    this.hasPanned = true;
    this.hideHint("scroll");
    return true;
  }
  down(e) {
    if (this.loading || !this.enabled) return;
    this.closePanel(); // Never in the way of the drawing.
    if (e.pointerType === "pen") {
      this.penSeen = true;
      this.hideHint("penOnly");
    } else if (this.settings.input === "pen" && !this.penSeen)
      this.showHint("penOnly");
    if (this.startPan(e)) {
      e.preventDefault();
      return;
    }
    if (
      this.active ||
      e.button !== 0 ||
      (this.settings.input === "pen" && e.pointerType !== "pen")
    )
      return;
    e.preventDefault();
    // A pen takes over from fingers already on the screen: they are the palm.
    if (e.pointerType !== "touch") this.pan.reset();
    if (this.tool === "eraser" && !this.strokes.length) return;
    if (this.ink.isFull) {
      this.status(
        "Stroke limit reached. Export your work and start a new page.",
        { state: "stroke-limit" },
      );
      return;
    }
    const { color, width, opacity, sensitivity, straight } =
      this.settings.tools[this.tool];
    const stroke = {
      tool: this.tool,
      color,
      width,
      opacity,
      sensitivity,
      brushVersion: 2,
      points: [this.coords(e)],
    };
    this.active = {
      id: e.pointerId,
      pointerType: e.pointerType,
      startedAt: e.timeStamp,
      straight,
      stroke,
    };
    this.ink.begin(stroke);
    this.canvas.setPointerCapture(e.pointerId);
    this.changed();
    this.renderer.drawActive(stroke);
    this.present();
  }
  move(e) {
    const scroll = this.pan.move(e);
    if (scroll) {
      e.preventDefault();
      window.scrollBy({
        left: -scroll[0],
        top: -scroll[1],
        behavior: "instant",
      });
      return;
    }
    if (!this.active || e.pointerId !== this.active.id) return;
    e.preventDefault();
    if (this.active.straight || e.shiftKey) this.stretchLine(e);
    else if (!this.addPoints(e)) return;
    if (!this.frame)
      this.frame = requestAnimationFrame(() => {
        this.frame = null;
        if (!this.active) return;
        this.drawPending();
        this.present();
      });
  }
  stretchLine(e) {
    const { stroke } = this.active;
    const point = this.coords(e);
    // Lifting the pen reports no pressure; that must not change the width.
    if (!(e.pressure > 0)) point[2] = stroke.points.at(-1)[2];
    this.ink.reshape(stroke, straightLine(stroke.points[0], point));
    this.pending = [];
    this.reshaped = true;
    this.edited();
  }
  addPoints(e) {
    const { stroke } = this.active;
    const events = e.getCoalescedEvents?.() || [e];
    for (const event of events.length ? events : [e]) {
      const point = this.coords(event),
        last = stroke.points.at(-1);
      if (
        Math.hypot(point[0] - last[0], point[1] - last[1]) < MIN_POINT_DISTANCE
      )
        continue;
      if (!this.ink.extend(stroke, point)) {
        this.finish();
        this.status(
          "Point limit reached. Export your work and start a new page.",
          { state: "point-limit" },
        );
        return false;
      }
      this.pending ??= [];
      this.pending.push([last, point]);
      this.edited();
    }
    return true;
  }
  /** Marks the open stroke dirty without scheduling a save for every point. */
  edited() {
    const wasSaved = !this.isDirty;
    this.revision++;
    if (wasSaved) this.status("Unsaved changes", { state: "dirty" });
  }
  drawPending() {
    const { stroke } = this.active;
    if (this.reshaped) this.renderer.drawActive(stroke);
    else this.renderer.extendActive(stroke, this.pending || []);
    this.reshaped = false;
    this.pending = [];
  }
  up(e) {
    if (e.pointerId === this.active?.id) {
      this.move(e);
      this.finish();
    }
    this.pan.lift(e);
  }
  finish() {
    if (!this.active) return;
    this.drawPending();
    this.renderer.commitActive(this.active.stroke);
    this.active = null;
    this.present();
    this.changed();
  }
  cancelStroke() {
    this.ink.cancel(this.active.stroke);
    this.active = null;
    this.pending = [];
    this.reshaped = false;
    this.changed();
    this.render();
  }
  undo() {
    if (this.loading) return;
    this.finish();
    if (this.ink.undo()) this.redrawChange();
  }
  redo() {
    if (this.loading) return;
    this.finish();
    if (this.ink.redo()) this.redrawChange();
  }
  clear() {
    if (this.loading) return;
    this.finish();
    if (!this.strokes.length) return;
    this.ink.replaceAll([]);
    this.redrawChange();
  }
  redrawChange() {
    this.changed();
    this.render();
  }
  resize() {
    this.renderer.resize(
      innerWidth,
      innerHeight,
      Math.min(devicePixelRatio || 1, 2),
    );
    this.render();
  }
  present() {
    this.renderer.present(this.active?.stroke);
  }
  scheduleRender() {
    if (this.renderFrame) return;
    this.renderFrame = requestAnimationFrame(() => {
      this.renderFrame = null;
      this.render();
    });
  }
  render() {
    if (!this.renderer) return;
    this.pending = [];
    this.reshaped = false;
    this.renderer.origin = this.scrollOrigin();
    this.renderer.render(this.strokes, this.active?.stroke);
  }

  // --- Files and lifecycle --------------------------------------------------

  export() {
    return {
      format: "portable-canvas",
      version: 1,
      key: this.key,
      mode: this.mode,
      strokes: structuredClone(this.strokes),
    };
  }
  import(data) {
    if (this.loading)
      throw new Error("Wait for the current page to finish opening.");
    const strokes = validateDrawing(data);
    this.finish();
    this.ink.replaceAll(strokes);
    this.redrawChange();
    return this.save();
  }
  /** The toolbar's image button. A host that can draw its page takes over. */
  async saveImage() {
    if (this.onSaveImage) return this.onSaveImage();
    try {
      const image = await this.toImage({ background: "#ffffff" });
      if (image) downloadBlob(image, "portable-canvas-drawing.png");
      this.showHint(image ? "imageSaved" : "noInk", HINT_MS);
    } catch {
      this.showHint("imageFailed", HINT_MS);
    }
  }
  /** PNG of the ink only, cropped to it. Resolves null when nothing is drawn. */
  async toImage(options) {
    const image = renderImage(this.strokes, options);
    if (!image) return null;
    const blob = await new Promise((resolve) => image.toBlob(resolve));
    if (!blob) throw new Error("This browser could not create the image.");
    return blob;
  }
  async destroy() {
    if (this.loading) return false;
    this.finish();
    this.loading = true;
    const saved = await this.save();
    if (!saved) {
      this.loading = false;
      return false;
    }
    clearInterval(this.interval);
    clearTimeout(this.debounce);
    clearTimeout(this.hintTimer);
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.renderFrame);
    this.abort.abort();
    this.host.remove();
    this.store.close();
    return true;
  }
}
