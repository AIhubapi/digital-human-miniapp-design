# 现状对齐与增量缺口清单（评估侧填写 · 待技术总监复核）

> **目的**：在写任何一行新代码前，先回答「现状是什么、还差什么」。
> **规则**：本文件是「技术现状 → 设计稿」的差异比对表，**不是需求命令**。技术填完它，助手据此更新设计稿，只补缺口，不推翻已有实现。
> **填写口径（2026-12-24 修订）**：本表由**评估侧**填写，依据两条：① 设计稿与 `docs/EXISTING_ASSETS.md` 记录的乐惠盟（`lehuimeng-video`）现状；② 本地「同城数字人口播」小程序 v1.0.0 源码实测（`app.json` / `utils/` / `pages/` / `提审材料-同城数字人口播.md`）。性质为**评估与可行性分析**，不替代技术总监的技术性报告；技术总监的提审进度、技术推进与回填结论见 `docs/TECH_DIRECTOR_REPORT_TEMPLATE.md`（待其填写）。

## 0. 三条铁律（先于一切）

1. **保留优先**：已经能跑通的接口、页面、表、脚本，一律保留复用；不重写、不重构、不换栈。
2. **新增不替换**：需要新能力时走「新增路由 / 新增表 / 新增 kind」，旧路由与旧字段保持兼容（旧字段标 `deprecated`，不删除）。
3. **冲突以现状为准**：设计稿第十一节是「推荐基线」，若与技术已做工作冲突，**以技术现状为准**，回来改文档，不要求技术返工。

## 1. 比对方法

1. 列出**当前已完成 / 进行中**的工作（分支、提交、未提交改动、待上线功能）。
2. 与设计稿第 3–7 节、`contracts/API.md`、`contracts/DATA_MODEL.md` 逐项比对。
3. 产出两张表：**① 已具备（不动）**、**② 缺口（待补）**。
4. 缺口按「P0 上线必需 / P1 体验增强 / P2 后续」分级，只做 P0，P1/P2 入 backlog。

## 2. 现状快照（评估侧实测）

> 上半部分为设计稿记录的 `lehuimeng-video` 基线（沿用其描述，未在本次小程序仓库内验证）；下半部分为「同城数字人口播」小程序 v1.0.0 实测。

