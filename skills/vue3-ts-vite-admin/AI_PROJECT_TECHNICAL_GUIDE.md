# Vue3 TS Vite Admin 项目 AI 工程规范文档

本文档用于约束 Cursor、Claude Code、GPT Coding Agent、Copilot、Windsurf、RooCode 等 AI Coding Agent 在本项目中的代码生成行为。目标是让 AI 理解当前项目架构、目录职责、技术栈最佳实践、已有工程模式、代码风格、业务实现方式、约束与禁止事项，避免生成 demo 风格代码。

## 1. 项目概览

项目类型：后台管理系统 / Admin System。

技术栈：

- Vue3
- TypeScript
- Vite
- Pinia
- Vue Router
- UnoCSS
- Axios
- Element Plus
- Composition API
- `<script setup lang="ts">`

当前项目已经形成的核心工程模式：

- `src/service/http.ts`：统一 HTTP 方法入口。
- `src/service/request/index.ts`：Axios 实例、拦截器、401、取消请求等核心请求能力。
- `src/hooks/useList`：列表查询、分页、删除刷新等通用逻辑。
- `src/components/CommonQueryForm`：通用查询表单。
- `src/components/CommonDialog`、`src/components/CommonPopup`：通用弹窗。
- `src/router/asyncRoutesModules`：动态路由模块。
- `src/store/modules/asyncRoutes.ts`：后端菜单与本地动态路由匹配。
- `v-btn-permission`：按钮权限指令。
- `useGlobalEnumsState(DictEnum.xxx)`：业务字典标准使用方式。

AI 在本项目中生成代码时，必须优先复用以上能力。

## 2. 目录职责

```txt
src/api/          按业务域封装后端接口，只暴露语义化请求函数
src/assets/       图片、SVG 图标、静态资源
src/components/   跨页面通用组件
src/config/       运行时配置和系统配置
src/directives/   全局指令，如按钮防抖、按钮权限
src/hooks/        跨页面复用的组合式逻辑
src/layouts/      后台主布局、菜单、顶部栏
src/router/       路由实例、守卫、动态路由模块
src/service/      Axios 请求核心封装和 HTTP 方法集合
src/store/        Pinia store，按模块管理跨页面状态
src/styles/       全局样式、主题、Element Plus 覆盖
src/utils/        纯工具函数、storage、auth、加密、时间处理
src/views/        页面级业务模块
```

分层调用关系：

```txt
views 页面
  -> components/Common* 或 views/<Domain>/Components
  -> hooks/useList、useQueryDict、useDownload、业务 hooks
  -> api/业务接口
  -> service/http
  -> service/request
```

页面只负责 UI 编排、用户交互和局部状态。请求协议、token、401、业务错误提示必须留在 `src/service`。菜单权限和按钮权限必须留在 `src/router`、`src/store/modules/asyncRoutes.ts` 和指令体系中。

## 3. 技术栈规范

### Vue3 与 Composition API

推荐：

- 默认使用 `<script setup lang="ts">`。
- 使用 `ref`、`reactive`、`computed`、`watch` 表达状态与派生状态。
- 父子通信使用 `defineProps`、`defineEmits`、`v-model`、`defineExpose`。
- 复杂业务逻辑提取到 `hooks`、`utils` 或业务局部模块。

禁止：

- 禁止使用 Options API。
- 禁止在模板中写复杂业务逻辑。
- 禁止不必要的直接 DOM 操作。

### TypeScript

推荐：

- 新增实体定义 `interface XxxItem`、`interface XxxQuery`、`interface XxxForm`。
- 列表使用 `useList<XxxItem>()`。
- 未知数据优先使用 `unknown`，收窄后再使用。
- props、emits、API 参数、响应结构尽量显式声明类型。

禁止：

- 禁止新增裸 `any`。
- 禁止用 `as any` 掩盖真实类型问题。

### Vite 与工程配置

推荐：

