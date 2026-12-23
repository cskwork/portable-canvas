// Finger scrolling while the drawing surface covers the page. No DOM access.
// A second finger that lands this soon means "scroll", not a resting palm.
const SECOND_FINGER_MS = 250;

export const isScrollGesture = (firstLandedAt, now) =>
  now - firstLandedAt < SECOND_FINGER_MS;

export class TouchPan {
  fingers = new Map();
  active = false;

  land(event) {
    const { pointerId, clientX: x, clientY: y, timeStamp: landedAt } = event;
    this.fingers.set(pointerId, { x, y, landedAt });
  }
  /** When the newest finger still down landed; -Infinity without fingers. */
  get lastLanding() {
    return Math.max(...[...this.fingers.values()].map((f) => f.landedAt));
  }
  /** Returns how far the middle of all fingers moved, or null when idle. */
  move(event) {
    const finger = this.fingers.get(event.pointerId);
    if (!finger) return null;
    const before = this.center();
    finger.x = event.clientX;
    finger.y = event.clientY;
    if (!this.active) return null;
    const after = this.center();
    return [after[0] - before[0], after[1] - before[1]];
  }
  lift(event) {
    this.fingers.delete(event.pointerId);
    if (!this.fingers.size) this.active = false;
  }
  reset() {
    this.fingers.clear();
    this.active = false;
  }
  center() {
    let x = 0,
      y = 0;
    for (const finger of this.fingers.values()) {
      x += finger.x;
      y += finger.y;
    }
    return [x / this.fingers.size, y / this.fingers.size];
  }
}
