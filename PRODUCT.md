# Portable Canvas

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users and purpose

People drawing notes over a web page with Apple Pencil, an Android stylus, fingers, or a mouse. A pen icon switches drawing on and restores the page's saved marks.

## Agreed scope

Embeddable drawing widget plus standalone demo. Local IndexedDB storage, compact stroke data, autosave after drawing and periodic checkpoints, visible save status, undo/redo, eraser, color and width, optional pen-only input, export/import. Configurable retention defaults to 50 recently used pages and 50 MB, evicting least recently used saved drawings. Only the active page's strokes are loaded in memory.

An iframe workspace supports sites that allow embedding. Cross-origin drawings are viewport overlays, not content-anchored annotations, and internal navigation cannot be tracked reliably. No extension, proxy, cloud account, or hosted deployment is included. Delivery is the user-authorized public cskwork/portable-canvas GitHub repository, a Vercel landing page and demo, and a project entry in the existing portfolio.

## Stack

Implementation choice: plain JavaScript modules, HTML and CSS to keep the embeddable runtime independent of frameworks. The user approved the scope and asked to complete without further routine check-ins.

## Success checks

Browser checks cover input, restoration after reload, page isolation, retention, backups and storage failure. Physical stylus quality is unverified until tested on iPad and Android hardware.

## Principles

Keep drawing responsive. Report failed saves explicitly. Preserve unsaved work during failures. Local browser storage is not a permanent backup.

## Reading experience reference

The approved Millie reading-app screenshot guides the drawing controls: one small pen button at rest, a thin white icon toolbar while drawing, and a rounded white settings panel above it. Four working tools are pen, fountain pen, highlighter, and eraser. Each remembers its own width, color, opacity, and fountain pressure sensitivity locally. Undo, redo, close, and optional pen-only input remain available. Saving is automatic; the place of the save button now saves an image, because people looked for a file there. Later additions within the same design: straight lines, finger scrolling while drawing, undo for clear and import, and PNG export of the ink (in the demo's article, together with the text). No selection, laser, or cloud placeholders are included.
