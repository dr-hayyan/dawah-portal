/* جمع تفريغات يوتيوب إلى data/transcripts/<videoId>.json
   الاستخدام:
     node qa/fetch-transcripts.mjs [--limit N] [--lang ar,en] [--cookies cookies.txt] [--from N]
   - يقفز أي فيديو عنده تفريغ بالفعل (يمكن الاستكمال من حيث توقف).
   - يفضّل العربية ثم الإنجليزية، ويأخذ الترجمة اليدوية قبل التلقائية.
   - يحفظ بالصيغة الموحّدة: { videoId, lang, source, segments:[{start,end,text}] }
   ملاحظة: يوتيوب صار يطلب "دليل أصل" (PO token) لكثير من طلبات الترجمة؛ لو رجعت النتائج فارغة،
   مرّر --cookies بملف كوكيز من متصفح مسجّل (Netscape format) وشغّل من شبكة منزلية. */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "data/transcripts");
fs.mkdirSync(OUT, { recursive: true });

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf("--" + name);
  return i > -1 ? args[i + 1] : def;
};
const limit = parseInt(opt("limit", "50"), 10);
const from = parseInt(opt("from", "0"), 10);
const langs = opt("lang", "ar,en").split(",");
const cookies = opt("cookies", "");

const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "data/dawah_content.json"), "utf8"));
const ids = new Map();
for (const ch of raw.channels || []) {
  for (const p of ch.playlists || []) for (const v of p.videos || []) ids.set(v.video_id, v.title);
  for (const v of ch.standalone_videos || []) ids.set(v.video_id, v.title);
}
for (const p of raw.selected_playlists || []) for (const v of p.videos || []) ids.set(v.video_id, v.title);
for (const v of raw.selected_standalone_videos || []) ids.set(v.video_id, v.title);

const todo = [...ids.keys()].filter((id) => !fs.existsSync(path.join(OUT, id + ".json"))).slice(from, from + limit);
console.log(`pending: ${todo.length} of ${ids.size}`);

let ok = 0, empty = 0, failed = 0;
for (const [n, id] of todo.entries()) {
  const tmp = fs.mkdtempSync("/tmp/tr-");
  try {
    const cli = ["--skip-download", "--write-auto-subs", "--write-subs",
      "--sub-langs", langs.map((l) => l + ".*").join(","), "--sub-format", "json3/vtt",
      "--no-warnings", "--no-playlist", "-o", path.join(tmp, "%(id)s.%(ext)s")];
    if (cookies) cli.push("--cookies", cookies);
    execFileSync("yt-dlp", cli.concat([`https://www.youtube.com/watch?v=${id}`]), { stdio: "pipe", timeout: 90000 });
    const files = fs.readdirSync(tmp).filter((f) => f.endsWith(".json3") || f.endsWith(".vtt"));
    if (!files.length) { empty++; continue; }
    const pick = files.find((f) => f.includes(".ar")) || files[0];
    const lang = (pick.match(/\.([a-z]{2}(?:-[A-Za-z]+)?)\.(json3|vtt)$/) || [])[1] || "";
    const segments = pick.endsWith(".json3") ? parseJson3(fs.readFileSync(path.join(tmp, pick), "utf8")) : parseVtt(fs.readFileSync(path.join(tmp, pick), "utf8"));
    if (!segments.length) { empty++; continue; }
    fs.writeFileSync(path.join(OUT, id + ".json"), JSON.stringify({ videoId: id, lang, source: "youtube", segments }));
    ok++;
  } catch (e) {
    failed++;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  if ((n + 1) % 10 === 0) console.log(`  ${n + 1}/${todo.length} · ok ${ok} · empty ${empty} · failed ${failed}`);
  await new Promise((r) => setTimeout(r, 900)); // pacing, avoid rate limits
}
console.log(`done · saved ${ok} · empty ${empty} · failed ${failed}`);

function parseJson3(txt) {
  const j = JSON.parse(txt);
  return (j.events || []).filter((e) => e.segs).map((e) => {
    const start = Math.round((e.tStartMs || 0) / 1000);
    const dur = Math.round((e.dDurationMs || 0) / 1000) || 3;
    const text = (e.segs || []).map((s) => s.utf8).join("").replace(/\s+/g, " ").trim();
    return { start, end: start + dur, text };
  }).filter((s) => s.text);
}
function parseVtt(txt) {
  const out = [];
  const blocks = txt.replace(/\r/g, "").split("\n\n");
  for (const b of blocks) {
    const m = b.match(/(\d{2}:\d{2}:\d{2}\.\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}\.\d{3})/);
    if (!m) continue;
    const text = b.split("\n").filter((l) => !l.includes("-->") && !/^\d+$/.test(l) && !l.startsWith("WEBVTT")).join(" ").replace(/\s+/g, " ").trim();
    if (!text) continue;
    out.push({ start: toSec(m[1]), end: toSec(m[2]), text });
  }
  return out;
}
function toSec(t) {
  const [h, m, s] = t.split(":");
  return Math.round(parseInt(h, 10) * 3600 + parseInt(m, 10) * 60 + parseFloat(s));
}
