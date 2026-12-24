import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";
const DIST = "/tmp/dp-dist";
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(DIST, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end("404"); }
  r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
  r.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(8090, r));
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

// saved listening position -> resume banner
await p.goto("http://127.0.0.1:8090/video/WpLXtAmIpo4/", { waitUntil: "domcontentloaded" });
await p.evaluate(() => localStorage.setItem("dp.progress", JSON.stringify({ WpLXtAmIpo4: { t: 312, d: 616, at: Date.now() } })));
await p.reload({ waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 800));
const resume = await p.evaluate(() => {
  const n = document.getElementById("resume-note");
  return { hidden: n ? n.hidden : null, text: n ? n.textContent.trim() : "" };
});
console.log("resume:", JSON.stringify(resume));
if (!resume.text || resume.hidden) problems.push("resume banner did not show the saved position");

// audio mode on
await p.click("#audio-mode");
await new Promise((r) => setTimeout(r, 600));
const on = await p.evaluate(() => {
  const bar = document.getElementById("audio-bar");
  const wrap = document.querySelector(".player-wrap").getBoundingClientRect();
  return {
    bodyClass: document.body.classList.contains("audio-mode"),
    barHidden: bar.hidden,
    pressed: document.getElementById("audio-mode").getAttribute("aria-pressed"),
    wrap: { w: Math.round(wrap.width), h: Math.round(wrap.height) },
    stored: localStorage.getItem("dp.audio"),
    barHeight: Math.round(bar.getBoundingClientRect().height),
    buttons: [...bar.querySelectorAll("button")].map((x) => x.id || x.className),
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1
  };
});
console.log("audio on:", JSON.stringify(on));
if (!on.bodyClass || on.barHidden) problems.push("audio mode did not switch on");
if (on.wrap.w > 2 || on.wrap.h > 2) problems.push("player still occupies space: " + JSON.stringify(on.wrap));
if (on.stored !== "1") problems.push("audio preference not saved");
if (on.overflowX) problems.push("audio bar overflows on mobile");
await p.screenshot({ path: "/downloads/shots/audio-mode-mobile.png", fullPage: false });

// persists across reload
await p.reload({ waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 800));
const persisted = await p.evaluate(() => ({ cls: document.body.classList.contains("audio-mode"), hidden: document.getElementById("audio-bar").hidden }));
console.log("after reload:", JSON.stringify(persisted));
if (!persisted.cls || persisted.hidden) problems.push("audio mode did not persist after reload");

// back to video
await p.click("#ab-exit");
await new Promise((r) => setTimeout(r, 400));
const off = await p.evaluate(() => ({ cls: document.body.classList.contains("audio-mode"), hidden: document.getElementById("audio-bar").hidden, stored: localStorage.getItem("dp.audio") }));
console.log("audio off:", JSON.stringify(off));
if (off.cls || !off.hidden || off.stored !== "0") problems.push("exiting audio mode failed");

console.log("PROBLEMS:", problems.length ? problems : "none");
await b.close();
server.close();
