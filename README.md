# 掘金 XLab 2026：AI 带来的新生意 · 全天深度复盘图文学习手册 v3.6

> 在线阅读：<https://siuserxiaowei.github.io/juejin-xlab-2026/>

2026 年 12 月 26 日，稀土掘金在深圳大中华希尔顿酒店举办 2026 JueJinXLab 年度大会（主题「AI 带来的新生意」）。本仓库是这场大会的全天深度复盘与交互式图文学习手册：上午主论坛三源对齐稿 + 全天 5 路官方回放，经 25 个 Agent 全流程精读，拆成 15 个高密度正文章节、一张四合一学习工作台和两份折叠附录。

## v3.6 在手册里看主论坛原版 PPT

- 从[主论坛课件索引](https://siuserxiaowei.github.io/juejin-xlab-2026/#slides-index)、第 1–4 章开头或各讲精读点「看原版 PPT」。手册会载入飞书嘉宾表，点对应行最右侧的 PDF 文件名即可阅读。用「返回」回到刚才的位置。
- 电脑端可用预览底部的工具栏前后翻页、输入页码或缩放。点一下正文后可按 Page Up / Page Down。手机上可横滑表格找附件，打开后上下滑动阅读。
- 若内嵌页无法显示，用「打开原课件」在新窗口进入对应行。访问权限由飞书管理，必要时请登录有权限的账号。仓库只保存大会嘉宾表的段落链接，原件和预览均由飞书提供。

## v3.5 主论坛课件精读

[按嘉宾查课件](https://siuserxiaowei.github.io/juejin-xlab-2026/#slides-index) · [宋蕴真](https://siuserxiaowei.github.io/juejin-xlab-2026/#ch01-s16) · [张治强](https://siuserxiaowei.github.io/juejin-xlab-2026/#ch02-s15) · [张宏波](https://siuserxiaowei.github.io/juejin-xlab-2026/#ch03-s22) · [石乐欧](https://siuserxiaowei.github.io/juejin-xlab-2026/#ch04-s16)

- 导读增加主论坛四讲索引，逐份核对 16、37、26、31 页课件，共 110 页。页码按每份 PDF 物理页序计，含封面。公开手册保留题名、页码和归纳，原文件与非公开地址不入库。
- 第 1–4 章将现场转写、课件材料和编者练习分开，补入新增消费验证、工厂投诉排查、装配冲突检查和 XR 换展试算。同步修正静态回本公式、源码 Token 与费用口径、HIVE（蜂巢）平台名及相关复习题和工作台条目。
- 沿用 v3.4 高清门禁与站点署名。65 张高清现场图、20 张 SVG、83 条 SOP 和 152 条公开资源的数量不变。

## v3.4 全站高清图片净化

- 删除 11 张微信低清缩略图（118×210 至 373×210），第 00 章「现场与课件证据图」改为 3 张高清横屏主论坛 / TRAE / Agent 架构 PPT。
- 从参会者回放页高清原图补入 11 张去重 PPT 帧（第 00 / 03 / 10 / 11 章），全站保持 **65 张高清现场与 PPT 帧**，最小尺寸 920×720、最短边 535px。
- `scripts/check.py` 新增高清画质硬门禁：任一图 `max(w, h) < 800` 或 `w < 700` 直接非 0 退出；`build.py` 同步拒收低清图，并移除「现场缩略图」降级标签与样式。

## v3.3 更新

- 合入会后补充与核验：主论坛、Agent 专场、分会场各章新增「会后补充与核验」小节，事实、推断与待补证分层标注。
- 第 12 章补入 3 张去重真实 PPT（LobeHub 生命周期、企业试点双引擎、广告规则化），增长 SOP 扩至 G1–G16，工作台新增 P81–P83。
- 体量口径统一为 **65 张精选现场/PPT WebP、20 张原生 SVG、83 条 SOP、152 条资源**。
- 前端打磨：320–1440px 全断点 0 横向溢出、主按钮与弱提示字三主题均达 WCAG AA（≥ 4.5:1）、SVG 灯箱按视口高度等比缩放。
- 作者署名：Hero 署名条、顶栏 X 入口、页脚作者卡与 JSON-LD 统一指向 [@xiaoweiAgents](https://x.com/xiaoweiAgents)。

## v3.2 氛围背景与三主题

- 顶栏右侧 `明 / 纸 / 暗` 三主题一键切换（默认「深空峰会夜」暗色），`✦` 开关星尘粒子；两者写入 `localStorage`，`<head>` 内联脚本预初始化，首屏无闪烁。
- 固定极光弥散光晕（掘金蓝 / 赛博青 / 琥珀金）+ 两侧工程点阵 + Hero 工程网格渐隐 + 轻量 Canvas 星尘连线（≤30fps、页面隐藏即暂停、`prefers-reduced-motion` 自动关闭）。
- 顶栏、Hero 胶囊与数据条、4-Tab 工作台用玻璃拟态与 1px 微光顶边；20 张原生 SVG 在三主题下统一保留柔和纸卡画布。

## v3 体量

| 资产 | 数量 | 位置 |
|---|---|---|
| 高清现场实拍与 PPT 帧（WebP，长边 ≥ 800px，点击灯箱放大） | 65 张 | `assets/slides/` |
| 原生 SVG 架构与业务流程图（构建时内联） | 20 张 | `src/svg_diagrams/` |
| 可抄作业 SOP（按会场 / 角色筛选、一键复制） | 83 条 | `src/data/playbook.json` |
| 生产工程模板（Schema / 契约 / YAML / Prompt / Checklist） | 6 套 | `src/data/templates.json` |
| 嘉宾公司 / 产品 / 开源直达资源（全部 HTTPS） | 152 条 | `src/data/resources.json` |
| 追问 · 盲点 · 彩蛋 | 35 · 25 · 18 | `src/data/questions.json` 等 |
| 转写勘误词典 | 128 条 | `src/data/errata.json` |
| 搜狐官方回放入口 | 5 路 | `src/data/replays.json` |

## 内容

- **导读与全局地图**：五会场时间轴、章节卡片一键直达、现场证据图与全天主线总图。
- **上午主论坛 5 章**：宋蕴真、张治强、张宏波（MoonBit）、石乐欧、60 分钟压轴圆桌（老麦 × 周琪 × 王自如）。
- **Agent 实践专场 5 章**：古思为、Archer、尤毅、柳宣泽、李子骅，附 6 套生产工程模板与公开工程证据。
- **下午分会场 3 章**：TRAE OPC、AI 新增长现场（截图层）、出海 Build for the World。
- **思辨与学习 2 章**：共识 × 分歧 × 红队过滤器；35 问、25 盲点、18 彩蛋与 2027 Q1 路线图。
- **学习工作台（4 Tab）**：实战 SOP · 生产模板 · 直达资源 · 复习打卡与 5 路回放；阅读进度与勾选只存本机 `localStorage`（前缀 `juejin-xlab-2026:`）。
- **附录 A / B（折叠）**：128 条勘误与五大冲突裁决；152 条公开资源、5 路回放与多模型协作说明（大表可筛选）。

## 目录结构

```text
juejin-xlab-2026/
├── assets/slides/          # 65 张高清现场实拍与 PPT 帧（WebP）
├── src/
│   ├── template.html       # 页面骨架：顶栏、Hero、目录、正文、灯箱、页脚
│   ├── styles.css          # 纸白 + 深墨 + 掘金蓝书刊排版、画廊、SVG 卡、代码卡、工作台、灯箱
│   ├── app.js              # 进度、目录联动、全站检索、4 Tab 工作台、复制、勾选同步、灯箱
│   ├── chapters/           # ch00–ch17 Markdown 源（:::tldr / :::quote / :::chain、<!-- SVG:... --> 占位、![图注](assets/slides/...)）
│   ├── svg_diagrams/       # 20 张原生 SVG + svg_manifest.json（图题与图注）
│   └── data/               # playbook / templates / resources / questions / blindspots / easter_eggs / actions / errata / replays / meta
├── scripts/check.py        # 全量自检：卫生扫描、内部代号回归、65/65 图、20/20 SVG 与节点重叠、锚点与 id、外链 rel、JS 语法、标签配平
├── build.py                # 零依赖构建：src/ → index.html / styles.css / app.js / data_workbench.js
└── index.html styles.css app.js data_workbench.js   # 构建产物（GitHub Pages 直出）
```

## 本地预览与重建

```bash
python3 build.py              # 修改 src/ 后重建（零第三方依赖）
python3 scripts/check.py      # 上线前全量自检（退出码 0 = 通过）
python3 -m http.server 8000   # 本地预览 http://localhost:8000/
```

## 说明

社区独立公益整理，基于主论坛四份嘉宾课件、大会当天授权转写、5 路官方回放、参会者整理稿、直播截图与公开议程，由多路模型分视角精读、交叉核验后合稿。搜狐主论坛回放标称 01:58:52，墙钟约 09:38:42–11:37:34，止于圆桌议题三老麦发言（01:58:50 句中截断），后半以飞书完整轴补齐。嘉宾口述数字未经审计，口径与勘误统一见附录。站点不包含原始录音、完整逐字稿或未脱敏截图，与文中任何厂商无合作或分佣关系。
