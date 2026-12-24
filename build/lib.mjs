/* بوابة الدعوة — build helpers: shell, icons, components */
import fs from "node:fs";
import path from "node:path";

export const SITE = {
  name: "بوابة الدعوة",
  tagline: "تعلّم • تدرب • تحاور • بلّغ",
  description:
    "منصة عالمية لتعلُّم الدعوة إلى الإسلام وتأهيل الدعاة — نجمع لك المعرفة والمهارات والموارد الدعوية في مكان واحد؛ لتتعرف كيف تعرّف غير المسلمين بالإسلام، وتحاورهم بالحكمة والعلم والحجة والأخلاق الحسنة.",
  origin: "https://dawah-portal-73y.pages.dev"
};

export function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

export function fmtDur(sec) {
  if (!sec && sec !== 0) return "";
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}

export function fmtHours(totalSec) {
  const h = totalSec / 3600;
  if (h >= 10) return Math.round(h).toLocaleString("en-US");
  return (Math.round(h * 10) / 10).toLocaleString("en-US");
}

const dateFmt = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
});

export function parseDate(v) {
  if (!v) return null;
  const s = String(v).trim().replace(" ", "T").replace(/ UTC$/, "Z").replace(/([+-]\d{2})$/, "$1:00");
  const d = new Date(s);
  return isNaN(d) ? null : d;
}
export function fmtDate(v) {
  const d = parseDate(v);
  return d ? dateFmt.format(d) : "";
}
export function fmtViews(n) {
  if (!n && n !== 0) return "";
  if (n >= 1000000) return (Math.round(n / 100000) / 10).toLocaleString("en-US") + " مليون مشاهدة";
  if (n >= 1000) return (Math.round(n / 100) / 10).toLocaleString("en-US") + " ألف مشاهدة";
  return n.toLocaleString("en-US") + " مشاهدة";
}

/* ---------- icons ---------- */
export const ICON = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z"/><path d="M9.5 20.5v-6h5v6"/></svg>',
  channel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M10.2 8.6 15.5 12l-5.3 3.4z"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 8 4.5-8 4.5-8-4.5z"/><path d="m4 12 8 4.5 8-4.5"/><path d="m4 16.5 8 4.5 8-4.5"/></svg>',
  video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="M10.5 9.5 15 12l-4.5 2.5z"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.9"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 14.5a1.6 1.6 0 0 0 .3 1.8l.1.1a1.7 1.7 0 1 1-2.4 2.4l-.1-.1a1.6 1.6 0 0 0-2.7 1.1v.3a1.7 1.7 0 1 1-3.4 0v-.2a1.6 1.6 0 0 0-2.7-1.2l-.1.1a1.7 1.7 0 1 1-2.4-2.4l.1-.1a1.6 1.6 0 0 0-1.1-2.7h-.3a1.7 1.7 0 1 1 0-3.4h.2a1.6 1.6 0 0 0 1.2-2.7l-.1-.1A1.7 1.7 0 1 1 8.6 4.9l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5v-.3a1.7 1.7 0 1 1 3.4 0v.2a1.6 1.6 0 0 0 2.7 1.2l.1-.1a1.7 1.7 0 1 1 2.4 2.4l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1h.3a1.7 1.7 0 1 1 0 3.4h-.2a1.6 1.6 0 0 0-1.5 1z"/></svg>',
  sun: '<svg class="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/></svg>',
  moon: '<svg class="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg>',
  note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h12v17l-6-3.6-6 3.6z"/></svg>',
  external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M20 4 10.5 13.5"/><path d="M18.5 14.5V19a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19V7.5A1.5 1.5 0 0 1 5.5 6H10"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m14 6-6 6 6 6"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 6.5A2.5 2.5 0 0 0 12.5 4h-6A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 6.5 15"/></svg>',
  sparkle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5 13.6 9 19 10.5 13.6 12 12 17.5 10.4 12 5 10.5 10.4 9z"/><path d="M18.5 16.5 19 18.2l1.7.5-1.7.5-.5 1.7-.5-1.7-1.7-.5 1.7-.5z"/></svg>',
  target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="m8.2 10.8 7.6-4M8.2 13.2l7.6 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 4h11a1 1 0 0 1 1 1v15l-6.5-4-6.5 4V5a1 1 0 0 1 1-1z"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20s-7-4.3-7-9.3A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7 3.1c0 5-7 9.3-7 9.3z"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="m8 11 4 4 4-4"/><path d="M5 19h14"/></svg>',
  scissors: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="6.5" cy="17.5" r="2.5"/><path d="M8.6 8.2 19 18M8.6 15.8 19 6"/></svg>',
  headphones: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><path d="M4 14h2.2a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5.6A1.6 1.6 0 0 1 4 18.4z"/><path d="M20 14h-2.2a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h.6a1.6 1.6 0 0 0 1.6-1.6z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="5" width="3.6" height="14" rx="1.2"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.2"/></svg>',
  back10: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6.5 9 11 13"/><path d="M6.5 9h6.2a5.3 5.3 0 1 1 0 10.6H9"/></svg>',
  fwd10: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m13 5 4.5 4-4.5 4"/><path d="M17.5 9h-6.2a5.3 5.3 0 1 0 0 10.6H15"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>'
};

