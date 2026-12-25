import { strokeWidth } from "./model.js";
import { imageFrame, inkBounds, strokeBounds } from "./geometry.js";

const isLegacy = (stroke) =>
  stroke.brushVersion !== 2 && stroke.opacity === undefined;

/**
 * Draws strokes onto a visible canvas through two hidden ones: `committed`
 * holds finished strokes and `mask` holds one opaque stroke, so opacity is
 * applied once per stroke instead of once per segment.
 */
export class InkRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.committed = document.createElement("canvas");
    this.mask = document.createElement("canvas");
    this.scale = 1;
    this.origin = [0, 0];
  }
  resize(width, height, scale) {
    this.scale = scale;
    for (const canvas of [this.canvas, this.committed, this.mask]) {
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
    }
  }
  clear(canvas) {
    const c = canvas.getContext("2d");
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (canvas === this.mask && this.maskBounds)
      c.clearRect(...this.maskBounds);
    else c.clearRect(0, 0, canvas.width, canvas.height);
    if (canvas === this.mask) this.maskBounds = null;
  }
  prepare(stroke, c) {
    const [x, y] = this.origin;
    c.setTransform(
      this.scale,
      0,
      0,
      this.scale,
      -x * this.scale,
      -y * this.scale,
    );
    c.globalAlpha = 1;
    c.globalCompositeOperation =
      c.canvas === this.committed &&
      stroke.brushVersion !== 2 &&
      stroke.tool === "eraser"
        ? "destination-out"
        : "source-over";
    c.strokeStyle = stroke.color;
    c.fillStyle = stroke.color;
    c.lineCap = "round";
    c.lineJoin = "round";
  }
  drawDot(stroke, point, c) {
    this.prepare(stroke, c);
    c.beginPath();
    c.arc(
      point[0],
      point[1],
      strokeWidth(stroke, point[2]) / 2,
      0,
      Math.PI * 2,
    );
    c.fill();
  }
  drawSegment(stroke, a, b, c) {
    this.prepare(stroke, c);
    c.lineWidth = strokeWidth(stroke, (a[2] + b[2]) / 2);
    c.beginPath();
    c.moveTo(a[0], a[1]);
    c.lineTo(b[0], b[1]);
    c.stroke();
  }
  drawPath(stroke, c) {
    this.drawDot(stroke, stroke.points[0], c);
    for (let i = 1; i < stroke.points.length; i++)
      this.drawSegment(stroke, stroke.points[i - 1], stroke.points[i], c);
  }
  composite(c, stroke) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation =
      stroke.tool === "eraser" ? "destination-out" : "source-over";
    c.globalAlpha = stroke.tool === "eraser" ? 1 : (stroke.opacity ?? 1);
    if (this.maskBounds) {
      const [x, y, width, height] = this.maskBounds;
      c.drawImage(this.mask, x, y, width, height, x, y, width, height);
    } else c.drawImage(this.mask, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
  }
  /** Redraws only the stroke being drawn. */
  drawActive(stroke) {
    this.clear(this.mask);
    this.drawPath(stroke, this.mask.getContext("2d"));
  }
  extendActive(stroke, segments) {
    const c = this.mask.getContext("2d");
    for (const [a, b] of segments) this.drawSegment(stroke, a, b, c);
  }
  commitActive(stroke) {
    this.composite(this.committed.getContext("2d"), stroke);
  }
  present(active) {
    this.clear(this.canvas);
    this.ctx.globalCompositeOperation = "source-over";
    this.ctx.globalAlpha = 1;
    this.ctx.drawImage(this.committed, 0, 0);
    if (active) this.composite(this.ctx, active);
  }
  /** Replays the drawing. Strokes outside the canvas are skipped. */
  render(strokes, active) {
    const committed = this.committed.getContext("2d");
    this.clear(this.committed);
    for (const stroke of strokes) {
      if (stroke === active) continue;
      if (isLegacy(stroke)) {
        this.drawPath(stroke, committed);
        continue;
      }
      const area = this.visibleArea(stroke);
      if (!area) continue;
      this.clear(this.mask);
      this.maskBounds = area;
      this.drawPath(stroke, this.mask.getContext("2d"));
      this.composite(committed, stroke);
    }
    if (active) this.drawActive(active);
    this.present(active);
  }
  visibleArea(stroke) {
    const { left, top, right, bottom } = strokeBounds(stroke);
    const [ox, oy] = this.origin;
    const x = Math.max(0, Math.floor((left - ox) * this.scale));
    const y = Math.max(0, Math.floor((top - oy) * this.scale));
    const width =
      Math.min(this.mask.width, Math.ceil((right - ox) * this.scale)) - x;
    const height =
      Math.min(this.mask.height, Math.ceil((bottom - oy) * this.scale)) - y;
    return width > 0 && height > 0 ? [x, y, width, height] : null;
  }
}

/**
 * Draws only the ink, cropped to it or to the given `bounds`. Returns null for
 * a page without ink.
 */
export function renderImage(
  strokes,
  { background, bounds = inkBounds(strokes), ...frameOptions } = {},
) {
  if (!bounds) return null;
  const frame = imageFrame(bounds, frameOptions);
  const renderer = new InkRenderer(document.createElement("canvas"));
  renderer.resize(frame.width, frame.height, frame.scale);
  renderer.origin = [frame.x, frame.y];
  renderer.render(strokes);
  if (background) {
    const { ctx, canvas } = renderer;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  return renderer.canvas;
}
