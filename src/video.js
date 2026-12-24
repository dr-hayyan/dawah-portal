/* بوابة الدعوة — video page: player, resume, watched, timestamped notes */
(function () {
  "use strict";
  var V = window.VIDEO;
  if (!V) return;
  var DP = window.DP;

  var wrap = document.getElementById("player-slot");
  var placeholder = document.getElementById("player-placeholder");
  var player = null;
  var timer = null;
  var lastSaved = 0;
  var duration = V.duration || 0;

  var saved = (DP.store.progress()[V.id] || null);
  var startAt = 0;
  var qs = new URLSearchParams(location.search);
  var endAt = qs.get("e") ? parseInt(qs.get("e"), 10) : null;
  if (qs.get("t")) startAt = Math.max(0, parseInt(qs.get("t"), 10) || 0);
  else if (saved && saved.t > 5 && (!saved.d || saved.t < saved.d - 20)) startAt = saved.t;

  /* ---- resume banner ---- */
  var resumeNote = document.getElementById("resume-note");
  if (resumeNote && startAt > 5) {
    resumeNote.textContent = "سيبدأ التشغيل من حيث توقفت: " + DP.fmt(startAt);
    resumeNote.hidden = false;
    var reset = document.getElementById("resume-reset");
    if (reset) {
      reset.hidden = false;
      reset.addEventListener("click", function () {
        startAt = 0;
        resumeNote.hidden = true;
        reset.hidden = true;
        if (player && player.seekTo) player.seekTo(0, true);
        DP.toast("سيبدأ من أول الفيديو");
      });
    }
  }

  /* ---- player (loaded on first play, so the page costs no YouTube request until then) ---- */
  function loadPlayer() {
    if (player) return;
    if (placeholder) placeholder.style.display = "none";
    var api = document.createElement("script");
    api.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(api);
    window.onYouTubeIframeAPIReady = function () {
      player = new YT.Player("player-slot", {
        videoId: V.id,
        host: "https://www.youtube-nocookie.com",
        playerVars: { rel: 0, playsinline: 1, modestbranding: 1, start: Math.floor(startAt) },
        events: {
          onReady: function (e) {
            duration = e.target.getDuration() || duration;
            e.target.playVideo();
            tick();
          },
          onStateChange: function (e) {
            if (e.data === YT.PlayerState.PLAYING) {
              startTimer();
              setWatchedBadge();
            } else {
              saveNow(true);
            }
            if (e.data === YT.PlayerState.ENDED) {
              DP.store.setProgress(V.id, duration || 0, duration);
              DP.store.setWatched(V.id, true);
              setWatchedBadge();
              DP.toast("تم تسجيل الفيديو كمكتمل");
            }
          }
        }
      });
    };
  }
  if (placeholder) placeholder.addEventListener("click", loadPlayer);
  var bigPlay = document.getElementById("big-play");
  if (bigPlay) bigPlay.addEventListener("click", loadPlayer);

  window.__dpSeek = function (t) {
    if (!player) loadPlayer();
    var go = function () {
      if (player && player.seekTo) { player.seekTo(t, true); player.playVideo(); }
      else setTimeout(go, 300);
    };
    go();
  };
  window.__dpNow = function () { return currentTime(); };
  window.__dpPlay = function () {
    if (!player) loadPlayer();
    var go = function () {
      if (player && player.playVideo) player.playVideo();
      else setTimeout(go, 300);
    };
    go();
  };
  window.__dpPause = function () { if (player && player.pauseVideo) player.pauseVideo(); };
  window.__dpPlaying = function () {
    try { return !!(player && player.getPlayerState && player.getPlayerState() === 1); } catch (e) { return false; }
  };

  function currentTime() {
    if (player && player.getCurrentTime) return player.getCurrentTime() || 0;
    return 0;
  }
  function saveNow(force) {
    var t = currentTime();
    if (!t || t < 3) return;
    if (!force && Math.abs(t - lastSaved) < 4) return;
    lastSaved = t;
    DP.store.setProgress(V.id, t, duration);
  }
  var clipStopped = false;
  function startTimer() {
    if (timer) return;
    timer = setInterval(function () {
      saveNow(false);
      if (endAt && !clipStopped && currentTime() >= endAt - 0.4) {
        clipStopped = true;
        if (player && player.pauseVideo) player.pauseVideo();
        if (DP.toast) DP.toast("انتهى المقطع المحدد");
      }
    }, 1000);
  }
  window.addEventListener("beforeunload", function () { saveNow(true); });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") saveNow(true);
  });

  /* ---- watched toggle ---- */
  var watchBtn = document.getElementById("watch-toggle");
  function setWatchedBadge() {
    var on = !!DP.store.watched()[V.id];
    if (watchBtn) {
      watchBtn.setAttribute("aria-pressed", on ? "true" : "false");
      var label = watchBtn.querySelector("span");
      if (label) label.textContent = on ? "مكتمل" : "تحديد كمكتمل";
    }
  }
  if (watchBtn) {
    watchBtn.addEventListener("click", function () {
      var on = !!DP.store.watched()[V.id];
      DP.store.setWatched(V.id, !on);
      setWatchedBadge();
      DP.toast(!on ? "تم التحديد كمكتمل" : "أُزيلت علامة الاكتمال");
    });
  }
  setWatchedBadge();

  /* ---- history ---- */
  DP.store.pushHistory({ id: V.id, t: V.title, c: V.channel || "", at: Date.now() });

  /* ---- notes ---- */
  var notesList = document.getElementById("notes-list");
  var noteInput = document.getElementById("note-text");
  var stampEl = document.getElementById("note-stamp");
  var addBtn = document.getElementById("note-add");

  function notes() { return DP.store.notes()[V.id] || []; }
  function renderNotes() {
    if (!notesList) return;
    var list = notes().slice().sort(function (a, b) { return (a.t || 0) - (b.t || 0); });
    if (!list.length) {
      notesList.innerHTML = '<p class="empty-note">لا ملاحظات بعد. اكتب في المربع وهي بتتحفظ لوحدها مع توقيت الفيديو.</p>';
      return;
    }
    notesList.innerHTML = list.map(function (n, i) {
      return '<div class="note">' +
        '<div class="n-text">' + escapeHtml(n.text) + "</div>" +
        '<a class="n-time" href="#" data-seek="' + (n.t || 0) + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>' +
        DP.fmt(n.t || 0) + "</a>" +
        '<button class="n-del" data-del="' + i + '" aria-label="حذف الملاحظة">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>' +
        "</button></div>";
    }).join("");
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function addNote() {
    if (!noteInput) return;
    var text = noteInput.value.trim();
    if (!text) { noteInput.focus(); return; }
    var t = Math.round(currentTime());
    var list = notes();
    list.push({ t: t, text: text, at: Date.now() });
    DP.store.setNotes(V.id, list);
    noteInput.value = "";
    renderNotes();
    DP.toast("حُفظت الملاحظة عند " + DP.fmt(t));
  }
  if (addBtn) addBtn.addEventListener("click", function () {
    clearTimeout(draft.timer);
    draft = { id: null, t: null, timer: null };
    if (noteInput) { noteInput.value = ""; noteInput.focus(); }
    setStatus("");
  });

  /* ---- حفظ تلقائي: مفيش زرار حفظ، النص بيتحفظ لوحده مع توقيت الفيديو ---- */
  var draft = { id: null, t: null, timer: null };
  var statusEl = document.getElementById("note-status");
  function setStatus(msg) {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.classList.toggle("on", !!msg);
  }
  function saveDraft() {
    if (!noteInput) return;
    var text = noteInput.value.trim();
    if (!text) return;
    var list = notes();
    var i = -1;
    if (draft.id) {
      for (var k = 0; k < list.length; k++) if (list[k].id === draft.id) { i = k; break; }
    }
    if (i > -1) {
      list[i].text = text;
      list[i].at = Date.now();
    } else {
      draft.id = "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      if (draft.t == null) draft.t = Math.round(currentTime());
      list.push({ id: draft.id, t: draft.t, text: text, at: Date.now() });
    }
    DP.store.setNotes(V.id, list);
    renderNotes();
    setStatus("محفوظ ✓");
  }
  if (noteInput) {
    noteInput.addEventListener("input", function () {
      if (draft.id == null && draft.t == null) draft.t = Math.round(currentTime());
      setStatus("يُحفظ…");
      clearTimeout(draft.timer);
      draft.timer = setTimeout(saveDraft, 800);
    });
    noteInput.addEventListener("blur", function () {
      clearTimeout(draft.timer);
      saveDraft();
      if (noteInput.value.trim()) noteInput.value = "";
      draft = { id: null, t: null, timer: null };
    });
    noteInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        clearTimeout(draft.timer);
        saveDraft();
        draft = { id: null, t: null, timer: null };
        noteInput.value = "";
      }
    });
    window.addEventListener("beforeunload", function () {
      clearTimeout(draft.timer);
      saveDraft();
    });
  }
  if (notesList) {
    notesList.addEventListener("click", function (e) {
      var seek = e.target.closest("[data-seek]");
      if (seek) {
        e.preventDefault();
        var t = parseInt(seek.getAttribute("data-seek"), 10) || 0;
        if (!player) loadPlayer();
        var go = function () {
          if (player && player.seekTo) { player.seekTo(t, true); player.playVideo(); }
          else setTimeout(go, 300);
        };
        go();
        return;
      }
      var del = e.target.closest("[data-del]");
      if (del) {
        var i = parseInt(del.getAttribute("data-del"), 10);
        var list = notes().slice().sort(function (a, b) { return (a.t || 0) - (b.t || 0); });
        list.splice(i, 1);
        DP.store.setNotes(V.id, list);
        renderNotes();
        DP.toast("حُذفت الملاحظة");
      }
    });
  }
  function tick() {
    if (stampEl) stampEl.textContent = DP.fmt(currentTime());
    setTimeout(tick, 1000);
  }
  renderNotes();
  tick();

  /* ---- transcript ---- */
  var tr = document.getElementById("transcript-list");
  if (tr && V.transcript && V.transcript.length) {
    tr.innerHTML = V.transcript.map(function (seg) {
      return '<button data-seek="' + Math.floor(seg.t) + '"><span class="t-stamp">' + DP.fmt(seg.t) + "</span><span>" + escapeHtml(seg.text) + "</span></button>";
    }).join("");
    tr.addEventListener("click", function (e) {
      var b = e.target.closest("[data-seek]");
      if (!b) return;
      var t = parseInt(b.getAttribute("data-seek"), 10) || 0;
      if (!player) loadPlayer();
      var go = function () {
        if (player && player.seekTo) { player.seekTo(t, true); player.playVideo(); }
        else setTimeout(go, 300);
      };
      go();
    });
  }

  /* ---- share from the current second ---- */
  var shareBtn = document.getElementById("share-here");
  if (shareBtn) {
    shareBtn.addEventListener("click", function () {
      var t = Math.max(0, Math.round(currentTime()));
      var url = location.origin + "/video/" + V.id + "/?t=" + t;
      var done = function () { DP.toast("نُسخ رابط يبدأ من " + DP.fmt(t)); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { DP.toast(url); });
      else DP.toast(url);
    });
  }

  /* ---- copy link ---- */
  var copyBtn = document.getElementById("copy-link");
  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      var url = location.origin + "/video/" + V.id + "/";
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () { DP.toast("نُسخ رابط الفيديو"); },
          function () { DP.toast(url); });
      } else DP.toast(url);
    });
  }
})();

