// The sidebar list of saved drawings, with a small preview of each one.
import { renderImage } from "../src/render.js";
import { formatAge, formatSize, pageTitle, savedPages } from "./pages.js";

const REFRESH_DELAY = 600;
const COLLAPSED_COUNT = 5;
const PREVIEW = { maxSide: 160, padding: 8 };

export class SavedList {
  constructor({ list, usage, more, canvas, onOpen, onDelete, onError }) {
    Object.assign(this, { list, usage, more, canvas, onOpen, onDelete, onError });
    this.previews = new Map();
    this.expanded = false;
    more.addEventListener("click", () => {
      this.expanded = !this.expanded;
      this.refresh();
    });
  }
  /** Waits for a pause, so previews never compete with the pen. */
  schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (this.canvas.active) this.schedule();
      else this.refresh();
    }, REFRESH_DELAY);
  }
  async refresh() {
    clearTimeout(this.timer);
    const run = (this.run = (this.run || 0) + 1);
    try {
      const rows = await this.canvas.store.recents();
      const pages = savedPages(rows);
      const shown = this.expanded ? pages : pages.slice(0, COLLAPSED_COUNT);
      const items = [];
      for (const row of shown) items.push(await this.item(row));
      if (run !== this.run) return; // A newer refresh owns the list.
      if (items.length) this.list.replaceChildren(...items);
      else this.list.replaceChildren(this.emptyItem());
      this.more.hidden = pages.length <= COLLAPSED_COUNT;
      this.more.textContent = this.expanded
        ? "접기"
        : `${pages.length - COLLAPSED_COUNT}개 더 보기`;
      this.more.setAttribute("aria-expanded", String(this.expanded));
      const bytes = rows.reduce((total, row) => total + row.bytes, 0);
      const { maxPages, maxBytes } = this.canvas.settings;
      this.usage.textContent = `${maxPages}페이지 중 ${rows.length}페이지, ${formatSize(maxBytes)} 중 ${formatSize(bytes)}를 사용하고 있습니다.`;
    } catch {
      if (run === this.run) this.onError();
    }
  }
  emptyItem() {
    const item = document.createElement("li");
    item.className = "saved-empty";
    item.textContent = "펜을 켜고 그리면 페이지별로 여기에 모입니다.";
    return item;
  }
  async item(row) {
    const title = pageTitle(row.target);
    const current = row.key === this.canvas.key;
    const item = document.createElement("li");
    const open = document.createElement("button");
    open.className = "saved-open";
    open.title = title;
    if (current) open.setAttribute("aria-current", "page");
    const name = document.createElement("span");
    name.className = "saved-name";
    name.textContent = title;
    const age = document.createElement("small");
    age.textContent = `${formatAge(row.accessed, Date.now())} · ${formatSize(row.bytes)}`;
    const label = document.createElement("span");
    label.className = "saved-label";
    label.append(name, age);
    open.append(await this.preview(row), label);
    open.onclick = () => this.onOpen(row.target);
    item.append(open);
    if (!current) {
      const remove = document.createElement("button");
      remove.className = "saved-delete";
      remove.setAttribute("aria-label", `${title} 그림 삭제`);
      remove.title = "삭제";
      remove.append(document.querySelector("#icon-delete").content.cloneNode(true));
      remove.onclick = () => this.onDelete(row, title);
      item.append(remove);
    }
    return item;
  }
  /** Versions restart after a delete, so the time of the last use decides. */
  async preview({ key, accessed }) {
    let cached = this.previews.get(key);
    if (cached?.accessed !== accessed) {
      const { strokes } = await this.canvas.store.peek(key);
      cached = {
        accessed,
        image: renderImage(strokes, PREVIEW) ?? document.createElement("canvas"),
      };
      cached.image.className = "saved-preview";
      cached.image.setAttribute("aria-hidden", "true");
      this.previews.set(key, cached);
    }
    return cached.image;
  }
}
