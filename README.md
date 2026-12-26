# 掘金 XLab 2026：AI 带来的新生意 · 全天深度复盘学习手册

> 在线阅读：<https://siuserxiaowei.github.io/juejin-xlab-2026/>

2026 年 12 月 26 日，稀土掘金在深圳大中华希尔顿酒店举办 2026 JueJinXLab 年度大会（主题「AI 带来的新生意」）。本仓库是这场大会的全天深度复盘与交互式学习手册：把上午主论坛约 5.3 万字逐字稿、下午四个分会场约 21.3 万字回放与整理材料，拆成 15 个高密度正文章节、一张交互学习工作台和一份折叠附录。

## 内容

- **导读与全局地图**：五会场时间轴、15 张章节卡片一键直达、「全天五个会场其实在讲同一件事」五步链。
- **上午主论坛 5 章**：宋蕴真开场（杰文斯悖论与外置注意力）、张治强（产业重构与回本周期算法）、张宏波（MoonBit 架构全拆解）、石乐欧（空间计算与旧地翻新）、60 分钟压轴圆桌（老麦 × 周琪 × 王自如五轮交锋与完整推理链）。
- **Agent 实践专场 5 章**：古思为（Auto 规范、PR babysitter、stand-in）、Archer（ego(lite) 架构、两层 Skill、CodeAct、准流式视觉主循环）、尤毅（Router Agents 四层架构）、柳宣泽（企业 Context 三要素）、李子骅（Code Review Agent 与隐性决策），附 10 条可抄作业的架构模式。
- **下午分会场 3 章**：TRAE OPC 一人公司五步闭环、AI 新增长 13 条获客与转化 SOP、出海 Build for the World 五讲与 10 条打法，含播客开放麦与 21 展区。
- **思辨与学习 2 章**：5 条共识 × 4 处分歧 × 红队 A/B/C/D 去水分过滤器；30 问、20 盲点、现场彩蛋与 2027 Q1 行动路线图。
- **学习工作台**：42 条 SOP 按会场与角色筛选、一键复制；搜狐五路官方回放直达；章节阅读进度；四类人群可勾选行动清单（数据只存本机 `localStorage`，前缀 `juejin-xlab-2026:`）。
- **附录（折叠）**：66 组转写勘误词典（可筛选）、五大议程冲突裁决、口述与课件数字口径表、素材覆盖说明、公开来源索引。

## 目录结构

```text
juejin-xlab-2026/
├── src/
│   ├── template.html       # 页面骨架：顶栏、Hero、目录、正文、页脚
│   ├── styles.css          # 纸白 + 深墨 + 掘金蓝的书刊排版与响应式
│   ├── app.js              # 进度、目录联动、全站高亮检索、工作台筛选、勾选持久化
│   ├── chapters/           # ch00–ch17 Markdown 源（含 :::tldr / :::quote / :::chain 等自定义块）
│   └── data/               # playbook.json（42 条 SOP）、actions.json、errata.json、replays.json
├── scripts/check.py        # 上线前自检：本机路径 / 令牌 / 群 ID / 旧模型字样 / 断开锚点
├── build.py                # 零依赖构建：src/ → index.html / styles.css / app.js / data_workbench.js
└── index.html styles.css app.js data_workbench.js   # 构建产物（GitHub Pages 直出）
```

## 本地预览与重建

```bash
python3 build.py              # 修改 src/ 后重建（零第三方依赖）
python3 scripts/check.py      # 上线前卫生自检
python3 -m http.server 8000   # 本地预览 http://localhost:8000/
```

## 说明

社区独立公益整理，基于大会当天授权转写、参会者整理稿、直播截图与公开议程，由多路模型分视角精读、交叉核验后合稿。嘉宾口述数字未经审计，口径与勘误统一见附录。站点不包含原始录音、完整逐字稿或未脱敏截图，与文中任何厂商无合作或分佣关系。
