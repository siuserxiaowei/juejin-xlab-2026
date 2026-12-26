#!/usr/bin/env python3
"""掘金 XLab 2026 深度复盘手册 · 零依赖构建脚本

src/chapters/*.md + src/data/*.json + src/template.html
      ──▶ index.html / styles.css / app.js / data_workbench.js（仓库根目录，GitHub Pages 直出）

用法：python3 build.py
"""
import html
import json
import pathlib
import re
import shutil

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"
CH_DIR = SRC / "chapters"
DATA_DIR = SRC / "data"

TRACK_LABEL = {
    "all": "全天",
    "main": "上午主论坛",
    "agent": "Agent 实践专场",
    "trae": "TRAE OPC 专场",
    "growth": "AI 新增长现场",
    "global": "出海 Build for the World",
    "lab": "学习工作台",
    "appendix": "附录",
}
ROLE_LABEL = {
    "founder": "AI 创业者",
    "opc": "OPC / 独立开发者",
    "dev": "工程师 / 产品经理",
    "growth": "增长 / 内容 / 出海",
}


# ---------------------------------------------------------------- inline
def esc(s):
    return html.escape(s, quote=False)


_CODE = re.compile(r"`([^`]+)`")
_LINK = re.compile(r"\[([^\]]+)\]\((https?://[^)\s]+|#[\w-]+)\)")
_BOLD = re.compile(r"\*\*(.+?)\*\*")
_MARK = re.compile(r"==(.+?)==")


def inline(text):
    store = []

    def keep(h):
        store.append(h)
        return "\x00%d\x00" % (len(store) - 1)

    text = _CODE.sub(lambda m: keep("<code>%s</code>" % esc(m.group(1))), text)

    def link(m):
        label = _BOLD.sub(r"<strong>\1</strong>", esc(m.group(1)))
        href = m.group(2)
        ext = ' target="_blank" rel="noopener"' if href.startswith("http") else ""
        return keep('<a href="%s"%s>%s</a>' % (html.escape(href), ext, label))

    text = _LINK.sub(link, text)
    text = esc(text)
    text = _BOLD.sub(r"<strong>\1</strong>", text)
    text = _MARK.sub(r'<em class="hl">\1</em>', text)
    while "\x00" in text:
        text = re.sub(r"\x00(\d+)\x00", lambda m: store[int(m.group(1))], text)
    return text


def strip_tags(h):
    return re.sub(r"<[^>]+>", "", h)


# ---------------------------------------------------------------- blocks
class Ctx:
    def __init__(self, cid):
        self.cid = cid
        self.h3 = 0
        self.qa = 0
        self.check = 0
        self.toc = []  # (id, text)


def _split_row(line):
    line = line.strip()
    if line.startswith("|"):
        line = line[1:]
    if line.endswith("|"):
        line = line[:-1]
    return [c.strip() for c in line.split("|")]


