# Embedding API

## Start / 시작하기

Paste this before `</body>`. 아래 코드를 `</body>` 바로 앞에 붙여 넣으세요. 설치할 것은 없습니다.

```html
<script type="module">
  import { mount } from "https://portable-canvas.vercel.app/src/widget.js";
  mount();
</script>
```

To host the files yourself, copy the `src/` folder of this repository and import `/src/widget.js` from your own site. 직접 올려 쓰려면 이 저장소의 `src` 폴더를 내 사이트에 복사하고 주소만 바꾸세요. Example / 예제: https://portable-canvas.vercel.app/examples/embed.html

## Options and methods

`mount(options)` returns a `PortableCanvas` instance.

Options: `target` (default `document.body`), `key` (default current URL without hash), `mode` (`document` default or `viewport`), `store` (a `DrawingStore` instance), `onStatus(text, detail)`, `onToggle(enabled)`, `onSaveImage()`, and `locale`.

`locale` is `"ko"` or `"en"`. Without it the widget follows `<html lang>`: Korean pages get Korean controls, all others English.

`onStatus` always receives the English `text`, whatever language is shown. `detail.state` is one of `saved`, `dirty`, `saving`, `load-failed`, `save-failed`, `stroke-limit`, `point-limit` or `settings-failed`. For save failures `detail.reason` is `conflict` or `budget` when the cause is known. Prefer `detail` over matching `text`. After a failure the widget tries again every 5 seconds and reports only the result; it does not retry a `conflict` until the drawing changes.

`onToggle` runs when drawing mode is turned on or off. `onSaveImage` replaces what the toolbar's image button does; without it the button downloads a PNG of the ink only and is labelled that way.

While drawing, the widget covers the page at `z-index: 2147483000`, so links and buttons below it do not react. Give a header that must stay usable a higher `z-index` and its own background, and set `--portable-canvas-inset-top` on `body` to its height so that messages appear below it.

Use a stable page key chosen by the host. Query strings are included by default; fragments are excluded. SPAs must explicitly call and await `setPage(nextKey)` before replacing page content. Internal navigation is not monitored automatically. Independent widgets share storage by default and use optimistic version checks; use a custom database name for separate collections.

- `ready`: resolves true when loading succeeds, false on storage failure. A visible failure allows export of any work kept in memory.
- `toggle(enabled?)`: enable or disable drawing. Drawing mode captures primary pointer input, including touch; disable it to interact with the underlying page.
- `setPage(key)`: resolves true after saving and loading the next page, false if blocked. Do not navigate the host on false. Do not call during initial loading; await `ready` first.
- `save()`: queued save, resolves boolean. Failures remain visible and retain in-memory strokes.
- `undo()`, `redo()`: active-page history; history is not persisted. Clear and import are each one undo step. In drawing mode Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z and Ctrl/Cmd+Y do the same, except while the host's own text field has focus.
- `clear()`: clear active drawing and schedule saving. `undo()` restores it until the page is switched or reloaded, so offer undo or confirm first.
- `export()`: return a JSON-compatible single-drawing backup.
- `import(data)`: validate and replace the active drawing, then save; resolves boolean. `undo()` restores the replaced drawing until the page is switched or reloaded.
- `toImage(options?)`: resolves a PNG `Blob` of the ink only, cropped to it, or `null` when there is no ink. Options: `background` (CSS color, transparent by default), `scale` (default 2) and `padding` (default 24 CSS px). Very large drawings are scaled down to fit browser canvas limits. The host page itself is never captured.
- `openLatest()`: after a `conflict`, take the drawing the other window saved; `undo()` brings this window's drawing back. Resolves boolean.
- `setRetention(maxPages, maxBytes)`: update settings. New limits apply to the next changed save.
- `destroy()`: finish and save, then remove listeners, timers and widget. Resolves false and leaves the widget available if save fails. Host must preserve the page or offer export when false.

`new DrawingStore(databaseName)` supports `load(key)`, `peek(key)` (read without changing retention order), `recents()`, `remove(key)`, `save(key, strokes, expectedVersion, settings)`, and `close()`. Store writes are atomic and versions must match. Raw storage records are implementation details; use backup format version 1 for interchange.

## Brush data compatibility

Backup format remains version 1. Stroke tools are `pen`, `fountain`, `highlighter`, and `eraser`. Optional `opacity` and `sensitivity` are finite numbers from 0 to 1; optional `brushVersion` is 2. Invalid fields are rejected before any drawing is replaced. Existing strokes without these fields retain their original pressure-width behavior, with opacity defaulting to 1. No database migration is required.

New strokes carry `brushVersion: 2`: pen and highlighter use a constant width, while fountain width responds to pressure and the saved sensitivity. Erasing removes ink. Opacity is composited once per stroke, so a single translucent stroke does not darken at segment joints or self-crossings. Separate strokes can overlap and darken naturally. Saved and restored strokes use the same rendering path.

While drawing, two fingers scroll the page in `document` mode; while fingers are blocked one finger does. A finger that cannot draw brings up a note with a button to allow it again, until a stylus has been used. A second finger that lands more than 250 ms after a stroke began is ignored, so a late palm does not remove ink. A pen ends any finger scrolling that a resting palm started. Straight lines are stored as ordinary two-point strokes.

Per-tool settings are stored under `portable-canvas-settings.tools` without changing retention settings. Rendering uses three viewport-sized canvases, capped at device pixel ratio 2, rather than page-height bitmaps. Pointer movement updates the current stroke mask and composites it over the committed bitmap; history is replayed only when needed for resize, scroll, restoration or history changes. Replayed modern strokes composite only their clipped bounds.
