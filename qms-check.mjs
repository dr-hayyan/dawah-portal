import puppeteer from "puppeteer-core";
const B = "https://quran-media-studio.pages.dev";
const b = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox","--disable-dev-shm-usage","--hide-scrollbars","--force-color-profile=srgb"] });
const out = { errors: [], tasmee3: {}, studio: {}, click: {} };

// 1) /tasmee3/ على الموبايل
let p = await b.newPage();
p.on("pageerror", e => out.errors.push("tasmee3 pageerror: " + String(e).slice(0,120)));
p.on("console", m => { if (m.type() === "error") out.errors.push("tasmee3 console: " + m.text().slice(0,120)); });
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const r1 = await p.goto(B + "/tasmee3/", { waitUntil: "networkidle2", timeout: 60000 });
await new Promise(r => setTimeout(r, 2500));
out.tasmee3.status = r1.status();
out.tasmee3.title = await p.title();
out.tasmee3.text = (await p.evaluate(() => document.body.innerText || "")).replace(/\n+/g, " | ").slice(0, 600);
out.tasmee3.buttons = await p.evaluate(() => Array.from(document.querySelectorAll("button,a")).map(x => (x.innerText || x.getAttribute("aria-label") || "").trim()).filter(Boolean).slice(0, 25));
out.tasmee3.selects = await p.evaluate(() => Array.from(document.querySelectorAll("select")).map(s => ({ name: s.name || s.id || "", opts: s.options.length })));
out.tasmee3.tables = await p.evaluate(() => document.querySelectorAll("table").length);
await p.screenshot({ path: "/downloads/qms/shot-tasmee3-mobile.png", fullPage: true });
await p.close();

// 2) /studio/ — زر تسميع العائم
p = await b.newPage();
p.on("pageerror", e => out.errors.push("studio pageerror: " + String(e).slice(0,120)));
p.on("console", m => { if (m.type() === "error") out.errors.push("studio console: " + m.text().slice(0,120)); });
await p.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
const r2 = await p.goto(B + "/studio/", { waitUntil: "networkidle2", timeout: 60000 });
await new Promise(r => setTimeout(r, 3000));
out.studio.status = r2.status();
out.studio.title = await p.title();
const btn = await p.evaluate(() => {
  const cand = Array.from(document.querySelectorAll("a,button")).filter(x => (x.innerText || "").includes("تسميع"));
  return cand.map(x => {
    const r = x.getBoundingClientRect();
    const cs = getComputedStyle(x);
    return { text: (x.innerText || "").trim().slice(0,30), tag: x.tagName, href: x.getAttribute("href"), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), position: cs.position, vw: innerWidth, vh: innerHeight };
  });
});
out.studio.tasmee3Buttons = btn;
await p.screenshot({ path: "/downloads/qms/shot-studio-desktop.png" });

// 3) الضغط على الزر
if (btn.length) {
  const handle = await p.evaluateHandle(() => Array.from(document.querySelectorAll("a,button")).find(x => (x.innerText || "").includes("تسميع")));
  await handle.asElement().click();
  await new Promise(r => setTimeout(r, 3000));
  out.click.url = p.url();
  out.click.title = await p.title();
  out.click.status = 200;
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await new Promise(r => setTimeout(r, 1200));
  await p.screenshot({ path: "/downloads/qms/shot-after-click.png" });
} else { out.click.url = "لم أجد زر تسميع"; }
console.log(JSON.stringify(out, null, 1).slice(0, 3500));
await b.close();
