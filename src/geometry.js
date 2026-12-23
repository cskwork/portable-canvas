// Pure shape and size rules shared by input, rendering and image export.
const SNAP_RADIANS = (6 * Math.PI) / 180;

export function strokeBounds(stroke) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const [x, y] of stroke.points) {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  }
  const pad = stroke.width / 2 + 2;
  return {
    left: left - pad,
    top: top - pad,
    right: right + pad,
    bottom: bottom + pad,
  };
}

/** Area covered by ink. Eraser strokes add none. Null when there is no ink. */
export function inkBounds(strokes) {
  let area = null;
  for (const stroke of strokes) {
    if (stroke.tool === "eraser") continue;
    const next = strokeBounds(stroke);
    area = area
      ? {
          left: Math.min(area.left, next.left),
          top: Math.min(area.top, next.top),
          right: Math.max(area.right, next.right),
          bottom: Math.max(area.bottom, next.bottom),
        }
      : next;
  }
  return area;
}

/** Two points of equal pressure; nearly level or upright lines snap. */
export function straightLine([x1, y1, p1], [x2, y2, p2]) {
  const angle = Math.atan2(Math.abs(y2 - y1), Math.abs(x2 - x1));
  const pressure = Math.max(p1, p2);
  const end =
    angle < SNAP_RADIANS
      ? [x2, y1]
      : Math.PI / 2 - angle < SNAP_RADIANS
        ? [x1, y2]
        : [x2, y2];
  return [
    [x1, y1, pressure],
    [...end, pressure],
  ];
}

/** Crop and scale for an image that stays inside browser canvas limits. */
export function imageFrame(
  bounds,
  { scale = 2, padding = 24, maxSide = 8192, maxArea = 12_000_000 } = {},
) {
  const x = Math.floor(bounds.left - padding),
    y = Math.floor(bounds.top - padding),
    width = Math.ceil(bounds.right + padding) - x,
    height = Math.ceil(bounds.bottom + padding) - y;
  const fitted = Math.min(
    scale,
    maxSide / Math.max(width, height),
    Math.sqrt(maxArea / (width * height)),
  );
  return { x, y, width, height, scale: fitted };
}
