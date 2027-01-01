/* بوابة الدعوة — static build
   Input : data/dawah_content.json  (the same structure as the supplied inventory file)
           data/transcripts/<videoId>.json  (optional, timestamps per video)
   Output: dist/  (ready for GitHub Pages or Cloudflare Pages) */
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import {
  SITE, ICON, page, esc, fmtDur, fmtHours, fmtDate, fmtViews, parseDate,
  videoCard, playlistCard, videoRow, sectionHead, copyAssets, setHiddenThumbs, isHiddenThumb
} from "./lib.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIST = process.env.DP_DIST ? path.resolve(process.env.DP_DIST) : path.join(ROOT, "dist");
const BUILD_ID = Date.now().toString(36);
const raw = JSON.parse(fs.readFileSync(path.join(ROOT, "data/dawah_content.json"), "utf8"));
const TR = JSON.parse(fs.readFileSync(path.join(ROOT, "data/translations.json"), "utf8"));
const arVideo = (id, t) => (TR.videos && TR.videos[id]) || t;
const arPlaylist = (id, t) => (TR.playlists && TR.playlists[id]) || t;
const arChannel = (n) => (TR.channels && TR.channels[n]) || n;

/* thumbnails we must never show (replaced by the text card) */
const HIDDEN_FILE = path.join(ROOT, "data/hidden_thumbnails.json");
let hiddenThumbs = [];
try {
  const j = JSON.parse(fs.readFileSync(HIDDEN_FILE, "utf8"));
  hiddenThumbs = Array.isArray(j) ? j : (j.video_ids || []);
} catch (e) { hiddenThumbs = []; }
setHiddenThumbs(hiddenThumbs);

/* ---------------- normalize ---------------- */
const videos = new Map();
const playlists = [];
const channels = [];

const normChannel = (c) => ({
  name: ((c && c.name) || "").trim(),
  handle: ((c && c.handle) || "").trim(),
  id: ((c && c.channel_id) || "").trim(),
  url: ((c && c.url) || "").trim()
});

function addVideo(v, playlist, chn, opts = {}) {
  const id = v.video_id;
  /* فيديوهات محذوفة أو خاصة على يوتيوب: من غير عنوان ولا مدة ولا غلاف — بنستبعدها بدل ما تظهر كارت فاضي */
  if (!id || !String(v.title || "").trim()) return null;
  let rec = videos.get(id);
  if (!rec) {
    rec = {
      id,
      title: (v.title || "").trim(),
      duration: v.duration_seconds || 0,
      publishedAt: v.published_at || null,
      views: typeof v.view_count === "number" ? v.view_count : null,
      channel: ((v.creator_channel || chn.name) || "").trim(),
      channelId: ((v.creator_channel_id || chn.id) || "").trim(),
      description: (v.description || "").trim(),
      playlists: [],
      standalone: false,
      transcript: null
    };
    videos.set(id, rec);
  } else {
    if (!rec.duration) rec.duration = v.duration_seconds || 0;
    if (!rec.publishedAt) rec.publishedAt = v.published_at || null;
    if (rec.views == null && typeof v.view_count === "number") rec.views = v.view_count;
    if (!rec.channel) rec.channel = ((v.creator_channel || chn.name) || "").trim();
  }
  if (opts.standalone) { rec.standalone = true; rec.standaloneKind = opts.standalone; }
  if (playlist) rec.playlists.push({ id: playlist.id, title: playlist.title, index: playlist.videos.length });
  return id;
}

function makePlaylist(p, kind, chn) {
  const pl = {
    id: p.playlist_id,
    title: (p.title || "").trim(),
    description: (p.description || "").trim(),
    kind,
    channel: chn,
    videos: [],
    totalDuration: 0,
    url: p.url || ""
  };
  for (const v of p.videos || []) {
    const id = addVideo(v, pl, chn);
    if (!id) continue;
    pl.videos.push(id);
    pl.totalDuration += videos.get(id).duration || 0;
  }
  playlists.push(pl);
  return pl;
}

for (const ch of raw.channels || []) {
  const chn = normChannel(ch);
  const rec = {
    ...chn,
    playlists: [],
    standalone: [],
    stats: {
      playlistCount: ch.playlist_count || (ch.playlists || []).length,
      uploads: ch.uploaded_video_count || (ch.standalone_videos || []).length,
      playlistItems: ch.playlist_item_count_total || (ch.playlists || []).reduce((a, p) => a + ((p.videos || []).length), 0),
      unique: ch.unique_video_count_across_playlists || 0
    }
  };
  for (const p of ch.playlists || []) rec.playlists.push(makePlaylist(p, "channel", chn).id);
  for (const v of ch.standalone_videos || []) {
    const id = addVideo(v, null, chn, { standalone: "channel" });
    if (id) rec.standalone.push(id);
  }
  channels.push(rec);
}
for (const p of raw.selected_playlists || []) makePlaylist(p, "selected", normChannel(p.source_channel));
for (const v of raw.selected_standalone_videos || []) addVideo(v, null, normChannel(v.source_channel), { standalone: "selected" });

/* Arabic titles (original kept underneath, smaller) */
for (const v of videos.values()) {
  v.titleAr = arVideo(v.id, v.title);
  v.channelAr = arChannel(v.channel);
}
for (const p of playlists) {
  p.titleAr = arPlaylist(p.id, p.title);
  p.channelAr = arChannel(p.channel.name);
}

/* transcripts (optional, timestamps) */
const trDir = path.join(ROOT, "data/transcripts");
let transcriptCount = 0;
if (fs.existsSync(trDir)) {
  for (const f of fs.readdirSync(trDir)) {
    if (!f.endsWith(".json")) continue;
    const id = f.replace(/\.json$/, "");
    const rec = videos.get(id);
    if (!rec) continue;
    try {
      const t = JSON.parse(fs.readFileSync(path.join(trDir, f), "utf8"));
      const segs = (t.segments || [])
        .map((s) => {
          const start = Math.round((s.start != null ? s.start : s.t) || 0);
          const end = Math.round(s.end != null ? s.end : (s.start != null ? s.start + (s.d || 0) : (s.t || 0) + (s.d || 0))) || start + 3;
          return { start, end, text: String(s.text || "").replace(/\s+/g, " ").trim() };
        })
        .filter((s) => s.text);
      if (segs.length) {
        rec.transcript = segs;
        rec.transcriptLang = t.lang || "";
        rec.transcriptSource = t.source || "";
        transcriptCount++;
      }
    } catch (e) {
      console.warn("transcript parse failed:", f);
    }
  }
}

