// The deployed policy once blocked the website frame and the embed example.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const policy = Object.fromEntries(
  JSON.parse(read("vercel.json"))
    .headers.flatMap((rule) => rule.headers)
    .find((header) => header.key === "Content-Security-Policy")
    .value.split(";")
    .map((directive) => directive.trim().split(/\s+/))
    .map(([name, ...sources]) => [name, sources]),
);

test("deployed policy lets the demo open websites over https", () => {
  assert.deepEqual(policy["frame-src"], ["https:"]);
});
test("no page relies on inline script, which the policy blocks", () => {
  assert.deepEqual(policy["script-src"], ["'self'"]);
  for (const page of ["index.html", "demo.html", "examples/embed.html"]) {
    const html = read(page);
    for (const [tag] of html.matchAll(/<script\b[^>]*>/g))
      assert.match(tag, /\ssrc=/, `${page}: ${tag}`);
    assert.doesNotMatch(html, /\son[a-z]+\s*=\s*"/, page);
  }
});
test("the copied code can load the widget from another site", () => {
  const { headers } = JSON.parse(read("vercel.json"));
  const rule = headers.find(({ source }) => source === "/src/(.*)");
  assert.deepEqual(rule.headers, [
    { key: "Access-Control-Allow-Origin", value: "*" },
  ]);
  for (const page of ["index.html", "examples/embed.html"])
    assert.match(
      read(page),
      /from\s+"https:\/\/portable-canvas\.vercel\.app\/src\/widget\.js";\s+mount\(/,
      page,
    );
});
