<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'

const username = ref('')
const password = ref('')
const isRegisterMode = ref(false)
const accessToken = ref(sessionStorage.getItem('task-token') || '')
const signedInUsername = ref(sessionStorage.getItem('task-username') || '')
const tasks = ref([])
const templates = ref([])
const filter = ref('inbox')
const searchQuery = ref('')
const quickCapture = ref('')
const dailyCapacityMinutes = ref(240)
const pushEnabled = ref(false)
const serviceWorkerRegistration = ref(null)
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
  plannedDate: '',
  estimatedMinutes: 30,
  focusRank: '',
  recurrenceRule: '',
  templateId: '',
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
const dueTodayTasks = computed(() => tasks.value.filter((task) => !task.completed && !task.skipped && isTaskForToday(task)))
const overdueTasks = computed(() => tasks.value.filter((task) => !task.completed && task.dueAt && new Date(task.dueAt) < now.value))
const completedTodayCount = computed(() => tasks.value.filter((task) => task.completed && task.completedAt && dateKey(task.completedAt) === todayKey.value).length)
const plannedMinutesToday = computed(() => tasks.value
  .filter((task) => !task.completed && !task.skipped && isTaskForToday(task))
  .reduce((sum, task) => sum + (Number(task.estimatedMinutes) || 30), 0))
const capacityProgress = computed(() => dailyCapacityMinutes.value
  ? Math.min(100, Math.round((plannedMinutesToday.value / dailyCapacityMinutes.value) * 100))
  : 0)
const weekStartKey = computed(() => {
  const monday = new Date(now.value)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7))
  return dateKey(monday)
})
const weekCreatedCount = computed(() => tasks.value.filter((task) => task.createdAt && dateKey(task.createdAt) >= weekStartKey.value).length)
const weekCompletedCount = computed(() => tasks.value.filter((task) => task.completed && !task.skipped && task.completedAt && dateKey(task.completedAt) >= weekStartKey.value).length)
const carryoverTasks = computed(() => tasks.value.filter((task) => !task.completed && !task.skipped
  && ((task.plannedDate && task.plannedDate < weekStartKey.value) || isOverdue(task))))
const dailyProgress = computed(() => {
  const total = dueTodayTasks.value.length + completedTodayCount.value
  return total ? Math.round((completedTodayCount.value / total) * 100) : 0
})
const currentTitle = computed(() => ({
  inbox: '全部任务',
  today: '我的今天',
  upcoming: '即将到期',
  overdue: '已逾期',
  completed: '已完成',
  review: '每周回顾',
}[filter.value]))
const visibleTasks = computed(() => {
  const query = searchQuery.value.trim().toLocaleLowerCase()
  const result = tasks.value.filter((task) => {
    if (filter.value === 'inbox' && task.completed) return false
    if (filter.value === 'today' && (!isTaskForToday(task) || task.completed)) return false
    if (filter.value === 'upcoming' && ((!task.dueAt || new Date(task.dueAt) <= endOfToday(now.value))
      && (!task.plannedDate || task.plannedDate <= todayKey.value) || task.completed)) return false
    if (filter.value === 'overdue' && (!task.dueAt || new Date(task.dueAt) >= now.value || task.completed)) return false
    if (filter.value === 'completed' && !task.completed) return false
    if (filter.value === 'review') return false
    if (query && !(task.title + ' ' + (task.description || '')).toLocaleLowerCase().includes(query)) return false
    return true
  })
  return result.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1
    if (filter.value === 'today' && a.focusRank !== b.focusRank) {
      if (a.focusRank == null) return 1
      if (b.focusRank == null) return -1
      return a.focusRank - b.focusRank
    }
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
  return (task.plannedDate === todayKey.value)
    || [task.startAt, task.dueAt].some((value) => value && dateKey(value) === todayKey.value)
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
  if (task.skipped) return '本次已跳过'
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

function recurrenceLabel(rule) {
  return ({ DAILY: '每天', WEEKDAYS: '每个工作日', WEEKLY: '每周', BIWEEKLY: '每两周', MONTHLY: '每月', YEARLY: '每年' })[rule] || ''
}

function formatDuration(minutes) {
  const value = Number(minutes) || 30
  return value >= 60 ? (value % 60 ? Math.floor(value / 60) + '小时' + value % 60 + '分' : value / 60 + '小时') : value + '分钟'
}

function dateLabel(value) {
  if (!value) return ''
  const date = new Date(value + 'T00:00:00')
  return new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }).format(date)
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
    await loadAuxiliaryData()
    await restorePushState()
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

async function loadAuxiliaryData() {
  const [templateResult, preferenceResult] = await Promise.allSettled([
    apiRequest('/api/templates'),
    apiRequest('/api/preferences'),
  ])
  if (templateResult.status === 'fulfilled') templates.value = templateResult.value
  if (preferenceResult.status === 'fulfilled') dailyCapacityMinutes.value = preferenceResult.value.dailyCapacityMinutes || 240
}

async function restorePushState() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return
  try {
    serviceWorkerRegistration.value = await navigator.serviceWorker.register('/sw.js')
    const vapid = await apiRequest('/api/push/vapid-public-key')
    if (!vapid.enabled || !vapid.publicKey) return
    if (reminderPermission.value !== 'granted') return
    const subscription = await serviceWorkerRegistration.value.pushManager.getSubscription()
    if (!subscription) return
    await apiRequest('/api/push/subscriptions', { method: 'POST', body: JSON.stringify(subscription.toJSON()) })
    pushEnabled.value = true
  } catch (error) {
    pushEnabled.value = false
    if (error.message !== '登录已过期，请重新登录') pageError.value = '后台提醒暂不可用，应用打开时仍会检查提醒。'
  }
}

