# Portable Canvas

A dependency-free drawing layer you can drop onto a web page you control: pen, fountain pen, highlighter and eraser, autosaved per page in the browser's IndexedDB.

Live: https://portable-canvas.vercel.app (landing) · https://portable-canvas.vercel.app/demo.html (drawing demo)

![Drawing demo with the color palette open](assets/demo-desktop.png)

## Problem it solves

Underlining and leaving handwritten notes on a page you are reading usually means leaving the page for a separate note app. Portable Canvas puts a pen button on the page itself. Tap it to draw with Apple Pencil, an Android stylus, a finger or a mouse, and the marks for that page come back the next time it opens. Nothing leaves the browser: there is no account, server or runtime dependency.

## Architecture

```mermaid
flowchart LR
  subgraph Host page
    A[app.js demo shell<br/>page switch, iframe, import/export] -->|mount, setPage| W
  end
  subgraph "src/widget.js PortableCanvas (Shadow DOM)"
    W[Pointer handlers<br/>down / move / up] -->|coalesced points| S[(src/ink.js InkDocument<br/>strokes, undo, redo)]
    W -->|segments per animation frame| M[mask canvas<br/>current stroke]
    M -->|composite once with opacity| C[committed canvas<br/>finished strokes]
    C --> V[visible canvas]
    M --> V
    S -->|replay on scroll, resize, undo, load| C
  end
  S -->|400 ms debounce, 5 s checkpoint,<br/>visibilitychange, pagehide| Q[save queue]
  Q --> D[src/storage.js DrawingStore]
  D -->|one readwrite transaction| I[(IndexedDB<br/>drawings + meta)]
  D -.-> R[src/model.js<br/>retentionPlan, validateDrawing, strokeWidth]
```

Deeper notes: [docs/architecture.md](docs/architecture.md). Decision records: [docs/adr/](docs/adr/).

## Key technical decisions

- **Three viewport-sized canvases instead of a page-sized bitmap** (`src/render.js` `InkRenderer`). The visible canvas shows a committed bitmap plus a mask holding only the in-progress stroke. The device pixel ratio is capped at 2. Strokes are stored in document coordinates, so ink follows host scrolling while memory stays bounded by the viewport. See [ADR 0001](docs/adr/0001-viewport-canvases-with-stroke-mask.md).
- **Opacity is applied once per stroke** (`composite` in `src/render.js`). Each stroke is drawn opaque into the mask, then composited with its opacity. A 35% highlighter therefore does not darken where segments join or the stroke crosses itself. The eraser composites with `destination-out`.
- **Atomic save with optimistic versioning and LRU retention** (`src/storage.js` `save`, `src/model.js` `retentionPlan`). The version check, eviction of least recently accessed pages and the write all happen in one IndexedDB transaction. If another window saved first, the save aborts instead of overwriting it. See [ADR 0002](docs/adr/0002-atomic-indexeddb-save-with-version-check.md).
- **Stroke format evolves through a `brushVersion` field, with no database migration** (`src/model.js` `strokeWidth`, `validateDrawing`). Strokes without `brushVersion: 2` keep the original pressure curve, so old drawings and version-1 backups render unchanged. See [ADR 0003](docs/adr/0003-brush-version-field-instead-of-migration.md).
- **Input is filtered, not palm-detected** (`down` in `src/widget.js`). Only one pointer draws at a time, and it uses pointer capture. Coalesced events are used when the browser provides them, and the optional *Block fingers* mode ignores touch and mouse. Two fingers scroll the page while drawing, and one finger does in *Block fingers* mode (`src/pan.js`). There is no palm-rejection heuristic beyond this.

## Run locally

Requires Node.js 22+ and Python 3 (for the static dev server).

```sh
npm ci
npm run check   # syntax check of every script
npm test        # node --test (Node built-in runner, fake-indexeddb)
npm start       # http://localhost:4173 landing, /demo.html drawing demo
npm run preview # http://localhost:4173 built site with the production security headers
npm run build   # copies the public assets into dist/ (what Vercel serves)
```

No bundler is used. `npm run build` only copies an explicit list of files (`scripts/build.mjs`). Serve over HTTP or HTTPS. Opening the HTML as a file will not load ES modules reliably.

## Testing

`npm test` on 2026-12-25 (Node 22): **45 passed, 0 failed, 0 skipped**.

- `tests/model.test.js`: backup validation, per-tool settings, pressure-width curves, address trimming, page keys and count-based retention.
- `tests/storage.test.js`: IndexedDB round trip with `fake-indexeddb`, version conflicts, atomic LRU and byte-budget retention, oversized-save protection, URL and settings validation.
- `tests/ink.test.js` and `tests/geometry.test.js`: undo and redo across clear and import, point limits, line snapping, image size limits and finger scrolling.
- `tests/demo-pages.test.js`: stored page keys, page addresses, names and website-frame problems.
- `tests/deployment.test.js`: the production security policy still allows the website frame, no page needs inline script, and other sites may load `src/`.
- `tests/widget.test.js`: the save queue with edits during a transaction, failed saves blocking page switches, guards during page transitions, and single-pass opacity compositing, palms, and two-finger scrolling without a stroke.

