const { app, protocol, net, BrowserWindow, Tray, Menu, dialog, ipcMain, nativeImage, screen, shell } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const zlib = require('node:zlib')
const { createTaskSync } = require('./tasks')

// ── 配置 ─────────────────────────────────────────────────────────────────────
// 打包后连线上后端；开发模式同样默认连线上，仅本机设置 XUXU_API_BASE 时走自定义地址。
// 这样无需在本机跑后端即可调试 Electron 壳层和悬浮球逻辑。
const DEV_MODE = !app.isPackaged
const API_BASE = process.env.XUXU_API_BASE || 'https://tasks.keepmoving88.asia'
const APP_SCHEME = 'xuxu'

// ── 单实例 ───────────────────────────────────────────────────────────────────
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  bootstrap().catch((error) => {
    dialog.showErrorBox('循序 · 桌面悬浮球启动失败', String(error && error.message ? error.message : error))
    app.exit(1)
  })
}

let tray = null
let ballWindow = null
let loginWindow = null
let mainWebWindow = null
let taskSync = null
let quitHandled = false

// ── 悬浮球几何常量 ────────────────────────────────────────────────────────────
const BALL_BODY = 64
const BALL_PAD = 20 // 为发光和水平抖动留出空间
const WINDOW_W = BALL_BODY + BALL_PAD * 2
// Windows 的原生标题栏区域始终排除在可绘制区域之外。
const BALL_TOP = process.platform === 'win32' ? 32 : 0
const WINDOW_H = WINDOW_W + BALL_TOP
const CENTER_X = WINDOW_W / 2
const CENTER_Y = BALL_TOP + CENTER_X
const SNAP_EDGE_GAP = 8                       // 贴边后球体边缘距屏幕边缘的像素

function ballShape() {
  const radius = WINDOW_W / 2
  return Array.from({ length: WINDOW_W }, (_, row) => {
    const dy = row + 0.5 - radius
    const half = Math.round(Math.sqrt(radius * radius - dy * dy))
    return { x: CENTER_X - half, y: BALL_TOP + row, width: half * 2, height: 1 }
  })
}

// ── 托盘图标（构建脚本生成的 electron/icon.png） ─────────────────────────────
function buildTrayIcon() {
  const iconPath = path.join(__dirname, 'icon.png')
  try {
    const image = nativeImage.createFromPath(iconPath)
    if (!image.isEmpty()) return image
  } catch {}
  // 兜底：用主进程内置 zlib 生成一个纯色圆形位图，保证托盘始终有图可显示。
  return nativeImage.createFromBuffer(makeFallbackIconPng(32), { width: 32, height: 32 })
}

function makeFallbackIconPng(size) {
  const radius = size / 2 - 1
  const raw = Buffer.alloc(size * (size + 1))
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size + 1)
    raw[rowStart] = 0
    for (let x = 0; x < size; x++) {
      const dx = x - (size - 1) / 2
      const dy = y - (size - 1) / 2
      const dist = Math.sqrt(dx * dx + dy * dy)
      const offset = rowStart + 1 + x * 4
      if (dist <= radius) {
        raw[offset] = 0x2e
        raw[offset + 1] = 0xa6
        raw[offset + 2] = 0x7a
        raw[offset + 3] = 0xff
      }
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    wrapPng('IHDR', ihdr, wrapPng('IDAT', zlib.deflateSync(raw), wrapPng('IEND', Buffer.alloc(0), null)))])
}

function wrapPng(type, data, next) {
  const chunk = Buffer.alloc(8 + data.length + 4)
  chunk.writeUInt32BE(data.length, 0)
  chunk.write(type, 4, 'ascii')
  data.copy(chunk, 8)
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + data.length)), 8 + data.length)
  return next ? Buffer.concat([chunk, next]) : chunk
}

