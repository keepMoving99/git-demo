# Request Wrapper Example

学习目标：让 AI 不重复封装 axios。

标准写法：

```ts
import http from '@/service/http';

export interface ExampleQuery {
  name?: string;
}

export const listExample = (data: ExampleQuery) => {
  return http.post<ExampleListRes>('/api/admin/example/list.htm', data);
};
```

边界：

- JSON 提交：`http.post`。
- 表单提交：`http.postFormData`。
- 文件流导出：`http.postFormDataBlob`。
- GET 查询：`http.get`。
- 页面禁止直接 import axios。