const byId = (id) => videos.get(id);
const playlistById = (id) => playlists.find((p) => p.id === id);
const allVideos = [...videos.values()];
const selected = playlists.filter((p) => p.kind === "selected");
const channelPlaylists = playlists.filter((p) => p.kind === "channel");
const standalone = allVideos.filter((v) => v.standaloneKind === "selected");
const channelUploads = allVideos.filter((v) => v.standaloneKind === "channel");
const totalDuration = allVideos.reduce((a, v) => a + (v.duration || 0), 0);

const byDate = (a, b) => {
  const da = parseDate(a.publishedAt), db = parseDate(b.publishedAt);
  if (da && db) return db - da;
  if (da) return -1;
  if (db) return 1;
  return 0;
};
const latest = allVideos.slice().sort(byDate).slice(0, 8);
const LEVEL = { "الأول": 1, "الاول": 1, "الثاني": 2, "الثالث": 3, "الرابع": 4, "الخامس": 5, "السادس": 6 };
const levelOf = (t) => {
  const m = t.match(/المستوى\s+(\S+)/);
  return m && LEVEL[m[1]] ? LEVEL[m[1]] : 99;
};
const academy = playlists.filter((p) => /المستوى/.test(p.title)).sort((a, b) => levelOf(a.title) - levelOf(b.title));

/* ---------------- write helpers ---------------- */
function writePage(relPath, html) {
  const full = path.join(DIST, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html);
}

/* ---------------- progressive lists ----------------
   Long lists ship the first chunk in HTML and stream the rest from /data/lists/<key>.json
   so no single page carries hundreds of items at once. */
const LIST_DIR = path.join(DIST, "data/lists");
fs.mkdirSync(LIST_DIR, { recursive: true });


/* channel banner = first video's thumbnail (never a hidden one) */
function channelCover(ch) {
  const pls = ch.playlists.map(playlistById).filter(Boolean);
  const raw = (ch.standalone && ch.standalone[0]) || (pls[0] && pls[0].videos[0]);
  const cand = typeof raw === "string" ? raw : (raw && raw.id) || "";
  if (!cand || isHiddenThumb(cand)) return `<span class="cover t-cover">${ICON.channel}</span>`;
  return `<span class="cover has-thumb t-cover"><img class="thumb-img" data-vid="${esc(cand)}" src="https://i.ytimg.com/vi/${esc(cand)}/hqdefault.jpg" alt="" loading="lazy" decoding="async" onerror="DP.thumbFail(this)"><span class="play">${ICON.play}</span></span>`;
}

function rowItem(v, i, fromId) {
  return {
    id: v.id, n: i + 1, t: v.title, o: v.titleAr, c: v.channelAr || v.channel || "",
    d: fmtDur(v.duration), y: fmtDate(v.publishedAt), pl: fromId || "",
    h: isHiddenThumb(v.id) ? 1 : 0
  };
}
function cardItem(v) {
  return { id: v.id, t: v.title, o: v.titleAr, c: v.channelAr || v.channel || "", d: fmtDur(v.duration), y: fmtDate(v.publishedAt), h: isHiddenThumb(v.id) ? 1 : 0 };
}
function progressive({ key, kind, items, render, chunk = 40 }) {
  if (items.length <= chunk) return { html: items.map(render).join(""), rest: "" };
  const head = items.slice(0, chunk);
  const tail = items.slice(chunk).map((x) => (kind === "row" ? rowItem(x.v, x.i, x.from) : cardItem(x.v)));
  fs.writeFileSync(path.join(LIST_DIR, key + ".json"), JSON.stringify({ kind, items: tail }));
  return {
    html: head.map(render).join(""),
    rest: `<div class="load-more-wrap"><button class="btn load-more" type="button" data-rest="/data/lists/${key}.json" data-kind="${kind}">عرض المزيد (${tail.length} متبقيًا)</button></div>`
  };
}

/* ---------------- home ----------------
   Three sections only, in this order: playlists, standalone videos, channels.
   Every card opens its item; no content is repeated between sections. */
const standaloneAll = standalone.concat(channelUploads);
const homePlaylists = academy
  .concat(selected.filter((p) => academy.indexOf(p) === -1))
  .concat(channelPlaylists.filter((p) => academy.indexOf(p) === -1))
  .slice(0, 8);
const homeVideos = standaloneAll.slice().sort(byDate).slice(0, 8);

const homeBody = `
<section class="hero hero-min">
  <div class="hero-inner">
    <h1>بوابة الدعوة<span class="dot">.</span></h1>
    <p class="hero-line">كل ما يحتاجه الداعي إلى الله: قوائم مرتبة، وفيديوهات متفرقة، وقنوات موثوقة — ابحث وابدأ.</p>
    <div class="search" data-search-box="home">
      <label class="search-field" for="q-home">
        ${ICON.search}
        <input id="q-home" type="search" placeholder="ابحث عن درس، شيخ، قائمة، أو قناة…" autocomplete="off" enterkeyhint="search">
      </label>
      <div class="results" role="listbox" aria-label="نتائج البحث"></div>
    </div>
  </div>
</section>

<section class="section" id="home-playlists">
  ${sectionHead("قوائم التشغيل", `كل القوائم (${playlists.length})`, "/playlists/")}
  <div class="grid playlists">${homePlaylists.map((p, i) => playlistCard(p, { eager: i < 4 })).join("")}</div>
</section>

<section class="section" id="home-videos">
  ${sectionHead("فيديوهات متفرقة", `كل الفيديوهات (${standaloneAll.length})`, "/videos/")}
  <div class="grid cards">${homeVideos.map((v, i) => videoCard(v, { eager: i < 2 })).join("")}</div>
</section>

<section class="section" id="home-channels">
  ${sectionHead("القنوات", "كل القنوات", "/channels/")}
  <div class="grid channels-grid">
    ${channels.map((ch) => {
      const pls = ch.playlists.map(playlistById).filter(Boolean);
      const vids = new Set([...pls.flatMap((x) => x.videos), ...ch.standalone]);
      return `<a class="card tile reveal" href="/channel/${ch.id}/">
        ${channelCover(ch)}
        <h3>${esc(arChannel(ch.name))}</h3>
        <p>${pls.length} قائمة تشغيل و${ch.standalone.length} فيديو منفرد — ${vids.size} فيديو.</p>
        <span class="t-count">${ICON.chevron}فتح القناة</span>
      </a>`;
    }).join("")}
  </div>
</section>
`;

