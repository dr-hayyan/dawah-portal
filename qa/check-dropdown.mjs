/* dropdown QA: escapes the hero, fits the screen, opens on tap, closes on Esc / outside */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const DIST = process.env.DP_DIST ? path.resolve(process.env.DP_DIST) : path.resolve(import.meta.dirname, "..", "dist");
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".woff2": "font/woff2", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const f = path.join(DIST, p);
  if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("404"); }
  res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
  res.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(8096, r));
const base = "http://127.0.0.1:8096";

const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars", "--force-color-profile=srgb"] });
const problems = [];
const log = (...a) => console.log(...a);

async function page(vp) {
  const p = await browser.newPage();
  await p.setViewport(vp);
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

for (const w of [360, 390, 430]) {
  const p = await page({ width: w, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto(base + "/", { waitUntil: "domcontentloaded" });
  await new Promise((r) => setTimeout(r, 400));
  await p.click("#q-home");
  await p.type("#q-home", "دعوة", { delay: 25 });
  await new Promise((r) => setTimeout(r, 700));
  const m = await p.evaluate(() => {
    const box = document.querySelector(".results");
    const hero = document.querySelector(".hero").getBoundingClientRect();
    const field = document.querySelector(".search-field").getBoundingClientRect();
    const r = box.getBoundingClientRect();
    const items = [...box.querySelectorAll("a")];
    const visible = items.filter((a) => { const b = a.getBoundingClientRect(); return b.top >= r.top - 1 && b.bottom <= r.bottom + 1; }).length;
    return {
      open: box.classList.contains("open"),
      items: items.length, visible,
      escapedHero: r.bottom > hero.bottom + 1,
      insideScreen: r.left >= -1 && r.right <= window.innerWidth + 1,
      belowField: r.top >= field.bottom - 1,
      height: Math.round(r.height), vh: window.innerHeight,
      clip: getComputedStyle(document.querySelector(".hero")).overflow
    };
  });
  log(`@${w}`, JSON.stringify(m));
  if (!m.open) problems.push(`@${w}: dropdown did not open`);
  if (!m.escapedHero) problems.push(`@${w}: dropdown still clipped by the hero`);
  if (!m.insideScreen) problems.push(`@${w}: dropdown leaves the screen`);
  if (!m.belowField) problems.push(`@${w}: dropdown covers the search field`);
  if (m.visible < 2) problems.push(`@${w}: only ${m.visible} suggestions visible`);
  if (w === 390) await p.screenshot({ path: "/downloads/shots/dropdown-mobile-390.png" });

  await p.evaluate(() => new Promise((r) => { if (document.readyState === "complete") return r(); window.addEventListener("load", () => r(), { once: true }); setTimeout(r, 2000); }));
  await p.keyboard.press("Escape");
  await new Promise((r) => setTimeout(r, 200));
  const closed = await p.evaluate(() => { const b = document.querySelector(".results"); return !b || !b.classList.contains("open"); });
  if (!closed) problems.push(`@${w}: Esc did not close the dropdown`);

  await p.click("#q-home");
  await new Promise((r) => setTimeout(r, 200));
  await p.mouse.click(w / 2, 700);
  await new Promise((r) => setTimeout(r, 250));
  const closed2 = await p.evaluate(() => { const b = document.querySelector(".results"); return !b || !b.classList.contains("open"); });
  if (!closed2) problems.push(`@${w}: outside click did not close the dropdown`);

  await p.click("#q-home");
  await p.type("#q-home", "دعوة", { delay: 20 });
  await new Promise((r) => setTimeout(r, 700));
  const href = await p.evaluate(() => document.querySelector(".results a")?.getAttribute("href") || "");
  if (!href) problems.push(`@${w}: no suggestion href`);
  else {
    await p.evaluate(() => document.querySelector(".results a").click());
    await new Promise((r) => setTimeout(r, 900));
    const landed = p.url();
    if (!landed.includes(href)) problems.push(`@${w}: tapping a suggestion did not navigate (${landed})`);
    else log(`@${w} tap -> ${href}`);
  }
  await p.close();
}

const d = await page({ width: 1440, height: 950, deviceScaleFactor: 1.4 });
await d.goto(base + "/", { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 300));
await d.click("#q-home");
await d.type("#q-home", "دعوة", { delay: 25 });
await new Promise((r) => setTimeout(r, 700));
await d.screenshot({ path: "/downloads/shots/dropdown-desktop.png" });
const dm = await d.evaluate(() => {
  const b = document.querySelector(".results").getBoundingClientRect();
  return { items: document.querySelectorAll(".results a").length, h: Math.round(b.height) };
});
log("desktop", JSON.stringify(dm));
if (dm.items < 4) problems.push("desktop dropdown has too few suggestions");

log("PROBLEMS:", problems.length ? problems : "none");
await browser.close();
server.close();
