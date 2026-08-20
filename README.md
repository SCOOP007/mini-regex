# mini-regex

> 一个零依赖、用 TypeScript 手写的微型正则表达式引擎：递归下降解析器 + 回溯匹配器，附带 Vite 交互式 Playground 与命令行工具。

适合用来 **理解正则引擎到底是怎么工作的**——它不是调用语言的原生 `RegExp`，而是从字符开始，自己解析、自己匹配。引擎层与 UI / CLI 严格分离，核心逻辑有完整的单元测试。

```bash
npm install
npm test          # 运行 Vitest 单元测试
npm run dev       # 打开 Web Playground
npm run cli '\d+' 'order 123'   # 命令行匹配
```

---

## 功能 / 玩法

- **支持的语法**
  - 字面量、`|` 多选、`()` 分组、`(?:...)` 非捕获分组
  - 量词：`*` `+` `?` `{n}` `{n,}` `{n,m}`，以及对应的**懒惰**版本 `*?` `+?` `??` `{n,m}?`
  - 字符类 `[abc]`、`[a-z]`、`[^0-9]`，以及转义简写 `\d \w \s`（及其否定 `\D \W \S`）
  - 锚点 `^`（行首）与 `$`（行尾）
  - 选项：`ignoreCase`（大小写不敏感）、`dotAll`（`\.` 匹配换行）
- **Web Playground**：输入正则与文本，实时高亮所有匹配、展示捕获组，并把解析出的 AST 树打印出来。
- **CLI**：一行命令完成匹配，支持 `--all`（列出全部匹配）与 `-i`（忽略大小写）。
- **捕获组**：按 `(` 出现顺序编号返回，可在 `matchAll` / `exec` 结果中拿到。

---

## 架构

引擎层（`src/engine`）是纯 TypeScript、零运行时依赖，不依赖 DOM 或 Node。UI（`src/ui`）与 CLI（`src/cli`）只是它的两个"外壳"。

```mermaid
flowchart TD
    A[正则字符串 pattern] --> B[Parser 递归下降解析]
    B --> C[AST Node 树]
    C --> D[compile 编译为 Matcher]
    D --> E[Matcher.test / exec / matchAll]
    E --> F[match 回溯匹配器 CPS]
    F --> G[捕获组 Caps]

    H[Web Playground src/ui] --> D
    I[CLI src/cli] --> D
```

```mermaid
flowchart LR
    subgraph engine["src/engine（零依赖）"]
        T[types.ts AST 定义]
        P[parser.ts 解析器 + ParseError]
        M[matcher.ts 回溯匹配 + compile]
        A[ast.ts AST 文本化 toText]
        T --> P --> M
        M --> A
    end
    U[ui/main.ts Playground] --> M
    C[cli/cli.ts 命令行] --> M
```

### 关键设计

1. **解析（Parser）**：手写递归下降解析器，语法 `alternation → concat → quantified → atom`，支持分组、字符类、转义与各种量词；遇到非法语法抛出带位置的 `ParseError`。
2. **匹配（matcher）**：采用**带续延（continuation-passing）的回溯匹配**。每个节点尝试匹配，并把"剩下的活儿"交给一个 `cont` 续延函数。量词通过递归调用自身实现贪婪 / 懒惰回溯，捕获组在续延里写入结果数组并在失败回退时还原。零宽重复（如 `(a*)*`）通过 `p2 > pos` 判断避免死循环。
3. **分层**：引擎不碰 DOM / 文件系统；Playground 负责渲染与高亮，CLI 负责读参数 / 标准输入。三者通过 `compile(pattern)` 这一个入口解耦。

---

## 如何运行

```bash
npm install

# 开发服务器（Playground）
npm run dev

# 构建生产包（先 tsc 类型检查，再 vite build）
npm run build

# 类型检查
npm run typecheck

# 运行单元测试
npm test

# 代码风格检查 / 自动格式化
npm run lint
npm run format
```

### CLI 用法

```bash
# 打印首个匹配与捕获组
npm run cli '\d+' 'order 123 and 456'

# 列出全部匹配
npm run cli --all '(\w)+' 'ab12 cd'

# 忽略大小写
npm run cli -i 'hello' 'HELLO world'

# 从标准输入读取文本
echo "a1 b2 c3" | npm run cli --all '\d'
```

---

## 测试

测试覆盖解析器（结构、量词、分组、字符类、错误用例）与匹配器（字面量、多选、量词、捕获组、字符类、锚点、选项、`matchAll`、边界与灾难性回溯样例），共 30+ 用例。

```bash
npm test
```

---

## 如何扩展

- **新语法**：在 `parser.ts` 里增加 `parseXxx`，并在 `types.ts` 的 `Node` 联合类型中补充节点；匹配逻辑在 `matcher.ts` 的 `match` 里加一个 `case`。
- **命名捕获组 `(?<name>...)`**：在 `group` 节点加 `name` 字段，`compile` 时把数字下标映射到名字。
- **前瞻 / 后顾 `(?=...) (?!...)`**：在 `match` 的 `group` 分支里实现"零宽断言"——匹配子表达式但不消耗字符。
- **性能优化**：当前是教学用的回溯引擎（最坏指数级）。可改为 Thompson NFA + 子集构造（subset construction）得到线性时间匹配，把 `match` 换成 NFA 模拟即可，对外 API 不变。
- **作为库使用**：`import { compile, test, exec } from 'mini-regex'`，直接在你的项目里复用引擎层。

---

## 如何部署

- **静态 Playground**：`npm run build` 产物在 `dist/`，可直接托管到任意静态网站（GitHub Pages / Vercel / Netlify / CloudStudio）。例如 GitHub Pages：在仓库 Settings → Pages 选择 `main` 分支的 `/dist` 或 `/root` 后推送即可。
- **npm 发布**：引擎层是纯 ESM，入口为 `src/engine/index.ts`。发布前建议先用 `vite build --lib` 或 `tsc` 产出 `dist`，并把 `package.json` 的 `main` / `types` 指向产物，再 `npm publish`。
- **本地预览**：`npm run preview` 启动构建产物的本地服务。

---

## 项目结构

```
mini-regex/
├─ index.html              # Playground 入口
├─ src/
│  ├─ engine/              # 零依赖核心引擎
│  │  ├─ types.ts          # AST 节点定义
│  │  ├─ parser.ts         # 递归下降解析器 + ParseError
│  │  ├─ matcher.ts        # 回溯匹配器 + compile()
│  │  ├─ ast.ts            # AST → 文本（用于 Playground 展示）
│  │  └─ index.ts          # 对外导出
│  ├─ ui/main.ts           # Playground（渲染/高亮，依赖引擎）
│  └─ cli/cli.ts           # 命令行工具（依赖引擎）
├─ test/                   # Vitest 单元测试
└─ ...配置文件
```

---

## 与标准正则的差异（已知限制）

- 不支持命名捕获组、前瞻 / 后顾、反向引用、Unicode 属性 `\p{...}`。
- 回溯在最坏情况下是指数级的（与 JS 原生引擎一致，但未做优化）。
- 这是为**学习与展示**而写的精简引擎，不是生产级 `RegExp` 的替代品。

许可证：MIT
