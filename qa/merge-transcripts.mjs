/* دمج التفريغات الواردة ثم إعادة البناء والرفع بأمر واحد
   node qa/merge-transcripts.mjs --dir incoming/transcripts --build --deploy
   - يقرأ كل ملف في المجلد (اسم الملف = معرّف الفيديو)، يتحقق من صحته ويوحّده إلى {start,end,text}
   - يتجاهل أي معرّف غير موجود في بيانات المحتوى ويعدّه في التقرير
   - --build: يعيد بناء dist/   |   --deploy: يرفع على Cloudflare Pages (يحتاج CLOUDFLARE_API_TOKEN و CLOUDFLARE_ACCOUNT_ID)
*/
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "data/transcripts");
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i > -1 ? args[i + 1] : d; };
const has = (n) => args.includes("--" + n);

const dir = path.resolve(ROOT, opt("dir", "incoming/transcripts"));
const doBuild = has("build");
const doDeploy = has("deploy");

if (!fs.existsSync(dir)) { console.error(`لا يوجد مجلد: ${dir}`); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });

/* معرّفات الفيديوهات الموجودة فعلًا */
const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "data/dawah_content.json"), "utf8"));
const known = new Set();
for (const ch of raw.channels || []) {
  for (const p of ch.playlists || []) for (const v of p.videos || []) known.add(v.video_id);
  for (const v of ch.standalone_videos || []) known.add(v.video_id);
}
for (const p of raw.selected_playlists || []) for (const v of p.videos || []) known.add(v.video_id);
for (const v of raw.selected_standalone_videos || []) known.add(v.video_id);

const clean = (s) => String(s || "")
  .replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/\s+/g, " ")
  .trim();

function fromVtt(txt) {
  const out = [];
  const blocks = txt.replace(/\r/g, "").split(/\n{2,}/);
  for (const b of blocks) {
    const m = b.match(/(\d{1,2}:\d{2}:\d{2}[.,]\d{3}|\d{1,2}:\d{2}[.,]\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[.,]\d{3}|\d{1,2}:\d{2}[.,]\d{3})/);
    if (!m) continue;
    const text = clean(b.split("\n").filter((l) => !l.includes("-->") && !/^\d+$/.test(l) && !/^WEBVTT/.test(l)).join(" "));
    if (text) out.push({ start: toSec(m[1]), end: toSec(m[2]), text });
  }
  return out;
}
function toSec(t) {
  const p = t.replace(",", ".").split(":").map(Number);
  return Math.round(p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]);
}
function normalize(data) {
  let segs = [];
  if (Array.isArray(data)) segs = data;
  else if (data && Array.isArray(data.segments)) segs = data.segments;
  else if (data && Array.isArray(data.events)) segs = data.events;
  const out = [];
  for (const s of segs) {
    let start, end, text;
    if (s && Array.isArray(s)) { start = s[0]; text = s[1]; end = s[2]; }
    else if (s && s.segs) { /* json3 event */ start = (s.tStartMs || 0) / 1000; end = start + (s.dDurationMs || 0) / 1000; text = s.segs.map((x) => x.utf8).join(""); }
    else if (s) { start = s.start != null ? s.start : s.t; end = s.end != null ? s.end : (s.d != null ? Number(s.start != null ? s.start : s.t) + s.d : undefined); text = s.text; }
    start = Math.max(0, Math.round(Number(start) || 0));
    text = clean(text);
    if (!text) continue;
    end = end != null && !isNaN(Number(end)) ? Math.max(start + 1, Math.round(Number(end))) : start + 3;
    out.push({ start, end, text });
  }
  out.sort((a, b) => a.start - b.start);
  const merged = [];
  for (const s of out) {
    const last = merged[merged.length - 1];
    if (last && last.text === s.text && s.start - last.end <= 1) { last.end = Math.max(last.end, s.end); continue; }
    merged.push(s);
  }
  return merged;
}

const files = fs.readdirSync(dir).filter((f) => /\.(json|vtt)$/i.test(f));
let saved = 0, skippedUnknown = 0, invalid = 0, empty = 0;
const problems = [];
for (const f of files) {
  const id = f.replace(/\.(json|vtt)$/i, "");
  const full = path.join(dir, f);
  if (!known.has(id)) { skippedUnknown++; problems.push(`غير موجود في المحتوى: ${f}`); continue; }
  let segs = [];
  try {
    if (f.toLowerCase().endsWith(".vtt")) segs = normalize(fromVtt(fs.readFileSync(full, "utf8")));
    else {
      const data = JSON.parse(fs.readFileSync(full, "utf8"));
      segs = normalize(data.segments && data.segments.every((x) => typeof x === "string") ? data.segments : data);
    }
  } catch (e) { invalid++; problems.push(`ملف تالف: ${f} (${e.message.slice(0, 60)})`); continue; }
  if (!segs.length) { empty++; problems.push(`بلا أسطر: ${f}`); continue; }
  fs.writeFileSync(path.join(OUT, id + ".json"), JSON.stringify({ videoId: id, lang: "", source: "imported", segments: segs }));
  saved++;
}

const have = fs.readdirSync(OUT).filter((f) => f.endsWith(".json")).length;
console.log("—— تقرير دمج التفريغات ——");
console.log(`ملفات في المجلد      : ${files.length}`);
console.log(`حُفظت                : ${saved}`);
console.log(`بلا أسطر             : ${empty}`);
console.log(`تالفة                : ${invalid}`);
console.log(`معرّفات غير معروفة   : ${skippedUnknown}`);
console.log(`إجمالي التفريغات الآن: ${have} من ${known.size} فيديو (${Math.round((have / known.size) * 100)}%)`);
if (problems.length) { console.log("\nملاحظات:"); problems.slice(0, 20).forEach((p) => console.log(" - " + p)); if (problems.length > 20) console.log(` … و${problems.length - 20} غيرها`); }

if (doBuild) {
  console.log("\n▶ بناء الموقع…");
  execFileSync("node", [path.join(ROOT, "build/build.mjs")], { stdio: "inherit", cwd: ROOT });
}
if (doDeploy) {
  if (!process.env.CLOUDFLARE_API_TOKEN || !process.env.CLOUDFLARE_ACCOUNT_ID) {
    console.log("\n⚠ الرفع يحتاج CLOUDFLARE_API_TOKEN و CLOUDFLARE_ACCOUNT_ID في البيئة — لم يُرفع شيء.");
  } else {
    console.log("\n▶ رفع على Cloudflare Pages…");
    execFileSync("npx", ["--yes", "wrangler@3", "pages", "deploy", "dist", "--project-name", "dawah-portal", "--branch", "main", "--commit-dirty=true"], { stdio: "inherit", cwd: ROOT });
  }
}