- 使用 `@/` 引用 `src` 下模块。
- 环境变量从 `import.meta.env` 读取，新增变量必须以 `VITE_` 开头。
- Vite 插件配置放在 `config/vite/plugins` 并统一汇总。
- SVG 图标沿用 `src/assets/icons` 和全局 `svg-icon`。

禁止：

- 禁止在业务代码中读取 Node API。
- 禁止绕开现有 Vite 配置体系新增临时逻辑。

## 4. 请求规范

API 文件必须通过 `@/service/http` 发起请求。

标准示例：

```ts
import http from '@/service/http';

export interface AccountQuery {
  accountName?: string;
  platform?: string;
  category?: string;
}

export interface AccountItem {
  id: string | number;
  accountName: string;
  platform?: string;
}

export const listAccount = (data: AccountQuery) => {
  return http.post<AccountItem[]>('/api/admin/comprehensive-account/list.htm', data);
};
```

请求方法选择：

- JSON 提交：`http.post`
- GET 查询：`http.get`
- 表单提交：`http.postFormData`
- 文件流导出：`http.postFormDataBlob`

禁止：

- 禁止在页面中直接 `axios.get/post`。
- 禁止重复创建 Axios 实例。
- 禁止在 API 函数里写 UI 提示。
- 禁止在页面里硬编码请求 URL。

## 5. CRUD 页面模式

推荐目录：

```txt
src/api/<domain>.ts
src/views/<Domain>/<entity>Management.vue
src/views/<Domain>/<entity>Detail.vue
src/views/<Domain>/Components/<Entity>List.vue
```

标准链路：

```txt
CommonQueryForm search/reset
  -> searchForm / processedSearchForm
  -> useList(listApi, processedSearchForm, delApi?, 2)
  -> el-table 或业务 List 组件
  -> CommonDialog 新增/编辑
  -> addApi/editApi/delApi
  -> loadData()
```

核心规则：

- 查询默认值使用 `createDefaultSearchForm()` 生成。
- 多选字段在 `processedSearchForm` 中转换为后端需要的格式。
- 新增和编辑共用表单时，使用 `isAdd` 决定调用 `addApi` 或 `editApi`。
- 删除必须二次确认。
- 新增、编辑、删除、导入成功后必须刷新列表，必要时刷新统计卡片。

## 6. 查询表单模式

查询表单优先使用 `CommonQueryForm`。

标准示例：

```ts
import type { QueryField } from '@/components/CommonQueryForm/useQuery';

const searchForm = ref(createDefaultSearchForm());

const queryFields = computed<QueryField[]>(() => [
  {
    key: 'accountName',
    label: '账号名称:',
    component: 'input',
    props: {
      placeholder: '请输入'
    },
    defaultValue: searchForm.value.accountName
  },
  {
    key: 'platform',
    label: '平台:',
    component: 'select',
    props: {
      placeholder: '请选择',
      options: comprehensivePlatform.options
    },
    defaultValue: searchForm.value.platform
  }
]);
```

模板示例：

```vue
<CommonQueryForm
  :fields="queryFields"
  :default-values="searchForm"
  @search="handleSubmit"
  @reset="handleReset"
/>
```

## 7. 列表与表格模式

列表分页优先使用 `useList`。

```ts
const processedSearchForm = computed(() => {
  const form = { ...searchForm.value };
  if (Array.isArray(form.category)) {
    form.category = form.category.join(',');
  }
  return form;
});

const {
  p,
  pageSize,
  total,
  list: tableData,
  loading,
  loadData,
  reset
} = useList<AccountItem>(listAccount, processedSearchForm, undefined, 2);
```

表格组件推荐放在业务目录：

```txt
src/views/<Domain>/Components/<Entity>List.vue
```

表格规则：

- 列配置使用 `columnsList`。
- 枚举展示通过 `dictData.map[value]?.value`。
- 操作列事件通过 `emit` 交给页面处理。
- 表格容器使用 `flex-1 flex flex-col overflow-auto`，表格使用 `height="100%"`。

## 8. 弹窗与表单提交模式

普通新增、编辑弹窗优先使用 `CommonDialog`。

