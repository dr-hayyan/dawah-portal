import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";
const DIST = "/tmp/dp-dist";
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(DIST, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("404"); }
  res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
  res.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(8092, r));
const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars", "--force-color-profile=srgb"] });
const problems = [];
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await p.setRequestInterception(true);
p.on("request", (q) => {
  const u = q.url();
  if (u.includes("ytimg.com")) return q.respond({ status: 200, contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAAAAACw=", "base64") }).catch(() => {});
  if (u.includes("youtube.com") || u.includes("google")) return q.abort().catch(() => {});
  q.continue().catch(() => {});
});
p.on("pageerror", (e) => problems.push("pageerror: " + e.message));
p.on("console", (m) => { if (m.type() === "error" && !/ERR_FAILED|ERR_BLOCKED/.test(m.text())) problems.push("console: " + m.text()); });

// 1) a phrase from the middle of the long lesson
const phrase = "الذكاء الاصطناعي والترجمة";
await p.goto("http://127.0.0.1:8092/search/?q=" + encodeURIComponent(phrase), { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 2500));
const res = await p.evaluate(() => {
  const rows = [...document.querySelectorAll("#search-results .row")];
  const hit = rows.find((r) => r.classList.contains("t-hit"));
  return {
    rows: rows.length,
    hits: rows.filter((r) => r.classList.contains("t-hit")).length,
    href: hit?.getAttribute("href") || "",
    chip: hit?.querySelector(".t-chip")?.textContent?.trim() || "",
    snip: hit?.querySelector(".r-snip")?.textContent?.trim() || "",
    marks: document.querySelectorAll("#search-results mark.hl").length
  };
});
console.log("search mid-lesson:", JSON.stringify(res));
if (!res.hits) problems.push("mid-lesson phrase returned no speech hit");
if (!/\?t=27[0-9]/.test(res.href)) problems.push("wrong timestamp in hit link: " + res.href);

// 2) the video page opens at that second and the transcript panel follows playback
const target = parseInt((res.href.match(/\?t=(\d+)/) || [])[1] || "0", 10);
await p.goto("http://127.0.0.1:8092/video/WpLXtAmIpo4/?t=" + target, { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 1800));
const panel = await p.evaluate(() => ({
  hasPanel: !!document.getElementById("transcript-panel"),
  lines: document.querySelectorAll("#transcript-list button").length,
  src: document.getElementById("transcript-panel")?.getAttribute("data-src") || "",
  url: location.search
}));
console.log("video page:", JSON.stringify(panel));
if (!panel.hasPanel || panel.lines < 40) problems.push(`transcript panel lines: ${panel.lines}`);

// simulate playback position inside the lesson and check the active line follows
await p.evaluate((t) => { window.__dpNow = function () { return t; }; }, target + 30);
await new Promise((r) => setTimeout(r, 1800));
const active = await p.evaluate(() => {
  const el = document.querySelector("#transcript-list button.t-now");
  return el ? { stamp: el.querySelector(".t-stamp").textContent, text: el.textContent.slice(0, 40) } : null;
});
console.log("active line at +30s:", JSON.stringify(active));
if (!active) problems.push("transcript panel did not highlight the current line");
await p.screenshot({ path: "/downloads/shots/transcript-sync-long.png", fullPage: false });

console.log("PROBLEMS:", problems.length ? problems : "none");
await b.close();
server.close();
