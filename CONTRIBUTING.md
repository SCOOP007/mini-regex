# 贡献指南（CONTRIBUTING）

感谢你考虑为 **mini-regex** 做贡献！本项目追求"小而美、可演示、分层清晰"，请遵循以下约定。

## 开发环境

- Node.js ≥ 18（推荐 20+）
- 包管理用 `npm`
- 安装依赖：`npm install`

## 编码规范

### 语言与类型

- 使用 **TypeScript（strict 模式）**。新代码必须能通过 `npm run typecheck`（`tsc --noEmit` 零报错）。
- 禁止 `any`（ESLint 已关闭该规则但请不要滥用）；优先用 `types.ts` 里定义的类型。
- 使用 `import type` 导入仅类型，配合 `isolatedModules`。

### 分层约束（重要）

- `src/engine/` 是**零运行时依赖**的纯逻辑层，**不得**引入 `window` / `document` / `fs` / `process` 等平台 API。
- `src/ui/` 只能消费 `src/engine` 导出的 API，不能反向依赖。
- `src/cli/` 只负责参数解析与 I/O，匹配逻辑一律走 `compile()`。

### 风格

- 缩进 2 空格，单引号，分号结尾，行宽 80（由 Prettier 统一）。
- 提交前运行 `npm run format` 与 `npm run lint`。
- 变量 / 函数用有意义的英文命名；公开函数写一句 JSDoc 说明用途。

## 测试

- 核心逻辑改动**必须**附带或更新 **Vitest** 单元测试，位于 `test/`。
- 运行 `npm test` 确保所有用例通过。
- 新增语法时，请同时覆盖：解析结构、匹配结果、以及至少一个边界 / 错误用例。

## 提交流程

1. Fork 并新建分支（如 `feat/lookahead`、`fix/class-range`）。
2. 本地通过 `npm run typecheck && npm test && npm run lint && npm run build`。
3. 写清晰的提交信息（中文或英文均可，说明"为什么"而非"改了什么"）。
4. 发起 Pull Request，并在描述里说明改动动机与测试结果。

## 想加什么功能？

优先级参考 README「如何扩展」一节：命名捕获组、前瞻 / 后顾、命名后顾、NFA 线性化优化、Unicode 属性等。欢迎先开 Issue 讨论方案。
