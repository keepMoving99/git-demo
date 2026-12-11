<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { createApiRequest } from './api/request.js'
import { createTaskApi } from './api/tasks.js'
import QuickCapture from './components/QuickCapture.vue'
import LegacyScheduleRepair from './components/LegacyScheduleRepair.vue'
import TaskCard from './components/TaskCard.vue'
import TaskActionConfirmationDialog from './components/TaskActionConfirmationDialog.vue'
import TaskEditorDialog from './components/TaskEditorDialog.vue'
import WorkspaceHero from './components/WorkspaceHero.vue'
import { useReminderNotifications } from './composables/useReminderNotifications.js'
import { parseQuickCapture } from './utils/quickCaptureParser.js'
import {
  dateKey,
  dateLabel,
  endOfToday,
  formatDuration,
  formatDateTime,
  formatLongDate,
  formatTaskDue,
  inputDateTime,
  isTaskForToday as isTaskForDate,
  isTaskOverdue,
  localDateTime,
} from './utils/taskDisplay.js'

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
const authError = ref('')
const pageError = ref('')
const formError = ref('')
const toast = ref('')
const loading = ref(false)
const savingTask = ref(false)
const savingQuickTask = ref(false)
const repairingLegacyTasks = ref(false)
const taskDialogOpen = ref(false)
const taskAwaitingCompletion = ref(null)
const taskAwaitingDeletion = ref(null)
const editingTaskId = ref(null)
const searchInput = ref(null)
const apiRequest = createApiRequest({
  getAccessToken: () => accessToken.value,
  onUnauthorized: logout,
})
const taskApi = createTaskApi(apiRequest)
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

let clockTimer
let toastTimer
const now = ref(new Date())
const todayKey = computed(() => dateKey(now.value))
const legacyScheduleCandidates = computed(() => tasks.value
  .filter((task) => !task.completed && !task.skipped && !task.startAt && !task.dueAt && !task.reminderAt)
  .map((task) => {
    const reference = task.plannedDate ? new Date(task.plannedDate + 'T00:00:00') : now.value
    const parsed = parseQuickCapture(task.title, reference)
    if (!parsed.startAt || !parsed.reminderAt || !parsed.title || parsed.title === task.title) return null
    return {
      id: task.id,
      source: task,
      title: parsed.title,
      startAt: parsed.startAt,
      displayTime: formatDateTime(parsed.startAt),
      reminderAt: parsed.reminderAt,
      plannedDate: task.plannedDate || parsed.plannedDate,
      recurrenceRule: task.recurrenceRule || parsed.recurrenceRule,
    }
  })
  .filter(Boolean))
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
    if (filter.value === 'upcoming' && (!(
      (task.dueAt && new Date(task.dueAt) > endOfToday(now.value))
      || (task.startAt && new Date(task.startAt) > endOfToday(now.value))
      || (task.plannedDate && task.plannedDate > todayKey.value)
    ) || task.completed)) return false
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
    const aScheduledAt = a.dueAt || a.startAt
    const bScheduledAt = b.dueAt || b.startAt
    if (!aScheduledAt && !bScheduledAt) return b.id - a.id
    if (!aScheduledAt) return 1
    if (!bScheduledAt) return -1
    return new Date(aScheduledAt) - new Date(bScheduledAt)
  })
})

function isTaskForToday(task) {
  return isTaskForDate(task, todayKey.value)
}

function dueLabel(task) {
  return formatTaskDue(task, now.value)
}

function showToast(message) {
  toast.value = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toast.value = '' }, 3600)
}

const {
  pushEnabled,
  backgroundPushAvailable,
  serviceWorkerRegistration,
  reminderPermission,
  restorePushState,
  enableNotifications,
  disableNotifications,
  startReminderPolling,
  stopReminderPolling,
  pollReminders,
} = useReminderNotifications({
  request: apiRequest,
  taskApi,
  getAccessToken: () => accessToken.value,
  showToast,
})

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
    tasks.value = await taskApi.listTasks()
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
      const reminderBoundary = task.dueAt || task.startAt
      const minutes = reminderBoundary ? Math.round((new Date(reminderBoundary) - new Date(task.reminderAt)) / 60000) : NaN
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
  const scheduledAt = taskForm.dueAt || taskForm.startAt
  if (!scheduledAt || taskForm.reminderMode === 'none') return null
  if (taskForm.reminderMode === 'custom') return taskForm.customReminderAt || null
  const due = new Date(scheduledAt)
  due.setMinutes(due.getMinutes() - Number(taskForm.reminderMode))
  return localDateTime(due)
}