| 领域 | 已知现状（设计稿记录 · 乐惠盟） | 评估侧实测（同城数字人口播小程序 v1.0.0） |
|---|---|---|
| 后端 | `server.js` 零依赖；`/api/health` `/api/catalog` `/api/gen` `/api/gen/:id` `/api/ladder` `/api/pay/notify` | **未调用任何自建 HTTP 后端**；数据/文件走微信云开发（`wx.cloud.init({env:'lum-prod-d0go0obln7e9bcfe7', traceUser:true})`），封装在 `utils/cloud.js`（`db / uploadFile / add / getList / doc / callFunction`）。`server.js /api/*` 与 RPC 在小程序内无调用点 |
| 生成管线 | `CATALOG`：image/imageedit/video/avatar/music/compose/voiceclone/replicate/batch | 无 `CATALOG` 概念。`utils/generator.js` 用关键词规则 `guessPlan()` 出方案：口播/数字人/照片→avatar 60s 360 分；燃曲/音乐→music 120s 360 分；空镜/红叶→video 15s 240 分；其余→audio 120s 360 分。提交写云数据库集合 `tasks`（`{prompt, plan, status:'queued', credits, source:'miniprogram', createdAt}`），3s 轮询 `tasks` 文档，`succeeded/done` 后读 `works` 集合取 `videoUrl/coverUrl`。**把 tasks 变成 works 的执行方不在小程序仓库内** |
| 阶梯 | `FILM_LADDER`：video_15(L0 live) / video_30(L1 live) / video_60~300(gated) | 无阶梯；时长/积分写死在 `guessPlan()`（15/60/120 秒，240/360 积分），未接 `FILM_LADDER` |
| 积分/月卡 | RPC：`wallet_state` `spend_credits` `refund_credits` `place_order` `redeem_card` `admin_me` | **积分为本地 storage 模拟**：key `digital_human_studio_v1`，默认 `credits:600`；`utils/store.js` 的 `spendCredits/addCredits` 只改本地；任务失败本地 `addCredits` 退回。未接任何 RPC，无月卡、无流水 |
| 套餐 | `PACKS`：trial 19.9 / lite 99 / std 299 / pro 699 | 无套餐、无会员；「我的」页仅展示本地积分 |
| 支付 | `pay/` 微信支付 APIv3 回调，凭据仅 env，缺失回 503 | 未接支付；虚拟支付已开通（OfferID 1450769117）未接页面；「兑换算力」仅 `showModal` 提示联系客服 |
| 前端 | `index.html` / `app-desktop.html` / `admin.html` / `ladder.html` / `sell*.html` | **微信原生小程序**（WXML/WXSS/JS，`navigationStyle:custom`，深色主题），AppID `wxd3a6c1f2dd44f6e8`，项目名 `tongcheng-digital-avatar`，已上传开发版 1.0.0。**7 页**：tabBar 4 页 `chat`（对话）/ `featured`（精选）/ `assets`（资产）/ `mine`（我的）+ 辅助 3 页 `share` / `create-avatar` / `clone-voice`。无独立会员/钱包页、无独立任务进度页（进度内嵌在对话生成卡） |
| 数据 | WorkBuddy Cloud SDK；表 `jobs` `ledger` `projects` | 微信云开发数据库，实测集合：`tasks`（写+轮询）、`works`（读）、`assets`（写+读，`type: avatar / voice`）；云存储 `avatars/*.jpg`、`voices/*.mp3`。未见 `users / wallets / ledger / orders / jobs / projects / avatars / templates / giftcards / analytics` |
| 登录 | 需新增 `/api/wx/login` | 无 `wx.login`、无 token、无用户表映射；身份靠云开发隐式 `_openid`（`traceUser:true`）；`app.js` 标 `mode:'demo'` |
| 资产 | 形象库/声音克隆 | `create-avatar` 仅上传正脸照到云存储并写 `assets(type:avatar)`，无克隆、无授权书；`clone-voice` 仅录音 ≤20s 上传并写 `assets(type:voice)`，无克隆、无试听 |
| 合规 | 内容审核 + AI 标识 + 授权书留档 | 均未实现；提审材料已备隐私指引与 AIGC 说明文案 |
| 分发 | 下载成片 + 复制文案 + 多尺寸导出 | 仅 `share` 页 `onShareAppMessage/onShareTimeline` 分享卡片；无保存相册、无复制文案/话题、无多尺寸导出 |
| i18n | zh-CN / en-US | 仅中文，无 i18n 机制 |
| 上游 | `api.beatra.cn/v1`（Bearer BEATRA_KEY） | 小程序不直连任何上游；生成由云端 `tasks` 执行方负责 |

## 3. 缺口清单（评估侧判断，待技术总监确认）

> 状态：`✅ 已具备（复用）` / `🔧 进行中` / `⬜ 待补` / `⛔ 不做`　优先级：P0 上线必需 / P1 增强 / P2 后续