export const MARK = `<svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
  <path d="M8 42V22C8 13.2 15.2 6 24 6s16 7.2 16 16v20" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
  <path d="M14 42V22.5C14 17 18.5 12.5 24 12.5S34 17 34 22.5V42" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity=".55"/>
  <path d="M24 17.5c3 2.6 4.6 5.6 4.6 8.8 0 3.4-2 6.2-4.6 7.9-2.6-1.7-4.6-4.5-4.6-7.9 0-3.2 1.6-6.2 4.6-8.8z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M24 40.5v-3.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
</svg>`;

/* ---------- navigation ---------- */
export const NAV = [
  { key: "home", href: "/", label: "الرئيسية", short: "الرئيسية", icon: "home" },
  { key: "playlists", href: "/playlists/", label: "قوائم التشغيل", short: "القوائم", icon: "layers" },
  { key: "channels", href: "/channels/", label: "القنوات", short: "القنوات", icon: "channel" },
  { key: "videos", href: "/videos/", label: "فيديوهات", short: "فيديوهات", icon: "video" },
  { key: "search", href: "/search/", label: "البحث", short: "البحث", icon: "search" }
];

/* videos whose YouTube thumbnail must never be shown (replaced by a text card) */
let HIDDEN_THUMBS = new Set();
export function setHiddenThumbs(list) { HIDDEN_THUMBS = new Set(list || []); }
export function isHiddenThumb(id) { return HIDDEN_THUMBS.has(id); }

export function thumb(v) {
  if (HIDDEN_THUMBS.has(v.id)) return null;
  return { id: v.id, dur: v.duration ? fmtDur(v.duration) : "" };
}
function coverHtml(v, extra = "", eager = false) {
  const t = thumb(v);
  const dur = v.duration ? `<span class="dur">${esc(fmtDur(v.duration))}</span>` : "";
  const play = `<span class="play">${ICON.play}</span>`;
  if (!t) return `<span class="cover">${play}${dur}${extra}</span>`;
  return `<span class="cover has-thumb"><img class="thumb-img" data-vid="${esc(v.id)}" src="https://i.ytimg.com/vi/${esc(v.id)}/hqdefault.jpg" alt="" loading="${eager ? "eager" : "lazy"}"${eager ? ' fetchpriority="high"' : ""} decoding="async" onerror="DP.thumbFail(this)">${play}${dur}${extra}</span>`;
}

