# 接口契约 · 数字人小程序（技术基线）

> 本文件是「复用 / 新增」接口的唯一事实来源。技术实现若与本文不符，须回写本文并记入 `docs/DECISIONS.md`。

## 1. 现状：现有后端（lehuimeng-video · server.js）已具备

基础地址：`https://lehuimeng-video.app.workbuddy.host`（`config.js` 的 `endpoint`）

| 方法 | 路径 | 作用 | 关键入参 | 返回 |
|---|---|---|---|---|
| GET | `/api/health` | 健康检查 | — | `{ok, key:'set'|'missing'}` |
| GET | `/api/catalog` | 能力目录与积分报价 | — | `{catalog, ladder}` |
| GET | `/api/ladder` | 15s–300s 阶梯定义 | — | `FILM_LADDER` |
| POST | `/api/gen` | 提交生成任务 | `{kind, prompt, options, idem}` | `{task_id, endpoint, tier, quote, ...}` |
| GET | `/api/gen/:id` | 轮询任务进度/结果 | path `id` | 任务状态 + 结果 |
| POST | `/api/pay/notify` | 微信支付回调入账 | 微信回调体 | `{code, message}`；凭据缺失回 503 |

### `kind` 取值（`/api/gen`）

| kind | 说明 | 上游 endpoint（Beatra `https://api.beatra.cn/v1`） |
|---|---|---|
| `image` | 文生图（1K/2K/4K） | `/images/generations` |
| `imageedit` | 改图/换背景 | `/images/edits` |
| `video` | 文生视频（480/720/1080p） | `/videos/text-to-video` |
| `avatar` | 数字人口播（TTS → 口型驱动） | `/audio/speech` → `/videos/image-to-video` |
| `compose` | 成片合成（拼接+字幕+配乐） | `/videos/compose` |
| `replicate` | 爆款复刻 | `/videos/reference-to-video` |
| `music` | 写歌/配乐 | `/music/text-to-music` |
| `batch` | 批量出图（≤3 选题） | `/images/generations` ×N |
| `voiceclone` | 声音克隆 | `minimax-voice-clone`（现有 catalog） |

> 鉴权：`Authorization: Bearer ${BEATRA_KEY}`，`BEATRA_KEY` 仅从环境变量读取（`process.env.BEATRA_KEY`），不落盘、不入库。

## 2. 现状：数据层 RPC（WorkBuddy Cloud SDK · database.rpc）

| RPC | 作用 | 备注 |
|---|---|---|
| `wallet_state` | 查询钱包余额/月卡 | 已有 |
| `spend_credits` | 扣积分（先月卡后永久余额） | 已有 |
| `refund_credits` | 失败退款 | 已有 |
| `place_order` | 创建订单（会员/积分包/礼品卡） | 已有；参数 `p_phone, p_plan, p_amount` |
| `redeem_card` | 礼品卡卡密兑换积分 | 已有；参数 `p_code`，返回可用额度（分） |
| `admin_me` | 运营后台鉴权 | 已有 |

现有前端直接调用：`from('jobs')`、`from('ledger')`、`from('projects')`。

## 3. 需新增（小程序侧）

| 方法 | 路径 | 作用 | 入参 | 返回 | 备注 |
|---|---|---|---|---|---|
| POST | `/api/wx/login` | 小程序登录 | `{code}` | `{openid, token, user_id}` | `code2session` → 映射 WorkBuddy auth |
| POST | `/api/script` | 口播文案生成 | `{topic, track, lang, duration}` | `{script, shots}` | 调 WorkBuddy llm / 通义，按赛道模板 |
| POST | `/api/avatar/clone` | 形象克隆 | `{image, type}` | `{avatar_id, status}` | 走现有管线或第三方；需授权书 |
| POST | `/api/order/prepay` | 小程序下单 | `{plan, amount}` | `{prepay_id, sign}` | 微信支付 APIv3，调起支付 |
| POST | `/api/order/query` | 查单 | `{order_no}` | `{status}` | 对账 |
| GET | `/api/member/state` | 会员权益与周期 | — | `{level, expire_at, quotas}` | 会员订阅控制 |
| POST | `/api/review` | 内容审核 | `{text, media_url}` | `{pass, reason}` | 文本+画面，不通过拦截 |
| GET | `/api/analytics/summary` | 数据看板 | `{range}` | `{jobs, spend, renew}` | 汇总 jobs/ledger/orders |

## 4. 鉴权与安全约定

- 小程序 → 后端：HTTPS；登录后携带 `token`（由 `/api/wx/login` 下发）。
- 后端 → Beatra：`Bearer BEATRA_KEY`（env）。
- 后端 → 微信支付：APIv3 凭据仅 env，缺配置回 503，不影响其它接口。
- 前端不得出现任何密钥；`config.js` 仅含可公开的 `publishableKey`。
- 幂等：`/api/gen` 的 `idem` 字段必传，防重复扣费。

## 5. 错误码约定

| 码 | 含义 |
|---|---|
| 400 | 参数缺失/非法（如 avatar 缺 `image`/`prompt`） |
| 403 | 未授权 / 审核不通过 |
| 409 | 重复提交（幂等命中） |
| 429 | 频率/并发超限 |
| 500 | 服务端未配置密钥等 |
| 503 | 支付凭据未配置 |
