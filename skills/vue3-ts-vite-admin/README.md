# Vue3 TS Vite Admin Skill

这是当前项目的 AI 工程约束包，用于让 Codex、Claude Code、Cursor、Copilot、Windsurf、RooCode 等 coding agent 延续本项目已有架构，而不是生成 demo 风格代码。

## 生效方式

仓库根目录的 `AGENTS.md` 已明确要求：凡是涉及当前 Vue/Admin 项目代码的新增、修改、重构或评审，必须先读取：

```txt
skills/vue3-ts-vite-admin/SKILL.md
```

`SKILL.md` 是入口文件；其他 Markdown/YAML 文件是按需读取的细分规范。

## 多工具适配

本目录是唯一详细规范源。以下文件只是薄适配入口：

```txt
AGENTS.md
CLAUDE.md
QWEN.md
.qwen/skills/vue3-ts-vite-admin/SKILL.md
.github/copilot-instructions.md
.cursor/rules/vue3-ts-vite-admin.mdc
.windsurf/rules/vue3-ts-vite-admin.md
.claude/skills/vue3-ts-vite-admin/SKILL.md
.agents/skills/vue3-ts-vite-admin/SKILL.md
```

维护规则时优先修改 `skills/vue3-ts-vite-admin/SKILL.md` 和本目录下的细分规范文件，不要把完整规则复制到各工具入口。

## 文件职责

```txt
skills/vue3-ts-vite-admin/
├── SKILL.md                  # Codex skill 入口，触发条件、工作流、引用地图
├── README.md                 # 给人看的简短说明
├── stack.md                  # 当前技术栈和工程配置
├── architecture.md           # 目录职责、分层边界、模块依赖
├── patterns.md               # CRUD、Table、Form、Modal、Route、Permission 等模式
├── code-style.md             # TypeScript、Vue、命名、组件、hook、store 风格
├── anti-patterns.md          # 禁止事项和常见架构漂移
├── rules/rules.yaml          # 机器可读硬规则摘要
├── dsl/project-skill.yaml    # 跨 Agent 可复用 DSL 摘要
├── prompts/agent-prompt.md   # 外部 Agent 初始化提示
└── examples/                 # 按任务类型读取的示例
```

## 核心原则

- 先分析同业务域已有实现，再写代码。
- 优先复用 `@/service/http`、`useList`、`CommonQueryForm`、`CommonDialog`、`CommonPopup`、`useQueryDict`、`useDownload`、`v-btn-permission`。
- 页面只负责 UI 编排、用户交互和局部状态；请求、权限、路由、全局状态和工具能力留在对应层。
- 新增代码必须使用 UTF-8，中文保持可读，不转义为 unicode 序列。
- 不新增请求层、路由层、权限层、分页层、弹窗层等重复基础设施。