CI (`.github/workflows/ci.yml`) runs `npm ci`, `npm run check`, `npm test` and `npm run build` on pull requests and pushes to `main`.

`npm run test:browser` drives real Chromium through the `ego-browser` CLI against a server you start first. It is not part of CI. On 2026-12-23 all 42 checks passed against `npm run preview`; the suite was not run again after the changes of 2026-12-25. `PC_BASE_URL` and `PC_EVIDENCE_DIR` change the page under test and the receipt folder. Earlier results are in [VERIFICATION.md](VERIFICATION.md) and `evidence/`.

## Embed

Paste this before `</body>`. Nothing has to be installed.

```html
<script type="module">
  import { mount } from "https://portable-canvas.vercel.app/src/widget.js";
  mount();
</script>
```

That address always serves the latest version. To pin a version, copy the `src/` folder to your own server and import `/src/widget.js`. Without a `key` each page address has its own drawing; use `mount({ key: "article:stable-id" })` when the address can change. A site with a Content-Security-Policy must allow the script address, or host the files itself.

The widget is the `src/` folder, unminified. `demo/` and `app.js` belong to the demo and are not needed.

The floating pen and toolbar use Shadow DOM. Keep the widget outside transformed or contained ancestors. Marks are geometric, not text anchors. Reflow, changed text, nested scroll containers, zoom or responsive layout can shift the content under them. Full API: [API.md](API.md). Example: [examples/embed.html](examples/embed.html).

## Local saving

- IndexedDB holds a `drawings` store (strokes) and a separate small `meta` store (bytes, last access, version). Listing recent pages does not load any drawing.
- Saving runs about 400 ms after a stroke and every 5 seconds while there are unsaved changes, including partial strokes. It also runs on `visibilitychange` (hidden) and `pagehide`. "Saved locally" appears only after the transaction completes. Saving on close is best effort.
- Retention defaults to 50 pages and 50 MB of serialized stroke data. The least recently accessed pages are evicted first. A drawing larger than the budget fails without evicting other pages.
- Each page is limited to 20,000 strokes and 1,000,000 points. Backups are limited to 50 MB.
- Undo and redo history lives in memory only. Undo also restores a drawing replaced by clear or import. Clear saves an empty drawing for the active page only.
- Storage belongs to the browser profile and origin. It can be cleared or evicted, so keep exports of important work.

## Drawing tools

Tap the pen icon to draw. The dot in the toolbar shows the current color; tap it to pick another. The picture icon saves an image. Saving the drawing itself is automatic, so there is no save button. Tapping another tool selects it. Tapping the selected tool again opens or closes its settings. Drawing on the page closes an open panel. Each tool remembers its own width and, for ink tools, opacity and color. The fountain pen also has pressure sensitivity. Every tool can draw straight lines, by option or by holding Shift; nearly level and upright lines snap. Ctrl/Cmd+Z undoes and Ctrl/Cmd+Shift+Z redoes. Escape closes the panel and then drawing mode. The keys are ignored while a text field of the host page has focus.

Controls follow the page language (`<html lang>`): Korean or English. The widget saves a PNG of the ink alone; the page underneath is not captured unless the host passes `onSaveImage`. The demo does so for its own article (`demo/page-image.js`): the browser lays the article out again inside an SVG image, and the ink is drawn on top. The toolbar fits one row down to 360 px and scrolls sideways below that.

The toolbar layout drew on a reading app's pen UI (see VERIFICATION.md). It is an original implementation, not a copy of that app.

## Website frames

The demo's website mode opens `https` addresses in the page and offers others in a new tab. It accepts only HTTP(S) addresses without credentials, in a sandboxed iframe. Ink there is a **viewport overlay**: it is not attached to the site's content and cannot follow navigation inside the frame. Opening the address or the page again returns the frame to the site the ink was drawn on. Many sites refuse to be embedded, and a page cannot ask the browser whether that happened. The demo therefore knows some popular sites that refuse (`demo/pages.js`, checked on 2026-12-25) and says so in the frame; for others only the note above the frame explains an empty one. Back and forward move between the demo's pages. This is not a browser extension or a proxy.

## Limitations and next steps

- Real Apple Pencil latency, Android stylus pressure and device palm rejection have not been tested on hardware. Browser checks use synthetic pointer events.
- While drawing mode is on, a resting palm can start a stroke unless *Block fingers* is enabled.
- If another tab evicts the active page, this tab's next save is reported as a version conflict. Export, then reload.
- The browser regression suite needs the `ego-browser` CLI, so CI does not run it. Porting it to Playwright would let CI cover real input.

## 한국어 요약

Portable Canvas는 웹 페이지 위에 펜, 만년필, 형광펜, 지우개로 필기하고 페이지별로 브라우저 IndexedDB에 자동 저장하는 의존성 없는 드로잉 레이어입니다. 화면 크기 캔버스 3장과 획 단위 마스크 합성으로 메모리를 제한하고, 한 트랜잭션 안에서 버전 확인과 LRU 보존 정책을 함께 처리해 다른 창의 저장을 덮어쓰지 않습니다.
