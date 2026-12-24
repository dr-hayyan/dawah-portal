/* مراجعة شاملة: كل رابط داخلي + كل زرار + أخطاء الكونسول */
import fs from "node:fs";
import puppeteer from "puppeteer-core";

const BASE = "https://dawah-portal-73y.pages.dev";
const known = new Set(
  fs.readFileSync("/tmp/urls.txt", "utf8").split("\n").map((s) => s.trim()).filter(Boolean)
);
for (const extra of ["/search/", "/saved/", "/about/", "/videos/", "/offline.html", "/404.html"]) {
  known.add(BASE + extra);
}

const pages = [
  "/", "/channels/", "/playlists/", "/videos/", "/search/?q=" + encodeURIComponent("دعوة"), "/saved/", "/about/",
  "/channel/UCJgccOk_1MIpKAgbFPqVbWw/",
  "/channel/UCLZ06kYiANYcl5oR-TfU1Vg/",
  "/playlist/PLJUUhMvK2YxfJ94Kdu8FQayEQIGt5Gupo/",
  "/playlist/PLJUUhMvK2Yxep9MMPrFScjbf-oZabLol1/",
  "/video/1vb3U3CivK0/",
  "/video/WpLXtAmIpo4/"
];

const b = await puppeteer.launch({
  executablePath: "/usr/bin/google-chrome", headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars", "--force-color-profile=srgb"]
});
const problems = [];
const links = new Set();

for (const path of pages) {
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
  const errs = [];
  p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/ytimg|youtube|ERR_BLOCKED|net::ERR/.test(m.text())) errs.push("console: " + m.text()); });
  await p.goto(BASE + path, { waitUntil: "networkidle2", timeout: 60000 });
  await new Promise((r) => setTimeout(r, 1200));

  const hrefs = await p.evaluate(() => [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")));
  hrefs.forEach((h) => { if (h && h.startsWith("/")) links.add(h.split("#")[0]); });

  // كل زرار في الصفحة: نتأكد إنه مش معطّل ومش بيكسر حاجة
  const buttons = await p.evaluate(() => [...document.querySelectorAll("button")].map((x) => ({
    id: x.id || "", cls: (x.className || "").toString().slice(0, 30), label: (x.textContent || "").trim().slice(0, 24), disabled: x.disabled
  })));
  const dead = buttons.filter((x) => x.disabled && !/note-add|clip-|ab-/.test(x.id));

  for (const sel of ["[data-theme-toggle]", "[data-open-settings]"]) {
    const el = await p.$(sel);
    if (el) { await el.click().catch(() => {}); await new Promise((r) => setTimeout(r, 250)); }
  }
  const dlg = await p.$("dialog[open]");
  if (dlg) { await p.keyboard.press("Escape").catch(() => {}); }
  if (path.includes("/video/")) {
    for (const sel of ["#watch-toggle", "[data-mark='video\\:" ]) { /* skip complex selectors */ }
    const mark = await p.$(".mark-btn, [data-mark]");
    if (mark) { await mark.click().catch(() => {}); await new Promise((r) => setTimeout(r, 250)); }
    const note = await p.$("#note-text");
    if (note) { await note.click().catch(() => {}); await p.keyboard.type("ملاحظة تجربة").catch(() => {}); await new Promise((r) => setTimeout(r, 1200)); }
    const txt = await p.$("#t-txt");
    if (txt) { await txt.click().catch(() => {}); await new Promise((r) => setTimeout(r, 300)); }
    const clip = await p.$("#t-clip");
    if (clip) { await clip.click().catch(() => {}); await new Promise((r) => setTimeout(r, 250)); }
  }
  if (path.startsWith("/playlists/")) {
    const f = await p.$(".filter[data-group='selected']");
    if (f) { await f.click().catch(() => {}); await new Promise((r) => setTimeout(r, 300)); }
  }
  await new Promise((r) => setTimeout(r, 300));
  if (errs.length) problems.push(`${path}: ${errs.slice(0, 3).join(" | ")}`);
  if (dead.length) problems.push(`${path}: أزرار معطّلة ${dead.map((d) => d.id || d.cls).join(",")}`);
  console.log("✓", path, "links:", hrefs.length, "buttons:", buttons.length);
  await p.close();
}

// كل رابط داخلي لازم يكون موجود
const missing = [...links].filter((h) => {
  if (h.startsWith("/#") || h === "/" || h.startsWith("mailto")) return false;
  const full = BASE + h;
  return !known.has(full) && !known.has(full.replace(/\/$/, "") + "/");
});
console.log("روابط داخلية فريدة:", links.size, "| مش موجودة:", missing.length);
if (missing.length) console.log(missing.slice(0, 15));

console.log("\nPROBLEMS:", problems.length ? problems : "none");
await b.close();