writePage("index.html", page({
  title: "",
  description: SITE.description,
  path: "/",
  active: "home",
  body: homeBody
}));

/* ---------------- channels ---------------- */
for (const ch of channels) {
  const chPlaylists = ch.playlists.map(playlistById).filter(Boolean);
  const chStandalone = ch.standalone.map(byId).filter(Boolean);
  const chUnique = new Set([...chPlaylists.flatMap((x) => x.videos), ...ch.standalone]).size;
  const stdList = progressive({
    key: "ch-" + ch.id + "-std",
    kind: "card",
    items: chStandalone.map((v) => ({ v })),
    render: (x) => videoCard(x.v),
    chunk: 24
  });
  const body = `
<div class="page-head">
  <div class="crumbs"><a href="/">الرئيسية</a><span class="sep">/</span><span>القنوات</span><span class="sep">/</span><span>${esc(ch.name)}</span></div>
  <h1>${esc(arChannel(ch.name))}</h1>
  ${arChannel(ch.name) !== ch.name ? `<p class="alt" style="font-size:15px">${esc(ch.name)}</p>` : ""}
  <p class="lead">قناة دعوية تعنى بصناعة المحتوى الدعوي وأدوات الداعية وتأهيله.</p>
  <div class="filters" style="margin:6px 0 0">
    <span class="chip solid">${ICON.layers}${chPlaylists.length} قوائم تشغيل</span>
    <span class="chip">${ICON.video}${chPlaylists.reduce((a, p) => a + p.videos.length, 0)} عنصرًا في القوائم</span>
    <span class="chip">${ICON.channel}${chUnique} فيديو فريد</span>
    <span class="chip">${ICON.clock}${chStandalone.length} فيديو منفرد</span>
    ${ch.url ? `<a class="chip" href="${esc(ch.url)}" target="_blank" rel="noopener">${ICON.external} القناة على يوتيوب</a>` : ""}
    <button class="chip mark-chip" type="button" data-mark="channel:${ch.id}" data-mark-field="b" data-mark-title="${esc(arChannel(ch.name))}" aria-pressed="false">${ICON.bookmark} حفظ</button>
    <button class="chip mark-chip" type="button" data-mark="channel:${ch.id}" data-mark-field="f" data-mark-title="${esc(arChannel(ch.name))}" aria-pressed="false">${ICON.heart} مفضلة</button>
  </div>
</div>

<section class="section" style="margin-top:8px">
  ${sectionHead("قوائم التشغيل")}
  <div class="grid playlists">${chPlaylists.map(playlistCard).join("")}</div>
</section>

${chStandalone.length ? `<section class="section">
  ${sectionHead("فيديوهات منفردة من القناة", chStandalone.length + " فيديو")}
  <div class="grid cards" id="std-grid">${stdList.html}</div>
  ${stdList.rest}
</section>` : ""}

<section class="section">
  ${sectionHead("قنوات أخرى في المنصة")}
  <div class="grid sections">
    ${[...new Set(selected.map((p) => p.channel.name))].map((name) => {
      const n = selected.filter((p) => p.channel.name === name);
      return `<a class="card tile reveal" href="/playlists/?ch=${encodeURIComponent(name)}">
        <span class="t-ico">${ICON.channel}</span>
        <h3>${esc(arChannel(name))}</h3>
        <p>${n.length} قائمة تشغيل مختارة من هذه القناة.</p>
        <span class="t-count">${ICON.chevron}${n.reduce((a, p) => a + p.videos.length, 0)} فيديو</span>
      </a>`;
    }).join("")}
  </div>
</section>`;
  writePage(`channel/${ch.id}/index.html`, page({
    title: ch.name,
    description: `${ch.name} — قوائم التشغيل والفيديوهات على بوابة الدعوة.`,
    path: `/channel/${ch.id}/`,
    active: "channels",
    body
  }));
}

const channelsBody = `
<div class="page-head">
  <div class="crumbs"><a href="/">الرئيسية</a><span class="sep">/</span><span>القنوات</span></div>
  <h1>القنوات</h1>
  <p class="lead">نبدأ بقناة واحدة كاملة بكل ما فيها، ثم تتسع البوابة لقنوات أخرى بنفس الترتيب والوضوح.</p>
</div>
<section class="section" style="margin-top:0">
  <div class="grid cards">
    ${channels.map((ch) => `<a class="card tile reveal" href="/channel/${ch.id}/">
      ${channelCover(ch)}
      <h3>${esc(arChannel(ch.name))}</h3>
      <p>${esc(ch.handle)} — ${ch.stats.playlistItems} عنصرًا في ${ch.stats.playlistCount} قوائم، و${ch.stats.unique} فيديو فريد.</p>
      <span class="t-count">${ICON.chevron}فتح القناة</span>
    </a>`).join("")}
  </div>
</section>`;
writePage("channels/index.html", page({
  title: "القنوات",
  description: "قنوات المحتوى الدعوي في بوابة الدعوة.",
  path: "/channels/",
  active: "channels",
  body: channelsBody
}));

