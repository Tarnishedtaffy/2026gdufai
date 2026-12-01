# 前端 UI 响应式改造任务书（给反重力 / Gemini）

> 用途：把本文件连同指定源码、截图、参考网站一起发给前端改造代理。
> 代理先做审计，不要直接全站重写；确认方案后按页面逐个改。

## 0. 使用方式（发给代理前由人填写）

- 代理名称：反重力
- 参考网站：`{{REFERENCE_SITES}}`
- 本次重点页面：`{{TARGET_PAGES}}`（默认四个：智能记账 / 账单明细 / 消费统计 / 月度预算）
- 必须附上的文件：
  - `AGENTS.md`
  - `docs/CODING_STANDARDS.md`
  - `docs/GLOSSARY.md`
  - `frontend/src/styles/tokens.css`
  - 目标页面的 `frontend/src/views/*.vue`
  - 页面用到的 `frontend/src/components/*.vue`
  - 对应测试：`frontend/app-*.test.ts`
  - 截图：320 / 390 / 768 / 1280 四个宽度
- 不要发送：`.env`、任何真实密钥、真实姓名/学号/手机号、`node_modules`。

## 1. 项目上下文

- 2026 GDUF AI Studio「个人记账与消费分析 AI 助手」。
- 前端：Vue 3 + TypeScript + Vite，无 UI 组件库，样式为 SFC scoped CSS。
- 设计变量：`frontend/src/styles/tokens.css`。
- 页面：
  - `frontend/src/views/CaptureView.vue`（智能记账）
  - `frontend/src/views/TransactionsView.vue`（账单明细）
  - `frontend/src/views/StatsView.vue`（消费统计）
  - `frontend/src/views/BudgetView.vue`（月度预算）
- 壳与导航：`frontend/src/App.vue`、`frontend/src/components/AppNav.vue`。
- 已有交互约定：`aria-*`、`role="alert"`、`<details>/<summary>`、按钮文案等都被测试依赖。

## 2. 本次目标

在不改业务逻辑、接口和契约的前提下，完成：

1. **响应式设计**：手机、平板、桌面三档都可用，优先手机。
2. **现代化控件**：优先使用原生语义控件和现代 Web 能力，不新增依赖。
3. **降低信息暴露量**：先给结论/摘要，细节按需展开；减少同屏文案和次要字段。
4. **统一视觉**：按钮、表单、卡片、提示、空状态、加载态一致。
5. **不破坏现有功能与测试**。

## 3. 硬性约束

1. 只允许修改：
   - `frontend/src/views/`
   - `frontend/src/components/`
   - `frontend/src/styles/tokens.css`
2. 禁止修改：
   - `frontend/src/api/`
   - `frontend/src/types/contract.ts`
   - `frontend/src/mock/`
   - `backend/`
   - `docs/contracts/`
   - `package.json`、`pnpm-lock.yaml`、Docker 配置
3. 不新增依赖，不引入 UI 组件库、图标库、远程字体或远程图片。
4. 颜色、间距、字号、圆角、断点优先使用 `tokens.css` 变量；不要硬编码品牌色和尺寸。
5. 保持或增强 `aria` 语义；不要为了视觉隐藏可访问文本。
6. 不执行 git 写操作（commit / push / merge / reset / 删除分支），只改工作区，由人审查后提交。
7. 不伪造接口字段、不猜业务口径；有歧义先提问。

## 4. 参考网站使用规则

参考网站只用来提取**设计原则**，不是照抄。

请先输出一张对比表：

| 参考点 | 参考网站做法 | 本项目怎么借鉴 | 不采用的部分 |
|---|---|---|---|
| 导航 | 例如底部标签栏 | 手机端改为底部导航 | 不复制品牌色和图标 |
| 信息层级 | 摘要卡片 + 展开详情 | 账单一览默认只显示 4 个字段 | 不引入新卡片库 |
| 表单 | 分步/抽屉 | 预算表单用原生 dialog | 不引入组件依赖 |
| 图表 | 先总览后细分 | 统计页先总额，再分类明细 | 不复制图表库 |

禁止：复制参考网站的 logo、图片、文案、字体文件；引入需要 npm 安装的组件库。

