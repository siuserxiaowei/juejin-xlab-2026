#!/usr/bin/env python3
"""掘金 XLab 2026 深度复盘手册 v3 · 零依赖构建脚本

src/chapters/*.md + src/data/*.json + src/svg_diagrams/*.svg + src/template.html + assets/slides/*.webp
      ──▶ index.html / styles.css / app.js / data_workbench.js（仓库根目录，GitHub Pages 直出）

v3 新增：
  · <!-- SVG:svg_XX.svg --> 占位 → 内联原生 SVG（id 按图命名空间隔离），包进 <figure class="svg-diagram">
  · ![图注](assets/slides/x.webp) → <figure class="slide-figure">，带灯箱、懒加载与固有宽高
  · ``` 代码块 → 带语言标签与「复制代码」按钮的代码卡
  · 四工作台：实战 SOP / 生产模板 / 直达资源 / 复习打卡与回放
  · 所有外链统一 target="_blank" rel="noopener noreferrer"

用法：python3 build.py
"""
import html
import json
import pathlib
import re
import shutil
from urllib.parse import urlparse

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"
CH_DIR = SRC / "chapters"
DATA_DIR = SRC / "data"
SVG_DIR = SRC / "svg_diagrams"
SLIDE_DIR = ROOT / "assets" / "slides"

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
TRACK_SHORT = {
    "main": "主论坛", "agent": "Agent 实践", "trae": "TRAE OPC",
    "growth": "AI 新增长", "global": "出海", "lab": "展区 / 工具", "all": "全天",
}
ROLE_LABEL = {
    "founder": "AI 创业者",
    "opc": "OPC / 独立开发者",
    "dev": "工程师 / 产品经理",
    "growth": "增长 / 内容 / 出海",
}
HEADING_RENAME = {"原生 SVG 架构图锚点": "原生架构图"}
LANG_LABEL = {"ts": "TypeScript", "json": "JSON", "sql": "SQL", "yaml": "YAML", "markdown": "Markdown",
              "text": "Text", "moonbit": "MoonBit", "md": "Markdown", "bash": "Shell", "sh": "Shell", "": "Code"}


def esc(s):
    return html.escape(s, quote=False)


def attr(s):
    return html.escape(s, quote=True)


# ---------------------------------------------------------------- assets
def webp_size(path):
    try:
        b = path.read_bytes()[:40]
    except OSError:
        return None
    if b[:4] != b"RIFF" or b[8:12] != b"WEBP":
        return None
    fmt = b[12:16]
    if fmt == b"VP8X":
        return 1 + int.from_bytes(b[24:27], "little"), 1 + int.from_bytes(b[27:30], "little")
    if fmt == b"VP8 ":
        return int.from_bytes(b[26:28], "little") & 0x3FFF, int.from_bytes(b[28:30], "little") & 0x3FFF
    if fmt == b"VP8L":
        bits = int.from_bytes(b[21:25], "little")
        return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
    return None


SVG_MANIFEST = {}
if (SVG_DIR / "svg_manifest.json").exists():
    for item in json.loads((SVG_DIR / "svg_manifest.json").read_text(encoding="utf-8")):
        SVG_MANIFEST[item["filename"]] = item


class Stats:
    svgs = []      # filenames in order
    slides = []    # src in order
    qa = []        # ch15 自测题 (id, 题干)


TEMPLATE_CODE = {}  # 规范化代码 -> (模板 id, 模板名, 语言)


def norm_code(s):
    return re.sub(r"\s+", " ", s).strip()


def inline_svg(name):
    path = SVG_DIR / name
    if not path.exists():
        raise SystemExit("缺少 SVG 文件：%s" % name)
    Stats.svgs.append(name)
    n = len(Stats.svgs)
    m = re.match(r"svg_(\d+)", name)
    key = "svg%s" % (m.group(1) if m else n)
    raw = path.read_text(encoding="utf-8")
    raw = re.sub(r"<\?xml[^>]*\?>\s*", "", raw)
    raw = re.sub(r"<!DOCTYPE[^>]*>\s*", "", raw)
    raw = re.sub(r"<!--.*?-->", "", raw, flags=re.S)
    ids = sorted(set(re.findall(r'\sid="([^"]+)"', raw)), key=len, reverse=True)
    for i in ids:
        new = "%s-%s" % (key, i)
        raw = re.sub(r'(\s)id="%s"' % re.escape(i), r'\1id="%s"' % new, raw)
        raw = raw.replace("url(#%s)" % i, "url(#%s)" % new)
        raw = raw.replace('href="#%s"' % i, 'href="#%s"' % new)
    raw = re.sub(r'aria-labelledby="([^"]+)"',
                 lambda mm: 'aria-labelledby="%s"' % " ".join("%s-%s" % (key, x) for x in mm.group(1).split()), raw)

    def root(mm):
        tag = mm.group(0)
        tag = re.sub(r'\s(width|height)="[^"]*"', "", tag)
        return tag[:-1].rstrip() + ' class="svg-inline" preserveAspectRatio="xMidYMid meet" focusable="false">'
    raw = re.sub(r"<svg\b[^>]*>", root, raw, count=1)
    raw = re.sub(r">\s+<", "><", raw.strip())
    meta = SVG_MANIFEST.get(name, {})
    label = re.search(r'aria-label="([^"]+)"', raw)
    title = meta.get("title") or (html.unescape(label.group(1)) if label else name)
    cap = meta.get("caption", "")
    return ('<figure class="svg-diagram" id="fig-%s"><div class="svg-frame" title="点击放大查看">%s'
            '<span class="svg-hint" aria-hidden="true">点图全屏放大 · 可左右滑动看清文字</span></div>'
            '<figcaption><span class="fig-no">图 %02d</span><span class="fig-text"><b>%s</b>%s</span>'
            '<button class="svg-zoom" type="button" aria-label="放大查看：%s">放大看清</button></figcaption></figure>') % (
        key, raw, n, esc(title), ("<span>%s</span>" % esc(cap)) if cap else "", attr(title))


