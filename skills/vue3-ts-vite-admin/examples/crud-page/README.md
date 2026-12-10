# CRUD Page Example

学习目标：让 AI 按当前项目方式生成管理页。

最小结构：

```txt
src/api/example.ts
src/views/Example/exampleManagement.vue
src/views/Example/exampleDetail.vue
src/views/Example/Components/exampleList.vue
```

关键点：

- 查询：`CommonQueryForm` 接收 `QueryField[]`。
- 分页：`useList<ExampleItem>(listExample, processedSearchForm, delExample, 2)`。
- 弹窗：`CommonDialog` 包裹 `el-form`。
- 新增编辑：`isAdd ? addExample : editExample`。
- 删除：`ElMessageBox.confirm` 后调用 `delExample`，成功后 `loadData()`。
- 导出：`useDownload(exportExample, processedSearchForm.value, '文件名', true, 'xlsx')`。