/* ---------------- playlists index ---------------- */
const channelNames = [...new Set(playlists.map((p) => p.channel.name))];
const playlistsBody = `
<div class="page-head">
  <div class="crumbs"><a href="/">الرئيسية</a><span class="sep">/</span><span>قوائم التشغيل</span></div>
  <h1>قوائم التشغيل</h1>
  <p class="lead">${playlists.length} قائمة: ${selected.length} قائمة مختارة من قنوات دعوية متخصصة، و${channelPlaylists.length} قائمة من قنوات المنصة. اختر قناة لتصفية القوائم.</p>
</div>
<div class="filters" role="group" aria-label="تصفية القوائم">
  <button class="filter" data-group="all" aria-pressed="true">الكل (${playlists.length})</button>
  <button class="filter" data-group="selected" aria-pressed="false">مختارة (${selected.length})</button>
  <button class="filter" data-group="channel" aria-pressed="false">قوائم القنوات (${channelPlaylists.length})</button>
  ${channelNames.map((n) => `<button class="filter" data-ch="${esc(n)}" aria-pressed="false">${esc(arChannel(n))}</button>`).join("")}
</div>
<div class="grid playlists" id="pl-grid">
  ${playlists.map((p) => `<div class="pl-item" data-group="${p.kind}" data-ch="${esc(p.channel.name)}">${playlistCard(p)}</div>`).join("")}
</div>
<script>
(function(){
  var items = [].slice.call(document.querySelectorAll('.pl-item'));
  var btns = [].slice.call(document.querySelectorAll('.filter'));
  function apply(btn){
    var g = btn.dataset.group, ch = btn.dataset.ch;
    btns.forEach(function(b){ b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
    items.forEach(function(it){
      var ok = g === 'all' ? true : g ? it.dataset.group === g : it.dataset.ch === ch;
      it.style.display = ok ? '' : 'none';
    });
  }
  btns.forEach(function(b){ b.addEventListener('click', function(){ apply(b); }); });
  var pre = new URLSearchParams(location.search).get('ch');
  if (pre) { var m = btns.filter(function(b){ return b.dataset.ch === pre; })[0]; if (m) apply(m); }
})();
</script>`;
writePage("playlists/index.html", page({
  title: "قوائم التشغيل",
  description: "قوائم تشغيل دعوية مرتبة: دورات ومستويات ومحاضرات.",
  path: "/playlists/",
  active: "playlists",
  body: playlistsBody
}));

/* ---------------- playlist pages ---------------- */
for (const p of playlists) {
  const items = p.videos.map(byId).filter(Boolean);
  const plList = progressive({
    key: "pl-" + p.id,
    kind: "row",
    items: items.map((v, i) => ({ v, i, from: p.id })),
    render: (x) => videoRow(x.v, x.i, p.id),
    chunk: 40
  });
  const body = `
<div class="page-head">
  <div class="crumbs">
    <a href="/">الرئيسية</a><span class="sep">/</span>
    <a href="/playlists/">قوائم التشغيل</a><span class="sep">/</span>
    <span>${esc(p.title)}</span>
  </div>
  <h1>${esc(p.titleAr || p.title)}</h1>
  ${p.titleAr && p.titleAr !== p.title ? `<p class="alt" style="font-size:15px">${esc(p.title)}</p>` : ""}
  <div class="filters" style="margin:4px 0 0">
    <span class="chip solid">${ICON.video}${items.length} فيديو</span>
    <span class="chip">${ICON.clock}${esc(fmtDur(p.totalDuration))}</span>
    ${p.channel.name ? `<a class="chip" href="${p.channel.id && channels.some((c) => c.id === p.channel.id) ? `/channel/${p.channel.id}/` : "/playlists/"}" >${ICON.channel}${esc(p.channelAr || p.channel.name)}</a>` : ""}
    ${p.url ? `<a class="chip" href="${esc(p.url)}" target="_blank" rel="noopener">${ICON.external} القائمة على يوتيوب</a>` : ""}
    <button class="chip mark-chip" type="button" data-mark="playlist:${p.id}" data-mark-field="b" data-mark-title="${esc(p.titleAr || p.title)}" data-mark-channel="${esc(p.channelAr || p.channel.name)}" aria-pressed="false">${ICON.bookmark} حفظ</button>
    <button class="chip mark-chip" type="button" data-mark="playlist:${p.id}" data-mark-field="f" data-mark-title="${esc(p.titleAr || p.title)}" data-mark-channel="${esc(p.channelAr || p.channel.name)}" aria-pressed="false">${ICON.heart} مفضلة</button>
  </div>
  ${p.description ? `<p class="lead" style="margin-top:8px;white-space:pre-line">${esc(p.description)}</p>` : ""}
</div>
<section class="section" style="margin-top:6px">
  <div class="rows">${plList.html}</div>
  ${plList.rest}
</section>`;
  writePage(`playlist/${p.id}/index.html`, page({
    title: p.title,
    description: (p.description || `${p.title} — ${items.length} فيديو على بوابة الدعوة.`).slice(0, 180),
    path: `/playlist/${p.id}/`,
    active: "playlists",
    body
  }));
}

/* ---------------- standalone videos ---------------- */
const vidSorted = standaloneAll.slice().sort(byDate);
const vidList = progressive({
  key: "videos-all",
  kind: "card",
  items: vidSorted.map((v) => ({ v })),
  render: (x) => videoCard(x.v),
  chunk: 40
});
const videosBody = `
<div class="page-head">
  <div class="crumbs"><a href="/">الرئيسية</a><span class="sep">/</span><span>فيديوهات</span></div>
  <h1>فيديوهات متفرقة</h1>
  <p class="lead">${vidSorted.length} فيديو دعوي مستقل، لا يتبع قائمة تشغيل — مرتبة من الأحدث إلى الأقدم.</p>
</div>
<div class="grid cards" id="vid-grid">${vidList.html}</div>
${vidList.rest}`;
writePage("videos/index.html", page({
  title: "فيديوهات متفرقة",
  description: "فيديوهات دعوية متفرقة على بوابة الدعوة.",
  path: "/videos/",
  active: "videos",
  body: videosBody
}));

