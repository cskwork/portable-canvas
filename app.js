import { mount } from "./src/widget.js";
import { safeAddress } from "./src/model.js";
import { downloadBackup, downloadBlob } from "./src/download.js";
import { pageImage } from "./demo/page-image.js";
import { Notice } from "./demo/notice.js";
import { SavedList } from "./demo/saved-list.js";
import {
  frameProblem,
  pageFromHash,
  pageFromKey,
  pageHash,
  pageStorageKey,
  readableAddress,
} from "./demo/pages.js";

const MB = 1024 * 1024;
const PAPER = "#fffdf7";
const $ = (selector) => document.querySelector(selector);

const FRAME_MESSAGES = {
  loading: "웹사이트를 여는 중입니다.",
  offline:
    "인터넷에 연결되어 있지 않아 웹사이트를 열 수 없습니다. 연결한 뒤 다시 열어 주세요. 저장된 그림은 그대로 있습니다.",
  insecure:
    "http 주소는 이 페이지 안에서 열 수 없습니다. 같은 주소를 https로 입력하거나 새 탭에서 여세요.",
  blocked:
    "다른 페이지 안에서 열리지 않도록 사이트가 막아 두었습니다. 새 탭에서 볼 수는 있지만, 그 위에 그릴 수는 없습니다.",
};
/** Without page text the image holds the ink alone, so the button says so. */
const INK_IMAGE_LABEL = {
  reading: "필기만 이미지로 저장",
  blank: "그림을 이미지로 저장",
  web: "필기만 이미지로 저장",
};

let current = pageFromHash(location.hash);
const canvas = mount({
  key: pageStorageKey(current),
  mode: current.page === "web" ? "viewport" : "document",
  onStatus: (_text, { state }) => {
    if (state === "saved") saved.schedule();
    notice.drawingChanged({ edited: state === "dirty" });
  },
  onToggle: showDrawing,
  onSaveImage: () => saveImage(),
});
window.portableCanvas = canvas;

const notice = new Notice({
  toast: $("#toast"),
  panel: canvas.panel,
  closePanel: () => canvas.closePanel(),
});
const notify = (text, options) => notice.show(text, options);

const saved = new SavedList({
  list: $("#recents"),
  usage: $("#usage"),
  more: $("#more"),
  canvas,
  onOpen: openPage,
  onDelete: deletePage,
  onError: () => notify("저장된 그림 목록을 불러오지 못했습니다."),
});

/** Undo for the clear or import just made, until the drawing changes again. */
function undoReplacement() {
  const { strokes } = canvas;
  const { length } = strokes;
  return {
    label: "되돌리기",
    isAvailable: () => canvas.strokes === strokes && strokes.length === length,
    run: () => canvas.undo(),
  };
}
function closeMenu() {
  if ($("#sidebar").matches(":popover-open")) $("#sidebar").hidePopover();
}

// --- Pages ------------------------------------------------------------------

