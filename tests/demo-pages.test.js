import test from "node:test";
import assert from "node:assert/strict";
import {
  formatAge,
  formatSize,
  frameProblem,
  pageFromHash,
  pageFromKey,
  pageHash,
  pageStorageKey,
  pageTitle,
  readableAddress,
  savedPages,
} from "../demo/pages.js";

test("storage keys written by earlier versions still open", () => {
  for (const key of ["demo:reading", "demo:blank", "web:https://example.com/"])
    assert.equal(pageStorageKey(pageFromKey(key)), key);
  for (const key of ["demo:toString", "demo:web", "example:x", "web:nonsense://"])
    assert.equal(pageFromKey(key), null);
});
test("page addresses survive a reload and reject unsafe websites", () => {
  const web = { page: "web", url: "https://example.com/a?b=1&c=%ED%8E%9C" };
  for (const page of [{ page: "reading" }, { page: "blank" }, web])
    assert.deepEqual(pageFromHash(pageHash(page)), page);
  assert.deepEqual(pageFromHash("#web=javascript%3A%2F%2Fx"), {
    page: "reading",
  });
  assert.deepEqual(pageFromHash("#web=%E0%A4%A"), { page: "reading" });
});
test("the list names pages and leaves out empty or foreign drawings", () => {
  const rows = [
    { key: "web:https://www.example.com/%ED%8E%9C", bytes: 90 },
    { key: "demo:blank", bytes: 2 },
    { key: "example:article", bytes: 90 },
  ];
  assert.deepEqual(
    savedPages(rows).map((row) => pageTitle(row.target)),
    ["example.com/펜"],
  );
  assert.equal(readableAddress("https://a.b/%E0%A4%A"), "https://a.b/%E0%A4%A");
});
test("known frame problems, sizes and ages are described", () => {
  const live = { secure: true, online: true };
  assert.equal(frameProblem("https://a.b/", live), null);
  assert.equal(frameProblem("http://a.b/", live), "insecure");
  assert.equal(frameProblem("http://a.b/", { ...live, secure: false }), null);
  assert.equal(frameProblem("https://a.b/", { ...live, online: false }), "offline");
  for (const url of ["https://www.naver.com/", "https://naver.com/", "https://m.youtube.com/watch?v=1"]) {
    assert.equal(frameProblem(url, live), "blocked", url);
    assert.equal(frameProblem(url, { ...live, force: true }), null, url);
  }
  for (const url of ["https://www.youtube.com/embed/abc", "https://ko.dict.naver.com/", "https://naver.com.example.org/"])
    assert.equal(frameProblem(url, live), null, url);
  assert.deepEqual([12, 2048, 50 * 1024 * 1024].map(formatSize), [
    "12 B",
    "2.0 KB",
    "50 MB",
  ]);
  assert.deepEqual(
    [0, 5, 120, 60 * 49].map((m) => formatAge(0, m * 60000)),
    ["방금 전", "5분 전", "2시간 전", "2일 전"],
  );
});
