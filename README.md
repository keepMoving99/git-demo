# 循序 · 任务空间

Vue 3 + Vite 单页应用，提供快速收集、我的今天、前三重点、时长容量规划、重复任务、任务模板、每周回顾和提醒。登录后通过 JWT 访问 Spring Boot API。

## 本地运行

1. 在 IntelliJ 运行 `TaskApiApplication`。默认开发环境使用项目 `data/` 目录下的 H2 数据库；使用 MySQL 时启用 `local` profile，Flyway 会执行数据库迁移。
2. 在这个目录运行 `npm install`（首次安装）和 `npm run dev`。
3. 打开 `http://localhost:5173`，注册一个用户名和至少 8 位密码。

Vite 会将 `/api` 请求转发到 `http://localhost:8080`。JWT 保存在当前浏览器标签页会话中。快速收集支持自然日期、星期、相对时间和截止时间，例如“十分钟后提醒我喝水”“下周五下午三点前交报告”“每周一晨跑”，也可添加预计时长、优先级、`#标签` 和 `@项目`。输入时会显示识别结果。重复任务在完成或跳过当前次后自动生成下一次；模板和每日容量保存在账号中。

桌面通知需要浏览器授权。配置后端 VAPID 密钥后，开启后台提醒即可通过 Service Worker 接收页面关闭后的 Web Push；未配置时保留页面打开期间每 15 秒检查一次的提醒。

数据库启动时由 Flyway 执行新迁移；本地 H2 开发库会通过 `db/dev-schema.sql` 初始化新字段和表。

## 构建静态文件

```powershell
npm run build
```

`dist/` 目录可由 Nginx 提供。生产环境由 Nginx 将 `/api` 代理到 Spring Boot。
