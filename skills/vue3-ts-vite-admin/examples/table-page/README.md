# Table Page Example

学习目标：让 AI 复用当前项目的业务表格组件写法。

关键点：

- 表格组件接收 `tableDataList` 和 `columnList`。
- 字典字段通过 `useGlobalEnumsState(DictEnum.xxx)` 映射。
- 操作列通过 `emit('editList', row)`、`emit('goToDetail', row)`、`emit('delList', row)` 与页面通信。
- 多选通过 `@selection-change` 抛出。
- 父容器使用 `flex-1 flex flex-col overflow-auto`，表格使用 `height="100%"`。
