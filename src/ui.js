import { css } from "./styles.js";
import { TEXT, statusText } from "./messages.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const p = (d) => ["path", { d }];
export const icons = {
  pen: [p("m16 3 5 5-12 12-6 1 1-6Z M13 6l5 5 M4 16l4 4")],
  fountain: [
    p("m12 2 7 13-3 6H8l-3-6Z M12 3v9 M8 21h8"),
    ["circle", { cx: "12", cy: "14", r: "2" }],
  ],
  highlighter: [p("M8 3h8v7l3 5v6H5v-6l3-5Z M8 10h8 M5 17h14")],
  eraser: [p("m14 3 7 7-10 11H6l-4-4Z M7 12l7 7 M11 21h11")],
  undo: [p("m8 5-5 5 5 5 M3 10h11a5 5 0 0 1 0 10h-4")],
  redo: [p("m16 5 5 5-5 5 M21 10H10a5 5 0 0 0 0 10h4")],
  image: [
    p("M21 10V4H3v15h8 M3 15l5-5 5 5 M18 13v8 M14.5 17.5 18 21l3.5-3.5"),
    ["circle", { cx: "15.5", cy: "8.5", r: "1.2" }],
  ],
  input: [p("m14 3 5 5-9 9-5 1 1-5Z M3 21h18")],
  close: [p("m6 6 12 12 M18 6 6 18")],
  straight: [p("M5 19 19 5 M3 17l4 4 M17 3l4 4")],
  clear: [p("M4 7h16 M9 7V4h6v3 M6 7l1 14h10l1-14 M10 11v6 M14 11v6")],
};
export const palette = [
  "#000000",
  "#0066ff",
  "#ff1717",
  "#fff000",
  "#91ef00",
  "#5731ef",
];
const pressable = ["pen", "fountain", "highlighter", "eraser"];
const toolbar = [
  "undo",
  "redo",
  "pen",
  "fountain",
  "highlighter",
  "eraser",
  "color",
  "image",
  "close",
];

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

function icon(name) {
  const svg = document.createElementNS(SVG_NS, "svg");
  for (const [attr, value] of Object.entries({
    "aria-hidden": "true",
    viewBox: "0 0 24 24",
    width: "24",
    height: "24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.65",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  }))
    svg.setAttribute(attr, value);
  for (const [tag, attrs] of icons[name]) {
    const shape = document.createElementNS(SVG_NS, tag);
    for (const [attr, value] of Object.entries(attrs)) shape.setAttribute(attr, value);
    svg.append(shape);
  }
  return svg;
}

function setting(field, label, min, max, ariaLabel, extraClass) {
  const range = { id: field, type: "range", min, max, "aria-label": ariaLabel };
  if (field === "width") range.step = "1";
  const box = el("div", { class: extraClass ? `setting ${extraClass}` : "setting" }, [
    el("label", { for: field }, [`${label} `, el("output", { id: `${field}-value` })]),
    el("input", range),
  ]);
  if (field === "sensitivity") box.hidden = true;
  return box;
}

/** Builds the widget's Shadow DOM content with DOM APIs only (no HTML parsing). */
export function createUI(locale, { inkOnly = true } = {}) {
  const text = TEXT[locale];
  const actionButton = (action) => {
    const label =
      action === "color"
        ? text.colorButton
        : action === "image" && inkOnly
          ? text.inkImage
          : text[action];
    const attrs = { "data-action": action, "aria-label": label, title: label };
    if (pressable.includes(action)) attrs["aria-pressed"] = "false";
    return el("button", attrs, [
      action === "color" ? el("span", { class: "dot" }) : icon(action),
    ]);
  };
  const option = (action, attrs = {}) =>
    el("button", { class: "option", "data-action": action, ...attrs }, [
      icon(action),
      el("span", {}, [text[action]]),
    ]);
  const statusAction = (action, label) => {
    const button = el("button", { class: "status-action", "data-action": action }, [label]);
    button.hidden = true;
    return button;
  };

  const panel = el("section", { class: "panel", "data-view": "settings", "aria-label": text.settings }, [
    el("header", {}, [
      el("h2", {}, [text.pen]),
      el(
        "button",
        {
          "data-action": "close-panel",
          "aria-label": text.closeSettings,
          title: text.closeSettings,
        },
        [icon("close")],
      ),
    ]),
    setting("width", text.width, "1", "64", text.widthLabel),
    setting("sensitivity", text.sensitivity, "0", "100", text.sensitivityLabel, "sensitivity"),
    setting("opacity", text.opacity, "0", "100", text.opacityLabel, "opacity"),
    el("div", { class: "colors", role: "group", "aria-label": text.color }, [
      el("div", { "aria-hidden": "true" }, [text.color]),
      el("div", { class: "palette" }, [
        ...palette.map((color, i) =>
          el(
            "button",
            {
              class: "swatch",
              "data-color": color,
              "aria-label": text.swatches[i],
              title: text.swatches[i],
              "aria-pressed": "false",
              style: `--color:${color}`,
            },
            [el("span")],
          ),
        ),
        el("label", { class: "custom", title: text.customColor }, [
          el("span"),
          el("input", { type: "color", "aria-label": text.customColor }),
        ]),
      ]),
    ]),
    el("div", { class: "options" }, [
      option("straight", { "aria-pressed": "false" }),
      option("input", { "aria-pressed": "false" }),
      option("clear"),
    ]),
  ]);
  panel.hidden = true;

  const controls = el(
    "div",
    { class: "controls", role: "toolbar", "aria-label": text.toolbar },
    toolbar.map(actionButton),
  );
  controls.hidden = true;

  const status = el("div", { class: "status", "data-state": "opening" }, [
    el("span", { class: "status-text", role: "status", "aria-live": "polite" }, [
      statusText(locale, "Opening local storage…", { state: "opening" }),
    ]),
    statusAction("retry", text.retry),
    statusAction("openLatest", text.latest),
    statusAction("backup", text.backup),
  ]);
  const hint = el("div", { class: "hint" }, [
    el("span", { class: "hint-text", role: "status" }),
    statusAction("allowFingers", text.allowFingers),
  ]);
  hint.hidden = true;

  const fragment = document.createDocumentFragment();
  fragment.append(
    el("style", {}, [css]),
    el("canvas", { role: "img", "aria-label": text.surface }),
    el("div", { class: "notes" }, [hint, status]),
    panel,
    controls,
    el(
      "button",
      { class: "toggle", "aria-label": text.toggle, title: text.toggle, "aria-pressed": "false" },
      [icon("pen")],
    ),
  );
  return fragment;
}