## 5. 设计方向

### 5.1 响应式

- 移动优先，断点建议：`480px`、`600px`、`768px`、`1024px`（与现有 600px 媒体查询保持兼容）。
- 必须检查：320、390、768、1280 宽度，以及手机横屏。
- 不允许横向滚动；长文本、商户名、金额使用 `overflow-wrap: anywhere` 或截断。
- 手机端主要操作使用底部固定操作栏，并加 `env(safe-area-inset-bottom)`。
- 触控目标不小于 44×44px；输入框字号不小于 16px。
- 图表、卡片、表单使用 `minmax(0, 1fr)`、`clamp()`、`min(100%, …)`，不写死宽度。

### 5.2 现代控件（原生实现，零依赖）

按需选择，不要为了“现代”而全部堆上：

- `<dialog>`：确认框、预算表单、移动端筛选抽屉；提供非 dialog 回退。
- `<details>/<summary>`：账单单笔详情、高级筛选、帮助说明。
- Popover API：轻量菜单；必须有不支持时的回退。
- 原生 `<select>` / `<input type="month">` / `<input type="datetime-local">`：日期、月份、时间。
- 分段控件：用 radio + label 实现「文字 / 图片 / 语音」「趋势 / 分类」切换。
- Switch：用 checkbox 实现预算提醒开关，保留 label 和键盘操作。
- Chips：分类筛选、时间快捷选项。
- Skeleton：加载态；Toast/状态条：`role="status"` 或 `aria-live`。
- CSS：容器查询、`:has()`、`dvh`、`prefers-reduced-motion`，均需有可接受的降级。

注意：现有测试使用自定义 renderer，可能不认识 `<dialog>` / popover。改结构时同步更新 `frontend/test-support/app-renderer.ts` 和对应断言，不要删断言了事。

### 5.3 减少信息暴露（渐进披露）

每个页面按「主任务 → 摘要 → 详情」三层组织：

- 首屏只保留 1 个主操作和 3–5 个关键信息。
- 次要字段、说明文字、高级选项默认折叠。
- 列表先给摘要，详情点击展开；不要一上来铺满全部字段。
- 一个页面最多两个主按钮；危险操作放二级确认。
- 提示文案只保留一句可执行指令，长说明放到帮助/展开区。
- 不隐藏关键信息：金额、时间、鉴权状态、错误原因必须可见或一键可见。

## 6. 页面级建议

### 智能记账 `CaptureView`

- 首屏用分段控件选择「文字 / 图片 / 语音」，只展示对应输入区。
- 商户、精确时间、原始文本等次要字段折叠到「更多选项」。
- 录音状态压缩成一行：时长、停止、取消；录音结束再显示试听和识别。
- 草稿卡片先显示金额、商户、时间、方向；来源和原始文本按需展开。
- 重复账单提示用页内 alert 或 dialog，只保留「返回核对 / 仍然提交」。

### 账单明细 `TransactionsView`

- 筛选收进「筛选」按钮或 `<details>`，默认只显示当前筛选摘要。
- 列表行只显示：分类、商户、金额、时间；其他字段在展开区。
- 分页改为「加载更多」+ 已加载数量，避免连续大段列表。
- 空状态给一个明确的主操作。

### 消费统计 `StatsView`

- 顶部先给总支出、净收支、笔数、最高类别四个摘要，不要先铺图表。
- 「趋势 / 分类」用分段控件切换，一次只显示一种图。
- 分类明细默认展示前 5 个，其余「查看全部」展开。
- 时间维度选择保持紧凑，手机端不与标题抢空间。

### 月度预算 `BudgetView`

- 先显示本月预算总览和进度，编辑表单收进 dialog 或折叠区。
- 阈值默认给「80% 提醒 / 100% 用完」两个预设，减少输入项。
- 状态文案明确区分「正常 / 接近 / 已用完 / 已超支」。
- 删除、停用等危险操作二次确认。

### 导航与壳 `AppNav` / `App.vue`

- 桌面顶部导航；手机端改为底部标签栏或可横向滚动的标签，保证四个入口都可见。
- 当前页有明确 active 状态和 `aria-current="page"`。
- 品牌名和鉴权入口不要挤占导航主操作区。

