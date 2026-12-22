<script setup>
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { createApiRequest } from './api/request.js'
import { createTaskApi } from './api/tasks.js'
import QuickCapture from './components/QuickCapture.vue'
import LegacyScheduleRepair from './components/LegacyScheduleRepair.vue'
import TaskCard from './components/TaskCard.vue'
import TaskActionConfirmationDialog from './components/TaskActionConfirmationDialog.vue'
import TaskEditorDialog from './components/TaskEditorDialog.vue'
import TaskAnalytics from './components/TaskAnalytics.vue'
import ShortVideoStudio from './components/ShortVideoStudio.vue'
import LeisureGameCenter from './components/LeisureGameCenter.vue'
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
const passwordVisible = ref(false)
const isRegisterMode = ref(false)
const accessToken = ref(sessionStorage.getItem('task-token') || '')
const signedInUsername = ref(sessionStorage.getItem('task-username') || '')
const tasks = ref([])
const templates = ref([])
const savedFilters = ref([])
const activeFilterPresetId = ref('')
const filter = ref('inbox')
const searchQuery = ref('')
const activeTag = ref('')
const activeProject = ref('')
const calendarOffsetWeeks = ref(0)
const selectedTaskIds = ref([])
const selectionMode = ref(false)
const bulkProcessing = ref(false)
const offlineMode = ref(!navigator.onLine)
const offlineQueue = ref([])
const focusRemainingSeconds = ref(25 * 60)
const focusTimerRunning = ref(false)
const quickCapture = ref('')
const dailyCapacityMinutes = ref(240)
const authError = ref('')
const pageError = ref('')
const formError = ref('')
const toast = ref('')
const permissionSettingsUrl = computed(() => {
  const browserScheme = /Edg\//.test(navigator.userAgent) ? 'edge' : 'chrome'
  return (
    browserScheme +
    '://settings/content/siteDetails?site=' +
    encodeURIComponent(window.location.origin)
  )
})
const loading = ref(false)
const savingTask = ref(false)
const savingQuickTask = ref(false)
const repairingLegacyTasks = ref(false)
const taskDialogOpen = ref(false)
const isDesktop = window.location.protocol === 'xuxu:'
const strongReminderSettingsOpen = ref(false)
const reminderSelectionTouched = ref(false)
const taskAwaitingCompletion = ref(null)
const taskAwaitingDeletion = ref(null)
const tasksAwaitingBulkDeletion = ref([])
const templateAwaitingDeletion = ref(null)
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
  project: '',
  tagsText: '',
  subtasks: [],
  reminderMode: '0',
  customReminderAt: '',
})

