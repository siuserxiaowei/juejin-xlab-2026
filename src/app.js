/* 掘金 XLab 2026 深度复盘手册 v3 · 交互层（零依赖） */
(function () {
  "use strict";
  document.documentElement.classList.add("js");
  var WB = window.JUEJIN_WB || {};
  var PREFIX = (WB && WB.storagePrefix) || "juejin-xlab-2026:";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------------- 本机存储：任何损坏数据都回退默认值，绝不中断初始化 ---------------- */
  function load(key, def) {
    try {
      var raw = localStorage.getItem(PREFIX + key);
      if (raw === null) return def;
      return JSON.parse(raw);
    } catch (e) {
      try { localStorage.removeItem(PREFIX + key); } catch (e2) { /* ignore */ }
      return def;
    }
  }
  function loadObj(key) {
    var v = load(key, {});
    if (v && typeof v === "object" && !Array.isArray(v)) return v;
    try { localStorage.removeItem(PREFIX + key); } catch (e) { /* ignore */ }
    return {};
  }
  function save(key, val) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(val)); } catch (e) { /* 隐私模式忽略 */ }
  }
  function safeDecode(s) {
    try { return decodeURIComponent(s); } catch (e) { return s; }
  }
  var toastTimer;
  function toast(msg) {
    var t = $("#toast"); if (!t) return;
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2000);
  }

  /* ---------------- 复制：只有真正成功才提示「已复制」 ---------------- */
  function legacyCopy(text) {
    var ok = false;
    var ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", "");
    ta.style.position = "fixed"; ta.style.top = "0"; ta.style.left = "0"; ta.style.opacity = "0";
    document.body.appendChild(ta);
    var prev = document.activeElement;
    ta.select();
    try { ok = document.execCommand("copy") === true; } catch (e) { ok = false; }
    document.body.removeChild(ta);
    if (prev && prev.focus) { try { prev.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    return ok;
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function copyFeedback(ok, okMsg) {
    toast(ok ? okMsg : "浏览器拒绝了剪贴板，请手动选中文字复制");
    return ok;
  }

  /* ---------------- 顶栏真实高度 → 滚动偏移与吸附位置 ---------------- */
  var topbar = $(".topbar");
  function syncTopH() {
    if (!topbar) return;
    document.documentElement.style.setProperty("--topbar-h", Math.round(topbar.getBoundingClientRect().height) + "px");
  }
  syncTopH();
  if (topbar && window.ResizeObserver) new ResizeObserver(syncTopH).observe(topbar);
  window.addEventListener("resize", syncTopH);

  /* ---------------- 工作台 Tab ---------------- */
  var TAB_KEYS = ["sop", "tpl", "res", "learn"];
  var tabs = $$(".wb-tab");
  function activateTab(key, focus) {
    if (TAB_KEYS.indexOf(key) < 0) key = "sop";
    tabs.forEach(function (t) {
      var on = t.getAttribute("data-tab") === key;
      t.classList.toggle("on", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.setAttribute("tabindex", on ? "0" : "-1");
      if (on && focus) t.focus();
    });
    $$(".wb-pane").forEach(function (p) { p.classList.toggle("on", p.getAttribute("data-pane") === key); });
    save("tab", key);
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { activateTab(t.getAttribute("data-tab")); });
    t.addEventListener("keydown", function (e) {
      var n = null;
      if (e.key === "ArrowRight") n = (i + 1) % tabs.length;
      if (e.key === "ArrowLeft") n = (i - 1 + tabs.length) % tabs.length;
      if (e.key === "Home") n = 0;
      if (e.key === "End") n = tabs.length - 1;
      if (n !== null) { e.preventDefault(); activateTab(tabs[n].getAttribute("data-tab"), true); }
    });
  });
  if (tabs.length) {
    var savedTab = load("tab", "sop");
    activateTab(typeof savedTab === "string" ? savedTab : "sop");
  }

  /* 复习卡片分段 */
  function activateSeg(k) {
    $$(".seg-btn").forEach(function (x) { var on = x.getAttribute("data-seg") === k; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on ? "true" : "false"); });
    $$(".seg-pane").forEach(function (p) { p.classList.toggle("on", p.getAttribute("data-seg-pane") === k); });
  }
  $$(".seg-btn").forEach(function (b) {
    b.addEventListener("click", function () { activateSeg(b.getAttribute("data-seg")); });
  });

  /* 让目标可见：只展开折叠、切换 Tab / 分段；不篡改筛选器隐藏的卡片和表格行 */
  function ensureVisible(el) {
    if (!el || !el.closest) return;
    var pane = el.closest(".wb-pane");
    if (pane && !pane.classList.contains("on")) activateTab(pane.getAttribute("data-pane"));
    var seg = el.closest(".seg-pane");
    if (seg && !seg.classList.contains("on")) activateSeg(seg.getAttribute("data-seg-pane"));
    var d = el.closest("details");
    while (d) { d.open = true; d = d.parentElement && d.parentElement.closest("details"); }
  }
  /* 锚点目标若被筛选器隐藏：先把对应筛选器重置为「全部」，保持芯片、计数与可见集合一致 */
  function revealFiltered(el) {
    var card = el.closest && el.closest(".pb-card, .res-item");
    if (card && card.hidden) {
      if (card.classList.contains("pb-card")) resetFilters(["track", "role"], "#wbSearch", "q"); else resetFilters(["rtrack", "rkind"], "#resSearch", "rq");
    }
    var tr = el.closest && el.closest("tr");
    if (tr && tr.style.display === "none") {
      var wrap = tr.closest(".table-wrap");
      var bar = wrap && wrap.previousElementSibling;
      var inp = bar && bar.classList.contains("tbl-filter") && bar.querySelector("input");
      if (inp) { inp.value = ""; inp.dispatchEvent(new Event("input")); }
    }
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = safeDecode(a.getAttribute("href").slice(1));
    var t = id && document.getElementById(id);
    if (t) { ensureVisible(t); revealFiltered(t); }
  });
  function onHash() {
    var id = safeDecode(location.hash.slice(1));
    var t = id && document.getElementById(id);
    if (t) { ensureVisible(t); revealFiltered(t); requestAnimationFrame(function () { t.scrollIntoView(); }); }
  }
  window.addEventListener("hashchange", onHash);

  /* ---------------- 阅读进度：只统计 15 章正文 ---------------- */
  var chapters = $$(".chapter");
  var mainIds = (WB.chapters || []).filter(function (m) { return m && m.main; }).map(function (m) { return m.id; });
  if (!mainIds.length) mainIds = chapters.map(function (c) { return c.id; });
  var tocItems = {};
  $$(".toc-ch").forEach(function (li) { tocItems[li.getAttribute("data-ch")] = li; });
  var navLinks = $$(".nav a, .mobile-strip a");
  var NAV_GROUP = { ch02: "ch01", ch03: "ch01", ch04: "ch01", ch05: "ch01", ch07: "ch06", ch08: "ch06", ch09: "ch06", ch10: "ch06", ch12: "ch11", ch13: "ch11", ch17: "ch16" };
  var readSet = loadObj("read");
  var progress = $("#progress");
  var toTop = $("#toTop");
  var activeId = null;

  function renderRead() {
    var n = 0;
    mainIds.forEach(function (id) { if (readSet[id]) n++; });
    chapters.forEach(function (c) { if (tocItems[c.id]) tocItems[c.id].classList.toggle("read", !!readSet[c.id]); });
    var label = "正文已读 " + n + " / " + mainIds.length;
    var tr = $("#tocRead"); if (tr) tr.textContent = label;
    var panel = $("#readingPanel");
    if (panel) $$(".rp-item", panel).forEach(function (a) { a.classList.toggle("read", !!readSet[a.getAttribute("data-ch")]); });
    var bar = $("#rpBar"); if (bar) bar.style.width = Math.round(n / Math.max(mainIds.length, 1) * 100) + "%";
    var txt = $("#rpText"); if (txt) txt.textContent = label + " 章";
  }
  function buildReadingPanel() {
    var panel = $("#readingPanel"); if (!panel) return;
    panel.textContent = "";
    (WB.chapters || []).forEach(function (m) {
      if (!m || !m.main || !/^[\w-]+$/.test(String(m.id))) return;
      var a = document.createElement("a");
      a.className = "rp-item"; a.setAttribute("data-ch", m.id); a.setAttribute("href", "#" + m.id);
      a.appendChild(document.createElement("i"));
      var s = document.createElement("span"); s.textContent = String(m.short || m.id); a.appendChild(s);
      panel.appendChild(a);
    });
    var reset = $("#rpReset");
    if (reset) reset.addEventListener("click", function () { readSet = {}; save("read", readSet); renderRead(); toast("阅读记录已清空"); });
  }

  var dwell = {}, maxSeen = {};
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
      // 顶栏主导航按会场区间保持高亮；移动章节条仍精确到章
      var navId = NAV_GROUP[id] || id;
      navLinks.forEach(function (a) {
        var target = a.closest(".nav") ? navId : id;
        a.classList.toggle("on", !!target && a.getAttribute("href") === "#" + target);
      });
      var strip = $(".mobile-strip a.on");
      if (strip && strip.parentNode.scrollTo) strip.parentNode.scrollTo({ left: strip.offsetLeft - 16, behavior: "smooth" });
    }
    if (current) {
      var subs = $$(".toc-ch.active .toc-sub a");
      var on = null;
      subs.forEach(function (a) {
        var t = document.getElementById(a.getAttribute("href").slice(1));
        if (t && t.offsetParent !== null && t.getBoundingClientRect().top < window.innerHeight * 0.35) on = a;
      });
      subs.forEach(function (a) { a.classList.toggle("on", a === on); });
      var r = current.getBoundingClientRect();
      var seen = (window.innerHeight - r.top) / Math.max(r.height, 1);
      maxSeen[current.id] = Math.max(maxSeen[current.id] || 0, seen);
      maybeRead(current.id);
    }
  }
  /* 已读判定：在本章停留累计 ≥ 6 秒，且滚动到章节末尾附近，避免一键跳转时误判 */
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

  /* ---------------- 工作台筛选：SOP / 资源 ---------------- */
  var state = { track: "all", role: "all", q: "", rtrack: "all", rkind: "all", rq: "" };
  var grid = $("#pbGrid");
  function filterPB() {
    if (!grid) return;
    var shown = 0, q = state.q.toLowerCase(), cards = $$(".pb-card", grid);
    cards.forEach(function (c) {
      var okT = state.track === "all" || c.getAttribute("data-track") === state.track;
      var okR = state.role === "all" || (" " + c.getAttribute("data-roles") + " ").indexOf(" " + state.role + " ") > -1;
      var okQ = !q || c.textContent.toLowerCase().indexOf(q) > -1;
      var ok = okT && okR && okQ;
      c.hidden = !ok; if (ok) shown++;
    });
    var cnt = $("#wbCount"); if (cnt) cnt.textContent = "显示 " + shown + " / " + cards.length + " 条";
    var empty = $("#wbEmpty"); if (empty) empty.classList.toggle("show", shown === 0);
  }
  var resGrid = $("#resGrid");
  function filterRes() {
    if (!resGrid) return;
    var shown = 0, q = state.rq.toLowerCase(), items = $$(".res-item", resGrid);
    items.forEach(function (a) {
      var okT = state.rtrack === "all" || (" " + a.getAttribute("data-tracks") + " ").indexOf(" " + state.rtrack + " ") > -1;
      var kind = a.querySelector(".res-kind");
      var okK = state.rkind === "all" || (kind && kind.textContent === state.rkind);
      var okQ = !q || (a.getAttribute("data-search") || "").indexOf(q) > -1 || a.textContent.toLowerCase().indexOf(q) > -1;
      var ok = okT && okK && okQ;
      a.hidden = !ok; if (ok) shown++;
    });
    var cnt = $("#resCount"); if (cnt) cnt.textContent = "显示 " + shown + " / " + items.length + " 条";
    var empty = $("#resEmpty"); if (empty) empty.classList.toggle("show", shown === 0);
  }
  function setChip(kind, value) {
    state[kind] = value;
    $$('[data-filter="' + kind + '"]').forEach(function (b) {
      var on = b.getAttribute("data-value") === value; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  function resetFilters(kinds, inputSel, qKey) {
    kinds.forEach(function (k) { setChip(k, "all"); });
    var inp = $(inputSel); if (inp) inp.value = "";
    state[qKey] = "";
    filterPB(); filterRes();
  }
  $$("[data-filter]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      setChip(btn.getAttribute("data-filter"), btn.getAttribute("data-value"));
      filterPB(); filterRes();
    });
  });
  var wbSearch = $("#wbSearch");
  if (wbSearch) wbSearch.addEventListener("input", function () { state.q = wbSearch.value.trim(); filterPB(); });
  var resSearch = $("#resSearch");
  if (resSearch) resSearch.addEventListener("input", function () { state.rq = resSearch.value.trim(); filterRes(); });
  filterPB(); filterRes();

  /* ---------------- 大表筛选（勘误 128 条 / 资源 152 条） ---------------- */
  var tableFilters = [];
  $$(".table-wrap[data-filterable]").forEach(function (wrap, n) {
    var rows = $$("tbody tr", wrap);
    var bar = document.createElement("div");
    bar.className = "tbl-filter";
    var input = document.createElement("input");
    input.type = "search"; input.id = "tblFilter" + n;
    input.placeholder = "筛选这张表，例如 MoonBit / 周琪 / github";
    input.setAttribute("aria-label", "筛选表格");
    var label = document.createElement("span");
    label.textContent = rows.length + " 行";
    bar.appendChild(input); bar.appendChild(label);
    wrap.parentNode.insertBefore(bar, wrap);
    function apply() {
      var q = input.value.trim().toLowerCase(), shown = 0;
      rows.forEach(function (tr) {
        var ok = !q || tr.textContent.toLowerCase().indexOf(q) > -1;
        tr.style.display = ok ? "" : "none"; if (ok) shown++;
      });
      label.textContent = (q ? shown + " / " : "") + rows.length + " 行";
    }
    input.addEventListener("input", apply);
    tableFilters.push(apply);
  });
  function reapplyFilters() {
    filterPB(); filterRes();
    tableFilters.forEach(function (f) { f(); });
  }

  /* ---------------- 全站关键词高亮检索（尊重当前筛选，不揭开被筛掉的条目） ---------------- */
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
  function filteredOut(p) {
    if (p.closest("[hidden]")) return true;
    var tr = p.closest("tr");
    return !!(tr && tr.style.display === "none");
  }
  function runSearch(q) {
    clearMarks();
    q = (q || "").trim();
    var cjk = /[\u4e00-\u9fff]/.test(q);
    if (!q || (!cjk && q.length < 2)) { if (hud) hud.hidden = true; reapplyFilters(); return; }
    var lower = q.toLowerCase();
    var walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (!n.nodeValue || n.nodeValue.toLowerCase().indexOf(lower) < 0) return NodeFilter.FILTER_REJECT;
        var p = n.parentNode, tag = p && p.nodeName;
        if (!p || tag === "SCRIPT" || tag === "STYLE" || tag === "MARK" || tag === "BUTTON" || tag === "OPTION") return NodeFilter.FILTER_REJECT;
        if (p.closest("svg") || filteredOut(p)) return NodeFilter.FILTER_REJECT;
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
    ensureVisible(m);
    m.scrollIntoView({ block: "center", behavior: "smooth" });
    countEl.textContent = (cur + 1) + " / " + marks.length + " 处";
  }
  function clearSearch(blurEl) {
    inputs.forEach(function (i) { i.value = ""; });
    clearTimeout(searchTimer);
    runSearch("");
    if (blurEl) blurEl.blur();
  }
  inputs.forEach(function (inp) {
    inp.addEventListener("input", function () {
      var v = inp.value;
      inputs.forEach(function (o) { if (o !== inp) o.value = v; });
      clearTimeout(searchTimer); searchTimer = setTimeout(function () { runSearch(v); }, 260);
    });
    inp.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); if (marks.length) go(cur + (e.shiftKey ? -1 : 1)); else runSearch(inp.value); }
      if (e.key === "Escape") { e.preventDefault(); clearSearch(inp); }
    });
  });
  var bind = function (id, fn) { var el = $(id); if (el) el.addEventListener("click", fn); };
  bind("#searchNext", function () { go(cur + 1); });
  bind("#searchPrev", function () { go(cur - 1); });
  bind("#searchClear", function () { clearSearch(); });
  document.addEventListener("keydown", function (e) {
    var tag = (document.activeElement && document.activeElement.tagName) || "";
    if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && !lbOpen && !(deckDialog && deckDialog.open)) {
      e.preventDefault();
      var target = window.innerWidth > 1100 ? $("#searchInput") : $("#searchInputMobile");
      if (target === $("#searchInputMobile")) $("#mobileSearch").classList.add("open");
      if (target) target.focus();
    }
  });
  bind("#searchToggle", function () {
    var box = $("#mobileSearch"); box.classList.toggle("open");
    if (box.classList.contains("open")) $("#searchInputMobile").focus();
    syncTopH();
  });

  /* ---------------- SOP / 代码 / 模板复制 ---------------- */
  function sopText(p) {
    return ("【" + p.id + "】" + p.title + "\n为什么：" + p.why + "\n" +
      p.steps.map(function (s, i) { return (i + 1) + ". " + s; }).join("\n") +
      "\n验收：" + p.metric + "\n出处：" + p.source + "（掘金 XLab 2026 深度复盘）").replace(/\*\*/g, "");
  }
  function findPB(id) { return (WB.playbook || []).filter(function (x) { return x.id === id; })[0]; }
  $$(".pb-copy").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var p = findPB(btn.getAttribute("data-copy")); if (!p) return;
      copyText(sopText(p)).then(function (ok) { copyFeedback(ok, "已复制 " + p.id + " 的 SOP"); });
    });
  });
  bind("#wbCopyAll", function () {
    var list = $$(".pb-card", grid).filter(function (c) { return !c.hidden; }).map(function (c) { return findPB(c.id); }).filter(Boolean);
    if (!list.length) { toast("当前筛选没有 SOP"); return; }
    copyText(list.map(sopText).join("\n\n")).then(function (ok) { copyFeedback(ok, "已复制 " + list.length + " 条 SOP"); });
  });
  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest("[data-code-copy]");
    if (!btn) return;
    var code = btn.closest(".code-block").querySelector("pre code");
    copyText(code.textContent).then(function (ok) {
      if (!copyFeedback(ok, "代码已复制")) return;
      btn.textContent = "已复制"; btn.classList.add("done");
      setTimeout(function () { btn.textContent = "复制代码"; btn.classList.remove("done"); }, 1600);
    });
  });
  $$(".tpl-copy").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var id = btn.getAttribute("data-tpl");
      var t = (WB.templates || []).filter(function (x) { return x.id === id; })[0];
      var text;
      if (t) {
        text = "# " + t.name + "\n# " + (t.summary || "") + "\n# 出处：" + (t.source || "") + "（掘金 XLab 2026 深度复盘）\n\n" +
          t.snippets.map(function (s) { return "```" + (s.language || "") + "\n" + s.code.replace(/\s+$/, "") + "\n```"; }).join("\n\n");
      } else {
        text = $$("pre code", btn.closest(".tpl-card")).map(function (c) { return c.textContent; }).join("\n\n");
      }
      copyText(text).then(function (ok) { copyFeedback(ok, "已复制整套模板 " + id); });
    });
  });

  /* ---------------- 可勾选清单（本机保存，同名勾选项多处同步） ---------------- */
  var checks = loadObj("checks");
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
      $$("input[data-check]").forEach(function (o) { if (o.getAttribute("data-check") === id) o.checked = box.checked; });
      save("checks", checks); updateActProgress();
    });
  });
  updateActProgress();

  /* 课件只加载官方文档。飞书负责附件预览、访问权限和翻页。 */
  var deckDialog = $("#deckDialog");
  if (deckDialog && typeof deckDialog.showModal === "function") {
    var deckStage = $("#deckStage"), deckReader = $("#deckReader");
    var deckFull = $("#deckFull"), deckExternal = $("#deckExternal");
    var deckReturn;
    $$(".deck-view").forEach(function (button) {
      button.hidden = false;
      button.addEventListener("click", function () {
        var row = button.closest(".deck-actions");
        var url = $(".deck-source", row).href;
        var title = row.getAttribute("data-title");
        deckReturn = button;
        $("#deckTitle").textContent = title;
        deckExternal.href = url;
        var frame = document.createElement("iframe");
        frame.title = "飞书原版 PPT · " + title;
        frame.referrerPolicy = "no-referrer";
        frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox");
        frame.allowFullscreen = true;
        frame.src = url;
        deckStage.replaceChildren(frame);
        document.body.classList.add("deck-open");
        deckDialog.showModal();
      });
    });
    bind("#deckBack", function () { deckDialog.close(); });
    deckDialog.addEventListener("close", function () {
      if (document.fullscreenElement === deckReader) document.exitFullscreen().catch(function () {});
      deckDialog.classList.remove("deck-expanded");
      deckFull.textContent = "全屏";
      deckStage.replaceChildren();
      deckExternal.removeAttribute("href");
      document.body.classList.remove("deck-open");
      if (deckReturn) deckReturn.focus({ preventScroll: true });
    });
    if (document.fullscreenEnabled && deckReader.requestFullscreen) {
      deckFull.hidden = false;
      deckFull.addEventListener("click", function () {
        if (deckDialog.classList.contains("deck-expanded")) {
          deckDialog.classList.remove("deck-expanded");
          deckFull.textContent = "全屏";
        } else if (document.fullscreenElement) {
          document.exitFullscreen().catch(function () {});
        } else {
          deckReader.requestFullscreen().catch(function () {
            // 部分浏览器允许查询全屏能力，但会拒绝实际请求。
            if (!deckDialog.open) return;
            deckDialog.classList.add("deck-expanded");
            deckFull.textContent = "还原窗口";
          });
        }
      });
      document.addEventListener("fullscreenchange", function () {
        deckFull.textContent = document.fullscreenElement === deckReader ? "退出全屏" : "全屏";
      });
    }
  }

  /* ---------------- 灯箱：现场图 / 原生架构图 ---------------- */
  var lb = $("#lightbox"), lbStage = $("#lbStage"), lbCap = $("#lbCap"), lbCount = $("#lbCount");
  var gallery = $$("img[data-lightbox]");
  var svgFigs = $$(".svg-diagram");
  var lbMode = null, lbIndex = -1, lbOpen = false, lbReturn = null;
  function figCaption(img) {
    var fig = img.closest("figure");
    var cap = fig && fig.querySelector("figcaption");
    return (cap && cap.textContent.trim()) || img.getAttribute("alt") || "";
  }
  function showOpen(trigger) {
    if (!lb) return;
    if (!lbOpen) lbReturn = trigger || document.activeElement;
    lb.hidden = false; lbOpen = true; document.body.classList.add("lb-open");
    if (lbMode === "svg") fitSvg();
    var c = $("#lbClose"); if (c) c.focus({ preventScroll: true });
  }
  function fitImage(big) {
    /* 高清图按视口等比适配，最多放大 2 倍，避免过度拉伸 */
    var nw = big.naturalWidth, nh = big.naturalHeight;
    if (!nw || !nh) return;
    var sw = lbStage.clientWidth, sh = lbStage.clientHeight;
    var scale = Math.min(2, sw / nw, sh / nh);
    big.style.width = Math.round(nw * scale) + "px";
    big.style.height = Math.round(nh * scale) + "px";
  }
  function showImg(i) {
    lbMode = "img";
    lbIndex = (i + gallery.length) % gallery.length;
    var img = gallery[lbIndex];
    lbStage.textContent = "";
    var big = document.createElement("img");
    big.alt = img.alt || ""; big.decoding = "async";
    big.addEventListener("load", function () { fitImage(big); });
    big.src = img.currentSrc || img.src;
    lbStage.appendChild(big);
    if (big.complete) fitImage(big);
    lbCap.textContent = figCaption(img);
    lbCount.textContent = (lbIndex + 1) + " / " + gallery.length;
    lb.classList.toggle("single", gallery.length < 2);
  }
  function cloneSvg(svg) {
    /* 克隆时给所有 id 加 lb- 前缀并同步改写 url(#) / href / aria 引用，灯箱内 marker 箭头自包含 */
    var clone = svg.cloneNode(true);
    var map = {};
    $$("[id]", clone).forEach(function (n) { var o = n.id; map[o] = "lb-" + o; n.id = map[o]; });
    $$("*", clone).concat([clone]).forEach(function (n) {
      Array.prototype.slice.call(n.attributes).forEach(function (at) {
        var v = at.value, nv = v;
        if (v.indexOf("url(#") > -1) nv = v.replace(/url\(#([^)]+)\)/g, function (m, id) { return map[id] ? "url(#" + map[id] + ")" : m; });
        if ((at.name === "href" || at.name === "xlink:href") && v.charAt(0) === "#" && map[v.slice(1)]) nv = "#" + map[v.slice(1)];
        if (at.name === "aria-labelledby" || at.name === "aria-describedby") nv = v.split(/\s+/).map(function (id) { return map[id] || id; }).join(" ");
        if (nv !== v) n.setAttribute(at.name, nv);
      });
    });
    return clone;
  }
  // 桌面端：按灯箱可用高度等比缩放整张 SVG，避免 1280×720 等笔记本视口下底部被裁切
  function fitSvg(box) {
    box = box || $(".lb-svg", lbStage);
    if (!box) return;
    var el = box.querySelector("svg");
    box.style.width = "";
    if (!el || window.innerWidth < 760) return;
    var vb = el.viewBox && el.viewBox.baseVal;
    if (!vb || !vb.width || !vb.height) return;
    var pad = 24;
    var availW = Math.min(1100, lbStage.clientWidth) - pad;
    var availH = lbStage.clientHeight - pad;
    if (availW <= 0 || availH <= 0) return;
    var w = Math.min(availW, availH * vb.width / vb.height);
    box.style.width = Math.floor(w + pad) + "px";
  }
  function showSvg(i) {
    lbMode = "svg";
    lbIndex = (i + svgFigs.length) % svgFigs.length;
    var fig = svgFigs[lbIndex];
    var svg = fig.querySelector("svg");
    lbStage.textContent = "";
    var box = document.createElement("div"); box.className = "lb-svg";
    box.appendChild(cloneSvg(svg));
    lbStage.appendChild(box);
    var cap = fig.querySelector(".fig-text");
    var capB = cap && cap.querySelector("b");
    var capTitle = capB ? capB.textContent.trim() : "";
    var capAll = cap ? cap.textContent.trim() : "";
    var capBody = capTitle && capAll.indexOf(capTitle) === 0 ? capAll.slice(capTitle.length).trim() : "";
    var capText = capTitle && capBody ? capTitle + " · " + capBody : capAll;
    lbCap.textContent = capText + (window.innerWidth < 760 ? "（可左右滑动查看原尺寸文字）" : "");
    lbCount.textContent = "图 " + (lbIndex + 1) + " / " + svgFigs.length;
    lb.classList.toggle("single", svgFigs.length < 2);
    fitSvg(box);
  }
  function step(d) {
    if (lbMode === "img") showImg(lbIndex + d);
    else if (lbMode === "svg") showSvg(lbIndex + d);
  }
  function closeLb() {
    if (!lbOpen) return;
    lb.hidden = true; lbOpen = false; lbMode = null; document.body.classList.remove("lb-open");
    lbStage.textContent = "";
    var back = lbReturn; lbReturn = null;
    if (back && back.focus && document.contains(back)) { try { back.focus({ preventScroll: true }); } catch (e) { back.focus(); } }
  }
  document.addEventListener("click", function (e) {
    if (lbOpen) return;
    var img = e.target.closest && e.target.closest("img[data-lightbox]");
    if (img) { e.preventDefault(); var i = gallery.indexOf(img); if (i > -1) { showImg(i); showOpen(img); } return; }
    var z = e.target.closest && e.target.closest(".svg-zoom, .svg-frame");
    if (z) {
      var fig = z.closest(".svg-diagram"); var k = svgFigs.indexOf(fig);
      var trigger = z.classList.contains("svg-zoom") ? z : fig.querySelector(".svg-zoom");
      if (k > -1) { showSvg(k); showOpen(trigger); }
    }
  });
  gallery.forEach(function (img) {
    img.setAttribute("tabindex", "0");
    img.setAttribute("role", "button");
    img.setAttribute("aria-label", "放大查看：" + (img.alt || "现场图"));
    img.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); var i = gallery.indexOf(img); showImg(i); showOpen(img); }
    });
  });
  if (lb) {
    lb.addEventListener("click", function (e) {
      if (e.target === lb || e.target === lbStage || (e.target.classList && e.target.classList.contains("lb-bar"))) closeLb();
    });
    bind("#lbClose", closeLb);
    bind("#lbPrev", function () { step(-1); });
    bind("#lbNext", function () { step(1); });
    window.addEventListener("resize", function () { if (lbOpen && lbMode === "img") { var b = $("img", lbStage); if (b) fitImage(b); } else if (lbOpen && lbMode === "svg") fitSvg(); });
    document.addEventListener("keydown", function (e) {
      if (!lbOpen) return;
      if (e.key === "Escape") { e.preventDefault(); closeLb(); }
      else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
      else if (e.key === "Tab") {
        var f = $$("button", lb).filter(function (b) { return b.offsetParent !== null; });
        if (!f.length) return;
        var idx = f.indexOf(document.activeElement);
        e.preventDefault();
        f[(idx + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    });
  }

  /* ---------------- v3.2 · 三主题（明 / 纸 / 暗）+ 星尘粒子氛围 ---------------- */
  var root = document.documentElement;
  var THEMES = ["light", "sepia", "dark"];
  var THEME_NAME = { light: "极光明昼", sepia: "暖杏纸质", dark: "深空峰会夜" };
  var THEME_COLOR = { light: "#f5f7fc", sepia: "#f3ebdc", dark: "#070b18" };
  var reduceMQ = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  function rawSet(k, v) { try { localStorage.setItem(PREFIX + k, v); } catch (e) { /* 隐私模式忽略 */ } }
  function applyTheme(t, announce) {
    if (THEMES.indexOf(t) < 0) t = "dark";
    root.setAttribute("data-theme", t);
    $$("[data-theme-set]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-theme-set") === t ? "true" : "false"); });
    var meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", THEME_COLOR[t]);
    if (announce) toast("已切换：" + THEME_NAME[t]);
    if (dust) dust.recolor();
  }
  function applyFx(on, announce) {
    root.setAttribute("data-fx", on ? "on" : "off");
    var b = $("#fxToggle");
    if (b) { b.setAttribute("aria-pressed", on ? "true" : "false"); b.title = "星尘粒子氛围：" + (on ? "开" : "关"); }
    if (dust) { if (on) dust.start(); else dust.stop(); }
    if (announce) toast(on ? "星尘氛围已开启" : "星尘氛围已关闭");
  }

  /* 轻量星尘连线层：低密度、≤30fps、页面隐藏即暂停、尊重减少动态效果 */
  var dust = (function () {
    var cv = $("#atmoDust");
    if (!cv || !cv.getContext) return null;
    var ctx = cv.getContext("2d");
    var W = 0, H = 0, dpr = 1, pts = [], raf = 0, last = 0, running = false;
    var star = "120,170,255", link = "90,150,255", warm = "245,180,80";
    function recolor() {
      var cs = getComputedStyle(root);
      star = (cs.getPropertyValue("--dust-star") || star).trim() || star;
      link = (cs.getPropertyValue("--dust-link") || link).trim() || link;
      warm = (cs.getPropertyValue("--dust-warm") || warm).trim() || warm;
      if (!running) draw();
    }
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cv.style.width = W + "px"; cv.style.height = H + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.max(18, Math.min(64, Math.round(W * H / 24000)));
      while (pts.length < n) pts.push(spawn());
      pts.length = n;
    }
    function spawn() {
      return { x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .16, vy: (Math.random() - .5) * .12 - .03,
        r: Math.random() * 1.3 + .4, a: Math.random() * .5 + .25, w: Math.random() < .14, ph: Math.random() * 6.28 };
    }
    function draw(t) {
      ctx.clearRect(0, 0, W, H);
      var i, j, p, q, dx, dy, d2, max = 118 * 118;
      for (i = 0; i < pts.length; i++) {
        p = pts[i];
        for (j = i + 1; j < pts.length; j++) {
          q = pts[j]; dx = p.x - q.x; dy = p.y - q.y; d2 = dx * dx + dy * dy;
          if (d2 < max) {
            ctx.strokeStyle = "rgba(" + link + "," + ((1 - d2 / max) * .16).toFixed(3) + ")";
            ctx.lineWidth = .6; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
          }
        }
      }
      for (i = 0; i < pts.length; i++) {
        p = pts[i];
        var tw = t ? (.72 + .28 * Math.sin(t / 1400 + p.ph)) : 1;
        ctx.fillStyle = "rgba(" + (p.w ? warm : star) + "," + (p.a * tw).toFixed(3) + ")";
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
      }
    }
    function step(t) {
      if (!running) return;
      raf = requestAnimationFrame(step);
      if (t - last < 33) return; // ≈30fps 上限
      last = t;
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        p.x += p.vx; p.y += p.vy;
        if (p.x < -10) p.x = W + 10; else if (p.x > W + 10) p.x = -10;
        if (p.y < -10) p.y = H + 10; else if (p.y > H + 10) p.y = -10;
      }
      draw(t);
    }
    function start() {
      if (running || document.hidden || (reduceMQ && reduceMQ.matches)) return;
      running = true; last = 0; raf = requestAnimationFrame(step);
    }
    function stop() { running = false; cancelAnimationFrame(raf); }
    resize(); recolor();
    var rT = 0;
    window.addEventListener("resize", function () { clearTimeout(rT); rT = setTimeout(function () { resize(); if (!running) draw(); }, 160); });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) stop(); else if (root.getAttribute("data-fx") === "on") start();
    });
    return { start: start, stop: stop, recolor: recolor };
  })();

  $$("[data-theme-set]").forEach(function (b) {
    b.addEventListener("click", function () {
      var t = b.getAttribute("data-theme-set");
      rawSet("theme", t); applyTheme(t, true);
    });
  });
  var fxBtn = $("#fxToggle");
  if (fxBtn) fxBtn.addEventListener("click", function () {
    var on = root.getAttribute("data-fx") !== "on";
    if (on && reduceMQ && reduceMQ.matches) { toast("系统已开启「减少动态效果」，星尘保持关闭"); return; }
    rawSet("fx", on ? "on" : "off"); applyFx(on, true);
  });
  if (reduceMQ) {
    var onRM = function () { if (reduceMQ.matches) applyFx(false); };
    if (reduceMQ.addEventListener) reduceMQ.addEventListener("change", onRM); else if (reduceMQ.addListener) reduceMQ.addListener(onRM);
  }
  applyTheme(root.getAttribute("data-theme") || "dark");
  applyFx(root.getAttribute("data-fx") === "on" && !(reduceMQ && reduceMQ.matches));

  buildReadingPanel();
  renderRead();
  if (location.hash) onHash();
  onScroll();
})();
