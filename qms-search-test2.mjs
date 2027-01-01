import puppeteer from "puppeteer-core";
const BASE = "http://127.0.0.1:8099";
const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox","--disable-dev-shm-usage"] });
const page = await browser.newPage();
const errs = [];
page.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
page.on("pageerror", e => errs.push("PAGEERROR " + e.message));
await page.setViewport({ width: 1280, height: 900 });
const res = {};

// 1) partial fallback: no video has all four words together
const q1 = "الصلاة الربا الزكاة الحج";
await page.goto(BASE + "/search/?q=" + encodeURIComponent(q1), { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => {
  const el = document.getElementById("transcript-count");
  return el && /فيديو|لا نتائج|مفيش/.test(el.textContent) && !/جارٍ/.test(el.textContent);
}, { timeout: 100000 });
res.partial = await page.evaluate(() => ({
  note: document.getElementById("transcript-count").textContent,
  rows: document.querySelectorAll("#search-results .row.t-hit").length
}));

// 2) click-through from a time chip
const q2 = "كيف أدعو نصراني";
await page.goto(BASE + "/search/?q=" + encodeURIComponent(q2), { waitUntil: "domcontentloaded" });
await page.waitForFunction(() => {
  const el = document.getElementById("transcript-count");
  return el && /فيديو/.test(el.textContent) && !/جارٍ/.test(el.textContent);
}, { timeout: 100000 });
await page.screenshot({ path: "/downloads/qms/search-desktop-after.png" });
const href = await page.evaluate(() => document.querySelector("#search-results .row.t-hit").getAttribute("href"));
await page.evaluate(() => document.querySelector("#search-results .row.t-hit").click());
await page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
await new Promise(r => setTimeout(r, 2500));
res.click = await page.evaluate(() => ({
  url: location.href,
  hasTranscript: !!document.querySelector("[data-transcript], .transcript, #transcript"),
  currentTime: (() => { const v = document.querySelector("video"); return v ? Math.round(v.currentTime) : null; })()
}));
res.clickHref = href;

// 3) mobile screenshot with results
const mob = await browser.newPage();
await mob.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await mob.goto(BASE + "/search/?q=" + encodeURIComponent("المرأة في الإسلام"), { waitUntil: "domcontentloaded" });
await mob.waitForFunction(() => {
  const el = document.getElementById("transcript-count");
  return el && /فيديو/.test(el.textContent) && !/جارٍ/.test(el.textContent);
}, { timeout: 100000 });
await mob.screenshot({ path: "/downloads/qms/search-mobile-after.png" });
res.mobile = await mob.evaluate(() => ({
  note: document.getElementById("transcript-count").textContent,
  rows: document.querySelectorAll("#search-results .row.t-hit").length,
  overflowX: document.documentElement.scrollWidth > window.innerWidth + 1
}));
res.errs = errs.slice(0, 8);
console.log(JSON.stringify(res, null, 1));
await browser.close();
