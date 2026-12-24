# 现状对齐与增量缺口清单（技术开工第一步）

> **目的**：在写任何一行新代码前，先回答「现状是什么、还差什么」。
> **规则**：本文件是「技术现状 → 设计稿」的差异比对表，**不是需求命令**。技术填完它，助手据此更新设计稿，只补缺口，不推翻已有实现。
> **填写人**：技术侧（接手「数字人小程序」）　**填写日期**：2026-12-24　**现状来源**：本地「同城数字人口播」小程序 v1.0.0 源码（`app.json` / `utils/` / `pages/` / `提审材料-同城数字人口播.md`）

## 0. 三条铁律（先于一切）

1. **保留优先**：已经能跑通的接口、页面、表、脚本，一律保留复用；不重写、不重构、不换栈。
2. **新增不替换**：需要新能力时走「新增路由 / 新增表 / 新增 kind」，旧路由与旧字段保持兼容（旧字段标 `deprecated`，不删除）。
3. **冲突以现状为准**：设计稿第十一节是「推荐基线」，若与技术已做工作冲突，**以技术现状为准**，回来改文档，不要求技术返工。

## 1. 比对方法

1. 技术列出**当前已完成 / 进行中**的工作（分支、提交、未提交改动、待上线功能）。
2. 与设计稿第 3–7 节、`contracts/API.md`、`contracts/DATA_MODEL.md` 逐项比对。
3. 产出两张表：**① 已具备（不动）**、**② 缺口（待补）**。
4. 缺口按「P0 上线必需 / P1 体验增强 / P2 后续」分级，只做 P0，P1/P2 入 backlog。

## 2. 现状快照（技术已填）

> 上半部分为设计稿记录的 `lehuimeng-video` 基线（未在本次小程序仓库内验证，沿用其描述）；下半部分为本次实测的「同城数字人口播」小程序 v1.0.0 现状。

| 领域 | 已知现状（设计稿记录） | 技术最新进度（实测填写） |
|---|---|---|
| 后端 | `server.js` 零依赖；`/api/health` `/api/catalog` `/api/gen` `/api/gen/:id` `/api/ladder` `/api/pay/notify` | **小程序当前未调用任何自建 HTTP 后端**；数据/文件全部走微信云开发（`wx.cloud.init({env:'lum-prod-d0go0obln7e9bcfe7', traceUser:true})`），封装在 `utils/cloud.js`（`db / uploadFile / add / getList / doc / callFunction`）。`server.js` 的 `/api/*` 与 RPC 在小程序内尚无调用点 |
| 生成管线 | `CATALOG`：image/imageedit/video/avatar/music/compose/voiceclone/replicate/batch | 小程序内**无 CATALOG 概念**。`utils/generator.js` 用关键词规则 `guessPlan()` 出方案：口播/数字人/照片→avatar 60s 360 分；燃曲/音乐→music 120s 360 分；空镜/红叶→video 15s 240 分；其余→audio 120s 360 分。提交走云数据库集合 `tasks`（`{prompt, plan, status:'queued', credits, source:'miniprogram', createdAt}`），3s 轮询 `tasks` 文档，`succeeded/done` 后读集合 `works` 取 `videoUrl/coverUrl`。**把 tasks 变成 works 的执行方（worker/云函数）不在小程序仓库内** |
| 阶梯 | `FILM_LADDER`：video_15(L0 live) / video_30(L1 live) / video_60~300(gated) | 小程序内**无阶梯**；时长/积分写死在 `guessPlan()`（15/60/120 秒，240/360 积分），未接 `FILM_LADDER` |
| 积分/月卡 | RPC：`wallet_state` `spend_credits` `refund_credits` `place_order` `redeem_card` `admin_me` | 小程序内**积分为本地 storage 模拟**：key `digital_human_studio_v1`，默认 `credits:600`；`utils/store.js` 的 `spendCredits/addCredits` 只改本地；任务失败时本地 `addCredits` 退回。**未接任何 RPC**，无月卡、无流水 |
| 套餐 | `PACKS`：trial 19.9 / lite 99 / std 299 / pro 699 | 小程序内**无套餐、无会员概念**；「我的」页仅展示本地积分 |
| 支付 | `pay/` 微信支付 APIv3 回调，凭据仅 env，缺失回 503 | 小程序**未接支付**；虚拟支付已开通（OfferID 1450769117）未接页面；「兑换算力」仅 `showModal` 提示联系客服 |
| 前端 | `index.html` / `app-desktop.html` / `admin.html` / `ladder.html` / `sell*.html` | **微信原生小程序**（WXML/WXSS/JS，`navigationStyle:custom`，深色主题），AppID `wxd3a6c1f2dd44f6e8`，项目名 `tongcheng-digital-avatar`，已上传开发版 1.0.0。**7 页**：tabBar 4 页 `chat`（对话，首页）/ `featured`（精选）/ `assets`（资产）/ `mine`（我的）+ 辅助 3 页 `share`（分享）/ `create-avatar`（上传正脸照）/ `clone-voice`（录 20s 声音）。**无独立会员/钱包页、无独立任务进度页（进度内嵌在对话生成卡里）** |
| 数据 | WorkBuddy Cloud SDK；表 `jobs` `ledger` `projects` | 微信云开发数据库，实测用到的集合：`tasks`（写+轮询）、`works`（读）、`assets`（写+读，`type: avatar / voice`）；云存储路径 `avatars/*.jpg`、`voices/*.mp3`。**未见 `users / wallets / ledger / orders / jobs / projects / avatars / templates / giftcards / analytics` 等表** |
| 登录 | 需新增 `/api/wx/login` | **无 `wx.login`、无 token、无用户表映射**；身份靠云开发隐式 `_openid`（`traceUser:true`）。`app.js` 标注 `mode:'demo'` |
| 资产 | 形象库/声音克隆 | `create-avatar`：仅把正脸照上传云存储并写 `assets(type:avatar)`，**无克隆处理、无授权书**；`clone-voice`：仅录音 ≤20s 上传并写 `assets(type:voice)`，**无克隆、无试听** |
| 合规 | 内容审核 + AI 标识 + 授权书留档 | **均未实现**：无文本/画面审核，成片无 AI 标识，无授权书字段。提审材料已备好隐私指引与 AIGC 说明文案 |
| 分发 | 下载成片 + 复制文案 + 多尺寸导出 | 仅 `share` 页的 `onShareAppMessage/onShareTimeline` 分享卡片；**无保存相册、无复制文案/话题、无多尺寸导出** |
| i18n | zh-CN / en-US | **仅中文**，无 i18n 机制 |
| 上游 | `api.beatra.cn/v1`（Bearer BEATRA_KEY） | 小程序不直连任何上游；生成由云端 `tasks` 执行方负责 |