| # | 能力 | 现状（实测） | 状态 | 优先级 | 备注 |
|---|---|---|---|---|---|
| G-01 | 小程序登录 `/api/wx/login`（openid ↔ WorkBuddy 用户映射） | 无显式登录；云开发隐式 `_openid` 可作身份 | 🔧 | P1 | 云开发身份已够跑 V1；跨端账号/支付时再补云函数 `wxLogin`，`/api/wx/login` 作可选兼容路由 |
| G-02 | 文案生成 `/api/script`（LLM） | 无；文案由用户手输或示例 | ⬜ | P0 | 新增云函数 `script`（`topic/track/duration` → 口播稿），复用 WorkBuddy Cloud SDK llm 或通义 |
| G-03 | 小程序端页面 | 已有 7 页 | ✅ | — | 沿用 4 tab 对话式，不重排；会员/钱包并入「我的」页增量区块 |
| G-04 | 礼品卡兑换入口 + 核销记录 | 仅 `showModal` 提示联系客服 | ⬜ | P0 | 「我的 → 兑换算力」改卡密输入 → 云函数 `redeemCard` → `redeem_card` RPC |
| G-05 | 会员权益控制 | 无会员、无套餐、无权益位 | ⬜ | P1 | 沿用 `PACKS`，云函数读档位 → 能力开关 |
| G-06 | 内容合规审核 + AI 标识 | 均无 | ⬜ | P0 | 云函数 `review`（`msgSecCheck` 文本 + `mediaCheckAsync` 画面）；成片叠「AI 生成」角标 |
| G-07 | 形象克隆（预置兜底） | 仅采集（正脸照/录音上传），无克隆、无授权书 | 🔧 | P1 | 补 `licenseDoc/consentAt`；克隆走 Beatra `minimax-voice-clone` + `wan2.7-i2v` |
| G-08 | 分发：下载成片 + 复制文案 + 多尺寸导出 | 仅分享卡片 | 🔧 | P0 | P0 先补保存相册 + 复制文案/话题；多尺寸导出 P1 |
| G-09 | 数据看板 | 无 | ⬜ | P2 | 后续由 `jobs/ledger/orders` 汇总 |
| G-10 | 多语种扩展 | 仅中文 | ⬜ | P2 | 云函数 `script` 加 `lang`，小程序文案层先接 en-US |

## 4. 三个问题的评估侧回答（待技术总监确认/更正）

**1. 当前正在做什么（分支/未提交/计划中）？**
- 评估侧掌握：小程序 v1.0.0 已上传开发版（2026-12-24），提审材料已备（类目/隐私/AIGC 说明/测试路径），处于提审阶段；本地目录即 1.0.0 源码，无独立开发分支记录。
- 技术总监侧的真实进度（提审状态、在研分支、未提交改动、排期）**待其本人在技术性报告中给出**，本表不代填。

**2. G-01~G-10 哪些已做/在做？**
- ✅ 已具备：G-03
- 🔧 部分具备：G-01（隐式身份可用）、G-07（仅采集）、G-08（仅分享卡片）
- ⬜ 待补：G-02、G-04、G-06（P0）；G-05（P1）；G-09、G-10（P2）
- ⛔ 不做：暂无

**3. 第十一节 6 项推荐基线，哪些和实现不一样？**

| # | 推荐基线 | 实测现状 | 是否一致 |
|---|---|---|---|
| 1 | 小程序技术栈：微信原生 | 微信原生，7 页 | 一致 |
| 2 | 形象克隆：预置兜底 + Beatra 管线 | 仅采集，克隆未接 | 方向一致，进度落后（P1） |
| 3 | 分发：下载 + 复制文案 + 多尺寸导出 | 仅分享卡片 | 方向一致，能力更弱（P0 补兜底） |
| 4 | 阶梯：首期 L0(15s)/L1(30s) | 无阶梯，`guessPlan()` 写死 15/60/120s、240/360 分 | **不一致** |
| 5 | 会员/礼品卡：19.9/99/299/699 + 50/100/300 | 无会员、无套餐、无礼品卡，虚拟支付未接页面 | **不一致** |
| 6 | 多语种：zh-CN/en-US | 仅中文，无 i18n | **不一致** |

**额外冲突项（基线未列）**

| 项 | 设计稿假设 | 实测现状 | 处理建议 |
|---|---|---|---|
| 后端形态 | 小程序 → `server.js /api/*` + Cloud SDK RPC | 小程序 → 微信云开发（`tasks/works/assets` + 云存储） | 以现状为准：新增能力以云函数挂载，`server.js` 作为可选上游由云函数调用 |
| 积分账本 | RPC `wallet_state/spend_credits/refund_credits` | 本地 storage 模拟（默认 600 分） | 本地 mock 标 `deprecated` 仅作展示；新增云函数走真实扣费 |
| 任务模型 | `jobs` 表 + `/api/gen/:id` 轮询 | `tasks` 集合 + 3s 轮询；结果在 `works` | 沿用 `tasks/works`，加字段不删旧字段 |
| 页面结构 | 8 主页面 + 2 辅助 | 4 tab + 3 辅助 | 沿用现状：对话=首页+创作台+进度，资产=成片库+形象+声音，我的=钱包+设置 |

