# Pinia Store Example

学习目标：让 AI 理解 store 只放跨页面共享状态。

适合放 store：

- 登录用户信息。
- 动态路由。
- 全局设置。
- 跨页面共享的业务上下文。

不适合放 store：

- 单个页面查询表单。
- 单个弹窗开关。
- 单个表格选中项。
- 临时上传文件列表。

页面使用：

```ts
const userStore = useUserStore();
const { userInfo } = storeToRefs(userStore);
```