/* ---------------- search ---------------- */
const searchBody = `
<div class="page-head">
  <div class="crumbs"><a href="/">الرئيسية</a><span class="sep">/</span><span>البحث</span></div>
  <h1>البحث</h1>
  <p class="lead">ابحث في عناوين الفيديوهات والقوائم والقنوات، وداخل كلام الفيديو. اضغط النتيجة لتفتح على اللحظة نفسها.</p>
</div>
<div id="search-page">
  <div class="search" style="max-width:none">
    <label class="search-field" for="q">
      ${ICON.search}
      <input id="q" type="search" placeholder="اكتب كلمة أو اسم شيخ أو قناة…" autocomplete="off" enterkeyhint="search" autofocus>
    </label>
  </div>
  <div id="search-filters" class="filters-wrap"></div>
  <p class="small muted" id="search-count">اكتب كلمتين على الأقل للبحث.</p>
  <p class="small muted" id="transcript-count" style="margin-top:-4px"></p>
  <div class="rows" id="search-results" style="margin-top:12px"></div>
</div>`;
writePage("search/index.html", page({
  title: "البحث",
  description: "ابحث في فيديوهات وقوائم وقنوات بوابة الدعوة.",
  path: "/search/",
  active: "search",
  body: searchBody
}));

/* ---------------- saved (bookmarks + favourites) ---------------- */
const savedBody = `<div id="saved-page">
<div class="page-head">
  <div class="crumbs"><a href="/">الرئيسية</a><span class="sep">/</span><span>المحفوظات</span></div>
  <h1>المحفوظات</h1>
  <p class="lead">كل ما حفظته أو أضفته إلى المفضلة، محفوظ على جهازك أنت فقط.</p>
  <p class="small muted" id="saved-count"></p>
</div>
<section class="section" style="margin-top:0">
  ${sectionHead("محفوظاتي")}
  <div class="rows" id="saved-bookmarks"></div>
</section>
<section class="section">
  ${sectionHead("المفضلة")}
  <div class="rows" id="saved-favorites"></div>
</section></div>`;
writePage("saved/index.html", page({
  title: "المحفوظات",
  description: "الفيديوهات والقوائم والقنوات التي حفظتها أو أضفتها إلى المفضلة.",
  path: "/saved/",
  active: "saved",
  body: savedBody
}));

/* ---------------- about ---------------- */
const aboutBody = `
<div class="page-head">
  <div class="crumbs"><a href="/">الرئيسية</a><span class="sep">/</span><span>عن المنصة</span></div>
  <h1>عن المنصة</h1>
</div>
<div class="prose">
  <p>${esc(SITE.description)}</p>
  <div class="quote">${esc(SITE.tagline)}</div>

  <h2>لماذا بوابة الدعوة؟</h2>
  <p>الداعية يحتاج معرفة ومهارة وأخلاقًا، ويحتاج معها موارد مرتبة لا موزعة. جمعنا في مكان واحد ما يعلّمك <b>كيف تعرّف غير المسلمين بالإسلام</b>: أصول الدعوة وأساليبها، وصفات الداعية، وأدلة وجود الله، وخصائص الإسلام، ونقد الشبهات، ومهارات التعريف والإقناع، وإدارة العمل الدعوي.</p>

  <h2>ماذا تجد هنا؟</h2>
  <ul>
    <li><b>قنوات:</b> قناة دعوة تك كاملة بقوائمها الست وفيديوهاتها.</li>
    <li><b>قوائم تشغيل مختارة:</b> ${selected.length} قائمة من ${new Set(selected.map((p) => p.channel.name)).size} قنوات، من أكاديمية رسل السلام إلى الحقيبة التدريبية لتأهيل الدعاة.</li>
    <li><b>فيديوهات منفردة:</b> ${standalone.length} محاضرات مستقلة تصلح مدخلًا سريعًا.</li>
    <li><b>ملاحظاتك:</b> اكتب ملاحظة عند أي ثانية، وتُحفظ على جهازك مع توقيتها.</li>
  </ul>

  <h2>كيف تستخدمها؟</h2>
  <ul>
    <li>لا يوجد تسجيل دخول. كل شيء يعمل مباشرة.</li>
    <li>عندما تتوقف في فيديو، يُحفظ موضعك، ويعود المشغّل من نفس الثانية في المرة القادمة.</li>
    <li>يمكنك تحديد الفيديو كمكتمل، وسيظهر لك في سجل المشاهدة.</li>
    <li>ملاحظاتك محفوظة في متصفحك أنت فقط، ولا تُرسل إلى أي مكان، وتُمسح من الإعدادات.</li>
    <li>وضع داكن وفاتح، والصفحة تعمل على الجوال والحاسب.</li>
  </ul>

  <h2>المحتوى ومصادره</h2>
  <p>الفيديوهات مضمّنة من يوتيوب، وحقوقها لأصحابها من القنوات والمشايخ. البوابة فهرس ومنصة عرض، وليست مالكًا للمحتوى. بيانات العناوين والمدد وتواريخ النشر مأخوذة من صفحات يوتيوب العامة، وقد تتغير المشاهدات أو تتبدل الروابط بعد وقت الجمع.</p>
  <p>لا تُعرض في المنصة أي صور نساء ولا رموز أديان أخرى؛ بطاقات الفيديوهات نصية بهوية المنصة.</p>

  <h2>عن البناء</h2>
  <p>الموقع يُبنى من ملف بيانات واحد، فإضافة قوائم أو قنوات جديدة لا تحتاج تعديل الصفحات. وملف التفريغ لكل فيديو جاهز في البنية ليعمل البحث داخل الكلام بمجرد إضافة التفريغات بتوقيتها.</p>
</div>`;
writePage("about/index.html", page({
  title: "عن المنصة",
  description: SITE.description,
  path: "/about/",
  active: "about",
  body: aboutBody
}));

/* ---------------- video pages ---------------- */
function jsonScript(obj) {
  return JSON.stringify(obj).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, "");
}

