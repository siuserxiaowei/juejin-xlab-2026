#!/usr/bin/env python3
"""上线前全量自检（v3）：卫生扫描、资产完整性、结构统计、锚点 / id 完整性、外链安全属性、JS 语法。

用法：python3 scripts/check.py      退出码 0 = 全部通过
"""
import collections
import json
import pathlib
import re
import shutil
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = ["index.html", "app.js", "data_workbench.js", "styles.css", "README.md"]
SRC_SCAN = sorted(str(p.relative_to(ROOT)) for p in (ROOT / "src").rglob("*") if p.suffix in (".md", ".json", ".js", ".html", ".css", ".svg"))
BANNED = [
    (r"/Users/", "本机路径"),
    (r"Library/Application", "本机路径"),
    (r"xsec_token", "登录令牌"),
    (r"wxid_", "微信 ID"),
    (r"@chatroom", "微信群 ID"),
    (r"GPT[-\s]?6\.[12]\b", "旧模型字样"),
    (r"(?<![\d.])6\.[12](?![\d.])(?=\s*(?:版|模型|Pro|Turbo|mini))", "旧模型版本字样"),
    (r"(?<!\d)1[3-9]\d{9}(?!\d)", "疑似中国大陆手机号"),
    (r"cookie=|sessionid=|access_token=|[?&](?:signature|x-amz-signature|download_token|file_token)=", "凭据片段"),
    (r"https?://internal-api-[^/]+[.]larkoffice[.]com/", "飞书临时预览地址"),
]
# 面向读者的内部生产代号与制作台账口吻（回归校验，防止回流）
INTERNAL = [
    (r"BOOST-\d+", "内部批次代号"),
    (r"(?<![A-Za-z0-9])R[1-5]-A\d", "内部审校代号"),
    (r"(?<![A-Za-z0-9])R[1-5](?=[ ：:·/]|$|[\u4e00-\u9fff])(?![0-9])", "回放路线代号"),
    (r"(?<![A-Za-z0-9])A0[1-5](?![0-9])", "内部作者批次代号"),
    (r"补卡\s*\d+", "内部补卡编号"),
    (r"SVG-0\d", "SVG 规格编号"),
    (r"「补」字", "内部生产标签"),
    (r"规格供前端|前端可直接绘制|SVG 规格数量|交付核对", "设计规格书外泄"),
    (r"现场终稿|终稿|终表", "生产口吻标题"),
    (r"(?<![A-Za-z0-9])W\d+(?:–W\d+)?(?![0-9A-Za-z])", "周次代号"),
    (r"原生 SVG 架构图锚点", "占位口吻标题"),
    (r"微信晨间增量", "内部增量批次标题"),
    (r"(?<![A-Za-z])screen\s*\d+", "内部截图存档编号"),
    (r"本轮(?:补入|新增|审计)", "内部生产轮次口吻"),
    (r"不进入图库|交付统计与缺口", "内部生产台账口吻"),
]
EXPECT = {"slides": 65, "svgs": 20, "sop": 83, "resources": 152, "templates": 6, "questions": 35, "blindspots": 25, "eggs": 18, "errata": 128, "replays": 5}

problems, notes = [], []


def scan(name, text):
    for pat, label in BANNED:
        for m in re.finditer(pat, text):
            line = text.count("\n", 0, m.start()) + 1
            problems.append("%s:%d %s → %s" % (name, line, label, m.group(0)))


for name in FILES + SRC_SCAN:
    p = ROOT / name
    if p.exists():
        scan(name, p.read_text(encoding="utf-8"))


def visible_text(h):
    h = re.sub(r"<script\b.*?</script>|<style\b.*?</style>|<pre>.*?</pre>|<svg\b.*?</svg>", " ", h, flags=re.S)
    h = re.sub(r"<[^>]+>", " ", h)
    return re.sub(r"https?://\S+", " ", h)


_html_vis = visible_text((ROOT / "index.html").read_text(encoding="utf-8"))
_wb_vis = re.sub(r'"(url|id)": "[^"]*"', "", (ROOT / "data_workbench.js").read_text(encoding="utf-8"))
_wb_vis = re.sub(r"https?://[^\s\"]+", " ", _wb_vis)
for label_name, text in (("index.html 可见文本", _html_vis), ("data_workbench.js", _wb_vis)):
    for pat, label in INTERNAL:
        hits = re.findall(pat, text)
        if hits:
            problems.append("%s 出现%s ×%d（例：%s）" % (label_name, label, len(hits), hits[0]))

