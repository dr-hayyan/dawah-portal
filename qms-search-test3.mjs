import puppeteer from "puppeteer-core";
const BASE = "http://127.0.0.1:8099";
const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox","--disable-dev-shm-usage"] });
const page = await browser.newPage();
const errs = []; page.on("pageerror", e => errs.push(e.message));
page.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
await page.setViewport({ width: 1280, height: 900 });
const out = [];
for (const q of ["الصلاة الربا الخوارزمية", "كيف أدعو نصراني بطريقة سحرية"]) {
  await page.goto(BASE + "/search/?q=" + encodeURIComponent(q), { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => { const el = document.getElementById("transcript-count"); return el && /فيديو|لا نتائج|مفيش/.test(el.textContent) && !/جارٍ/.test(el.textContent); }, { timeout: 100000 });
  out.push({ q, ...(await page.evaluate(() => ({
    note: document.getElementById("transcript-count").textContent,
    rows: document.querySelectorAll("#search-results .row.t-hit").length,
    snip: (document.querySelector("#search-results .row.t-hit .r-snip") || {}).textContent }))) });
}
await page.screenshot({ path: "/downloads/qms/search-partial-after.png" });
console.log(JSON.stringify({ out, errs: errs.slice(0,5) }, null, 1));
await browser.close();
