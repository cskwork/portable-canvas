// Which page is open, how it is stored and how it is named. No DOM access.
import { safeAddress } from "../src/model.js";

export const DEFAULT_WEBSITE = "https://ko.wikipedia.org/wiki/만년필";

const TITLES = { reading: "읽을거리", blank: "빈 종이" };
const WEB = "web:";
const DEMO = "demo:";

export const pageStorageKey = ({ page, url }) =>
  page === "web" ? WEB + url : DEMO + page;

/** Drawings of other hosts on this origin (such as the example) give null. */
export function pageFromKey(key) {
  if (key.startsWith(WEB)) {
    try {
      return { page: "web", url: safeAddress(key.slice(WEB.length)) };
    } catch {
      return null;
    }
  }
  const page = key.startsWith(DEMO) ? key.slice(DEMO.length) : "";
  return Object.hasOwn(TITLES, page) ? { page } : null;
}

export function pageTitle({ page, url }) {
  if (page !== "web") return TITLES[page];
  const { hostname, pathname } = new URL(url);
  const path = pathname === "/" ? "" : readableAddress(pathname);
  return hostname.replace(/^www\./, "") + path;
}

/** Shows encoded letters as written; a malformed escape stays as it is. */
export function readableAddress(url) {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
}

export function pageFromHash(hash) {
  const value = hash.slice(1);
  if (value === "blank") return { page: "blank" };
  if (value === "web") return { page: "web", url: safeAddress(DEFAULT_WEBSITE) };
  if (value.startsWith("web=")) {
    try {
      return { page: "web", url: safeAddress(decodeURIComponent(value.slice(4))) };
    } catch {}
  }
  return { page: "reading" };
}

export function pageHash({ page, url }) {
  if (page === "reading") return "";
  return page === "web" ? `#web=${encodeURIComponent(url)}` : `#${page}`;
}

/** Saved pages that still hold ink, most recent first. */
export function savedPages(rows) {
  const EMPTY_BYTES = "[]".length;
  return rows
    .filter((row) => row.bytes > EMPTY_BYTES)
    .map((row) => ({ ...row, target: pageFromKey(row.key) }))
    .filter((row) => row.target);
}

// These answered with X-Frame-Options or frame-ancestors on 2026-12-25. A page
// cannot ask the browser whether a frame was refused, so other sites get a note
// next to the frame, and the reader can still try these.
const BLOCKED_HOSTS = new Set([
  "naver.com", "m.naver.com", "news.naver.com", "n.news.naver.com",
  "map.naver.com", "cafe.naver.com", "google.com", "google.co.kr",
  "news.google.com", "youtube.com", "m.youtube.com", "ebs.co.kr",
  "ebsi.co.kr", "instagram.com", "facebook.com", "x.com", "github.com",
  "netflix.com", "namu.wiki", "chatgpt.com", "canva.com",
]);
function isBlocked(url) {
  const { hostname, pathname } = new URL(url);
  // Players and maps made for embedding live under /embed on the same hosts.
  if (/(^|\/)embed(\/|$)/.test(pathname)) return false;
  return BLOCKED_HOSTS.has(hostname.replace(/^www\./, ""));
}

/** Why a website cannot open here, when that is known before loading it. */
export function frameProblem(url, { secure, online, force = false }) {
  if (!online) return "offline";
  if (secure && url.startsWith("http:")) return "insecure";
  return !force && isBlocked(url) ? "blocked" : null;
}

export function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const [value, unit] =
    bytes < 1024 * 1024
      ? [bytes / 1024, "KB"]
      : [bytes / 1024 / 1024, "MB"];
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${unit}`;
}

export function formatAge(time, now) {
  const minutes = Math.floor((now - time) / 60000);
  if (minutes < 1) return "방금 전";
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}시간 전` : `${Math.floor(hours / 24)}일 전`;
}