def slide_figure(alt, src):
    p = ROOT / src
    if not p.exists():
        raise SystemExit("缺少图片：%s" % src)
    Stats.slides.append(src)
    size = webp_size(p)
    wh = ' width="%d" height="%d"' % size if size else ""
    portrait = bool(size and size[1] > size[0] * 1.05)
    if size and (max(size) < 800 or size[0] < 700):
        raise SystemExit("低清图片拒绝入库（%dx%d < 800px 长边 / 700px 宽）：%s" % (size[0], size[1], src))
    cls = "slide-figure" + (" is-portrait" if portrait else "")
    return ('<figure class="%s"><img src="%s" alt="%s" loading="lazy" decoding="async" data-lightbox="true"%s />'
            '<figcaption>%s</figcaption></figure>') % (cls, attr(src), attr(alt), wh, inline(alt))


# ---------------------------------------------------------------- inline
_CODE = re.compile(r"`([^`]+)`")
_IMG = re.compile(r"!\[([^\]]*)\]\((assets/[^)\s]+)\)")
_LINK = re.compile(r"\[([^\]]+)\]\((https?://[^)\s]+|#[\w-]+)\)")
_BARE = re.compile(r"https?://[^\s<>()（）\[\]{}「」『』，。；、！？\"'|]+")
_BOLD = re.compile(r"\*\*(.+?)\*\*")
_MARK = re.compile(r"==(.+?)==")
EXT = ' target="_blank" rel="noopener noreferrer"'


def inline(text):
    store = []

    def keep(h):
        store.append(h)
        return "\x00%d\x00" % (len(store) - 1)

    text = _CODE.sub(lambda m: keep("<code>%s</code>" % esc(m.group(1))), text)
    text = _IMG.sub(lambda m: keep('<img class="inline-img" src="%s" alt="%s" loading="lazy" decoding="async" data-lightbox="true" />' % (
        attr(m.group(2)), attr(m.group(1)))), text)

    def link(m):
        label = _BOLD.sub(r"<strong>\1</strong>", esc(m.group(1)))
        href = m.group(2)
        ext = EXT if href.startswith("http") else ""
        return keep('<a href="%s"%s>%s</a>' % (attr(href), ext, label))

    text = _LINK.sub(link, text)

    def bare(m):
        url = m.group(0)
        tail = ""
        while url and url[-1] in ".,;:!?)":
            tail = url[-1] + tail
            url = url[:-1]
        return keep('<a class="bare" href="%s"%s>%s</a>' % (attr(url), EXT, esc(url))) + tail

    text = _BARE.sub(bare, text)
    text = esc(text)
    text = _BOLD.sub(r"<strong>\1</strong>", text)
    text = _MARK.sub(r'<em class="hl">\1</em>', text)
    while "\x00" in text:
        text = re.sub(r"\x00(\d+)\x00", lambda m: store[int(m.group(1))], text)
    return text


def strip_tags(h):
    return re.sub(r"<[^>]+>", "", h)


def code_block(lang, code, title="", allow_ref=True):
    lang = (lang or "").strip().lower()
    ref = TEMPLATE_CODE.get(norm_code(code)) if allow_ref else None
    if ref:
        tid, tname, tlang = ref
        return ('<a class="code-ref" href="#tpl-%s"><span class="code-ref-tag">%s · %s</span>'
                '<span class="code-ref-t">这段代码已收进学习工作台「生产模板」：%s</span>'
                '<span class="code-ref-go">打开模板并一键复制 →</span></a>') % (
            tid, tid, esc(LANG_LABEL.get(tlang, tlang or "Code")), esc(tname))
    label = LANG_LABEL.get(lang, lang.upper() or "Code")
    head = '<span class="code-lang">%s</span>' % esc(label)
    if title:
        head += '<span class="code-title">%s</span>' % esc(title)
    return ('<div class="code-block"><div class="code-head">%s<button class="code-copy" type="button" data-code-copy>复制代码</button></div>'
            '<pre><code class="language-%s">%s</code></pre></div>') % (head, attr(lang or "text"), esc(code.rstrip("\n")))


