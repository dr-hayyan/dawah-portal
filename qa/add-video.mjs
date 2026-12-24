#!/usr/bin/env node
/* مسار إضافة فيديو جديد بدون أي تعديل يدوي في الكود:
     node qa/add-video.mjs <رابط أو معرّف> [--playlist PLxxx] [--channel "اسم القناة"] [--transcript ملف.json] [--publish]
   - يجيب العنوان والمدة من يوتيوب
   - يحط الفيديو في القائمة المطلوبة (آخره) أو كفيديو منفرد في القناة
   - ينسخ التفريغ لو اتبعت (ويظهر في البحث أوتوماتيك وقت البناء)
   - بيبني وينشر لو --publish
*/
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(import.meta.dirname, "..");
const DATA = path.join(ROOT, "data/dawah_content.json");
const TDIR = path.join(ROOT, "data/transcripts");

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf("--" + name);
  return i > -1 ? args[i + 1] : null;
};
const flag = (name) => args.indexOf("--" + name) > -1;

const raw = args.find((a) => !a.startsWith("--") && !args[args.indexOf(a) - 1]?.startsWith("--"));
const src = raw || "";
const idMatch = src.match(/([A-Za-z0-9_-]{11})/);
if (!idMatch) {
  console.error("✗ اكتب رابط يوتيوب أو معرّف الفيديو");
  process.exit(1);
}
const id = idMatch[1];
const playlistId = opt("playlist");
const channelName = opt("channel");
const transcript = opt("transcript");

/* ---- بيانات الفيديو من يوتيوب ---- */
function curlJson(url) {
  const out = execFileSync("curl", ["-s", "-L", "-A",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
    url], { encoding: "utf8", maxBuffer: 60 * 1024 * 1024 });
  return out;
}

function durToSec(t) {
  if (!t) return 0;
  const p = (t.match(/\d+/g) || []).map(Number);
  if (p.length === 2) return p[0] * 60 + p[1];
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  return 0;
}

/* المدة بنجيبها من صفحة القائمة (يوتيوب بيمنع صفحة المشاهدة على curl) */
function durationFromPlaylist(pid, vid) {
  try {
    const html = curlJson(`https://www.youtube.com/playlist?list=${pid}&hl=ar`);
    const blocks = html.split('"lockupViewModel"').slice(1);
    for (const b of blocks) {
      if (b.indexOf(vid) === -1) continue;
      const d = b.match(/"text":"(\d{1,2}:\d{2}(?::\d{2})?)"/);
      if (d) return durToSec(d[1]);
    }
  } catch (e) {}
  return 0;
}

function fetchMeta(vid, pid) {
  let title = "";
  try {
    const j = JSON.parse(curlJson(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${vid}&format=json`));
    title = j.title || "";
  } catch (e) {}
  return {
    title,
    duration_seconds: pid ? durationFromPlaylist(pid, vid) : 0,
    published_at: null,
    view_count: null,
    url: `https://www.youtube.com/watch?v=${vid}`,
    thumbnail_url: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
  };
}

const d = JSON.parse(fs.readFileSync(DATA, "utf8"));
const exists = JSON.stringify(d).includes(`"${id}"`);
if (exists) {
  console.log(`• الفيديو ${id} موجود بالفعل في البيانات — هتحدّث تفريغه بس لو اتبعت.`);
}

const meta = exists ? null : fetchMeta(id, playlistId);
if (meta && !meta.title) {
  console.error("✗ مش قادر أجيب عنوان الفيديو من يوتيوب");
  process.exit(1);
}

if (!exists) {
  const video = { video_id: id, ...meta };
  if (playlistId) {
    let target = null;
    for (const ch of d.channels || []) {
      target = (ch.playlists || []).find((p) => p.playlist_id === playlistId);
      if (target) break;
    }
    target = target || (d.selected_playlists || []).find((p) => p.playlist_id === playlistId);
    if (!target) {
      console.error(`✗ القائمة ${playlistId} مش موجودة`);
      process.exit(1);
    }
    target.videos.push(video);
    target.video_count = target.videos.length;
    target.extracted_item_count = target.videos.length;
    console.log(`✓ اتضاف إلى قائمة «${target.title}» (${target.videos.length} فيديو)`);
  } else {
    const ch = (d.channels || []).find((c) => c.name === channelName) || (d.channels || [])[0];
    if (!ch) {
      console.error("✗ مفيش قناة تناسب الفيديو");
      process.exit(1);
    }
    ch.standalone_videos = ch.standalone_videos || [];
    ch.standalone_videos.push(video);
    ch.uploaded_video_count = ch.standalone_videos.length;
    console.log(`✓ اتضاف كفيديو منفرد في «${ch.name}» (${ch.standalone_videos.length})`);
  }
  fs.writeFileSync(DATA, JSON.stringify(d, null, 1), "utf8");
  console.log(`  ${meta.title} · ${Math.round(meta.duration_seconds / 60)} دقيقة`);
}

if (transcript) {
  if (!fs.existsSync(transcript)) {
    console.error(`✗ ملف التفريغ مش موجود: ${transcript}`);
    process.exit(1);
  }
  fs.mkdirSync(TDIR, { recursive: true });
  fs.copyFileSync(transcript, path.join(TDIR, id + ".json"));
  console.log(`✓ التفريغ اتحط: data/transcripts/${id}.json — هيظهر في البحث تلقائيًا`);
}

if (flag("publish")) {
  execFileSync("bash", [path.join(ROOT, "qa/publish.sh")], { stdio: "inherit" });
} else {
  console.log("→ للبناء والنشر: bash qa/publish.sh");
}