function crc32(buffer) {
  let c
  const table = []
  for (let n = 0; n < 256; n++) {
    c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  let crc = 0xffffffff
  for (const byte of buffer) crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

// ── xuxu:// 协议：承载打包后的前端，并把 /api 转发到后端 ────────────────────
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
}

function distRoot() {
  return path.join(app.getAppPath(), 'dist')
}

async function handleAppRequest(request) {
  const url = new URL(request.url)
  const pathname = decodeURIComponent(url.pathname)
  if (DEV_MODE) console.log('[xuxu] ' + request.method + ' ' + request.url)

  // API：转发到后端，主进程发起不受跨域限制。
  if (pathname.startsWith('/api/')) {
    try {
      const headers = {}
      for (const name of ['content-type', 'authorization']) {
        const value = request.headers.get(name)
        if (value) headers[name] = value
      }
      // 必须先把 ReadableStream body 读成 Buffer，
      // 直接传 request.body stream 给 net.fetch 在部分 Electron 版本不可靠。
      let bodyData
      if (!['GET', 'HEAD'].includes(request.method) && request.body) {
        bodyData = Buffer.from(await request.arrayBuffer())
      }
      const response = await net.fetch(API_BASE + pathname + url.search, {
        method: request.method,
        headers,
        body: bodyData,
      })
      const payload = await response.arrayBuffer()
      return new Response(payload, {
        status: response.status,
        headers: { 'content-type': response.headers.get('content-type') || 'application/json; charset=utf-8' },
      })
    } catch (err) {
      // 把真实错误原因透传给前端，方便排查
      const msg = (err && err.message) ? err.message : String(err)
      console.error('[xuxu] API proxy error:', msg)
      return new Response(JSON.stringify({ detail: '无法连接任务服务：' + msg }), {
        status: 502,
        headers: { 'content-type': 'application/json; charset=utf-8' },
      })
    }
  }

  // 静态资源：读取 dist 下的构建产物。
  let relative = pathname === '/' || pathname === '' ? '/index.html' : pathname
  const filePath = path.normalize(path.join(distRoot(), relative))
  if (!filePath.startsWith(path.normalize(distRoot() + path.sep)) && filePath !== path.normalize(distRoot())) {
    return new Response('Not Found', { status: 404 })
  }
  try {
    const content = await fs.promises.readFile(filePath)
    return new Response(content, {
      headers: { 'content-type': MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream' },
    })
  } catch {
    // SPA 兜底：未知路径回退到 index.html。
    try {
      const index = await fs.promises.readFile(path.join(distRoot(), 'index.html'))
      return new Response(index, { headers: { 'content-type': 'text/html; charset=utf-8' } })
    } catch {
      return new Response('Not Found', { status: 404 })
    }
  }
}

// ── 悬浮球位置持久化与贴边吸附 ────────────────────────────────────────────────
function positionFile() {
  return path.join(app.getPath('userData'), 'ball-position.json')
}

function restoreBallPosition() {
  try {
    const parsed = JSON.parse(fs.readFileSync(positionFile(), 'utf8'))
    if (Number.isFinite(parsed.centerX) && Number.isFinite(parsed.centerY)) {
      return { x: parsed.centerX - CENTER_X, y: parsed.centerY - CENTER_Y }
    }
    // 旧版记录 260×170 窗口左上角，待机球心位于 (130, 136)。
    if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
      return { x: parsed.x + 130 - CENTER_X, y: parsed.y + 136 - CENTER_Y }
    }
  } catch {}
  return null
}

function snapBallToBounds() {
  if (!ballWindow || ballWindow.isDestroyed()) return
  const { x, y } = clampBallPosition(ballWindow.getBounds(), true)
  ballWindow.setPosition(x, y)
  persistBallPosition()
}

function persistBallPosition() {
  if (!ballWindow || ballWindow.isDestroyed()) return
  const bounds = ballWindow.getBounds()
  try {
    const center = { centerX: bounds.x + CENTER_X, centerY: bounds.y + CENTER_Y }
    fs.writeFileSync(positionFile(), JSON.stringify(center), 'utf8')
  } catch {}
}

function defaultBallPosition() {
  const area = screen.getPrimaryDisplay().workArea
  // 默认右侧贴边完全可见：球体右边缘距屏幕右侧 SNAP_EDGE_GAP 像素。
  return {
    x: area.x + area.width - SNAP_EDGE_GAP - BALL_PAD - BALL_BODY,
    y: area.y + Math.round(area.height * 0.42) - CENTER_Y,
  }
}

// ── 悬浮球窗口 ───────────────────────────────────────────────────────────────
function clampBallPosition({ x, y }, snap = false) {
  const center = { x: Math.round(x + CENTER_X), y: Math.round(y + CENTER_Y) }
  const area = screen.getDisplayNearestPoint(center).workArea
  const left = area.x - BALL_PAD
  const right = area.x + area.width - BALL_PAD - BALL_BODY
  const top = area.y - BALL_TOP - BALL_PAD
  const bottom = top + area.height - BALL_BODY
  let targetX = Math.max(left, Math.min(right, Math.round(x)))
  if (snap && targetX <= left + 24) targetX = left + SNAP_EDGE_GAP
  else if (snap && targetX >= right - 24) targetX = right - SNAP_EDGE_GAP
  return {
    x: targetX,
    y: Math.max(top, Math.min(bottom, Math.round(y))),
  }
}

function createBallWindow() {
  const restored = restoreBallPosition()
  const saved = restored ? clampBallPosition(restored) : defaultBallPosition()
  ballWindow = new BrowserWindow({
    x: saved.x,
    y: saved.y,
    width: WINDOW_W,
    height: WINDOW_H,
    frame: false,
    thickFrame: false,
    transparent: true,
    backgroundColor: '#00000000',
    autoHideMenuBar: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    focusable: true,              // 必须可聚焦，否则 mousedown 事件不触发
    title: '',                    // 清空标题，避免 OS 显示系统 tooltip "循序悬浮球"
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  })

  ballWindow.setMenu(null)
  if (process.platform === 'win32') ballWindow.setShape(ballShape())
  ballWindow.setAlwaysOnTop(true, 'screen-saver')
  // 透明区域鼠标穿透：默认忽略鼠标事件（forward:true 保证 mousemove 仍能传入渲染进程），
  // 渲染进程通过 IPC 通知主进程在球体悬停时关闭穿透，离开时恢复穿透。
  // 效果：透明空白区域点击穿透到底层，只有球体实际绘制像素响应交互。
  ballWindow.setIgnoreMouseEvents(true, { forward: true })
  ballWindow.loadFile(path.join(__dirname, 'ball.html'))

  ballWindow.once('ready-to-show', () => {
    ballWindow.showInactive()
    sendBallState()
  })

  // 失去焦点后不抢焦点（但保持 focusable 以接收鼠标事件）
  ballWindow.on('blur', () => {
    if (ballWindow && !ballWindow.isDestroyed()) {
      ballWindow.setAlwaysOnTop(true, 'screen-saver')
    }
  })

  ballWindow.on('closed', () => {
    ballWindow = null
  })

  ballWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
}

// ── 登录窗口 ─────────────────────────────────────────────────────────────────
function showLoginWindow(prefillUsername) {
  if (loginWindow && !loginWindow.isDestroyed()) {
    if (loginWindow.isMinimized()) loginWindow.restore()
    loginWindow.show()
    loginWindow.focus()
    return
  }
  loginWindow = new BrowserWindow({
    width: 380,
    height: 540,
    useContentSize: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    show: false,
    autoHideMenuBar: true,
    title: '循序 · 登录',
    icon: buildTrayIcon(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  })
  loginWindow.setMenu(null)
  loginWindow.loadFile(path.join(__dirname, 'login.html'))
  loginWindow.once('ready-to-show', () => {
    loginWindow.show()
    loginWindow.webContents.send('login-init', {
      server: API_BASE,
      username: prefillUsername || (taskSync && taskSync.getUsername()) || '',
    })
  })
  loginWindow.on('closed', () => { loginWindow = null })
  loginWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
}

function sendBallState() {
  if (!ballWindow || ballWindow.isDestroyed() || !taskSync) return
  const state = taskSync.snapshot()
  if (tray && !tray.isDestroyed()) tray.setToolTip(state.message || '循序 · 桌面悬浮球')
  ballWindow.webContents.send('ball-state', state)
}

// ── 主界面窗口（打包后的前端，经 xuxu:// 协议加载） ──────────────────────────
function injectSessionToken(replaceSession = false) {
  if (!mainWebWindow || mainWebWindow.isDestroyed() || !taskSync) return
  const token = taskSync.hasToken() ? taskSync.getToken() : ''
  const username = taskSync.getUsername()
  if (!token) return
  // 注入 token 后判断是否需要刷新页面（SPA 在模块初始化时读 sessionStorage，
  // 注入后 Vue ref 不会响应式更新，必须 reload 才能让 SPA 感知到登录态）
  mainWebWindow.webContents.executeJavaScript(`
    (function(){
      var already = sessionStorage.getItem('task-token')
      if (!already || (${replaceSession === true} && already !== ${JSON.stringify(token)})) {
        sessionStorage.setItem('task-token', ${JSON.stringify(token)});
        sessionStorage.setItem('task-username', ${JSON.stringify(username)});
        return 'injected'
      }
      return 'skip'
    })()
  `).then((result) => {
    if (result === 'injected' && mainWebWindow && !mainWebWindow.isDestroyed()) {
      mainWebWindow.webContents.reload()
    }
  }).catch(() => {})
}

function createMainWebWindow() {
  if (!fs.existsSync(path.join(distRoot(), 'index.html'))) {
    dialog.showErrorBox('无法打开任务空间', '应用文件不完整，请退出循序并重新安装最新版。')
    return
  }
  mainWebWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    backgroundColor: '#111c16',
    title: '循序 · 任务空间',
    icon: buildTrayIcon(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      preload: path.join(__dirname, 'preload-main.js'),
    },
  })
  const win = mainWebWindow
  win.loadURL(APP_SCHEME + '://app/index.html').catch((error) => {
    if (win.isDestroyed() || error.code === 'ERR_ABORTED') return
    console.error('任务空间加载失败', error)
    win.destroy()
    dialog.showErrorBox('无法打开任务空间', '页面加载失败，请重新打开任务空间。若仍无法打开，请重新安装最新版。')
  })
  // did-finish-load 注入作为兜底（token 在页面加载期间更新时）
  mainWebWindow.webContents.on('did-finish-load', () => injectSessionToken())
  win.once('ready-to-show', () => {
    if (!win.isDestroyed()) win.show()
  })
  mainWebWindow.on('closed', () => { mainWebWindow = null })
  mainWebWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) shell.openExternal(url)
    return { action: 'deny' }
  })
}