# ---------------------------------------------------------------- blocks
class Ctx:
    def __init__(self, cid, decks):
        self.cid = cid
        self.decks = decks
        self.h3 = 0
        self.qa = 0
        self.check = 0
        self.major = False  # 本章是否已出现 "## " 级小节
        self.hn = 0
        self.toc = []  # (id, text, level)


def _split_row(line):
    line = line.strip()
    if line.startswith("|"):
        line = line[1:]
    if line.endswith("|"):
        line = line[:-1]
    return [c.strip() for c in re.split(r"(?<!\\)\|", line)]


def deck_actions(chapter, compact=False):
    # 仅接受嘉宾表段落锚点。附件预览、鉴权和翻页留在飞书内完成。
    url = chapter["deck_url"]
    if not re.fullmatch(r"https://bytedance\.larkoffice\.com/wiki/[A-Za-z0-9]+#[A-Za-z0-9]+", url):
        raise ValueError("课件必须使用飞书原文段落链接：" + chapter["id"])
    speaker = chapter["short"].split(" · ")[0]
    title = "%s · %d 页" % (speaker, int(chapter["deck_pages"]))
    hint = "" if compact else '<span class="deck-hint">飞书 · %s · 点对应行的 PDF 文件名，可能需登录</span>' % esc(title)
    return ('<div class="deck-actions" data-deck="%s" data-title="%s">'
            '<button class="deck-view" type="button" aria-haspopup="dialog" aria-controls="deckDialog" '
            'aria-label="看原版 PPT · %s" hidden>看原版 PPT</button>'
            '<a class="deck-source" href="%s" aria-label="打开原课件 · %s（飞书新窗口）">打开原课件 ↗</a>'
            '%s</div>') % (attr(chapter["id"]), attr(title), attr(title), attr(url), attr(speaker), hint)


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
            actions = ""
            if title == "decks":
                deck = ctx.decks[parts[2]]
                tag = '<span class="card-tag"><a href="#%s">%s</a> · %d 页</span>' % (
                    attr(deck["id"]), esc(deck["no"]), int(deck["deck_pages"]))
                actions = deck_actions(deck, compact=True)
            else:
                tag = '<span class="card-tag">%s</span>' % inline(parts[2]) if len(parts) > 2 and parts[2] else ""
            cards.append('<article class="card">%s<div class="card-t">%s</div><p>%s</p>%s</article>' % (
                tag, inline(t), inline(b), actions))
        cls = "cards" + (" cards-" + re.sub(r"[^\w-]", "", title) if title else "")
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
            if ctx.cid == "ch15":
                Stats.qa.append(("%s-q%d" % (ctx.cid, ctx.qa), q))
            out.append('<details class="qa" id="%s-q%d"><summary><span class="qa-no">Q%d</span><span class="qa-q">%s</span></summary><div class="qa-a">%s</div></details>' % (
                ctx.cid, ctx.qa, ctx.qa, inline(q), render_md("\n".join(a), ctx)))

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


_SVG_PH = re.compile(r"^<!--\s*SVG:\s*([\w.-]+\.svg)\s*-->$")
_IMG_LINE = re.compile(r"^!\[([^\]]*)\]\((assets/[^)\s]+)\)$")


def heading(level_md, text, ctx, out):
    text = text.strip()
    custom = None
    m = re.search(r"\s*\{#([\w-]+)\}$", text)
    if m:
        custom = m.group(1)
        text = text[:m.start()].strip()
    text = HEADING_RENAME.get(text, text)
    if level_md == 2:
        ctx.major = True
        tag, toc = "h3", 1
    elif level_md == 3:
        tag, toc = ("h4", 2) if ctx.major else ("h3", 1)
    else:
        tag, toc = ("h5", 0) if ctx.major else ("h4", 0)
    if toc:
        ctx.h3 += 1
        hid = custom or "%s-s%d" % (ctx.cid, ctx.h3)
        ctx.toc.append((hid, strip_tags(inline(text)), toc))
    else:
        ctx.hn += 1
        hid = custom or "%s-h%d" % (ctx.cid, ctx.hn)
    cls = ' class="h-major"' if level_md == 2 else ""
    out.append('<%s id="%s"%s>%s</%s>' % (tag, hid, cls, inline(text), tag))


