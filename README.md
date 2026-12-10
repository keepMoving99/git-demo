# 循序 · 任务空间

Vue 3 + Vite 单页应用，提供个人任务、时间安排、优先级、提醒和进度视图。登录后通过 JWT 访问 Spring Boot API。

## 本地运行

1. 在 IntelliJ 运行 `TaskApiApplication`。默认开发环境使用项目 `data/` 目录下的 H2 数据库；使用 MySQL 时启用 `local` profile，Flyway 会执行数据库迁移。
2. 在这个目录运行 `npm install`（首次安装）和 `npm run dev`。
3. 打开 `http://localhost:5173`，注册一个用户名和至少 8 位密码。

Vite 会将 `/api` 请求转发到 `http://localhost:8080`。JWT 保存在当前浏览器标签页会话中。提醒时间保存在任务中；应用打开且已登录时每 30 秒检查一次，到期后显示应用内提醒，并在浏览器授权后发送桌面通知。重新打开应用后会补发尚未处理的提醒。

## 构建静态文件

```powershell
npm run build
```

`dist/` 目录可由 Nginx 提供。生产环境由 Nginx 将 `/api` 代理到 Spring Boot。
