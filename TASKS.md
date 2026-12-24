# 任务编号总表（2026-12-24 起）

> 规则：每个独立交付物一个编号，格式 `任务NNN`；编号只增不改，作废标「作废」不删除。
> 本台账已同步至 GitHub 仓库 `master`（合并自 PR #2：https://github.com/AIhubapi/digital-human-miniapp-design/pull/2 ，分支 `docs/tasks-002-004-knowledge-base`），本地与仓库以仓库为准。

| 编号 | 任务 | 状态 | 交付物 / 链接 | 备注 |
|---|---|---|---|---|
| 任务001 | 数字人小程序现状对齐与可行性评估（评估侧） | 已交付，待技术总监回填 | GitHub PR #1：https://github.com/AIhubapi/digital-human-miniapp-design/pull/1 ；仓库内：`docs/STATUS_ALIGNMENT.md`、`docs/TECH_DIRECTOR_REPORT_TEMPLATE.md` | 评估口径，非最终结论；待总监技术性报告 |
| 任务002 | 算力成本调研：飞算 Token Plan 与 Kimi K3.2 Flash | 已交付（首版） | 仓库内：`docs/tasks/任务002-算力成本调研报告-飞算TokenPlan与Kimi-K3.2-Flash.md` | 成本对比基线，后续同类资料按同一模板追加 |
| 任务003 | 数字人口播最小自有管线清单（绕开积分的自有化路径） | 已交付（初版） | 仓库内：`docs/tasks/任务003-数字人口播最小自有管线清单.md` | 速创猫 Skill 实测结论：手艺层（references/）+ 工具层（scripts/）可自有，执行层租用；**GPU 为租用条件（不满足本地开源），口型/TTS 段走租用 API** |
| 任务004 | 自有知识库建设（速创猫手艺沉淀） | 已交付（初版） | 仓库内：`docs/knowledge/`（README + 01 铁律总表 + 02 字幕公式 + 03 音效公式 + 04 编排模式库）；`docs/scripts/`（4 个纯 Node 体检工具）；`docs/tasks/任务004-自有知识库建设.md` | 速创猫降级为拆解研究工具；draft-audit/media-audit 作为每条成片交付前体检 |