_LINK_ONLY = re.compile(r"^(?:\[([^\]]+)\]\((https?://[^)\s]+)\)|(https?://\S+))$")


def link_fold(items):
    lis = []
    for it in items:
        m = _LINK_ONLY.match(it.strip())
        url = m.group(2) or m.group(3)
        label = m.group(1)
        if not label:
            u = urlparse(url)
            path = u.path.rstrip("/")
            if len(path) > 42:
                path = path[:40] + "…"
            label = u.netloc.replace("www.", "") + path
        lis.append('<li><a href="%s"%s>%s</a></li>' % (attr(url), EXT, esc(label)))
    return ('<details class="fold link-fold"><summary><span class="lf-t">展开 %d 条外部来源链接</span></summary>'
            '<div class="fold-body"><ol class="link-list">%s</ol></div></details>') % (len(items), "".join(lis))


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
        if s.startswith("```"):
            flush()
            lang = s[3:].strip()
            j = i + 1
            code = []
            while j < len(lines) and not lines[j].strip().startswith("```"):
                code.append(lines[j].rstrip("\r"))
                j += 1
            out.append(code_block(lang, "\n".join(code)))
            i = j + 1
            continue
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
        m = _SVG_PH.match(s)
        if m:
            flush(); out.append(inline_svg(m.group(1))); i += 1; continue
        if s.startswith("<!--") and s.endswith("-->"):
            flush(); i += 1; continue
        m = _IMG_LINE.match(s)
        if m:
            flush()
            figs = []
            blank = 0
            while i < len(lines):
                cs = lines[i].strip()
                mm = _IMG_LINE.match(cs)
                if mm:
                    figs.append(slide_figure(mm.group(1), mm.group(2))); i += 1; blank = 0
                elif not cs and blank < 1:
                    i += 1; blank += 1
                else:
                    break
            # 按横竖方向分组，竖图三列、横图两列，避免统一 4:3 框把竖图压成细条
            groups = []
            for f in figs:
                kind = "portrait" if "is-portrait" in f else "landscape"
                if groups and groups[-1][0] == kind:
                    groups[-1][1].append(f)
                else:
                    groups.append((kind, [f]))
            for kind, fs in groups:
                if len(fs) > 1:
                    out.append('<div class="slide-gallery g-%s" data-count="%d">%s</div>' % (kind, len(fs), "".join(fs)))
                else:
                    out.append(fs[0].replace('class="slide-figure', 'class="slide-figure solo', 1))
            continue
        if s.startswith("<") or s.startswith("@@"):
            flush()
            for hm2 in re.finditer(r'<h3 id="([\w-]+)">(.*?)</h3>', s):
                ctx.toc.append((hm2.group(1), strip_tags(hm2.group(2)), 1))
            out.append(s); i += 1; continue
        if s == "---":
            flush(); out.append('<hr class="soft">'); i += 1; continue
        hm = re.match(r"^(#{1,4})\s+(.*)$", s)
        if hm:
            flush()
            # 空包装标题：紧跟同级标题、中间没有正文时跳过
            j = i + 1
            while j < len(lines) and not lines[j].strip():
                j += 1
            nm = re.match(r"^(#{1,4})\s+", lines[j].strip()) if j < len(lines) else None
            if nm and len(nm.group(1)) == len(hm.group(1)):
                i += 1
                continue
            heading(max(2, len(hm.group(1))), hm.group(2), ctx, out)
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
            trs = "".join("<tr>%s</tr>" % "".join("<td>%s</td>" % inline(c.replace("\\|", "|")) for c in _split_row(r)) for r in body)
            big = ' data-filterable="true"' if len(body) >= 30 else ""
            out.append('<div class="table-wrap"%s><table><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>' % (big, th, trs))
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
            if len(items) >= 10 and all(_LINK_ONLY.match(it.strip()) for it in items):
                out.append(link_fold(items))
                continue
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
        meta, body = parse_front(p.read_text(encoding="utf-8").replace("\r\n", "\n"))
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


def chips(kind, options, label):
    btns = ['<button class="chip on" type="button" data-filter="%s" data-value="all" aria-pressed="true">全部</button>' % kind]
    for v, t in options:
        btns.append('<button class="chip" type="button" data-filter="%s" data-value="%s" aria-pressed="false">%s</button>' % (kind, v, esc(t)))
    return '<div class="wb-row" role="group" aria-label="%s"><span class="wb-label">%s</span>%s</div>' % (attr(label), esc(label), "".join(btns))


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