function resetTaskForm() {
  taskForm.title = ''
  taskForm.description = ''
  taskForm.priority = 'MEDIUM'
  taskForm.startAt = ''
  taskForm.dueAt = ''
  taskForm.plannedDate = filter.value === 'today' ? todayKey.value : ''
  taskForm.estimatedMinutes = 30
  taskForm.focusRank = ''
  taskForm.recurrenceRule = ''
  taskForm.templateId = ''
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
    taskForm.plannedDate = task.plannedDate || ''
    taskForm.estimatedMinutes = task.estimatedMinutes || 30
    taskForm.focusRank = task.focusRank == null ? '' : String(task.focusRank)
    taskForm.recurrenceRule = task.recurrenceRule || ''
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

function changeFocusRank(value) {
  taskForm.focusRank = value
  if (value && !taskForm.plannedDate) taskForm.plannedDate = todayKey.value
}

function applyTemplate() {
  const template = templates.value.find((item) => item.id === Number(taskForm.templateId))
  if (!template) return
  taskForm.title = template.title
  taskForm.description = template.description || ''
  taskForm.priority = template.priority || 'MEDIUM'
  taskForm.estimatedMinutes = template.estimatedMinutes || 30
  taskForm.recurrenceRule = template.recurrenceRule || ''
}

async function saveCurrentAsTemplate() {
  const name = window.prompt('给这个模板起个名字', taskForm.title.trim() || '常用任务')
  if (!name?.trim()) return
  try {
    const template = await apiRequest('/api/templates', {
      method: 'POST',
      body: JSON.stringify({
        name: name.trim(), title: taskForm.title.trim(), description: taskForm.description.trim(),
        priority: taskForm.priority, estimatedMinutes: Number(taskForm.estimatedMinutes) || 30,
        recurrenceRule: taskForm.recurrenceRule || null,
      }),
    })
    templates.value = [...templates.value, template]
    taskForm.templateId = String(template.id)
    showToast('已保存为模板')
  } catch (error) {
    formError.value = error.message
  }
}

async function deleteTemplate() {
  const template = templates.value.find((item) => item.id === Number(taskForm.templateId))
  if (!template || !window.confirm('删除模板「' + template.name + '」？')) return
  try {
    await apiRequest('/api/templates/' + template.id, { method: 'DELETE' })
    templates.value = templates.value.filter((item) => item.id !== template.id)
    taskForm.templateId = ''
    showToast('模板已删除')
  } catch (error) {
    formError.value = error.message
  }
}

function parseQuickCapture(source) {
  let title = source.trim()
  const result = { plannedDate: null, dueAt: null, reminderAt: null, estimatedMinutes: 30, recurrenceRule: null, priority: 'MEDIUM' }
  const base = new Date(now.value)
  base.setHours(0, 0, 0, 0)
  const remove = (pattern) => {
    const match = title.match(pattern)
    if (match) title = title.replace(match[0], ' ').trim()
    return match
  }

  const recurrencePatterns = [
    [/每个工作日|工作日重复/, 'WEEKDAYS'], [/每两周/, 'BIWEEKLY'], [/每天|每日/, 'DAILY'],
    [/每周/, 'WEEKLY'], [/每月/, 'MONTHLY'], [/每年/, 'YEARLY'],
  ]
  for (const [pattern, rule] of recurrencePatterns) {
    if (remove(pattern)) { result.recurrenceRule = rule; break }
  }

  const weekdayIndex = { 一: 0, 二: 1, 三: 2, 四: 3, 五: 4, 六: 5, 日: 6, 天: 6 }
  const nextWeekday = remove(/下周([一二三四五六日天])/)
  if (nextWeekday) {
    const monday = new Date(base)
    monday.setDate(monday.getDate() + 7 - ((monday.getDay() + 6) % 7))
    monday.setDate(monday.getDate() + weekdayIndex[nextWeekday[1]])
    base.setTime(monday.getTime())
    result.plannedDate = dateKey(base)
  } else {
    const weekday = remove(/周([一二三四五六日天])/)
    if (weekday) {
      const delta = (weekdayIndex[weekday[1]] - ((base.getDay() + 6) % 7) + 7) % 7 || 7
      base.setDate(base.getDate() + delta)
      result.plannedDate = dateKey(base)
    } else {
      const monthDay = remove(/(\d{1,2})月(\d{1,2})日/)
      if (monthDay) {
        const year = now.value.getFullYear()
        base.setFullYear(year, Number(monthDay[1]) - 1, Number(monthDay[2]))
        if (dateKey(base) < todayKey.value) base.setFullYear(year + 1)
        result.plannedDate = dateKey(base)
      } else if (remove(/后天/)) {
        base.setDate(base.getDate() + 2)
        result.plannedDate = dateKey(base)
      } else if (remove(/明天/)) {
        base.setDate(base.getDate() + 1)
        result.plannedDate = dateKey(base)
      } else if (remove(/今天|今日/)) {
        result.plannedDate = dateKey(base)
      }
    }
  }

  const duration = remove(/(\d+)\s*小时(?:\s*(\d+)\s*分钟?)?|((\d+)\s*(分钟|分|钟头))/)
  if (duration) {
    const minutes = duration[1]
      ? Number(duration[1]) * 60 + Number(duration[2] || 0)
      : Number(duration[4]) * (duration[5] === '钟头' ? 60 : 1)
    result.estimatedMinutes = Math.min(1440, Math.max(5, minutes))
  }
  if (remove(/高优先级|优先级高/)) result.priority = 'HIGH'
  else if (remove(/低优先级|优先级低/)) result.priority = 'LOW'
  const reminderPhrase = remove(/提醒我|提醒一下|提醒/)
  const wantsReminder = Boolean(reminderPhrase)

  let hour = null
  let minute = 0
  const clock = remove(/(上午|早上|中午|下午|晚上)?\s*(\d{1,2})(?:点|时)(半|\d{1,2}分?)?/) 
  if (clock) {
    hour = Number(clock[2])
    minute = clock[3] === '半' ? 30 : Number((clock[3] || '').replace('分', '') || 0)
    if (['下午', '晚上'].includes(clock[1]) && hour < 12) hour += 12
    if (clock[1] === '中午' && hour < 11) hour += 12
    if (['上午', '早上'].includes(clock[1]) && hour === 12) hour = 0
  } else {
    const colonClock = remove(/(\d{1,2}):(\d{2})/)
    if (colonClock) { hour = Number(colonClock[1]); minute = Number(colonClock[2]) }
  }
  if (hour !== null) {
    if (!result.plannedDate) result.plannedDate = todayKey.value
    const scheduled = new Date(result.plannedDate + 'T00:00:00')
    scheduled.setHours(hour, minute, 0, 0)
    result.dueAt = localDateTime(scheduled)
    if (wantsReminder) {
      scheduled.setMinutes(scheduled.getMinutes() - 10)
      result.reminderAt = localDateTime(scheduled)
    }
  }
  result.reminderRequested = wantsReminder
  if (result.recurrenceRule && !result.plannedDate) result.plannedDate = todayKey.value
  result.title = title.replace(/[，,。\s]+$/g, '').trim()
  return result
}

async function addQuickTask() {
  const parsed = parseQuickCapture(quickCapture.value)
  if (!parsed.title) { showToast('先写下要做的事情'); return }
  const reminderRequested = parsed.reminderRequested
  const taskDraft = { ...parsed }
  delete taskDraft.reminderRequested
  try {
    const task = await apiRequest('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({ ...taskDraft, description: '', startAt: null, focusRank: null }),
    })
    tasks.value = [task, ...tasks.value]
    quickCapture.value = ''
    showToast(reminderRequested && !task.reminderAt
      ? '已收集；要触发提醒，请补充具体时间，例如“明天下午3点”'
      : '已快速收集任务')
    if (!pushEnabled.value) pollReminders()
  } catch (error) {
    pageError.value = error.message
  }
}

