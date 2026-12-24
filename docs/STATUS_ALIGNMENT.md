# 现状对齐与增量缺口清单（技术开工第一步）

> **目的**：在写任何一行新代码前，先回答「现状是什么、还差什么」。
> **规则**：本文件是「技术现状 → 设计稿」的差异比对表，**不是需求命令**。技术填完它，助手据此更新设计稿，只补缺口，不推翻已有实现。

## 0. 三条铁律（先于一切）

1. **保留优先**：已经能跑通的接口、页面、表、脚本，一律保留复用；不重写、不重构、不换栈。
2. **新增不替换**：需要新能力时走「新增路由 / 新增表 / 新增 kind」，旧路由与旧字段保持兼容（旧字段标 `deprecated`，不删除）。
3. **冲突以现状为准**：设计稿第十一节是「推荐基线」，若与技术已做工作冲突，**以技术现状为准**，回来改文档，不要求技术返工。

## 1. 比对方法

1. 技术列出**当前已完成 / 进行中**的工作（分支、提交、未提交改动、待上线功能）。
2. 与设计稿第 3–7 节、`contracts/API.md`、`contracts/DATA_MODEL.md` 逐项比对。
3. 产出两张表：**① 已具备（不动）**、**② 缺口（待补）**。
4. 缺口按「P0 上线必需 / P1 体验增强 / P2 后续」分级，只做 P0，P1/P2 入 backlog。

## 2. 现状快照（已知，需技术确认/补充）

> 以下为助手从现有仓库（`lehuimeng-video`、`Lhm`）读到的公开事实，**可能滞后于技术最新进度**，请技术在此直接补充。

| 领域 | 已知现状 | 技术最新进度（请填） |
|---|---|---|
| 后端 | `server.js` 零依赖；`/api/health` `/api/catalog` `/api/gen` `/api/gen/:id` `/api/ladder` `/api/pay/notify` | |
| 生成管线 | `CATALOG`：image/imageedit/video/avatar/music/compose/voiceclone/replicate/batch | |
| 阶梯 | `FILM_LADDER`：video_15(L0 live) / video_30(L1 live) / video_60~300(gated) | |
| 积分/月卡 | RPC：`wallet_state` `spend_credits` `refund_credits` `place_order` `redeem_card` `admin_me` | |
| 套餐 | `PACKS`：trial 19.9 / lite 99 / std 299 / pro 699 | |
| 支付 | `pay/` 微信支付 APIv3 回调，凭据仅 env，缺失回 503 | |
| 前端 | `index.html` / `app-desktop.html` / `admin.html` / `ladder.html` / `sell*.html` | |
| 数据 | WorkBuddy Cloud SDK；表 `jobs` `ledger` `projects` | |
| i18n | zh-CN / en-US | |
| 上游 | `api.beatra.cn/v1`（Bearer BEATRA_KEY） | |

## 3. 缺口清单（模板，技术按实际勾选/修改）

> 状态：`✅ 已具备（复用）` / `🔧 进行中` / `⬜ 待补` / `⛔ 不做`
> 优先级：P0 上线必需 / P1 增强 / P2 后续

| # | 能力 | 现状 | 状态 | 优先级 | 备注 |
|---|---|---|---|---|---|
| G-01 | 小程序登录 `/api/wx/login`（openid ↔ WorkBuddy 用户映射） | 未见 | ⬜ | P0 | 只增不改 |
| G-02 | 文案生成 `/api/script`（LLM） | 未见 | ⬜ | P0 | 可复用 SDK llm |
| G-03 | 小程序端页面（首页/工作台/我的/会员） | 新建 | ⬜ | P0 | 原生或沿用技术已选框架 |
| G-04 | 礼品卡兑换前端入口 + 核销记录 | 有 `redeem_card` RPC，无小程序入口 | ⬜ | P0 | 复用 RPC |
| G-05 | 会员权益控制（档位→可用能力） | 有 PACKS，无权益位 | ⬜ | P1 | 开关式，不改账期 |
| G-06 | 内容合规审核 `/api/review` + AI 标识 | 未见 | ⬜ | P0 | 合规红线 |
| G-07 | 形象克隆（预置形象兜底） | 有 voiceclone kind | 🔧 | P1 | 沿用现有管线 |
| G-08 | 分发：下载成片 + 复制文案 + 多尺寸导出 | 未见 | ⬜ | P0 | 兜底方案 |
| G-09 | 数据看板 `/api/analytics/summary` | 未见 | ⬜ | P2 | 后续 |
| G-10 | 多语种扩展（日/粤） | 仅 zh/en | ⬜ | P2 | 后续 |

## 4. 需要技术回答的三个问题（只此三个，不做技术追问）

1. 你**当前正在做**什么（分支/未提交/计划中）？——助手据此避免撞车。
2. 上表 G-01~G-10 哪些**已经做/正在做**？——勾选即可。
3. 第十一节 6 项推荐基线，哪些**和你的实现不一样**？——只列不一样的。

> 回答后，助手更新设计稿与 `docs/DECISIONS.md`，技术无需返工。