function openMainWebWindow(replaceSession = false) {
  if (mainWebWindow && !mainWebWindow.isDestroyed()) {
    if (mainWebWindow.isMinimized()) mainWebWindow.restore()
    mainWebWindow.show()
    mainWebWindow.focus()
    // 窗口已存在时也注入最新 token（防止 token 更新但窗口已打开的情况）
    injectSessionToken(replaceSession)
  } else {
    createMainWebWindow()
  }
}

// ── 提醒弹窗（点击悬浮球确认） ───────────────────────────────────────────────
function showReminderDialog(titles) {
  dialog.showMessageBox({
    type: 'info',
    title: '循序 · 任务提醒',
    message: titles.length > 1 ? '有 ' + titles.length + ' 项任务到点' : '任务到点',
    detail: titles.join('\n'),
    buttons: ['知道了'],
    defaultId: 0,
    noLink: true,
  })
}

// ── 右键菜单 / 托盘 ──────────────────────────────────────────────────────────
function buildSharedMenu() {
  return [
    { label: '打开任务空间', click: () => openMainWebWindow() },
    { type: 'separator' },
    { label: '立即同步', click: () => { taskSync && taskSync.refreshNow() } },
    { label: '试播提醒', click: () => { taskSync && taskSync.setPreview(true) } },
    { label: '重新登录', click: () => showLoginWindow(taskSync && taskSync.getUsername()) },
    { type: 'separator' },
    { label: '退出悬浮球', click: () => quitApp() },
  ]
}