def render_templates(tpls):
    out = []
    for t in tpls:
        name = re.sub(r"^模板\s*\d+\s*[｜|]\s*", "", t["name"])
        blocks = "".join(code_block(s.get("language", ""), s["code"], allow_ref=False) for s in t["snippets"])
        langs = " · ".join(LANG_LABEL.get(s.get("language", ""), s.get("language", "")) for s in t["snippets"])
        out.append(
            '<article class="tpl-card" id="tpl-%s"><header class="tpl-head"><span class="pb-id">%s</span>'
            '<div class="tpl-meta"><h4 class="tpl-name">%s</h4><p class="tpl-sum">%s</p>'
            '<p class="tpl-src">%s · %s</p></div>'
            '<button class="tpl-copy" type="button" data-tpl="%s">复制整套</button></header>%s</article>' % (
                t["id"], t["id"], esc(name), esc(t.get("summary", "")), esc(langs), esc(t.get("source", "")), t["id"], blocks))
    return '<div class="tpl-list">%s</div>' % "".join(out)


def render_resources(res):
    items = []
    for r in res:
        host = urlparse(r["url"]).netloc.replace("www.", "")
        tracks = " ".join(r.get("tracks") or [r["track"]])
        search = " ".join([r["name"], " ".join(r.get("aliases", [])), r.get("kind", ""), host, r.get("section", "")])
        items.append(
            '<a class="res-item" href="%s"%s data-track="%s" data-tracks="%s" data-search="%s">'
            '<span class="res-top"><span class="res-id">%s</span><span class="res-kind">%s</span>'
            '<span class="res-track t-%s">%s</span></span><span class="res-name">%s</span>'
            '<span class="res-host">%s ↗</span></a>' % (
                attr(r["url"]), EXT, r["track"], tracks, attr(search.lower()), r["id"], esc(r.get("kind", "")),
                r["track"], esc(TRACK_SHORT.get(r["track"], r["track"])), esc(r["name"]), esc(host)))
    return '<div class="res-grid" id="resGrid">%s</div>' % "".join(items)


def render_notes(items, cls, prefix_track=True):
    lis = []
    for it in items:
        tag = ""
        if prefix_track and it.get("track") and it["track"] != "all":
            tag = '<span class="note-track t-%s">%s</span>' % (it["track"], esc(TRACK_SHORT.get(it["track"], "")))
        text = re.sub(r"^【[^】]+】", "", it["text"])
        lis.append('<li id="wb-%s"><span class="note-id">%s</span>%s<span class="note-text">%s</span></li>' % (
            it["id"].lower(), it["id"], tag, inline(text)))
    return '<ol class="note-list %s">%s</ol>' % (cls, "".join(lis))


def render_insight_cards(items, prefix, cols=""):
    """第 15 章的盲点 / 彩蛋卡：唯一数据源，带稳定锚点，供工作台索引跳转。"""
    cards = []
    for it in items:
        cards.append('<article class="card insight" id="%s-%s"><span class="card-tag">%s</span><div class="card-t">%s</div>'
                     '<p>出处：%s</p></article>' % (prefix, it["id"].lower(), it["id"], inline(it["text"]), esc(it.get("source", ""))))
    return '<div class="cards%s">%s</div>' % (cols, "".join(cards))


def render_index(items, prefix):
    lis = "".join('<li><a href="#%s-%s"><span class="note-id">%s</span><span class="note-text">%s</span></a></li>' % (
        prefix, it["id"].lower(), it["id"], esc(strip_tags(inline(it["text"])))) for it in items)
    return '<ol class="note-index">%s</ol>' % lis


def render_qa_index(qa):
    lis = "".join('<li><a href="#%s"><span class="note-id">Q%d</span><span class="note-text">%s</span></a></li>' % (
        qid, n, esc(strip_tags(inline(q)))) for n, (qid, q) in enumerate(qa, 1))
    return '<ol class="note-index">%s</ol>' % lis


def render_actions(actions, scope):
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
    return '<div class="act-wrap" data-scope="%s">%s</div>' % (scope, "".join(blocks))


def render_replays(replays):
    items = "".join(
        '<a class="replay" href="%s"%s><span class="replay-name">%s</span>'
        '<span class="replay-status s-%s">%s</span><span class="replay-note">%s</span>'
        '<span class="replay-ev">%s</span></a>' % (
            attr(r["url"]), EXT, esc(r["name"]), r["state"], esc(r["status"]), esc(r["note"]), esc(r.get("evidence", ""))) for r in replays)
    return '<div class="replays">%s</div>' % items


