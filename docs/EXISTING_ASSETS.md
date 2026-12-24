# 现有资产清单（复用边界）

> 来源：GitHub 账号 `AIhubapi` 下仓库（私有，授权后可读）。技术可直接对照实现，**不要从零重写**。

## 1. `AIhubapi/lehuimeng-video`（主要复用对象）

- 定位：乐惠盟·视频工厂（AI 全阶梯内容生产线）
- 技术栈：前端 `index.html` + `app.js`（~60KB）+ `styles.css`；后端 `server.js`（~44KB，Node 内置模块，零外部依赖）；`config.js` 仅含公开 `publishableKey`
- 页面：`index.html`（AI 视频超市）、`app-desktop.html`（工作台）、`admin.html`（运营后台）、`ladder.html`（阶梯）、`sell*.html`（售卖页）、`shop.html`、`start.html`、`blueprint.html`、`sales-kit.html`
- 接口：`/api/health`、`/api/catalog`、`/api/gen`、`/api/gen/:id`、`/api/ladder`、`/api/pay/notify`
- 能力（`CATALOG`）：`image` / `imageedit` / `video` / `avatar`（数字人口播）/ `music` / `compose` / `voiceclone` / `replicate` / `batch`
- 阶梯（`FILM_LADDER`）：`video_15`(L0 live) / `video_30`(L1 live) / `video_60`(L2 gated) / `video_120`(L3 gated) / `video_300`(L4 gated)
- 套餐（`PACKS`）：trial 19.9 / lite 99 / std 299 / pro 699（月卡账期制，`days>0` 到期清零不结转）
- 数据：WorkBuddy Cloud SDK（auth/database/storage/llm）；表 `jobs`/`ledger`/`projects`；RPC `wallet_state`/`spend_credits`/`refund_credits`/`place_order`/`redeem_card`/`admin_me`
- 支付：`pay/`（微信支付 APIv3 回调，凭据仅 env，缺失回 503）
- i18n：`zh-CN` / `en-US` 双语
- 上游：`https://api.beatra.cn/v1`（`Bearer BEATRA_KEY`）
- 最近提交：2026-12-05「主应用源码同步（主应用/服务端/支付链/售卖页）」

## 2. `AIhubapi/Lhm`（技能与品牌资产）

- 乐惠盟 SkillsHub（白标：品牌乐惠盟，引擎 Beatra），MIT-0
- `skills/` 20+ 技能：`ai-image-generation-studio`、`ai-video-image-music-studio`、`ai-storyboard-generator`、`ai-logo-maker`、`ai-audiobook-narration`、`ai-comic-drama-shot-maker`、`ai-song-cover-studio` 等
- `my-skills/`、`plugins/`、`llms-full.txt`（~300KB 技能文档）
- 用途：可直接拼进小程序「模板库 / 赛道文案」

## 3. `AIhubapi/Codex`（不相关，忽略）

- OpenCode Desktop + DeepSeek 配置说明，与小程序无关

## 4. 复用结论

| 小程序需要 | 直接用现有 | 需新增 |
|---|---|---|
| 生成管线 | ✅ `/api/gen` | — |
| 报价/阶梯 | ✅ `/api/catalog`、`/api/ladder` | — |
| 积分/月卡 | ✅ RPC | 会员权益控制 |
| 微信支付 | ✅ `/api/pay/notify` | 小程序下单 prepay |
| 登录 | ❌ | `/api/wx/login` |
| 文案 | ❌ | `/api/script`（LLM） |
| 形象克隆 | 部分 | 第三方/管线接入 |
| 合规审核 | ❌ | `/api/review` |
| 分发 | ❌ | 导出+复制文案 |
| 数据看板 | ❌ | `/api/analytics/summary` |
