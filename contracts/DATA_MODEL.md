# 数据模型 · 数字人小程序（技术基线）

> 数据层沿用 WorkBuddy Cloud SDK（PostgreSQL 风格）。「已有」= lehuimeng-video 现用；「新增」= 小程序侧需建表。

## 1. 已有表（复用，不改结构）

| 表 | 用途 | 关键字段 | 现有用法 |
|---|---|---|---|
| `users` | 用户 | openid / 手机 / 资料 | WorkBuddy auth |
| `wallets` | 积分钱包 | 月卡额度、永久余额 | `wallet_state` |
| `jobs` | 生成任务 | status / stage / 成本回填 | `from('jobs')` |
| `projects` | 项目 | 选题 / 形象 / 模板 | `from('projects')` |
| `ledger` | 流水 | amount / kind | `from('ledger')` |
| `orders` | 订单 | 订单号 / 套餐 / 金额 | `place_order` |
| `giftcards`（部分已有） | 礼品卡 | 卡密 / 面值 / 核销 | `redeem_card` |

## 2. 新增表（小程序侧）

| 表 | 用途 | 关键字段 |
|---|---|---|
| `avatars` | 形象库 | id, user_id, name, type(preset/clone), image_url, voice_id, status, license_doc |
| `templates` | 模板库 | id, track(知识/带货/情感/口播), ladder(15s/30s…), lang, script_tpl, cover_url |
| `giftcards` | 礼品卡 | id, code, face_value, credits, status(unused/used/expired), used_by, used_at, expire_at |
| `analytics` | 数据看板 | id, user_id, date, jobs_count, credits_spent, renew_flag |
| `distributions` | 分发记录 | id, job_id, platform, url, posted_at |
| `audit_logs` | 合规留档 | id, user_id, action, target, result, created_at |

## 3. 关系

```
users 1─n wallets
users 1─n jobs 1─n ledger
users 1─n projects 1─n jobs
users 1─n avatars
users 1─n distributions
orders 1─1 giftcards(卡密兑换)
templates n─1 projects
```

## 4. 计费口径（与 `/api/catalog` 对齐）

| 能力 | 计价 |
|---|---|
| 数字人口播 | 720p 490/秒 · 1080p 790/秒（含口型驱动） |
| TTS | 2 积分/字 |
| 成片合成 | 90 积分/次 |
| 声音克隆 | 4990 积分（永久音色） |
| 文生图 | 1K 290 / 2K 290 / 4K 490 |
| 文生视频 | 480p 290/秒 · 720p 390/秒 · 1080p 790/秒 |

扣费顺序：先月卡额度，再永久余额；失败退款；30 分钟未完成自动退款。

## 5. 约束

- `avatars.license_doc` 必填（克隆授权书），未授权人物禁止克隆。
- `giftcards.code` 唯一；核销原子性（`redeem_card` 事务）。
- `ledger` 全量流水，用于对账；不得物理删除。
- 成片/素材走对象存储，数据库只存 URL；成片云端保留 7 天（现有约定）。
