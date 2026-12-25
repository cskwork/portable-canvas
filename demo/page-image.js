// One image of a page element together with the ink on top of it. The browser
// lays out a copy of the element inside an SVG image, so nothing is uploaded.
import { imageFrame, inkBounds } from "../src/geometry.js";
import { renderImage } from "../src/render.js";

const SVG_NS = "http://www.w3.org/2000/svg";

export async function pageImage(element, strokes, background) {
  const box = element.getBoundingClientRect();
  const page = {
    left: box.left + scrollX,
    top: box.top + scrollY,
    right: box.right + scrollX,
    bottom: box.bottom + scrollY,
  };
  const bounds = union(page, inkBounds(strokes) ?? page);
  const frame = imageFrame(bounds);
  const { scale } = frame;
  const picture = await loadImage(copyAsSvg(element, box, scale));
  const canvas = renderImage(strokes, { bounds });
  const context = canvas.getContext("2d");
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalCompositeOperation = "destination-over";
  context.drawImage(
    picture,
    (page.left - frame.x) * scale,
    (page.top - frame.y) * scale,
    box.width * scale,
    box.height * scale,
  );
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve));
  if (!blob) throw new Error("This browser could not create the image.");
  return blob;
}

/** The smallest box around both. */
export function union(a, b) {
  return {
    left: Math.min(a.left, b.left),
    top: Math.min(a.top, b.top),
    right: Math.max(a.right, b.right),
    bottom: Math.max(a.bottom, b.bottom),
  };
}

function copyAsSvg(element, { width, height }, scale) {
  const copy = element.cloneNode(true);
  const sources = [element, ...element.querySelectorAll("*")];
  [copy, ...copy.querySelectorAll("*")].forEach((node, index) => {
    const style = getComputedStyle(sources[index]);
    let css = "";
    for (const name of style) css += `${name}:${style.getPropertyValue(name)};`;
    node.setAttribute("style", css);
    node.removeAttribute("id");
  });
  copy.style.margin = "0";
  // Buttons keep their room but mean nothing in a picture.
  for (const node of copy.querySelectorAll("[data-not-in-image] *"))
    node.style.visibility = "hidden";
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", width * scale);
  svg.setAttribute("height", height * scale);
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const holder = document.createElementNS(SVG_NS, "foreignObject");
  holder.setAttribute("width", "100%");
  holder.setAttribute("height", "100%");
  holder.append(copy);
  svg.append(holder);
  return svg;
}

async function loadImage(svg) {
  const image = new Image();
  // A data address, because a blob address makes the canvas unreadable.
  image.src =
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await image.decode();
  return image;
}