html = (ROOT / "index.html").read_text(encoding="utf-8")

# ---- 1. 现场图：磁盘 65/65 且全部被引用、引用全部存在
disk = sorted(p.name for p in (ROOT / "assets" / "slides").glob("*.webp"))
refs = re.findall(r'<img[^>]+src="assets/slides/([^"]+)"', html)
ref_set = set(refs)
for f in disk:
    if f not in ref_set:
        problems.append("assets/slides/%s 未被 index.html 引用" % f)
for f in sorted(ref_set):
    if not (ROOT / "assets" / "slides" / f).exists():
        problems.append("index.html 引用了不存在的图片 assets/slides/%s" % f)
if len(disk) != EXPECT["slides"]:
    problems.append("assets/slides 数量 %d，期望 %d" % (len(disk), EXPECT["slides"]))

# ---- 1a. 高清画质硬门禁：任何一张 max(w,h) < 800 或 w < 700 直接失败，永绝低清缩略图回流
MIN_LONG, MIN_W = 800, 700
try:
    from PIL import Image
except ImportError:
    print("高清画质门禁需要 Pillow：pip3 install Pillow")
    sys.exit(2)
low_res, dims = [], {}
for f in disk:
    with Image.open(ROOT / "assets" / "slides" / f) as im:
        w, h = im.size
    dims[f] = (w, h)
    if max(w, h) < MIN_LONG or w < MIN_W:
        low_res.append("%s %dx%d" % (f, w, h))
if low_res:
    print("高清画质门禁失败：%d 张低清图（要求长边 ≥ %dpx 且宽 ≥ %dpx）：" % (len(low_res), MIN_LONG, MIN_W))
    for x in low_res:
        print("  - assets/slides/" + x)
    sys.exit(1)
if dims:
    nw = min(dims, key=lambda k: dims[k][0])
    nl = min(dims, key=lambda k: max(dims[k]))
    ns = min(dims, key=lambda k: min(dims[k]))
    notes.append("高清门禁通过：%d 张全部长边 ≥ %dpx、宽 ≥ %dpx；实测最小宽 %dpx（%s %dx%d）、最小长边 %dpx、最短边 %dpx" % (
        len(disk), MIN_LONG, MIN_W, dims[nw][0], nw, dims[nw][0], dims[nw][1], max(dims[nl]), min(dims[ns])))
if "is-thumb" in html or "thumb-note" in html:
    problems.append("index.html 残留低清缩略图降级标记 is-thumb / thumb-note")
imgs = re.findall(r"<img\b[^>]*>", html)
for tag in imgs:
    for need in ('alt="', 'loading="lazy"', 'decoding="async"', 'data-lightbox="true"'):
        if need not in tag:
            problems.append("img 缺少 %s：%s" % (need, tag[:90]))
            break
    if re.search(r'alt=""', tag):
        problems.append("img 图注为空：%s" % tag[:90])

# ---- 2. 原生 SVG：20/20 内联，无残留占位
svg_src = sorted(p.name for p in (ROOT / "src" / "svg_diagrams").glob("svg_*.svg"))
figs = re.findall(r'<figure class="svg-diagram" id="fig-(svg\d+)">', html)
inline_svgs = len(re.findall(r'<svg[^>]*class="svg-inline"', html))
if len(svg_src) != EXPECT["svgs"]:
    problems.append("src/svg_diagrams 数量 %d，期望 %d" % (len(svg_src), EXPECT["svgs"]))
if len(set(figs)) != EXPECT["svgs"] or inline_svgs != EXPECT["svgs"]:
    problems.append("内联 SVG 图 %d / figure %d，期望 %d" % (inline_svgs, len(set(figs)), EXPECT["svgs"]))
for f in svg_src:
    key = "svg" + re.match(r"svg_(\d+)", f).group(1)
    if key not in figs:
        problems.append("%s 未内联进 index.html" % f)
if "<!-- SVG" in html or "<!--SVG" in html:
    problems.append("index.html 残留 <!-- SVG: 占位")
if "<?xml" in html:
    problems.append("index.html 残留 SVG 的 XML 声明")