function railNav(active) {
  const items = NAV.map((n) => `<a href="${n.href}"${n.key === active ? ' aria-current="page"' : ""} aria-label="${esc(n.label)}">${ICON[n.icon]}<span class="label">${esc(n.label)}</span></a>`).join("");
  return `<nav class="rail" aria-label="التنقل الرئيسي">
  <a class="rail-logo" href="/" aria-label="بوابة الدعوة — الرئيسية">${MARK}</a>
  ${items}
  <div class="rail-bottom">
    <button type="button" data-theme-toggle aria-label="تبديل الوضع">${ICON.sun}${ICON.moon}</button>
    <button type="button" data-open-settings aria-label="الإعدادات">${ICON.settings}<span class="label">الإعدادات</span></button>
  </div>
</nav>`;
}

function tabNav(active) {
  const TAB_KEYS = ["home", "playlists", "channels", "videos", "search"];
  const items = NAV.filter((n) => TAB_KEYS.indexOf(n.key) !== -1)
    .map((n) => `<a href="${n.href}"${n.key === active ? ' aria-current="page"' : ""} aria-label="${esc(n.label)}">${ICON[n.icon]}<span>${esc(n.short || n.label)}</span></a>`)
    .join("");
  return `<nav class="tabbar" aria-label="التنقل">${items}</nav>`;
}

export function page({ title, description, path: p = "/", active = "", body = "", head = "", scripts = "" }) {
  const fullTitle = title ? `${title} — ${SITE.name}` : `${SITE.name} — ${SITE.tagline}`;
  return `<!doctype html>
<html lang="ar" dir="rtl" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description || SITE.description)}">
<meta name="theme-color" content="#07110f">
<link rel="canonical" href="${SITE.origin}${p}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description || SITE.description)}">
<meta property="og:url" content="${SITE.origin}${p}">
<link rel="icon" href="/assets/mark.svg" type="image/svg+xml">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="بوابة الدعوة">
<link rel="apple-touch-icon" href="/assets/icon-192.png">
<link rel="preload" href="/assets/fonts/files/amiri-700-arabic.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/files/noto-naskh-arabic-400-arabic.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/styles.css">
<script>window.DP=window.DP||{};(function(){var S=["mqdefault","maxresdefault"];DP.thumbFail=function(img){var id=img.getAttribute("data-vid");var n=+(img.getAttribute("data-step")||0);n++;if(id&&n<=S.length){img.setAttribute("data-step",n);img.src="https://i.ytimg.com/vi/"+id+"/"+S[n-1]+".jpg";return;}var cov=img.parentNode;if(cov&&cov.classList){cov.classList.remove("has-thumb");cov.classList.add("no-thumb");}if(img.parentNode)img.parentNode.removeChild(img);};})();</script>
<script>try{var t=localStorage.getItem("dp.theme");if(t){t=t.replace(/"/g,"");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t);}}catch(e){}</script>
${head}
</head>
<body>
<a class="skip" href="#main">تخطَّ إلى المحتوى</a>
<div class="shell">
  <header class="topbar">
    <a class="brand" href="/" aria-label="${esc(SITE.name)}">
      <span class="brand-mark">${MARK}</span>
      <span class="brand-text"><span class="brand-name">${esc(SITE.name)}</span><span class="brand-tag">${esc(SITE.tagline)}</span></span>
    </a>
    <span class="topbar-spacer"></span>
    <a class="icon-btn" href="/saved/" aria-label="المحفوظات">${ICON.bookmark}</a>
    <a class="icon-btn" href="/search/" aria-label="البحث">${ICON.search}</a>
    <button class="icon-btn" type="button" data-theme-toggle aria-label="تبديل الوضع">${ICON.sun}${ICON.moon}</button>
    <button class="icon-btn" type="button" data-open-settings aria-label="الإعدادات">${ICON.settings}</button>
  </header>
  ${railNav(active)}
  <main class="main" id="main">
${body}
    ${footer()}
  </main>
</div>
${tabNav(active)}
${settingsDialog()}
<script src="/assets/app.js" defer></script>
${scripts}
</body>
</html>`;
}