function popBallContextMenu() {
  const target = ballWindow && !ballWindow.isDestroyed() ? ballWindow : undefined
  Menu.buildFromTemplate(buildSharedMenu()).popup(target ? { window: target } : {})
}

function createTray() {
  tray = new Tray(buildTrayIcon())
  tray.setToolTip('循序 · 桌面悬浮球')
  tray.setContextMenu(Menu.buildFromTemplate(buildSharedMenu()))
  tray.on('click', () => {
    const snapshot = taskSync ? taskSync.snapshot() : null
    if (snapshot && snapshot.alert) {
      showReminderDialog(snapshot.active.map((event) => event.title))
      taskSync.acknowledgeActive()
    } else {
      openMainWebWindow()
    }
  })
}

function quitApp() {
  quitHandled = true
  if (taskSync) taskSync.stop()
  persistBallPosition()
  app.quit()
}

// ── IPC ──────────────────────────────────────────────────────────────────────
ipcMain.on('ball-login', async (_event, credentials) => {
  try {
    await taskSync.login(credentials.username, credentials.password)
    if (loginWindow && !loginWindow.isDestroyed()) loginWindow.close()
    openMainWebWindow(true)
  } catch (error) {
    if (loginWindow && !loginWindow.isDestroyed()) {
      loginWindow.webContents.send('login-error', String(error && error.message ? error.message : '登录失败'))
    }
  }
})