/* ---------- transcript panel ---------- */
(function () {
  var panel = document.getElementById("transcript-panel");
  if (!panel) return;
  var V = window.VIDEO || {};
  var list = document.getElementById("transcript-list");
  var search = document.getElementById("t-search");
  var segs = [];
  var buttons = [];
  var lastActive = -1;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function render(items) {
    if (!items.length) {
      list.innerHTML = '<p class="empty-note">لا نتائج داخل التفريغ.</p>';
      buttons = [];
      return;
    }
    list.innerHTML = items.map(function (s) {
      return '<button type="button" data-start="' + s.start + '"><span class="t-stamp">' + DP.fmt(s.start) + "</span><span>" + esc(s.text) + "</span></button>";
    }).join("");
    buttons = [].slice.call(list.querySelectorAll("button"));
  }

  fetch(panel.getAttribute("data-src"), { cache: "force-cache" })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (!d || !d.segments || !d.segments.length) {
        list.innerHTML = '<p class="empty-note">لا تفريغ متاح لهذا الفيديو.</p>';
        return;
      }
      segs = d.segments.map(function (x) {
        return { start: Math.round(x.start || 0), end: Math.round(x.end || (x.start || 0) + 3), text: x.text };
      });
      render(segs);
    })
    .catch(function () {
      list.innerHTML = '<p class="empty-note">تعذّر تحميل التفريغ.</p>';
    });

  var clip = { mode: false, start: null, end: null };
  var clipBar = document.getElementById("clip-bar");
  var clipRange = document.getElementById("clip-range");

  function paintClip() {
    if (!clipBar) return;
    var has = clip.start != null || clip.end != null;
    clipBar.hidden = !has;
    if (clipRange) {
      clipRange.textContent = (clip.start != null ? DP.fmt(clip.start) : "—") + " ← " + (clip.end != null ? DP.fmt(clip.end) : "—");
    }
  }

  list.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-start]");
    if (!b) return;
    var t = parseInt(b.getAttribute("data-start"), 10) || 0;
    if (clip.mode) {
      if (clip.start == null) { clip.start = t; clip.end = null; DP.toast("حدّد نهاية المقطع بالضغط على سطر آخر"); }
      else { clip.end = Math.max(t, clip.start + 1); if (clip.end === clip.start) clip.end = clip.start + 1; clip.mode = false; DP.toast("تم تحديد المقطع"); }
      paintClip();
      return;
    }
    if (window.__dpSeek) window.__dpSeek(t);
  });

  var clipBtn = document.getElementById("t-clip");
  if (clipBtn) {
    clipBtn.addEventListener("click", function () {
      clip.mode = true;
      clip.start = null;
      clip.end = null;
      paintClip();
      DP.toast("اضغط سطر البداية ثم سطر النهاية");
    });
  }
  var clipPlay = document.getElementById("clip-play");
  if (clipPlay) {
    clipPlay.addEventListener("click", function () {
      if (clip.start == null) return;
      var end = clip.end != null ? clip.end : clip.start + 30;
      if (window.__dpSeek) window.__dpSeek(clip.start);
      var guard = setInterval(function () {
        var now = window.__dpNow ? window.__dpNow() : 0;
        if (now >= end - 0.4) {
          clearInterval(guard);
          var f = document.querySelector("#player-slot iframe");
          if (f) f.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":""}', "*");
          DP.toast("انتهى المقطع");
        }
      }, 400);
    });
  }
  var clipLink = document.getElementById("clip-link");
  if (clipLink) {
    clipLink.addEventListener("click", function () {
      if (clip.start == null) return;
      var url = location.origin + "/video/" + V.id + "/?t=" + clip.start + (clip.end != null ? "&e=" + clip.end : "");
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { DP.toast("نُسخ رابط المقطع"); }, function () { DP.toast(url); });
      else DP.toast(url);
    });
  }
  var clipClear = document.getElementById("clip-clear");
  if (clipClear) {
    clipClear.addEventListener("click", function () { clip.start = null; clip.end = null; clip.mode = false; paintClip(); });
  }

  /* ---- downloads: TXT · SRT · PDF (طباعة) ---- */
  function stampSrt(s) {
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") + ":" + String(sec).padStart(2, "0") + ",000";
  }
  function saveFile(name, text, type) {
    var blob = new Blob([text], { type: type || "text/plain;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  var safeName = (V.titleAr || V.title || V.id).replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 60) || V.id;
  var txtBtn = document.getElementById("t-txt");
  if (txtBtn) txtBtn.addEventListener("click", function () {
    if (!segs.length) return DP.toast("لا تفريغ متاح");
    saveFile(safeName + ".txt", segs.map(function (x) { return "[" + DP.fmt(x.start) + "] " + x.text; }).join("\n"));
    DP.toast("نُزّل ملف TXT");
  });
  var srtBtn = document.getElementById("t-srt");
  if (srtBtn) srtBtn.addEventListener("click", function () {
    if (!segs.length) return DP.toast("لا تفريغ متاح");
    var body = segs.map(function (x, i) {
      return (i + 1) + "\n" + stampSrt(x.start) + " --> " + stampSrt(x.end) + "\n" + x.text + "\n";
    }).join("\n");
    saveFile(safeName + ".srt", body, "application/x-subrip;charset=utf-8");
    DP.toast("نُزّل ملف SRT");
  });
  var pdfBtn = document.getElementById("t-pdf");
  if (pdfBtn) pdfBtn.addEventListener("click", function () {
    if (!segs.length) return DP.toast("لا تفريغ متاح");
    var w = window.open("", "_blank");
    if (!w) return DP.toast("المتصفح منع النافذة — اسمح بها لتصدير PDF");
    var rows = segs.map(function (x) { return "<p><span>" + DP.fmt(x.start) + "</span> " + x.text.replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }) + "</p>"; }).join("");
    w.document.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + safeName + '</title>' +
      '<style>body{font-family:"Noto Naskh Arabic",serif;line-height:2;margin:28px;color:#111}h1{font-size:20px;margin:0 0 4px}h2{font-size:13px;color:#555;font-weight:400;margin:0 0 18px}p{margin:0 0 8px;font-size:13px}p span{color:#0a6f6d;font-variant-numeric:tabular-nums;margin-inline-end:8px}footer{margin-top:18px;font-size:11px;color:#777}</style></head><body>' +
      "<h1>" + safeName + "</h1><h2>" + (V.channel || "") + " · بوابة الدعوة</h2>" + rows +
      "<footer>تفريغ منشور على بوابة الدعوة — " + location.origin + "/video/" + V.id + "/</footer></body></html>");
    w.document.close();
    setTimeout(function () { w.focus(); w.print(); }, 400);
  });

  if (search) {
    search.addEventListener("input", function () {
      var q = search.value.trim();
      if (!q) { render(segs); return; }
      var needle = DP.norm ? DP.norm(q) : q;
      render(segs.filter(function (s) { return (DP.norm ? DP.norm(s.text) : s.text).indexOf(needle) > -1; }));
    });
  }

  /* keep the current line highlighted and in view */
  setInterval(function () {
    if (!buttons.length || !window.__dpNow) return;
    var t = window.__dpNow();
    if (!t) return;
    var idx = -1;
    for (var i = 0; i < buttons.length; i++) {
      if (parseInt(buttons[i].getAttribute("data-start"), 10) <= t) idx = i; else break;
    }
    if (idx === lastActive) return;
    lastActive = idx;
    buttons.forEach(function (b, i) { b.classList.toggle("t-now", i === idx); });
    if (idx > -1) {
      var el = buttons[idx];
      var box = list;
      var top = el.offsetTop - box.offsetTop;
      if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 60) {
        box.scrollTo({ top: top - box.clientHeight / 2, behavior: "smooth" });
      }
    }
  }, 1200);
})();