export function footer() {
  return `    <footer class="footer">
      <span>${esc(SITE.name)} — ${esc(SITE.tagline)}</span>
      <nav aria-label="روابط التذييل">
        <a href="/about/">عن المنصة</a>
        <a href="/channels/">القنوات</a>
        <a href="/playlists/">قوائم التشغيل</a>
        <a href="/videos/">الفيديوهات</a>
        <a href="/search/">البحث</a>
        <a href="/saved/">المحفوظات</a>
      </nav>
      <span class="spacer"></span>
      <span>المحتوى مضمَّن من يوتيوب وحقوقه لأصحابه</span>
    </footer>`;
}

export function settingsDialog() {
  return `<dialog class="sheet" id="settings" aria-labelledby="settings-title">
  <div class="sheet-head">
    <h2 id="settings-title">الإعدادات</h2>
    <button class="icon-btn" type="button" data-close-settings aria-label="إغلاق">${ICON.close}</button>
  </div>
  <div class="sheet-body">
    <div class="setting">
      <span class="s-label"><b>المظهر</b><span>الوضع الداكن هو الأصل، والفاتح للقراءة نهارًا</span></span>
      <span class="s-end seg">
        <button type="button" data-theme-choice="dark" aria-pressed="true">داكن</button>
        <button type="button" data-theme-choice="light" aria-pressed="false">فاتح</button>
      </span>
    </div>
    <div class="setting">
      <span class="s-label"><b>البيانات على هذا الجهاز</b><span id="storage-info">—</span></span>
    </div>
    <div class="setting">
      <span class="s-label"><b>مسح البيانات</b><span>يمسح المواضع المحفوظة والمكتملة والسجل والملاحظات</span></span>
      <span class="s-end"><button type="button" class="btn danger" data-clear-data>مسح كل البيانات المحفوظة</button></span>
    </div>
    <p class="small muted">لا يوجد تسجيل دخول، ولا نرسل بياناتك لأي مكان. كل شيء يُحفظ في متصفحك أنت.</p>
  </div>
</dialog>`;
}

/* ---------- components ---------- */
export function alt(original, arabic) {
  if (!original || original === arabic) return "";
  return `<span class="alt">${esc(original)}</span>`;
}

export function coverArt() {
  return `<span class="play">${ICON.play}</span>`;
}

export function videoCard(v, opts = {}) {
  const eager = !!opts.eager;
  const meta = [
    v.channel ? esc(v.channelAr || v.channel) : "",
    v.duration ? fmtDur(v.duration) : "",
    v.publishedAt ? fmtDate(v.publishedAt) : ""
  ].filter(Boolean);
  return `<a class="card vcard reveal${thumb(v) ? "" : " vcard--text"}" href="/video/${v.id}/${opts.from ? "?pl=" + encodeURIComponent(opts.from) : ""}" data-video-id="${v.id}">
  ${coverHtml(v, `<button class="mark-btn" type="button" data-mark="video:${v.id}" data-mark-field="b" data-mark-title="${esc(v.titleAr || v.title)}" data-mark-channel="${esc(v.channelAr || v.channel)}" aria-pressed="false" aria-label="حفظ">${ICON.bookmark}</button>`, eager)}

  <span class="v-body">
    <span class="v-title">${esc(v.title)}</span>
    ${alt(v.titleAr, v.title)}
    <span class="v-meta">${meta.map((m, i) => (i ? '<span class="sep"></span>' : "") + m).join("")}</span>
  </span>
</a>`;
}

