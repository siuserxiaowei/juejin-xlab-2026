/* 掘金 XLab 2026 深度复盘手册 · 交互层（零依赖） */
(function () {
  "use strict";
  var WB = window.JUEJIN_WB || { storagePrefix: "juejin-xlab-2026:", chapters: [], playbook: [] };
  var PREFIX = WB.storagePrefix || "juejin-xlab-2026:";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function load(key, def) {
    try { var v = localStorage.getItem(PREFIX + key); return v ? JSON.parse(v) : def; } catch (e) { return def; }
  }
  function save(key, val) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(val)); } catch (e) { /* 隐私模式忽略 */ }
  }
  var toastTimer;
  function toast(msg) {
    var t = $("#toast"); if (!t) return;
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove("show"); }, 1800);
  }

  /* ---------------- 阅读进度 · 章节高亮 · 已读记录 ---------------- */
  var chapters = $$(".chapter");
  var tocItems = {};
  $$(".toc-ch").forEach(function (li) { tocItems[li.getAttribute("data-ch")] = li; });
  var navLinks = $$(".nav a, .mobile-strip a");
  var readSet = load("read", {});
  var progress = $("#progress");
  var toTop = $("#toTop");
  var activeId = null;

  function renderRead() {
    var n = 0;
    chapters.forEach(function (c) {
      var done = !!readSet[c.id];
      if (done) n++;
      if (tocItems[c.id]) tocItems[c.id].classList.toggle("read", done);
    });
    var tr = $("#tocRead"); if (tr) tr.textContent = "已读 " + n + " / " + chapters.length + " 章";
    var panel = $("#readingPanel");
    if (panel) {
      $$(".rp-item", panel).forEach(function (a) { a.classList.toggle("read", !!readSet[a.getAttribute("data-ch")]); });
      var bar = $("#rpBar"); if (bar) bar.style.width = Math.round(n / chapters.length * 100) + "%";
      var txt = $("#rpText"); if (txt) txt.textContent = "已读 " + n + " / " + chapters.length + " 章";
    }
  }

  function buildReadingPanel() {
    var panel = $("#readingPanel"); if (!panel) return;
    panel.innerHTML = chapters.map(function (c) {
      var meta = (WB.chapters || []).filter(function (m) { return m.id === c.id; })[0] || {};
      return '<a class="rp-item" data-ch="' + c.id + '" href="#' + c.id + '"><i></i><span>' + (meta.short || c.id) + "</span></a>";
    }).join("");
    var reset = $("#rpReset");
    if (reset) reset.addEventListener("click", function () { readSet = {}; save("read", readSet); renderRead(); toast("阅读记录已清空"); });
  }

  function onScroll() {
    var doc = document.documentElement;
    var max = doc.scrollHeight - window.innerHeight;
    var y = window.scrollY || doc.scrollTop;
    if (progress) progress.style.width = (max > 0 ? Math.min(100, y / max * 100) : 0) + "%";
    if (toTop) toTop.classList.toggle("show", y > 900);

    var probe = y + window.innerHeight * 0.3;
    var current = null;
    for (var i = 0; i < chapters.length; i++) {
      if (chapters[i].offsetTop <= probe) current = chapters[i]; else break;
    }
    var id = current ? current.id : null;
    if (id !== activeId) {
      activeId = id;
      Object.keys(tocItems).forEach(function (k) { tocItems[k].classList.toggle("active", k === id); });
      navLinks.forEach(function (a) { a.classList.toggle("on", id && a.getAttribute("href") === "#" + id); });
      var strip = $(".mobile-strip a.on");
      if (strip && strip.parentNode.scrollTo) strip.parentNode.scrollTo({ left: strip.offsetLeft - 16, behavior: "smooth" });
    }
    if (current) {
      var subs = $$(".toc-ch.active .toc-sub a");
      var on = null;
      subs.forEach(function (a) {
        var t = document.getElementById(a.getAttribute("href").slice(1));
        if (t && t.getBoundingClientRect().top < window.innerHeight * 0.35) on = a;
      });
      subs.forEach(function (a) { a.classList.toggle("on", a === on); });
      var r = current.getBoundingClientRect();
      var seen = (window.innerHeight - r.top) / Math.max(r.height, 1);
      maxSeen[current.id] = Math.max(maxSeen[current.id] || 0, seen);
      maybeRead(current.id);
    }
  }
  /* 已读判定：在本章停留累计 ≥ 6 秒，且滚动到章节末尾附近，避免一键跳转时误判 */
  var dwell = {}, maxSeen = {};
  function maybeRead(id) {
    if (readSet[id] || (dwell[id] || 0) < 6 || (maxSeen[id] || 0) < 0.85) return;
    readSet[id] = Date.now(); save("read", readSet); renderRead();
  }
  setInterval(function () {
    if (activeId && !document.hidden) { dwell[activeId] = (dwell[activeId] || 0) + 1; maybeRead(activeId); }
  }, 1000);
  var ticking = false;
  window.addEventListener("scroll", function () {
    if (!ticking) { ticking = true; requestAnimationFrame(function () { onScroll(); ticking = false; }); }
  }, { passive: true });
  window.addEventListener("resize", onScroll);
  if (toTop) toTop.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });

  /* ---------------- 全站关键词高亮检索 ---------------- */
  var content = $(".content");
  var marks = [], cur = -1, searchTimer;
  var hud = $("#searchHud"), countEl = $("#searchCount");
  var inputs = [$("#searchInput"), $("#searchInputMobile")].filter(Boolean);

  function clearMarks() {
    marks.forEach(function (m) {
      var p = m.parentNode; if (!p) return;
      p.replaceChild(document.createTextNode(m.textContent), m);
      p.normalize();
    });
    marks = []; cur = -1;
  }
  function runSearch(q) {
    clearMarks();
    q = (q || "").trim();
    var cjk = /[\u4e00-\u9fff]/.test(q);
    if (!q || (!cjk && q.length < 2)) { if (hud) hud.hidden = true; return; }
    var lower = q.toLowerCase();
    var walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (!n.nodeValue || n.nodeValue.toLowerCase().indexOf(lower) < 0) return NodeFilter.FILTER_REJECT;
        var tag = n.parentNode && n.parentNode.nodeName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "MARK" || tag === "BUTTON") return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [], node;
    while ((node = walker.nextNode())) nodes.push(node);
    nodes.forEach(function (n) {
      if (marks.length > 800) return;
      var text = n.nodeValue, low = text.toLowerCase(), idx = 0, pos, frag = document.createDocumentFragment();
      while ((pos = low.indexOf(lower, idx)) > -1) {
        frag.appendChild(document.createTextNode(text.slice(idx, pos)));
        var m = document.createElement("mark"); m.className = "sh"; m.textContent = text.slice(pos, pos + q.length);
        frag.appendChild(m); marks.push(m); idx = pos + q.length;
      }
      frag.appendChild(document.createTextNode(text.slice(idx)));
      n.parentNode.replaceChild(frag, n);
    });
    if (hud) hud.hidden = false;
    if (!marks.length) { countEl.textContent = "未找到「" + q + "」"; return; }
    go(0);
  }
  function go(i) {
    if (!marks.length) return;
    if (cur > -1 && marks[cur]) marks[cur].classList.remove("cur");
    cur = (i + marks.length) % marks.length;
    var m = marks[cur];
    m.classList.add("cur");
    var d = m.closest("details");
    while (d) { d.open = true; d = d.parentElement && d.parentElement.closest("details"); }
    var card = m.closest(".pb-card");
    if (card && card.hidden) card.hidden = false;
    m.scrollIntoView({ block: "center", behavior: "smooth" });
    countEl.textContent = (cur + 1) + " / " + marks.length + " 处";
  }
  inputs.forEach(function (inp) {
    inp.addEventListener("input", function () {
      var v = inp.value;
      inputs.forEach(function (o) { if (o !== inp) o.value = v; });
      clearTimeout(searchTimer); searchTimer = setTimeout(function () { runSearch(v); }, 260);
    });
    inp.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); if (marks.length) go(cur + (e.shiftKey ? -1 : 1)); else runSearch(inp.value); }
      if (e.key === "Escape") { inp.value = ""; runSearch(""); inp.blur(); }
    });
  });
  var bind = function (id, fn) { var el = $(id); if (el) el.addEventListener("click", fn); };
  bind("#searchNext", function () { go(cur + 1); });
  bind("#searchPrev", function () { go(cur - 1); });
  bind("#searchClear", function () { inputs.forEach(function (i) { i.value = ""; }); runSearch(""); });
  document.addEventListener("keydown", function (e) {
    var tag = (document.activeElement && document.activeElement.tagName) || "";
    if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA") {
      e.preventDefault();
      var target = window.innerWidth > 1100 ? $("#searchInput") : $("#searchInputMobile");
      if (target === $("#searchInputMobile")) $("#mobileSearch").classList.add("open");
      if (target) target.focus();
    }
  });
  bind("#searchToggle", function () {
    var box = $("#mobileSearch"); box.classList.toggle("open");
    if (box.classList.contains("open")) $("#searchInputMobile").focus();
  });

  /* ---------------- 学习工作台：SOP 筛选 ---------------- */
  var grid = $("#pbGrid");
  var state = { track: "all", role: "all", q: "" };
  function filterPB() {
    if (!grid) return;
    var shown = 0, q = state.q.toLowerCase();
    $$(".pb-card", grid).forEach(function (c) {
      var okT = state.track === "all" || c.getAttribute("data-track") === state.track;
      var okR = state.role === "all" || (" " + c.getAttribute("data-roles") + " ").indexOf(" " + state.role + " ") > -1;
      var okQ = !q || c.textContent.toLowerCase().indexOf(q) > -1;
      var ok = okT && okR && okQ;
      c.hidden = !ok; if (ok) shown++;
    });
    var cnt = $("#wbCount"); if (cnt) cnt.textContent = "显示 " + shown + " / " + $$(".pb-card", grid).length + " 条";
    var empty = $("#wbEmpty"); if (empty) empty.classList.toggle("show", shown === 0);
  }
  $$("[data-filter]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var kind = btn.getAttribute("data-filter");
      state[kind] = btn.getAttribute("data-value");
      $$('[data-filter="' + kind + '"]').forEach(function (b) { b.classList.toggle("on", b === btn); });
      filterPB();
    });
  });
  var wbSearch = $("#wbSearch");
  if (wbSearch) wbSearch.addEventListener("input", function () { state.q = wbSearch.value.trim(); filterPB(); });
  filterPB();

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve) {
      var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch (e) { /* ignore */ }
      document.body.removeChild(ta); resolve();
    });
  }
  $$(".pb-copy").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var id = btn.getAttribute("data-copy");
      var p = (WB.playbook || []).filter(function (x) { return x.id === id; })[0];
      if (!p) return;
      var text = "【" + p.id + "】" + p.title + "\n为什么：" + p.why + "\n" +
        p.steps.map(function (s, i) { return (i + 1) + ". " + s; }).join("\n") +
        "\n验收：" + p.metric + "\n出处：" + p.source + "（掘金 XLab 2026 深度复盘）";
      copyText(text.replace(/\*\*/g, "")).then(function () { toast("已复制 " + p.id + " 的 SOP"); });
    });
  });

  /* ---------------- 可勾选清单（本机保存） ---------------- */
  var checks = load("checks", {});
  function updateActProgress() {
    $$(".act-block").forEach(function (b) {
      var boxes = $$("input[type=checkbox]", b);
      var done = boxes.filter(function (x) { return x.checked; }).length;
      var el = $(".act-progress", b);
      if (el) el.textContent = (boxes.length ? Math.round(done / boxes.length * 100) : 0) + "% · " + done + "/" + boxes.length;
    });
  }
  $$("input[data-check]").forEach(function (box) {
    var id = box.getAttribute("data-check");
    box.checked = !!checks[id];
    box.addEventListener("change", function () {
      if (box.checked) checks[id] = 1; else delete checks[id];
      save("checks", checks); updateActProgress();
    });
  });
  updateActProgress();

  /* ---------------- 勘误词典筛选 ---------------- */
  var ef = $("#errataFilter");
  if (ef) {
    ef.addEventListener("input", function () {
      var q = ef.value.trim().toLowerCase(), n = 0;
      $$("table.errata tbody tr").forEach(function (tr) {
        var ok = !q || tr.textContent.toLowerCase().indexOf(q) > -1;
        tr.style.display = ok ? "" : "none"; if (ok) n++;
      });
      $("#errataCount").textContent = n + " 组";
    });
  }

  /* ---------------- 附录：全部展开 ---------------- */
  bind("#foldAll", function () {
    var folds = $$("details.fold");
    var open = folds.some(function (d) { return !d.open; });
    folds.forEach(function (d) { d.open = open; });
    this.textContent = open ? "全部收起" : "全部展开";
  });

  buildReadingPanel();
  renderRead();
  onScroll();
})();