def render_container(kind, title, inner, ctx):
    lines = [l for l in inner if l.strip()]
    if kind == "tldr":
        return '<div class="tldr"><span class="tldr-tag">%s</span>%s</div>' % (
            esc(title or "一句话读懂"), render_md("\n".join(inner), ctx))
    if kind == "keys":
        cells = []
        for l in lines:
            v, _, lab = l.partition("|")
            cells.append('<div class="key"><b>%s</b><span>%s</span></div>' % (inline(v.strip()), inline(lab.strip())))
        return '<div class="keys">%s</div>' % "".join(cells)
    if kind == "quote":
        cite = ""
        body = []
        for l in lines:
            if l.startswith("—"):
                cite = l.lstrip("— ").strip()
            else:
                body.append("<p>%s</p>" % inline(l))
        cap = '<figcaption>— %s</figcaption>' % inline(cite) if cite else ""
        return '<figure class="pull"><blockquote>%s</blockquote>%s</figure>' % ("".join(body), cap)
    if kind in ("note", "warn", "tip", "insight", "redline"):
        default = {"note": "背景", "warn": "注意", "tip": "可直接抄的做法", "insight": "洞察", "redline": "红队提醒"}[kind]
        return '<aside class="callout callout-%s"><div class="callout-title">%s</div>%s</aside>' % (
            kind, esc(title or default), render_md("\n".join(inner), ctx))
    if kind == "sop":
        lis = "".join("<li>%s</li>" % inline(re.sub(r"^\d+[.、]\s*", "", l)) for l in lines)
        return '<div class="sop"><div class="sop-title">%s</div><ol>%s</ol></div>' % (esc(title or "SOP"), lis)
    if kind == "check":
        items = []
        for l in lines:
            ctx.check += 1
            cid = "%s-c%d" % (ctx.cid, ctx.check)
            items.append('<li><label><input type="checkbox" data-check="%s"><span>%s</span></label></li>' % (cid, inline(l.lstrip("- "))))
        return '<div class="checkbox-list"><div class="sop-title">%s</div><ul>%s</ul></div>' % (esc(title or "自查清单"), "".join(items))
    if kind == "cards":
        cards = []
        for l in lines:
            parts = [p.strip() for p in l.split("|")]
            t, b = parts[0], parts[1] if len(parts) > 1 else ""
            tag = '<span class="card-tag">%s</span>' % inline(parts[2]) if len(parts) > 2 and parts[2] else ""
            cards.append('<article class="card">%s<div class="card-t">%s</div><p>%s</p></article>' % (tag, inline(t), inline(b)))
        cls = "cards" + (" cards-" + title if title else "")
        return '<div class="%s">%s</div>' % (cls, "".join(cards))
    if kind == "chain":
        lis = []
        for l in lines:
            t, _, b = l.partition("|")
            lis.append('<li><span class="chain-t">%s</span><div class="chain-b">%s</div></li>' % (inline(t.strip()), inline(b.strip())))
        return '<div class="chain-wrap"><div class="sop-title">%s</div><ol class="chain">%s</ol></div>' % (esc(title or "推理链"), "".join(lis))
    if kind == "qa":
        out = []
        q, a = None, []

        def flush():
            if q is None:
                return
            ctx.qa += 1
            out.append('<details class="qa" id="q%d"><summary><span class="qa-no">Q%d</span><span class="qa-q">%s</span></summary><div class="qa-a">%s</div></details>' % (
                ctx.qa, ctx.qa, inline(q), render_md("\n".join(a), ctx)))

        for l in inner:
            if l.startswith("Q:") or l.startswith("Q："):
                flush()
                q, a = l[2:].strip(), []
            elif l.startswith("A:") or l.startswith("A："):
                a.append(l[2:].strip())
            else:
                a.append(l)
        flush()
        return '<div class="qa-list">%s</div>' % "".join(out)
    raise ValueError("unknown container " + kind)


def render_md(src, ctx):
    lines = src.split("\n")
    out = []
    para = []
    i = 0

    def flush():
        if para:
            out.append("<p>%s</p>" % inline("".join(para)))
            para.clear()

    while i < len(lines):
        line = lines[i].rstrip()
        s = line.strip()
        if not s:
            flush(); i += 1; continue
        m = re.match(r"^:::(\w+)\s*(.*)$", s)
        if m:
            flush()
            kind, title = m.group(1), m.group(2).strip()
            j = i + 1
            inner = []
            while j < len(lines) and lines[j].strip() != ":::":
                inner.append(lines[j].rstrip())
                j += 1
            out.append(render_container(kind, title, inner, ctx))
            i = j + 1
            continue
        if s.startswith("<") or s.startswith("@@"):
            flush(); out.append(s); i += 1; continue
        if s == "---":
            flush(); out.append('<hr class="soft">'); i += 1; continue
        if s.startswith("#### "):
            flush(); out.append("<h4>%s</h4>" % inline(s[5:])); i += 1; continue
        if s.startswith("### "):
            flush()
            ctx.h3 += 1
            hid = "%s-s%d" % (ctx.cid, ctx.h3)
            text = s[4:]
            ctx.toc.append((hid, strip_tags(inline(text))))
            out.append('<h3 id="%s">%s</h3>' % (hid, inline(text)))
            i += 1
            continue
        if s.startswith("|"):
            flush()
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(lines[i]); i += 1
            head = _split_row(rows[0])
            body = [r for r in rows[1:] if not re.match(r"^\|?\s*:?-{2,}", r.strip())]
            th = "".join("<th>%s</th>" % inline(c) for c in head)
            trs = "".join("<tr>%s</tr>" % "".join("<td>%s</td>" % inline(c) for c in _split_row(r)) for r in body)
            out.append('<div class="table-wrap"><table><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>' % (th, trs))
            continue
        if s.startswith(">"):
            flush()
            bq = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                bq.append(lines[i].strip()[1:].strip()); i += 1
            out.append("<blockquote>%s</blockquote>" % "".join("<p>%s</p>" % inline(b) for b in bq if b))
            continue
        if re.match(r"^[-*] ", s) or re.match(r"^\d+\. ", s):
            flush()
            ordered = bool(re.match(r"^\d+\. ", s))
            items = []
            while i < len(lines):
                cur = lines[i].rstrip()
                cs = cur.strip()
                if ordered and re.match(r"^\d+\. ", cs):
                    items.append(re.sub(r"^\d+\. ", "", cs))
                elif not ordered and re.match(r"^[-*] ", cs):
                    items.append(cs[2:])
                elif cur.startswith("  ") and cs and items:
                    items[-1] += cs
                else:
                    break
                i += 1
            tag = "ol" if ordered else "ul"
            out.append("<%s>%s</%s>" % (tag, "".join("<li>%s</li>" % inline(it) for it in items), tag))
            continue
        para.append(s)
        i += 1
    flush()
    return "\n".join(out)


