// Serves dist/ with the headers from vercel.json, so a policy that would break
// the deployed site also breaks here. `npm start` sends no such headers.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL("..", import.meta.url)), "dist");
const port = Number(process.env.PORT) || 4173;
const config = JSON.parse(
  await readFile(new URL("../vercel.json", import.meta.url), "utf8"),
);
const headersFor = (pathname) =>
  Object.fromEntries(
    config.headers
      .filter((rule) => new RegExp(`^${rule.source}$`).test(pathname))
      .flatMap((rule) => rule.headers)
      .map((h) => [h.key, h.value]),
  );
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

createServer(async (request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  const headers = headersFor(pathname);
  try {
    // normalize() on an absolute path cannot climb above the root.
    const path = normalize(decodeURIComponent(pathname));
    const file = join(root, path.endsWith("/") ? path + "index.html" : path);
    const body = await readFile(file);
    const type = types[extname(file)] ?? "application/octet-stream";
    response.writeHead(200, { ...headers, "Content-Type": type }).end(body);
  } catch {
    response.writeHead(404, headers).end("Not found");
  }
}).listen(port, "127.0.0.1", () =>
  console.log(`Preview with production headers: http://127.0.0.1:${port}/`),
);
