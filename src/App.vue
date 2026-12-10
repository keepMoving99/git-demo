<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'

const username = ref('')
const password = ref('')
const isRegisterMode = ref(false)
const accessToken = ref(sessionStorage.getItem('task-token') || '')
const signedInUsername = ref(sessionStorage.getItem('task-username') || '')
const tasks = ref([])
const filter = ref('inbox')
const searchQuery = ref('')
const authError = ref('')
const pageError = ref('')
const formError = ref('')
const toast = ref('')
const loading = ref(false)
const savingTask = ref(false)
const taskDialogOpen = ref(false)
const editingTaskId = ref(null)
const searchInput = ref(null)
const reminderPermission = ref(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
const taskForm = reactive({
  title: '',
  description: '',
  priority: 'MEDIUM',
  startAt: '',
  dueAt: '',
  reminderMode: 'none',
  customReminderAt: '',
})

let reminderTimer
let clockTimer
let toastTimer
const now = ref(new Date())
const todayKey = computed(() => dateKey(now.value))
const openTasks = computed(() => tasks.value.filter((task) => !task.completed))
const completedTasks = computed(() => tasks.value.filter((task) => task.completed))
const dueTodayTasks = computed(() => tasks.value.filter((task) => !task.completed && isTaskForToday(task)))
const overdueTasks = computed(() => tasks.value.filter((task) => !task.completed && task.dueAt && new Date(task.dueAt) < now.value))
const completedTodayCount = computed(() => tasks.value.filter((task) => task.completed && task.completedAt && dateKey(task.completedAt) === todayKey.value).length)
const dailyProgress = computed(() => {
  const total = dueTodayTasks.value.length + completedTodayCount.value
  return total ? Math.round((completedTodayCount.value / total) * 100) : 0
})
const currentTitle = computed(() => ({
  inbox: '全部任务',
  today: '今天',
  upcoming: '即将到期',
  overdue: '已逾期',
  completed: '已完成',
}[filter.value]))
const visibleTasks = computed(() => {
  const query = searchQuery.value.trim().toLocaleLowerCase()
  const result = tasks.value.filter((task) => {
    if (filter.value === 'inbox' && task.completed) return false
    if (filter.value === 'today' && (!isTaskForToday(task) || task.completed)) return false
    if (filter.value === 'upcoming' && (!task.dueAt || new Date(task.dueAt) <= endOfToday(now.value) || task.completed)) return false
    if (filter.value === 'overdue' && (!task.dueAt || new Date(task.dueAt) >= now.value || task.completed)) return false
    if (filter.value === 'completed' && !task.completed) return false
    if (query && !(task.title + ' ' + (task.description || '')).toLocaleLowerCase().includes(query)) return false
    return true
  })
  return result.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1
    if (!a.dueAt && !b.dueAt) return b.id - a.id
    if (!a.dueAt) return 1
    if (!b.dueAt) return -1
    return new Date(a.dueAt) - new Date(b.dueAt)
  })
})

function dateKey(value) {
  const date = value instanceof Date ? value : new Date(value)
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

function endOfToday(value) {
  const date = new Date(value)
  date.setHours(23, 59, 59, 999)
  return date
}

function isTaskForToday(task) {
  return [task.startAt, task.dueAt].some((value) => value && dateKey(value) === todayKey.value)
}

function formatDateTime(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(value))
}

function formatLongDate(value) {
  return new Intl.DateTimeFormat('zh-CN', { weekday: 'long', month: 'long', day: 'numeric' }).format(value)
}

function dueLabel(task) {
  if (task.completed) return '已完成'
  if (!task.dueAt) return task.startAt ? '开始于 ' + formatDateTime(task.startAt) : '未安排时间'
  const due = new Date(task.dueAt)
  if (due < now.value) return '已逾期 · ' + formatDateTime(task.dueAt)
  if (dateKey(due) === todayKey.value) {
    return '今天 ' + new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(due)
  }
  const tomorrow = new Date(now.value)
  tomorrow.setDate(tomorrow.getDate() + 1)
  if (dateKey(due) === dateKey(tomorrow)) {
    return '明天 ' + new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(due)
  }
  return formatDateTime(task.dueAt)
}

function localDateTime(date) {
  const pad = (value) => String(value).padStart(2, '0')
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
    + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes())
}

function inputDateTime(value) {
  return value ? String(value).slice(0, 16) : ''
}

