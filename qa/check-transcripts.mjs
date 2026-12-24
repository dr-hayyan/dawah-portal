/* فحص سريع لملفات data/transcripts قبل البناء: يصلح/يوحّد ما يحتاج، ويطبع نسبة التغطية */
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(import.meta.dirname, "..");
const DIR = path.join(ROOT, "data/transcripts");
const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "data/dawah_content.json"), "utf8"));
const known = new Set();
for (const ch of raw.channels || []) {
  for (const p of ch.playlists || []) for (const v of p.videos || []) known.add(v.video_id);
  for (const v of ch.standalone_videos || []) known.add(v.video_id);
}
for (const p of raw.selected_playlists || []) for (const v of p.videos || []) known.add(v.video_id);
for (const v of raw.selected_standalone_videos || []) known.add(v.video_id);

if (!fs.existsSync(DIR)) { console.log("لا مجلد تفريغات"); process.exit(0); }
const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".json"));
let ok = 0, fixed = 0, bad = 0, unknown = 0, totalSegs = 0, bytes = 0;
for (const f of files) {
  const id = f.replace(/\.json$/, "");
  const full = path.join(DIR, f);
  if (!known.has(id)) { unknown++; console.log("  ⚠ معرّف غير موجود في المحتوى:", f); continue; }
  let data;
  try { data = JSON.parse(fs.readFileSync(full, "utf8")); } catch (e) { bad++; console.log("  ✗ تالف:", f); continue; }
  const segs = (data.segments || data.events || []).map((s) => {
    const start = Math.max(0, Math.round(Number(s.start != null ? s.start : s.t) || 0));
    const end = Math.round(Number(s.end != null ? s.end : (s.d != null ? start + s.d : start + 3)) || start + 3);
    return { start, end: Math.max(end, start + 1), text: String(s.text || "").replace(/\s+/g, " ").trim() };
  }).filter((s) => s.text);
  if (!segs.length) { bad++; console.log("  ✗ بلا أسطر:", f); continue; }
  const out = { videoId: id, lang: data.lang || "", source: data.source || "imported", segments: segs };
  const body = JSON.stringify(out);
  const before = fs.readFileSync(full, "utf8");
  if (before !== body) { fs.writeFileSync(full, body); fixed++; }
  ok++; totalSegs += segs.length; bytes += Buffer.byteLength(body);
}
console.log("—— حالة التفريغات ——");
console.log(`ملفات صالحة   : ${ok} (منها ${fixed} أُعيد توحيدها)`);
console.log(`ملفات تالفة   : ${bad}`);
console.log(`معرّفات غريبة : ${unknown}`);
console.log(`إجمالي الأسطر : ${totalSegs.toLocaleString("en-US")}`);
console.log(`حجم البيانات  : ${(bytes / 1048576).toFixed(2)} ميجابايت`);
console.log(`التغطية       : ${ok} من ${known.size} فيديو (${((ok / known.size) * 100).toFixed(1)}%)`);
