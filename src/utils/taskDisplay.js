export function dateKey(value) {
  const date = value instanceof Date ? value : new Date(value)
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

export function endOfToday(value) {
  const date = new Date(value)
  date.setHours(23, 59, 59, 999)
  return date
}

export function formatDateTime(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(value))
}

export function formatLongDate(value) {
  return new Intl.DateTimeFormat('zh-CN', { weekday: 'long', month: 'long', day: 'numeric' }).format(value)
}

export function formatDuration(minutes) {
  const value = Number(minutes) || 30
  return value >= 60 ? (value % 60 ? Math.floor(value / 60) + '小时' + value % 60 + '分' : value / 60 + '小时') : value + '分钟'
}

export function dateLabel(value) {
  if (!value) return ''
  const date = new Date(value + 'T00:00:00')
  return new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric' }).format(date)
}

export function localDateTime(date) {
  const pad = (value) => String(value).padStart(2, '0')
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
    + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes())
}

export function inputDateTime(value) {
  return value ? String(value).slice(0, 16) : ''
}

export function isTaskForToday(task, todayKey) {
  return task.plannedDate === todayKey
    || [task.startAt, task.dueAt].some((value) => value && dateKey(value) === todayKey)
}

export function formatTaskDue(task, now) {
  const todayKey = dateKey(now)
  if (task.skipped) return '本次已跳过'
  if (task.completed) return '已完成'
  if (!task.dueAt) return task.startAt ? '开始于 ' + formatDateTime(task.startAt) : '未安排时间'
  const due = new Date(task.dueAt)
  if (due < now) return '已逾期 · ' + formatDateTime(task.dueAt)
  if (dateKey(due) === todayKey) {
    return '今天 ' + new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(due)
  }
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  if (dateKey(due) === dateKey(tomorrow)) {
    return '明天 ' + new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }).format(due)
  }
  return formatDateTime(task.dueAt)
}

export function recurrenceLabel(rule) {
  return ({ DAILY: '每天', WEEKDAYS: '每个工作日', WEEKLY: '每周', BIWEEKLY: '每两周', MONTHLY: '每月', YEARLY: '每年' })[rule] || ''
}

export function isTaskOverdue(task, now) {
  return !task.completed && !task.skipped && task.dueAt && new Date(task.dueAt) < now
}

export function taskHasStarted(task, now) {
  return !task.completed && !task.skipped
    && (Boolean(task.startedAt) || Boolean(task.startAt && new Date(task.startAt) <= now))
}