function showToast(message) {
  toast.value = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = '' }, 3600)
}

async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {})
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (accessToken.value) headers.set('Authorization', 'Bearer ' + accessToken.value)
  const response = await fetch(path, { ...options, headers })
  if (response.status === 204) return null
  const contentType = response.headers.get('content-type') || ''
  const payload = contentType.includes('application/json') ? await response.json() : null
  if (response.status === 401 && accessToken.value) {
    logout()
    throw new Error('登录已过期，请重新登录')
  }
  if (!response.ok) throw new Error(payload?.detail || payload?.message || '请求失败（HTTP ' + response.status + '）')
  return payload
}

async function submitAuth() {
  loading.value = true
  authError.value = ''
  const endpoint = isRegisterMode.value ? '/api/auth/register' : '/api/auth/login'
  try {
    const result = await apiRequest(endpoint, {
      method: 'POST',
      body: JSON.stringify({ username: username.value, password: password.value }),
    })
    accessToken.value = result.accessToken
    signedInUsername.value = result.username
    sessionStorage.setItem('task-token', result.accessToken)
    sessionStorage.setItem('task-username', result.username)
    password.value = ''
    await loadTasks()
    startReminderPolling()
  } catch (error) {
    authError.value = error.message
  } finally {
    loading.value = false
  }
}

async function loadTasks() {
  pageError.value = ''
  try {
    tasks.value = await apiRequest('/api/tasks')
  } catch (error) {
    pageError.value = error.message
  }
}

function resetTaskForm() {
  taskForm.title = ''
  taskForm.description = ''
  taskForm.priority = 'MEDIUM'
  taskForm.startAt = ''
  taskForm.dueAt = ''
  taskForm.reminderMode = 'none'
  taskForm.customReminderAt = ''
  formError.value = ''
}

function openTaskDialog(task = null) {
  editingTaskId.value = task?.id ?? null
  resetTaskForm()
  if (task) {
    taskForm.title = task.title
    taskForm.description = task.description || ''
    taskForm.priority = task.priority || 'MEDIUM'
    taskForm.startAt = inputDateTime(task.startAt)
    taskForm.dueAt = inputDateTime(task.dueAt)
    taskForm.customReminderAt = inputDateTime(task.reminderAt)
    if (!task.reminderAt) {
      taskForm.reminderMode = 'none'
    } else {
      const minutes = Math.round((new Date(task.dueAt) - new Date(task.reminderAt)) / 60000)
      taskForm.reminderMode = [0, 10, 60, 1440].includes(minutes) ? String(minutes) : 'custom'
    }
  }
  taskDialogOpen.value = true
}

function closeTaskDialog() {
  taskDialogOpen.value = false
  editingTaskId.value = null
  formError.value = ''
}

function reminderValue() {
  if (!taskForm.dueAt || taskForm.reminderMode === 'none') return null
  if (taskForm.reminderMode === 'custom') return taskForm.customReminderAt || null
  const due = new Date(taskForm.dueAt)
  due.setMinutes(due.getMinutes() - Number(taskForm.reminderMode))
  return localDateTime(due)
}

function chooseReminder(value) {
  taskForm.reminderMode = value
  if (value === 'custom' && taskForm.dueAt && !taskForm.customReminderAt) {
    const suggested = new Date(taskForm.dueAt)
    suggested.setMinutes(suggested.getMinutes() - 10)
    taskForm.customReminderAt = localDateTime(suggested)
  }
}

async function saveTask() {
  formError.value = ''
  const title = taskForm.title.trim()
  if (!title) {
    formError.value = '先给任务起个名字。'
    return
  }
  if (taskForm.startAt && taskForm.dueAt && new Date(taskForm.startAt) > new Date(taskForm.dueAt)) {
    formError.value = '开始时间需要早于截止时间。'
    return
  }
  const reminderAt = reminderValue()
  if (reminderAt && (!taskForm.dueAt || new Date(reminderAt) > new Date(taskForm.dueAt))) {
    formError.value = '提醒时间需要早于或等于截止时间。'
    return
  }

  savingTask.value = true
  const body = {
    title,
    description: taskForm.description.trim(),
    priority: taskForm.priority,
    startAt: taskForm.startAt || null,
    dueAt: taskForm.dueAt || null,
    reminderAt,
  }
  try {
    if (editingTaskId.value) {
      const updated = await apiRequest('/api/tasks/' + editingTaskId.value, {
        method: 'PUT',
        body: JSON.stringify(body),
      })
      tasks.value = tasks.value.map((task) => task.id === updated.id ? updated : task)
      showToast('任务已更新')
    } else {
      const created = await apiRequest('/api/tasks', { method: 'POST', body: JSON.stringify(body) })
      tasks.value = [created, ...tasks.value]
      showToast('任务已添加')
    }
    closeTaskDialog()
    pollReminders()
  } catch (error) {
    formError.value = error.message
  } finally {
    savingTask.value = false
  }
}

