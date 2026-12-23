// The drawing on one page and its in-memory history. No DOM, no storage.
export const MAX_STROKES = 20000;
export const MAX_POINTS = 1000000;

const countPoints = (strokes) =>
  strokes.reduce((total, stroke) => total + stroke.points.length, 0);

export class InkDocument {
  constructor(strokes = []) {
    this.reset(strokes);
  }
  /** Opens another drawing and forgets the history of the previous one. */
  reset(strokes) {
    this.setStrokes(strokes);
    this.redoStack = [];
    this.replacements = [];
    this.redoBeforeStroke = [];
  }
  setStrokes(strokes) {
    this.strokes = strokes;
    this.pointCount = countPoints(strokes);
  }
  get isFull() {
    return this.strokes.length >= MAX_STROKES || this.pointCount >= MAX_POINTS;
  }
  get canUndo() {
    return this.strokes.length > 0 || this.replacements.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }
  begin(stroke) {
    this.strokes.push(stroke);
    this.pointCount += stroke.points.length;
    this.redoBeforeStroke = this.redoStack;
    this.redoStack = [];
  }
  /** Adds a point to the open stroke. Returns false at the point limit. */
  extend(stroke, point) {
    if (this.pointCount >= MAX_POINTS) return false;
    stroke.points.push(point);
    this.pointCount++;
    return true;
  }
  /** Swaps the open stroke's points, for example when it becomes a line. */
  reshape(stroke, points) {
    this.pointCount += points.length - stroke.points.length;
    stroke.points = points;
  }
  /** Removes the open stroke as if it had never been started. */
  cancel(stroke) {
    if (this.strokes.at(-1) !== stroke) return;
    this.strokes.pop();
    this.pointCount -= stroke.points.length;
    this.redoStack = this.redoBeforeStroke;
  }
  /** Clear, import and reload replace everything. Undo restores what was there. */
  replaceAll(strokes) {
    this.replacements.push({ before: this.strokes, after: [...strokes] });
    this.setStrokes(strokes);
    this.redoStack = [];
  }
  undo() {
    const replacement = this.replacements.at(-1);
    // Strokes added after a replacement are undone before the replacement.
    if (replacement && this.strokes.length <= replacement.after.length) {
      this.redoStack.push({ replacement: this.replacements.pop() });
      this.setStrokes([...replacement.before]);
      return true;
    }
    const stroke = this.strokes.pop();
    if (!stroke) return false;
    this.pointCount -= stroke.points.length;
    this.redoStack.push({ stroke });
    return true;
  }
  redo() {
    const step = this.redoStack.pop();
    if (!step) return false;
    if (step.replacement) {
      this.replacements.push(step.replacement);
      this.setStrokes([...step.replacement.after]);
    } else {
      this.strokes.push(step.stroke);
      this.pointCount += step.stroke.points.length;
    }
    return true;
  }
}