export function playlistCard(p, opts = {}) {
  const eager = !!(opts && opts.eager);
  const kindLabel = p.kind === "channel" ? "من القناة" : "مختارة";
  const rawFirst = p.videos && p.videos[0];
  const firstId = typeof rawFirst === "string" ? rawFirst : (rawFirst && rawFirst.id) || "";
  const cover = firstId && !HIDDEN_THUMBS.has(firstId)
    ? `<span class="cover has-thumb p-cover"><img class="thumb-img" data-vid="${esc(firstId)}" src="https://i.ytimg.com/vi/${esc(firstId)}/hqdefault.jpg" alt="" loading="${eager ? "eager" : "lazy"}"${eager ? ' fetchpriority="high"' : ""} decoding="async" onerror="DP.thumbFail(this)"><span class="play">${ICON.play}</span></span>`
    : `<span class="cover p-cover">${ICON.play}<span class="dur">${p.videos.length} فيديو</span></span>`;
  return `<a class="card pcard reveal" href="/playlist/${p.id}/">
  ${cover}
  <span class="p-top"><span class="p-kind">${kindLabel}</span><span>${esc(p.channelAr || p.channel.name)}</span>
    <button class="mark-btn inline" type="button" data-mark="playlist:${p.id}" data-mark-field="b" data-mark-title="${esc(p.titleAr || p.title)}" data-mark-channel="${esc(p.channelAr || p.channel.name)}" aria-pressed="false" aria-label="حفظ">${ICON.bookmark}</button>
  </span>
  <h3>${esc(p.titleAr || p.title)}</h3>
  ${alt(p.title, p.titleAr || p.title)}
  ${p.description ? `<span class="p-desc">${esc(p.description.split("\n")[0])}</span>` : ""}
  <span class="p-foot">
    <span class="chip solid">${ICON.video}${p.videos.length} فيديو</span>
    ${p.totalDuration ? `<span class="chip">${ICON.clock}${esc(fmtDur(p.totalDuration))}</span>` : ""}
  </span>
</a>`;
}

export function videoRow(v, i, fromId) {
  const sub = [v.channelAr || v.channel, v.publishedAt ? fmtDate(v.publishedAt) : ""].filter(Boolean).join(" · ");
  const t = thumb(v);
  return `<a class="row reveal" href="/video/${v.id}/${fromId ? "?pl=" + encodeURIComponent(fromId) : ""}" data-video-id="${v.id}">
  <span class="idx">${String(i + 1).padStart(2, "0")}</span>
  ${t ? `<span class="r-thumb"><img class="thumb-img" data-vid="${esc(v.id)}" src="https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg" alt="" loading="lazy" decoding="async" onerror="DP.thumbFail(this)"></span>` : ""}
  <span class="r-main"><span class="r-title">${esc(v.title)}</span>${alt(v.titleAr, v.title)}<span class="r-sub">${esc(sub)}</span></span>
  <span class="r-end">${esc(fmtDur(v.duration))}</span>
</a>`;
}

export function sectionHead(title, more, moreHref) {
  return `<div class="section-head"><h2 class="section-title">${esc(title)}</h2>${more ? `<a class="more" href="${moreHref}">${esc(more)}${ICON.chevron}</a>` : ""}</div>`;
}

export function copyAssets(root, distDir) {
  const dist = distDir || path.join(root, "dist");
  fs.mkdirSync(path.join(dist, "assets"), { recursive: true });
  const fonts = fs.readFileSync(path.join(root, "fonts/fonts.css"), "utf8").replace(/files\//g, "fonts/files/");
  const css = fs.readFileSync(path.join(root, "src/styles.css"), "utf8").replace(/@import url\("\.\.\/assets\/fonts\/fonts\.css"\);/, fonts);
  fs.writeFileSync(path.join(dist, "assets/styles.css"), css);
  const buildId = Date.now().toString(36);
  fs.writeFileSync(path.join(dist, "assets/app.js"),
    fs.readFileSync(path.join(root, "src/app.js"), "utf8").replace(/__DP_BUILD__/g, buildId));
  fs.copyFileSync(path.join(root, "src/video.js"), path.join(dist, "assets/video.js"));
  fs.mkdirSync(path.join(dist, "assets/fonts/files"), { recursive: true });
  for (const f of fs.readdirSync(path.join(root, "fonts/files"))) {
    fs.copyFileSync(path.join(root, "fonts/files", f), path.join(dist, "assets/fonts/files", f));
  }
  fs.writeFileSync(path.join(dist, "assets/mark.svg"), MARK.replace(/currentColor/g, "#12a09b"));
  for (const f of ["icon-192.png", "icon-512.png"]) {
    fs.copyFileSync(path.join(root, "src/assets", f), path.join(dist, "assets", f));
  }
}