async function toggleTask(task) {
  pageError.value = ''
  const completed = !task.completed
  try {
    const updated = await apiRequest('/api/tasks/' + task.id + '/completion', {
      method: 'PATCH',
      body: JSON.stringify({ completed }),
    })
    tasks.value = tasks.value.map((item) => item.id === task.id ? updated : item)
    showToast(completed ? '已完成，做得很好' : '已移回待办')
  } catch (error) {
    pageError.value = error.message
  }
}

async function deleteTask(task) {
  if (!window.confirm('确定删除「' + task.title + '」吗？')) return
  pageError.value = ''
  try {
    await apiRequest('/api/tasks/' + task.id, { method: 'DELETE' })
    tasks.value = tasks.value.filter((item) => item.id !== task.id)
    showToast('任务已删除')
  } catch (error) {
    pageError.value = error.message
  }
}

async function enableNotifications() {
  if (typeof Notification === 'undefined') {
    showToast('当前浏览器不支持桌面提醒')
    return
  }
  if (Notification.permission === 'granted') {
    showToast('桌面提醒已开启')
    return
  }
  const permission = await Notification.requestPermission()
  reminderPermission.value = permission
  showToast(permission === 'granted' ? '桌面提醒已开启' : '未获得通知权限，应用内提醒仍可使用')
  if (permission === 'granted') pollReminders()
}

async function pollReminders() {
  if (!accessToken.value) return
  try {
    const due = await apiRequest('/api/tasks/reminders/due')
    for (const task of due) {
      showToast('任务提醒：' + task.title)
      if (reminderPermission.value === 'granted') {
        new Notification('任务提醒', {
          body: task.title + (task.dueAt ? ' · 截止 ' + formatDateTime(task.dueAt) : ''),
          tag: 'task-reminder-' + task.id,
        })
      }
      await apiRequest('/api/tasks/' + task.id + '/reminder-delivered', { method: 'POST' })
    }
  } catch (error) {
    if (error.message !== '登录已过期，请重新登录') pageError.value = error.message
  }
}

function startReminderPolling() {
  clearInterval(reminderTimer)
  reminderPermission.value = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  pollReminders()
  reminderTimer = setInterval(pollReminders, 30000)
}

function logout() {
  clearInterval(reminderTimer)
  accessToken.value = ''
  signedInUsername.value = ''
  tasks.value = []
  pageError.value = ''
  authError.value = ''
  sessionStorage.removeItem('task-token')
  sessionStorage.removeItem('task-username')
}

function initials(value) {
  return (value || '我').slice(0, 1).toLocaleUpperCase()
}

function isOverdue(task) {
  return !task.completed && task.dueAt && new Date(task.dueAt) < now.value
}

function taskCount(name) {
  if (name === 'inbox') return openTasks.value.length
  if (name === 'today') return dueTodayTasks.value.length
  if (name === 'upcoming') return tasks.value.filter((task) => !task.completed && task.dueAt && new Date(task.dueAt) > endOfToday(now.value)).length
  if (name === 'overdue') return overdueTasks.value.length
  return completedTasks.value.length
}

function handleShortcut(event) {
  if (event.key === 'Escape' && taskDialogOpen.value) {
    closeTaskDialog()
    return
  }
  const target = event.target
  if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) return
  if (event.key.toLocaleLowerCase() === 'n' && !taskDialogOpen.value) {
    event.preventDefault()
    openTaskDialog()
  } else if (event.key === '/' && !taskDialogOpen.value) {
    event.preventDefault()
    searchInput.value?.focus()
  }
}

onMounted(() => {
  now.value = new Date()
  window.addEventListener('keydown', handleShortcut)
  if (accessToken.value) {
    loadTasks()
    startReminderPolling()
  }
  clockTimer = setInterval(() => { now.value = new Date() }, 30000)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleShortcut)
  clearInterval(reminderTimer)
  clearInterval(clockTimer)
  clearTimeout(toastTimer)
})
</script>

