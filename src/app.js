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
  var BUILD = "__DP_BUILD__";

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
      indexPromise = fetch("/data/search-index.json?v=" + BUILD, { cache: "force-cache" })
        .then(function (r) { return r.ok ? r.json() : { videos: [], playlists: [], channels: [] }; })
        .catch(function () { return { videos: [], playlists: [], channels: [] }; });
    }
    return indexPromise;
  }
  DP.loadIndex = loadIndex;
  DP.norm = norm;

  /* query tokens: arabic/latin words, diacritics stripped, prefixes kept */
  function tokenize(q) {
    var n = norm(q).replace(/[^\u0621-\u064Aa-z0-9]+/g, " ").trim();
    return n ? n.split(" ").filter(Boolean) : [];
  }
  /* how well one field answers the query: coverage, exact phrase, position */
  function fieldMatch(text, toks) {
    var n = norm(text || "");
    if (!n || !toks.length) return { r: 0, phrase: 0, pos: 99 };
    var hit = 0, pos = 99;
    for (var i = 0; i < toks.length; i++) {
      var p = n.indexOf(toks[i]);
      if (p > -1) { hit++; if (p < pos) pos = p; }
    }
    if (!hit) return { r: 0, phrase: 0, pos: 99 };
    return { r: hit / toks.length, phrase: n.indexOf(toks.join(" ")) > -1 ? 1 : 0, pos: pos };
  }
  DP.tokenize = tokenize;

  /* ranked search: title first, then channel, then playlist name */
  DP.search = function (idx, q, limit) {
    var toks = tokenize(q);
    if (!toks.length || norm(q).trim().length < 2) return [];
    var out = [];
    (idx.channels || []).forEach(function (c) {
      var m = fieldMatch((c.name || "") + " " + (c.o || "") + " " + (c.handle || ""), toks);
      if (m.r) out.push({ type: "channel", s: 120 * m.r + 40 * m.phrase + (m.pos === 0 ? 12 : 0), item: c });
    });
    (idx.playlists || []).forEach(function (p) {
      var m = fieldMatch((p.t || "") + " " + (p.o || ""), toks);
      if (toks.length > 1 && m.r < 1 && !m.phrase) return;
      var ch = fieldMatch(p.c || "", toks);
      var s = 130 * m.r + 45 * m.phrase + (m.pos === 0 ? 14 : 0) + 12 * ch.r;
      if (s) out.push({ type: "playlist", s: s, item: p });
    });
    var strict = toks.length > 1;
    (idx.videos || []).forEach(function (v) {
      var m = fieldMatch((v.t || "") + " " + (v.o || ""), toks);
      if (strict && m.r < 1 && !m.phrase) return;
      var ch = fieldMatch(v.c || "", toks);
      var pl = fieldMatch(v.p || "", toks);
      var s = 140 * m.r + 50 * m.phrase + (m.pos === 0 ? 16 : 0) + 14 * ch.r + 8 * pl.r;
      if (s) out.push({ type: "video", s: s, item: v });
    });
    out.sort(function (a, b) {
      if (b.s !== a.s) return b.s - a.s;
      return a.type === "video" ? -1 : b.type === "video" ? 1 : 0;
    });
    return limit ? out.slice(0, limit) : out;
  };

  /* ---------- transcript search ----------
     الكوربس بيتبني وقت البناء (/data/t-index/*) كنص مُطبَّع لكل فيديو.
     البحث: كل كلمات الاستعلام لازم تكون موجودة في كلام الفيديو (AND، زي fieldMatch
     في العناوين)، والترتيب بكثافة الكلمات في المقطع، ولو مفيش نتيجة بالـAND
     نرجع بـ٦٠٪ من الكلمات ونقول للمستخدم. */
  var tManifest = null;
  function loadManifest() {
    if (!tManifest) {
      tManifest = fetch("/data/t-index/manifest.json?v=" + BUILD, { cache: "no-store" })
        .then(function (r) { return r.ok ? r.json() : { chunks: [], videos: 0 }; })
        .catch(function () { return { chunks: [], videos: 0 }; });
    }
    return tManifest;
  }
  DP.transcriptCoverage = function () { return loadManifest().then(function (m) { return m.videos || 0; }); };

  var corpus = null, corpusPromise = null, corpusProgress = null, corpusPartialCb = null;
  function loadCorpus(onProgress, onPartial) {
    if (onProgress) corpusProgress = onProgress;
    if (onPartial) corpusPartialCb = onPartial;
    if (corpus) { if (onProgress) onProgress(1, 1); return Promise.resolve(corpus); }
    if (corpusPromise) return corpusPromise;
    corpusPromise = loadManifest().then(function (m) {
      var queue = (m.chunks || []).slice();
      var total = queue.length, done = 0, active = 0, out = [];
      if (!total) { corpus = out; return out; }
      return new Promise(function (resolve) {
        function finish() {
          active--; done++;
          if (corpusProgress) corpusProgress(done, total);
          if (corpusPartialCb && done < total) corpusPartialCb(out, done, total);
          if (done >= total) { corpus = out; resolve(out); return; }
          pump();
        }
        function pull(c) {
          fetch("/data/t-index/" + c.f + "?v=" + (c.h || BUILD), { cache: "force-cache" })
            .then(function (r) { return r.ok ? r.json() : []; })
            .then(function (list) { for (var i = 0; i < list.length; i++) out.push(list[i]); })
            .catch(function () {})
            .then(finish);
        }
        function pump() {
          while (active < 5 && queue.length) { active++; pull(queue.shift()); }
        }
        pump();
      });
    });
    return corpusPromise;
  }
  DP.loadTranscriptCorpus = function (onProgress) { return loadCorpus(onProgress); };

  /* نص الفيديو كله مرة واحدة، عشان نعرف بسرعة إذا كانت الكلمة موجودة فيه */
  function videoText(v) {
    if (v._x == null) {
      var parts = [];
      for (var i = 0; i < v.s.length; i++) parts.push(v.s[i][1]);
      v._x = " " + parts.join(" ") + " ";
    }
    return v._x;
  }
  /* أفضل مقطع: الكلمات النادرة وزنها أعلى (زي tf-idf)، وكثافة الكلمات بترجّح */
  function bestSegment(v, toks, w, rk) {
    var must = toks[rk];
    var best = pickSegment(v, toks, w, must);
    return best || pickSegment(v, toks, w, null);
  }
  /* لازم يحتوي على أندر كلمة في الاستعلام لو موجودة، عشان المقطع المعروض يبقى مفيد */
  function pickSegment(v, toks, w, must) {
    var best = null;
    for (var i = 0; i < v.s.length; i++) {
      var seg = v.s[i], t = seg[1], hit = 0, occ = 0, score = 0;
      if (must && t.indexOf(must) < 0) continue;
      for (var k = 0; k < toks.length; k++) {
        var p = t.indexOf(toks[k]);
        if (p < 0) continue;
        hit++;
        var n = 0, q = p;
        while (q > -1) { n++; q = t.indexOf(toks[k], q + 1); }
        occ += n;
        score += w[k] * (1 + 0.25 * Math.min(n - 1, 3));
      }
      if (!hit) continue;
      if (!best || score > best.score + 1e-9 ||
          (Math.abs(score - best.score) < 1e-9 && (hit > best.hit || (hit === best.hit && occ > best.occ)))) {
        var focus = -1, fw = -1, ftok = toks[0];
        for (var f = 0; f < toks.length; f++) {
          if (w[f] <= fw) continue;
          var fp = t.indexOf(toks[f]);
          if (fp > -1) { fw = w[f]; focus = fp; ftok = toks[f]; }
        }
        best = { hit: hit, occ: occ, score: score, t: seg[0], text: t, focus: focus < 0 ? 0 : focus, ftok: ftok };
      }
    }
    return best;
  }

  DP.searchTranscripts = function (q, opts) {
    opts = opts || {};
    var toks = tokenize(q);
    var onHit = opts.onHit || function () {};
    var onDone = opts.onDone || function () {};
    if (norm(q).trim().length < 3 || !toks.length) { onDone(0, "all", toks, toks.length); return Promise.resolve([]); }
    var lastPartial = 0;
    var partialCb = opts.onPartial ? function (arr, done, total) {
      var now = Date.now();
      if (now - lastPartial < 300) return;
      lastPartial = now;
      opts.onPartial(scan(arr, toks), done, total);
    } : null;
    return loadCorpus(opts.onProgress, partialCb).then(function (list) {
      var res = scan(list, toks);
      if (opts.onStart) opts.onStart();
      for (var r = 0; r < res.length; r++) onHit(res[r]);
      onDone(res.length, res.mode, toks, res.need);
      return res;
    });
  };

  /* المسح نفسه: كل الكلمات (AND) وإلا ٦٠٪ منها، مرتب بالكثافة */
  function scan(list, toks) {
    var need = toks.length, mode = "all", picked = [];
    var df = [];
    for (var k0 = 0; k0 < toks.length; k0++) df.push(0);
    for (var i = 0; i < list.length; i++) {
      var v = list[i], x = videoText(v), hit = 0;
      for (var k = 0; k < toks.length; k++) {
        if (x.indexOf(toks[k]) > -1) { hit++; df[k]++; }
      }
      if (hit === toks.length) picked.push({ v: v, hit: hit });
    }
    var w = [], rk = 0;
    for (var k1 = 0; k1 < toks.length; k1++) {
      w.push(Math.log((list.length + 1) / (df[k1] + 0.5)) + 0.15);
      if (w[k1] > w[rk]) rk = k1;
    }
    if (!picked.length && toks.length > 1) {
      need = Math.max(1, Math.ceil(toks.length * 0.6));
      mode = "partial";
      for (var j = 0; j < list.length; j++) {
        var v2 = list[j], x2 = videoText(v2), h2 = 0;
        for (var k2 = 0; k2 < toks.length; k2++) if (x2.indexOf(toks[k2]) > -1) h2++;
        if (h2 >= need) picked.push({ v: v2, hit: h2 });
      }
    }
    var res = [];
    for (var m = 0; m < picked.length; m++) {
      var seg = bestSegment(picked[m].v, toks, w, rk);
      if (!seg) continue;
      res.push({
        id: picked[m].v.i, title: picked[m].v.t, titleAr: picked[m].v.ta,
        channel: picked[m].v.c, duration: picked[m].v.d,
        hit: { t: seg.t, text: seg.text, density: seg.hit, occ: seg.occ, score: seg.score, focus: seg.focus, ftok: seg.ftok, matched: picked[m].hit }
      });
    }
    res.sort(function (a, b) {
      return (b.hit.score - a.hit.score) || (b.hit.density - a.hit.density) ||
        (b.hit.occ - a.hit.occ) || (a.hit.t - b.hit.t);
    });
    res.mode = mode;
    res.need = need;
    return res;
  }

  /* النص الأصلي للمقطع من ملف التفريغ المنشور — العرض دايمًا من الأصل، والتطبيع للبحث بس */
  var rawCache = {};
  DP.fetchRawTranscript = function (id) {
    if (!rawCache[id]) {
      rawCache[id] = fetch("/data/transcripts/" + id + ".json?v=" + BUILD, { cache: "force-cache" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; });
    }
    return rawCache[id];
  };
  DP.rawSegment = function (id, t) {
    return DP.fetchRawTranscript(id).then(function (d) {
      var segs = d && d.segments;
      if (!segs || !segs.length) return null;
      var best = null, bestD = 1e9;
      for (var i = 0; i < segs.length; i++) {
        var dd = Math.abs(Math.round(segs[i].start) - t);
        if (dd < bestD) { bestD = dd; best = segs[i]; }
      }
      return best && bestD <= 2 ? best.text : null;
    });
  };

  var ICONS = {
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5l5 2.5-5 2.5z"/></svg>',
    playlist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h11M4 12h11M4 17h7"/><path d="M17.5 12.5l4 2.5-4 2.5z"/></svg>',
    channel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M10 8.5l6 3.5-6 3.5z"/></svg>'
  };
  var LABEL = { video: "فيديو", playlist: "قائمة تشغيل", channel: "قناة" };
  var CLOCK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';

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
          var rawT = (r.type === "channel" ? r.item.name : r.item.t) || "بلا عنوان";
          var title = r.item.o || rawT;
          var meta = r.type === "video" ? (r.item.c || "") + " · " + LABEL.video
            : r.type === "playlist" ? (r.item.c || "") + " · " + r.item.n + " فيديو"
            : (r.item.handle || "") + " · " + LABEL.channel;
          return '<a href="' + hrefFor(r) + '">' +
            '<span class="r-ico">' + ICONS[r.type] + "</span>" +
            '<span><span class="r-title">' + markWords(title, q) + "</span>" +
            (rawT && rawT !== title ? '<span class="alt">' + rawT + "</span>" : "") +
            '<span class="r-meta">' + meta + "</span></span></a>";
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


  /* highlight the matched words (yellow) inside a result title or snippet */
  function markWords(text, q) {
    var toks = tokenize(q);
    if (!text || !toks.length) return escHtml(text);
    var flat = "", map = [], i, k, ch, n;
    for (i = 0; i < text.length; i++) {
      ch = text.charAt(i);
      n = norm(ch);
      if (!n) continue;
      for (k = 0; k < n.length; k++) { flat += n.charAt(k); map.push(i); }
    }
    var ranges = [];
    toks.forEach(function (t) {
      var from = 0, at;
      while ((at = flat.indexOf(t, from)) > -1) {
        ranges.push([map[at], map[at + t.length - 1] + 1]);
        from = at + t.length;
      }
    });
    if (!ranges.length) return escHtml(text);
    ranges.sort(function (a, b) { return a[0] - b[0]; });
    var merged = [];
    ranges.forEach(function (r) {
      var last = merged[merged.length - 1];
      if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
      else merged.push([r[0], r[1]]);
    });
    var out = "", pos = 0;
    merged.forEach(function (r) {
      out += escHtml(text.slice(pos, r[0])) + '<mark class="hl">' + escHtml(text.slice(r[0], r[1])) + "</mark>";
      pos = r[1];
    });
    return out + escHtml(text.slice(pos));
  }

  /* ---------- search page ---------- */
  var searchPage = document.getElementById("search-page");
  if (searchPage) {
    var params = new URLSearchParams(window.location.search);
    var input = document.getElementById("q");
    var out = document.getElementById("search-results");
    var count = document.getElementById("search-count");
    var tCount = document.getElementById("transcript-count");
    var bar = document.getElementById("search-filters");
    var state = {
      type: params.get("type") || "all",
      channel: params.get("ch") || "",
      playlist: params.get("pl") || "",
      dur: params.get("dur") || "",
      year: params.get("y") || "",
      sort: params.get("sort") || "rel"
    };
    if (input && params.get("q")) input.value = params.get("q");

    var DUR = [
      { k: "", label: "أي مدة" },
      { k: "s", label: "أقل من ٥ د", test: function (d) { return d > 0 && d < 300; } },
      { k: "m", label: "٥ – ٢٠ د", test: function (d) { return d >= 300 && d < 1200; } },
      { k: "l", label: "٢٠ – ٦٠ د", test: function (d) { return d >= 1200 && d < 3600; } },
      { k: "xl", label: "أكثر من ساعة", test: function (d) { return d >= 3600; } }
    ];
    var SORTS = [
      { k: "rel", label: "الأكثر صلة" }, { k: "new", label: "الأحدث" },
      { k: "old", label: "الأقدم" }, { k: "short", label: "الأقصر" }, { k: "long", label: "الأطول" }
    ];
    var TYPES = [{ k: "all", label: "الكل" }, { k: "video", label: "فيديوهات" }, { k: "playlist", label: "قوائم" }, { k: "channel", label: "قنوات" }];

    function chanOf(r) {
      if (r.type === "channel") return r.item.name || "";
      return r.item.c || "";
    }
    function inPlaylist(r, name) {
      if (r.type !== "video" || !name) return r.type === "video";
      return (" · " + (r.item.p || "") + " · ").indexOf(" · " + name + " ·") !== -1;
    }
    function pass(r, skip) {
      if (skip !== "type" && state.type !== "all" && r.type !== state.type) return false;
      if (skip !== "channel" && state.channel && chanOf(r) !== state.channel) return false;
      if (skip !== "playlist" && state.playlist && !inPlaylist(r, state.playlist)) return false;
      if (skip !== "dur" && state.dur) {
        var b = DUR.filter(function (x) { return x.k === state.dur; })[0];
        if (!b || r.type !== "video" || !b.test(r.item.d || 0)) return false;
      }
      if (skip !== "year" && state.year && (r.type !== "video" || String(r.item.y || "") !== state.year)) return false;
      return true;
    }
    function sortList(list) {
      var k = state.sort;
      if (k === "rel") return list;
      var copy = list.slice();
      copy.sort(function (a, b) {
        var av, bv;
        if (k === "new" || k === "old") {
          av = a.type === "video" ? parseInt(a.item.y || 0, 10) : 0;
          bv = b.type === "video" ? parseInt(b.item.y || 0, 10) : 0;
          return k === "new" ? bv - av : av - bv;
        }
        av = a.type === "video" ? (a.item.d || 0) : -1;
        bv = b.type === "video" ? (b.item.d || 0) : -1;
        return k === "short" ? av - bv : bv - av;
      });
      return copy;
    }

    function buildBar(base) {
      if (!bar) return;
      var tCount = {}, cCount = {}, pCount = {}, dCount = {}, yCount = {};
      TYPES.forEach(function (t) { tCount[t.k] = 0; });
      DUR.forEach(function (d) { dCount[d.k] = 0; });
      base.forEach(function (r) {
        tCount[r.type] = (tCount[r.type] || 0) + 1;
        if (pass(r, "type")) tCount.all = (tCount.all || 0) + 1;
        if (pass(r, "channel")) { var c = chanOf(r); if (c) cCount[c] = (cCount[c] || 0) + 1; }
        if (pass(r, "playlist") && r.type === "video") {
          (r.item.p || "").split(" · ").forEach(function (n) {
            if (n) pCount[n] = (pCount[n] || 0) + 1;
          });
        }
        if (pass(r, "dur") && r.type === "video") {
          DUR.forEach(function (d) { if (d.k && d.test(r.item.d || 0)) dCount[d.k]++; });
        }
        if (pass(r, "year") && r.type === "video" && r.item.y) yCount[r.item.y] = (yCount[r.item.y] || 0) + 1;
      });

      var typeHtml = TYPES.map(function (t) {
        return '<button class="filter" type="button" data-type="' + t.k + '" aria-pressed="' + (state.type === t.k) + '">' +
          t.label + ' <b class="f-n">' + (tCount[t.k] || 0) + "</b></button>";
      }).join("");

      function sel(key, label, opts, cur, allLabel) {
        var html = opts.map(function (o) {
          var v = o.v, n = o.n, t = o.label;
          return '<option value="' + escHtml(v) + '"' + (v === cur ? " selected" : "") + ">" + escHtml(t) + " (" + n + ")</option>";
        }).join("");
        return '<label class="sel"><span>' + escHtml(label) + "</span>" +
          '<select data-f="' + key + '"><option value="">' + escHtml(allLabel) + "</option>" + html + "</select></label>";
      }
      var chans = Object.keys(cCount).sort(function (a, b) { return cCount[b] - cCount[a]; })
        .map(function (c) { return { v: c, n: cCount[c], label: c }; });
      var plays = Object.keys(pCount).sort(function (a, b) { return pCount[b] - pCount[a]; }).slice(0, 60)
        .map(function (c) { return { v: c, n: pCount[c], label: c }; });
      var years = Object.keys(yCount).sort(function (a, b) { return b.localeCompare(a); })
        .map(function (y) { return { v: y, n: yCount[y], label: y }; });
      var durs = DUR.filter(function (d) { return d.k; }).map(function (d) { return { v: d.k, n: dCount[d.k] || 0, label: d.label }; });

      bar.innerHTML = '<div class="filters" role="group" aria-label="نوع النتائج">' + typeHtml + "</div>" +
        '<div class="filter-selects">' +
        sel("channel", "القناة", chans, state.channel, "كل القنوات") +
        sel("playlist", "القائمة", plays, state.playlist, "كل القوائم") +
        sel("dur", "المدة", durs, state.dur, "أي مدة") +
        sel("year", "السنة", years, state.year, "كل السنوات") +
        sel("sort", "الترتيب", SORTS.map(function (s) { return { v: s.k, n: "", label: s.label }; }), state.sort, "الأكثر صلة") +
        "</div>" +
        '<div class="filter-foot"><button type="button" class="btn ghost" data-clear-filters>مسح الفلاتر</button></div>';

      bar.querySelectorAll("[data-type]").forEach(function (b) {
        b.addEventListener("click", function () { state.type = b.getAttribute("data-type"); render(); });
      });
      bar.querySelectorAll("[data-f]").forEach(function (selEl) {
        selEl.addEventListener("change", function () { state[selEl.getAttribute("data-f")] = selEl.value; render(); });
      });
      var clr = bar.querySelector("[data-clear-filters]");
      if (clr) clr.addEventListener("click", function () {
        state = { type: "all", channel: "", playlist: "", dur: "", year: "", sort: "rel" };
        render();
      });
    }

    function syncUrl(q) {
      var p = new URLSearchParams();
      if (q) p.set("q", q);
      if (state.type !== "all") p.set("type", state.type);
      if (state.channel) p.set("ch", state.channel);
      if (state.playlist) p.set("pl", state.playlist);
      if (state.dur) p.set("dur", state.dur);
      if (state.year) p.set("y", state.year);
      if (state.sort !== "rel") p.set("sort", state.sort);
      var qs = p.toString();
      try { history.replaceState(null, "", "/search/" + (qs ? "?" + qs : "")); } catch (e) {}
    }

    /* speech matches found in transcripts: one entry per video, keyed by id */
    var speech = {};
    var tTimer, tSeq = 0, lastPaint = 0, searchFinal = false;

    function speechList() {
      return Object.keys(speech).map(function (k) { return speech[k]; });
    }
    /* سنِبت من النص الأصلي: نقطع حوالين الكلمة المركّز عليها من غير أي تطبيع */
    function rawSnippet(text, q, tok) {
      var toks = tokenize(q);
      var flat = "", map = [], i, k, ch, n;
      for (i = 0; i < text.length; i++) {
        ch = text.charAt(i); n = norm(ch);
        if (!n) continue;
        for (k = 0; k < n.length; k++) { flat += n.charAt(k); map.push(i); }
      }
      var at = tok ? flat.indexOf(tok) : -1;
      if (at < 0) {
        for (var t = 0; t < toks.length; t++) {
          var p = flat.indexOf(toks[t]);
          if (p > -1) { at = p; break; }
        }
      }
      if (at < 0) at = 0;
      var rawAt = map[at] != null ? map[at] : 0;
      var start = Math.max(0, rawAt - 70);
      var piece = text.slice(start, start + 230);
      return (start > 0 ? "…" : "") + piece + (text.length > start + 230 ? "…" : "");
    }

    function snippet(text, q, focus) {
      var n = norm(text), toks = tokenize(q), at = -1;
      if (typeof focus === "number" && focus >= 0) at = focus;
      else {
        for (var i = 0; i < toks.length; i++) {
          var p = n.indexOf(toks[i]);
          if (p > -1 && (at < 0 || p < at)) at = p;
        }
      }
      if (at < 0) at = 0;
      var start = Math.max(0, at - 45);
      var piece = text.slice(start, start + 150);
      return (start > 0 ? "…" : "") + piece + (text.length > start + 150 ? "…" : "");
    }

    /* title results + speech-only videos, one row per video */
    function merged(idx, q) {
      var seen = {};
      var titled = [];
      DP.search(idx, q, 0).forEach(function (r) {
        if (r.type === "video") {
          if (seen[r.item.i]) return;
          seen[r.item.i] = 1;
          if (speech[r.item.i]) r.speech = speech[r.item.i];
        }
        titled.push(r);
      });
      /* a phrase that was said in a video is the most precise match: show it first */
      var said = speechList()
        .sort(function (x, y) { return (y.score - x.score) || (y.density - x.density) || (x.t - y.t); })
        .map(function (sp) { return { type: "video", s: 0, item: sp.item, speech: sp }; });
      var saidIds = {};
      said.forEach(function (r) { saidIds[r.item.i] = 1; });
      titled = titled.filter(function (r) { return !(r.type === "video" && saidIds[r.item.i]); });
      return tokenize(q).length > 1 ? said.concat(titled) : titled.concat(said);
    }

    function rowHtml(r) {
      var item = r.item;
      var raw = item.t || item.name || "بلا عنوان";
      var arabic = item.o || raw;
      var title = arabic;
      var orig = raw && raw !== arabic ? raw : "";
      var bits = [];
      if (r.type === "video") {
        if (item.c) bits.push(item.c);
        if (item.d) bits.push(typeof item.d === "number" ? DP.fmt(item.d) : item.d);
        if (item.y) bits.push(item.y);
      } else if (r.type === "playlist") {
        if (item.c) bits.push(item.c);
        bits.push(item.n + " فيديو");
      } else if (item.handle) bits.push(item.handle);

      var href = r.type === "video" ? "/video/" + item.i + "/" + (r.speech ? "?t=" + Math.floor(r.speech.t) : "")
        : r.type === "playlist" ? "/playlist/" + item.i + "/" : "/channel/" + item.i + "/";

      var lead = (r.type === "video" && !item.h)
        ? '<span class="r-thumb"><img class="thumb-img" data-vid="' + escHtml(item.i) + '" src="https://i.ytimg.com/vi/' + escHtml(item.i) + '/mqdefault.jpg" alt="" loading="lazy" decoding="async" onerror="DP.thumbFail(this)"></span>'
        : '<span class="idx">' + ICONS[r.type] + "</span>";

      var end = r.speech
        ? '<span class="r-end"><span class="t-chip">' + CLOCK_ICON + DP.fmt(Math.floor(r.speech.t)) + "</span></span>"
        : '<span class="r-end">' + LABEL[r.type] + "</span>";

      return '<a class="row' + (r.speech ? " t-hit" : "") + '"' +
        (r.speech ? ' data-vid="' + escHtml(r.speech.id) + '" data-t="' + Math.floor(r.speech.t) + '"' +
          (r.speech.raw ? ' data-raw="1"' : "") : "") +
        ' href="' + href + '">' + lead +
        '<span class="r-main"><span class="r-title">' + markWords(title, input.value) + "</span>" +
        (orig ? '<span class="alt">' + escHtml(orig) + "</span>" : "") +
        '<span class="r-sub">' + escHtml(bits.join(" · ")) + "</span>" +
        (r.speech ? '<span class="r-snip">' +
          (r.speech.raw
            ? markWords(rawSnippet(r.speech.raw, input.value, r.speech.ftok), input.value)
            : markWords(snippet(r.speech.text, input.value, r.speech.focus), input.value) +
              '<span class="snip-temp" title="بيتحمّل النص الأصلي">نص مؤقت</span>') +
          "</span>" : "") +
        "</span>" + end + "</a>";
    }

    function render() {
      var q = input.value;
      if (norm(q).trim().length < 2) {
        count.textContent = "اكتب كلمتين على الأقل للبحث في العناوين وكلام الفيديو.";
        out.innerHTML = "";
        if (bar) bar.innerHTML = "";
        if (tCount) tCount.textContent = "";
        return;
      }
      loadIndex().then(function (idx) {
        var all = merged(idx, q);
        buildBar(all);
        var list = sortList(all.filter(function (r) { return pass(r, null); }));
        var shown = list.slice(0, 150);
        /* never hide a "said in the video" hit behind the cap */
        list.slice(150).forEach(function (r) { if (r.speech) shown.push(r); });
        count.textContent = list.length
          ? (list.length > shown.length ? "أول " + shown.length + " نتيجة من " + list.length : list.length + " نتيجة")
          : "لا نتائج مطابقة.";
        out.innerHTML = shown.map(rowHtml).join("");
        watchRows();
        syncUrl(q);
      });
    }

    /* أول ٢٠ نتيجة: نجيب النص الأصلي للمقطع من ملف التفريغ ونعرضه بدل المطبّع */
    function hydrate(seq) {
      var top = speechList()
        .sort(function (x, y) { return (y.score - x.score) || (x.t - y.t); })
        .slice(0, 20);
      var i = 0, active = 0, pending = 0;
      function pump() {
        while (active < 4 && i < top.length) {
          var rec = top[i++]; active++;
          (function (r) {
            DP.rawSegment(r.id, r.t).then(function (txt) {
              active--;
              if (seq === tSeq && txt) { r.raw = txt; pending++; }
              pump();
            });
          })(rec);
        }
        if (i >= top.length && active === 0 && pending) {
          pending = 0;
          if (seq === tSeq) render();
        }
      }
      pump();
    }

    /* الصفوف اللي بتوصل للشاشة بعد أول ٢٠: نجيب نصها الأصلي وقت ما تظهر */
    var rawObs = null;
    function watchRows() {
      if (!("IntersectionObserver" in window) || !out || !searchFinal) return;
      if (!rawObs) {
        rawObs = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (!en.isIntersecting) return;
            var el = en.target;
            rawObs.unobserve(el);
            if (el.getAttribute("data-raw") === "1") return;
            var id = el.getAttribute("data-vid"), t = Number(el.getAttribute("data-t") || 0);
            var rec = speech[id];
            if (!rec || rec.raw) return;
            DP.rawSegment(id, t).then(function (txt) {
              if (!txt || !rec) return;
              rec.raw = txt;
              el.setAttribute("data-raw", "1");
              var snip = el.querySelector(".r-snip");
              if (snip) snip.innerHTML = markWords(rawSnippet(txt, input.value, rec.ftok), input.value);
            });
          });
        }, { rootMargin: "400px" });
      }
      var rows = out.querySelectorAll(".row.t-hit");
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].getAttribute("data-raw") !== "1") rawObs.observe(rows[i]);
      }
    }

    /* تحويل نتايج البحث لسجلات العرض */
    function applyHits(list) {
      speech = {};
      for (var i = 0; i < list.length; i++) {
        var h = list[i];
        speech[h.id] = {
          id: h.id, t: h.hit.t, text: h.hit.text,
          density: h.hit.density || 0, score: h.hit.score || 0, focus: h.hit.focus || 0,
          ftok: h.hit.ftok || "", n: h.hit.occ || 1,
          item: { i: h.id, t: h.title, o: h.titleAr, c: h.channel, d: h.duration, h: 0 }
        };
      }
    }

    function runTranscripts(q) {
      if (!tCount) return;
      if (norm(q).trim().length < 3) { tCount.textContent = ""; return; }
      var seq = ++tSeq;
      searchFinal = false;
      tCount.textContent = "جارٍ تجهيز كلام الفيديو للبحث…";
      DP.searchTranscripts(q, {
        onProgress: function (done, total) {
          if (seq !== tSeq || done >= total) return;
          if (searchFinal) return;
          var pct = Math.round((done / total) * 100), seen = speechList().length;
          tCount.textContent = seen
            ? "النتايج لسه بتتجمع… " + pct + "٪ — " + seen + " فيديو لحد الآن، والعدد النهائي هيظهر لما يخلص التحميل."
            : "جارٍ تجهيز كلام الفيديو للبحث… " + pct + "٪";
        },
        /* نتايج مبدئية من أول دفعة شانكات، والباقي بيكمل في الخلفية */
        onPartial: function (list, done, total) {
          if (seq !== tSeq) return;
          var pct = Math.round((done / total) * 100);
          applyHits(list);
          if (list.length) {
            tCount.textContent = "النتايج لسه بتتجمع… " + pct + "٪ — " + list.length +
              " فيديو لحد الآن، والعدد النهائي هيظهر لما يخلص التحميل.";
          } else {
            tCount.textContent = "جارٍ تجهيز كلام الفيديو للبحث… " + pct + "٪";
          }
          render();
        },
        onStart: function () { speech = {}; },
        onHit: function (h) {
          if (seq !== tSeq) return;
          speech[h.id] = {
            id: h.id, t: h.hit.t, text: h.hit.text,
            density: h.hit.density || 0, score: h.hit.score || 0, focus: h.hit.focus || 0,
            ftok: h.hit.ftok || "", n: h.hit.occ || 1,
            item: { i: h.id, t: h.title, o: h.titleAr, c: h.channel, d: h.duration, h: 0 }
          };
        },
        onDone: function (n, mode, toks, need) {
          if (seq !== tSeq) return;
          searchFinal = true;
          if (!n) { tCount.textContent = "لا نتائج داخل كلام الفيديو."; render(); return; }
          if (mode === "partial") {
            tCount.textContent = "مفيش فيديو فيه كل الكلمات — دي " + n + " نتيجة فيها " + need +
              " من " + toks.length + " كلمات على الأقل، مرتبة بالأقرب. اضغط الوقت للانتقال للمقطع.";
          } else {
            tCount.textContent = n + " فيديو وردت فيه كل الكلمات داخل الكلام — مرتبة بكثافة الكلمات في المقطع، واضغط الوقت للانتقال.";
          }
          render();
          hydrate(seq);
        }
      });
    }

    if (input) {
      /* نبدأ تحميل نص البحث بمجرد ما المستخدم يلمس الخانة، قبل ما يكتب */
      input.addEventListener("focus", function () { loadCorpus(null); });
      var prevQ = input.value;
      input.addEventListener("input", function () {
        if (input.value !== prevQ) { prevQ = input.value; speech = {}; }
        render();
        clearTimeout(tTimer);
        tTimer = setTimeout(function () { runTranscripts(input.value); }, 500);
      });
      render();
      if (input.value) setTimeout(function () { runTranscripts(input.value); }, 200);
    }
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
