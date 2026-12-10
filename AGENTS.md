# Codex Agent Rules

## 全局回复风格

- 默认使用简体中文回复，除非用户明确要求使用其他语言。
- 技术说明保持简洁、直接；代码、命令、文件路径、API 名称、包名保留原文。
- 英文错误信息、日志或配置项先保留原文，再用中文解释含义和处理方式。

## 当前项目定位

- 项目类型：Vue3 + TypeScript + Vite 后台管理系统。
- 核心栈：Vue 3、TypeScript、Vite、Pinia、Vue Router、Element Plus、UnoCSS、SCSS、Axios。
- 主要源码目录：`src/api`、`src/views`、`src/components`、`src/hooks`、`src/router`、`src/service`、`src/store`、`src/utils`、`src/styles`。

## 必须启用项目 Skill

`AGENTS.md` 只定义入口规则和全局硬约束；当前项目的详细架构、代码模式和禁止事项以 `skills/vue3-ts-vite-admin` 为准。

当任务涉及以下任何内容时，必须先读取并遵循：

```txt
skills/vue3-ts-vite-admin/SKILL.md
```

适用场景包括：

- 新增、修改、重构、评审 `src`、`config`、`types`、`mock` 下的前端代码。
- 新增页面、CRUD、表格、查询表单、详情页、弹窗、抽屉、上传下载、图表。
- 修改 API 封装、请求参数、响应类型、Pinia store、路由、权限、字典、公共组件、hook。
- 调整 Vite、TypeScript、Element Plus、UnoCSS、SCSS、SVG 图标等工程配置或样式体系。

读取顺序：

1. 先读 `skills/vue3-ts-vite-admin/SKILL.md`。
2. 再按任务类型读取 skill 中列出的 `architecture.md`、`patterns.md`、`code-style.md`、`anti-patterns.md`、`rules/rules.yaml` 或具体示例。
3. 如果 skill 文件缺失或与实际代码冲突，以实际代码为准，并在回复中说明采用的依据。

## 多 Agent 兼容入口

本仓库采用“一份规范源，多工具薄适配器”的结构：

- 公共入口：`AGENTS.md`。
- 规范源：`skills/vue3-ts-vite-admin/SKILL.md` 及同目录引用文件。
- Claude Code：`CLAUDE.md` 和 `.claude/skills/vue3-ts-vite-admin/SKILL.md`。
- Qwen Code / 千问 Code：`QWEN.md` 和 `.qwen/skills/vue3-ts-vite-admin/SKILL.md`。
- Kimi Code / 通用 Agent Skills：`.agents/skills/vue3-ts-vite-admin/SKILL.md`。
- GitHub Copilot：`.github/copilot-instructions.md`。
- Cursor：`.cursor/rules/vue3-ts-vite-admin.mdc`。
- Windsurf：`.windsurf/rules/vue3-ts-vite-admin.md`。

除 `skills/vue3-ts-vite-admin` 外，其他工具文件只作为适配入口；不要在这些适配文件中复制完整工程规范，避免多份规则漂移。

## 工作流程

- 修改前先分析同业务域已有实现，尤其是相邻 `views`、对应 `api`、公共组件、hook、路由模块和 store。
- 优先复用现有能力：`@/service/http`、`useList`、`CommonQueryForm`、`CommonDialog`、`CommonPopup`、`useQueryDict`、`useDownload`、`useTemplateDownload`、`v-btn-permission`。
- 当用户要求参照某个文件并结合 UI 图实现时，以参照文件为主：沿用参照文件的页面布局、尺寸、间距、组件选择和局部样式，只将内容、字段、文案、数据替换为 UI 图内容。
- 保持改动边界小；不做与任务无关的重构、格式化或依赖调整。
- 如果发现用户已有未提交改动，不要覆盖或回退；先理解并在其基础上继续。
- 评审类请求按 code review 输出：优先列问题、风险、缺失测试，再给简短总结。

## 编码规则

- 所有生成和修改的文本文件必须使用 UTF-8。
- 中文注释和中文文案必须保持可读，不要转成 unicode escape。
- 禁止输出 GBK、ANSI 或其他非 UTF-8 编码内容。
- Python 文件如新增，必须包含：

```python
# -*- coding: utf-8 -*-
```

- Java、JavaScript、TypeScript、Vue、Go、Rust 源码默认按 UTF-8 处理。

## 终端规则

- 优先使用 `pwsh.exe`。如果本机没有 `pwsh.exe`，可使用 Windows PowerShell，但读写文件时必须显式指定 UTF-8。
- 搜索文件和文本优先用 `rg` / `rg --files`。
- 不用破坏性命令回退用户改动，例如 `git reset --hard`、`git checkout -- <file>`，除非用户明确要求。

## 代码生成硬约束

- Vue SFC 默认使用 `<script setup lang="ts">` 和 Composition API。
- 请求只能通过 `src/api` 业务函数和 `@/service/http`，禁止在页面里直接使用 `axios`。
- 新增列表页优先复用 `useList`、`CommonQueryForm` 和已有表格/弹窗模式。
- 新增路由只放在 `src/router/asyncRoutesModules`，并遵循动态路由和权限匹配规则。
- 新增代码避免裸 `any`；未知结构优先用 `unknown` 或最小可用类型。
- 不新增 demo 风格代码，不绕过项目已有请求、路由、权限、字典、弹窗、分页、下载体系。

## 验证规则

- 完成问题后不要主动运行构建、类型检查、lint、测试或其他验证命令，除非用户明确要求。
- 代码改动后只做文件级语法和结构自查，确保改动本身符合项目写法。
- 回复中说明按项目约定未运行验证，验证由用户自行执行。

## GitNexus 规则

- 如果当前会话可用 GitNexus MCP 资源或 CLI，可用它辅助理解代码、影响分析和重命名。
- 如果 GitNexus 工具不可用，不要阻塞任务；改用本地代码搜索和调用链阅读，并说明原因。