async function saveDailyCapacity() {
  const capacity = Number(dailyCapacityMinutes.value)
  if (!Number.isFinite(capacity) || capacity < 30 || capacity > 1440) {
    showToast('每日容量请填写 30 到 1440 分钟')
    dailyCapacityMinutes.value = 240
    return
  }
  try {
    const result = await apiRequest('/api/preferences', {
      method: 'PUT', body: JSON.stringify({ dailyCapacityMinutes: capacity }),
    })
    dailyCapacityMinutes.value = result.dailyCapacityMinutes
    showToast('每日容量已更新')
  } catch (error) {
    pageError.value = error.message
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
  if (taskForm.recurrenceRule && !taskForm.plannedDate && !taskForm.dueAt && !taskForm.startAt) {
    formError.value = '重复任务需要设置计划日期或时间。'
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
    plannedDate: taskForm.plannedDate || null,
    estimatedMinutes: Number(taskForm.estimatedMinutes) || 30,
    focusRank: taskForm.focusRank ? Number(taskForm.focusRank) : null,
    recurrenceRule: taskForm.recurrenceRule || null,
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
    if (!pushEnabled.value) pollReminders()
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
    if (completed && task.recurrenceRule) await loadTasks()
  } catch (error) {
    pageError.value = error.message
  }
}

async function skipTask(task) {
  if (!task.recurrenceRule) return
  try {
    await apiRequest('/api/tasks/' + task.id + '/skip', { method: 'POST' })
    await loadTasks()
    showToast('已跳过本次，下一次已安排')
  } catch (error) {
    pageError.value = error.message
  }
}

function shiftDateTime(value, days) {
  if (!value) return null
  const date = new Date(value)
  date.setDate(date.getDate() + days)
  return localDateTime(date)
}

function taskUpdateBody(task, overrides = {}) {
  return {
    title: task.title,
    description: task.description || '',
    priority: task.priority || 'MEDIUM',
    startAt: task.startAt || null,
    dueAt: task.dueAt || null,
    reminderAt: task.reminderAt || null,
    plannedDate: task.plannedDate || null,
    estimatedMinutes: task.estimatedMinutes || 30,
    focusRank: task.focusRank == null ? null : task.focusRank,
    recurrenceRule: task.recurrenceRule || null,
    ...overrides,
  }
}

async function rescheduleTask(task, targetDate) {
  const currentDate = task.plannedDate || (task.dueAt && dateKey(task.dueAt)) || (task.startAt && dateKey(task.startAt))
  const dayDelta = currentDate ? Math.round((new Date(targetDate + 'T00:00:00') - new Date(currentDate + 'T00:00:00')) / 86400000) : 0
  try {
    const updated = await apiRequest('/api/tasks/' + task.id, {
      method: 'PUT',
      body: JSON.stringify(taskUpdateBody(task, {
        plannedDate: targetDate,
        startAt: shiftDateTime(task.startAt, dayDelta),
        dueAt: shiftDateTime(task.dueAt, dayDelta),
        reminderAt: shiftDateTime(task.reminderAt, dayDelta),
        focusRank: null,
      })),
    })
    tasks.value = tasks.value.map((item) => item.id === task.id ? updated : item)
    showToast('已调整到 ' + dateLabel(targetDate))
  } catch (error) {
    pageError.value = error.message
  }
}

function moveCarryoverToToday(task) {
  rescheduleTask(task, todayKey.value)
}

function moveCarryoverToNextWeek(task) {
  const nextMonday = new Date(weekStartKey.value + 'T00:00:00')
  nextMonday.setDate(nextMonday.getDate() + 7)
  rescheduleTask(task, dateKey(nextMonday))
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
  const permission = Notification.permission === 'granted'
    ? 'granted'
    : await Notification.requestPermission()
  reminderPermission.value = permission
  if (permission !== 'granted') {
    showToast('未获得通知权限，应用内提醒仍可使用')
    return
  }
  try {
    serviceWorkerRegistration.value = serviceWorkerRegistration.value || await navigator.serviceWorker.register('/sw.js')
    const vapid = await apiRequest('/api/push/vapid-public-key')
    if (!vapid.enabled || !vapid.publicKey) {
      pushEnabled.value = false
      startReminderPolling()
      showToast('通知权限已开启；后台推送尚未配置，应用打开时可收到提醒')
      return
    }
    let subscription = await serviceWorkerRegistration.value.pushManager.getSubscription()
    if (!subscription) {
      subscription = await serviceWorkerRegistration.value.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapid.publicKey),
      })
    }
    await apiRequest('/api/push/subscriptions', {
      method: 'POST', body: JSON.stringify(subscription.toJSON()),
    })
    pushEnabled.value = true
    clearInterval(reminderTimer)
    showToast('后台提醒已开启，关闭页面后仍可接收')
  } catch (error) {
    pushEnabled.value = false
    startReminderPolling()
    showToast(error.message || '后台推送设置失败，应用打开时仍可提醒')
  }
}

