# 风险清单（技术开工前必读）

| # | 风险 | 等级 | 现状 | 缓解 |
|---|---|---|---|---|
| R1 | 小程序 ↔ 现有后端鉴权不统一（openid vs WorkBuddy auth） | 高 | 未实现 | 新建 `/api/wx/login`，openid 为外键映射到 WorkBuddy 用户；一次登录两套通用 |
| R2 | 异步长任务（TTS→口型→合成）超时/丢任务/重复扣费 | 高 | PIPE 已有持久化 | jobs 状态机 + 幂等键 + 断点续跑 + 30 分钟超时退款；参考 BullMQ/pg-boss/Temporal |
| R3 | 积分扣费一致性（并发超扣/失败不退款） | 高 | RPC 已有 | freeze→settle→refund + ledger 对账 + 幂等 |
| R4 | 形象克隆合规（未授权人物/虚假人设） | 高 | 未实现 | 克隆前授权书留档；未授权一律拒绝；内容审核拦截 |
| R5 | 内容合规（AI 标识、类目报备） | 高 | 部分约定 | 成片强制 AI 标识；文本+画面审核；类目/支付提前报备 |
| R6 | 多平台分发受限（小程序不能直调抖音/小红书） | 中 | 未实现 | 首期下载+复制文案兜底；自动发布需资质后置 |
| R7 | 生成成本失控（按秒计费、失败率） | 中 | catalog 已有 | 先报价后扣、频率/并发上限、成本回填 jobs、高清作会员权益 |
| R8 | 存储与带宽成本（成片体积大） | 中 | 7 天保留约定 | 对象存储 + 分级存储 + 压缩 |
| R9 | 支付凭据未配置导致 503 | 低 | 已有降级 | 仅 env，缺失回 503 不影响其它接口 |
| R10 | 多语种口型/字幕对齐 | 低 | i18n 已有 | 复用 TTS 时间轴；faster-whisper 对齐（参考） |

## 开源 / 等价参考池（按需引入，不强制）

- 队列/工作流：BullMQ、pg-boss、Temporal
- 数字人/口型：HeyGem、EchoMimic、LivePortrait
- TTS/克隆：CosyVoice、ChatTTS、minimax-voice-clone（现有）
- 字幕对齐：faster-whisper
- 存储：MinIO、rclone
- 审核：Guardrails、LlamaGuard（文本）；云厂商内容安全（图片）
- 分发：social-auto-upload（多平台发布参考）