## 5. 可行性评估（评估侧）

### 5.1 两套体系能否融合：能，但要选对边界

乐惠盟（`lehuimeng-video`，Node `server.js` + `/api/gen` + RPC + 微信支付）与同城数字人口播小程序（微信云开发）是两套并行体系。可行性结论：

- **可融合的公共面**：生成能力（`/api/gen` 的 avatar/voiceclone/compose）、积分/月卡（RPC）、支付回调（`/api/pay/notify`）、内容报价（`/api/catalog`）。这些都在服务端，小程序通过「云函数 → HTTP」调用即可复用，密钥留在服务端 env。
- **融合方式（推荐）**：小程序继续用云开发做前端数据与会话；**新增一层云函数适配器**（`genSubmit / wallet / redeemCard / script / review`），由它去调 `server.js` 或 RPC。小程序不改成 HTTP 客户端，`server.js` 不改签名。
- **不建议**：把小程序迁到 HTTP 直连 `server.js`、或把云开发数据迁到 `jobs` 表。两者都会推翻现有 1.0.0 实现，违反增量原则。
- **前提待确认（卡点）**：① `tasks → works` 的执行方是谁（云函数/外部 worker），归谁维护；② 云函数里调用 `wallet_*` RPC 的凭据与权限；③ `server.js` 是否公网可达、是否有小程序侧鉴权。这三点只有技术总监能回答。

### 5.2 候选改动清单（评估侧建议，排期以技术总监为准）

**P0 · 上线必需**

| # | 改动 | 落点 | 对应缺口 | 验收 |
|---|---|---|---|---|
| P0-1 | 生成任务真实化：确认 `tasks→works` 执行方；新增云函数 `genSubmit`（写 `tasks` 增 `kind/planId/idem`，幂等防重） | 云函数 `genSubmit`；`chat.js onStart` 一处替换 | G-01/G-02 前置 | 提交→轮询→`works` 出 `videoUrl`；重复点击不重复建任务 |
| P0-2 | 计费切云端：云函数 `wallet`（内部调 `wallet_state/spend_credits/refund_credits`）；本地 `store.spendCredits/addCredits` 标 `deprecated` | 云函数 `wallet`；`generator.createTask` 改调云端 | G-01/G-05 前置 | 并发不超扣；失败自动退回；余额与云端一致 |
| P0-3 | 文案 LLM：云函数 `script`（`topic/track/duration` → `{script, shots}`），生成卡展示可编辑文案 | 云函数 `script`；`chat.wxml` 生成卡加文案区 | G-02 | 输入选题出可编辑口播稿 |
| P0-4 | 礼品卡入口：`mine` 页改卡密输入 → 云函数 `redeemCard` → `redeem_card` RPC | 云函数 `redeemCard`；`mine.js onRedeem` | G-04 | 有效卡密到账、重复核销被拒、有记录 |
| P0-5 | 合规：云函数 `review`（`msgSecCheck` + `mediaCheckAsync`）；成片叠「AI 生成」角标；`works` 增 `aiLabel` | 云函数 `review`；`genSubmit` 前置调用 | G-06 | 违规被拦；成片可见 AI 标识 |
| P0-6 | 分发兜底：`share`/`assets` 页加保存相册、复制文案、复制话题 | `share.js`/`assets.js` 增量按钮 | G-08 | 成片可存相册、文案可一键复制 |
| P0-7 | 提审收尾（用户动作）：后台填类目/隐私/AIGC，扫码提交审核 | 提审材料已备 | — | 1.0.0 进入审核 |

**P1 · 体验增强**：P1-1 会员权益控制（G-05）；P1-2 形象克隆 + 授权书（G-07）；P1-3 阶梯对齐 `FILM_LADDER`（先 L0/L1）；P1-4 多尺寸导出；P1-5 任务状态机强化（30 分钟自动退款、断点续跑、并发上限）。

**P2 · 后续**：P2-1 数据看板（G-09）；P2-2 多语种（G-10）；P2-3 显式登录（G-01）；P2-4 自动发布。