/* ---------- audio-only mode (يُحفظ الاختيار، والموضع محفوظ أصلًا) ---------- */
(function () {
  var bar = document.getElementById("audio-bar");
  var toggle = document.getElementById("audio-mode");
  if (!bar || !toggle) return;
  var playBtn = document.getElementById("ab-play");
  var nowEl = document.getElementById("ab-now");
  var PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>';
  var PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="5" width="3.6" height="14" rx="1.2"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.2"/></svg>';

  function fmt(s) {
    s = Math.max(0, Math.round(s || 0));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(sec).padStart(2, "0");
  }
  function on() { return document.body.classList.contains("audio-mode"); }
  function paint() {
    bar.hidden = !on();
    toggle.setAttribute("aria-pressed", on() ? "true" : "false");
  }
  function setMode(mode, autoplay) {
    document.body.classList.toggle("audio-mode", mode);
    try { localStorage.setItem("dp.audio", mode ? "1" : "0"); } catch (e) {}
    paint();
    if (mode && autoplay && window.__dpPlay) window.__dpPlay();
  }
  toggle.addEventListener("click", function () { setMode(!on(), true); });
  var exit = document.getElementById("ab-exit");
  if (exit) exit.addEventListener("click", function () { setMode(false, false); });

  if (playBtn) playBtn.addEventListener("click", function () {
    if (window.__dpPlaying && window.__dpPlaying()) { if (window.__dpPause) window.__dpPause(); }
    else if (window.__dpPlay) window.__dpPlay();
    setTimeout(tick, 300);
  });
  var back = document.getElementById("ab-back");
  var fwd = document.getElementById("ab-fwd");
  if (back) back.addEventListener("click", function () { if (window.__dpSeek) window.__dpSeek(Math.max(0, (window.__dpNow ? window.__dpNow() : 0) - 10)); });
  if (fwd) fwd.addEventListener("click", function () { if (window.__dpSeek) window.__dpSeek((window.__dpNow ? window.__dpNow() : 0) + 10); });

  function tick() {
    if (!on()) return;
    if (nowEl && window.__dpNow) nowEl.textContent = fmt(window.__dpNow());
    if (playBtn) playBtn.innerHTML = (window.__dpPlaying && window.__dpPlaying()) ? PAUSE : PLAY;
  }
  setInterval(tick, 1000);
  try { if (localStorage.getItem("dp.audio") === "1") setMode(true, false); } catch (e) {}
  paint();
})();