## 3. 缺口清单（技术已按实测更新）

> 状态：`✅ 已具备（复用）` / `🔧 进行中` / `⬜ 待补` / `⛔ 不做`
> 优先级：P0 上线必需 / P1 增强 / P2 后续

| # | 能力 | 现状（实测） | 状态 | 优先级 | 备注 |
|---|---|---|---|---|---|
| G-01 | 小程序登录 `/api/wx/login`（openid ↔ WorkBuddy 用户映射） | 无显式登录接口；云开发隐式 `_openid` 已可作为用户身份 | 🔧 | P1 | 云开发身份已能跑通 V1，不阻塞上线。需要跨端账号/支付时再补云函数 `wxLogin`（`code2session` → `users` 映射），`/api/wx/login` 标为可选兼容路由，旧隐式身份保留 |
| G-02 | 文案生成 `/api/script`（LLM） | 无；文案由用户手输或示例提示词 | ⬜ | P0 | 新增云函数 `script`（入参 `topic/track/duration` → 口播稿），复用 WorkBuddy Cloud SDK llm 或通义；不改对话页交互，生成卡里展示可编辑文案 |
| G-03 | 小程序端页面（首页/工作台/我的/会员） | 已有 7 页（对话/精选/资产/我的 + 分享/建形象/录音色） | ✅ | — | 沿用现有对话式创作入口与 4 tab，不重排页面；会员/钱包能力并入「我的」页增量区块 |
| G-04 | 礼品卡兑换前端入口 + 核销记录 | 仅 `showModal` 提示联系客服，无输入框、无核销 | ⬜ | P0 | 复用现有 `redeem_card` RPC（经云函数 `redeemCard` 转发），「我的 → 兑换算力」改为卡密输入 → 成功刷新余额；核销记录写 `giftcards` / `ledger` |
| G-05 | 会员权益控制（档位→可用能力） | 无会员、无套餐、无权益位 | ⬜ | P1 | 沿用 `PACKS` 19.9/99/299/699，云函数读 `member/state`，权益用开关位，不改账期 |
| G-06 | 内容合规审核 `/api/review` + AI 标识 | 均无 | ⬜ | P0 | 新增云函数 `review`（微信 `msgSecCheck` 文本 + `mediaCheckAsync` 画面），生成前拦截；成片强制叠「AI 生成」角标；`assets` 增 `aiLabel`、`reviewResult` 字段 |
| G-07 | 形象克隆（预置形象兜底） | 仅采集：正脸照/录音上传云存储，无克隆管线、无授权书 | 🔧 | P1 | 保留采集入口；补 `licenseDoc` 字段与勾选授权；克隆走 Beatra `minimax-voice-clone` + `wan2.7-i2v`；未授权一律拒绝 |
| G-08 | 分发：下载成片 + 复制文案 + 多尺寸导出 | 仅分享卡片 | 🔧 | P0 | P0 先补「保存到相册 `wx.saveVideoToPhotosAlbum` + 复制文案/话题 `wx.setClipboardData`」；多尺寸导出放 P1 |
| G-09 | 数据看板 `/api/analytics/summary` | 无 | ⬜ | P2 | 后续由 `jobs/ledger/orders` 汇总；小程序端先不做 |
| G-10 | 多语种扩展（日/粤） | 仅中文，无 i18n | ⬜ | P2 | 后续在云函数 `script` 加 `lang` 参数起步，小程序文案层先接 en-US |

