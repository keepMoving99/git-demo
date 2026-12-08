# 任务清单前端

Vue 3 + Vite 单页应用。登录或注册后，前端把 JWT 作为 Bearer token 发给 Spring Boot；任务的新增、读取、完成和删除都走 `/api`。

## 本地运行

1. 在 IntelliJ 运行 `TaskApiApplication`。第一次启动会由 Flyway 更新数据库结构。
2. 在这个目录运行 `npm install`（首次安装）和 `npm run dev`。
3. 打开 `http://localhost:5173`，注册一个用户名和至少 8 位密码。

Vite 开发服务器会将 `/api` 请求转发到 `http://localhost:8080`。JWT 仅保存在当前页面内存中，刷新页面后需要重新登录。

## 构建静态文件

```powershell
npm run build
```

`dist/` 目录可由 Nginx 提供。生产环境由 Nginx 将 `/api` 代理到 Spring Boot。