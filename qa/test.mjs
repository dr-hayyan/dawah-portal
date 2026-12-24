/* local QA: static server + headless Chrome checks + screenshots */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const DIST = process.env.DP_DIST ? path.resolve(process.env.DP_DIST) : path.resolve(import.meta.dirname, "..", "dist");
const OUT = "/downloads/shots";
fs.mkdirSync(OUT, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".xml": "application/xml",
  ".txt": "text/plain; charset=utf-8"
};

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const file = path.join(DIST, p);
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    const nf = path.join(DIST, "404.html");
    res.writeHead(404, { "content-type": MIME[".html"] });
    return res.end(fs.existsSync(nf) ? fs.readFileSync(nf) : "404");
  }
  res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
  res.end(fs.readFileSync(file));
});

await new Promise((r) => server.listen(8099, r));
const base = "http://127.0.0.1:8099";

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars", "--font-render-hinting=none", "--force-color-profile=srgb"]
});

const problems = [];
const log = (...a) => console.log(...a);

async function newPage(viewport, opts = {}) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`console[${page.url()}]: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`pageerror[${page.url()}]: ${e.message}`));
  page.on("requestfailed", (r) => {
    const u = r.url();
    if (u.includes("youtube") || u.includes("ytimg")) return; // player network is outside our control
    problems.push(`requestfailed[${page.url()}]: ${u} ${r.failure()?.errorText}`);
  });
  return page;
}

const scrollThrough = async (page) => {
  await page.evaluate(async () => {
    const h = document.documentElement.scrollHeight;
    for (let y = 0; y < h; y += Math.round(window.innerHeight * 0.8)) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 120));
  });
};
const shot = async (page, name, full = false) => {
  if (full) await scrollThrough(page);
  await new Promise((r) => setTimeout(r, 700));
  await page.screenshot({ path: path.join(OUT, name + ".png"), fullPage: full });
  log("  shot:", name);
};

/* ---------- desktop ---------- */
const desk = await newPage({ width: 1440, height: 960, deviceScaleFactor: 1.5 });

await desk.goto(base + "/", { waitUntil: "networkidle2" });
await shot(desk, "01-home-desktop-dark", true);

// theme toggle persists
await desk.click("[data-theme-toggle]");
await new Promise((r) => setTimeout(r, 400));
const themeAfter = await desk.evaluate(() => document.documentElement.getAttribute("data-theme"));
await desk.reload({ waitUntil: "networkidle2" });
const themeReload = await desk.evaluate(() => document.documentElement.getAttribute("data-theme"));
log("theme toggle ->", themeAfter, "| after reload ->", themeReload);
if (themeAfter !== "light" || themeReload !== "light") problems.push("theme toggle/persistence failed");

await shot(desk, "02-home-desktop-light", true);
// back to dark for the rest
await desk.evaluate(() => { localStorage.setItem("dp.theme", "dark"); document.documentElement.setAttribute("data-theme", "dark"); });

// home instant search
await desk.goto(base + "/", { waitUntil: "networkidle2" });
await desk.type("#q-home", "الدعوة", { delay: 30 });
await new Promise((r) => setTimeout(r, 600));
const resCount = await desk.$$eval(".results a", (a) => a.length);
log("home instant results:", resCount);
if (!resCount) problems.push("home instant search returned nothing");
await shot(desk, "03-home-search-dropdown");

// search page
await desk.goto(base + "/search/?q=" + encodeURIComponent("مكارثي"), { waitUntil: "networkidle2" });
await new Promise((r) => setTimeout(r, 800));
const sCount = await desk.$$eval("#search-results .row", (a) => a.length);
log("search page results for مكارثي:", sCount);
await shot(desk, "04-search-page", true);

// playlists index
await desk.goto(base + "/playlists/", { waitUntil: "networkidle2" });
const plCount = await desk.$$eval(".pl-item", (a) => a.length);
log("playlist cards:", plCount);
await shot(desk, "05-playlists", true);

// filter chip
await desk.click('.filter[data-group="selected"]');
await new Promise((r) => setTimeout(r, 300));
const visible = await desk.$$eval(".pl-item", (els) => els.filter((e) => e.style.display !== "none").length);
log("visible after filter مختارة:", visible);
if (visible !== 21) problems.push(`playlist filter shows ${visible}, expected 21`);

// playlist page
await desk.goto(base + "/playlist/PLJUUhMvK2YxfB94Kdu8FQayEQIGt5Gupo/", { waitUntil: "networkidle2" });
await shot(desk, "06-playlist-page", true);

// video page + resume
const vurl = base + "/video/ROgGHZaCsMY/";
await desk.goto(vurl, { waitUntil: "networkidle2" });
await shot(desk, "07-video-page", true);
await desk.evaluate(() => {
  localStorage.setItem("dp.progress", JSON.stringify({ ROgGHZaCsMY: { t: 95, d: 232, at: Date.now() } }));
});
await desk.reload({ waitUntil: "networkidle2" });
const resume = await desk.evaluate(() => {
  const n = document.getElementById("resume-note");
  return n && !n.hidden ? n.textContent : "";
});
log("resume banner:", JSON.stringify(resume));
if (!resume.includes("1:35")) problems.push("resume banner did not show saved position 1:35");

// notes: add one at 0:00 (player not started)
await desk.type("#note-text", "ملاحظة اختبار: نقطة مهمة في الدرس");
await desk.click("#note-add");
await new Promise((r) => setTimeout(r, 300));
const noteText = await desk.$eval("#notes-list .note .n-text", (e) => e.textContent);
log("note saved:", noteText);
const stored = await desk.evaluate(() => JSON.parse(localStorage.getItem("dp.notes") || "{}"));
if (!stored.ROgGHZaCsMY || !stored.ROgGHZaCsMY.length) problems.push("note not stored in localStorage");

// watched toggle
await desk.click("#watch-toggle");
const watched = await desk.evaluate(() => JSON.parse(localStorage.getItem("dp.watched") || "{}"));
log("watched keys:", Object.keys(watched));
if (!watched.ROgGHZaCsMY) problems.push("watched toggle not stored");
await shot(desk, "08-video-notes");

// settings dialog
await desk.click("[data-open-settings]");
await new Promise((r) => setTimeout(r, 400));
const dlgOpen = await desk.evaluate(() => document.getElementById("settings").open);
log("settings dialog open:", dlgOpen);
await shot(desk, "09-settings-dialog");
if (!dlgOpen) problems.push("settings dialog did not open");

// clear data (two clicks)
await desk.click("[data-clear-data]");
await new Promise((r) => setTimeout(r, 150));
await desk.click("[data-clear-data]");
await new Promise((r) => setTimeout(r, 300));
const afterClear = await desk.evaluate(() => ({
  p: localStorage.getItem("dp.progress"),
  n: localStorage.getItem("dp.notes"),
  w: localStorage.getItem("dp.watched")
}));
log("after clear:", afterClear);
if (afterClear.p || afterClear.n || afterClear.w) problems.push("clear data did not clear storage");
await desk.evaluate(() => document.querySelector("#settings").close());

// channels page
await desk.goto(base + "/channels/", { waitUntil: "networkidle2" });
await shot(desk, "10-channels", true);
await desk.goto(base + "/channel/UCcTrvX2GSJ0v6F-9CDsS7_w/", { waitUntil: "networkidle2" });
await shot(desk, "11-channel-page", true);
await desk.goto(base + "/about/", { waitUntil: "networkidle2" });
await shot(desk, "12-about", true);

/* ---------- mobile ---------- */
const mob = await newPage({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await mob.goto(base + "/", { waitUntil: "networkidle2" });
await shot(mob, "20-mobile-home", true);
await shot(mob, "21-mobile-home-fold");
await mob.goto(base + "/video/ROgGHZaCsMY/", { waitUntil: "networkidle2" });
await shot(mob, "22-mobile-video", true);
await mob.goto(base + "/playlists/", { waitUntil: "networkidle2" });
await shot(mob, "23-mobile-playlists", true);
await mob.goto(base + "/search/", { waitUntil: "networkidle2" });
await mob.type("#q", "الدعوة");
await new Promise((r) => setTimeout(r, 700));
await shot(mob, "24-mobile-search", true);
// light mobile
await mob.evaluate(() => { localStorage.setItem("dp.theme", "light"); document.documentElement.setAttribute("data-theme", "light"); });
await mob.goto(base + "/", { waitUntil: "networkidle2" });
await shot(mob, "25-mobile-home-light", true);

// horizontal overflow check on mobile
const overflow = await mob.evaluate(() => ({
  sw: document.documentElement.scrollWidth,
  cw: document.documentElement.clientWidth
}));
log("mobile scrollWidth vs clientWidth:", overflow);
if (overflow.sw > overflow.cw + 1) problems.push(`mobile horizontal overflow: ${overflow.sw} > ${overflow.cw}`);

/* ---------- link + count audit ---------- */
const audit = await newPage({ width: 1280, height: 800 });
await audit.goto(base + "/", { waitUntil: "domcontentloaded" });
const stats = await audit.evaluate(() => ({
  videoLinks: document.querySelectorAll('a[href^="/video/"]').length,
  playlistLinks: document.querySelectorAll('a[href^="/playlist/"]').length,
  fontsLoaded: [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family + " " + f.weight)
}));
log("home links:", stats);
log("fonts loaded:", stats.fontsLoaded);

const internal = await audit.evaluate(async () => {
  const seen = new Set();
  document.querySelectorAll("a[href]").forEach((a) => {
    const h = a.getAttribute("href");
    if (h.startsWith("/")) seen.add(h.split("#")[0]);
  });
  return [...seen];
});
let bad = 0;
for (const u of internal) {
  const r = await fetch(base + u, { method: "GET" });
  if (!r.ok) { bad++; problems.push(`broken link: ${u} -> ${r.status}`); }
}
log("checked internal links:", internal.length, "broken:", bad);

await browser.close();
server.close();

log("\n=== PROBLEMS (" + problems.length + ") ===");
problems.forEach((p) => log(" -", p));
process.exit(problems.length ? 1 : 0);