## 7. 可访问性与体验

- 键盘可完成所有操作；`:focus-visible` 清晰可见。
- 图标按钮必须有 `aria-label`。
- 错误提示用 `role="alert"`；状态变化用 `aria-live="polite"`。
- 颜色对比度满足 WCAG AA；不要只靠颜色表达状态。
- 尊重 `prefers-reduced-motion`，动画不超过 200ms。
- 避免布局跳动：图表、图片、列表预留尺寸。

## 8. 与现有测试的兼容

- 现有前端测试断言了 `summary`、`article`、按钮文案、`role` 等结构。
- 任何标签、文案、层级变化，都必须在同一轮说明并更新对应测试。
- 不允许通过删除断言、放宽断言来“通过”测试。
- 如果使用 `<dialog>` / popover，先确认 `frontend/test-support/app-renderer.ts` 是否支持；不支持则补测试工具或提供回退结构。

## 9. 工作流（必须按顺序）

### 第一步：只审计，不改代码

输出：

1. 每个页面在 320 / 390 / 768 / 1280 下的问题清单。
2. 每个问题的严重程度（阻塞 / 高 / 中 / 低）。
3. 对应文件、选择器、组件。
4. 参考网站对比表和可借鉴点。
5. 建议的改造顺序。
6. 预计受影响的测试。

等待确认后再改。

### 第二步：设计变量与壳

先只改 `tokens.css`、`AppNav.vue`、`App.vue`，建立统一的间距、断点、按钮和导航基础。

### 第三步：逐页修改

一次只改一个页面，输出：

- 修改文件列表
- unified diff
- 改动理由
- 受影响的测试与更新方式
- 需要人确认的取舍

### 第四步：验证与回归

每轮执行：

```bash
pnpm -r typecheck
pnpm -r lint
pnpm -r test
pnpm --filter frontend build
```

并在 320 / 390 / 768 / 1280 宽度复查截图。

## 10. 验收清单

- [ ] 320 / 390 / 768 / 1280 无横向滚动
- [ ] 导航在手机端四个入口都可点，触控高度 ≥ 44px
- [ ] 输入框手机端字号 ≥ 16px
- [ ] 每页只有 1 个主操作，次要信息默认折叠
- [ ] 账单/统计详情可按需展开，不一次铺满
- [ ] 键盘与读屏可用，错误有 `role="alert"`
- [ ] 颜色与间距来自 tokens，未硬编码
- [ ] 未改 API、契约、后端、依赖
- [ ] `pnpm -r typecheck`、`lint`、`test`、前端 build 全绿
- [ ] 对应测试已同步更新，未删除有效断言

## 11. 首轮提示词（可直接复制）

```text
你是本仓库的前端改造代理「反重力」，先阅读 AGENTS.md、docs/CODING_STANDARDS.md、docs/GLOSSARY.md 和本任务书。

本次只改前端 UI：响应式设计、现代化原生控件、减少首屏信息暴露。
参考网站：{{REFERENCE_SITES}}
重点页面：{{TARGET_PAGES}}
截图：已附 320 / 390 / 768 / 1280。

硬性约束：
- 只改 frontend/src/views/、frontend/src/components/、frontend/src/styles/tokens.css
- 不改 api、types/contract.ts、mock、backend、docs/contracts、package.json、lockfile
- 不新增依赖，不引入组件库/图标库/远程字体
- 使用 tokens.css 变量；保留 aria 与现有交互
- 不执行 git 写操作，只改工作区

第一步只做审计，不要改代码。请输出：
1. 每页在四个宽度下的问题清单和严重程度
2. 对应文件、选择器、组件
3. 参考网站可借鉴的模式对比表
4. 建议改造顺序和受影响的测试
5. 你会优先采用的 3 个现代控件及降级方案

等我确认后再按“tokens + 导航 → 单页 → 测试”的顺序逐页修改。
```

## 12. 交付格式

每轮回复包含：

1. 本轮目标与范围
2. 改动文件与 unified diff
3. 设计取舍（为什么这样更少信息、更现代）
4. 响应式与无障碍检查结果
5. 受影响的测试及更新
6. 实际运行的验证命令与结果
7. 下一轮建议
