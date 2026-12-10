# Example Skill

Few-shot 示例用于让 AI 学习当前项目的真实实现方式。示例目录只放最小但完整的模式说明，不放无上下文 demo。

```txt
examples/
├── crud-page/
├── table-page/
├── request-wrapper/
├── pinia-store/
├── login-page/
└── route-module/
```

## crud-page

学习价值：

- 学习 `CommonQueryForm + useList + CommonDialog + api` 的完整 CRUD 闭环。
- 学习新增、编辑、删除、导入、导出如何刷新列表和统计。
- 对标 `src/views/BasicManagement/accountManagement.vue`。

## table-page

学习价值：

- 学习 `columnsList`、字典映射、操作列、选择列、`emit` 的表格组件模式。
- 对标 `src/views/BasicManagement/Components/managementList.vue`。

## request-wrapper

学习价值：

- 学习 API 只能从 `@/service/http` 进入。
- 学习 `post`、`postFormData`、`postFormDataBlob` 的使用边界。
- 对标 `src/api/basicManagement.ts` 和 `src/service/http.ts`。

## pinia-store

学习价值：

- 学习 `defineStore`、`state`、`actions`、`storeToRefs`。
- 学习何时可以新增 store，何时只用页面状态。
- 对标 `src/store/modules/user.ts` 和 `src/store/modules/asyncRoutes.ts`。

## login-page

学习价值：

- 学习 token/cookie 模式、OAuth 网关授权、登录态判断。
- 对标 `src/api/login.ts`、`src/router/permission.ts`、`src/utils/auth.ts`。

## route-module

学习价值：

- 学习动态路由模块写法。
- 学习列表页和详情页的 `meta.hidden`、`activeMenu`、`menuName` 关系。
- 对标 `src/router/asyncRoutesModules/basicManagement.ts`。
