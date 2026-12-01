# 前端 UI 改造交接包

本目录是把仓库中的相关文件复制出来，方便直接上传给反重力 / Gemini。
原始文件仍以仓库为准；这里是快照，便于对方一次拿到上下文。

## 包含内容

| 交接包路径 | 对应仓库路径 |
|---|---|
| `brief.md` | `docs/prompts/16-frontend-ui-responsive-redesign-brief.md` |
| `repo-docs/AGENTS.md` | `AGENTS.md` |
| `repo-docs/CODING_STANDARDS.md` | `docs/CODING_STANDARDS.md` |
| `repo-docs/GLOSSARY.md` | `docs/GLOSSARY.md` |
| `frontend/src/styles/tokens.css` | `frontend/src/styles/tokens.css` |
| `frontend/src/views/*.vue` | `frontend/src/views/` |
| `frontend/src/components/**` | `frontend/src/components/` |
| `frontend/*.test.ts` | `frontend/` 下的前端测试 |
| `frontend/test-support/*` | `frontend/test-support/` |

`components` 里包含了四个页面用到的组件，以及 `capture/` 下的麦克风、录音、重复核对和草稿表单辅助文件。

## 还需要你补充

1. **截图**：本环境没有可用的浏览器，无法生成。请用本机浏览器在 320 / 390 / 768 / 1280 四个宽度分别截四个页面，放到 `screenshots/`。
   建议命名：
   - `capture-320.png`、`capture-390.png`、`capture-768.png`、`capture-1280.png`
   - `transactions-*.png`、`stats-*.png`、`budget-*.png`
2. **参考网站**：在 `brief.md` 的「参考网站」处填写 URL 和想借鉴的点。
3. **重点页面**：在 `brief.md` 的「本次重点页面」处填写，建议先只做「账单明细」。

## 发送时的最小组合

- `brief.md`
- `repo-docs/` 三份规范
- `frontend/` 整个目录
- `screenshots/` 截图

## 不要发送

- `.env`、任何 API Key / Token
- `node_modules`
- 真实个人信息

## 使用顺序

1. 让代理先读 `brief.md` 和 `repo-docs/`，只输出审计清单。
2. 确认改造顺序后，一次只改一个页面。
3. 每轮要求它给出 diff、受影响测试和验证结果。
4. 本地跑 `pnpm -r typecheck`、`pnpm -r lint`、`pnpm -r test`、`pnpm --filter frontend build`。