## 4. 需要技术回答的三个问题（技术已答）

**1. 你当前正在做什么（分支/未提交/计划中）？**
- 已完成：小程序 v1.0.0 全部 7 页与云开发读写已上传开发版（2026-12-24），提审材料（类目/隐私/AIGC 说明/测试路径）已备好，等待后台填写与扫码提交审核。
- 无独立开发分支、无未提交改动（本地目录即 1.0.0 源码）。
- 计划中（按 P0 顺序）：① 生成任务真实化（tasks→works 执行方对齐 + 云函数提交）；② 计费从本地 storage 切到云端钱包（先冻结后结算、失败退回）；③ 文案 LLM；④ 礼品卡入口；⑤ 审核 + AI 标识；⑥ 下载/复制文案分发兜底。
- **不碰**：现有对话页交互、4 个 tab 结构、`assets/tasks/works` 现有字段、云开发环境。

**2. 上表 G-01~G-10 哪些已经做/正在做？**
- ✅ 已具备：G-03（7 页已上线开发版）
- 🔧 进行中/部分具备：G-01（云开发隐式身份可用，显式登录未做）、G-07（仅采集，未克隆）、G-08（仅分享卡片）
- ⬜ 待补：G-02、G-04、G-06（P0）；G-05（P1）；G-09、G-10（P2）
- ⛔ 不做：暂无

**3. 第十一节 6 项推荐基线，哪些和你的实现不一样？**

| # | 推荐基线 | 技术现状 | 是否一致 |
|---|---|---|---|
| 1 | 小程序技术栈：微信原生（WXML/WXSS/JS） | 微信原生，7 页 | 一致，沿用 |
| 2 | 形象克隆：先预置形象兜底，克隆走 Beatra 管线 | 仅预置兜底思路 + 上传采集，克隆未接 | 方向一致，进度落后（P1） |
| 3 | 分发：下载成片 + 复制文案 + 多尺寸导出 | 仅分享卡片 | 方向一致，能力更弱（P0 补兜底） |
| 4 | 阶梯：首期 L0(15s)/L1(30s)，其余 gated | **无阶梯**，`guessPlan()` 写死 15/60/120s 与 240/360 分 | **不一致**：现状无 L0/L1 概念，先保留写死档位，增量接 `FILM_LADDER` |
| 5 | 会员/礼品卡：19.9/99/299/699 月卡 + 50/100/300 礼品卡 | **无会员、无套餐、无礼品卡**，虚拟支付未接页面 | **不一致**：档位与卡面值待从零接入，先补兑换入口 |
| 6 | 多语种：首期 zh-CN/en-US | **仅中文**，无 i18n | **不一致**：现状无多语种，en-US 后置 |

**额外冲突项（基线未列，但必须记）**

