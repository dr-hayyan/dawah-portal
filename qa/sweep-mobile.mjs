/* mobile consistency sweep: 8 pages x 5 widths */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const DIST = process.env.DP_DIST ? path.resolve(process.env.DP_DIST) : path.resolve(import.meta.dirname, "..", "dist");
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const server = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(DIST, p);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end("404"); }
  r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
  r.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(8089, r));
const base = "http://127.0.0.1:8089";

const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars", "--force-color-profile=srgb"] });

const pages = [
  ["home", "/"],
  ["playlists", "/playlists/"],
  ["channels", "/channels/"],
  ["channel", "/channel/UCcTrvX2GSJ0v6F-9CDsS7_w/"],
  ["playlist", "/playlist/PL24Q6k5uphGUYi5lC9aFGcUMkOZQ0k4Iy/"],
  ["video", "/video/WpLXtAmIpo4/"],
  ["search", "/search/?q=" + encodeURIComponent("دعوة")],
  ["saved", "/saved/"],
  ["about", "/about/"]
];
const widths = [320, 360, 390, 414, 430];

const problems = [];
const p = await b.newPage();
await p.setRequestInterception(true);
p.on("request", (q) => {
  const u = q.url();
  if (u.includes("ytimg.com")) return q.respond({ status: 200, contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAAAAACw=", "base64") }).catch(() => {});
  if (u.includes("youtube.com") || u.includes("google")) return q.abort().catch(() => {});
  q.continue().catch(() => {});
});
let current = "";
p.on("pageerror", (e) => problems.push(`${current} pageerror: ${e.message}`));
for (const [name, url] of pages) {
  for (const w of widths) {
    current = `${name}@${w}`;
    await p.setViewport({ width: w, height: 780, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    try {
      await p.goto(base + url, { waitUntil: "domcontentloaded", timeout: 20000 });
    } catch (e) { problems.push(`${name}@${w} load failed`); continue; }
    await new Promise((r) => setTimeout(r, 500));
    const m = await p.evaluate((vw) => {
      const out = { overflowX: document.documentElement.scrollWidth - vw, wide: [], small: [], clipped: [] };
      const skip = new Set(["SCRIPT", "STYLE", "svg", "path"]);
      document.querySelectorAll("main *").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        if (r.right > vw + 1.5 || r.left < -1.5) {
          if (out.wide.length < 6) out.wide.push((el.className || el.tagName) + " " + Math.round(r.left) + "→" + Math.round(r.right));
        }
        if (el.matches("a,button,select,input,textarea,[role=button]")) {
          if (r.height < 30 && r.width < 44) out.small.push((el.id || el.className || el.tagName) + " " + Math.round(r.width) + "x" + Math.round(r.height));
        }
        if (el.children.length === 0 && el.textContent.trim().length > 12) {
          const cs = getComputedStyle(el);
          if (cs.textOverflow !== "ellipsis" && cs.overflow === "visible" && el.scrollWidth > el.clientWidth + 2) {
            out.clipped.push((el.className || el.tagName) + " " + el.scrollWidth + ">" + el.clientWidth);
          }
        }
      });
      out.small = out.small.slice(0, 6);
      out.clipped = out.clipped.slice(0, 6);
      return out;
    }, w);
    if (m.overflowX > 0) problems.push(`${name}@${w} horizontal overflow ${m.overflowX}px`);
    if (m.wide.length) problems.push(`${name}@${w} outside: ${m.wide.join(" | ")}`);
    if (m.small.length) problems.push(`${name}@${w} small targets: ${m.small.join(" | ")}`);
    if (m.clipped.length) problems.push(`${name}@${w} clipped text: ${m.clipped.join(" | ")}`);
  }
  console.log("checked", name);
}

console.log("\nPROBLEMS:", problems.length);
problems.slice(0, 60).forEach((x) => console.log(" -", x));
await b.close();
server.close();
