const { contextBridge, ipcRenderer } = require('electron')

// 悬浮球的最小桥接 API。
// 渲染进程只暴露事件收发，不直接放开 Node 能力。
contextBridge.exposeInMainWorld('xuxuBall', {
  onState:     (listener) => ipcRenderer.on('ball-state',  (_e, s) => listener(s)),
  onNotify:    (listener) => ipcRenderer.on('ball-notify', (_e, t) => listener(t)),
  openApp:     ()         => ipcRenderer.send('ball-open-app'),
  sync:        ()         => ipcRenderer.send('ball-sync'),
  menu:        ()         => ipcRenderer.send('ball-menu'),
  // 拖拽：渲染进程发送 screen 坐标偏移，主进程调用 win.setPosition()
  moveDelta:   (dx, dy)   => ipcRenderer.send('ball-move-delta', { dx, dy }),
  // 拖拽结束：主进程执行贴边吸附
  snapToEdge:  ()         => ipcRenderer.send('ball-snap'),
  // 透明区域鼠标穿透控制：鼠标进入球体时关闭穿透，离开时恢复穿透
  setMouseThrough: (through) => ipcRenderer.send('ball-mouse-through', through),
})