| 项 | 设计稿假设 | 技术现状 | 处理 |
|---|---|---|---|
| 后端形态 | 小程序 → `server.js` `/api/*` + WorkBuddy Cloud SDK RPC | 小程序 → 微信云开发（`tasks/works/assets` 集合 + 云存储），无 HTTP 后端调用 | **以现状为准**：新增能力以云函数（`wx.cloud.callFunction`）挂载，`server.js` 作为可选上游被云函数调用；不把小程序改造成 HTTP 客户端 |
| 积分账本 | RPC `wallet_state/spend_credits/refund_credits` | 本地 storage 模拟（默认 600 分） | 本地 mock 标 `deprecated` 仅作展示缓存；新增云函数 `wallet` 走真实扣费，失败退回 |
| 任务模型 | `jobs` 表 + `/api/gen/:id` 轮询 | `tasks` 集合 + 3s 轮询文档；结果在 `works` 集合 | 沿用 `tasks/works`，新增字段（`kind`、`idem`、`cost`、`aiLabel`、`reviewResult`）不删旧字段 |
| 页面结构 | 8 主页面 + 2 辅助（首页/数字人库/创作台/任务进度/成片库/分发/会员钱包/我的/看板/帮助） | 4 tab（对话/精选/资产/我的）+ 3 辅助 | 沿用现状：对话=首页+创作台+进度，资产=成片库+形象+声音，我的=钱包+设置 |

## 5. 「只补缺口」的最小改动清单（P0 / P1 / P2）

> 约束：只增不改、旧字段标 `deprecated` 不删、每个改动独立提交可回滚、新增能力走云函数/新字段/新 kind。

### P0 · 上线必需（只做这 6 项）

| # | 改动 | 落点（新增/改动） | 对应缺口 | 验收 |
|---|---|---|---|---|
| P0-1 | **生成任务真实化**：确认/补齐 `tasks → works` 的执行方；新增云函数 `genSubmit` 统一建任务（写 `tasks` 增 `kind/planId/idem`，幂等键防重复）；对话页 `onStart` 改为调 `genSubmit`，`tasks` 旧写入保留兼容 | 新增云函数 `genSubmit`；`chat.js onStart` 一处替换；`tasks` 加字段 | G-01/G-02 前置 | 提交→轮询→`works` 出 `videoUrl` 全链路走通，重复点击不重复建任务 |
| P0-2 | **计费切云端**：新增云函数 `wallet`（`balance/spend/refund`，内部调 `wallet_state/spend_credits/refund_credits`）；`store.spendCredits/addCredits` 标 `deprecated` 仅作本地展示缓存；先冻结、成功结算、失败退回 | 新增云函数 `wallet`；`generator.createTask` 改调云端；`store.js` 旧函数加 deprecated 注释 | G-01/G-05 前置 | 并发提交不超扣；失败自动退回；余额与云端一致 |
| P0-3 | **文案 LLM**：新增云函数 `script`（`topic/track/duration` → `{script, shots}`），对话页生成卡展示可编辑文案后再提交 | 新增云函数 `script`；`chat.wxml` 生成卡加文案区 | G-02 | 输入选题能出可编辑口播稿，文案随任务入库 |
| P0-4 | **礼品卡入口**：`mine` 页「兑换算力」改卡密输入 → 云函数 `redeemCard` → `redeem_card` RPC；成功刷新余额、失败提示；核销记录落库 | 新增云函数 `redeemCard`；`mine.js onRedeem` 改造 | G-04 | 输入有效卡密余额到账、重复核销被拒、有记录 |
| P0-5 | **合规**：新增云函数 `review`（`msgSecCheck` 文本 + `mediaCheckAsync` 画面）；生成前拦截不通过内容；成片强制叠「AI 生成」角标；`works` 增 `aiLabel` 字段 | 新增云函数 `review`；`genSubmit` 前置调用；合成侧加角标 | G-06 | 违规文本/画面被拦截；成片可见 AI 标识 |
| P0-6 | **分发兜底**：`share`/`assets` 页加「保存到相册」「复制文案」「复制话题」三个动作 | `share.js`/`assets.js` 增量按钮 | G-08 | 成片可存相册、文案可一键复制 |
| P0-7 | **提审收尾**（用户动作）：后台填类目/隐私/AIGC 说明，扫码提交审核 | 提审材料已备 | — | 开发版 1.0.0 进入审核 |

### P1 · 体验增强（P0 上线后按序做）

| # | 改动 | 对应缺口 |
|---|---|---|
| P1-1 | 会员权益控制：云函数 `member` 读档位 → 能力开关（高清导出/优先队列/模板范围） | G-05 |
| P1-2 | 形象克隆：`assets` 增 `licenseDoc/consentAt`；克隆走 Beatra `minimax-voice-clone` + `wan2.7-i2v`；未授权拒绝 | G-07 |
| P1-3 | 阶梯对齐：`guessPlan()` 的写死档位逐步接 `FILM_LADDER`（L0 15s / L1 30s 先开） | 阶梯冲突 |
| P1-4 | 多尺寸导出（9:16 / 16:9 / 1:1） | G-08 |
| P1-5 | 任务状态机强化：30 分钟未完成自动退款、断点续跑、单用户频率/并发上限 | R2/R3/R7 |

