// The one message at the bottom of the demo. It shares that place with the
// drawing tools' panel, so only one of the two is ever on screen.
const BRIEF_MS = 7000;

export class Notice {
  /** `toast` holds a text, an action button and a close button, in that order. */
  constructor({ toast, panel, closePanel }) {
    Object.assign(this, { toast, panel, closePanel });
    [this.label, this.button, this.closeButton] = toast.children;
    this.closeButton.onclick = () => this.hide();
    this.open = false;
    new MutationObserver(() => this.panelChanged()).observe(panel, {
      attributes: true,
      attributeFilter: ["hidden"],
    });
  }
  /** A `brief` message leaves nothing to do, so it goes away by itself. */
  show(text, { action, brief = false } = {}) {
    clearTimeout(this.timer);
    this.closePanel();
    this.open = true;
    this.action = action && isAvailable(action) ? action : null;
    this.brief = brief;
    this.label.textContent = text;
    this.button.hidden = !this.action;
    this.button.textContent = this.action?.label ?? "";
    this.button.onclick = () => {
      this.hide();
      action?.run();
    };
    // Reopening puts the notice above whatever joined the top layer since.
    this.setVisible(false);
    this.setVisible(true);
    if (brief) this.timer = setTimeout(() => this.hide(), BRIEF_MS);
  }
  hide() {
    clearTimeout(this.timer);
    this.open = false;
    this.action = null;
    this.setVisible(false);
  }
  /** An offer stays while it still works; new ink answers any other message. */
  drawingChanged({ edited }) {
    if (!this.open) return;
    if (this.action ? !isAvailable(this.action) : edited) this.hide();
  }
  /** The panel the reader just opened comes first; what still matters returns. */
  panelChanged() {
    if (!this.open) return;
    if (this.brief && !this.panel.hidden) this.hide();
    else this.setVisible(this.panel.hidden);
  }
  setVisible(visible) {
    if (this.toast.matches(":popover-open") === visible) return;
    if (visible) this.toast.showPopover();
    else this.toast.hidePopover();
  }
}

const isAvailable = (action) => action.isAvailable?.() ?? true;