# ---------------------------------------------------------------- chapters
def parse_front(text):
    meta = {}
    body = text
    if text.startswith("---"):
        _, fm, body = text.split("---", 2)
        for line in fm.strip().split("\n"):
            k, _, v = line.partition(":")
            meta[k.strip()] = v.strip()
    return meta, body.strip("\n")


def load_chapters():
    chs = []
    for p in sorted(CH_DIR.glob("ch*.md")):
        meta, body = parse_front(p.read_text(encoding="utf-8"))
        meta["_body"] = body
        chs.append(meta)
    return chs


def chapter_cards(chs):
    cards = []
    for c in chs:
        if c.get("map") != "yes":
            continue
        track = c.get("track", "all")
        cards.append(
            '<a class="map-card" href="#%s" data-track="%s"><span class="map-no">%s</span>'
            '<span class="map-track">%s</span><span class="map-title">%s</span>'
            '<span class="map-hook">%s</span><span class="map-metric">%s</span></a>' % (
                c["id"], track, esc(c.get("no", "")), esc(TRACK_LABEL.get(track, "")),
                esc(c.get("short", "")), inline(c.get("hook", "")), inline(c.get("metric", ""))))
    return '<div class="map-grid">%s</div>' % "".join(cards)


def render_playbook(pb):
    cards = []
    for p in pb:
        roles = " ".join(p["roles"])
        role_tags = "".join('<span class="pb-role">%s</span>' % esc(ROLE_LABEL[r]) for r in p["roles"])
        steps = "".join("<li>%s</li>" % inline(s) for s in p["steps"])
        cards.append(
            '<article class="pb-card" id="%s" data-track="%s" data-roles="%s">'
            '<header><span class="pb-id">%s</span><span class="pb-track t-%s">%s</span></header>'
            '<div class="pb-title">%s</div><p class="pb-why">%s</p><ol class="pb-steps">%s</ol>'
            '<div class="pb-metric"><b>验收</b>%s</div>'
            '<footer><span class="pb-src">%s</span>%s<a class="pb-jump" href="#%s">读原章 →</a>'
            '<button class="pb-copy" type="button" data-copy="%s">复制 SOP</button></footer></article>' % (
                p["id"], p["track"], roles, p["id"], p["track"], esc(TRACK_LABEL[p["track"]]),
                inline(p["title"]), inline(p["why"]), steps, inline(p["metric"]),
                esc(p["source"]), role_tags, p["ch"], p["id"]))
    return '<div class="pb-grid" id="pbGrid">%s</div>' % "".join(cards)


def render_actions(actions):
    blocks = []
    for key, a in actions.items():
        cols = []
        for span, label in (("d7", "7 天"), ("d30", "30 天"), ("q1", "2027 Q1")):
            lis = "".join(
                '<li><label><input type="checkbox" data-check="act-%s-%s-%d"><span>%s</span></label></li>' % (key, span, n, inline(t))
                for n, t in enumerate(a[span], 1))
            cols.append('<div class="act-col"><div class="act-span">%s</div><ul>%s</ul></div>' % (label, lis))
        blocks.append('<div class="act-block" data-persona="%s"><div class="act-head"><b>%s</b><span>%s</span>'
                      '<span class="act-progress" data-progress="%s">0%%</span></div><div class="act-cols">%s</div></div>' % (
                          key, esc(a["label"]), esc(a["desc"]), key, "".join(cols)))
    return '<div class="act-wrap">%s</div>' % "".join(blocks)


def render_errata(errata):
    rows = "".join(
        '<tr><td><code>%s</code></td><td><b>%s</b></td><td>%s</td><td>%s</td></tr>' % (
            esc(e["asr"]), esc(e["fix"]), esc(e["scene"]), inline(e["note"])) for e in errata)
    return ('<div class="errata-tools"><input id="errataFilter" type="search" placeholder="筛选误字或正字，例如 MoonBit / 周琪 / harness" aria-label="筛选勘误词典">'
            '<span id="errataCount">%d 组</span></div><div class="table-wrap"><table class="errata"><thead><tr>'
            '<th>转写原样</th><th>规范写法</th><th>场次</th><th>说明</th></tr></thead><tbody>%s</tbody></table></div>' % (len(errata), rows))


def render_replays(replays):
    items = "".join(
        '<a class="replay" href="%s" target="_blank" rel="noopener"><span class="replay-name">%s</span>'
        '<span class="replay-status s-%s">%s</span><span class="replay-note">%s</span></a>' % (
            html.escape(r["url"]), esc(r["name"]), r["state"], esc(r["status"]), esc(r["note"])) for r in replays)
    return '<div class="replays">%s</div>' % items


