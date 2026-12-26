/* 掘金 XLab 2026 深度复盘手册 v3 · 交互层（零依赖） */
(function () {
  "use strict";
  document.documentElement.classList.add("js");
  var WB = window.JUEJIN_WB || { storagePrefix: "juejin-xlab-2026:", chapters: [], playbook: [], templates: [] };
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
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }
  function legacyCopy(text) {
    return new Promise(function (resolve) {
      var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.top = "0"; ta.style.left = "0"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch (e) { /* ignore */ }
      document.body.removeChild(ta); resolve();
    });
  }

  /* ---------------- 工作台 Tab ---------------- */
  var tabs = $$(".wb-tab");
  function activateTab(key, focus) {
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
  var savedTab = load("tab", "sop");
  if (tabs.length) activateTab($('.wb-tab[data-tab="' + savedTab + '"]') ? savedTab : "sop");

  /* 复习卡片分段 */
  $$(".seg-btn").forEach(function (b) {
    b.addEventListener("click", function () { activateSeg(b.getAttribute("data-seg")); });
  });
  function activateSeg(k) {
    $$(".seg-btn").forEach(function (x) { var on = x.getAttribute("data-seg") === k; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on ? "true" : "false"); });
    $$(".seg-pane").forEach(function (p) { p.classList.toggle("on", p.getAttribute("data-seg-pane") === k); });
  }

  /* 让任意目标可见：展开折叠、切到所在 Tab / 分段、显示被筛掉的卡片 */
  function ensureVisible(el) {
    if (!el) return;
    var pane = el.closest && el.closest(".wb-pane");
    if (pane && !pane.classList.contains("on")) activateTab(pane.getAttribute("data-pane"));
    var seg = el.closest && el.closest(".seg-pane");
    if (seg && !seg.classList.contains("on")) activateSeg(seg.getAttribute("data-seg-pane"));
    var d = el.closest && el.closest("details");
    while (d) { d.open = true; d = d.parentElement && d.parentElement.closest("details"); }
    var card = el.closest && el.closest(".pb-card, .res-item");
    if (card && card.hidden) card.hidden = false;
    var tr = el.closest && el.closest("tr");
    if (tr && tr.style.display === "none") tr.style.display = "";
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = decodeURIComponent(a.getAttribute("href").slice(1));
    var t = id && document.getElementById(id);
    if (t) ensureVisible(t);
  });
  function onHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    var t = id && document.getElementById(id);
    if (t) { ensureVisible(t); requestAnimationFrame(function () { t.scrollIntoView(); }); }
  }
  window.addEventListener("hashchange", onHash);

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
      var bar = $("#rpBar"); if (bar) bar.style.width = Math.round(n / Math.max(chapters.length, 1) * 100) + "%";
      var txt = $("#rpText"); if (txt) txt.textContent = "已读 " + n + " / " + chapters.length + " 章";
    }
  }
  function buildReadingPanel() {
    var panel = $("#readingPanel"); if (!panel) return;
    panel.innerHTML = chapters.map(function (c) {
      var meta = (WB.chapters || []).filter(function (m) { return m.id === c.id; })[0] || {};
      var label = String(meta.short || c.id).replace(/[<>&]/g, "");
      return '<a class="rp-item" data-ch="' + c.id + '" href="#' + c.id + '"><i></i><span>' + label + "</span></a>";
    }).join("");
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
      navLinks.forEach(function (a) { a.classList.toggle("on", !!id && a.getAttribute("href") === "#" + id); });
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
        var p = n.parentNode, tag = p && p.nodeName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "MARK" || tag === "BUTTON" || tag === "OPTION") return NodeFilter.FILTER_REJECT;
        if (p && p.closest && p.closest("svg")) return NodeFilter.FILTER_REJECT;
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
    if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && !lbOpen) {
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
      var okK = state.rkind === "all" || (a.querySelector(".res-kind") || {}).textContent === state.rkind;
      var okQ = !q || (a.getAttribute("data-search") || "").indexOf(q) > -1 || a.textContent.toLowerCase().indexOf(q) > -1;
      var ok = okT && okK && okQ;
      a.hidden = !ok; if (ok) shown++;
    });
    var cnt = $("#resCount"); if (cnt) cnt.textContent = "显示 " + shown + " / " + items.length + " 条";
    var empty = $("#resEmpty"); if (empty) empty.classList.toggle("show", shown === 0);
  }
  $$("[data-filter]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var kind = btn.getAttribute("data-filter");
      state[kind] = btn.getAttribute("data-value");
      $$('[data-filter="' + kind + '"]').forEach(function (b) {
        var on = b === btn; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false");
      });
      if (kind === "rtrack" || kind === "rkind") filterRes(); else filterPB();
    });
  });
  var wbSearch = $("#wbSearch");
  if (wbSearch) wbSearch.addEventListener("input", function () { state.q = wbSearch.value.trim(); filterPB(); });
  var resSearch = $("#resSearch");
  if (resSearch) resSearch.addEventListener("input", function () { state.rq = resSearch.value.trim(); filterRes(); });
  filterPB(); filterRes();

  function sopText(p) {
    return ("【" + p.id + "】" + p.title + "\n为什么：" + p.why + "\n" +
      p.steps.map(function (s, i) { return (i + 1) + ". " + s; }).join("\n") +
      "\n验收：" + p.metric + "\n出处：" + p.source + "（掘金 XLab 2026 深度复盘）").replace(/\*\*/g, "");
  }
  function findPB(id) { return (WB.playbook || []).filter(function (x) { return x.id === id; })[0]; }
  $$(".pb-copy").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var p = findPB(btn.getAttribute("data-copy")); if (!p) return;
      copyText(sopText(p)).then(function () { toast("已复制 " + p.id + " 的 SOP"); });
    });
  });
  bind("#wbCopyAll", function () {
    var list = $$(".pb-card", grid).filter(function (c) { return !c.hidden; }).map(function (c) { return findPB(c.id); }).filter(Boolean);
    if (!list.length) { toast("当前筛选没有 SOP"); return; }
    copyText(list.map(sopText).join("\n\n")).then(function () { toast("已复制 " + list.length + " 条 SOP"); });
  });

  /* ---------------- 代码与模板复制 ---------------- */
  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest("[data-code-copy]");
    if (!btn) return;
    var code = btn.closest(".code-block").querySelector("pre code");
    copyText(code.textContent).then(function () {
      btn.textContent = "已复制"; btn.classList.add("done");
      setTimeout(function () { btn.textContent = "复制代码"; btn.classList.remove("done"); }, 1600);
      toast("代码已复制");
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
      copyText(text).then(function () { toast("已复制整套模板 " + id); });
    });
  });

  /* ---------------- 可勾选清单（本机保存，同名勾选项多处同步） ---------------- */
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
      $$('input[data-check="' + id + '"]').forEach(function (o) { o.checked = box.checked; });
      save("checks", checks); updateActProgress();
    });
  });
  updateActProgress();

  /* ---------------- 大表筛选（勘误 128 条 / 资源 152 条） ---------------- */
  $$('.table-wrap[data-filterable]').forEach(function (wrap, n) {
    var rows = $$("tbody tr", wrap);
    var bar = document.createElement("div");
    bar.className = "tbl-filter";
    bar.innerHTML = '<input type="search" placeholder="筛选这张表，例如 MoonBit / 周琪 / github" aria-label="筛选表格"><span>' + rows.length + " 行</span>";
    wrap.parentNode.insertBefore(bar, wrap);
    var input = bar.querySelector("input"), label = bar.querySelector("span");
    input.id = "tblFilter" + n;
    input.addEventListener("input", function () {
      var q = input.value.trim().toLowerCase(), shown = 0;
      rows.forEach(function (tr) {
        var ok = !q || tr.textContent.toLowerCase().indexOf(q) > -1;
        tr.style.display = ok ? "" : "none"; if (ok) shown++;
      });
      label.textContent = (q ? shown + " / " : "") + rows.length + " 行";
    });
  });

  /* ---------------- 附录：全部展开 ---------------- */
  bind("#foldAll", function () {
    var folds = $$("details.fold");
    var open = folds.some(function (d) { return !d.open; });
    folds.forEach(function (d) { d.open = open; });
    this.textContent = open ? "全部收起" : "全部展开";
  });

  /* ---------------- 灯箱：现场图 / 原生架构图 ---------------- */
  var lb = $("#lightbox"), lbStage = $("#lbStage"), lbCap = $("#lbCap"), lbCount = $("#lbCount");
  var gallery = $$("img[data-lightbox]");
  var lbIndex = -1, lbOpen = false, lbReturn = null;
  function figCaption(img) {
    var fig = img.closest("figure");
    var cap = fig && fig.querySelector("figcaption");
    return (cap && cap.textContent.trim()) || img.getAttribute("alt") || "";
  }
  function showOpen() {
    if (!lb) return;
    lbReturn = document.activeElement;
    lb.hidden = false; lbOpen = true; document.body.classList.add("lb-open");
    var c = $("#lbClose"); if (c) c.focus();
  }
  function showImg(i) {
    lbIndex = (i + gallery.length) % gallery.length;
    var img = gallery[lbIndex];
    lbStage.innerHTML = "";
    var big = document.createElement("img");
    big.src = img.currentSrc || img.src; big.alt = img.alt || "";
    big.decoding = "async";
    lbStage.appendChild(big);
    lbCap.textContent = figCaption(img);
    lbCount.textContent = (lbIndex + 1) + " / " + gallery.length;
    lb.classList.toggle("single", gallery.length < 2);
  }
  function openImg(img) {
    var i = gallery.indexOf(img); if (i < 0) return;
    showImg(i); showOpen();
  }
  function openSvg(fig) {
    var svg = fig.querySelector("svg"); if (!svg) return;
    lbIndex = -1;
    lbStage.innerHTML = "";
    var box = document.createElement("div"); box.className = "lb-svg";
    var clone = svg.cloneNode(true);
    $$("[id]", clone).forEach(function (n) { n.removeAttribute("id"); });
    clone.removeAttribute("aria-labelledby");
    box.appendChild(clone); lbStage.appendChild(box);
    var cap = fig.querySelector(".fig-text");
    lbCap.textContent = cap ? cap.textContent.trim() : "";
    lbCount.textContent = "";
    lb.classList.add("single");
    showOpen();
  }
  function closeLb() {
    if (!lbOpen) return;
    lb.hidden = true; lbOpen = false; document.body.classList.remove("lb-open");
    lbStage.innerHTML = "";
    if (lbReturn && lbReturn.focus) lbReturn.focus();
  }
  document.addEventListener("click", function (e) {
    var img = e.target.closest && e.target.closest("img[data-lightbox]");
    if (img && !lbOpen) { e.preventDefault(); openImg(img); return; }
    var z = e.target.closest && e.target.closest(".svg-zoom, .svg-frame");
    if (z && !lbOpen) { openSvg(z.closest(".svg-diagram")); }
  });
  gallery.forEach(function (img) {
    img.setAttribute("tabindex", "0");
    img.setAttribute("role", "button");
    img.setAttribute("aria-label", "放大查看：" + (img.alt || "现场图"));
    img.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openImg(img); } });
  });
  if (lb) {
    lb.addEventListener("click", function (e) { if (e.target === lb || e.target === lbStage || e.target.classList.contains("lb-bar")) closeLb(); });
    bind("#lbClose", closeLb);
    bind("#lbPrev", function () { if (lbIndex > -1) showImg(lbIndex - 1); });
    bind("#lbNext", function () { if (lbIndex > -1) showImg(lbIndex + 1); });
    document.addEventListener("keydown", function (e) {
      if (!lbOpen) return;
      if (e.key === "Escape") { e.preventDefault(); closeLb(); }
      else if (e.key === "ArrowLeft" && lbIndex > -1) showImg(lbIndex - 1);
      else if (e.key === "ArrowRight" && lbIndex > -1) showImg(lbIndex + 1);
      else if (e.key === "Tab") {
        var f = $$("button", lb).filter(function (b) { return b.offsetParent !== null; });
        if (!f.length) return;
        var idx = f.indexOf(document.activeElement);
        e.preventDefault();
        f[(idx + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    });
  }

  buildReadingPanel();
  renderRead();
  if (location.hash) onHash();
  onScroll();
})();
