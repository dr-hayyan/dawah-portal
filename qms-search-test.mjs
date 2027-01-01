import puppeteer from "puppeteer-core";
const BASE = "http://127.0.0.1:8099";
const QS = ["كيف أدعو نصراني","الحوار مع الملحدين","من هو محمد","المرأة في الإسلام","الدليل على وجود الله","القرآن والعلم","الصلاة","الربا"];
const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox","--disable-dev-shm-usage"] });
const page = await browser.newPage();
const errs = [];
page.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
page.on("pageerror", e => errs.push("PAGEERROR " + e.message));
await page.setViewport({ width: 1280, height: 900 });
const out = [];
for (const q of QS) {
  const t0 = Date.now();
  await page.goto(BASE + "/search/?q=" + encodeURIComponent(q), { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const el = document.getElementById("transcript-count");
    if (!el) return false;
    const t = el.textContent || "";
    return /فيديو|لا نتائج|مفيش/.test(t) && !/جارٍ/.test(t);
  }, { timeout: 100000 });
  const r = await page.evaluate(() => {
    const t = document.getElementById("transcript-count").textContent;
    const rows = document.querySelectorAll("#search-results .row.t-hit");
    const first = rows[0];
    return {
      note: t,
      speechRows: rows.length,
      firstTitle: first ? first.querySelector(".r-title").textContent.slice(0, 60) : "",
      firstTime: first ? (first.querySelector(".t-chip") || {}).textContent : "",
      firstSnip: first ? (first.querySelector(".r-snip") || {}).textContent.slice(0, 90) : "",
      firstHref: first ? first.getAttribute("href") : "",
      totalCount: (document.getElementById("search-count") || {}).textContent
    };
  });
  out.push({ q, ms: Date.now() - t0, ...r });
}
const tWarm = await page.evaluate(async () => {
  const t0 = performance.now();
  const res = await DP.searchTranscripts("الحوار مع الملحدين", {});
  return { ms: Math.round(performance.now() - t0), n: res.length };
});
const mob = await browser.newPage();
await mob.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await mob.goto(BASE + "/search/?q=" + encodeURIComponent("كيف أدعو نصراني"), { waitUntil: "domcontentloaded" });
await mob.waitForFunction(() => {
  const el = document.getElementById("transcript-count");
  return el && /فيديو|لا نتائج/.test(el.textContent) && !/جارٍ/.test(el.textContent);
}, { timeout: 100000 });
const mobRes = await mob.evaluate(() => ({
  note: document.getElementById("transcript-count").textContent,
  rows: document.querySelectorAll("#search-results .row.t-hit").length,
  overflowX: document.documentElement.scrollWidth > window.innerWidth + 1
}));
await mob.screenshot({ path: "/downloads/qms/search-mobile-after.png", fullPage: false });
console.log(JSON.stringify({ out, tWarm, mobRes, errs: errs.slice(0, 10) }, null, 1));
await browser.close();
