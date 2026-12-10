# Login Page Example

学习目标：让 AI 理解认证链路。

链路：

```txt
src/router/permission.ts
  -> checkAuth()
  -> utils/auth getInfo('token')
  -> asyncRoutesStore.setAddRoutes()
  -> service/request 处理 401
```

规则：

- token 模式读取 `getInfo('token')`。
- cookie 模式交给网关授权。
- 401 跳转和重试逻辑不能写到业务页面。
- 登录、授权接口放 `src/api/login.ts`。
