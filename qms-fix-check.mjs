import puppeteer from "puppeteer-core";
const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox","--disable-dev-shm-usage","--hide-scrollbars","--force-color-profile=srgb"] });
const out = { errors: [] };
const p = await b.newPage();
p.on("pageerror", e => out.errors.push("pageerror: " + String(e).slice(0,140)));
p.on("console", m => { if (m.type() === "error") out.errors.push("console: " + m.text().slice(0,140)); });
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const r = await p.goto("https://quran-media-studio.pages.dev/tasmee3/", { waitUntil: "networkidle2", timeout: 60000 });
out.status = r.status();
await new Promise(r => setTimeout(r, 3000));

// هل الـinput مخفي والزر عربي؟
out.fileInput = await p.evaluate(() => {
  const i = document.getElementById("file"); const l = document.getElementById("fileLbl");
  const ri = i.getBoundingClientRect(); const rl = l.getBoundingClientRect();
  return { hiddenSize: [Math.round(ri.width), Math.round(ri.height)], labelText: l.textContent.trim(), labelVisible: rl.width > 40 && rl.height > 20, labelRect: [Math.round(rl.x), Math.round(rl.y), Math.round(rl.width), Math.round(rl.height)] };
});
// هل فيه نص إنجليزي Choose File ظاهر؟
out.englishUI = await p.evaluate(() => (document.body.innerText.match(/Choose File|No file chosen|Browse/gi) || []));

// نصوص خيارات السور كما تُعرض
out.options = await p.evaluate(() => {
  const sel = document.getElementById("surah");
  const pick = [67, 2, 3, 1];
  return pick.map(n => { const o = Array.from(sel.options).find(x => +x.value === n); return { value: n, text: o.textContent, first3: o.textContent.slice(0, 12).split("").map(c => c.charCodeAt(0)) }; });
});
out.placeholder = await p.evaluate(() => document.getElementById("to").placeholder);

// سكرين شوت ١: الصفحة والزر العربي + سورة ٦٧
await p.evaluate(() => { const s = document.getElementById("surah"); s.value = "67"; s.dispatchEvent(new Event("change")); });
await new Promise(r => setTimeout(r, 800));
await p.screenshot({ path: "/downloads/qms/fix-tasmee3-67.png", fullPage: false });
// سكرين شوت ٢: سورة البقرة (اسم فيه شدّة/ضبط)
await p.evaluate(() => { const s = document.getElementById("surah"); s.value = "2"; s.dispatchEvent(new Event("change")); });
await new Promise(r => setTimeout(r, 800));
const el = await p.$("#singleBox");
await el.screenshot({ path: "/downloads/qms/fix-surah-002.png" });
// اختيار ملف حقيقي بالبرمجة للتأكد إن الزر بيشتغل والنص عربي
const input = await p.$("#file");
const fs = await import("node:fs");
fs.writeFileSync("/tmp/t.mp3", Buffer.alloc(1200000, 1));
await input.uploadFile("/tmp/t.mp3");
await new Promise(r => setTimeout(r, 1200));
out.afterUpload = await p.evaluate(() => ({ label: document.getElementById("fileLbl").textContent.trim(), status: document.getElementById("status").textContent.trim() }));
await p.screenshot({ path: "/downloads/qms/fix-after-upload.png" });
console.log(JSON.stringify(out, null, 1).slice(0, 3000));
await b.close();
