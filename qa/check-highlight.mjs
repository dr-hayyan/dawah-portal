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
await new Promise((r) => server.listen(8093, r));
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

await p.goto("http://127.0.0.1:8093/search/?q=" + encodeURIComponent("الحمد"), { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 2200));
const res = await p.evaluate(() => {
  const rows = [...document.querySelectorAll("#search-results .row")];
  const marks = [...document.querySelectorAll("#search-results mark.hl")].map((m) => m.textContent);
  const hit = rows.find((r) => r.classList.contains("t-hit"));
  return {
    rows: rows.length,
    marks: marks.length,
    samples: [...new Set(marks)].slice(0, 6),
    markBg: marks.length ? getComputedStyle(document.querySelector("mark.hl")).backgroundColor : "",
    hitHref: hit?.getAttribute("href") || "",
    snipMarks: hit ? hit.querySelectorAll(".r-snip mark.hl").length : 0
  };
});
console.log("highlight:", JSON.stringify(res));
if (!res.marks) problems.push("no highlighted words");
if (!/rgb\(243, 208, 90\)/.test(res.markBg)) problems.push("highlight color is " + res.markBg);
if (res.hitHref && !/\?t=\d+/.test(res.hitHref)) problems.push("speech hit lost its timestamp");
await p.screenshot({ path: "/downloads/shots/search-highlight-mobile.png", fullPage: false });

await p.goto("http://127.0.0.1:8093/", { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 600));
await p.click("#q-home");
await p.type("#q-home", "دعوة", { delay: 20 });
await new Promise((r) => setTimeout(r, 800));
const dropMarks = await p.evaluate(() => document.querySelectorAll(".results mark.hl").length);
console.log("dropdown marks:", dropMarks);
if (!dropMarks) problems.push("no highlight in the home dropdown");

console.log("PROBLEMS:", problems.length ? problems : "none");
await b.close();
server.close();
