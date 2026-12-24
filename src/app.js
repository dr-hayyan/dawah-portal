/* بوابة الدعوة — shared client script
   localStorage only. No accounts, no cookies, no network beyond the search index
   (fetched lazily, only when the visitor searches). */
(function () {
  "use strict";

  var K = {
    theme: "dp.theme",
    progress: "dp.progress",
    watched: "dp.watched",
    notes: "dp.notes",
    history: "dp.history",
    last: "dp.lastSection",
    marks: "dp.marks"
  };

  var DP = (window.DP = window.DP || {});

  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- storage ---------- */
  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }
  DP.store = {
    keys: K,
    read: read,
    write: write,
    progress: function () { return read(K.progress, {}); },
    setProgress: function (id, seconds, duration) {
      var p = read(K.progress, {});
      p[id] = { t: Math.round(seconds), d: duration ? Math.round(duration) : 0, at: Date.now() };
      write(K.progress, p);
    },
    watched: function () { return read(K.watched, {}); },
    setWatched: function (id, on) {
      var w = read(K.watched, {});
      if (on) w[id] = Date.now(); else delete w[id];
      write(K.watched, w);
    },
    notes: function () { return read(K.notes, {}); },
    setNotes: function (id, list) {
      var n = read(K.notes, {});
      if (list && list.length) n[id] = list; else delete n[id];
      write(K.notes, n);
    },
    history: function () { return read(K.history, []); },
    pushHistory: function (entry) {
      var h = read(K.history, []).filter(function (x) { return x.id !== entry.id; });
      h.unshift(entry);
      write(K.history, h.slice(0, 40));
    },
    clearAll: function () {
      [K.progress, K.watched, K.notes, K.history, K.last].forEach(function (key) {
        try { localStorage.removeItem(key); } catch (e) {}
      });
    }
  };

  /* ---------- bookmarks & favourites (localStorage) ----------
     dp.marks = { "video:<id>": {k:"video", id, t:"العنوان", c:"القناة", b:1|0, f:1|0, at:ts}, ... } */
  DP.marks = function () { return read(K.marks, {}); };
  DP.toggleMark = function (kind, id, info, field) {
    var m = read(K.marks, {});
    var key = kind + ":" + id;
    var rec = m[key] || { k: kind, id: id, t: (info && info.t) || "", c: (info && info.c) || "", at: Date.now() };
    rec[field] = rec[field] ? 0 : 1;
    rec.at = Date.now();
    if (!rec.b && !rec.f) delete m[key]; else m[key] = rec;
    write(K.marks, m);
    paintMarks();
    return !!rec[field];
  };
  function paintMarks() {
    var m = DP.marks();
    document.querySelectorAll("[data-mark]").forEach(function (btn) {
      var key = btn.getAttribute("data-mark");
      var field = btn.getAttribute("data-mark-field") || "b";
      var on = m[key] && m[key][field];
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.setAttribute("aria-label", on ? "إزالة" : (field === "f" ? "إضافة إلى المفضلة" : "حفظ"));
    });
  }
  DP.paintMarks = paintMarks;

  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-mark]");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    var key = btn.getAttribute("data-mark");
    var parts = key.split(":");
    var on = DP.toggleMark(parts[0], parts.slice(1).join(":"), {
      t: btn.getAttribute("data-mark-title") || "",
      c: btn.getAttribute("data-mark-channel") || ""
    }, btn.getAttribute("data-mark-field") || "b");
    DP.toast(on ? (btn.getAttribute("data-mark-field") === "f" ? "أُضيف إلى المفضلة" : "تم الحفظ") : "أُزيل");
  });

  /* ---------- toast ---------- */
  var toastEl;
  DP.toast = function (msg) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "toast";
      toastEl.setAttribute("role", "status");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(function () { toastEl.classList.remove("show"); }, 2400);
  };

  /* ---------- theme ---------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    document.querySelectorAll("[data-theme-toggle]").forEach(function (btn) {
      var dark = theme === "dark";
      btn.setAttribute("aria-label", dark ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن");
      btn.setAttribute("title", dark ? "الوضع الفاتح" : "الوضع الداكن");
      var sun = btn.querySelector(".i-sun");
      var moon = btn.querySelector(".i-moon");
      if (sun && moon) {
        sun.style.display = dark ? "" : "none";
        moon.style.display = dark ? "none" : "";
      }
    });
    document.querySelectorAll("[data-theme-choice]").forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-theme-choice") === theme ? "true" : "false");
    });
  }
  DP.theme = function (theme) {
    try { localStorage.setItem(K.theme, theme); } catch (e) {}
    applyTheme(theme);
  };
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-theme-toggle]");
    if (t) {
      DP.theme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
      return;
    }
    var c = e.target.closest("[data-theme-choice]");
    if (c) DP.theme(c.getAttribute("data-theme-choice"));
  });
  applyTheme(document.documentElement.getAttribute("data-theme") || "dark");

  /* ---------- settings dialog ---------- */
  var dialog = document.getElementById("settings");
  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-open-settings]") && dialog) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
      renderStorageInfo();
    }
    if (e.target.closest("[data-close-settings]") && dialog) dialog.close();
    var clear = e.target.closest("[data-clear-data]");
    if (clear) {
      if (clear.dataset.confirmed !== "1") {
        clear.dataset.confirmed = "1";
        clear.textContent = "اضغط مرة أخرى للتأكيد";
        setTimeout(function () {
          clear.dataset.confirmed = "0";
          clear.textContent = "مسح كل البيانات المحفوظة";
        }, 4000);
        return;
      }
      DP.store.clearAll();
      DP.toast("تم مسح كل البيانات المحفوظة على هذا الجهاز");
      renderStorageInfo();
      clear.dataset.confirmed = "0";
      clear.textContent = "مسح كل البيانات المحفوظة";
      document.dispatchEvent(new CustomEvent("dp:cleared"));
    }
  });
  if (dialog) {
    dialog.addEventListener("click", function (e) {
      if (e.target === dialog) dialog.close();
    });
  }
  function renderStorageInfo() {
    var el = document.getElementById("storage-info");
    if (!el) return;
    var p = DP.store.progress(), w = DP.store.watched(), n = DP.store.notes(), h = DP.store.history();
    var notesCount = Object.keys(n).reduce(function (a, k) { return a + n[k].length; }, 0);
    el.textContent =
      Object.keys(p).length + " فيديو محفوظ الموضع · " +
      Object.keys(w).length + " مكتمل · " +
      notesCount + " ملاحظة · " +
      h.length + " في السجل";
  }

  /* ---------- search ---------- */
  var indexPromise = null;
  var AR = /[\u064B-\u0652\u0670\u0640]/g;
  function norm(s) {
    return (s || "")
      .replace(AR, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/ة/g, "ه")
      .toLowerCase();
  }
  function loadIndex() {
    if (!indexPromise) {
      indexPromise = fetch("/data/search-index.json", { cache: "force-cache" })
        .then(function (r) { return r.ok ? r.json() : { videos: [], playlists: [], channels: [] }; })
        .catch(function () { return { videos: [], playlists: [], channels: [] }; });
    }
    return indexPromise;
  }
  DP.loadIndex = loadIndex;
  DP.norm = norm;

  function score(hay, needle) {
    var i = hay.indexOf(needle);
    if (i === -1) return 0;
    return i === 0 ? 3 : i < 12 ? 2 : 1;
  }
  DP.search = function (idx, q, limit) {
    var needle = norm(q).trim();
    if (needle.length < 2) return [];
    var out = [];
    idx.channels.forEach(function (c) {
      var s = score(norm(c.name + " " + (c.o || "") + " " + (c.handle || "")), needle);
      if (s) out.push({ type: "channel", s: s + 2, item: c });
    });
    idx.playlists.forEach(function (p) {
      var s = score(norm(p.t + " " + (p.o || "")), needle) * 2 + score(norm(p.c || ""), needle);
      if (s) out.push({ type: "playlist", s: s + 1, item: p });
    });
    idx.videos.forEach(function (v) {
      var s = score(norm(v.t + " " + (v.o || "")), needle) * 2 + score(norm(v.c || ""), needle) + score(norm(v.p || ""), needle);
      if (s) out.push({ type: "video", s: s, item: v });
    });
    out.sort(function (a, b) { return b.s - a.s; });
    return limit ? out.slice(0, limit) : out;
  };

  /* ---------- transcript search (chunked, loaded on demand) ---------- */
  var tManifest = null;
  function loadManifest() {
    if (!tManifest) {
      tManifest = fetch("/data/t-index/manifest.json", { cache: "force-cache" })
        .then(function (r) { return r.ok ? r.json() : { chunks: [], videos: 0 }; })
        .catch(function () { return { chunks: [], videos: 0 }; });
    }
    return tManifest;
  }
  DP.transcriptCoverage = function () { return loadManifest().then(function (m) { return m.videos || 0; }); };

  DP.searchTranscripts = function (q, opts) {
    opts = opts || {};
    var needle = norm(q).trim();
    var onHit = opts.onHit || function () {};
    var onDone = opts.onDone || function () {};
    if (needle.length < 3) { onDone(0, 0); return Promise.resolve(); }
    return loadManifest().then(function (m) {
      var chunks = (m.chunks || []).slice();
      if (!chunks.length) { onDone(0, 0); return; }
      var total = chunks.length, done = 0, hits = 0;
      var queue = chunks.slice();
      function next() {
        var c = queue.shift();
        if (!c) return;
        fetch("/data/t-index/" + c.f, { cache: "force-cache" })
          .then(function (r) { return r.ok ? r.json() : []; })
          .then(function (videos) {
            videos.forEach(function (v) {
              var found = null;
              for (var i = 0; i < v.s.length; i++) {
                var seg = v.s[i];
                var idx = norm(seg[1]).indexOf(needle);
                if (idx > -1) { found = { t: seg[0], text: seg[1], idx: idx }; break; }
              }
              if (found) {
                hits++;
                onHit({ id: v.i, title: v.t, titleAr: v.ta, channel: v.c, duration: v.d, hit: found });
              }
            });
          })
          .catch(function () {})
          .then(function () {
            done++;
            onDone(hits, done, total);
            next();
          });
      }
      for (var k = 0; k < Math.min(4, total); k++) next();
    });
  };

  var ICONS = {
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5l5 2.5-5 2.5z"/></svg>',
    playlist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h11M4 12h11M4 17h7"/><path d="M17.5 12.5l4 2.5-4 2.5z"/></svg>',
    channel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M10 8.5l6 3.5-6 3.5z"/></svg>'
  };
  var LABEL = { video: "فيديو", playlist: "قائمة تشغيل", channel: "قناة" };

  /* thumbnail markup for client-rendered cards (matches the built pages) */
  var PLAY_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>';
  DP.thumbHtml = function (id, dur, hidden) {
    var d = dur ? '<span class="dur">' + escHtml(dur) + "</span>" : "";
    if (hidden || !id) return '<span class="cover">' + '<span class="play">' + PLAY_ICON + "</span>" + d + "</span>";
    return '<span class="cover has-thumb"><img class="thumb-img" data-vid="' + escHtml(id) + '" src="https://i.ytimg.com/vi/' + escHtml(id) +
      '/hqdefault.jpg" alt="" loading="lazy" decoding="async" onerror="DP.thumbFail(this)"><span class="play">' + PLAY_ICON + "</span>" + d + "</span>";
  };
  function hrefFor(r) {
    if (r.type === "video") return "/video/" + r.item.i + "/";
    if (r.type === "playlist") return "/playlist/" + r.item.i + "/";
    return "/channel/" + r.item.i + "/";
  }

  document.querySelectorAll("[data-search-box]").forEach(function (box) {
    var input = box.querySelector("input");
    var results = box.querySelector(".results");
    var home = box.dataset.searchBox === "home";
    var timer;

    function close() { results.classList.remove("open"); results.innerHTML = ""; }

    function run() {
      var q = input.value;
      if (norm(q).trim().length < 2) { close(); return; }
      loadIndex().then(function (idx) {
        var found = DP.search(idx, q, home ? 8 : 40);
        if (!found.length) {
          results.innerHTML = '<div class="empty">لا نتائج مطابقة. جرّب كلمة أخرى.</div>';
          results.classList.add("open");
          return;
        }
        results.innerHTML = found.map(function (r) {
          var title = r.type === "channel" ? r.item.name : r.item.t;
          var meta = r.type === "video" ? (r.item.c || "") + " · " + LABEL.video
            : r.type === "playlist" ? (r.item.c || "") + " · " + r.item.n + " فيديو"
            : (r.item.handle || "") + " · " + LABEL.channel;
          return '<a href="' + hrefFor(r) + '">' +
            '<span class="r-ico">' + ICONS[r.type] + "</span>" +
            '<span><span class="r-title">' + title + "</span>" +
            (r.item.o && r.item.o !== title ? '<span class="alt">' + r.item.o + "</span>" : "") +
            '<span class="r-meta">' + meta + "</span></span>" +
            '<span class="r-meta">' + LABEL[r.type] + "</span></a>";
        }).join("");
        results.classList.add("open");
      });
    }

    input.addEventListener("focus", function () { if (input.value.trim().length > 1) run(); });
    input.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(run, 120);
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { close(); input.blur(); }
      if (e.key === "Enter") {
        var first = results.querySelector("a");
        if (first) { window.location.href = first.getAttribute("href"); }
        else if (input.value.trim()) { window.location.href = "/search/?q=" + encodeURIComponent(input.value.trim()); }
      }
      if (e.key === "ArrowDown") {
        var firstLink = results.querySelector("a");
        if (firstLink) { e.preventDefault(); firstLink.focus(); }
      }
    });
    document.addEventListener("click", function (e) {
      if (!box.contains(e.target)) close();
    });
  });

  /* ---------- search page ---------- */
  var searchPage = document.getElementById("search-page");
  if (searchPage) {
    var params = new URLSearchParams(window.location.search);
    var q0 = params.get("q") || "";
    var input = document.getElementById("q");
    var out = document.getElementById("search-results");
    var count = document.getElementById("search-count");
    var filter = "all";
    if (input && q0) input.value = q0;

    function render() {
      var q = input.value;
      loadIndex().then(function (idx) {
        var found = DP.search(idx, q, 200);
        if (filter !== "all") found = found.filter(function (r) { return r.type === filter; });
        if (norm(q).trim().length < 2) {
          count.textContent = "اكتب كلمتين على الأقل للبحث في العناوين وأسماء القنوات والقوائم.";
          out.innerHTML = "";
          return;
        }
        count.textContent = found.length ? found.length + " نتيجة" : "لا نتائج مطابقة.";
        out.innerHTML = found.map(function (r) {
          var title = r.type === "channel" ? r.item.name : r.item.t;
          var sub = r.type === "video" ? (r.item.c || "") + " · " + (r.item.p || "")
            : r.type === "playlist" ? (r.item.c || "") + " · " + r.item.n + " فيديو"
            : (r.item.handle || "");
          var lead = (r.type === "video" && !r.item.h)
            ? '<span class="r-thumb"><img class="thumb-img" data-vid="' + escHtml(r.item.i) + '" src="https://i.ytimg.com/vi/' + escHtml(r.item.i) + '/mqdefault.jpg" alt="" loading="lazy" decoding="async" onerror="DP.thumbFail(this)"></span>'
            : '<span class="idx">' + ICONS[r.type] + "</span>";
          return '<a class="row" href="' + hrefFor(r) + '">' + lead +
            '<span class="r-main"><span class="r-title">' + title + "</span>" +
            (r.item.o && r.item.o !== title ? '<span class="alt">' + r.item.o + "</span>" : "") +
            '<span class="r-sub">' + sub + "</span></span>" +
            '<span class="r-end">' + LABEL[r.type] + "</span></a>";
        }).join("");
      });
    }
    var tOut = document.getElementById("transcript-results");
    var tCount = document.getElementById("transcript-count");
    var tTimer;
    function renderTranscripts() {
      if (!tOut) return;
      var q = input.value;
      if (norm(q).trim().length < 3) { tOut.innerHTML = ""; if (tCount) tCount.textContent = ""; return; }
      tOut.innerHTML = "";
      if (tCount) tCount.textContent = "جارٍ البحث داخل التفريغات…";
      DP.transcriptCoverage().then(function (n) {
        if (!n && tCount) tCount.textContent = "لا توجد تفريغات مضافة بعد؛ البحث داخل الكلام سيعمل بمجرد إضافة التفريغات.";
      });
      var shown = 0;
      DP.searchTranscripts(q, {
        onHit: function (h) {
          if (shown >= 12) return;
          shown++;
          var title = h.titleAr || h.title;
          var seg = h.hit.text;
          var start = Math.max(0, h.hit.idx - 30);
          var snippet = (start > 0 ? "…" : "") + seg.slice(start, start + 110) + (seg.length > start + 110 ? "…" : "");
          var row = document.createElement("a");
          row.className = "row t-hit";
          row.href = "/video/" + h.id + "/?t=" + h.hit.t;
          row.innerHTML = '<span class="idx">' + DP.fmt(h.hit.t) + "</span>" +
            '<span class="r-main"><span class="r-title">' + escHtml(title) + "</span>" +
            '<span class="r-sub">' + escHtml(snippet) + "</span></span>" +
            '<span class="r-end">' + escHtml(h.channel || "") + "</span>";
          tOut.appendChild(row);
        },
        onDone: function (hits, done, total) {
          if (!tCount) return;
          if (done === total) {
            tCount.textContent = hits ? hits + " فيديو فيه الكلمة داخل كلامه" : "لا نتائج داخل التفريغات.";
          } else {
            tCount.textContent = "جارٍ البحث داخل التفريغات… (" + done + "/" + total + ")";
          }
        }
      });
    }
    function escHtml(s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    }
    if (input) {
      input.addEventListener("input", function () {
        render();
        clearTimeout(tTimer);
        tTimer = setTimeout(renderTranscripts, 350);
      });
      render();
      if (input.value) setTimeout(renderTranscripts, 200);
    }
    document.querySelectorAll("[data-filter]").forEach(function (b) {
      b.addEventListener("click", function () {
        filter = b.getAttribute("data-filter");
        document.querySelectorAll("[data-filter]").forEach(function (x) {
          x.setAttribute("aria-pressed", x === b ? "true" : "false");
        });
        render();
      });
    });
  }

  /* ---------- continue watching (home) ---------- */
  var cont = document.getElementById("continue-list");
  if (cont) {
    var hist = DP.store.history();
    var prog = DP.store.progress();
    var items = hist.filter(function (h) { return prog[h.id] || true; }).slice(0, 4);
    if (!items.length) {
      var sec = document.getElementById("continue-section");
      if (sec) sec.hidden = true;
    } else {
      cont.innerHTML = items.map(function (h) {
        var p = prog[h.id];
        var pct = p && p.d && p.t ? Math.min(100, Math.round((p.t / p.d) * 100)) : 0;
        var label = p && p.t ? "توقفت عند " + fmt(p.t) : "لم تبدأ بعد";
        return '<a class="card vcard reveal" href="/video/' + h.id + '/">' +
          DP.thumbHtml(h.id, "", false).replace("</span>", (pct ? '<div class="progress-line"><i style="width:' + pct + '%"></i></div>' : "") + "</span>") +
          '<div class="v-body"><span class="v-title">' + (h.t || "") + "</span>" +
          '<span class="v-meta">' + (h.c || "") + '<span class="sep"></span>' + label + "</span></div></a>";
      }).join("");
      observe();
    }
  }
  function fmt(s) {
    s = Math.max(0, Math.round(s));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(sec).padStart(2, "0");
  }
  DP.fmt = fmt;

  /* ---------- saved page ---------- */
  var savedRoot = document.getElementById("saved-page");
  if (savedRoot) {
    var m = DP.marks();
    var all = Object.keys(m).map(function (k) { return m[k]; });
    var marks = all.filter(function (x) { return x.b; }).sort(function (a, b) { return b.at - a.at; });
    var favs = all.filter(function (x) { return x.f; }).sort(function (a, b) { return b.at - a.at; });
    var KIND = { video: "فيديو", playlist: "قائمة", channel: "قناة" };
    var ICONS2 = {
      video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5l5 2.5-5 2.5z"/></svg>',
      playlist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h11M4 12h11M4 17h7"/><path d="M17.5 12.5l4 2.5-4 2.5z"/></svg>',
      channel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M10 8.5l6 3.5-6 3.5z"/></svg>'
    };
    function href(x) {
      return x.k === "video" ? "/video/" + x.id + "/" : x.k === "playlist" ? "/playlist/" + x.id + "/" : "/channel/" + x.id + "/";
    }
    function list(items) {
      if (!items.length) return '<p class="empty-note">لا شيء بعد. اضغط أيقونة الحفظ أو القلب في أي فيديو أو قائمة.</p>';
      return items.map(function (x) {
        var lead = x.k === "video"
          ? '<span class="r-thumb"><img class="thumb-img" data-vid="' + escHtml(x.id) + '" src="https://i.ytimg.com/vi/' + escHtml(x.id) + '/mqdefault.jpg" alt="" loading="lazy" decoding="async" onerror="DP.thumbFail(this)"></span>'
          : '<span class="idx">' + (ICONS2[x.k] || "") + "</span>";
        return '<a class="row" href="' + href(x) + '">' + lead +
          '<span class="r-main"><span class="r-title">' + esc(x.t || x.id) + '</span><span class="r-sub">' + KIND[x.k] + (x.c ? " · " + esc(x.c) : "") + "</span></span>" +
          '<span class="r-end">فتح</span></a>';
      }).join("");
    }
    var bEl = document.getElementById("saved-bookmarks");
    var fEl = document.getElementById("saved-favorites");
    if (bEl) bEl.innerHTML = list(marks);
    if (fEl) fEl.innerHTML = list(favs);
    var cnt = document.getElementById("saved-count");
    if (cnt) cnt.textContent = marks.length + " محفوظ · " + favs.length + " مفضلة";
  }

  /* ---------- reveal on scroll ---------- */
  var io = null;
  function observe() {
    var els = document.querySelectorAll(".reveal:not(.in)");
    if (!els.length) return;
    if (!("IntersectionObserver" in window)) {
      els.forEach(function (el) { el.classList.add("in"); });
      return;
    }
    if (!io) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            en.target.classList.add("in");
            io.unobserve(en.target);
          }
        });
      }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
    }
    els.forEach(function (el) { io.observe(el); });
  }
  DP.observe = observe;
  observe();
  paintMarks();
  /* safety net: never leave content hidden if the observer misses (fast scroll, printing, bots) */
  setTimeout(function () {
    document.querySelectorAll(".reveal:not(.in)").forEach(function (el) { el.classList.add("in"); });
  }, 1400);

  /* ---------- service worker (offline) ---------- */
  var swOk = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
  if ("serviceWorker" in navigator && swOk) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js").catch(function () {});
    });
  }

  /* ---------- keyboard: "/" focuses search ---------- */
  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && !/input|textarea/i.test(document.activeElement.tagName)) {
      var s = document.querySelector("[data-search-box] input") || document.getElementById("q");
      if (s) { e.preventDefault(); s.focus(); }
    }
  });
})();