def render_lab(d):
    pb, tpls, res = d["playbook"], d["templates"], d["resources"]
    q, b, e = d["questions"], d["blindspots"], d["easter_eggs"]
    tabs = [
        ("sop", "实战 SOP", "%d 条" % len(pb)),
        ("tpl", "生产模板", "%d 套" % len(tpls)),
        ("res", "直达资源", "%d 条" % len(res)),
        ("learn", "复习打卡", "自测 · 追问 · 盲点 · 彩蛋"),
    ]
    tablist = "".join(
        '<button class="wb-tab%s" type="button" role="tab" id="wbt-%s" aria-controls="wbp-%s" aria-selected="%s" tabindex="%s" data-tab="%s">'
        '<b>%s</b><span>%s</span></button>' % (
            " on" if n == 0 else "", k, k, "true" if n == 0 else "false", "0" if n == 0 else "-1", k, esc(t), esc(sub))
        for n, (k, t, sub) in enumerate(tabs))

    track_opts = [(k, TRACK_SHORT[k]) for k in ("main", "agent", "trae", "growth", "global")]
    sop = (
        '<h3 id="lab-sop">%d 条实战 SOP：按会场与角色筛选</h3>' % len(pb) +
        '<p class="wb-lead">每张卡片都有「为什么 → 步骤 → 验收」三段。点「复制 SOP」贴进你的笔记或任务工具，点「读原章」回到出处。</p>'
        '<div class="wb-panel">' + chips("track", track_opts, "会场") +
        chips("role", list(ROLE_LABEL.items()), "角色") +
        '<div class="wb-row"><input class="wb-input" id="wbSearch" type="search" placeholder="搜索 SOP：验收、归因、沙箱、定价、runway…" aria-label="在 SOP 中搜索">'
        '<button class="wb-btn" type="button" id="wbCopyAll">复制当前筛选</button><span class="wb-count" id="wbCount" aria-live="polite"></span></div></div>' +
        render_playbook(pb) +
        '<div class="wb-empty" id="wbEmpty">没有符合条件的 SOP，换一个会场或角色试试。</div>')

    tpl = (
        '<h3 id="lab-tpl">%d 套可直接复制的生产工程模板</h3>' % len(tpls) +
        '<p class="wb-lead">从 Agent 专场五位讲者的架构里提炼成可落地的 Schema、契约、YAML、Prompt 与 Checklist。每段代码右上角都能单独复制，也可以「复制整套」。模板是工程推演，不代表讲者公司内部实现。</p>'
        '<nav class="tpl-index" aria-label="模板目录">' +
        "".join('<a href="#tpl-%s"><span>%s</span>%s</a>' % (t["id"], t["id"], esc(re.sub(r"^模板\s*\d+\s*[｜|]\s*", "", t["name"]).split("（")[0])) for t in tpls) +
        '</nav>' + render_templates(tpls))

    res_kinds = []
    for r in res:
        if r["kind"] not in res_kinds:
            res_kinds.append(r["kind"])
    resp = (
        '<h3 id="lab-res">%d 条嘉宾公司 / 产品 / 开源直达资源</h3>' % len(res) +
        '<p class="wb-lead">全部为 HTTPS 公开页面，点击在新标签页打开。按赛道筛选，或直接搜索嘉宾、产品、域名。</p>'
        '<div class="wb-panel">' + chips("rtrack", [(k, TRACK_SHORT[k]) for k in ("main", "agent", "trae", "growth", "global", "lab")], "赛道") +
        chips("rkind", [(k, k) for k in res_kinds], "类型") +
        '<div class="wb-row"><input class="wb-input" id="resSearch" type="search" placeholder="搜索：MoonBit、TRAE、Attribuly、github…" aria-label="搜索直达资源">'
        '<span class="wb-count" id="resCount" aria-live="polite"></span></div></div>' +
        render_resources(res) +
        '<div class="wb-empty" id="resEmpty">没有匹配的资源，换个关键词试试。</div>')

    nqa = len(Stats.qa)
    learn = (
        '<h3 id="lab-learn">%d 自测 · %d 追问 · %d 盲点 · %d 彩蛋 · 打卡与回放</h3>' % (nqa, len(q), len(b), len(e)) +
        '<p class="wb-lead">「自测」是第 15 章带答案的 %d 道复习题，点击直达并展开答案；「追问」是 %d 个没有标准答案的延伸思辨题；盲点与彩蛋是第 15 章原卡的索引。勾选状态只保存在你自己的浏览器里。</p>' % (nqa, len(q)) +
        '<div class="seg" role="group" aria-label="复习卡片类型">'
        '<button class="seg-btn on" type="button" data-seg="s" aria-pressed="true">%d 自测</button>'
        '<button class="seg-btn" type="button" data-seg="q" aria-pressed="false">%d 追问</button>'
        '<button class="seg-btn" type="button" data-seg="b" aria-pressed="false">%d 盲点</button>'
        '<button class="seg-btn" type="button" data-seg="e" aria-pressed="false">%d 彩蛋</button></div>' % (nqa, len(q), len(b), len(e)) +
        '<div class="seg-pane on" data-seg-pane="s">%s</div>' % render_qa_index(Stats.qa) +
        '<div class="seg-pane" data-seg-pane="q">%s</div>' % render_notes(q, "nl-q") +
        '<div class="seg-pane" data-seg-pane="b">%s</div>' % render_index(b, "bs") +
        '<div class="seg-pane" data-seg-pane="e">%s</div>' % render_index(e, "egg") +
        '<h4>4 类人群行动打卡（本机保存，与第 15 章同步）</h4>' + render_actions(d["actions"], "lab") +
        '<h4>5 路搜狐官方回放直达</h4><p class="wb-lead">回放状态为 2026-12-26 当晚快照；AI 新增长现场当晚未开放回放地址，正文只使用截图层。</p>' +
        render_replays(d["replays"]))

    panes = [("sop", sop), ("tpl", tpl), ("res", resp), ("learn", learn)]
    pane_html = "".join(
        '<div class="wb-pane%s" role="tabpanel" id="wbp-%s" aria-labelledby="wbt-%s" data-pane="%s" tabindex="0">%s</div>' % (
            " on" if n == 0 else "", k, k, k, body) for n, (k, body) in enumerate(panes))

    reading = ('<div class="wb-reading"><div class="rp-meta"><span id="rpText">正文已读 0 / 15 章</span>'
               '<button class="rp-reset" id="rpReset" type="button">清空阅读记录</button></div>'
               '<div class="rp-bar"><span id="rpBar"></span></div><details class="rp-fold"><summary>查看 15 章正文阅读状态</summary>'
               '<div class="reading-panel" id="readingPanel"></div></details></div>')
    head = ('<header class="ch-head"><div class="ch-kicker">工作台 · 学习工作台 · 本机保存</div>'
            '<h2 class="ch-title">交互学习工作台：%d 条 SOP、%d 套生产模板、%d 条直达资源与复习打卡</h2>'
            '<p class="ch-hook">把全天能直接执行的做法、能直接复制的工程模板和能直接点开的公开资源收进四个工作台；阅读进度和勾选都只留在你的浏览器里。</p>'
            '<div class="ch-meta"><span class="ch-metric">%d SOP · %d 模板 · %d 资源 · %d 问 · %d 盲点 · %d 彩蛋</span></div></header>') % (
        len(pb), len(tpls), len(res), len(pb), len(tpls), len(res), len(q), len(b), len(e))
    section = ('<section class="chapter lab" id="lab" data-track="lab">\n%s\n<div class="prose">%s'
               '<div class="wb-tabs" role="tablist" aria-label="学习工作台">%s</div>%s</div>\n</section>') % (head, reading, tablist, pane_html)
    toc = [("lab-sop", "实战 SOP"), ("lab-tpl", "生产模板"), ("lab-res", "直达资源"), ("lab-learn", "追问 · 盲点 · 打卡")]
    return section, toc