function chooseReminder(value) {
  taskForm.reminderMode = value
  const scheduledAt = taskForm.dueAt || taskForm.startAt
  if (value === 'custom' && scheduledAt && !taskForm.customReminderAt) {
    const suggested = new Date(scheduledAt)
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

async function addQuickTask() {
  const parsed = parseQuickCapture(quickCapture.value, now.value)
  if (!parsed.title) { showToast('先写下要做的事情'); return }
  const reminderRequested = parsed.reminderRequested
  const taskDraft = { ...parsed }
  delete taskDraft.reminderRequested
  savingQuickTask.value = true
  pageError.value = ''
  try {
    const task = await taskApi.createTask({ ...taskDraft, description: '', focusRank: null })
    tasks.value = [task, ...tasks.value]
    quickCapture.value = ''
    if (task.startAt && task.reminderAt) {
      showToast('已安排 ' + formatDateTime(task.startAt) + ' 开始；到时会提醒你')
    } else if (task.startAt) {
      showToast('已安排 ' + formatDateTime(task.startAt) + ' 开始')
    } else {
      showToast(reminderRequested
        ? '任务已收集；请补充具体时间才能安排提醒'
        : '已快速收集任务')
    }
    if (!pushEnabled.value) pollReminders()
  } catch (error) {
    pageError.value = error.message
  } finally {
    savingQuickTask.value = false
  }
}

async function repairLegacyQuickTasks() {
  const candidates = [...legacyScheduleCandidates.value]
  if (!candidates.length || repairingLegacyTasks.value) return
  repairingLegacyTasks.value = true
  pageError.value = ''
  try {
    const results = await Promise.allSettled(candidates.map((candidate) => {
      const task = candidate.source
      return taskApi.updateTask(task.id, {
        title: candidate.title,
        description: task.description || '',
        priority: task.priority || 'MEDIUM',
        startAt: candidate.startAt,
        dueAt: task.dueAt || null,
        reminderAt: candidate.reminderAt,
        plannedDate: candidate.plannedDate,
        estimatedMinutes: task.estimatedMinutes || 30,
        focusRank: task.focusRank == null ? null : task.focusRank,
        recurrenceRule: candidate.recurrenceRule || null,
      })
    }))
    const succeeded = []
    let failed = 0
    results.forEach((result) => {
      if (result.status === 'fulfilled') succeeded.push(result.value)
      else failed += 1
    })
    if (succeeded.length) {
      const updatedById = new Map(succeeded.map((task) => [task.id, task]))
      tasks.value = tasks.value.map((task) => updatedById.get(task.id) || task)
      showToast('已为 ' + succeeded.length + ' 项任务补上开始时间和提醒')
      if (!pushEnabled.value) await pollReminders()
    }
    if (failed) pageError.value = failed + ' 项任务修复失败，请检查网络后重试。'
  } catch (error) {
    pageError.value = error.message || '旧任务修复失败，请稍后重试。'
  } finally {
    repairingLegacyTasks.value = false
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
  const reminderBoundary = taskForm.dueAt || taskForm.startAt
  if (reminderAt && (!reminderBoundary || new Date(reminderAt) > new Date(reminderBoundary))) {
    formError.value = '提醒时间需要早于或等于任务时间。'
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
      const updated = await taskApi.updateTask(editingTaskId.value, body)
      tasks.value = tasks.value.map((task) => task.id === updated.id ? updated : task)
      showToast('任务已更新')
    } else {
      const created = await taskApi.createTask(body)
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
  if (!task.completed) {
    taskAwaitingCompletion.value = task
    return
  }
  await updateTaskCompletion(task, false)
}

async function confirmTaskCompletion() {
  const task = taskAwaitingCompletion.value
  taskAwaitingCompletion.value = null
  if (task) await updateTaskCompletion(task, true)
}

async function updateTaskCompletion(task, completed) {
  pageError.value = ''
  try {
    const updated = await taskApi.updateCompletion(task.id, completed)
    tasks.value = tasks.value.map((item) => item.id === task.id ? updated : item)
    const taskTitle = task.title.length > 32 ? task.title.slice(0, 32) + '…' : task.title
    showToast(completed ? '「' + taskTitle + '」已完成' : '「' + taskTitle + '」已移回待办')
    if (completed && task.recurrenceRule) await loadTasks()
  } catch (error) {
    pageError.value = error.message
  }
}

async function skipTask(task) {
  if (!task.recurrenceRule) return
  try {
    await taskApi.skipTask(task.id)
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
    const updated = await taskApi.updateTask(task.id, taskUpdateBody(task, {
        plannedDate: targetDate,
        startAt: shiftDateTime(task.startAt, dayDelta),
        dueAt: shiftDateTime(task.dueAt, dayDelta),
        reminderAt: shiftDateTime(task.reminderAt, dayDelta),
        focusRank: null,
      }))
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

function requestTaskDeletion(task) {
  taskAwaitingDeletion.value = task
}

async function confirmTaskDeletion() {
  const task = taskAwaitingDeletion.value
  taskAwaitingDeletion.value = null
  if (task) await deleteTask(task)
}

async function deleteTask(task) {
  pageError.value = ''
  try {
    await taskApi.deleteTask(task.id)
    tasks.value = tasks.value.filter((item) => item.id !== task.id)
    showToast('任务已删除')
  } catch (error) {
    pageError.value = error.message
  }
}

function logout() {
  stopReminderPolling()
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
  return isTaskOverdue(task, now.value)
}

function taskCount(name) {
  if (name === 'inbox') return openTasks.value.length
  if (name === 'today') return dueTodayTasks.value.length
  if (name === 'upcoming') return tasks.value.filter((task) => !task.completed
    && ((task.dueAt && new Date(task.dueAt) > endOfToday(now.value))
      || (task.startAt && new Date(task.startAt) > endOfToday(now.value))
      || (task.plannedDate && task.plannedDate > todayKey.value))).length
  if (name === 'overdue') return overdueTasks.value.length
  return completedTasks.value.length
}

function handleShortcut(event) {
  if (event.key === 'Escape') {
    if (taskAwaitingCompletion.value) {
      taskAwaitingCompletion.value = null
    } else if (taskAwaitingDeletion.value) {
      taskAwaitingDeletion.value = null
    } else if (taskDialogOpen.value) {
      closeTaskDialog()
    }
    return
  }
  if (taskAwaitingCompletion.value || taskAwaitingDeletion.value) return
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
  stopReminderPolling()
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
          <span>{{ pushEnabled ? '关闭后台提醒' : backgroundPushAvailable ? '开启后台提醒' : reminderPermission === 'granted' ? '仅应用打开时提醒' : '开启桌面提醒' }}</span>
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
      <div class="page-content">
        <WorkspaceHero :title="currentTitle" :date="formatLongDate(now)" @add="openTaskDialog()" />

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

        <LegacyScheduleRepair :items="legacyScheduleCandidates" :loading="repairingLegacyTasks" @repair="repairLegacyQuickTasks" />
        <QuickCapture v-model="quickCapture" :disabled="savingQuickTask" @submit="addQuickTask" />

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
            <h2>任务列表 <span class="list-count">{{ visibleTasks.length }}</span></h2>
            <label class="search-box">
              <span class="search-icon" aria-hidden="true">⌕</span>
              <input ref="searchInput" v-model="searchQuery" type="search" placeholder="搜索任务" aria-label="搜索任务" />
              <kbd aria-hidden="true">/</kbd>
            </label>
          </div>

          <p v-if="pageError" class="error-message page-error" role="alert">{{ pageError }}</p>
          <TransitionGroup name="task-list" tag="div" class="task-list">
            <TaskCard v-for="task in visibleTasks" :key="task.id" :task="task" :now="now" @toggle="toggleTask" @skip="skipTask" @edit="openTaskDialog" @delete="requestTaskDeletion" />
            <div v-if="!visibleTasks.length" key="empty-state" class="empty-state">
              <div class="empty-orbit"><span>✓</span></div>
              <h3>{{ searchQuery ? '没有找到匹配的任务' : filter === 'today' ? '今天还没有安排' : filter === 'overdue' ? '没有逾期任务' : filter === 'completed' ? '完成的任务会出现在这里' : '一切都已安排妥当' }}</h3>
              <p>{{ searchQuery ? '试试换个关键词。' : filter === 'today' || filter === 'inbox' ? '添加一项任务，开始规划你的时间。' : '有新的任务时，它会出现在这里。' }}</p>
              <button v-if="!searchQuery && ['today', 'inbox'].includes(filter)" class="secondary-button" type="button" @click="openTaskDialog()">＋ 新建任务</button>
            </div>
          </TransitionGroup>
        </section>
      </div>
    </section>

    <Transition name="toast">
      <div v-if="toast" class="toast-message" role="status"><span class="toast-check">✓</span>{{ toast }}</div>
    </Transition>

    <TaskActionConfirmationDialog
      :task="taskAwaitingCompletion"
      action="complete"
      @cancel="taskAwaitingCompletion = null"
      @confirm="confirmTaskCompletion"
    />
    <TaskActionConfirmationDialog
      :task="taskAwaitingDeletion"
      action="delete"
      @cancel="taskAwaitingDeletion = null"
      @confirm="confirmTaskDeletion"
    />

    <TaskEditorDialog :open="taskDialogOpen" :form="taskForm" :templates="templates" :editing-task-id="editingTaskId" :saving="savingTask" :error="formError"
      @close="closeTaskDialog" @submit="saveTask" @apply-template="applyTemplate" @delete-template="deleteTemplate"
      @save-template="saveCurrentAsTemplate" @change-focus-rank="changeFocusRank" @change-reminder="chooseReminder" />
  </main>
</template>