## 6. 卡点与开源/官方参考

| 卡点 | 首选 | 备选 1 | 备选 2 |
|---|---|---|---|
| 任务队列/定时 | 微信云开发定时触发器 + 云函数 | pg-boss | BullMQ / Temporal |
| 文案 LLM | WorkBuddy Cloud SDK llm | 通义千问 | — |
| 内容审核 | 微信内容安全 `msgSecCheck` / `mediaCheckAsync` | Guardrails | LlamaGuard |
| 形象/口型克隆 | Beatra `minimax-voice-clone` + `wan2.7-i2v` | HeyGem | EchoMimic / LivePortrait |
| TTS / 声音克隆 | `minimax-voice-clone` | CosyVoice | ChatTTS |
| 字幕对齐 | TTS 返回时间轴 | faster-whisper | — |

## 7. 待技术总监回填的事项（技术性报告要点）

> 模板见 `docs/TECH_DIRECTOR_REPORT_TEMPLATE.md`。评估侧无法代填，以下每项需技术总监给出事实与结论：

1. **提审进度**：当前审核状态（未提交/审核中/驳回原因）、开发版号、类目与隐私指引是否已填。
2. **技术推进**：在研分支、最近提交、未提交改动、下一步排期；`tasks → works` 执行方归属与运行位置。
3. **融合判断**：是否认可「云函数适配器 + server.js 作上游」的融合路径；若不认可，给出你的方案。
4. **对接方式**：云函数调用 `server.js` / RPC 的入口、鉴权、凭据由谁提供；是否需要新增服务端路由。
5. **排期与分工**：P0/P1/P2 中哪些由总监侧做、哪些交给后续开发、哪些不做。
6. **技术性报告正文**：按模板落盘后，与本文统一汇总上传 GitHub 仓库。

## 8. 现状摘要（评估侧）

**现状**：同城数字人口播小程序 v1.0.0（7 页，4 tab：对话/精选/资产/我的 + 分享/建形象/录音色）已上传开发版；数据走微信云开发 `lum-prod-d0go0obln7e9bcfe7`（`tasks/works/assets` + 云存储）；生成走「写 `tasks` → 3s 轮询 → 读 `works`」；积分为本地 storage 模拟（默认 600 分）；方案由 `guessPlan()` 关键词规则写死；无 HTTP 后端调用、无登录接口、无会员/支付/礼品卡、无审核与 AI 标识、无下载/复制文案。

**缺口**：P0 = G-02 文案 LLM、G-04 礼品卡入口、G-06 审核+AI 标识、G-08 分发兜底，另含生成任务真实化、计费切云端两项基础设施；P1 = G-05、G-07、阶梯对齐、多尺寸导出；P2 = G-09、G-10、G-01。已具备：G-03。

**与基线冲突项**：① 后端形态（云开发 vs `server.js`+RPC）；② 积分（本地模拟 vs RPC）；③ 任务模型（`tasks/works` vs `jobs`）；④ 页面结构（4 tab vs 8 页）；⑤ 阶梯（写死 vs L0/L1）；⑥ 会员/礼品卡（未接）；⑦ 多语种（仅中文）。全部以现状为准，不返工。

**下一步**：等两件事到位后统一上传 GitHub：① 技术总监回填技术性报告（提审进度、技术推进、融合与对接结论、排期）；② 用户确认本评估文档。评估侧建议的融合路径为「小程序保持云开发 + 新增云函数适配器调用 `server.js`/RPC」，不改现有 1.0.0 实现。

---

**提交说明（给技术总监）**
- 改了什么：填写第 2 节现状快照、第 3 节缺口清单 G-01~G-10、第 4 节三问评估侧回答、新增第 5 节可行性评估与候选改动清单 P0/P1/P2、第 6 节卡点参考、第 7 节待总监回填事项、第 8 节摘要与冲突项。
- 口径：评估与可行性分析（依据乐惠盟现状 + 本地同城数字人口播小程序实测），非技术总监自填的现状确认。
- 是否需技术总监对接：**需要**（提审进度、`tasks→works` 执行方归属、融合路径确认、云函数调用凭据、排期分工）。