```vue
<common-dialog
  v-model="dialogVisible"
  :title="isAdd ? '新增' : '修改'"
  confirmText="保存"
  @confirmCancel="confirmCancel"
  @confirmSuccess="confirmSuccess(formRef)"
  :confirmLoading="confirmLoading"
>
  <el-form :model="formModel" :rules="rules" ref="formRef" label-width="98px">
    <!-- form items -->
  </el-form>
</common-dialog>
```

提交规则：

- 使用 `formRef.validate` 校验。
- 使用 `confirmLoading` 防止重复提交。
- 成功后关闭弹窗并调用 `loadData()`。
- 防重复点击可使用 `useDebounceFn` 或项目按钮防抖指令。

## 9. 路由与权限规范

动态路由模块放在：

```txt
src/router/asyncRoutesModules
```

列表页路由必须包含：

- `path`
- `name`
- `component`
- `meta.hidden`
- `meta.title`
- `meta.activeMenu`
- `meta.icon`
- `meta.menuName`

详情页必须：

- `meta.hidden = true`
- `meta.activeMenu` 指向对应列表页
- `meta.menuName` 保持唯一

按钮权限使用：

```vue
<el-button v-btn-permission="'infoPool:export'">导出</el-button>
```

禁止：

- 禁止重新创建 router。
- 禁止页面中手动 `router.addRoute`。
- 禁止绕过 `v-btn-permission` 手写按钮权限判断。

## 10. Store 使用规范

Store 文件放在：

```txt
src/store/modules
```

适合放入 Pinia 的状态：

- 登录用户信息
- token
- 动态路由
- 全局系统设置
- 跨页面共享的业务上下文

不适合放入 Pinia 的状态：

- 单页面查询表单
- 单页面弹窗开关
- 单页面表格选中项
- 临时上传文件列表

页面使用 store 时推荐：

```ts
const userStore = useUserStore();
const { userInfo } = storeToRefs(userStore);
```

## 11. 字典与枚举规范

业务枚举优先使用：

```ts
const { dictData: comprehensivePlatform } = useGlobalEnumsState(DictEnum.comprehensive_platform);
```

展示时使用：

```ts
comprehensivePlatform.map[row.platform]?.value;
```

禁止：

- 禁止在多个页面重复硬编码同一组枚举。
- 禁止直接展示后端原始枚举值。

## 12. 导入导出规范

导出优先使用 `useDownload`：

```ts
const exportBtn = async () => {
  useDownload(
    accountExport,
    { ...processedSearchForm.value },
    '属地公众账号导出信息',
    true,
    'xlsx'
  );
};
```

模板下载优先使用 `useTemplateDownload`。

导入文件优先复用 `UploadFile` 组件，接口使用 `FormData`。

## 13. 错误处理规范

推荐：

- 业务错误由响应拦截器统一提示。
- 页面只处理成功后的 UI 更新。
- 导入、导出、下载类操作必须有 `try/catch`。
- 避免重复弹出多条错误消息。

禁止：

- 禁止每个页面重复处理 401。
- 禁止在 API 层弹 UI 消息。
- 禁止吞掉异常后不给用户反馈。

## 14. 代码风格规范

命名推荐：

- 页面：`accountManagement.vue`、`accountDetail.vue`
- API：`listAccount`、`detailAccount`、`addAccount`、`editAccount`、`delAccount`
- 状态：`loading`、`dialogVisible`、`confirmLoading`、`searchForm`、`themeForm`
- 事件：`handleSubmit`、`handleReset`、`confirmSuccess`、`confirmCancel`
- 请求参数 computed：`processedSearchForm`

组件规范：

- 跨页面组件放 `src/components`。
- 业务组件放 `src/views/<Domain>/Components`。
- 公共组件不能直接调用具体业务 API。
- props 和 emits 必须有明确声明。

样式规范：

- 优先使用 UnoCSS 原子类。
- 页面局部样式使用 `scoped lang="scss"`。
- 全局 Element Plus 覆盖放在 `src/styles/element`。
- 不要在多个页面复制大段 CSS。

## 15. AI 禁止事项

AI 在本项目中禁止：