# ---- 2b. SVG 几何回归：同一张图里不允许两个矩形节点完全重叠（svg_19 类事故）
for f in svg_src:
    s = (ROOT / "src" / "svg_diagrams" / f).read_text(encoding="utf-8")
    seen = {}
    for m in re.finditer(r'<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"', s):
        x, y, w, h = map(float, m.groups())
        if w >= 900:
            continue
        key = (x, y)
        if key in seen:
            problems.append("%s 有两个矩形起点重合于 (%g, %g)，节点会互相遮挡" % (f, x, y))
        seen[key] = (w, h)

# ---- 3. id 唯一 + 内部锚点
id_list = re.findall(r'\sid="([^"]+)"', html)
ids = set(id_list)
for k, n in collections.Counter(id_list).items():
    if n > 1:
        problems.append("重复 id：%s ×%d" % (k, n))
dead = 0
for href in sorted(set(re.findall(r'href="#([^"]*)"', html))):
    if href and href not in ids:
        dead += 1
        problems.append("index.html 断开的锚点 #%s" % href)
for ref in re.findall(r'url\(#([^)]+)\)', html):
    if ref not in ids:
        problems.append("SVG 引用了不存在的 id：%s" % ref)

# ---- 4. 外链安全属性
ext = re.findall(r'<a\b[^>]*href="https?://[^"]*"[^>]*>', html)
bad_ext = [t for t in ext if 'target="_blank"' not in t or 'rel="noopener noreferrer"' not in t]
for t in bad_ext[:10]:
    problems.append("外链缺少 target/rel：%s" % t[:100])
non_https = sorted(set(re.findall(r'href="(http://[^"]+)"', html)))
for u in non_https:
    notes.append("非 HTTPS 外链：%s" % u)

# ---- 4a. 每讲的索引、章首和精读都应指向同一处原文，且无需 JS 也能打开。
deck_rows = re.findall(r'<div class="deck-actions" data-deck="([^"]+)"[^>]*>(.*?)</div>', html, re.S)
deck_links = collections.defaultdict(list)
for chapter, row in deck_rows:
    target = re.search(r'<a class="deck-source"[^>]*href="(https://bytedance\.larkoffice\.com/wiki/[A-Za-z0-9]+#[A-Za-z0-9]+)"', row)
    if not target or row.count('class="deck-view"') != 1:
        problems.append("%s 缺少课件预览或飞书原文段落链接" % chapter)
    else:
        deck_links[chapter].append(target.group(1))
if (set(deck_links) != {"ch01", "ch02", "ch03", "ch04"}
        or any(len(urls) != 3 or len(set(urls)) != 1 for urls in deck_links.values())
        or len({url for urls in deck_links.values() for url in urls}) != 4):
    problems.append("应有四份不同的主论坛课件，每份在索引、章首和精读各有一个入口")
if 'id="deckDialog"' not in html or not re.search(r'<div [^>]*id="deckStage">\s*</div>', html):
    problems.append("课件阅读器应按需创建预览框")
notes.append("主论坛课件：%d 份，%d 组预览与原件入口" % (len(deck_links), len(deck_rows)))

# ---- 5. 模板残留 / 代码卡复制按钮
for leftover, label in (("@@", "@@占位"), ("{{", "{{模板变量"), (":::", ":::容器")):
    # 代码块里的文本不算残留
    stripped = re.sub(r"<pre>.*?</pre>", "", html, flags=re.S)
    stripped = re.sub(r"<svg\b.*?</svg>", "", stripped, flags=re.S)
    if leftover in stripped:
        i = stripped.index(leftover)
        problems.append("index.html 残留%s：…%s…" % (label, stripped[max(0, i - 40):i + 40].replace("\n", " ")))
pres = html.count("<pre>")
copy_btns = html.count("data-code-copy")
if pres != copy_btns:
    problems.append("代码块 %d 个，但复制按钮 %d 个" % (pres, copy_btns))
if "```" in re.sub(r"<pre>.*?</pre>", "", html, flags=re.S):
    problems.append("index.html 残留未解析的 ``` 代码围栏")

# ---- 6. 工作台数据体量
wb_text = (ROOT / "data_workbench.js").read_text(encoding="utf-8")
m = re.search(r"window\.JUEJIN_WB\s*=\s*(\{.*\});\s*$", wb_text, flags=re.S)
if not m:
    problems.append("data_workbench.js 结构无法解析")
