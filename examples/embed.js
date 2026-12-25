import { mount } from "../src/widget.js";

window.canvas = mount({ key: "example:stable-article-id" });
document.querySelector("#draw").onclick = () => window.canvas.toggle(true);