ipcMain.on('ball-open-app', () => {
  openMainWebWindow()
  const snapshot = taskSync.snapshot()
  if (!snapshot.alert) return
  const titles = snapshot.active.map((event) => event.title)
  showReminderDialog(titles.length ? titles : ['悬浮球试播'])
  taskSync.acknowledgeActive()
})

ipcMain.on('ball-sync', () => { taskSync && taskSync.refreshNow() })

ipcMain.on('ball-menu', () => popBallContextMenu())

// ── 悬浮球手动拖拽（渲染进程 mousemove → IPC → setPosition） ──────────────────
ipcMain.on('ball-move-delta', (_event, { dx, dy } = {}) => {
  if (!ballWindow || ballWindow.isDestroyed()) return
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return
  const [x, y] = ballWindow.getPosition()
  ballWindow.setPosition(Math.round(x + dx), Math.round(y + dy), false)
})

ipcMain.on('ball-snap', () => snapBallToBounds())

// 透明像素鼠标穿透：through=true 恢复穿透（鼠标离开球体），through=false 关闭穿透（鼠标进入球体）
ipcMain.on('ball-mouse-through', (_event, through) => {
  if (!ballWindow || ballWindow.isDestroyed()) return
  ballWindow.setIgnoreMouseEvents(through, { forward: true })
})

// SPA 登录成功后把 token 推给主进程，悬浮球直接复用，无需单独登录。
// payload: { token, username } 或 { token: '' } 表示登出。
ipcMain.on('ball-share-token', (_event, payload) => {
  if (!taskSync) return
  if (payload && payload.token) {
    taskSync.applyToken(payload.token, payload.username || '')
    // 关掉独立登录窗（如果还开着）
    if (loginWindow && !loginWindow.isDestroyed()) loginWindow.close()
  } else {
    taskSync.logout()
  }
})

// 主应用窗口 preload 同步拉取 token，使 SPA 初始化时直接读到登录态，不再 reload。
ipcMain.on('get-session', (event) => {
  event.returnValue = taskSync
    ? { token: taskSync.getToken() || '', username: taskSync.getUsername() || '' }
    : null
})

// ── 入口 ─────────────────────────────────────────────────────────────────────
async function bootstrap() {
  protocol.registerSchemesAsPrivileged([
    { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  ])
  await app.whenReady()

  taskSync = createTaskSync({
    apiBase: API_BASE,
    onState: sendBallState,
    onNotify: (titles) => {
      sendBallState()
      if (ballWindow && !ballWindow.isDestroyed()) {
        ballWindow.webContents.send('ball-notify', titles)
      }
    },
  })

  protocol.handle(APP_SCHEME, handleAppRequest)

  createBallWindow()
  createTray()
  createMainWebWindow()

  if (!taskSync.hasToken()) showLoginWindow('')

  taskSync.start()

  app.on('second-instance', () => {
    if (loginWindow && !loginWindow.isDestroyed()) {
      loginWindow.show()
      loginWindow.focus()
    } else if (!taskSync.hasToken()) {
      showLoginWindow(taskSync.getUsername())
    } else {
      openMainWebWindow()
    }
  })

  app.on('window-all-closed', () => {
    // 悬浮球常驻：普通窗口全部关闭后不退出，仅托盘“退出悬浮球”会结束进程。
    if (!quitHandled && (!ballWindow || ballWindow.isDestroyed())) createBallWindow()
  })

  app.on('before-quit', () => {
    if (taskSync) taskSync.stop()
    persistBallPosition()
  })
}