else:
    wb = json.loads(m.group(1))
    got = {"sop": len(wb["playbook"]), "resources": len(wb["resources"]), "templates": len(wb["templates"]),
           "questions": len(wb["questions"]), "blindspots": len(wb["blindspots"]), "eggs": len(wb["easterEggs"]),
           "errata": len(wb["errata"]), "replays": len(wb["replays"])}
    for k, v in got.items():
        if v != EXPECT[k]:
            problems.append("工作台 %s 数量 %d，期望 %d" % (k, v, EXPECT[k]))
    for r in wb["resources"]:
        if not r["url"].startswith("https://"):
            problems.append("资源 %s 非 HTTPS：%s" % (r["id"], r["url"]))
    for p in wb["playbook"]:
        if p["ch"] not in ids:
            problems.append("SOP %s 指向不存在的章节 %s" % (p["id"], p["ch"]))
    if wb.get("meta", {}).get("sopCount") != EXPECT["sop"]:
        problems.append("工作台 meta.sopCount=%s，期望 %d" % (wb.get("meta", {}).get("sopCount"), EXPECT["sop"]))
    if html.count('class="pb-card"') != EXPECT["sop"]:
        problems.append("SOP 卡片 %d 张，期望 %d" % (html.count('class="pb-card"'), EXPECT["sop"]))
    if html.count('class="res-item"') != EXPECT["resources"]:
        problems.append("资源卡 %d 张，期望 %d" % (html.count('class="res-item"'), EXPECT["resources"]))
    if html.count('class="tpl-card"') != EXPECT["templates"]:
        problems.append("模板卡 %d 张，期望 %d" % (html.count('class="tpl-card"'), EXPECT["templates"]))
    if html.count('role="tab"') != 4 or html.count('role="tabpanel"') != 4:
        problems.append("工作台 Tab 不是 4 个")

# ---- 7. JS 语法（node --check）与内联脚本
node = shutil.which("node")
if node:
    for f in ("app.js", "data_workbench.js"):
        r = subprocess.run([node, "--check", str(ROOT / f)], capture_output=True, text=True)
        if r.returncode:
            problems.append("%s 语法错误：%s" % (f, r.stderr.strip()[:300]))
    scripts = re.findall(r"<script>(.*?)</script>", html, flags=re.S)
    for n, s in enumerate(scripts):
        r = subprocess.run([node, "--check"], input=s, capture_output=True, text=True)  # stdin，不落盘
        if r.returncode:
            problems.append("index.html 内联脚本 %d 语法错误：%s" % (n, r.stderr.strip()[:200]))
else:
    notes.append("未找到 node，跳过 JS 语法检查")

# ---- 8. HTML 结构粗检：标签配平
for tag in ("section", "figure", "details", "table", "div", "article", "pre", "svg", "dialog"):
    o = len(re.findall(r"<%s\b" % tag, html))
    c = html.count("</%s>" % tag)
    if o != c:
        problems.append("<%s> 开闭不配平：%d 开 / %d 闭" % (tag, o, c))

size = (ROOT / "index.html").stat().st_size
print("index.html %d B (%.1f KB) · data_workbench.js %d B · H2 %d · H3 %d · H4 %d · <img> %d · 内联 <svg> 图 %d（含图标共 %d 个 <svg>） · details %d · 代码卡 %d · 外链 %d 个（去重 %d）" % (
    size, size / 1024, (ROOT / "data_workbench.js").stat().st_size, html.count("<h2"), html.count("<h3"), html.count("<h4"),
    len(imgs), inline_svgs, len(re.findall(r"<svg\b", html)), html.count("<details"), pres, len(ext),
    len(set(re.findall(r'href="(https?://[^"]+)"', html)))))
print("现场图 磁盘 %d · 被引用 %d（去重）· SVG 源 %d · 已内联 %d · 死锚点 %d · 重复 id %d" % (
    len(disk), len(ref_set), len(svg_src), len(set(figs)), dead, sum(1 for v in collections.Counter(id_list).values() if v > 1)))
for n in notes:
    print("  提示：" + n)
if problems:
    print("发现 %d 个问题：" % len(problems))
    for p in problems:
        print("  - " + p)
    sys.exit(1)
print("全检通过：%d/%d 现场图、%d/%d 原生 SVG、零本机路径 / 手机号 / 令牌 / 群 ID / 旧模型字样、零死锚点、零重复 id、外链全部 noopener noreferrer、JS 语法合法。" % (
    len(ref_set), EXPECT["slides"], len(set(figs)), EXPECT["svgs"]))