for (const v of allVideos) {
  const lists = v.playlists.map((pl) => {
    const P = playlistById(pl.id);
    if (!P) return null;
    const idx = P.videos.indexOf(v.id);
    const next = P.videos[idx + 1] ? byId(P.videos[idx + 1]) : null;
    const prev = P.videos[idx - 1] ? byId(P.videos[idx - 1]) : null;
    return { id: P.id, title: P.title, index: idx + 1, total: P.videos.length, next, prev, description: P.description, channel: P.channel.name };
  }).filter(Boolean);

  const primary = lists[0] || null;
  const related = primary
    ? primary ? playlistById(primary.id).videos.filter((id) => id !== v.id).slice(0, 5).map(byId).filter(Boolean) : []
    : [];

  const metaBits = [
    v.channel ? esc(v.channelAr || v.channel) : "",
    v.duration ? fmtDur(v.duration) : "",
    v.publishedAt ? fmtDate(v.publishedAt) : "",
    v.views != null ? fmtViews(v.views) : ""
  ].filter(Boolean);

  const descText = v.description
    ? v.description
    : [
        `هذا ${primary ? `أحد دروس قائمة «${primary.title}»` : "فيديو منفرد"}${v.channel ? ` من ${v.channel}` : ""}.`,
        v.duration ? `المدة ${fmtDur(v.duration)}.` : "",
        v.publishedAt ? `نُشر في ${fmtDate(v.publishedAt)}.` : "",
        primary && primary.description ? `\n\nعن القائمة: ${primary.description}` : ""
      ].filter(Boolean).join(" ").trim();

  const body = `
<div class="page-head" style="margin-bottom:14px">
  <div class="crumbs">
    <a href="/">الرئيسية</a><span class="sep">/</span>
    ${primary ? `<a href="/playlist/${primary.id}/">${esc(primary.title)}</a><span class="sep">/</span>` : `<a href="/videos/">فيديوهات منفردة</a><span class="sep">/</span>`}
    <span>${esc(v.title.slice(0, 60))}</span>
  </div>
</div>
<div class="video-layout">
  <div>
    <div class="player-wrap">
      <div id="player-slot"></div>
      <div class="player-placeholder" id="player-placeholder">
        <button class="btn primary" id="big-play" type="button">${ICON.play} تشغيل الفيديو</button>
        <span class="small">${esc(v.title.slice(0, 70))}</span>
        <span class="small muted">المدة ${esc(fmtDur(v.duration))} · يُحمَّل مشغّل يوتيوب عند الضغط فقط</span>
      </div>
    </div>
    <div class="audio-bar" id="audio-bar" hidden>
      <span class="ab-ico">${ICON.headphones}</span>
      <span class="ab-main"><b>تشغيل صوتي</b><span class="ab-sub">${esc(v.title.slice(0, 60))}</span></span>
      <span class="ab-controls">
        <button class="ab-btn" id="ab-back" type="button" aria-label="رجوع ١٠ ثوان">${ICON.back10}</button>
        <button class="ab-btn ab-play" id="ab-play" type="button" aria-label="تشغيل">${ICON.play}</button>
        <button class="ab-btn" id="ab-fwd" type="button" aria-label="تقدّم ١٠ ثوان">${ICON.fwd10}</button>
      </span>
      <span class="ab-time"><b id="ab-now">0:00</b> / <span id="ab-dur">${esc(fmtDur(v.duration))}</span></span>
      <button class="btn ghost" id="ab-exit" type="button">رجوع للفيديو</button>
    </div>
    <div class="video-head">
      <h1>${esc(v.title)}</h1>
      ${v.titleAr && v.titleAr !== v.title ? `<p class="alt" style="font-size:15px">${esc(v.titleAr)}</p>` : ""}
      <div class="video-meta">${metaBits.map((m, i) => (i ? '<span class="sep"></span>' : "") + m).join("")}</div>
      <p class="small muted" id="resume-note" hidden></p>
      <div class="video-actions">
        <button class="btn" id="watch-toggle" type="button" aria-pressed="false">${ICON.check}<span>تحديد كمكتمل</span></button>
        <button class="btn" type="button" data-mark="video:${v.id}" data-mark-field="b" data-mark-title="${esc(v.titleAr || v.title)}" data-mark-channel="${esc(v.channelAr || v.channel)}" aria-pressed="false">${ICON.bookmark}<span>حفظ</span></button>
        <button class="btn" type="button" data-mark="video:${v.id}" data-mark-field="f" data-mark-title="${esc(v.titleAr || v.title)}" data-mark-channel="${esc(v.channelAr || v.channel)}" aria-pressed="false">${ICON.heart}<span>مفضلة</span></button>
        <button class="btn" id="audio-mode" type="button" aria-pressed="false">${ICON.headphones}<span>تشغيل كصوت</span></button>
        <button class="btn" id="share-here" type="button">${ICON.share} شارك من هنا</button>
        <button class="btn" id="copy-link" type="button">${ICON.copy} نسخ الرابط</button>
        <a class="btn" href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener">${ICON.external} مشاهدة على يوتيوب</a>
        <a class="btn" href="#notes">${ICON.note} ملاحظاتي</a>
      </div>
    </div>
    <div class="panel" style="margin-top:18px">
      <h2>عن هذا الفيديو</h2>
      <p class="desc">${esc(descText)}</p>
    </div>
  </div>
  <aside>
    <div class="panel" id="notes">
      <h2>ملاحظاتي</h2>
      <div class="note-form">
        <textarea id="note-text" placeholder="اكتب ملاحظة — بتتحفظ لوحدها عند هذا التوقيت…"></textarea>
        <div class="nf-foot">
          <button class="btn" id="note-add" type="button">${ICON.note} ملاحظة جديدة</button>
          <span class="stamp">التوقيت: <span id="note-stamp">0:00</span> · <span id="note-status"></span></span>
        </div>
      </div>
      <div class="notes" id="notes-list"></div>
    </div>
    ${lists.length ? `<div class="panel">
      <h2>ضمن القوائم</h2>
      <div class="aside-card">
        ${lists.map((l) => `<a class="mini" href="/playlist/${l.id}/">
          <span class="m-cover">${ICON.layers}</span>
          <span><span class="m-title">${esc(l.title)}</span><span class="m-sub">الفيديو ${l.index} من ${l.total}${l.channel ? " · " + esc(l.channel) : ""}</span></span>
        </a>`).join("")}
      </div>
      ${primary && primary.next ? `<a class="btn" style="margin-top:12px;width:100%;justify-content:center" href="/video/${primary.next.id}/?pl=${primary.id}">التالي في القائمة: ${esc(primary.next.title.slice(0, 42))}${ICON.chevron}</a>` : ""}
    </div>` : ""}
    ${related.length ? `<div class="panel">
      <h2>من نفس القائمة</h2>
      <div class="aside-card">
        ${related.map((r) => `<a class="mini" href="/video/${r.id}/">
          <span class="m-cover m-thumb">${isHiddenThumb(r.id) ? ICON.play : `<img class="thumb-img" data-vid="${esc(r.id)}" src="https://i.ytimg.com/vi/${esc(r.id)}/mqdefault.jpg" alt="" loading="lazy" decoding="async" onerror="DP.thumbFail(this)">`}</span>
          <span><span class="m-title">${esc(r.title)}</span><span class="m-sub">${esc(fmtDur(r.duration))}${r.channel ? " · " + esc(r.channel) : ""}</span></span>
        </a>`).join("")}
      </div>
    </div>` : ""}
    ${v.transcript && v.transcript.length ? `<div class="panel" id="transcript-panel" data-src="/data/transcripts/${v.id}.json?v=${BUILD_ID}">
      <h2>التفريغ</h2>
      <label class="t-search"><input id="t-search" type="search" placeholder="ابحث داخل كلام الفيديو…" autocomplete="off"></label>
      <div class="t-tools">
        <button class="btn" type="button" id="t-txt">${ICON.download} TXT</button>
        <button class="btn" type="button" id="t-srt">${ICON.download} SRT</button>
        <button class="btn" type="button" id="t-pdf">PDF</button>
        <button class="btn" type="button" id="t-clip">${ICON.scissors} قص مقطع</button>
      </div>
      <div class="clip-bar" id="clip-bar" hidden>
        <span class="clip-range">المقطع: <b id="clip-range">—</b></span>
        <button class="btn" type="button" id="clip-play">تشغيل المقطع</button>
        <button class="btn" type="button" id="clip-link">نسخ رابط المقطع</button>
        <button class="btn" type="button" id="clip-clear">مسح</button>
      </div>
      <div class="transcript" id="transcript-list"><p class="empty-note">جارٍ تحميل التفريغ…</p></div>
    </div>` : ""}
  </aside>
</div>`;

  writePage(`video/${v.id}/index.html`, page({
    title: v.title.slice(0, 70),
    description: descText.slice(0, 180),
    path: `/video/${v.id}/`,
    active: primary ? "playlists" : "videos",
    body,
    scripts: `<script>window.VIDEO=${jsonScript({ id: v.id, title: v.title, titleAr: v.titleAr || "", channel: v.channel, duration: v.duration, transcript: v.transcript || null })};</script>
<script src="/assets/video.js" defer></script>`
  }));
}