/* ---------- decorate cards with local state ---------- */
function decorate() {
  var w = DP.store.watched(), p = DP.store.progress();
  document.querySelectorAll("[data-video-id]").forEach(function (card) {
    var id = card.getAttribute("data-video-id");
    var cover = card.querySelector(".cover");
    if (w[id]) {
      card.classList.add("is-watched");
      if (cover && !cover.querySelector(".watched-badge")) {
        var b = document.createElement("span");
        b.className = "watched-badge";
        b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7"/></svg> مكتمل';
        cover.appendChild(b);
      }
    } else if (p[id] && p[id].d && p[id].t) {
      var pct = Math.min(100, Math.round((p[id].t / p[id].d) * 100));
      if (pct > 2 && cover && !cover.querySelector(".progress-line")) {
        var line = document.createElement("div");
        line.className = "progress-line";
        line.innerHTML = '<i style="width:' + pct + '%"></i>';
        cover.appendChild(line);
      }
    }
  });
  document.querySelectorAll(".row[data-video-id]").forEach(function (row) {
    if (w[row.getAttribute("data-video-id")]) row.classList.add("is-watched");
  });
}
DP.decorate = decorate;
decorate();

/* ---------- progressive lists: fetch the rest on demand ---------- */
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function rowHtml(it) {
  return '<a class="row reveal in" href="/video/' + it.id + (it.pl ? "/?pl=" + encodeURIComponent(it.pl) : "/") + '" data-video-id="' + it.id + '">' +
    '<span class="idx">' + String(it.n).padStart(2, "0") + "</span>" +
    (it.h ? "" : '<span class="r-thumb"><img class="thumb-img" data-vid="' + escHtml(it.id) + '" src="https://i.ytimg.com/vi/' + escHtml(it.id) + '/mqdefault.jpg" alt="" loading="lazy" decoding="async" onerror="DP.thumbFail(this)"></span>') +
    '<span class="r-main"><span class="r-title">' + esc(it.t) + "</span>" + (it.o && it.o !== it.t ? '<span class="alt">' + esc(it.o) + "</span>" : "") + '<span class="r-sub">' + esc(it.c || "") + (it.y ? " · " + esc(it.y) : "") + "</span></span>" +
    '<span class="r-end">' + esc(it.d || "") + "</span></a>";
}
function cardHtml(it) {
  var meta = [it.c, it.d, it.y].filter(Boolean).map(function (m, i) {
    return (i ? '<span class="sep"></span>' : "") + esc(m);
  }).join("");
  return '<a class="card vcard reveal in" href="/video/' + it.id + '/" data-video-id="' + it.id + '">' +
    DP.thumbHtml(it.id, it.d || "", !!it.h) +
    '<span class="v-body"><span class="v-title">' + esc(it.t) + "</span>" + (it.o && it.o !== it.t ? '<span class="alt">' + esc(it.o) + "</span>" : "") +
    '<span class="v-meta">' + meta + "</span></span></a>";
}
document.querySelectorAll(".load-more").forEach(function (btn) {
  btn.addEventListener("click", function () {
    var url = btn.getAttribute("data-rest");
    var kind = btn.getAttribute("data-kind");
    btn.disabled = true;
    btn.textContent = "جارٍ التحميل…";
    fetch(url, { cache: "force-cache" })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        var host = kind === "row" ? btn.closest("section").querySelector(".rows") : btn.closest("section").querySelector(".grid");
        var html = (data.items || []).map(kind === "row" ? rowHtml : cardHtml).join("");
        var tmp = document.createElement("div");
        tmp.innerHTML = html;
        while (tmp.firstChild) host.appendChild(tmp.firstChild);
        decorate();
        var wrap = btn.closest(".load-more-wrap");
        if (wrap) wrap.remove();
      })
      .catch(function () {
        btn.disabled = false;
        btn.textContent = "تعذّر التحميل — أعد المحاولة";
      });
  });
});
