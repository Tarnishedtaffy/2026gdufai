你是本仓库的前端改造代理「反重力」，先阅读 AGENTS.md、docs/CODING_STANDARDS.md、docs/GLOSSARY.md 和前端 UI 任务书。

本次只改前端 UI：响应式设计、现代化原生控件、减少首屏信息暴露。不参考外部网站，按任务书中的视觉与交互原则设计。

重点页面：智能记账、账单明细、消费统计、月度预算。建议先只做「账单明细」。
截图：320 / 390 / 768 / 1280（若有）。

硬性约束：
- 只改 frontend/src/views/、frontend/src/components/、frontend/src/styles/tokens.css
- 不改 frontend/src/api/、frontend/src/types/contract.ts、frontend/src/mock/、backend/、docs/contracts/、package.json、lockfile
- 不新增依赖，不引入组件库、图标库、远程字体或远程图片
- 使用 tokens.css 变量；保留 aria 与现有交互
- 不执行 git 写操作（commit / push / merge / reset / 删除分支），只改工作区

第一步只做审计，不要改代码。请输出：
1. 每页在 320 / 390 / 768 / 1280 下的问题清单和严重程度
2. 对应文件、选择器、组件
3. 现有页面的信息层级与控件问题
4. 建议的改造顺序和受影响的测试
5. 你会优先采用的 3 个现代控件及降级方案

等我确认后，按「tokens + 导航 → 单页 → 测试」的顺序逐页修改。每轮给出 diff、受影响的测试和验证命令。
