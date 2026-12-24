/* اختبار الأزرار والتفاعلات على الموقع الحي */
import puppeteer from "puppeteer-core";
const BASE = "https://dawah-portal-73y.pages.dev";
const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars", "--force-color-profile=srgb"] });
const out = [];
const bad = [];
const p = await b.newPage();
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
p.on("pageerror", (e) => bad.push("pageerror " + e.message));
p.on("console", (m) => { if (m.type() === "error" && !/ytimg|youtube|net::ERR|ERR_BLOCKED/.test(m.text())) bad.push("console " + m.text()); });

// ---------- الرئيسية ----------
await p.goto(BASE + "/", { waitUntil: "networkidle2", timeout: 60000 });
await p.click("[data-theme-toggle]");
await new Promise((r) => setTimeout(r, 400));
out.push(["theme toggle", await p.evaluate(() => document.documentElement.getAttribute("data-theme"))]);
await p.click("[data-theme-toggle]");
await p.click("[data-open-settings]");
await new Promise((r) => setTimeout(r, 400));
out.push(["settings dialog", await p.evaluate(() => !!document.querySelector("dialog[open]"))]);
await p.keyboard.press("Escape");
await new Promise((r) => setTimeout(r, 300));
// بحث فوري
await p.click("#q-home");
await p.type("#q-home", "الدعوة", { delay: 20 });
await new Promise((r) => setTimeout(r, 900));
out.push(["home search results", await p.evaluate(() => document.querySelectorAll(".results a").length)]);
// الضغط على أول نتيجة
await p.evaluate(() => document.querySelector(".results a").click());
await new Promise((r) => setTimeout(r, 1500));
out.push(["opened from dropdown", p.url().replace(BASE, "")]);

// ---------- صفحة فيديو ----------
await p.goto(BASE + "/video/1vb3U3CivK0/", { waitUntil: "networkidle2", timeout: 60000 });
await new Promise((r) => setTimeout(r, 800));
// حفظ
const markBefore = await p.evaluate(() => JSON.parse(localStorage.getItem("dp.marks") || "{}"));
await p.evaluate(() => document.querySelector("[data-mark^='video:']").click());
await new Promise((r) => setTimeout(r, 400));
const markAfter = await p.evaluate(() => JSON.parse(localStorage.getItem("dp.marks") || "{}"));
out.push(["bookmark saved", Object.keys(markAfter).length > Object.keys(markBefore).length]);
// تحديد كمكتمل
await p.evaluate(() => document.getElementById("watch-toggle").click());
await new Promise((r) => setTimeout(r, 300));
out.push(["watched saved", await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("dp.watched") || "{}")).length)]);
// ملاحظة تلقائية
await p.click("#note-text");
await p.type("#note-text", "تجربة الحفظ التلقائي", { delay: 20 });
await new Promise((r) => setTimeout(r, 1200));
out.push(["note autosaved", await p.evaluate(() => document.querySelectorAll("#notes-list .note").length)]);
// تحميل TXT
const dl = await p.evaluate(() => {
  let got = null;
  const orig = URL.createObjectURL;
  URL.createObjectURL = (blob) => { got = blob.size; return orig.call(URL, blob); };
  document.getElementById("t-txt").click();
  return got;
});
out.push(["TXT blob bytes", dl]);
// قص مقطع
await p.evaluate(() => document.getElementById("t-clip").click());
await new Promise((r) => setTimeout(r, 300));
await p.evaluate(() => { const btn = document.querySelector("#transcript-list button"); if (btn) btn.click(); });
await new Promise((r) => setTimeout(r, 300));
out.push(["clip bar visible", await p.evaluate(() => !document.getElementById("clip-bar").hidden)]);
// وضع الصوت
await p.evaluate(() => document.getElementById("audio-mode").click());
await new Promise((r) => setTimeout(r, 400));
out.push(["audio mode", await p.evaluate(() => document.body.classList.contains("audio-mode"))]);
await p.evaluate(() => document.getElementById("ab-exit").click());
await new Promise((r) => setTimeout(r, 300));
// صفحات الملاحظات/المحفوظات
await p.goto(BASE + "/saved/", { waitUntil: "networkidle2", timeout: 60000 });
await new Promise((r) => setTimeout(r, 800));
out.push(["saved page items", await p.evaluate(() => document.querySelectorAll("#saved-page .row, #saved-page .card").length)]);

// ---------- فلاتر البحث ----------
await p.goto(BASE + "/search/?q=" + encodeURIComponent("دعوة"), { waitUntil: "networkidle2", timeout: 60000 });
await new Promise((r) => setTimeout(r, 2500));
await p.evaluate(() => document.querySelector("[data-type='video']").click());
await new Promise((r) => setTimeout(r, 800));
out.push(["filter videos", await p.evaluate(() => document.getElementById("search-count").textContent.trim())]);
await p.evaluate(() => document.querySelector("[data-f='sort']").value = "new");
await p.evaluate(() => document.querySelector("[data-f='sort']").dispatchEvent(new Event("change")));
await new Promise((r) => setTimeout(r, 700));
out.push(["sort new", await p.evaluate(() => document.getElementById("search-count").textContent.trim())]);
await p.evaluate(() => document.querySelector("[data-clear-filters]").click());
await new Promise((r) => setTimeout(r, 700));

// ---------- القوائم: فلتر + تحميل المزيد ----------
await p.goto(BASE + "/playlists/", { waitUntil: "networkidle2", timeout: 60000 });
await p.evaluate(() => document.querySelector(".filter[data-group='selected']").click());
await new Promise((r) => setTimeout(r, 400));
out.push(["playlists filter", await p.evaluate(() => [...document.querySelectorAll(".pl-item")].filter((e) => e.style.display !== "none").length)]);

console.log(JSON.stringify(out, null, 1));
console.log("PROBLEMS:", bad.length ? bad.slice(0, 6) : "none");
await b.close();