async function disableNotifications() {
  try {
    const subscription = await serviceWorkerRegistration.value?.pushManager.getSubscription()
    if (subscription) {
      await apiRequest('/api/push/subscriptions', {
        method: 'DELETE', body: JSON.stringify({ endpoint: subscription.endpoint }),
      })
      await subscription.unsubscribe()
    }
    pushEnabled.value = false
    startReminderPolling()
    showToast('后台提醒已关闭，应用打开时仍会检查提醒')
  } catch (error) {
    pageError.value = error.message
  }
}

function urlBase64ToUint8Array(value) {
  const padding = '='.repeat((4 - value.length % 4) % 4)
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = window.atob(base64)
  return Uint8Array.from(raw, (character) => character.charCodeAt(0))
}

async function pollReminders() {
  if (!accessToken.value || pushEnabled.value) return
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
  if (pushEnabled.value) return
  reminderPermission.value = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  pollReminders()
  reminderTimer = setInterval(pollReminders, 30000)
}

function logout() {
  clearInterval(reminderTimer)
  if (pushEnabled.value && accessToken.value && serviceWorkerRegistration.value) {
    const token = accessToken.value
    serviceWorkerRegistration.value.pushManager.getSubscription().then((subscription) => {
      if (!subscription) return
      fetch('/api/push/subscriptions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      }).catch(() => {})
    }).catch(() => {})
  }
  pushEnabled.value = false
  accessToken.value = ''
  signedInUsername.value = ''
  tasks.value = []
  templates.value = []
  pageError.value = ''
  authError.value = ''
  sessionStorage.removeItem('task-token')
  sessionStorage.removeItem('task-username')
}

function initials(value) {
  return (value || '我').slice(0, 1).toLocaleUpperCase()
}

function isOverdue(task) {
  return !task.completed && !task.skipped && task.dueAt && new Date(task.dueAt) < now.value
}

function taskCount(name) {
  if (name === 'inbox') return openTasks.value.length
  if (name === 'today') return dueTodayTasks.value.length
  if (name === 'upcoming') return tasks.value.filter((task) => !task.completed
    && ((task.dueAt && new Date(task.dueAt) > endOfToday(now.value)) || (task.plannedDate && task.plannedDate > todayKey.value))).length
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

onMounted(async () => {
  now.value = new Date()
  window.addEventListener('keydown', handleShortcut)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').then((registration) => {
      serviceWorkerRegistration.value = registration
    }).catch(() => {})
  }
  if (accessToken.value) {
    await loadTasks()
    await loadAuxiliaryData()
    await restorePushState()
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
          <span class="nav-symbol">◷</span><span>我的今天</span><span class="nav-count">{{ taskCount('today') }}</span>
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
        <button :class="{ active: filter === 'review' }" type="button" @click="filter = 'review'">
          <span class="nav-symbol">▥</span><span>每周回顾</span>
        </button>
      </nav>

      <div class="sidebar-bottom">
        <button class="reminder-toggle" type="button" @click="pushEnabled ? disableNotifications() : enableNotifications()">
          <span class="bell-icon" aria-hidden="true">♧</span>
          <span>{{ pushEnabled ? '关闭后台提醒' : reminderPermission === 'granted' ? '开启后台提醒' : '开启桌面提醒' }}</span>
          <span class="toggle-dot" :class="{ enabled: pushEnabled || reminderPermission === 'granted' }"></span>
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
            <div class="capacity-row">
              <span>今日计划 {{ formatDuration(plannedMinutesToday) }}</span>
              <label>容量 <input v-model.number="dailyCapacityMinutes" type="number" min="30" max="1440" step="30" aria-label="每日可用分钟数" /> 分钟</label>
              <button type="button" @click="saveDailyCapacity">保存</button>
            </div>
            <div class="progress-track capacity-track"><span :class="{ 'capacity-over': plannedMinutesToday > dailyCapacityMinutes }" :style="{ width: capacityProgress + '%' }"></span></div>
          </article>
        </section>

        <form class="quick-capture" @submit.prevent="addQuickTask">
          <span class="quick-capture-mark">＋</span>
          <input v-model="quickCapture" maxlength="500" aria-label="快速收集任务" placeholder="快速收集一件事，例如：明天下午3点交周报 30分钟 提醒我" />
          <button class="primary-button" type="submit">收集</button>
          <small>支持今天、明天、周五、下周一、15:30、30分钟、每周、提醒我</small>
        </form>

        <section v-if="filter === 'review'" class="review-section">
          <div class="review-heading">
            <div><p class="date-overline">WEEKLY RESET</p><h2>这一周，稳步向前</h2><p>从本周做过的事开始，给未完成的安排一个新的位置。</p></div>
            <span class="review-week">本周自 {{ dateLabel(weekStartKey) }}</span>
          </div>
          <div class="review-stats">
            <article><span>本周完成</span><strong>{{ weekCompletedCount }}</strong><small>项任务</small></article>
            <article><span>本周新增</span><strong>{{ weekCreatedCount }}</strong><small>项任务</small></article>
            <article :class="{ 'review-alert': carryoverTasks.length }"><span>待重新安排</span><strong>{{ carryoverTasks.length }}</strong><small>项未完成</small></article>
          </div>
          <div class="review-carryover">
            <header><h3>需要重新安排 <span>{{ carryoverTasks.length }}</span></h3><p>逾期或原计划早于本周一的未完成任务</p></header>
            <div v-if="carryoverTasks.length" class="review-list">
              <article v-for="task in carryoverTasks" :key="task.id" class="review-task">
                <div><strong>{{ task.title }}</strong><small>{{ task.plannedDate ? '原计划 ' + dateLabel(task.plannedDate) : dueLabel(task) }}</small></div>
                <div class="review-actions">
                  <button type="button" @click="moveCarryoverToToday(task)">安排到今天</button>
                  <button type="button" @click="moveCarryoverToNextWeek(task)">下周再做</button>
                </div>
              </article>
            </div>
            <div v-else class="review-empty">暂时没有积压任务，继续保持轻装上阵。</div>
          </div>
        </section>

        <section v-else class="task-section">
          <div class="list-toolbar">
            <div>
              <h2>{{ currentTitle }} <span class="list-count">{{ visibleTasks.length }}</span></h2>
            <p>{{ filter === 'today' ? '先看今日重点，再按可用时间推进' : filter === 'overdue' ? '尽快处理这些任务' : '按计划日期和截止时间整理你的安排' }}</p>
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
            <article v-for="task in visibleTasks" :key="task.id" class="task-card" :class="{ completed: task.completed, skipped: task.skipped, overdue: isOverdue(task) }">
              <button class="task-check" :class="{ checked: task.completed }" type="button" :aria-label="task.completed ? '标记为未完成' : '标记为已完成'" @click="toggleTask(task)">
                <span v-if="task.completed">✓</span>
              </button>
              <div class="task-main">
                <div class="task-title-row">
                  <h3>{{ task.title }}</h3>
                  <span v-if="task.focusRank" class="focus-badge">重点 {{ task.focusRank }}</span>
                  <span class="priority-badge" :class="'priority-' + (task.priority || 'MEDIUM').toLowerCase()">
                    <i></i>{{ task.priority === 'HIGH' ? '高优先级' : task.priority === 'LOW' ? '低优先级' : '普通' }}
                  </span>
                </div>
                <p v-if="task.description" class="task-description">{{ task.description }}</p>
                <div class="task-meta">
                  <span class="task-due" :class="{ 'due-alert': isOverdue(task), 'due-done': task.completed }"><span class="meta-symbol">◷</span>{{ dueLabel(task) }}</span>
                  <span v-if="task.plannedDate" class="plan-meta">计划 {{ dateLabel(task.plannedDate) }}</span>
                  <span class="estimate-meta">约 {{ formatDuration(task.estimatedMinutes) }}</span>
                  <span v-if="task.recurrenceRule" class="repeat-meta">↻ {{ recurrenceLabel(task.recurrenceRule) }}</span>
                  <span v-if="task.startAt && task.dueAt" class="range-meta">{{ formatDateTime(task.startAt) }} — {{ formatDateTime(task.dueAt) }}</span>
                  <span v-if="task.reminderAt && !task.completed" class="reminder-meta" title="已设置提醒">♧ {{ formatDateTime(task.reminderAt) }}</span>
                </div>
              </div>
              <div class="task-actions">
                <button v-if="task.recurrenceRule && !task.completed" class="icon-button skip-action" type="button" aria-label="跳过本次" title="跳过本次并安排下一次" @click="skipTask(task)">↷</button>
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
          <div v-if="templates.length" class="form-field">
            <label for="task-template">从模板开始 <span class="optional-label">选填</span></label>
            <div class="template-picker">
              <select id="task-template" v-model="taskForm.templateId" @change="applyTemplate">
                <option value="">不使用模板</option>
                <option v-for="template in templates" :key="template.id" :value="String(template.id)">{{ template.name }}</option>
              </select>
              <button v-if="taskForm.templateId" class="text-button" type="button" @click="deleteTemplate">删除模板</button>
            </div>
          </div>
          <label for="task-title">任务名称</label>
          <input id="task-title" v-model="taskForm.title" maxlength="255" placeholder="例如：完成周报初稿" autofocus required />
          <label for="task-description">备注 <span class="optional-label">选填</span></label>
          <textarea id="task-description" v-model="taskForm.description" maxlength="1000" rows="3" placeholder="补充一点细节，帮助自己快速进入状态"></textarea>

          <div class="form-grid">
            <div class="form-field"><label for="task-start">开始时间 <span class="optional-label">选填</span></label><input id="task-start" v-model="taskForm.startAt" type="datetime-local" /></div>
            <div class="form-field"><label for="task-due">截止时间 <span class="optional-label">选填</span></label><input id="task-due" v-model="taskForm.dueAt" type="datetime-local" /></div>
          </div>

          <div class="form-grid">
            <div class="form-field"><label for="task-plan-date">计划日期 <span class="optional-label">加入我的今天或以后计划</span></label><input id="task-plan-date" v-model="taskForm.plannedDate" type="date" /></div>
            <div class="form-field"><label for="task-estimate">预计时长</label><div class="input-suffix"><input id="task-estimate" v-model.number="taskForm.estimatedMinutes" type="number" min="5" max="1440" step="5" /><span>分钟</span></div></div>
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

          <div class="form-grid">
            <div class="form-field">
              <label for="task-focus">当日重点</label>
              <select id="task-focus" :value="taskForm.focusRank" @change="changeFocusRank($event.target.value)">
                <option value="">普通安排</option><option value="1">重点 1</option><option value="2">重点 2</option><option value="3">重点 3</option>
              </select>
              <small class="field-hint">同一计划日期最多保留三个不同顺序；已有顺序会被替换，没有日期时自动安排到今天。</small>
            </div>
            <div class="form-field">
              <label for="task-repeat">重复</label>
              <select id="task-repeat" v-model="taskForm.recurrenceRule">
                <option value="">不重复</option><option value="DAILY">每天</option><option value="WEEKDAYS">每个工作日</option>
                <option value="WEEKLY">每周</option><option value="BIWEEKLY">每两周</option><option value="MONTHLY">每月</option><option value="YEARLY">每年</option>
              </select>
              <small class="field-hint">完成本次后会自动生成下一次；也可跳过本次。</small>
            </div>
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
            <button class="secondary-button template-save" type="button" :disabled="!taskForm.title.trim()" @click="saveCurrentAsTemplate">保存为模板</button>
            <button class="secondary-button" type="button" @click="closeTaskDialog">取消</button>
            <button class="primary-button" type="submit" :disabled="savingTask">{{ savingTask ? '保存中…' : editingTaskId ? '保存修改' : '创建任务' }}</button>
          </footer>
        </form>
      </section>
    </div>
  </main>
</template>