let clockTimer
let toastTimer
let focusTimer
let syncingOfflineQueue = false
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
const focusTasks = computed(() => [...dueTodayTasks.value]
  .sort((a, b) => {
    const aRank = a.focusRank == null ? 99 : a.focusRank
    const bRank = b.focusRank == null ? 99 : b.focusRank
    if (aRank !== bRank) return aRank - bRank
    const priorityOrder = { HIGH: 0, MEDIUM: 1, LOW: 2 }
    return (priorityOrder[a.priority] ?? 1) - (priorityOrder[b.priority] ?? 1)
  })
  .slice(0, 3))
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
const calendarDays = computed(() => {
  const firstDay = new Date(weekStartKey.value + 'T00:00:00')
  firstDay.setDate(firstDay.getDate() + calendarOffsetWeeks.value * 7)
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(firstDay)
    date.setDate(date.getDate() + index)
    const key = dateKey(date)
    return {
      key,
      date,
      weekday: new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(date),
      label: new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric' }).format(date),
      isToday: key === todayKey.value,
      tasks: tasks.value.filter((task) => !task.skipped && (task.plannedDate || (task.dueAt && dateKey(task.dueAt)) || (task.startAt && dateKey(task.startAt))) === key),
    }
  })
})
const selectedTasks = computed(() => tasks.value.filter((task) => selectedTaskIds.value.includes(String(task.id))))
const tagOptions = computed(() => [...new Set(tasks.value.flatMap((task) => task.tags || []))].sort((a, b) => a.localeCompare(b, 'zh-CN')))
const projectOptions = computed(() => [...new Set(tasks.value.map((task) => task.project).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN')))
const offlineQueueCount = computed(() => offlineQueue.value.length)
const focusClockLabel = computed(() => {
  const minutes = Math.floor(focusRemainingSeconds.value / 60)
  const seconds = focusRemainingSeconds.value % 60
  return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0')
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
  calendar: '周历',
  focus: '专注模式',
  review: '每周回顾',
  analytics: '任务分析',
  videos: '短视频',
  games: '休闲娱乐',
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
    if (filter.value === 'focus' && !focusTasks.value.some((focusTask) => focusTask.id === task.id)) return false
    if (['calendar', 'review', 'analytics', 'videos', 'games'].includes(filter.value)) return false
    if (activeTag.value && !(task.tags || []).includes(activeTag.value)) return false
    if (activeProject.value && task.project !== activeProject.value) return false
    const searchableText = [task.title, task.description, task.project, ...(task.tags || []), ...(task.subtasks || []).map((item) => item.title)].join(' ')
    if (query && !searchableText.toLocaleLowerCase().includes(query)) return false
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

function parseTags(source) {
  return [...new Set(String(source || '').split(/[,，、\s]+/).map((tag) => tag.trim().replace(/^#/, '')).filter(Boolean))].slice(0, 12)
}

function saveCurrentFilter() {
  if (!activeTag.value && !activeProject.value) {
    showToast('先选择一个项目或标签，再保存筛选')
    return
  }
  const fallbackName = [activeProject.value, activeTag.value && '#' + activeTag.value].filter(Boolean).join(' · ')
  const name = window.prompt('给这个常用筛选起个名字', fallbackName)
  if (!name?.trim()) return
  const preset = { id: createSubtaskId(), name: name.trim(), project: activeProject.value, tag: activeTag.value }
  savedFilters.value = [...savedFilters.value.filter((item) => item.name !== preset.name), preset]
  activeFilterPresetId.value = preset.id
  persistOfflineState()
  showToast('常用筛选已保存')
}

function applySavedFilter() {
  const preset = savedFilters.value.find((item) => item.id === activeFilterPresetId.value)
  if (!preset) return
  activeProject.value = preset.project || ''
  activeTag.value = preset.tag || ''
}

const {
  pushEnabled,
  backgroundPushAvailable,
  pushConfigChecked,
  pushTestSending,
  serviceWorkerRegistration,
  reminderPermission,
  permissionHelpOpen,
  pushSetupHelpOpen,
  pushBackendHelpOpen,
  strongReminderSettings,
  activeStrongReminder,
  screenShakeActive,
  restorePushState,
  enableNotifications,
  recheckNotificationPermission,
  disableNotifications,
  sendTestNotification,
  saveStrongReminderSettings,
  dismissStrongReminder,
  previewStrongReminder,
  startReminderPolling,
  stopReminderPolling,
  pollReminders,
} = useReminderNotifications({
  request: apiRequest,
  taskApi,
  getAccessToken: () => accessToken.value,
  showToast,
})

async function copyPermissionSettingsUrl() {
  try {
    await navigator.clipboard.writeText(permissionSettingsUrl.value)
    showToast('浏览器设置地址已复制，请粘贴到地址栏打开')
  } catch {
    showToast('请在地址栏输入：' + permissionSettingsUrl.value)
  }
}

async function copyCurrentPageUrl() {
  try {
    await navigator.clipboard.writeText(window.location.href)
    showToast('项目地址已复制，请粘贴到普通浏览器窗口打开')
  } catch {
    showToast('请复制浏览器地址栏中的项目地址，并在普通窗口打开')
  }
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
    // 在 Electron 桌面应用中，把 token 同步给悬浮球主进程，无需单独登录
    window.xuxuBall?.shareToken({ token: result.accessToken, username: result.username })
    restoreOfflineState()
    password.value = ''
    passwordVisible.value = false
    await loadTasks()
    await loadAuxiliaryData()
    await syncOfflineQueue()
    if (!isDesktop) await restorePushState()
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
    offlineMode.value = false
    applyQueuedTasksToCache()
    persistOfflineState()
  } catch (error) {
    const cachedTasks = readCachedTasks()
    if (cachedTasks !== null) {
      tasks.value = cachedTasks
      applyQueuedTasksToCache()
      offlineMode.value = true
      pageError.value = ''
      showToast('网络不可用，已切换到离线数据')
    } else {
      pageError.value = error.message
    }
  }
}

function localStorageKey(name) {
  const account = (signedInUsername.value || 'guest').toLocaleLowerCase()
  return 'xuxu:' + name + ':' + account
}

function readCachedTasks() {
  try {
    const value = localStorage.getItem(localStorageKey('tasks'))
    if (value === null) return null
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

function persistOfflineState() {
  if (!signedInUsername.value) return
  try {
    localStorage.setItem(localStorageKey('tasks'), JSON.stringify(tasks.value))
    localStorage.setItem(localStorageKey('queue'), JSON.stringify(offlineQueue.value))
    localStorage.setItem(localStorageKey('templates'), JSON.stringify(templates.value))
    localStorage.setItem(localStorageKey('filters'), JSON.stringify(savedFilters.value))
  } catch {
    showToast('本地空间不足，离线缓存未能保存')
  }
}

function restoreOfflineState() {
  try {
    const queue = JSON.parse(localStorage.getItem(localStorageKey('queue')) || '[]')
    offlineQueue.value = Array.isArray(queue) ? queue : []
    const cachedTasks = readCachedTasks()
    if (cachedTasks) tasks.value = cachedTasks
    const cachedTemplates = JSON.parse(localStorage.getItem(localStorageKey('templates')) || '[]')
    if (Array.isArray(cachedTemplates)) templates.value = cachedTemplates
    const cachedFilters = JSON.parse(localStorage.getItem(localStorageKey('filters')) || '[]')
    if (Array.isArray(cachedFilters)) savedFilters.value = cachedFilters
    applyQueuedTasksToCache()
  } catch {
    offlineQueue.value = []
  }
}

function applyQueuedTasksToCache() {
  for (const change of offlineQueue.value) {
    if (change.action === 'delete') {
      tasks.value = tasks.value.filter((task) => String(task.id) !== String(change.id))
    } else if (change.task) {
      const exists = tasks.value.some((task) => String(task.id) === String(change.id))
      tasks.value = exists
        ? tasks.value.map((task) => String(task.id) === String(change.id) ? change.task : task)
        : [change.task, ...tasks.value]
    }
  }
}

function queueOfflineChange(task, action = 'upsert', completion = null) {
  const id = String(task.id)
  const previous = offlineQueue.value.find((item) => String(item.id) === id)
  if (action === 'delete' && id.startsWith('local-') && previous?.action === 'create') {
    offlineQueue.value = offlineQueue.value.filter((item) => String(item.id) !== id)
    persistOfflineState()
    return
  }
  const isCreate = previous?.action === 'create' || id.startsWith('local-')
  const next = {
    id,
    action: action === 'delete' ? 'delete' : isCreate ? 'create' : 'upsert',
    task,
    completion: completion === null ? previous?.completion ?? null : completion,
    skipAfterSave: action === 'skip' || Boolean(previous?.skipAfterSave),
  }
  offlineQueue.value = [...offlineQueue.value.filter((item) => String(item.id) !== id), next]
  persistOfflineState()
}

function createLocalTask(body) {
  const id = 'local-' + (globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2, 8))
  const task = {
    description: '',
    priority: 'MEDIUM',
    startAt: null,
    dueAt: null,
    reminderAt: null,
    plannedDate: null,
    estimatedMinutes: 30,
    focusRank: null,
    recurrenceRule: null,
    project: null,
    tags: [],
    subtasks: [],
    ...body,
    id,
    completed: false,
    skipped: false,
    createdAt: now.value.toISOString(),
    updatedAt: now.value.toISOString(),
  }
  tasks.value = [task, ...tasks.value]
  queueOfflineChange(task, 'create')
  offlineMode.value = true
  return task
}

function createSubtaskId() {
  return globalThis.crypto?.randomUUID?.() || 'subtask-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)
}

function isNetworkFailure(error) {
  return !navigator.onLine || error instanceof TypeError
    || /failed to fetch|networkerror|load failed|timeout|timed out|网络|连接失败|无法连接/i.test(error?.message || '')
}

async function syncOfflineQueue() {
  if (syncingOfflineQueue || !navigator.onLine || !offlineQueue.value.length || !accessToken.value) return
  syncingOfflineQueue = true
  offlineMode.value = false
  try {
    for (const change of [...offlineQueue.value]) {
      if (change.action === 'delete') {
        if (!String(change.id).startsWith('local-')) await taskApi.deleteTask(change.id)
        tasks.value = tasks.value.filter((task) => String(task.id) !== String(change.id))
      } else {
        let savedTask = String(change.id).startsWith('local-')
          ? await taskApi.createTask(taskUpdateBody(change.task))
          : await taskApi.updateTask(change.id, taskUpdateBody(change.task))
        if (change.skipAfterSave) {
          savedTask = await taskApi.skipTask(savedTask.id)
        } else if (change.completion !== null) {
          savedTask = await taskApi.updateCompletion(savedTask.id, change.completion)
        }
        tasks.value = [savedTask, ...tasks.value.filter((task) =>
          String(task.id) !== String(change.id) && String(task.id) !== String(savedTask.id))]
      }
      offlineQueue.value = offlineQueue.value.filter((item) => String(item.id) !== String(change.id))
      persistOfflineState()
    }
    await loadTasks()
    showToast('离线操作已同步')
  } catch (error) {
    offlineMode.value = isNetworkFailure(error)
    pageError.value = offlineMode.value ? '' : error.message
  } finally {
    syncingOfflineQueue = false
  }
}

async function persistTaskUpdate(task, successMessage = '任务已更新') {
  if (offlineMode.value || !navigator.onLine) {
    tasks.value = tasks.value.map((item) => String(item.id) === String(task.id) ? task : item)
    queueOfflineChange(task)
    offlineMode.value = true
    showToast('已保存到离线队列，联网后自动同步')
    return
  }
  try {
    const updated = await taskApi.updateTask(task.id, taskUpdateBody(task))
    tasks.value = tasks.value.map((item) => item.id === updated.id ? updated : item)
    persistOfflineState()
    showToast(successMessage)
  } catch (error) {
    if (!isNetworkFailure(error)) {
      pageError.value = error.message
      return
    }
    tasks.value = tasks.value.map((item) => String(item.id) === String(task.id) ? task : item)
    queueOfflineChange(task)
    offlineMode.value = true
    showToast('已保存到离线队列，联网后自动同步')
  }
}

async function loadAuxiliaryData() {
  const [templateResult, preferenceResult] = await Promise.allSettled([
    apiRequest('/api/templates'),
    apiRequest('/api/preferences'),
  ])
  if (templateResult.status === 'fulfilled') templates.value = templateResult.value
  if (preferenceResult.status === 'fulfilled') dailyCapacityMinutes.value = preferenceResult.value.dailyCapacityMinutes || 240
  persistOfflineState()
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
  taskForm.project = ''
  taskForm.tagsText = ''
  taskForm.subtasks = []
  taskForm.reminderMode = '0'
  taskForm.customReminderAt = ''
  reminderSelectionTouched.value = false
  formError.value = ''
}

function openTaskDialog(task = null, plannedDate = '') {
  editingTaskId.value = task?.id ?? null
  resetTaskForm()
  if (!task && plannedDate) taskForm.plannedDate = plannedDate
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
    taskForm.project = task.project || ''
    taskForm.tagsText = (task.tags || []).join(', ')
    taskForm.subtasks = (task.subtasks || []).map((item) => ({ ...item }))
    taskForm.customReminderAt = inputDateTime(task.reminderAt)
    if (!task.reminderAt) {
      taskForm.reminderMode = 'none'
    } else {
      const reminderBoundary = task.dueAt || task.startAt
      const minutes = reminderBoundary ? Math.round((new Date(reminderBoundary) - new Date(task.reminderAt)) / 60000) : NaN
      taskForm.reminderMode = [0, 10, 60, 1440].includes(minutes) ? String(minutes) : 'custom'
      reminderSelectionTouched.value = true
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
  reminderSelectionTouched.value = true
  const scheduledAt = taskForm.dueAt || taskForm.startAt
  if (value === 'custom' && scheduledAt && !taskForm.customReminderAt) {
    const suggested = new Date(scheduledAt)
    suggested.setMinutes(suggested.getMinutes() - 10)
    taskForm.customReminderAt = localDateTime(suggested)
  }
}

function handleTaskScheduleChange() {
  if (!reminderSelectionTouched.value) taskForm.reminderMode = '0'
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
  taskForm.project = template.project || ''
  taskForm.tagsText = (template.tags || []).join(', ')
  taskForm.subtasks = (template.subtasks || []).map((item) => ({ ...item, id: createSubtaskId(), completed: false }))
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
        project: taskForm.project.trim() || null,
        tags: parseTags(taskForm.tagsText),
        subtasks: taskForm.subtasks,
      }),
    })
    templates.value = [...templates.value, template]
    taskForm.templateId = String(template.id)
    persistOfflineState()
    showToast('已保存为模板')
  } catch (error) {
    formError.value = error.message
  }
}

function deleteTemplate() {
  const template = templates.value.find((item) => item.id === Number(taskForm.templateId))
  if (template) templateAwaitingDeletion.value = template
}

async function confirmTemplateDeletion() {
  const template = templateAwaitingDeletion.value
  templateAwaitingDeletion.value = null
  if (!template) return
  try {
    await apiRequest('/api/templates/' + template.id, { method: 'DELETE' })
    templates.value = templates.value.filter((item) => item.id !== template.id)
    taskForm.templateId = ''
    persistOfflineState()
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
  delete taskDraft.estimatedMinutesSpecified
  savingQuickTask.value = true
  pageError.value = ''
  try {
    const task = await taskApi.createTask({ ...taskDraft, description: '', focusRank: null })
    tasks.value = [task, ...tasks.value]
    persistOfflineState()
    quickCapture.value = ''
    if (task.dueAt && task.reminderAt) {
      showToast('已安排 ' + formatDateTime(task.dueAt) + ' 截止；到时会提醒你')
    } else if (task.dueAt) {
      showToast('已安排 ' + formatDateTime(task.dueAt) + ' 截止')
    } else if (task.startAt && task.reminderAt) {
      showToast('已安排 ' + formatDateTime(task.startAt) + ' 开始；到时会提醒你')
    } else if (task.startAt) {
      showToast('已安排 ' + formatDateTime(task.startAt) + ' 开始')
    } else if (reminderRequested) {
      showToast('任务已收集；补充具体时间后才能安排提醒')
    } else if (task.plannedDate) {
      showToast('已加入 ' + dateLabel(task.plannedDate) + ' 的计划')
    } else {
      showToast('已快速收集任务')
    }
    if (!pushEnabled.value) pollReminders()
  } catch (error) {
    if (isNetworkFailure(error)) {
      const task = createLocalTask({ ...taskDraft, description: '', focusRank: null })
      offlineMode.value = true
      quickCapture.value = ''
      showToast('已离线收集任务，联网后自动同步')
      if (task.startAt && task.reminderAt) showToast('任务已离线保存，联网后会同步提醒')
    } else {
      pageError.value = error.message
    }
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
        project: task.project || null,
        tags: task.tags || [],
        subtasks: task.subtasks || [],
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
    project: taskForm.project.trim() || null,
    tags: parseTags(taskForm.tagsText),
    subtasks: taskForm.subtasks,
  }
  try {
    if (editingTaskId.value) {
      const updated = await taskApi.updateTask(editingTaskId.value, body)
      tasks.value = tasks.value.map((task) => task.id === updated.id ? updated : task)
      showToast(reminderAt ? '任务已更新；将在 ' + formatDateTime(reminderAt) + ' 提醒' : '任务已更新')
    } else {
      const created = await taskApi.createTask(body)
      tasks.value = [created, ...tasks.value]
      showToast(reminderAt ? '任务已添加；将在 ' + formatDateTime(reminderAt) + ' 提醒' : '任务已添加')
    }
    persistOfflineState()
    closeTaskDialog()
    if (!pushEnabled.value) pollReminders()
  } catch (error) {
    if (!isNetworkFailure(error)) {
      formError.value = error.message
      return
    }
    offlineMode.value = true
    if (editingTaskId.value) {
      const existing = tasks.value.find((task) => task.id === editingTaskId.value)
      if (existing) {
        const updated = { ...existing, ...body }
        tasks.value = tasks.value.map((task) => task.id === updated.id ? updated : task)
        queueOfflineChange(updated)
      }
      showToast('修改已离线保存，联网后自动同步')
    } else {
      createLocalTask(body)
      showToast('任务已离线保存，联网后自动同步')
    }
    closeTaskDialog()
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
  const applyLocalCompletion = () => {
    const updated = { ...task, completed, skipped: false, completedAt: completed ? now.value.toISOString() : null }
    tasks.value = tasks.value.map((item) => item.id === task.id ? updated : item)
    queueOfflineChange(updated, 'completion', completed)
    offlineMode.value = true
    persistOfflineState()
    showToast('状态已离线保存，联网后自动同步')
  }
  if (offlineMode.value || !navigator.onLine) {
    applyLocalCompletion()
    return
  }
  try {
    const updated = await taskApi.updateCompletion(task.id, completed)
    tasks.value = tasks.value.map((item) => item.id === task.id ? updated : item)
    persistOfflineState()
    const taskTitle = task.title.length > 32 ? task.title.slice(0, 32) + '…' : task.title
    showToast(completed ? '「' + taskTitle + '」已完成' : '「' + taskTitle + '」已移回待办')
    if (completed && task.recurrenceRule) await loadTasks()
  } catch (error) {
    if (isNetworkFailure(error)) applyLocalCompletion()
    else pageError.value = error.message
  }
}

async function skipTask(task) {
  if (!task.recurrenceRule) return
  if (offlineMode.value || !navigator.onLine) {
    const updated = { ...task, completed: true, skipped: true, completedAt: null }
    tasks.value = tasks.value.map((item) => item.id === task.id ? updated : item)
    queueOfflineChange(updated, 'skip')
    offlineMode.value = true
    showToast('已离线跳过本次，联网后自动同步')
    return
  }
  try {
    await taskApi.skipTask(task.id)
    await loadTasks()
    showToast('已跳过本次，下一次已安排')
  } catch (error) {
    if (isNetworkFailure(error)) {
      const updated = { ...task, completed: true, skipped: true, completedAt: null }
      tasks.value = tasks.value.map((item) => item.id === task.id ? updated : item)
      queueOfflineChange(updated, 'skip')
      offlineMode.value = true
      showToast('已离线跳过本次，联网后自动同步')
    } else pageError.value = error.message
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
    project: task.project || null,
    tags: task.tags || [],
    subtasks: task.subtasks || [],
    ...overrides,
  }
}

async function rescheduleTask(task, targetDate) {
  const currentDate = task.plannedDate || (task.dueAt && dateKey(task.dueAt)) || (task.startAt && dateKey(task.startAt))
  const dayDelta = currentDate ? Math.round((new Date(targetDate + 'T00:00:00') - new Date(currentDate + 'T00:00:00')) / 86400000) : 0
  const updated = {
    ...task,
    plannedDate: targetDate,
    startAt: shiftDateTime(task.startAt, dayDelta),
    dueAt: shiftDateTime(task.dueAt, dayDelta),
    reminderAt: shiftDateTime(task.reminderAt, dayDelta),
    focusRank: null,
  }
  await persistTaskUpdate(updated, '已调整到 ' + dateLabel(targetDate))
}

function shiftDateTimeByMinutes(value, minutes) {
  if (!value) return null
  const date = new Date(value)
  date.setMinutes(date.getMinutes() + minutes)
  return localDateTime(date)
}

async function snoozeTask(task, minutes) {
  if (!task.reminderAt) return
  const reminderAt = new Date(now.value)
  reminderAt.setMinutes(reminderAt.getMinutes() + minutes)
  const boundary = task.dueAt || task.startAt
  const shiftMinutes = boundary ? Math.max(0, Math.ceil((reminderAt - new Date(boundary)) / 60000)) : 0
  const scheduledDate = task.plannedDate || (boundary && dateKey(boundary))
  let plannedDate = task.plannedDate || null
  if (scheduledDate && shiftMinutes) {
    const shiftedDate = new Date(scheduledDate + 'T00:00:00')
    shiftedDate.setMinutes(shiftedDate.getMinutes() + shiftMinutes)
    plannedDate = dateKey(shiftedDate)
  }
  await persistTaskUpdate({
    ...task,
    startAt: shiftDateTimeByMinutes(task.startAt, shiftMinutes),
    dueAt: shiftDateTimeByMinutes(task.dueAt, shiftMinutes),
    reminderAt: localDateTime(reminderAt),
    plannedDate,
    focusRank: shiftMinutes ? null : task.focusRank,
  }, '提醒已延后')
}

async function enableTaskReminder(task) {
  const reminderAt = task.dueAt || task.startAt
  if (!reminderAt) return
  await persistTaskUpdate({ ...task, reminderAt }, '已开启提醒：' + formatDateTime(reminderAt))
}

async function toggleSubtask(task, subtaskId) {
  const subtasks = (task.subtasks || []).map((item) => item.id === subtaskId ? { ...item, completed: !item.completed } : item)
  await persistTaskUpdate({ ...task, subtasks }, '子任务进度已更新')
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

async function confirmBulkTaskDeletion() {
  const selected = [...tasksAwaitingBulkDeletion.value]
  tasksAwaitingBulkDeletion.value = []
  if (!selected.length || bulkProcessing.value) return
  bulkProcessing.value = true
  let deletedCount = 0
  for (const task of selected) {
    if (await deleteTask(task, { silent: true })) deletedCount += 1
  }
  selectedTaskIds.value = []
  bulkProcessing.value = false
  showToast(deletedCount === selected.length
    ? `已批量删除 ${deletedCount} 项任务`
    : `已删除 ${deletedCount} 项，部分任务删除失败`)
}

async function deleteTask(task, { silent = false } = {}) {
  pageError.value = ''
  if (offlineMode.value || !navigator.onLine) {
    tasks.value = tasks.value.filter((item) => String(item.id) !== String(task.id))
    queueOfflineChange(task, 'delete')
    offlineMode.value = true
    persistOfflineState()
    if (!silent) showToast('已离线删除，联网后自动同步')
    return true
  }
  try {
    await taskApi.deleteTask(task.id)
    tasks.value = tasks.value.filter((item) => item.id !== task.id)
    persistOfflineState()
    if (!silent) showToast('任务已删除')
    return true
  } catch (error) {
    if (isNetworkFailure(error)) {
      tasks.value = tasks.value.filter((item) => String(item.id) !== String(task.id))
      queueOfflineChange(task, 'delete')
      offlineMode.value = true
      if (!silent) showToast('已离线删除，联网后自动同步')
      return true
    }
    pageError.value = error.message
    return false
  }
}

function toggleTaskSelection(taskId) {
  const id = String(taskId)
  selectedTaskIds.value = selectedTaskIds.value.includes(id)
    ? selectedTaskIds.value.filter((item) => item !== id)
    : [...selectedTaskIds.value, id]
}

function toggleSelectVisibleTasks() {
  const visibleIds = visibleTasks.value.map((task) => String(task.id))
  const allSelected = visibleIds.length && visibleIds.every((id) => selectedTaskIds.value.includes(id))
  selectedTaskIds.value = allSelected
    ? selectedTaskIds.value.filter((id) => !visibleIds.includes(id))
    : [...new Set([...selectedTaskIds.value, ...visibleIds])]
}

async function completeSelectedTasks() {
  const pending = selectedTasks.value.filter((task) => !task.completed)
  if (!pending.length || bulkProcessing.value) return
  bulkProcessing.value = true
  for (const task of pending) await updateTaskCompletion(task, true)
  selectedTaskIds.value = []
  bulkProcessing.value = false
  showToast('所选任务已批量完成')
}

async function postponeSelectedTasks() {
  const pending = selectedTasks.value.filter((task) => !task.completed)
  if (!pending.length || bulkProcessing.value) return
  const tomorrow = new Date(todayKey.value + 'T00:00:00')
  tomorrow.setDate(tomorrow.getDate() + 1)
  bulkProcessing.value = true
  for (const task of pending) await rescheduleTask(task, dateKey(tomorrow))
  selectedTaskIds.value = []
  bulkProcessing.value = false
  showToast('所选任务已顺延到明天')
}

async function deleteSelectedTasks() {
  const selected = [...selectedTasks.value]
  if (!selected.length || bulkProcessing.value) return
  tasksAwaitingBulkDeletion.value = selected
}

function exitSelectionMode() {
  selectedTaskIds.value = []
  selectionMode.value = false
}

function changeCalendarWeek(offset) {
  calendarOffsetWeeks.value += offset
}

function openCalendarTask(date) {
  openTaskDialog(null, date)
}

function handleCalendarDrop(event, date) {
  event.preventDefault()
  const id = event.dataTransfer?.getData('text/task-id')
  const task = tasks.value.find((item) => String(item.id) === id)
  if (task) rescheduleTask(task, date)
}

function startCalendarDrag(event, taskId) {
  event.dataTransfer?.setData('text/task-id', String(taskId))
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

function startFocusTimer() {
  if (focusTimerRunning.value) return
  focusTimerRunning.value = true
  focusTimer = setInterval(() => {
    if (focusRemainingSeconds.value <= 1) {
      pauseFocusTimer()
      focusRemainingSeconds.value = 25 * 60
      showToast('专注时段完成，休息一下吧')
      return
    }
    focusRemainingSeconds.value -= 1
  }, 1000)
}

function pauseFocusTimer() {
  focusTimerRunning.value = false
  clearInterval(focusTimer)
}

function resetFocusTimer() {
  pauseFocusTimer()
  focusRemainingSeconds.value = 25 * 60
}

function exportTaskBackup() {
  const backup = {
    app: '循序',
    exportedAt: new Date().toISOString(),
    username: signedInUsername.value,
    tasks: tasks.value,
    templates: templates.value,
  }
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = '循序任务备份-' + todayKey.value + '.json'
  link.click()
  URL.revokeObjectURL(url)
  showToast('任务备份已导出')
}

function handleBrowserOffline() {
  offlineMode.value = true
}

async function handleBrowserOnline() {
  if (!accessToken.value) return
  offlineMode.value = false
  if (offlineQueue.value.length) await syncOfflineQueue()
  else await loadTasks()
}

function registerAppShell() {
  if (!isDesktop && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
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
  // 通知悬浮球主进程登出
  window.xuxuBall?.shareToken({ token: '' })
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
  if (name === 'focus') return focusTasks.value.length
  if (name === 'calendar' || name === 'review') return 0
  return completedTasks.value.length
}

function handleShortcut(event) {
  if (event.key === 'Escape') {
    if (taskAwaitingCompletion.value) {
      taskAwaitingCompletion.value = null
    } else if (taskAwaitingDeletion.value) {
      taskAwaitingDeletion.value = null
    } else if (tasksAwaitingBulkDeletion.value.length) {
      tasksAwaitingBulkDeletion.value = []
    } else if (templateAwaitingDeletion.value) {
      templateAwaitingDeletion.value = null
    } else if (taskDialogOpen.value) {
      closeTaskDialog()
    }
    return
  }
  if (['videos', 'games'].includes(filter.value)) return
  if (taskAwaitingCompletion.value || taskAwaitingDeletion.value
    || tasksAwaitingBulkDeletion.value.length || templateAwaitingDeletion.value) return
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
  window.addEventListener('online', handleBrowserOnline)
  window.addEventListener('offline', handleBrowserOffline)
  registerAppShell()
  // 启动/刷新时若 sessionStorage 已有 token，立即同步给悬浮球主进程
  if (accessToken.value) {
    window.xuxuBall?.shareToken({ token: accessToken.value, username: signedInUsername.value })
    restoreOfflineState()
    await loadTasks()
    await loadAuxiliaryData()
    await syncOfflineQueue()
    if (!isDesktop) await restorePushState()
    startReminderPolling()
  }
  clockTimer = setInterval(() => { now.value = new Date() }, 30000)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleShortcut)
  window.removeEventListener('online', handleBrowserOnline)
  window.removeEventListener('offline', handleBrowserOffline)
  stopReminderPolling()
  clearInterval(clockTimer)
  clearInterval(focusTimer)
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
        <button type="button" :class="{ selected: !isRegisterMode }" @click="isRegisterMode = false; passwordVisible = false; authError = ''">登录</button>
        <button type="button" :class="{ selected: isRegisterMode }" @click="isRegisterMode = true; passwordVisible = false; authError = ''">注册</button>
      </div>
      <form class="auth-form" @submit.prevent="submitAuth">
        <label for="username">用户名</label>
        <input id="username" v-model.trim="username" autocomplete="username" minlength="3" maxlength="32" pattern="[A-Za-z0-9_.-]{3,32}" placeholder="输入用户名" required />
        <label for="password">密码</label>
        <div class="auth-password">
          <input id="password" v-model="password" :type="passwordVisible ? 'text' : 'password'" :autocomplete="isRegisterMode ? 'new-password' : 'current-password'" minlength="8" maxlength="72" placeholder="至少 8 位" required />
          <button type="button" :aria-label="passwordVisible ? '隐藏密码' : '显示密码'" aria-controls="password"
            @mousedown.prevent @click="passwordVisible = !passwordVisible">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              <path v-if="passwordVisible" d="M3 3l18 18" />
            </svg>
          </button>
        </div>
        <p v-if="authError" class="error-message" role="alert">{{ authError }}</p>
        <button class="primary-button full-width" type="submit" :disabled="loading">{{ loading ? '请稍候…' : isRegisterMode ? '创建账号' : '登录' }}</button>
      </form>
    </section>
  </main>

  <main v-else class="workspace" :class="{ 'strong-reminder-shake': screenShakeActive }">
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
        <button :class="{ active: filter === 'focus' }" type="button" @click="filter = 'focus'">
          <span class="nav-symbol">◉</span><span>专注模式</span><span class="nav-count">{{ taskCount('focus') }}</span>
        </button>
        <button :class="{ active: filter === 'calendar' }" type="button" @click="filter = 'calendar'">
          <span class="nav-symbol">▦</span><span>周历</span>
        </button>
        <button :class="{ active: filter === 'review' }" type="button" @click="filter = 'review'">
          <span class="nav-symbol">▥</span><span>每周回顾</span>
        </button>
        <button :class="{ active: filter === 'analytics' }" type="button" @click="filter = 'analytics'">
          <span class="nav-symbol">▤</span><span>任务分析</span>
        </button>
        <button :class="{ active: filter === 'videos' }" type="button" @click="filter = 'videos'">
          <span class="nav-symbol" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" stroke-width="1.6" /><path d="m10 8 6 4-6 4V8Z" fill="currentColor" /></svg></span><span>短视频</span>
        </button>
        <button :class="{ active: filter === 'games' }" type="button" @click="filter = 'games'">
          <span class="nav-symbol" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M8 7h8a6 6 0 0 1 5.7 7.9l-.6 1.9a2.4 2.4 0 0 1-4 1l-1.4-1.5a2 2 0 0 0-1.4-.6h-4.6a2 2 0 0 0-1.4.6l-1.4 1.5a2.4 2.4 0 0 1-4-1l-.6-1.9A6 6 0 0 1 8 7Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M7 10v4m-2-2h4m7-1h.01M18 14h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span><span>休闲游戏</span>
        </button>
      </nav>

      <div class="sidebar-bottom">
        <div v-if="offlineMode || offlineQueueCount" class="offline-status" :class="{ syncing: !offlineMode && offlineQueueCount }">
          <span class="offline-dot"></span>{{ offlineMode ? '离线使用中' : '待同步 ' + offlineQueueCount + ' 项' }}
        </div>
        <button v-if="isDesktop" type="button" class="desktop-reminder-entry" aria-haspopup="dialog" @click="strongReminderSettingsOpen = true">
          <span class="bell-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
            </svg>
          </span>
          强提醒设置
          <span aria-hidden="true">›</span>
        </button>
        <div v-else class="reminder-controls" :class="{ 'reminder-controls-enabled': pushEnabled }">
          <div class="reminder-state">
            <span class="bell-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
              </svg>
            </span>
            <span class="reminder-state-copy">
              <strong>任务提醒</strong>
              <small>{{ pushEnabled ? '关闭标签页后仍可接收' : reminderPermission === 'denied' ? '浏览器已阻止通知，请在网站设置中允许' : pushConfigChecked && !backgroundPushAvailable ? '后台提醒暂不可用，关闭标签页不会提醒' : backgroundPushAvailable ? '开启后可在关闭标签页后提醒' : reminderPermission === 'granted' ? '当前仅页面打开时提醒' : '开启后页面打开时提醒' }}</small>
            </span>
            <span class="reminder-state-badge" :class="{ active: pushEnabled, unavailable: pushConfigChecked && !backgroundPushAvailable && reminderPermission !== 'denied' }">{{ pushEnabled ? '后台已开' : reminderPermission === 'denied' ? '权限受阻' : pushConfigChecked && !backgroundPushAvailable ? '暂不可用' : backgroundPushAvailable ? '待开启' : reminderPermission === 'granted' ? '页面可用' : '未授权' }}</span>
          </div>
          <div class="reminder-actions">
            <button class="reminder-settings-button" type="button" aria-label="强提醒设置" title="强提醒设置" @click="strongReminderSettingsOpen = true">⚙</button>
            <button
              class="reminder-toggle"
              :class="{ enabled: pushEnabled, 'reminder-setup-needed': pushConfigChecked && !backgroundPushAvailable && reminderPermission !== 'denied' }"
              type="button"
              :aria-pressed="pushEnabled"
              :aria-label="pushEnabled ? '关闭后台提醒' : pushConfigChecked && !backgroundPushAvailable ? '查看后台提醒状态' : backgroundPushAvailable ? '开启后台提醒' : '开启页面提醒'"
              :title="pushEnabled ? '关闭后台提醒' : pushConfigChecked && !backgroundPushAvailable ? '查看后台提醒状态' : backgroundPushAvailable ? '开启后台提醒' : '开启页面提醒'"
              @click="pushEnabled ? disableNotifications() : enableNotifications()"
            >
              <span class="reminder-action-label">{{ pushEnabled ? '关闭后台提醒' : pushConfigChecked && !backgroundPushAvailable ? '查看原因' : backgroundPushAvailable ? '开启后台提醒' : '开启页面提醒' }}</span>
              <span class="reminder-mobile-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
                </svg>
              </span>
            </button>
            <button v-if="pushEnabled" class="reminder-test" type="button" :disabled="pushTestSending" @click="sendTestNotification">
              {{ pushTestSending ? '发送中…' : '测试通知' }}
            </button>
          </div>
        </div>
        <a
          v-if="!isDesktop"
          class="desktop-download"
          href="https://github.com/keepMoving99/git-demo/releases/download/desktop-windows/xuxu-setup.exe"
          aria-label="下载循序桌面版（Windows 64 位）"
          title="下载 Windows 64 位安装包，下载后双击安装"
          target="_blank"
          rel="noopener noreferrer"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
          </svg>
          <span>下载桌面版</span><small>Windows</small>
        </a>
        <div class="account-row">
          <span class="avatar">{{ initials(signedInUsername) }}</span>
          <div class="account-name"><strong>{{ signedInUsername }}</strong><small>个人空间</small></div>
          <button class="logout-button" type="button" aria-label="退出登录" title="退出登录" @click="logout">↗</button>
        </div>
      </div>
    </aside>

    <section class="main-area">
      <div class="page-content">
        <ShortVideoStudio v-if="filter === 'videos'" />
        <LeisureGameCenter v-else-if="filter === 'games'" />
        <template v-else>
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

        <section v-if="filter === 'focus'" class="focus-panel">
          <div class="focus-copy"><span class="date-overline">FOCUS SESSION</span><h2>把注意力留给最重要的事</h2><p>从今天的安排中选出前三项，按优先级推进。</p></div>
          <div class="focus-timer"><strong>{{ focusClockLabel }}</strong><div><button class="primary-button" type="button" @click="focusTimerRunning ? pauseFocusTimer() : startFocusTimer()">{{ focusTimerRunning ? '暂停' : '开始专注' }}</button><button class="secondary-button" type="button" @click="resetFocusTimer">重置</button></div></div>
          <p v-if="!focusTasks.length" class="focus-empty">今天还没有安排任务。添加任务并设置计划日期，即可开始专注。</p>
        </section>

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

        <TaskAnalytics v-else-if="filter === 'analytics'" :tasks="tasks" :now="now" />

        <section v-else-if="filter === 'calendar'" class="calendar-section">
          <header class="calendar-toolbar">
            <div><p class="date-overline">WEEK PLAN</p><h2>一周安排</h2></div>
            <div class="calendar-week-controls">
              <button class="secondary-button" type="button" aria-label="上一周" @click="changeCalendarWeek(-1)">‹</button>
              <span>{{ dateLabel(calendarDays[0].key) }} — {{ dateLabel(calendarDays[6].key) }}</span>
              <button class="secondary-button" type="button" aria-label="下一周" @click="changeCalendarWeek(1)">›</button>
              <button class="secondary-button" type="button" @click="calendarOffsetWeeks = 0">本周</button>
            </div>
          </header>
          <div class="calendar-grid">
            <section v-for="day in calendarDays" :key="day.key" class="calendar-day" :class="{ today: day.isToday }" @dragover.prevent @drop="handleCalendarDrop($event, day.key)">
              <header><div><span>{{ day.weekday }}</span><strong>{{ day.label }}</strong></div><button class="calendar-add" type="button" :aria-label="'在' + day.label + '添加任务'" @click="openCalendarTask(day.key)">＋</button></header>
              <div class="calendar-day-tasks">
                <button v-for="task in day.tasks" :key="task.id" class="calendar-task" :class="{ completed: task.completed }" :draggable="!task.completed" type="button" @dragstart="startCalendarDrag($event, task.id)" @click="openTaskDialog(task)">{{ task.title }}</button>
                <p v-if="!day.tasks.length" class="calendar-empty">暂无安排</p>
              </div>
            </section>
          </div>
          <p class="calendar-hint">拖动任务到其他日期可调整计划。</p>
        </section>

        <section v-else class="task-section">
          <div class="list-toolbar">
          <div class="list-heading"><button v-if="!selectionMode" class="select-visible" type="button" :disabled="!visibleTasks.length" title="进入批量选择模式" @click="selectionMode = true">批量选择</button><button v-else class="select-visible" type="button" :disabled="!visibleTasks.length" @click="toggleSelectVisibleTasks">{{ visibleTasks.length && visibleTasks.every((task) => selectedTaskIds.includes(String(task.id))) ? '取消全选' : '全选当前列表' }}</button><h2>任务列表 <span class="list-count">{{ visibleTasks.length }}</span></h2></div>
            <div class="list-tools">
              <select v-if="projectOptions.length" v-model="activeProject" class="filter-select" aria-label="按项目筛选" @change="activeFilterPresetId = ''"><option value="">全部项目</option><option v-for="project in projectOptions" :key="project" :value="project">{{ project }}</option></select>
              <select v-if="tagOptions.length" v-model="activeTag" class="filter-select" aria-label="按标签筛选" @change="activeFilterPresetId = ''"><option value="">全部标签</option><option v-for="tag in tagOptions" :key="tag" :value="tag">{{ tag }}</option></select>
              <select v-if="savedFilters.length" v-model="activeFilterPresetId" class="filter-select saved-filter-select" aria-label="常用筛选" @change="applySavedFilter"><option value="">常用筛选</option><option v-for="preset in savedFilters" :key="preset.id" :value="preset.id">{{ preset.name }}</option></select>
              <button v-if="activeTag || activeProject" class="secondary-button export-button" type="button" @click="saveCurrentFilter">保存筛选</button>
              <label class="search-box">
                <span class="search-icon" aria-hidden="true">⌕</span>
                <input ref="searchInput" v-model="searchQuery" type="search" placeholder="搜索任务" aria-label="搜索任务" />
                <kbd aria-hidden="true">/</kbd>
              </label>
              <button class="secondary-button export-button" type="button" @click="exportTaskBackup">导出备份</button>
            </div>
          </div>

          <div v-if="selectionMode" class="bulk-toolbar">
            <span>{{ selectedTaskIds.length ? `已选择 ${selectedTaskIds.length} 项` : '点击任务左侧方框进行选择' }}</span>
            <button type="button" :disabled="!selectedTaskIds.length || bulkProcessing" @click="completeSelectedTasks">批量完成</button>
            <button type="button" :disabled="!selectedTaskIds.length || bulkProcessing" @click="postponeSelectedTasks">延期到明天</button>
            <button type="button" :disabled="!selectedTaskIds.length || bulkProcessing" class="bulk-delete" @click="deleteSelectedTasks">批量删除</button>
            <button type="button" class="bulk-clear" @click="exitSelectionMode">退出选择</button>
          </div>

          <p v-if="pageError" class="error-message page-error" role="alert">{{ pageError }}</p>
          <TransitionGroup name="task-list" tag="div" class="task-list">
            <TaskCard v-for="task in visibleTasks" :key="task.id" :task="task" :now="now" :selected="selectedTaskIds.includes(String(task.id))" :selection-mode="selectionMode" @toggle="toggleTask" @skip="skipTask" @edit="openTaskDialog" @delete="requestTaskDeletion" @snooze="snoozeTask" @enable-reminder="enableTaskReminder" @toggle-subtask="toggleSubtask" @select="toggleTaskSelection" />
            <div v-if="!visibleTasks.length" key="empty-state" class="empty-state">
              <div class="empty-orbit"><span>✓</span></div>
              <h3>{{ searchQuery ? '没有找到匹配的任务' : filter === 'today' ? '今天还没有安排' : filter === 'overdue' ? '没有逾期任务' : filter === 'completed' ? '完成的任务会出现在这里' : '一切都已安排妥当' }}</h3>
              <p>{{ searchQuery ? '试试换个关键词。' : filter === 'today' || filter === 'inbox' ? '添加一项任务，开始规划你的时间。' : '有新的任务时，它会出现在这里。' }}</p>
              <button v-if="!searchQuery && ['today', 'inbox'].includes(filter)" class="secondary-button" type="button" @click="openTaskDialog()">＋ 新建任务</button>
            </div>
          </TransitionGroup>
        </section>
        </template>
      </div>
    </section>

    <Transition name="toast">
      <div v-if="toast" class="toast-message" role="status"><span class="toast-check">✓</span>{{ toast }}</div>
    </Transition>

    <div v-if="activeStrongReminder && (strongReminderSettings.screenShake || strongReminderSettings.redFrame)" class="strong-reminder-overlay" :class="{ 'strong-reminder-red-frame': strongReminderSettings.redFrame }">
      <section class="strong-reminder-alert" role="alert" aria-live="assertive">
        <span class="strong-reminder-mark">!</span>
        <div><strong>{{ activeStrongReminder.title }}</strong><p>{{ activeStrongReminder.body }}</p></div>
        <button type="button" @click="dismissStrongReminder">知道了</button>
      </section>
    </div>

    <div v-if="strongReminderSettingsOpen" class="modal-backdrop permission-help-backdrop" @click.self="strongReminderSettingsOpen = false">
      <section class="task-dialog permission-help-dialog strong-reminder-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="strong-reminder-title">
        <header class="dialog-header">
          <div><span class="dialog-kicker">REMINDER STYLE</span><h2 id="strong-reminder-title">强提醒设置</h2></div>
          <button class="dialog-close" type="button" aria-label="关闭" @click="strongReminderSettingsOpen = false">×</button>
        </header>
        <div class="permission-help-content strong-reminder-options">
          <label class="strong-reminder-option"><input v-model="strongReminderSettings.screenShake" type="checkbox" @change="saveStrongReminderSettings" /><span><strong>屏幕轻微抖动</strong><small>任务到点且页面打开时短暂提示。</small></span></label>
          <label class="strong-reminder-option"><input v-model="strongReminderSettings.redFrame" type="checkbox" @change="saveStrongReminderSettings" /><span><strong>整屏红色边框</strong><small>页面打开时持续显示，点击“知道了”后关闭。</small></span></label>
          <label class="strong-reminder-option"><input v-model="strongReminderSettings.persistentNotification" type="checkbox" @change="saveStrongReminderSettings" /><span><strong>系统通知保持显示</strong><small>{{ isDesktop ? '在支持的系统上，通知会保留到你手动关闭。' : '页面关闭时也适用；支持此选项的系统会等你手动关闭通知。' }}</small></span></label>
          <p v-if="isDesktop" class="permission-help-note">抖动和红色边框只在任务窗口内显示。关闭窗口后，悬浮球仍会提醒你，直到你退出循序。</p>
          <p v-else class="permission-help-note">关闭项目页面后，网页动画无法运行；已开启的后台推送会通过系统通知提醒。浏览器需保持后台运行。</p>
        </div>
        <footer class="dialog-actions permission-help-actions">
          <button class="secondary-button" type="button" @click="Object.assign(strongReminderSettings, { screenShake: false, redFrame: false, persistentNotification: false }); saveStrongReminderSettings()">恢复默认</button>
          <button class="secondary-button" type="button" @click="previewStrongReminder() && (strongReminderSettingsOpen = false)">预览当前效果</button>
          <button class="primary-button" type="button" @click="saveStrongReminderSettings(); strongReminderSettingsOpen = false">保存设置</button>
        </footer>
      </section>
    </div>

    <div v-if="permissionHelpOpen" class="modal-backdrop permission-help-backdrop" @click.self="permissionHelpOpen = false">
      <section class="task-dialog permission-help-dialog" role="dialog" aria-modal="true" aria-labelledby="permission-help-title">
        <header class="dialog-header">
          <div>
            <span class="dialog-kicker">BROWSER PERMISSION</span>
            <h2 id="permission-help-title">允许此网站发送通知</h2>
          </div>
          <button class="dialog-close" type="button" aria-label="关闭" @click="permissionHelpOpen = false">×</button>
        </header>
        <div class="permission-help-content">
          <p>浏览器当前已阻止通知。网页无法替你解除这个权限，需要在浏览器设置中手动改为“允许”。如果你正在使用 Chrome 无痕窗口，通知权限会被强制关闭，设置页也无法开启；请改用普通窗口。</p>
          <ol>
            <li>点击地址栏左侧的网站设置图标。</li>
            <li>打开“网站设置”或“权限”，找到“通知”。</li>
            <li>将通知改为“允许”，然后回到这里重新检查。</li>
          </ol>
          <div class="permission-help-links">
            <a class="secondary-button" :href="permissionSettingsUrl" target="_blank" rel="noopener">打开浏览器通知设置</a>
            <button class="secondary-button permission-settings-copy" type="button" @click="copyPermissionSettingsUrl">复制设置地址</button>
          </div>
        </div>
        <footer class="dialog-actions permission-help-actions">
          <button class="secondary-button" type="button" @click="permissionHelpOpen = false">稍后处理</button>
          <button class="primary-button" type="button" @click="recheckNotificationPermission">我已允许，重新检查</button>
        </footer>
      </section>
    </div>

    <div v-if="pushSetupHelpOpen" class="modal-backdrop permission-help-backdrop" @click.self="pushSetupHelpOpen = false">
      <section class="task-dialog permission-help-dialog" role="dialog" aria-modal="true" aria-labelledby="push-setup-help-title">
        <header class="dialog-header">
          <div>
            <span class="dialog-kicker">BACKGROUND REMINDERS</span>
            <h2 id="push-setup-help-title">此窗口无法开启后台提醒</h2>
          </div>
          <button class="dialog-close" type="button" aria-label="关闭" @click="pushSetupHelpOpen = false">×</button>
        </header>
        <div class="permission-help-content">
          <p>浏览器拒绝了后台推送注册。Chrome 无痕模式会限制通知和后台推送，因此没有可在无痕窗口中打开的权限开关。</p>
          <ol>
            <li>关闭当前无痕窗口，打开普通 Chrome 窗口。</li>
            <li>在普通窗口打开本项目并登录。</li>
            <li>点击“开启后台提醒”，并在浏览器询问时选择“允许”。</li>
          </ol>
          <p class="permission-help-note">继续使用无痕窗口时，只有项目页面保持打开才能检查并提示任务；关闭标签页后不会触发后台提醒。</p>
          <button class="secondary-button" type="button" @click="copyCurrentPageUrl">复制项目地址到普通窗口</button>
        </div>
        <footer class="dialog-actions permission-help-actions">
          <button class="primary-button" type="button" @click="pushSetupHelpOpen = false">知道了</button>
        </footer>
      </section>
    </div>

    <div v-if="pushBackendHelpOpen" class="modal-backdrop permission-help-backdrop" @click.self="pushBackendHelpOpen = false">
      <section class="task-dialog permission-help-dialog" role="dialog" aria-modal="true" aria-labelledby="push-backend-help-title">
        <header class="dialog-header">
          <div>
            <span class="dialog-kicker">提醒说明</span>
            <h2 id="push-backend-help-title">后台提醒暂时不可用</h2>
          </div>
          <button class="dialog-close" type="button" aria-label="关闭" @click="pushBackendHelpOpen = false">×</button>
        </header>
        <div class="permission-help-content">
          <p>浏览器通知权限已允许，但后台提醒服务暂时不可用。这不是你的浏览器设置问题，目前无法通过本页面开启关闭标签页后的提醒。</p>
          <p class="permission-help-note">暂时请保持任务页面打开，页面仍会检查并提示到期任务。服务恢复后再试；在后台提醒成功开启前，关闭标签页不会收到提醒。</p>
        </div>
        <footer class="dialog-actions permission-help-actions">
          <button class="primary-button" type="button" @click="pushBackendHelpOpen = false">知道了</button>
        </footer>
      </section>
    </div>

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
    <TaskActionConfirmationDialog
      :tasks="tasksAwaitingBulkDeletion"
      action="delete"
      @cancel="tasksAwaitingBulkDeletion = []"
      @confirm="confirmBulkTaskDeletion"
    />
    <TaskActionConfirmationDialog
      :task="templateAwaitingDeletion ? { title: templateAwaitingDeletion.name } : null"
      delete-subject="模板"
      action="delete"
      @cancel="templateAwaitingDeletion = null"
      @confirm="confirmTemplateDeletion"
    />

    <TaskEditorDialog :open="taskDialogOpen" :form="taskForm" :templates="templates" :editing-task-id="editingTaskId" :saving="savingTask" :error="formError"
      @close="closeTaskDialog" @submit="saveTask" @apply-template="applyTemplate" @delete-template="deleteTemplate"
      @save-template="saveCurrentAsTemplate" @change-focus-rank="changeFocusRank" @change-reminder="chooseReminder" @change-schedule="handleTaskScheduleChange" />
  </main>
</template>