/* ---------------- transcripts: files + chunked search index ---------------- */
const tDirOut = path.join(DIST, "data/transcripts");
fs.mkdirSync(tDirOut, { recursive: true });
const withT = allVideos.filter((v) => v.transcript && v.transcript.length);
for (const v of withT) {
  fs.writeFileSync(path.join(tDirOut, v.id + ".json"), JSON.stringify({
    videoId: v.id,
    lang: v.transcriptLang || "",
    source: v.transcriptSource || "",
    segments: v.transcript.map((x) => ({ start: x.start, end: x.end, text: x.text }))
  }));
}
const tIndexDir = path.join(DIST, "data/t-index");
fs.mkdirSync(tIndexDir, { recursive: true });
/* نص البحث: مُطبَّع وقت البناء (بلا تشكيل، أ/إ/آ→ا، ى→ي، ة→ه) حتى يبحث المتصفح
   في نص جاهز بدل ما يطبّع 155 ألف مقطع مع كل ضغطة مفتاح. الحجم مستهدف ~1.5MB للملف. */
const AR_MARKS = /[\u064B-\u0652\u0670\u0640]/g;
function normAr(s) {
  return String(s || "")
    .replace(AR_MARKS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase();
}
const T_CHUNK_BYTES = 650000;
const tFiles = [];
let tCur = [], tBytes = 0;
function flushT() {
  if (!tCur.length) return;
  const name = "t-" + String(tFiles.length).padStart(3, "0") + ".json";
  const body = JSON.stringify(tCur);
  fs.writeFileSync(path.join(tIndexDir, name), body);
  tFiles.push({ f: name, n: tCur.length, bytes: Buffer.byteLength(body), h: crypto.createHash("sha1").update(body).digest("hex").slice(0, 10) });
  tCur = []; tBytes = 0;
}
for (const v of withT) {
  const rec = {
    i: v.id,
    t: v.title,
    ta: v.titleAr || "",
    c: v.channelAr || v.channel,
    d: v.duration,
    s: v.transcript.map((x) => [Math.round(x.start), normAr(x.text)])
  };
  const size = JSON.stringify(rec).length + 1;
  if (tBytes + size > T_CHUNK_BYTES && tCur.length) flushT();
  tCur.push(rec); tBytes += size;
}
flushT();
fs.writeFileSync(path.join(tIndexDir, "manifest.json"), JSON.stringify({
  generated: searchIndexDate(),
  fmt: "norm-v1",
  videos: withT.length,
  total: allVideos.length,
  chunks: tFiles
}));

function searchIndexDate() { return new Date().toISOString().slice(0, 10); }

/* ---------------- search index ---------------- */
const searchIndex = {
  generated: new Date().toISOString().slice(0, 10),
  channels: channels.map((c) => ({ i: c.id, name: arChannel(c.name), o: c.name, handle: c.handle })),
  playlists: playlists.map((p) => ({ i: p.id, t: p.titleAr || p.title, o: p.title, c: p.channelAr || p.channel.name, n: p.videos.length })),
  videos: allVideos.map((v) => ({
    i: v.id,
    t: v.title,
    o: v.titleAr,
    c: v.channelAr || v.channel,
    p: v.playlists.map((x) => x.title).join(" · "),
    d: v.duration,
    h: isHiddenThumb(v.id) ? 1 : 0,
    y: v.publishedAt ? String(v.publishedAt).slice(0, 4) : ""
  })),
  transcripts: transcriptCount,
  transcriptVideos: withT.length
};
fs.mkdirSync(path.join(DIST, "data"), { recursive: true });
fs.writeFileSync(path.join(DIST, "data/search-index.json"), JSON.stringify(searchIndex));
fs.writeFileSync(path.join(DIST, "data/transcripts-index.json"), JSON.stringify({
  generated: searchIndex.generated,
  note: "يُبنى تلقائيًا من data/transcripts/*.json — اتركه فارغًا حتى تتوفر التفريغات",
  segments: []
}));
// فهرس التفريغات المنشور من مانيفست وكيل التفريغ
const MAN_FILE = path.join(ROOT, "data/transcripts-manifest.csv");
if (fs.existsSync(MAN_FILE)) {
  const lines = fs.readFileSync(MAN_FILE, "utf8").trim().split(/\r?\n/);
  const head = lines[0].split(",").map((x) => x.replace(/^"|"$/g, ""));
  const rows = lines.slice(1).map((l) => {
    const cells = []; let cur = "", q = false;
    for (const ch of l) {
      if (ch === '"') { q = !q; continue; }
      if (ch === "," && !q) { cells.push(cur); cur = ""; continue; }
      cur += ch;
    }
    cells.push(cur);
    const o = {}; head.forEach((h, i) => { o[h] = cells[i] || ""; }); return o;
  });
  fs.writeFileSync(path.join(DIST, "data/transcripts-manifest.json"), JSON.stringify({ count: rows.length, videos: rows }));
}

// الفيديوهات المرفوضة نهائيًا (403) — تتعرض من غير تفريغ وممنوع إعادة المحاولة عليها
const REJ_FILE = path.join(ROOT, "data/rejected_transcripts.json");
if (fs.existsSync(REJ_FILE)) {
  fs.writeFileSync(path.join(DIST, "data/rejected-transcripts.json"), fs.readFileSync(REJ_FILE));
}

/* ---------------- 404, robots, sitemap ---------------- */
writePage("404.html", page({
  title: "الصفحة غير موجودة",
  description: "الصفحة غير موجودة.",
  path: "/404.html",
  active: "",
  body: `<div class="page-head"><h1>الصفحة غير موجودة</h1><p class="lead">الرابط الذي طلبته غير متاح. جرّب البحث أو عد إلى الرئيسية.</p>
  <div class="video-actions"><a class="btn primary" href="/">الرئيسية</a><a class="btn" href="/search/">البحث</a></div></div>`
}));

fs.writeFileSync(path.join(DIST, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${SITE.origin}/sitemap.xml\n`);

const urls = ["/", "/channels/", "/playlists/", "/videos/", "/search/", "/about/"]
  .concat(channels.map((c) => `/channel/${c.id}/`))
  .concat(playlists.map((p) => `/playlist/${p.id}/`))
  .concat(allVideos.map((v) => `/video/${v.id}/`));
fs.writeFileSync(path.join(DIST, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${SITE.origin}${u}</loc></url>`).join("\n")}\n</urlset>\n`);

/* ---------------- PWA ---------------- */
fs.writeFileSync(path.join(DIST, "manifest.webmanifest"), JSON.stringify({
  name: "بوابة الدعوة",
  short_name: "بوابة الدعوة",
  description: SITE.description,
  lang: "ar",
  dir: "rtl",
  start_url: "/",
  scope: "/",
  display: "standalone",
  background_color: "#07110f",
  theme_color: "#005253",
  icons: [
    { src: "/assets/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
    { src: "/assets/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" }
  ],
  shortcuts: [
    { name: "البحث", url: "/search/" },
    { name: "المحفوظات", url: "/saved/" }
  ]
}, null, 1));

fs.writeFileSync(path.join(DIST, "sw.js"), `/* بوابة الدعوة — service worker (build ${BUILD_ID}) */
const V = "dp-${BUILD_ID}";
const CORE = ["/", "/offline.html", "/assets/styles.css", "/assets/app.js", "/assets/mark.svg", "/manifest.webmanifest"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // الصفحات: الشبكة أولًا، وعند الانقطاع نسخة الكاش أو صفحة أوفلاين
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(V).then((c) => c.put(req, copy));
        return res;
      }).catch(() => caches.match(req).then((hit) => hit || caches.match("/offline.html")))
    );
    return;
  }

  // بيانات التفريغ وفهرسها: الكاش أولًا مع تحديث في الخلفية
  if (url.pathname.startsWith("/data/transcripts") || url.pathname.startsWith("/data/t-index")) {
    e.respondWith(
      caches.match(req).then((hit) => {
        const net = fetch(req).then((res) => {
          const copy = res.clone();
          caches.open(V).then((c) => c.put(req, copy));
          return res;
        }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  // الأصول: الكاش أولًا
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(V).then((c) => c.put(req, copy));
      return res;
    }).catch(() => hit))
  );
});
`);

writePage("offline.html", page({
  title: "لا يوجد اتصال",
  description: "تعذّر الوصول إلى الإنترنت.",
  path: "/offline.html",
  active: "",
  body: `<div class="page-head"><h1>لا يوجد اتصال بالإنترنت</h1>
  <p class="lead">الصفحات التي زرتها من قبل والتفريغات المحمّلة تعمل بدون اتصال. أعد المحاولة عندما يعود الاتصال.</p>
  <div class="video-actions"><a class="btn primary" href="/">الرئيسية</a><a class="btn" href="/saved/">المحفوظات</a></div></div>`
}));

/* ---------------- assets ---------------- */
copyAssets(ROOT, DIST);

/* ---------------- report ---------------- */
const dupes = playlists.reduce((a, p) => a + p.videos.length, 0);
console.log(`✓ built ${DIST}`);
console.log(`  playlists      : ${playlists.length} (channel ${channelPlaylists.length} / selected ${selected.length})`);
console.log(`  videos unique  : ${allVideos.length}`);
console.log(`  playlist items : ${dupes}`);
console.log(`  standalone     : ${standalone.length}`);
console.log(`  transcripts    : ${transcriptCount} / ${allVideos.length} (${((transcriptCount / allVideos.length) * 100).toFixed(1)}%)`);
console.log(`  total duration : ${fmtHours(totalDuration)} h`);
console.log(`  pages          : ${3 + channels.length + playlists.length + allVideos.length}`);