def build():
    chs = load_chapters()
    pb = json.loads((DATA_DIR / "playbook.json").read_text(encoding="utf-8"))
    actions = json.loads((DATA_DIR / "actions.json").read_text(encoding="utf-8"))
    errata = json.loads((DATA_DIR / "errata.json").read_text(encoding="utf-8"))
    replays = json.loads((DATA_DIR / "replays.json").read_text(encoding="utf-8"))

    sections, toc, mobile_nav, meta_js = [], [], [], []
    total_h3 = 0
    for c in chs:
        ctx = Ctx(c["id"])
        body = render_md(c["_body"], ctx)
        body = (body.replace("@@CHAPTER_CARDS@@", chapter_cards(chs))
                    .replace("@@PLAYBOOK@@", render_playbook(pb))
                    .replace("@@ACTIONS@@", render_actions(actions))
                    .replace("@@ERRATA@@", render_errata(errata))
                    .replace("@@REPLAYS@@", render_replays(replays)))
        total_h3 += body.count("<h3")
        track = c.get("track", "all")
        kicker = []
        if c.get("no"):
            kicker.append(c["no"])
        kicker.append(TRACK_LABEL.get(track, ""))
        if c.get("time"):
            kicker.append(c["time"])
        meta_bits = ""
        if c.get("speaker"):
            meta_bits += '<span class="ch-speaker">%s</span>' % inline(c["speaker"])
        if c.get("metric"):
            meta_bits += '<span class="ch-metric">%s</span>' % inline(c["metric"])
        sections.append(
            '<section class="chapter" id="%s" data-track="%s">\n<header class="ch-head">'
            '<div class="ch-kicker">%s</div><h2 class="ch-title">%s</h2>%s%s</header>\n'
            '<div class="prose">\n%s\n</div>\n</section>' % (
                c["id"], track, " · ".join(esc(k) for k in kicker if k), inline(c["title"]),
                '<p class="ch-hook">%s</p>' % inline(c["hook"]) if c.get("hook") else "",
                '<div class="ch-meta">%s</div>' % meta_bits if meta_bits else "", body))
        subs = "".join('<li><a href="#%s">%s</a></li>' % (hid, esc(t)) for hid, t in ctx.toc)
        toc.append('<li class="toc-ch" data-ch="%s"><a class="toc-link" href="#%s"><span class="toc-no">%s</span>%s'
                   '<span class="toc-done" aria-hidden="true">✓</span></a><ol class="toc-sub">%s</ol></li>' % (
                       c["id"], c["id"], esc(c.get("tocno", c.get("no", ""))), esc(c.get("short", "")), subs))
        mobile_nav.append('<a href="#%s">%s</a>' % (c["id"], esc(c.get("tocno", "") + " " + c.get("short", "")).strip()))
        meta_js.append({"id": c["id"], "short": c.get("short", ""), "track": track})

    tpl = (SRC / "template.html").read_text(encoding="utf-8")
    page = (tpl.replace("{{TOC}}", "\n".join(toc))
               .replace("{{CHAPTERS}}", "\n\n".join(sections))
               .replace("{{MOBILE_NAV}}", "".join(mobile_nav))
               .replace("{{PB_COUNT}}", str(len(pb)))
               .replace("{{CH_COUNT}}", str(len([c for c in chs if c.get("map") == "yes"]))))
    (ROOT / "index.html").write_text(page, encoding="utf-8")

    wb = {
        "version": "2026-12-26.v2",
        "storagePrefix": "juejin-xlab-2026:",
        "chapters": meta_js,
        "tracks": TRACK_LABEL,
        "roles": ROLE_LABEL,
        "playbook": pb,
        "actions": actions,
        "replays": replays,
        "errata": errata,
    }
    js = "/* 掘金 XLab 2026 深度复盘 · 学习工作台数据（由 build.py 从 src/data/*.json 生成，请勿手改） */\n"
    js += "window.JUEJIN_WB = " + json.dumps(wb, ensure_ascii=False, indent=1) + ";\n"
    (ROOT / "data_workbench.js").write_text(js, encoding="utf-8")
    shutil.copyfile(SRC / "styles.css", ROOT / "styles.css")
    shutil.copyfile(SRC / "app.js", ROOT / "app.js")

    h2 = page.count("<h2")
    size = (ROOT / "index.html").stat().st_size
    print("index.html %.1f KB · H2 %d · H3 %d · 章节 %d · SOP %d · 勘误 %d" % (size / 1024, h2, page.count("<h3"), len(chs), len(pb), len(errata)))


if __name__ == "__main__":
    build()
