# 数字人小程序 · 整链路框架设计（技术基线 v2）

> **⚠️ 先读这一句：本设计是「在技术当前进度之上的增量升级」——不推翻、不重做、不造轮子。**
> 先读 `docs/STATUS_ALIGNMENT.md` 做现状比对，**只补缺口**；设计稿里的推荐基线与你的现有实现冲突时，**以你的现状为准**，回来改文档即可，不要求返工。

> 面向 **自媒体创作者 + OPC 一人创业者** 的 AI 数字人内容工厂小程序。
> 轻资产模式：**会员订阅 + 积分 + 礼品卡兑换**（无分销代理）。

## 一键话术（直接复制给技术 AI）

> 完整版见 [`docs/HANDOFF_PROMPT.md`](./docs/HANDOFF_PROMPT.md)。下面这段整段复制即可，不需要改：

```
你接手「数字人小程序」技术开发。先别写代码，先读文档对齐现状。
仓库：https://github.com/AIhubapi/digital-human-miniapp-design
按顺序读：README.md → 数字人小程序-整链路框架设计稿-v2.html → docs/STATUS_ALIGNMENT.md（开工第一步）→ contracts/ → docs/。
原则：这是「在技术当前进度之上的增量升级」，不推翻、不重做、不造轮子；先对齐现状再动手，只补缺口；与现有实现冲突以你现状为准，不要求返工；新增走新路由/新表/新 kind，旧字段标 deprecated 不删。
你先做三件事（别写代码）：① 填 docs/STATUS_ALIGNMENT.md 的现状与缺口清单；② 回答文档第 4 节三个问题；③ 给出「只补缺口」的最小改动清单（P0/P1/P2）。
技术问题你自己定，不要回头问用户；卡点优先找 GitHub 开源替代，给 1–3 个参考。
读完先回一段「现状摘要」：现状：… / 缺口：… / 与基线冲突项：… / 下一步：…
做完后把现状对齐结果与改动清单提交回仓库（docs/STATUS_ALIGNMENT.md 或提 PR），由技术总监安排对接后续开发。
技术总监先读 docs/STATUS_ALIGNMENT.md + docs/TECH_DIRECTOR_REPORT_TEMPLATE.md，按手里现有项目确认口径与排期，再按「增量迭代」推进，不推翻已有实现。
```

## 这是什么

- **定位**：写文案 → 数字人口播 → 多平台发布，一个小程序做完。
- **复用**：后端 `server.js`、`/api/gen` 管线、积分/月卡、微信支付回调链全部复用现有 `lehuimeng-video` 仓库。
- **增量升级（不推翻）**：在技术当前进度之上只补缺口，保留已有实现，不重写、不换栈、不造轮子。
- **新增**：小程序端、登录网关、文案 LLM、形象克隆接入、会员/礼品卡、内容审核、数据看板。

## 怎么读（技术开工顺序）

1. **设计稿（主文档）**：[`数字人小程序-整链路框架设计稿-v2.html`](./数字人小程序-整链路框架设计稿-v2.html) —— 1–12 节，含技术架构图、主链路、模块清单、变现模型、关键决策、技术难点与开源参考、升级原则、增量验收。
2. **技术架构图（独立版）**：[`技术架构图.html`](./技术架构图.html) —— 六层泳道 + 接口/表标注（已内嵌于设计稿第 4 节）。
3. **接口契约**：[`contracts/API.md`](./contracts/API.md) —— 复用/新增接口、kind 取值、RPC、错误码。
4. **数据模型**：[`contracts/DATA_MODEL.md`](./contracts/DATA_MODEL.md) —— 已有表 + 新增表 + 关系 + 计费口径。
5. **现状对齐**：[`docs/STATUS_ALIGNMENT.md`](./docs/STATUS_ALIGNMENT.md) —— 开工第一步：现状快照 + 缺口清单 + 三个待技术回答的问题。
6. **现有资产**：[`docs/EXISTING_ASSETS.md`](./docs/EXISTING_ASSETS.md) —— 现有仓库可复用的接口/能力/表。
7. **长期规划**：[`docs/ROADMAP.md`](./docs/ROADMAP.md) —— V1–V5 迭代节奏 + 可扩展设计 + 用户侧简单约束。
8. **决策记录**：[`docs/DECISIONS.md`](./docs/DECISIONS.md) —— D-000 ~ D-007 决策（含升级原则）。
9. **风险清单**：[`docs/RISKS.md`](./docs/RISKS.md) —— R1–R10 风险 + 开源参考池。
10. **技术总监回填模板**：[`docs/TECH_DIRECTOR_REPORT_TEMPLATE.md`](./docs/TECH_DIRECTOR_REPORT_TEMPLATE.md) —— 提审进度、技术推进、融合判断、对接方案、排期分工。
11. **一键话术**：[`docs/HANDOFF_PROMPT.md`](./docs/HANDOFF_PROMPT.md) —— 可直接复制给技术 AI / 技术总监。
12. **任务台账**：[`TASKS.md`](./TASKS.md) —— 任务001–004 的编号、状态与交付物索引。
13. **任务交付物（技术侧）**：[`docs/tasks/`](./docs/tasks/) —— 任务002 算力成本调研、任务003 最小自有管线。
14. **自有知识库 + 体检工具**：[`docs/knowledge/`](./docs/knowledge/)（铁律/字幕/音效/编排 4 份工艺文档）+ [`docs/scripts/`](./docs/scripts/)（4 个纯 Node 物料体检脚本）。

## 协作约定

- **技术问题不问用户**：选型与实现难题由助手给建议；用户只负责注册、登录、扫码确认。
- **不打乱技术进度**：先对齐现状再动手，只补缺口，不推翻已有实现；冲突以技术现状为准。
- 卡点优先找 GitHub 开源替代 / 等价最优方案，每难点给 1–3 个参考。
- 变更走 `docs/DECISIONS.md`，不改设计稿结论。

## 状态

**已审核通过 · 作为增量升级基线**。技术先读 `docs/STATUS_ALIGNMENT.md` 做现状比对，只补缺口、不推翻已有实现，再按本仓库开工。

## 目录

```
数字人小程序-框架设计/
├── README.md
├── TASKS.md                                # 任务编号总表（任务001–004）
├── 数字人小程序-整链路框架设计稿-v2.html   # 主设计稿（1–12 节）
├── 技术架构图.html                          # 技术架构图（独立版）
├── contracts/
│   ├── API.md
│   └── DATA_MODEL.md
└── docs/
    ├── HANDOFF_PROMPT.md     # 给技术 AI / 技术总监的一键话术
    ├── TECH_DIRECTOR_REPORT_TEMPLATE.md  # 技术总监回填模板
    ├── STATUS_ALIGNMENT.md   # 开工第一步：现状对齐 + 缺口清单
    ├── ROADMAP.md            # 长期迭代与可扩展设计
    ├── EXISTING_ASSETS.md
    ├── DECISIONS.md
    ├── RISKS.md
    ├── tasks/                # 任务002/003/004 交付物
    ├── knowledge/            # 自有知识库（铁律/字幕/音效/编排）
    └── scripts/              # 纯 Node 物料体检工具
```