### P2 · 后续

| # | 改动 | 对应缺口 |
|---|---|---|
| P2-1 | 数据看板（汇总 `jobs/ledger/orders`） | G-09 |
| P2-2 | 多语种（`script` 加 `lang`，小程序文案层接 en-US） | G-10 |
| P2-3 | 显式登录 `/api/wx/login` 或云函数 `wxLogin`（跨端账号/支付时补） | G-01 |
| P2-4 | 自动发布（拿到平台开放接口资质后） | — |

## 6. 卡点与开源/官方参考（每难点 1–3 个）

| 卡点 | 首选（贴合现状） | 备选 1 | 备选 2 |
|---|---|---|---|
| 任务队列/定时（`tasks` 执行方） | 微信云开发定时触发器 + 云函数 | pg-boss（若回 `server.js`） | BullMQ / Temporal |
| 文案 LLM | WorkBuddy Cloud SDK llm（现有） | 通义千问 | — |
| 内容审核 | 微信内容安全 `msgSecCheck` / `mediaCheckAsync`（官方） | Guardrails | LlamaGuard |
| 形象/口型克隆 | Beatra `minimax-voice-clone` + `wan2.7-i2v`（现有管线） | HeyGem（开源数字人） | EchoMimic / LivePortrait |
| TTS / 声音克隆 | `minimax-voice-clone`（现有） | CosyVoice | ChatTTS |
| 字幕对齐 | TTS 返回时间轴 | faster-whisper | — |

## 7. 现状摘要（技术回复）

**现状**：微信原生小程序 v1.0.0（7 页，4 tab：对话/精选/资产/我的 + 分享/建形象/录音色），已上传开发版；数据与文件走微信云开发 `lum-prod-d0go0obln7e9bcfe7`（集合 `tasks/works/assets` + 云存储）；生成走「写 `tasks` → 3s 轮询 → 读 `works`」；积分是本地 storage 模拟（默认 600 分），方案由 `guessPlan()` 关键词规则写死；无 HTTP 后端调用、无登录接口、无会员/支付/礼品卡、无审核与 AI 标识、无下载/复制文案。

**缺口**：P0 = G-02 文案 LLM、G-04 礼品卡入口、G-06 审核+AI 标识、G-08 分发兜底（另含生成任务真实化、计费切云端两项基础设施）；P1 = G-05 会员权益、G-07 形象克隆、阶梯对齐、多尺寸导出；P2 = G-09 看板、G-10 多语种、G-01 显式登录。已具备：G-03。

**与基线冲突项**：① 后端形态——小程序直连云开发，未走 `server.js /api/*` 与 RPC；② 积分——本地 storage 模拟，未接 `wallet_state/spend_credits/refund_credits`；③ 任务模型——`tasks/works` 集合，非 `jobs` 表；④ 页面结构——4 tab 对话式，非 8 页；⑤ 阶梯——无 L0/L1，时长积分写死；⑥ 会员/礼品卡——未接；⑦ 多语种——仅中文。全部以现状为准，不返工。

**下一步**：按 P0-1 → P0-2 → P0-3 → P0-4 → P0-5 → P0-6 顺序增量开发，每项独立提交可回滚；同时用户完成提审收尾（后台填类目/隐私/AIGC，扫码提交审核）。**需技术总监对接**：确认 `tasks → works` 执行方（worker/云函数）归属与是否复用 `server.js /api/gen` 作为上游；确认云端钱包/RPC 在云函数内的调用凭据。

---

**提交说明（给技术总监）**
- 改了什么：填写 `docs/STATUS_ALIGNMENT.md` 第 2 节现状快照、第 3 节缺口清单 G-01~G-10 状态与优先级、第 4 节三问回答、新增第 5 节 P0/P1/P2 最小改动清单、第 6 节卡点参考、第 7 节现状摘要与冲突项。
- 对应缺口：G-01~G-10 全部复核；P0 覆盖 G-02/G-04/G-06/G-08 + 生成任务真实化 + 计费切云端。
- 是否需技术总监对接：**需要**（`tasks→works` 执行方归属、云端钱包调用凭据）。
