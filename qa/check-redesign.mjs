/* local QA for the restructure: home sections, 5-item nav, search relevance + timestamps */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const DIST = process.env.DP_DIST ? path.resolve(process.env.DP_DIST) : path.resolve(import.meta.dirname, "..", "dist");
const OUT = "/downloads/shots";
fs.mkdirSync(OUT, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2", ".svg": "image/svg+xml", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8"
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
await new Promise((r) => server.listen(8098, r));
const base = "http://127.0.0.1:8098";

const browser = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars", "--font-render-hinting=none", "--force-color-profile=srgb"]
});

const problems = [];
const log = (...a) => console.log(...a);

async function newPage(viewport) {
  const page = await browser.newPage();
  await page.setViewport(viewport);
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const u = req.url();
    if (u.includes("ytimg.com")) {
      return req.respond({ status: 200, contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAAAAACw=", "base64") }).catch(() => {});
    }
    if (u.includes("youtube.com") || u.includes("google")) return req.abort().catch(() => {});
    req.continue().catch(() => {});
  });
  page.on("console", (m) => { if (m.type() === "error" && !/ERR_FAILED|ERR_BLOCKED/.test(m.text())) problems.push(`console[${page.url()}]: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`pageerror[${page.url()}]: ${e.message}`));
  page.on("requestfailed", (r) => {
    const u = r.url();
    if (u.includes("youtube") || u.includes("ytimg")) return;
    problems.push(`requestfailed[${page.url()}]: ${u}`);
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
    await new Promise((r) => setTimeout(r, 150));
  });
};
const shot = async (page, name, full = false) => {
  if (full) await scrollThrough(page);
  await new Promise((r) => setTimeout(r, 600));
  await page.screenshot({ path: path.join(OUT, name + ".png"), fullPage: full });
  log("  shot:", name);
};

/* ---------- desktop ---------- */
const desk = await newPage({ width: 1440, height: 960, deviceScaleFactor: 1.5 });
await desk.goto(base + "/", { waitUntil: "domcontentloaded" });

const home = await desk.evaluate(() => {
  const secs = [...document.querySelectorAll("main .section")].map((s) => ({
    id: s.id,
    title: s.querySelector(".section-title")?.textContent?.trim() || "",
    cards: s.querySelectorAll("a.card").length
  }));
  const rail = [...document.querySelectorAll(".rail a:not(.rail-logo) .label")].map((e) => e.textContent.trim());
  const tabs = [...document.querySelectorAll(".tabbar a")].map((e) => e.textContent.trim());
  const hrefs = [...document.querySelectorAll("main a.card")].map((a) => a.getAttribute("href"));
  const vids = [...document.querySelectorAll("main a.card[data-video-id]")].map((a) => a.getAttribute("data-video-id"));
  return {
    sections: secs, rail, tabs,
    cards: hrefs.length, uniqueCards: new Set(hrefs).size,
    videos: vids.length, uniqueVideos: new Set(vids).size,
    hasStats: !!document.querySelector(".stats"),
    hasHero: !!document.querySelector(".hero"),
    imgs: document.querySelectorAll("main .thumb-img").length
  };
});
log("home:", JSON.stringify(home, null, 1));
if (home.sections.length !== 3) problems.push(`home has ${home.sections.length} sections, expected 3`);
if (home.sections.map((s) => s.title).join("|") !== "قوائم التشغيل|فيديوهات متفرقة|القنوات") problems.push("home section order wrong: " + home.sections.map((s) => s.title).join("|"));
if (home.rail.length !== 5) problems.push(`rail has ${home.rail.length} items`);
if (home.tabs.length !== 5) problems.push(`tabbar has ${home.tabs.length} items`);
if (home.uniqueCards !== home.cards) problems.push("duplicate cards on home");
if (home.hasStats) problems.push("stats block still on home");
await shot(desk, "new-home-desktop", true);

/* videos page */
await desk.goto(base + "/videos/", { waitUntil: "domcontentloaded" });
const vids = await desk.$$eval("a.card[data-video-id]", (a) => a.length);
log("videos page cards:", vids);
if (vids < 20) problems.push(`videos page shows only ${vids} cards`);
await shot(desk, "new-videos-desktop");

/* search: title match */
await desk.goto(base + "/search/?q=" + encodeURIComponent("دعوة"), { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 1200));
const s1 = await desk.evaluate(() => {
  const rows = [...document.querySelectorAll("#search-results .row")];
  return {
    n: rows.length,
    unique: new Set(rows.map((r) => r.getAttribute("href").split("?")[0])).size,
    first: rows.slice(0, 3).map((r) => r.querySelector(".r-title")?.textContent?.trim()),
    count: document.getElementById("search-count")?.textContent?.trim(),
    tcount: document.getElementById("transcript-count")?.textContent?.trim()
  };
});
log("search دعوة:", JSON.stringify(s1, null, 1));
if (s1.unique !== s1.n) problems.push("duplicate rows in search results");
await shot(desk, "new-search-desktop", true);

/* search: phrase found inside speech */
await desk.goto(base + "/search/?q=" + encodeURIComponent("الحمد"), { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 2500));
const s2 = await desk.evaluate(() => {
  const rows = [...document.querySelectorAll("#search-results .row")];
  const hit = rows.find((r) => r.classList.contains("t-hit"));
  return {
    n: rows.length,
    hits: rows.filter((r) => r.classList.contains("t-hit")).length,
    chip: hit?.querySelector(".t-chip")?.textContent?.trim() || "",
    snip: hit?.querySelector(".r-snip")?.textContent?.trim() || "",
    href: hit?.getAttribute("href") || "",
    tcount: document.getElementById("transcript-count")?.textContent?.trim()
  };
});
log("search الحمد:", JSON.stringify(s2, null, 1));
if (!s2.hits) problems.push("no speech hits for a word that exists in a transcript");
if (s2.href && !/\?t=\d+/.test(s2.href)) problems.push("speech hit link has no ?t=");
await shot(desk, "new-search-timestamps", true);

/* clicking a speech hit opens the video at that second */
if (s2.href) {
  await desk.goto(base + s2.href, { waitUntil: "domcontentloaded" });
  const startAt = await desk.evaluate(() => new URLSearchParams(location.search).get("t"));
  log("video opened with t =", startAt);
  if (!startAt) problems.push("video page did not receive ?t=");
}

/* every nav link resolves */
await desk.goto(base + "/", { waitUntil: "domcontentloaded" });
const navHrefs = await desk.$$eval(".rail a, .tabbar a", (as) => [...new Set(as.map((a) => a.getAttribute("href")))]);
for (const h of navHrefs) {
  const st = await desk.evaluate(async (href) => {
    const r = await fetch(href, { cache: "no-store" });
    return r.status;
  }, h);
  if (st >= 400) problems.push(`nav link ${h} -> ${st}`);
}

/* ---------- mobile ---------- */
const mob = await newPage({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await mob.goto(base + "/", { waitUntil: "domcontentloaded" });
const m = await mob.evaluate(() => {
  const tabs = [...document.querySelectorAll(".tabbar a")];
  const r = tabs.map((t) => t.getBoundingClientRect()).sort((a, b) => a.left - b.left);
  const overlaps = r.some((a, i) => i && a.left < r[i - 1].right - 0.5);
  return {
    tabs: tabs.map((t) => t.textContent.trim()),
    widths: r.map((x) => Math.round(x.width)),
    overlaps,
    tabbarTop: Math.round(document.querySelector(".tabbar").getBoundingClientRect().top),
    vh: window.innerHeight,
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
    sections: document.querySelectorAll("main .section").length
  };
});
log("mobile home:", JSON.stringify(m));
if (m.tabs.length !== 5) problems.push("mobile tabbar is not 5 items");
if (m.overlaps) problems.push("mobile tabbar items overlap");
if (m.overflowX) problems.push("mobile home scrolls horizontally");
await shot(mob, "new-home-mobile", true);

await mob.goto(base + "/search/?q=" + encodeURIComponent("دعوة"), { waitUntil: "domcontentloaded" });
await new Promise((r) => setTimeout(r, 1200));
await shot(mob, "new-search-mobile");

/* 360 and 430 sanity */
for (const w of [360, 430]) {
  await mob.setViewport({ width: w, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await mob.goto(base + "/", { waitUntil: "domcontentloaded" });
  const t = await mob.evaluate(() => {
    const r = [...document.querySelectorAll(".tabbar a")].map((a) => a.getBoundingClientRect()).sort((a, b) => a.left - b.left);
    return { n: r.length, overlaps: r.some((a, i) => i && a.left < r[i - 1].right - 0.5), overflowX: document.documentElement.scrollWidth > window.innerWidth + 1 };
  });
  log(`tabbar @${w}:`, JSON.stringify(t));
  if (t.n !== 5 || t.overlaps || t.overflowX) problems.push(`tabbar broken at ${w}px`);
}

log("\nPROBLEMS:", problems.length ? problems : "none");
await browser.close();
server.close();
process.exit(problems.length ? 1 : 0);