/** The page's own draw buttons are under the ink while drawing. */
function showDrawing(drawing) {
  for (const button of document.querySelectorAll("[data-draw]"))
    button.disabled = drawing;
}
function showPage(target) {
  current = target;
  canvas.mode = target.page === "web" ? "viewport" : "document";
  document.body.dataset.page = target.page;
  for (const id of ["reading", "blank", "web"])
    $("#" + id).hidden = id !== target.page;
  for (const button of document.querySelectorAll("[data-page]")) {
    if (button.dataset.page === target.page)
      button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  for (const button of document.querySelectorAll("[data-save-image=page]"))
    button.hidden = target.page !== "reading";
  const inkLabel = INK_IMAGE_LABEL[target.page];
  $("[data-save-image=ink]").textContent = inkLabel;
  const imageLabel = target.page === "web" ? inkLabel : "이미지로 저장";
  $("[data-save-image=any] span").textContent = imageLabel;
  const imageButton = canvas.toolButton("image");
  imageButton.title = imageButton.ariaLabel = imageLabel;
  if (target.page === "web") openWebsite(target.url);
  window.scrollTo(0, 0);
  canvas.render();
}
/** Page changes wait for each other, so Back twice in a row still works. */
let turn = Promise.resolve();
function openPage(target) {
  closeMenu();
  notice.hide();
  return (turn = turn.then(() => switchPage(target)));
}
const address = (target) =>
  location.pathname + location.search + pageHash(target);
/** Back and Forward moved the address already; the page has to follow it. */
window.addEventListener("popstate", () => {
  closeMenu();
  notice.hide();
  turn = turn.then(async () => {
    const target = pageFromHash(location.hash);
    if (pageHash(target) === pageHash(current)) return;
    if (!(await switchPage(target)))
      history.replaceState(null, "", address(current));
  });
});
async function switchPage(target) {
  await canvas.ready;
  const busy = canvas.loading;
  if (!(await canvas.setPage(pageStorageKey(target)))) {
    if (busy) notify("그림을 여는 중입니다. 잠시 뒤 다시 눌러 주세요.");
    else if (canvas.statusReason === "conflict")
      notify(
        "다른 창에서 이 그림을 먼저 바꿔서 페이지를 옮기지 않았습니다. ‘다른 창의 그림 열기’를 누른 뒤 다시 옮겨 주세요. 지금 그림을 보관하려면 먼저 백업을 내려받아 주세요.",
      );
    else if (canvas.isDirty)
      notify(
        "그림이 저장되지 않아 페이지를 옮기지 않았습니다. 저장을 다시 시도하거나 백업을 내려받아 주세요.",
      );
    else
      notify(
        "저장된 그림을 열지 못해 페이지를 옮기지 않았습니다. 잠시 뒤 다시 시도해 주세요.",
      );
    return false;
  }
  canvas.toggle(false);
  if (pageHash(target) !== pageHash(pageFromHash(location.hash)))
    history.pushState(null, "", address(target));
  showPage(target);
  await saved.refresh();
  return true;
}
async function deletePage(row, title) {
  try {
    const { strokes } = await canvas.store.peek(row.key);
    await canvas.store.remove(row.key);
    await saved.refresh();
    notify(`‘${title}’ 그림을 삭제했습니다.`, {
      action: {
        label: "되돌리기",
        run: async () => {
          try {
            await canvas.store.save(row.key, strokes, 0, canvas.settings);
          } catch {
            notify("삭제한 그림을 되돌리지 못했습니다.");
          }
          await saved.refresh();
        },
      },
    });
  } catch {
    notify("그림을 삭제하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
  }
}

// --- Website frame ----------------------------------------------------------

function setFrameState(state) {
  $("#web").dataset.frame = state;
  $("#frame-message").textContent = FRAME_MESSAGES[state] ?? "";
}
/** A new element loads without a history entry of its own, so Back follows the
 * demo's pages and never leaves the frame on a site the ink does not belong to.
 * It also returns from links followed inside the frame, which its src does not
 * show. */
function replaceFrame(url) {
  const frame = $("iframe").cloneNode(false);
  frame.removeAttribute("src");
  if (url) {
    frame.src = url;
    // A failed load also ends here, with the browser's own error page.
    frame.onload = () => setFrameState(navigator.onLine ? "ready" : "offline");
  }
  $("iframe").replaceWith(frame);
}
function openWebsite(url, { force = false } = {}) {
  $("#url").value = readableAddress(url);
  showAddressError("");
  $("#original").href = url;
  const problem = frameProblem(url, {
    secure: location.protocol === "https:",
    online: navigator.onLine,
    force,
  });
  $("#frame-title").textContent =
    problem === "blocked"
      ? "이 사이트는 여기서 열 수 없습니다"
      : "";
  setFrameState(problem ?? "loading");
  if (problem) replaceFrame("");
  else replaceFrame(url);
}
function showAddressError(text) {
  $("#url").setAttribute("aria-invalid", String(Boolean(text)));
  $("#url-error").textContent = text;
}
$("#address").onsubmit = (event) => {
  event.preventDefault();
  try {
    openPage({ page: "web", url: safeAddress($("#url").value) });
  } catch {
    showAddressError(
      "주소를 확인해 주세요. http나 https로 시작하고 아이디와 비밀번호가 없는 주소만 열 수 있습니다.",
    );
    $("#url").focus();
  }
};

// --- Files ------------------------------------------------------------------

async function saveImage(content = "page") {
  closeMenu();
  const brief = true;
  if (!canvas.strokes.length)
    return notify("아직 그린 내용이 없습니다. 먼저 그려 보세요.", { brief });
  try {
    if (content !== "ink" && current.page === "reading") {
      const image = await pageImage($("#reading"), canvas.strokes, PAPER);
      downloadBlob(image, "portable-canvas-page.png");
      return notify("글과 필기를 이미지 한 장으로 저장했습니다.", { brief });
    }
    const image = await canvas.toImage({ background: PAPER });
    if (!image)
      return notify("아직 그린 내용이 없습니다. 먼저 그려 보세요.", { brief });
    downloadBlob(image, "portable-canvas-drawing.png");
    notify(
      current.page === "blank"
        ? "그림을 이미지로 저장했습니다."
        : "필기만 이미지로 저장했습니다.",
      { brief },
    );
  } catch {
    notify("이미지를 만들지 못했습니다. 백업을 내려받아 그림을 보관해 주세요.");
  }
}
async function importBackup(file) {
  if (file.size > 50 * MB)
    return notify("백업 파일이 50 MB보다 커서 가져올 수 없습니다.");
  let ok, undo;
  try {
    const backup = JSON.parse(await file.text());
    const saving = canvas.import(backup);
    undo = undoReplacement(); // Before waiting, while nothing else has changed.
    ok = await saving;
  } catch {
    return notify(
      "이 파일은 가져올 수 없습니다. Portable Canvas에서 내려받은 JSON 백업인지 확인해 주세요. 지금 그림은 바뀌지 않았습니다.",
    );
  }
  notify(
    ok
      ? "백업을 가져왔습니다. 이전 그림은 되돌릴 수 있습니다."
      : "가져온 그림을 저장하지 못했습니다. 이 화면을 닫기 전에 백업을 내려받아 주세요.",
    { action: undo },
  );
}
$("#export").onclick = () => {
  closeMenu();
  downloadBackup(canvas.export());
};
$("#import").onchange = async (event) => {
  const [file] = event.target.files;
  event.target.value = "";
  closeMenu();
  if (file) await importBackup(file);
};
$("#clear").onclick = () => {
  closeMenu();
  if (!canvas.strokes.length)
    return notify("지울 그림이 없습니다.", { brief: true });
  canvas.clear();
  notify("이 페이지의 그림을 모두 지웠습니다.", { action: undoReplacement() });
};
$("#limits").onsubmit = (event) => {
  event.preventDefault();
  canvas.setRetention(
    Number($("#maxPages").value),
    Number($("#budget").value) * MB,
  );
  saved.refresh();
  notify("보관 한도를 바꿨습니다. 다음에 그림을 저장할 때부터 적용합니다.", {
    brief: true,
  });
};

// --- Start ------------------------------------------------------------------

for (const button of document.querySelectorAll("[data-page]"))
  button.onclick = () => {
    const { page } = button.dataset;
    if (page === current.page) return closeMenu();
    openPage(
      page === "web"
        ? (lastWebsite() ?? pageFromHash("#web"))
        : { page },
    );
  };
for (const button of document.querySelectorAll("[data-draw]"))
  button.onclick = () => canvas.toggle(true);
for (const button of document.querySelectorAll("[data-save-image]"))
  button.onclick = () => saveImage(button.dataset.saveImage);
$(".skip").onclick = (event) => {
  // Its address would replace the one that names the open page.
  event.preventDefault();
  $("#main").focus();
};
$("#frame-blank").onclick = async () => {
  if (await openPage({ page: "blank" })) canvas.toggle(true);
};
$("#frame-force").onclick = () => openWebsite(current.url, { force: true });
window.addEventListener("online", () => {
  // A website that is already open keeps its place.
  if (current.page === "web" && $("#web").dataset.frame === "offline")
    openWebsite(current.url);
});

function lastWebsite() {
  const url = $("#original").getAttribute("href");
  return url ? pageFromKey(`web:${url}`) : null;
}

$("#maxPages").value = canvas.settings.maxPages;
$("#budget").value = Math.round(canvas.settings.maxBytes / MB) || 1;
showPage(current);
await canvas.ready;
await saved.refresh();
