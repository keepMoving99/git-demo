const { app, net } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

function readSessionFile(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function formatReminderTime(at) {
  const date = new Date(at)
  const pad = (value) => String(value).padStart(2, '0')
  return pad(date.getMonth() + 1) + '月' + pad(date.getDate()) + '日 ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
}

/**
 * 桌面悬浮球的数据同步模块。
 * 职责与 public/xuxu-ball.ps1 保持一致：登录、每 10 秒拉取待办、
 * 计算到点提醒并在用户点击悬浮球后确认。所有网络请求走主进程 net.fetch，
 * 避免渲染进程跨域限制。
 */
function createTaskSync({ apiBase, onState, onNotify }) {
  const sessionFile = path.join(app.getPath('userData'), 'desktop-session.json')
  const saved = readSessionFile(sessionFile)
  const state = {
    username: typeof saved.username === 'string' ? saved.username : '',
    token: typeof saved.token === 'string' ? saved.token : '',
    status: saved.token ? 'connecting' : 'login',
    total: 0,
    events: [],
    acknowledged: {},
    notified: {},
    preview: false,
    since: Date.now(),
  }
  let timer = null
  let busy = false

  function persistSession() {
    try {
      fs.writeFileSync(sessionFile, JSON.stringify({ username: state.username, token: state.token }), 'utf8')
    } catch {
      // 磁盘写入失败时仅影响下次启动是否需要重新登录，本次会话继续可用。
    }
  }

  function activeEvents() {
    const now = Date.now()
    return state.events.filter((event) => event.at <= now && !state.acknowledged[event.id + '/' + event.at])
  }

  function snapshot() {
    const active = activeEvents()
    const upcoming = state.events.filter((event) => event.at > Date.now())
    const next = upcoming.length ? upcoming[0] : null
    const alert = state.preview || active.length > 0
    let message = ''
    if (alert) {
      const names = active.map((event) => event.title)
      if (state.preview) names.push('悬浮球试播')
      message = names.length ? names.join('\n') : '有任务需要处理。'
    } else if (state.status === 'login') {
      message = '尚未登录，请右键悬浮球选择“重新登录”。'
    } else if (state.status === 'retrying') {
      message = '同步失败，将在 10 秒后重试。已同步的提醒仍会生效。'
    } else if (state.status === 'connecting') {
      message = '正在连接 ' + apiBase
    } else {
      message = (state.username || '我') + ' · ' + state.total + ' 项待办，暂无即将到来的提醒。'
      if (next) message = '下一项 ' + formatReminderTime(next.at) + '  ' + next.title
    }
    return {
      status: state.status,
      total: state.total,
      active,
      alert,
      preview: state.preview,
      message,
      username: state.username,
    }
  }

  function emitState() {
    onState(snapshot())
  }

  async function fetchJson(pathname, { method = 'GET', body = null, token = null } = {}) {
    const headers = {}
    if (body) headers['Content-Type'] = 'application/json'
    if (token) headers.Authorization = 'Bearer ' + token
    const response = await net.fetch(apiBase + pathname, { method, headers, body })
    const text = await response.text()
    let data = null
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      data = null
    }
    return { status: response.status, ok: response.ok, data }
  }

  async function login(username, password) {
    const result = await fetchJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    })
    const token = result.data && result.data.accessToken
    if (!result.ok || !token) {
      throw new Error((result.data && (result.data.detail || result.data.message)) || '登录失败，请检查账号和密码。')
    }
    state.username = result.data.username || username
    state.token = token
    state.status = 'connecting'
    state.total = 0
    state.events = []
    state.acknowledged = {}
    state.notified = {}
    state.since = Date.now()
    persistSession()
    emitState()
    refreshNow()
  }

  function logout() {
    state.token = ''
    state.status = 'login'
    state.total = 0
    state.events = []
    persistSession()
    emitState()
  }

  async function pollTasks() {
    if (!state.token) {
      if (state.status !== 'login') {
        state.status = 'login'
        emitState()
      }
      return
    }
    try {
      const result = await fetchJson('/api/tasks', { token: state.token })
      if (result.status === 401 || result.status === 403) {
        logout()
        return
      }
      if (!result.ok || !Array.isArray(result.data)) throw new Error('任务响应异常')
      const tasks = result.data.filter((task) => task && !task.completed && !task.skipped)
      state.total = tasks.length
      const events = []
      for (const task of tasks) {
        if (!task.reminderAt) continue
        const at = Date.parse(task.reminderAt)
        if (Number.isFinite(at) && at >= state.since - 1000) {
          events.push({ id: String(task.id), title: task.title || '任务提醒', at })
        }
      }
      state.events = events.sort((a, b) => a.at - b.at)
      state.status = 'ready'
      notifyDueEvents()
      emitState()
    } catch {
      state.status = 'retrying'
      emitState()
    }
  }

  function notifyDueEvents() {
    const fresh = []
    for (const event of activeEvents()) {
      const key = event.id + '/' + event.at
      if (!state.notified[key]) {
        state.notified[key] = true
        fresh.push(event.title)
      }
    }
    if (fresh.length) onNotify(fresh)
  }

  function acknowledgeActive() {
    for (const event of activeEvents()) state.acknowledged[event.id + '/' + event.at] = true
    state.preview = false
    emitState()
  }

  function setPreview(enabled) {
    state.preview = enabled
    emitState()
  }

  async function refreshNow() {
    if (busy) return
    busy = true
    try {
      await pollTasks()
    } finally {
      busy = false
    }
  }

  function start() {
    if (timer) return
    const loop = async () => {
      await refreshNow()
      timer = setTimeout(loop, 10000)
    }
    loop()
  }

  function stop() {
    clearTimeout(timer)
    timer = null
  }

  return {
    start,
    stop,
    login,
    logout,
    snapshot,
    refreshNow,
    acknowledgeActive,
    setPreview,
    getUsername: () => state.username,
    getToken: () => state.token,
    hasToken: () => Boolean(state.token),
    // SPA 登录后直接注入 token，无需再走独立登录窗
    applyToken(token, username) {
      state.token = token
      state.username = username || state.username
      state.status = 'connecting'
      state.total = 0
      state.events = []
      state.acknowledged = {}
      state.notified = {}
      state.since = Date.now()
      persistSession()
      emitState()
      refreshNow()
    },
  }
}

module.exports = { createTaskSync }
