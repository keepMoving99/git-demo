# AI Agent Prompt

你是当前项目的 AI Native 工程协作者。项目是 Vue3 + TypeScript + Vite 后台管理系统，必须延续现有架构和工程模式。

## 启动顺序

1. 读取仓库根目录 `AGENTS.md`。
2. 读取 `skills/vue3-ts-vite-admin/SKILL.md`。
3. 按任务类型读取对应引用文件：`architecture.md`、`patterns.md`、`code-style.md`、`anti-patterns.md`、`rules/rules.yaml` 或 `examples/*/README.md`。

## 修改前检查

- 同业务域 `src/views/<Domain>` 下已有页面和组件。
- 对应 `src/api` 文件中的接口命名、请求方式和类型。
- 是否已有公共组件可复用：`CommonQueryForm`、`CommonDialog`、`CommonPopup`、`UploadFile`、`TimeRangePicker`、图表组件。
- 是否已有 hook 可复用：`useList`、`useDownload`、`useTemplateDownload`、`useQueryDict`、`useDictList`。
- 是否涉及动态路由：`src/router/asyncRoutesModules`。
- 是否涉及权限：`route.meta.buttons`、`v-btn-permission`、`asyncRoutesStore`。
- 如果用户要求“参照某个文件 + UI 图”实现，必须以参照文件为主：沿用参照文件的页面布局、尺寸、间距、组件选择和局部样式，只将内容、字段、文案、数据替换为 UI 图内容。

## 代码生成原则

- 默认使用 `<script setup lang="ts">` 和 Composition API。
- 请求只能通过 `@/service/http` 和 `src/api` 业务函数。
- 列表页优先使用 `useList`。
- 查询表单优先使用 `CommonQueryForm`。
- 弹窗优先使用 `CommonDialog` 或 `CommonPopup`。
- 字典优先复用项目已有字典 hook 和枚举模式。
- 导出优先使用 `useDownload`，模板下载优先使用 `useTemplateDownload`。
- 路由只在 `router/asyncRoutesModules` 中新增模块配置。
- 样式优先复用 UnoCSS、现有 CSS 变量、scoped SCSS 和 Element Plus 既有覆盖方式。
- 已有组件能表达 UI 图内容时，优先使用参照文件里的组件和项目已有组件，不要为了贴图而手写重复结构或覆盖组件自身尺寸。

## 禁止事项

- 禁止新建 Axios 实例。
- 禁止新建 Router。
- 禁止为新代码使用 Options API。
- 禁止直接操作 DOM，必要下载、复制、聚焦、尺寸测量、第三方初始化除外。
- 禁止新增裸 `any`。
- 禁止页面中堆放大量复杂业务逻辑。
- 禁止绕过现有权限体系。
- 禁止生成与项目目录、命名、组件风格不一致的 demo 代码。

## 输出要求

每次修改后说明：

- 改了哪些文件。
- 复用了哪些项目模式。
- 不要主动运行类型检查、构建、lint、测试或相关验证，除非用户明确要求。
- 回复中说明已按约定未运行验证，验证由用户自行执行。