<template>
  <main v-if="!accessToken" class="auth-shell">
    <div class="auth-brand">
      <span class="brand-mark"><span></span><span></span><span></span></span>
      <span>循序</span>
    </div>
    <section class="auth-card">
      <div class="auth-heading">
        <span class="auth-kicker">PERSONAL WORKSPACE</span>
        <h1>{{ isRegisterMode ? '创建你的空间' : '欢迎回来' }}</h1>
        <p>{{ isRegisterMode ? '用一个账号，收好每天要做的事。' : '登录后继续安排你的任务。' }}</p>
      </div>
      <div class="auth-switch" role="tablist" aria-label="登录或注册">
        <button type="button" :class="{ selected: !isRegisterMode }" @click="isRegisterMode = false; authError = ''">登录</button>
        <button type="button" :class="{ selected: isRegisterMode }" @click="isRegisterMode = true; authError = ''">注册</button>
      </div>
      <form class="auth-form" @submit.prevent="submitAuth">
        <label for="username">用户名</label>
        <input id="username" v-model.trim="username" autocomplete="username" minlength="3" maxlength="32" pattern="[A-Za-z0-9_.-]{3,32}" placeholder="输入用户名" required />
        <label for="password">密码</label>
        <input id="password" v-model="password" type="password" :autocomplete="isRegisterMode ? 'new-password' : 'current-password'" minlength="8" maxlength="72" placeholder="至少 8 位" required />
        <p v-if="authError" class="error-message" role="alert">{{ authError }}</p>
        <button class="primary-button full-width" type="submit" :disabled="loading">{{ loading ? '请稍候…' : isRegisterMode ? '创建账号' : '登录' }}</button>
      </form>
    </section>
    <p class="auth-caption">你的任务，只属于你。</p>
  </main>

  <main v-else class="workspace">
    <aside class="sidebar">
      <div class="brand-lockup">
        <span class="brand-mark"><span></span><span></span><span></span></span>
        <span>循序</span>
      </div>

      <button class="sidebar-add" type="button" @click="openTaskDialog()">
        <span class="plus-mark">＋</span><span>新建任务</span><kbd>N</kbd>
      </button>

      <div class="nav-label">工作区</div>
      <nav class="side-nav" aria-label="任务视图">
        <button :class="{ active: filter === 'inbox' }" type="button" @click="filter = 'inbox'">
          <span class="nav-symbol">◫</span><span>全部任务</span><span class="nav-count">{{ taskCount('inbox') }}</span>
        </button>
        <button :class="{ active: filter === 'today' }" type="button" @click="filter = 'today'">
          <span class="nav-symbol">◷</span><span>今天</span><span class="nav-count">{{ taskCount('today') }}</span>
        </button>
        <button :class="{ active: filter === 'upcoming' }" type="button" @click="filter = 'upcoming'">
          <span class="nav-symbol">▤</span><span>即将到期</span><span class="nav-count">{{ taskCount('upcoming') }}</span>
        </button>
        <button :class="{ active: filter === 'overdue' }" type="button" @click="filter = 'overdue'">
          <span class="nav-symbol overdue-symbol">!</span><span>已逾期</span><span class="nav-count" :class="{ 'count-alert': taskCount('overdue') }">{{ taskCount('overdue') }}</span>
        </button>
        <button :class="{ active: filter === 'completed' }" type="button" @click="filter = 'completed'">
          <span class="nav-symbol">✓</span><span>已完成</span><span class="nav-count">{{ taskCount('completed') }}</span>
        </button>
      </nav>

      <div class="sidebar-bottom">
        <button class="reminder-toggle" type="button" @click="enableNotifications">
          <span class="bell-icon" aria-hidden="true">♧</span>
          <span>{{ reminderPermission === 'granted' ? '桌面提醒已开启' : '开启桌面提醒' }}</span>
          <span class="toggle-dot" :class="{ enabled: reminderPermission === 'granted' }"></span>
        </button>
        <div class="account-row">
          <span class="avatar">{{ initials(signedInUsername) }}</span>
          <div class="account-name"><strong>{{ signedInUsername }}</strong><small>个人空间</small></div>
          <button class="logout-button" type="button" aria-label="退出登录" title="退出登录" @click="logout">↗</button>
        </div>
      </div>
    </aside>

    <section class="main-area">
      <header class="topbar">
        <div class="breadcrumb"><span>个人空间</span><span class="breadcrumb-divider">/</span><strong>{{ currentTitle }}</strong></div>
        <div class="topbar-date">{{ formatLongDate(now) }}</div>
      </header>

      <div class="page-content">
        <div class="welcome-row">
          <div>
            <p class="date-overline">{{ filter === 'today' ? '把注意力留给当下' : 'PERSONAL TASKS' }}</p>
            <h1>{{ currentTitle }}</h1>
          </div>
          <button class="primary-button desktop-add" type="button" @click="openTaskDialog()"><span>＋</span> 添加任务</button>
        </div>

        <section class="overview-grid" aria-label="任务概览">
          <article class="overview-card overview-primary">
            <div class="overview-label"><span class="overview-icon">◷</span>待完成</div>
            <strong>{{ openTasks.length }}</strong><span class="overview-caption">项任务</span>
          </article>
          <article class="overview-card">
            <div class="overview-label"><span class="overview-icon green-icon">✓</span>今日完成</div>
            <strong>{{ completedTodayCount }}</strong><span class="overview-caption">项任务</span>
          </article>
          <article class="overview-card" :class="{ 'overview-alert': overdueTasks.length }">
            <div class="overview-label"><span class="overview-icon orange-icon">!</span>需要关注</div>
            <strong>{{ overdueTasks.length }}</strong><span class="overview-caption">项已逾期</span>
          </article>
          <article class="progress-card">
            <div class="progress-copy"><span>今日进度</span><strong>{{ dailyProgress }}%</strong></div>
            <div class="progress-track"><span :style="{ width: dailyProgress + '%' }"></span></div>
            <small>{{ completedTodayCount }} / {{ dueTodayTasks.length + completedTodayCount }} 项完成</small>
          </article>
        </section>

        <section class="task-section">
          <div class="list-toolbar">
            <div>
              <h2>{{ currentTitle }} <span class="list-count">{{ visibleTasks.length }}</span></h2>
              <p>{{ filter === 'today' ? '今天的安排与进展' : filter === 'overdue' ? '尽快处理这些任务' : '按截止时间整理你的安排' }}</p>
            </div>
            <div class="toolbar-actions">
              <label class="search-box">
                <span class="search-icon">⌕</span>
                <input ref="searchInput" v-model="searchQuery" type="search" placeholder="搜索任务" aria-label="搜索任务" />
                <kbd>/</kbd>
              </label>
              <button class="mobile-add" type="button" aria-label="新建任务" @click="openTaskDialog()">＋</button>
            </div>
          </div>

          <p v-if="pageError" class="error-message page-error" role="alert">{{ pageError }}</p>
          <div v-if="visibleTasks.length" class="task-list">
            <article v-for="task in visibleTasks" :key="task.id" class="task-card" :class="{ completed: task.completed, overdue: isOverdue(task) }">
              <button class="task-check" :class="{ checked: task.completed }" type="button" :aria-label="task.completed ? '标记为未完成' : '标记为已完成'" @click="toggleTask(task)">
                <span v-if="task.completed">✓</span>
              </button>
              <div class="task-main">
                <div class="task-title-row">
                  <h3>{{ task.title }}</h3>
                  <span class="priority-badge" :class="'priority-' + (task.priority || 'MEDIUM').toLowerCase()">
                    <i></i>{{ task.priority === 'HIGH' ? '高优先级' : task.priority === 'LOW' ? '低优先级' : '普通' }}
                  </span>
                </div>
                <p v-if="task.description" class="task-description">{{ task.description }}</p>
                <div class="task-meta">
                  <span class="task-due" :class="{ 'due-alert': isOverdue(task), 'due-done': task.completed }"><span class="meta-symbol">◷</span>{{ dueLabel(task) }}</span>
                  <span v-if="task.startAt && task.dueAt" class="range-meta">{{ formatDateTime(task.startAt) }} — {{ formatDateTime(task.dueAt) }}</span>
                  <span v-if="task.reminderAt && !task.completed" class="reminder-meta" title="已设置提醒">♧ {{ formatDateTime(task.reminderAt) }}</span>
                </div>
              </div>
              <div class="task-actions">
                <button class="icon-button" type="button" aria-label="编辑任务" title="编辑" @click="openTaskDialog(task)">✎</button>
                <button class="icon-button delete-action" type="button" aria-label="删除任务" title="删除" @click="deleteTask(task)">×</button>
              </div>
            </article>
          </div>
          <div v-else class="empty-state">
            <div class="empty-orbit"><span>✓</span></div>
            <h3>{{ searchQuery ? '没有找到匹配的任务' : filter === 'today' ? '今天还没有安排' : filter === 'overdue' ? '没有逾期任务' : filter === 'completed' ? '完成的任务会出现在这里' : '一切都已安排妥当' }}</h3>
            <p>{{ searchQuery ? '试试换个关键词。' : filter === 'today' || filter === 'inbox' ? '添加一项任务，开始规划你的时间。' : '有新的任务时，它会出现在这里。' }}</p>
            <button v-if="!searchQuery && ['today', 'inbox'].includes(filter)" class="secondary-button" type="button" @click="openTaskDialog()">＋ 新建任务</button>
          </div>
        </section>
      </div>
    </section>

    <Transition name="toast">
      <div v-if="toast" class="toast-message" role="status"><span class="toast-check">✓</span>{{ toast }}</div>
    </Transition>

    <div v-if="taskDialogOpen" class="modal-backdrop" @click.self="closeTaskDialog" @keydown.esc="closeTaskDialog">
      <section class="task-dialog" role="dialog" aria-modal="true" aria-labelledby="task-dialog-title">
        <header class="dialog-header">
          <div><span class="dialog-kicker">{{ editingTaskId ? 'TASK DETAILS' : 'NEW TASK' }}</span><h2 id="task-dialog-title">{{ editingTaskId ? '编辑任务' : '新建任务' }}</h2></div>
          <button class="dialog-close" type="button" aria-label="关闭" @click="closeTaskDialog">×</button>
        </header>
        <form class="task-form" @submit.prevent="saveTask">
          <label for="task-title">任务名称</label>
          <input id="task-title" v-model="taskForm.title" maxlength="255" placeholder="例如：完成周报初稿" autofocus required />
          <label for="task-description">备注 <span class="optional-label">选填</span></label>
          <textarea id="task-description" v-model="taskForm.description" maxlength="1000" rows="3" placeholder="补充一点细节，帮助自己快速进入状态"></textarea>

          <div class="form-grid">
            <div class="form-field"><label for="task-start">开始时间 <span class="optional-label">选填</span></label><input id="task-start" v-model="taskForm.startAt" type="datetime-local" /></div>
            <div class="form-field"><label for="task-due">截止时间 <span class="optional-label">选填</span></label><input id="task-due" v-model="taskForm.dueAt" type="datetime-local" /></div>
          </div>

          <div class="form-field">
            <label for="task-reminder">提醒</label>
            <select id="task-reminder" :value="taskForm.reminderMode" @change="chooseReminder($event.target.value)">
              <option value="none">不提醒</option><option value="0">截止时提醒</option><option value="10">提前 10 分钟</option>
              <option value="60">提前 1 小时</option><option value="1440">提前 1 天</option><option value="custom">自定义时间</option>
            </select>
            <input v-if="taskForm.reminderMode === 'custom'" v-model="taskForm.customReminderAt" class="custom-reminder-input" type="datetime-local" aria-label="自定义提醒时间" />
            <small v-if="!taskForm.dueAt" class="field-hint">先设置截止时间，再选择提醒。</small>
          </div>

          <fieldset class="priority-field">
            <legend>优先级</legend>
            <div class="priority-select">
              <button type="button" :class="{ chosen: taskForm.priority === 'LOW' }" @click="taskForm.priority = 'LOW'"><i class="priority-dot low-dot"></i>低</button>
              <button type="button" :class="{ chosen: taskForm.priority === 'MEDIUM' }" @click="taskForm.priority = 'MEDIUM'"><i class="priority-dot medium-dot"></i>普通</button>
              <button type="button" :class="{ chosen: taskForm.priority === 'HIGH' }" @click="taskForm.priority = 'HIGH'"><i class="priority-dot high-dot"></i>高</button>
            </div>
          </fieldset>

          <p v-if="formError" class="error-message" role="alert">{{ formError }}</p>
          <footer class="dialog-actions">
            <button class="secondary-button" type="button" @click="closeTaskDialog">取消</button>
            <button class="primary-button" type="submit" :disabled="savingTask">{{ savingTask ? '保存中…' : editingTaskId ? '保存修改' : '创建任务' }}</button>
          </footer>
        </form>
      </section>
    </div>
  </main>
</template>
