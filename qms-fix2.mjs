import puppeteer from "puppeteer-core";
import fs from "node:fs";
const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox","--disable-dev-shm-usage","--hide-scrollbars","--force-color-profile=srgb"] });
const out = { errors: [] };
const p = await b.newPage();
p.on("pageerror", e => out.errors.push("pageerror: " + String(e).slice(0,140)));
p.on("console", m => { if (m.type() === "error") out.errors.push("console: " + m.text().slice(0,140)); });
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const r = await p.goto("https://quran-media-studio.pages.dev/tasmee3/", { waitUntil: "networkidle2", timeout: 60000 });
out.status = r.status();
await new Promise(r => setTimeout(r, 3500));
out.options = await p.evaluate(() => {
  const sel = document.getElementById("surah");
  return [67, 2, 3, 112].map(n => { const o = Array.from(sel.options).find(x => +x.value === n); return n + " => " + (o ? o.textContent : "?"); });
});
out.englishUI = await p.evaluate(() => (document.body.innerText.match(/Choose File|No file chosen|Browse/gi) || []));
out.label = await p.evaluate(() => document.getElementById("fileLbl").textContent.trim());
out.placeholder = await p.evaluate(() => document.getElementById("to").placeholder);

await p.evaluate(() => { const s = document.getElementById("surah"); s.value = "67"; s.dispatchEvent(new Event("change")); });
await new Promise(r => setTimeout(r, 600));
await p.screenshot({ path: "/downloads/qms/fix2-mobile-67.png" });
await p.evaluate(() => { const s = document.getElementById("surah"); s.value = "3"; s.dispatchEvent(new Event("change")); });
await new Promise(r => setTimeout(r, 600));
const el = await p.$("#singleBox"); await el.screenshot({ path: "/downloads/qms/fix2-surah-003.png" });

// اختيار ملف → النص عربي؟
fs.writeFileSync("/tmp/t2.mp3", Buffer.alloc(2400000, 2));
const input = await p.$("#file"); await input.uploadFile("/tmp/t2.mp3");
await new Promise(r => setTimeout(r, 1200));
out.afterUpload = await p.evaluate(() => ({ label: document.getElementById("fileLbl").textContent.trim(), status: document.getElementById("status").textContent.trim() }));
const card = await p.$(".card"); await card.screenshot({ path: "/downloads/qms/fix2-after-upload.png" });
console.log(JSON.stringify(out, null, 1));
await b.close();
