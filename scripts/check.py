#!/usr/bin/env python3
"""上线前自检：构建产物的卫生扫描、结构统计与内部锚点完整性。用法：python3 scripts/check.py"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FILES = ["index.html", "app.js", "data_workbench.js", "styles.css", "README.md"]
BANNED = [
    (r"/Users/", "本机路径"),
    (r"Library/Application", "本机路径"),
    (r"xsec_token", "登录令牌"),
    (r"wxid_", "微信 ID"),
    (r"@chatroom", "微信群 ID"),
    (r"GPT-6\.[12]\b", "旧模型字样"),
    (r"\b6\.2\b", "旧模型版本字样"),
    (r"\b1[3-9]\d{9}\b", "疑似手机号"),
    (r"cookie=|sessionid=|access_token=", "凭据片段"),
]

problems = []
for name in FILES:
    p = ROOT / name
    if not p.exists():
        continue
    text = p.read_text(encoding="utf-8")
    for pat, label in BANNED:
        for m in re.finditer(pat, text):
            line = text.count("\n", 0, m.start()) + 1
            problems.append("%s:%d %s → %s" % (name, line, label, m.group(0)))

html = (ROOT / "index.html").read_text(encoding="utf-8")
ids = set(re.findall(r'id="([^"]+)"', html))
for href in sorted(set(re.findall(r'href="#([^"]+)"', html))):
    if href not in ids:
        problems.append("index.html 断开的锚点 #%s" % href)
for leftover in ("@@", "{{", ":::"):
    if leftover in html:
        problems.append("index.html 残留模板标记 %s" % leftover)

size = (ROOT / "index.html").stat().st_size
print("index.html %.1f KB · H2 %d · H3 %d · details %d · 外链 %d" % (
    size / 1024, html.count("<h2"), html.count("<h3"), html.count("<details"),
    len(set(re.findall(r'href="(https?://[^"]+)"', html)))))
if problems:
    print("发现 %d 个问题：" % len(problems))
    for p in problems:
        print("  - " + p)
    sys.exit(1)
print("卫生扫描通过：无本机路径、令牌、群 ID、旧模型字样或断开锚点。")
