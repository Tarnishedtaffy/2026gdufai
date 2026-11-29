# 未完工 Issue 交接清单（2026-11-30）

> 仓库：`Tarnishedtaffy/2026gdufai`
> 基线：`main@369a901`（2026-11-29 合并 #76），契约 **v1.7** 已冻结，main CI 全绿，**当前无 open PR**。
> 范围：当前全部 open issue，共 3 个：**#73、#6、#7**。
> 用途：群内交接，接手人按本文档即可开工，不需要回溯历史对话。

---

## 0. 一页总览

| Issue | 标题 | 代码完成度 | 剩余关键动作 | 建议接手 | 依赖 |
|---|---|---|---|---|---|
| [#73](https://github.com/Tarnishedtaffy/2026gdufai/issues/73) | ci: stacked PR 到功能分支不触发 CI | 0%（未开始） | 改 `.github/workflows/ci.yml` 触发条件 → 用 stacked PR 验证 → 关闭 | `Tarnishedtaffy`（根目录共享配置） | 无，可立即做 |
| [#6](https://github.com/Tarnishedtaffy/2026gdufai/issues/6) | feat(m1): 多模态识别与字段抽取 | 约 95%（路由/存储/抽取/前端入口均已合入） | 跑真实 AI 的路由级与浏览器级闭环 → 补证据、同步过期文档、勾选并关闭 | `mianyoubiaoqing`（M1 识别端） | 需要可用 AI 密钥；与 #7 共用一次联调 |
| [#7](https://github.com/Tarnishedtaffy/2026gdufai/issues/7) | feat(m1): 批次提交、反馈话术与追问衔接 | 约 95%（流程代码与前端已合入） | 与 #6 联合做一次真实端到端验收 → 更新正文、关闭 | `yukacezar569-blip`（M1 流程端） | 依赖 #6 的真实识别结果 |

> 三个 issue 的代码依赖链已经全部合入：`#24 契约 v1.7（PR #74）→ #35 上传/抽取路由 → #65 前端识别确认 → #48（由 PR #75 承接）→ #76 小票结构异常修复`。**不需要再补契约或重建接口**，剩余工作以验收、文档和 CI 机制为主。

---

## 1. 接手前必读（按顺序）

1. [AGENTS.md](../AGENTS.md)：身份、模块边界、密钥、日志、Git 规则。
2. [docs/GLOSSARY.md](GLOSSARY.md)：术语与标识符，禁止自造。
3. [docs/contracts/module2-interface-v1.md](contracts/module2-interface-v1.md) v1.7，重点是：
   - §0.1 用户与鉴权；
   - §1.2–§1.8 批次字段、反馈码、追问轮次、原账单匹配；
   - §2.6 错误码与 HTTP 映射；
   - §2.10 M1 受控上传与草稿/追问抽取；
   - §4 联调检查清单；
   - §5 变更与沟通约定。
4. [docs/decisions/ADR-0002-m1-ai-provider-adapter.md](decisions/ADR-0002-m1-ai-provider-adapter.md)：M1 AI 适配层选型。
5. [docs/PROBLEMS_AND_GAPS.md](PROBLEMS_AND_GAPS.md)：P-003～P-006 与未完成项。
6. [README.md 团队分工](../README.md#团队分工)：确认自己替谁工作、日志写哪个文件。

### 1.1 不可违反的口径

- 金额：**入站 M1→M2 用「元」**，最多两位小数；入库与出站接口用整数「分」（`*Cents`）。
- 时间：ISO-8601 带 `+08:00`；统计按 `Asia/Shanghai`。
- 缺失值：**`null`**，禁止用 `0`、`""`、`"未知"` 填充。
- 单一用户演示：`userId` 必须等于 `DEMO_USER_ID`（默认 `u_001`）。
- 契约字段**只增不删、语义不变**；新增字段/接口先开 `contract-change`。
- 密钥只放本地 `.env`，仓库只维护 `.env.example` 占位值；提交内容只用 GitHub 用户名与虚构数据。
- 只改自己模块；改 `backend/src/shared/`、`docs/contracts/`、根目录配置时，PR 里单列说明并 @ 负责人。

---

## 2. 当前基线：已经做完的部分（不要重复做）

### 2.1 已合并的关键 PR

| PR | 内容 | 对未完工 issue 的意义 |
|---|---|---|
| #74 | 契约 v1.7：新增 §2.10、4 个错误码 | #6/#7 的接口依据已冻结 |
| #35 | `POST /api/capture/uploads`、`POST /api/capture/extract`、存储安全、音频魔数、22 码白名单 | #6 第三阶段代码已完成 |
| #65 | 前端接入文字/文件识别、追问、确认提交 | #6/#7 前端闭环已通 |
| #75 | 替代 #48，追问后草稿卡片金额同步 | #7 追问交互已收口 |
| #76 | 小票 `records` 非数组改为重试，耗尽后 502 | #6 小票异常分流已修 |

### 2.2 代码位置

- 后端：`backend/src/modules/capture/`
  - `routes.ts`：上传/抽取路由与错误映射；
  - `storage.ts`：MIME + 魔数校验、受控路径、TOCTOU/硬链接防护；
  - `extractor.ts`：三模态抽取与 schema 重试；
  - `schema.ts`：草稿/追问补丁运行时校验；
  - `provider.ts` / `deepseek-tools.ts`：OpenAI 兼容 + DeepSeek OCR/ASR 双协议；
  - `prompts/`：三类提示词。
- 共享包：`packages/capture-flow/`（类型、反馈话术、会话状态）。
- 前端：`frontend/src/api/capture.ts`、`frontend/src/components/capture/*`、`frontend/src/views/CaptureView.vue`。
- 测试：`backend/test/capture/*.test.ts`（路由、多模态、追问、M1→M2 交接、回归等）。

### 2.3 契约要点速查（M1 侧）

- 上传：单文件字段 `file`；图片 `image/jpeg|png|webp` ≤ 10 MB；语音 `audio/webm|wav|mpeg|mp4|ogg` ≤ 15 MB；**MIME 与文件魔数双校验**。
- 成功上传返回 `201 { sourceRef, modality, mimeType, byteLength }`；`sourceRef` 必须形如 `uploads/YYYY/MM/<小写uuid>.<ext>`。
- 上传失败：空文件/缺字段 `400 INVALID_UPLOAD`；超限 `413`；MIME/魔数不符 `415`。
- 抽取：`mode=draft` 必填顶层 `modality`，禁止混传 `pendingFeedback`/`followupText`/`currentDraft`；`mode=followup` 校验 `currentDraft.modality` 并沿用其 `sourceRef`。
- 文本上限：`rawText` 与 `followupText` 均 ≤ **4000 字符**，超限在调用 AI 前返回 `422 INVALID_CAPTURE_INPUT`。
- `pendingFeedback`：只接受 §1.5 的 **22 个现行码**（含仅供解释历史回执的 deprecated `REPAYMENT_EXCESS_AS_EXPENSE`）；未知码整次拒绝，`field: "pendingFeedback[i].code"`。
- 抽取失败映射：空转写/小票模糊 `422 CAPTURE_EMPTY_RECOGNITION`；AI 未配置 `503 AI_UPSTREAM_ERROR`；上游超时/HTTP 错误/模型输出多次校验失败 `502 AI_UPSTREAM_ERROR`。
- 追问轮次由 M2 按 `idempotencyKey` 维护：第 1、2 次可 `pending_followup`，第 3 次仍无法解决返回 `rejected`；重发必须沿用同一 `idempotencyKey`。

---

## 3. Issue #73：stacked PR 不触发 CI

> 已有 review 结论见 [issue #73 评论](https://github.com/Tarnishedtaffy/2026gdufai/issues/73#issuecomment-7254500645)：问题成立，推荐删除 `branches` 过滤；其余方案只适合临时验证。

### 3.1 现象与影响

`main` 的 CI 触发条件是：

```yaml
on:
  pull_request:
    branches: [main]
```

`pull_request.branches` 过滤的是 **base 分支**。当 PR 的 base 是功能分支（如 #64 的 base 是 `feat/frontend-neutral-sync`）时，CI 不会运行，PR 页面却仍显示 `CLEAN / MERGEABLE`，导致未验证代码被合入功能分支。任何多层的 stacked PR 都会复现。

### 3.2 剩余工作

1. 修改 `.github/workflows/ci.yml` 的 `pull_request` 触发条件。
2. 用一个 base 为功能分支的测试 PR 验证检查会出现且全绿。
3. 在 #73 回填验证证据后关闭。

### 3.3 推荐改法

删除 `branches` 过滤即可（`pull_request:` 留空表示默认的 `opened / synchronize / reopened`）：

```yaml
on:
  pull_request:
  push:
    branches: [main]
  workflow_dispatch:
```

不建议用 `branches: [main, '**']`：`'**'` 已覆盖 `main`，单列是冗余。也不要改用 `pull_request_target` 跑测试，会引入不可信代码执行与 secrets 暴露风险。

### 3.4 验证步骤

1. 开一个 PR：head 为任意临时分支，**base 选一个功能分支**（不要选 `main`）。
2. 确认 PR 页面出现两个检查：`install / typecheck / lint / test / build`、`Docker build / smoke`。
3. `gh pr checks <PR号>` 非空且全绿；`publish` 作业应为 skipped（只在 `push main` 运行）。
4. 用不存在问题的分支合并掉该测试 PR，避免污染。

### 3.5 已知边界（验收时一并说明）

- 功能分支前进不会自动重跑 stacked PR 的 CI，仍需 push 新提交或 rerun。
- required status checks 只覆盖目标为 `main` 的 PR；合入功能分支仍要 reviewer 人工确认 `gh pr checks`。
- 存量 stacked PR 不会追溯补跑，需要重新触发。
- 每个 stacked PR 会多跑 `verify + container` 两个作业，属于预期成本。

### 3.6 完成定义

- [ ] `.github/workflows/ci.yml` 已修改并合入 `main`。
- [ ] 一个 base 为功能分支的测试 PR 上两个检查出现且全绿，证据贴回 #73。
- [ ] #73 已关闭。
- [ ] 改动者日志追加一条（根目录配置变更需在 PR 描述中单列说明）。

---

## 4. Issue #6：M1 多模态识别与字段抽取

### 4.1 目标回顾

文字 / 语音 / 小票图片 → 统一产出符合契约的字段草稿（`amount`、`merchant`、`occurredAt`、`direction`、`confidence`、`rawText`、`modality`、`sourceRef`），由用户确认后交给 #7 的流程提交 M2。M1 不负责分类、入库、去重、追问轮次。

### 4.2 验收项逐条状态

> 「已完成」= 代码与自动化测试已在 `main`；「待勾选」= 事实已完成但 issue 复选框未勾；「待补」= 仍需真实环境验收或文档证据。

| 阶段 | 验收项 | 状态 | 现有证据 / 还差什么 |
|---|---|---|---|
| 一 | 单笔、多笔文字输入产出结构合法草稿 | 已完成 | `backend/test/capture/text-extraction.test.ts`、`m1-m2-handoff.test.ts` |
| 一 | 中文金额、信息缺失、方向不确定、日期表达、无效 JSON | 已完成 | 同上 + `regression.test.ts`；缺失值均为 `null` |
| 一 | 与流程端用固定样例完成交接 | 待勾选 | #30 已核对内部类型/公共入口/文件归属；#7 有 2026-11-26 评论佐证 |
| 二 | 追问补丁抽取并交给流程端合并 | 已完成 | `schema.ts#parseExtractedFollowupPatch`、`followup-extraction.test.ts`、路由 `mode=followup`、#65 前端 |
| 二 | 缺金额、时间未知、退款样例与流程端联调 | 待补（真实 AI 部分） | 单测/集成已覆盖；真实 AI + 真实路由下的追问闭环未留证据 |
| 三 | ASR/OCR 接入同一抽取链路，`sourceRef` 为文件引用 | 已完成 | #35；`sourceRef` 为 UUID 受控路径，不内联 base64 |
| 三 | 空转写、模糊小票、多金额、服务失败 | 已完成 | `multimodal-pipeline.test.ts`、`routes.test.ts`（`EMPTY_TRANSCRIPT`、`UNREADABLE_RECEIPT`、502/503、多金额小票） |
| 三 | 真实服务人工验证记录 | 部分 | provider 级已有 `LOG-mianyoubiaoqing-20261120-02`（三模态 8 项真实）；**图片 OCR 已有 #76 的网页确认 + 真实入库记录；语音 ASR 经 HTTP 路由/网页的真实闭环仍缺** |
| 三 | typecheck / lint / test 通过并记录提示词差异 | 部分 | CI 全绿；提示词变更与效果差异需补一条日志说明 |
| PR #13 补充 | 上传接口走 contract-change | 已完成 | #24 → 契约 v1.7（PR #74） |
| PR #13 补充 | 上传返回受控引用并回填 `sourceRef` | 已完成 | `storage.ts`、`routes.ts`、`frontend/src/api/capture.ts` |
| PR #13 补充 | 图片/语音草稿保留真实 `modality`/`sourceRef` | 已完成 | #35/#65 |
| PR #13 补充 | 上传失败、空识别、服务异常可恢复提示 | 已完成 | `422/502/503` 映射 + 前端错误展示 |
| PR #13 补充 | 虚构素材端到端验收并检查落库模态/来源 | 待补 | 图片 OCR 已有一次真实确认入库；**语音真实 ASR → 确认 → 入库未在路由层验证** |
| PR #13 补充 | stub 与真实验证分开记录，文档同步 | 待补 | 见 T6-4 文档同步 |

### 4.3 剩余任务

#### T6-1 真实链路端到端（核心）

在**本地或容器**配置真实 AI 密钥（只写 `.env`，禁止提交），使用虚构素材完成：

1. 启动真实服务：`docker compose up --build`（或 `pnpm dev` + `pnpm dev:frontend`），前端必须 `VITE_USE_MOCK=false`。
2. 图片链路：上传虚构小票 PNG → 服务端返回 `sourceRef` → 抽取草稿 → 页面核对 → 明确确认 → M2 入库。**#76 已在网页上完成过一次真实 OCR 确认入库；当前 main 可复跑一次归档，重点是补齐语音。**
3. 语音链路（必做）：上传虚构中文语音（DeepSeek 要求 16-bit PCM WAV 或 Ogg Opus，≤ 8 MiB；WAV ≤ 120 秒）→ 同上。
4. 记录落库证据：账单数在确认前不变；确认后新增 1 条；`source_modality` 为 `image`/`voice`；`amount_cents` 正确；`source_ref` 与上传返回一致。
5. 异常链路：静音 WAV → `422 CAPTURE_EMPTY_RECOGNITION`；空白小票 → `422`；不生成伪造草稿。
6. 把 `batchId` / `recordId` / 接口返回原文 / 账单数与 SQLite 关键字段贴到 #6 评论。**不要贴密钥、真实姓名或真实消费数据。**

> 若没有可用的多模态密钥，必须在 issue 里明确写「真实 AI 验收未完成及原因」，不能把 stub 测试计为真实联调，也不要把该勾选项勾上。

#### T6-2 执行契约 §4 M1 侧清单

当前契约 §4 只勾了退款两项，其余 8 项需要逐项跑并留证（缺 `sentAt`、错误 `userId`、重复提交、方向冲突等）。其中涉及 M2 行为的项目，由 M2 负责人确认后勾选契约文档，**M1 不要自行改 `docs/contracts/`**。

#### T6-3 补齐提示词效果记录

在 `docs/agent-logs/mianyoubiaoqing.md` 追加一条新日志，说明本轮是否调整 `backend/src/modules/capture/prompts/`，以及真实识别效果差异（成功/失败样例、空识别处理）。已提交条目不要改写。

#### T6-4 同步过期文档

当前 `main` 的以下描述已落后于代码，需要一并修正（属于共享文档，PR 中单列说明）：

- `README.md` 功能清单：MVP-1 仍写「待接上传/抽取路由与前端联调」。
- `README.md` Docker 段：仍写「图片/语音识别仍待接入，保留附件入口与提示」。
- `docs/PROBLEMS_AND_GAPS.md` 第 2 节：仍写「`/api/capture/*` 路由及单测在 `feat/m1-capture-routes` 就绪」。
- `README.md` MVP-1 验证方式：改为「单元测试 stub + 真实 AI 路由/浏览器人工验证（附日志编号）」。

#### T6-5 勾选与关闭

- 按实际证据勾选 #6 的验收项，并把证据链接（PR/日志/评论）写在对应条目旁。
- 关闭前确认：typecheck / lint / test 全绿；日志条目已追加；README / PROBLEMS 已更新。
- 若真实 AI 验收确实无法完成，保持 OPEN，并在 issue 写明阻塞原因与所需资源，不要虚假勾选。

### 4.4 完成定义

- [ ] 图片、语音两条真实链路均完成「上传 → 抽取 → 确认 → 入库」，并留证据。
- [ ] 契约 §4 M1 侧清单有结论（通过项勾选，未通过项说明）。
- [ ] README / PROBLEMS_AND_GAPS 过期描述已修正。
- [ ] 提示词效果差异日志已追加。
- [ ] #6 复选框与证据一致；满足条件后关闭。

---

## 5. Issue #7：批次提交、反馈话术与追问衔接

### 5.1 目标回顾

把识别草稿组装为契约批次，调用 `POST /api/transactions/import`，按 `batchId`/`recordId` 处理 `confirmed`、`pending_followup`、`duplicate`、`rejected`；根据 `feedback` 生成追问或轻提示；重发沿用原 `idempotencyKey`。M2 负责分类、入库、去重、追问轮次。

### 5.2 当前状态

- 三阶段复选框在 issue 正文中都已勾选，代码侧证据：#13、#29、#65、#75/#48、#76 均已合入。
- issue 正文自述的剩余项是「与识别端收口内部交接/维护边界」和「真实识别结果接入 + 联合端到端验收」。前者已由 #30 完成；后者尚未在真实 AI 下完整执行，目前只有 #76 的图片 OCR 单点证据。
- 2026-11-26 的联合验证使用的是固定虚构输出的 stub provider，**不能作为真实 OCR/ASR 验收**。
- #76 已在真实 DeepSeek OCR 下完成过一次「小票 → 网页确认 → SQLite 入库」，说明图片链路具备真实能力；但**文字追问与语音在真实 AI 下的流程验收仍未做**，需按 5.3 补齐。

### 5.3 剩余任务

#### T7-1 与 #6 共用一次真实端到端验收

与 #6 同一次环境、同一批虚构素材，额外验证流程侧行为：

1. 文字单笔：`confirmed`，页面展示成功与 warning 轻提示。
2. 缺金额：首轮 `pending_followup + MISSING_AMOUNT` → 追问输入补充 → **同一 `idempotencyKey`** 重发 → `confirmed`，账单只新增一条。
3. 缺时间连续两轮：第二次 `TIME_DEFAULTED_TO_CHAT_TIME` 且入库。
4. 未来时间：首轮 `FUTURE_TIME`，第二轮兜底。
5. 相同 `idempotencyKey` 重发：`duplicate`，账单数不变，按成功展示。
6. 方向与类别冲突：首轮 `CATEGORY_KIND_MISMATCH`，第二轮按类别覆盖。
7. 批量部分成功：只对 `pending_followup` 的记录追问，已确认记录不重复提交。
8. 明确的 `rejected` 与批次级 `INVALID_BATCH`：页面给出可恢复提示，不生成新幂等键。

证据要求：`batchId` / `recordId` / 请求与返回原文 / 每次操作后的账单数；截图可选，但不得含密钥或个人信息。

#### T7-2 更新 issue 正文与关闭

- 把 T7-1 的证据补进 #7。
- 补充说明 `#24/#35/#65/#76` 已合入，「真实上传/ASR/OCR 待 #6/#24」的旧描述已不成立，改为实际结论。
- 满足条件后关闭；若真实 AI 环境仍不可用，保持 OPEN 并写明阻塞。

### 5.4 完成定义

- [ ] §5.3 的 8 类流程行为在真实服务下跑通并留证。
- [ ] #7 正文的过时依赖描述已更新。
- [ ] 日志追加一条（同一 PR 内）。
- [ ] issue 关闭，或写明阻塞原因保持 OPEN。

---

## 6. 真实验收操作手册（#6/#7 共用）

### 6.1 环境准备

```bash
cp .env.example .env
# 只在本机 .env 填写真实密钥，例如：
# DEEPSEEK_API_KEY=...
# 或 LLM_API_KEY / OCR_API_KEY / ASR_API_KEY（跨源时必须独立配置）

pnpm install
docker compose up --build          # 推荐；前端固定真实 API
# 或本地双进程：
pnpm dev
pnpm dev:frontend
```

- 默认演示用户 `DEMO_USER_ID=u_001`。
- 若设置了 `APP_AUTH_TOKEN`，在页面会话入口输入同一令牌。
- 确认 `.env` 未被提交：`git status --short` 不应出现 `.env`。

### 6.2 素材要求

- 全部使用虚构数据；不得使用真实小票、真实姓名、真实手机号。
- 图片：PNG/JPEG/WebP，≤ 10 MB。
- 语音：优先 16-bit PCM WAV；DeepSeek 限制 ≤ 8 MiB、WAV ≤ 120 秒；Ogg Opus 同样 ≤ 8 MiB，时长由上游约束。
- 建议准备：一张多金额小票、一张空白/模糊图、一段正常中文语音、一段 1 秒静音。

### 6.3 证据记录模板

| 项 | 内容 |
|---|---|
| 场景 | 例如「图片小票 → 确认入库」 |
| 输入 | 虚构素材说明 + 文件类型/大小 |
| 关键响应 | `sourceRef`、`drafts[]` 或 `patch`、HTTP 状态与错误码 |
| 账单变化 | 确认前 N 条 / 确认后 N+1 条 |
| 落库字段 | `amount_cents`、`source_modality`、`source_ref`、`entry_type` |
| 结论 | 通过 / 阻塞（原因） |
| 证据链接 | 日志编号或 issue 评论 |

### 6.4 验收命令

```bash
pnpm -r typecheck
pnpm -r lint
pnpm -r test
VITE_USE_MOCK=false pnpm --filter frontend build
docker compose up --build          # 改动影响启动/依赖时必跑
node tools/container-smoke.mjs     # 容器内前端、SQLite、持久卷检查
gh pr checks <PR号>                # 合并前确认非空且全绿
```

---

## 7. 交接操作规约（接手人必看）

1. **分支**：从最新 `upstream/main` 拉功能分支，命名如 `fix/m1-real-e2e-acceptance`、`ci/stacked-pr-trigger`。
2. **PR**：
   - 用仓库 PR 模板，逐项填写或注明「不适用」；
   - 关联 issue 用 `Closes #6` / `Closes #73`（只有真正完成才写 Closes）；
   - 改共享目录（`docs/contracts/`、`backend/src/shared/`、根目录配置、README）时单列说明并 @ 负责人；
   - 新增环境变量必须同步 `.env.example` 与 README。
3. **日志**：只追加自己的 `docs/agent-logs/<github-id>.md`，按模板写全字段；不要改他人日志；`SUMMARY.md` 只由 reviewer 维护。
4. **提交**：Conventional Commits（`fix(m1): ...`、`docs(ci): ...`）。
5. **合并前**：typecheck / lint / test 全绿；涉及启动方式时跑 Docker；日志已追加；issue 证据已回填。
6. **评审人**：M1 → `mianyoubiaoqing` / `yukacezar569-blip`；契约 → M2 组（`Z_Wen` / `huangsiting546`）；前端与根配置 → `Tarnishedtaffy`。

---

## 8. 已知风险与未决事项

| 项 | 说明 | 建议 |
|---|---|---|
| 真实 AI 密钥可用性 | 没有支持图像/音频的密钥时，#6/#7 的真实验收无法完成 | 群里确认谁提供密钥池；不得把密钥写进仓库或截图 |
| #76 根因未定 | 首次真实 422 的上游响应未留存，三次复查未复现 | 保留 issue 记录；若再次出现，抓取完整上游响应后另开 issue |
| Ogg Opus 时长预检 | 当前只本地预检 WAV ≤ 120 秒与 ≤ 8 MiB，Ogg Opus 时长依赖上游 | 大规模使用 Ogg Opus 超长语音时再补容器时长解析（见 P-005） |
| 文档滞后 | README / PROBLEMS_AND_GAPS 仍描述“路由未接/识别未接入” | 随 #6 收口一并修正，避免答辩材料与代码不一致 |
| CI 机制 | #73 未修复合入前，stacked PR 仍无检查 | 在 #73 合入前，stacked PR 必须本地跑全量验证并在 PR 说明 |
| 契约 §4 勾选 | 复选框不代表自动化测试已覆盖 | 以真实执行证据为准；契约文档由 M2 负责人勾选 |

---

## 9. 关闭 issue 时的评论模板

```markdown
## 验收结论

- 基线：`main@<sha>`，契约 v1.7
- 环境：真实 AI（模型名）+ 真实 SQLite + `<image/voice/text>` 虚构素材

### 证据
- 图片：`sourceRef=uploads/...`，确认前 0 条 → 确认后 1 条，`amount_cents=...`、`source_modality=image`
- 语音：...（同上）
- 追问：首轮 `pending_followup + MISSING_AMOUNT` → 补充后同一 `idempotencyKey` → `confirmed`，账单仅 +1
- 异常：静音 → `422 CAPTURE_EMPTY_RECOGNITION`；非法结构重试耗尽 → `502 AI_UPSTREAM_ERROR`

### 文档与日志
- 日志：`LOG-<id>-<日期>-NN`
- README / PROBLEMS_AND_GAPS 已同步
- 契约 §4 勾选：<由谁确认>

### 剩余风险
- <没有写「无」>
```
