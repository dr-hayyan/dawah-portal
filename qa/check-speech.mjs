/* focused check: speech hits, timestamps, mobile search */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const DIST = process.env.DP_DIST ? path.resolve(process.env.DP_DIST) : path.resolve(import.meta.dirname, "..", "dist");
const OUT = "/downloads/shots";
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const file = path.join(DIST, p);
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { "content-type": MIME[".html"] });
    return res.end(fs.readFileSync(path.join(DIST, "404.html")));
  }
  res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
  res.end(fs.readFileSync(file));
});
await new Promise((r) => server.listen(8097, r));
const base = "http://127.0.0.1:8097";

const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars", "--force-color-profile=srgb"] });
const problems = [];

async function page(viewport) {
  const p = await browser.newPage();
  await p.setViewport(viewport);
  await p.setRequestInterception(true);
  p.on("request", (req) => {
    const u = req.url();
    if (u.includes("ytimg.com")) return req.respond({ status: 200, contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAAAAACw=", "base64") }).catch(() => {});
    if (u.includes("youtube.com") || u.includes("google")) return req.abort().catch(() => {});
    req.continue().catch(() => {});
  });
  p.on("pageerror", (e) => problems.push("pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/ERR_FAILED|ERR_BLOCKED/.test(m.text())) problems.push("console: " + m.text()); });
  return p;
}

const desk = await page({ width: 1440, height: 960, deviceScaleFactor: 1.5 });
await desk.goto(base + "/search/?q=" + encodeURIComponent("الحمد"), { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 2500));
const res = await desk.evaluate(() => {
  const rows = [...document.querySelectorAll("#search-results .row")];
  const hit = rows.find((r) => r.classList.contains("t-hit"));
  return {
    rows: rows.length,
    hits: rows.filter((r) => r.classList.contains("t-hit")).length,
    unique: new Set(rows.map((r) => r.getAttribute("href").split("?")[0])).size,
    chip: hit?.querySelector(".t-chip")?.textContent?.trim() || "",
    snip: hit?.querySelector(".r-snip")?.textContent?.trim() || "",
    href: hit?.getAttribute("href") || "",
    tcount: document.getElementById("transcript-count")?.textContent?.trim() || ""
  };
});
console.log("search الحمد:", JSON.stringify(res, null, 1));
if (!res.hits) problems.push("no speech hits for الحمد");
if (res.href && !/\?t=\d+/.test(res.href)) problems.push("hit link without ?t=");
await desk.screenshot({ path: path.join(OUT, "new-search-speech.png"), fullPage: true });

if (res.href) {
  await desk.goto(base + res.href, { waitUntil: "domcontentloaded" });
  await new Promise((r) => setTimeout(r, 800));
  const t = await desk.evaluate(() => new URLSearchParams(location.search).get("t"));
  console.log("opened at t =", t);
  if (!t) problems.push("video page lost ?t=");
}

const mob = await page({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await mob.goto(base + "/search/?q=" + encodeURIComponent("الحمد"), { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 2500));
await mob.screenshot({ path: path.join(OUT, "new-search-mobile.png"), fullPage: false });
const mw = await mob.evaluate(() => ({ overflowX: document.documentElement.scrollWidth > window.innerWidth + 1, rows: document.querySelectorAll("#search-results .row").length }));
console.log("mobile search:", JSON.stringify(mw));
if (mw.overflowX) problems.push("mobile search overflows");

console.log("PROBLEMS:", problems.length ? problems : "none");
await browser.close();
server.close();