# ---------------------------------------------------------------- page
_A_TAG = re.compile(r"<a\b[^>]*>")


def harden_links(page):
    def fix(m):
        tag = m.group(0)
        href = re.search(r'href="([^"]+)"', tag)
        if not href or not href.group(1).startswith(("http://", "https://")):
            return tag
        if "target=" not in tag:
            tag = tag[:-1] + ' target="_blank">'
        if 'rel="' in tag:
            tag = re.sub(r'rel="[^"]*"', 'rel="noopener noreferrer"', tag)
        else:
            tag = tag[:-1] + ' rel="noopener noreferrer">'
        return tag
    return _A_TAG.sub(fix, page)


def load_json(name):
    return json.loads((DATA_DIR / name).read_text(encoding="utf-8"))


def build():
    Stats.svgs, Stats.slides, Stats.qa = [], [], []
    chs = load_chapters()
    d = {k: load_json(k + ".json") for k in ("playbook", "actions", "errata", "replays", "resources",
                                             "templates", "questions", "blindspots", "easter_eggs", "meta")}
    pb = d["playbook"]
    TEMPLATE_CODE.clear()
    for t in d["templates"]:
        tname = re.sub(r"^模板\s*\d+\s*[｜|]\s*", "", t["name"])
        for s in t["snippets"]:
            TEMPLATE_CODE[norm_code(s["code"])] = (t["id"], tname, s.get("language", ""))

    sections, toc, mobile_nav, meta_js = [], [], [], []
    decks = {c["id"]: c for c in chs if c.get("deck_url")}
    for c in chs:
        ctx = Ctx(c["id"], decks)
        body = render_md(c["_body"], ctx)
        if "@@DECK@@" in body:
            body = body.replace("@@DECK@@", deck_actions(c))
        body = (body.replace("@@CHAPTER_CARDS@@", chapter_cards(chs))
                    .replace("@@PLAYBOOK@@", render_playbook(pb))
                    .replace("@@BLINDSPOTS@@", render_insight_cards(d["blindspots"], "bs"))
                    .replace("@@EGGS@@", render_insight_cards(d["easter_eggs"], "egg", " cards-3"))
                    .replace("@@ACTIONS@@", render_actions(d["actions"], c["id"]))
                    .replace("@@REPLAYS@@", render_replays(d["replays"])))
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
        subs = "".join('<li class="lv%d"><a href="#%s">%s</a></li>' % (lv, hid, esc(t)) for hid, t, lv in ctx.toc)
        toc.append('<li class="toc-ch" data-ch="%s"><a class="toc-link" href="#%s"><span class="toc-no">%s</span>%s'
                   '<span class="toc-done" aria-hidden="true">✓</span></a><ol class="toc-sub">%s</ol></li>' % (
                       c["id"], c["id"], esc(c.get("tocno", c.get("no", ""))), esc(c.get("short", "")), subs))
        mobile_nav.append('<a href="#%s">%s</a>' % (c["id"], esc(c.get("tocno", "") + " " + c.get("short", "")).strip()))
        meta_js.append({"id": c["id"], "short": c.get("short", ""), "track": track, "main": c.get("map") == "yes"})

        if c["id"] == "ch15":  # 工作台紧跟复习章，排在附录之前
            lab, lab_toc = render_lab(d)
            sections.append(lab)
            subs = "".join('<li><a href="#%s">%s</a></li>' % (hid, esc(t)) for hid, t in lab_toc)
            toc.append('<li class="toc-ch" data-ch="lab"><a class="toc-link" href="#lab"><span class="toc-no">工</span>学习工作台'
                       '<span class="toc-done" aria-hidden="true">✓</span></a><ol class="toc-sub">%s</ol></li>' % subs)
            mobile_nav.append('<a href="#lab">学习工作台</a>')
            meta_js.append({"id": "lab", "short": "学习工作台", "track": "lab", "main": False})

    n_ch = len([c for c in chs if c.get("map") == "yes"])
    tpl = (SRC / "template.html").read_text(encoding="utf-8")
    repl = {
        "{{TOC}}": "\n".join(toc),
        "{{CHAPTERS}}": "\n\n".join(sections),
        "{{MOBILE_NAV}}": "".join(mobile_nav),
        "{{PB_COUNT}}": str(len(pb)),
        "{{CH_COUNT}}": str(n_ch),
        "{{SLIDE_COUNT}}": str(len(set(Stats.slides))),
        "{{SVG_COUNT}}": str(len(set(Stats.svgs))),
        "{{RES_COUNT}}": str(len(d["resources"])),
        "{{TPL_COUNT}}": str(len(d["templates"])),
        "{{Q_COUNT}}": str(len(d["questions"])),
        "{{B_COUNT}}": str(len(d["blindspots"])),
        "{{E_COUNT}}": str(len(d["easter_eggs"])),
        "{{ERRATA_COUNT}}": str(len(d["errata"])),
        "{{REPLAY_COUNT}}": str(len(d["replays"])),
    }
    page = tpl
    for k, v in repl.items():
        page = page.replace(k, v)
    page = harden_links(page)
    (ROOT / "index.html").write_text(page, encoding="utf-8")

    wb = {
        "version": d["meta"].get("version", "2026-12-27.v3"),
        "storagePrefix": "juejin-xlab-2026:",
        "chapters": meta_js,
        "tracks": TRACK_LABEL,
        "roles": ROLE_LABEL,
        "playbook": pb,
        "actions": d["actions"],
        "replays": d["replays"],
        "errata": d["errata"],
        "resources": d["resources"],
        "templates": d["templates"],
        "questions": d["questions"],
        "blindspots": d["blindspots"],
        "easterEggs": d["easter_eggs"],
        "meta": dict(d["meta"], sopCount=len(pb), resourceCount=len(d["resources"])),
    }
    js = "/* 掘金 XLab 2026 深度复盘 v3 · 学习工作台数据（由 build.py 从 src/data/*.json 生成，请勿手改） */\n"
    js += "window.JUEJIN_WB = " + json.dumps(wb, ensure_ascii=False, indent=1) + ";\n"
    (ROOT / "data_workbench.js").write_text(js, encoding="utf-8")
    shutil.copyfile(SRC / "styles.css", ROOT / "styles.css")
    shutil.copyfile(SRC / "app.js", ROOT / "app.js")

    size = (ROOT / "index.html").stat().st_size
    print("index.html %d B (%.1f KB) · data_workbench.js %d B · H2 %d · H3 %d · <img> %d · <svg> 图 %d · 章节 %d + 工作台 · SOP %d · 资源 %d · 模板 %d · 勘误 %d" % (
        size, size / 1024, (ROOT / "data_workbench.js").stat().st_size, page.count("<h2"), page.count("<h3"),
        page.count("<img "), len(Stats.svgs), len(chs), len(pb), len(d["resources"]), len(d["templates"]), len(d["errata"])))


if __name__ == "__main__":
    build()