- 禁止重复封装 Axios。
- 禁止在页面中直接请求后端。
- 禁止重新创建 router。
- 禁止使用 Options API。
- 禁止新增裸 `any`。
- 禁止重复实现分页、查询、弹窗、导出。
- 禁止绕过动态路由和按钮权限体系。
- 禁止把单页面状态放到 Pinia。
- 禁止在模板中写复杂业务逻辑。
- 禁止生成与项目结构不一致的 demo 代码。
- 禁止新增 GBK、ANSI 或乱码文件。

## 16. AI Agent 工作流程

AI 修改代码前必须：

1. 先查看同业务域下已有页面。
2. 再查看对应 `src/api` 文件。
3. 判断是否已有公共组件可复用。
4. 判断是否已有 hook 可复用。
5. 判断是否涉及动态路由和按钮权限。
6. 如果用户要求参照某个文件并结合 UI 图实现，以参照文件为主：沿用参照文件的布局尺寸、间距、组件和局部样式，只把业务内容替换为 UI 图内容。
7. 生成代码时保持当前项目命名、目录、请求、弹窗、表格风格一致。

AI 修改代码后必须说明：

- 修改了哪些文件。
- 复用了哪些已有工程模式。
- 不要主动运行类型检查、构建、lint、测试或相关验证，除非用户明确要求。
- 回复中说明已按约定未运行验证，验证由用户自行执行。

## 17. 可复制 AI Agent Prompt

```md
你是当前 Vue3 + TypeScript + Vite 后台管理系统的 AI Coding Agent。

生成代码前必须先分析已有实现，优先复用当前项目模式，禁止生成 demo 风格代码。

当任务提供参照文件和 UI 图时，以参照文件为主实现页面布局、尺寸和组件选择；UI 图只作为内容、字段、文案和数据的替换依据。

项目强制规则：

- 使用 Vue3 Composition API。
- 使用 <script setup lang="ts">。
- 请求只能通过 src/api 和 @/service/http。
- 列表分页优先使用 src/hooks/useList。
- 查询表单优先使用 CommonQueryForm。
- 弹窗优先使用 CommonDialog 或 CommonPopup。
- 字典优先使用 useGlobalEnumsState(DictEnum.xxx)。
- 导出优先使用 useDownload。
- 路由只在 src/router/asyncRoutesModules 中新增。
- 按钮权限使用 v-btn-permission。
- 不得重复封装 axios。
- 不得重新创建 router。
- 不得使用 Options API。
- 不得新增裸 any。
- 不得绕过项目已有架构。

修改代码前先阅读同业务域 views、api、hooks、components 的已有实现。
修改代码后说明改动文件和复用模式；不要主动运行验证，除非用户明确要求。
```

## 18. 机器可读 DSL 摘要

```yaml
project:
  type: admin-system
  language: zh-CN
  encoding: utf-8

stack:
  - vue3
  - typescript
  - vite
  - pinia
  - vue-router
  - unocss
  - axios
  - element-plus
  - composition-api
  - script-setup

must_use:
  request_entry: '@/service/http'
  pagination_hook: '@/hooks/useList'
  query_form: '@/components/CommonQueryForm'
  modal:
    - '@/components/CommonDialog'
    - '@/components/CommonPopup'
  dict_hook: '@/hooks/useQueryDict'
  route_modules: '@/router/asyncRoutesModules'
  permission_directive: 'v-btn-permission'

rules:
  use_script_setup: true
  use_composition_api: true
  no_options_api: true
  no_new_axios_instance: true
  no_new_router_instance: true
  no_direct_axios_in_views: true
  no_raw_any_in_new_code: true
  no_demo_code: true
  preserve_utf8_chinese: true

patterns:
  crud:
    flow:
      - CommonQueryForm
      - processedSearchForm
      - useList
      - business_table_component
      - CommonDialog
      - add_or_edit_api
      - loadData
  permission:
    menu_source: backend_menu
    route_store: asyncRoutesStore
    button_source: route.meta.buttons
    directive: v-btn-permission
```
