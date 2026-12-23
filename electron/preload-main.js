/**
 * 主应用窗口的 preload 脚本。
 *
 * 在页面脚本执行之前（document-start 阶段）同步拉取主进程中已有的登录态，
 * 写入 sessionStorage，使 SPA 初始化时直接读到 token，不再需要 reload。
 *
 * 注意：contextIsolation:true 下 preload 与页面共享同一个 DOM 的 sessionStorage，
 * 所以在此写入对页面脚本立即可见，无需任何桥接。
 */
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('xuxuBall', {
  shareToken: ({ token, username }) => ipcRenderer.send('ball-share-token', { token, username }),
})

try {
  const session = ipcRenderer.sendSync('get-session')
  if (session && session.token) {
    if (!sessionStorage.getItem('task-token')) {
      sessionStorage.setItem('task-token', session.token)
      sessionStorage.setItem('task-username', session.username || '')
    }
  }
} catch (_e) {
  // 获取失败时静默忽略，SPA 会正常显示登录页
}
