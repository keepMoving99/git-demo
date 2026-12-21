const { contextBridge, ipcRenderer } = require('electron')

// 悬浮球与登录窗口共用的最小桥接 API。
// 渲染进程只暴露事件收发，不直接放开 Node 能力。
contextBridge.exposeInMainWorld('xuxuBall', {
  onState:     (listener) => ipcRenderer.on('ball-state',  (_e, s) => listener(s)),
  onNotify:    (listener) => ipcRenderer.on('ball-notify', (_e, t) => listener(t)),
  onLoginInit: (listener) => ipcRenderer.on('login-init',  (_e, p) => listener(p)),
  onLoginError:(listener) => ipcRenderer.on('login-error', (_e, m) => listener(m)),
  login:       (payload)  => ipcRenderer.send('ball-login', payload),
  acknowledge: ()         => ipcRenderer.send('ball-acknowledge'),
  sync:        ()         => ipcRenderer.send('ball-sync'),
  menu:        ()         => ipcRenderer.send('ball-menu'),
  // 拖拽：渲染进程发送 screen 坐标偏移，主进程调用 win.setPosition()
  moveDelta:   (dx, dy)   => ipcRenderer.send('ball-move-delta', { dx, dy }),
  // 拖拽结束：主进程执行贴边吸附
  snapToEdge:  ()         => ipcRenderer.send('ball-snap'),
  // SPA 登录/登出后同步 token 给主进程（悬浮球直接复用，无需单独登录）
  shareToken:  (payload)  => ipcRenderer.send('ball-share-token', payload),
  // 透明区域鼠标穿透控制：鼠标进入球体时关闭穿透，离开时恢复穿透
  setMouseThrough: (through) => ipcRenderer.send('ball-mouse-through', through),
})
