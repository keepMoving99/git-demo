const CHINESE_DIGITS = {
  零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5,
  六: 6, 七: 7, 八: 8, 九: 9,
}

function parseNumber(value) {
  if (!value) return 0
  if (/^\d+$/.test(value)) return Number(value)
  let total = 0
  let current = 0
  for (const character of value) {
    if (character === '十') {
      total += (current || 1) * 10
      current = 0
    } else {
      current = CHINESE_DIGITS[character] ?? 0
    }
  }
  return total + current
}

function dateKey(value) {
  const pad = (part) => String(part).padStart(2, '0')
  return value.getFullYear() + '-' + pad(value.getMonth() + 1) + '-' + pad(value.getDate())
}

function localDateTime(value) {
  const pad = (part) => String(part).padStart(2, '0')
  return dateKey(value) + 'T' + pad(value.getHours()) + ':' + pad(value.getMinutes())
}

function startOfDay(value) {
  const date = new Date(value)
  date.setHours(0, 0, 0, 0)
  return date
}

function parseClock(text) {
  const colon = text.match(/(凌晨|早上|上午|中午|下午|晚上)?\s*(\d{1,2})\s*:\s*(\d{0,2})/)
  if (colon) {
    return {
      match: colon[0],
      period: colon[1] || '',
      hour: Number(colon[2]),
      minute: colon[3] ? Number(colon[3]) : 0,
    }
  }

  const point = text.match(/(凌晨|早上|上午|中午|下午|晚上)?\s*(\d{1,2}|[零〇一二两三四五六七八九十]+)\s*(?:点|时)(?:\s*(半|\d{1,2}|[零〇一二两三四五六七八九十]+)\s*分?)?/)
  if (!point) return null
  return {
    match: point[0],
    period: point[1] || '',
    hour: parseNumber(point[2]),
    minute: point[3] === '半' ? 30 : parseNumber(point[3]),
  }
}

function normalizeClock(hour, minute, period) {
  if (hour < 0 || hour > 24 || minute < 0 || minute > 59 || (hour === 24 && minute !== 0)) return null
  if (period === '下午' || period === '晚上') {
    if (hour < 12) hour += 12
  } else if (period === '中午' && hour < 11) {
    hour += 12
  } else if (period === '凌晨' && hour === 12) {
    hour = 0
  } else if ((period === '早上' || period === '上午') && hour === 12) {
    hour = 0
  }
  return { hour: hour === 24 ? 0 : hour, minute, nextDay: hour === 24 }
}

function weekdayDate(today, weekday, nextWeek) {
  const mondayOffset = (today.getDay() + 6) % 7
  const monday = new Date(today)
  monday.setDate(monday.getDate() - mondayOffset + (nextWeek ? 7 : 0))
  monday.setDate(monday.getDate() + weekday)
  return monday
}

export function parseQuickCapture(source, now = new Date()) {
  let title = String(source || '').trim()
  const parsed = {
    title,
    project: null,
    tags: [],
    plannedDate: null,
    startAt: null,
    dueAt: null,
    reminderAt: null,
    estimatedMinutes: 30,
    recurrenceRule: null,
    priority: 'MEDIUM',
    reminderRequested: false,
  }
  const remove = (pattern) => {
    const match = title.match(pattern)
    if (!match) return null
    title = title.replace(match[0], ' ').trim()
    return match
  }

  parsed.tags = [...title.matchAll(/#([\u4e00-\u9fa5A-Za-z0-9_-]+)/g)].map((match) => match[1]).slice(0, 12)
  title = title.replace(/#[\u4e00-\u9fa5A-Za-z0-9_-]+/g, ' ').trim()
  const project = title.match(/@([\u4e00-\u9fa5A-Za-z0-9_-]+)/)
  if (project) {
    parsed.project = project[1]
    title = title.replace(project[0], ' ').trim()
  }

  const recurrencePatterns = [
    [/每个工作日|工作日重复/, 'WEEKDAYS'],
    [/每两周/, 'BIWEEKLY'],
    [/每天|每日/, 'DAILY'],
    [/每周/, 'WEEKLY'],
    [/每月/, 'MONTHLY'],
    [/每年/, 'YEARLY'],
  ]
  for (const [pattern, rule] of recurrencePatterns) {
    if (remove(pattern)) {
      parsed.recurrenceRule = rule
      break
    }
  }

  let date = startOfDay(now)
  let dateSpecified = false
  let weekdayTarget = null
  const nextWeekday = remove(/下周([一二三四五六日天])/)
  if (nextWeekday) {
    weekdayTarget = { day: { 一: 0, 二: 1, 三: 2, 四: 3, 五: 4, 六: 5, 日: 6, 天: 6 }[nextWeekday[1]], nextWeek: true }
    dateSpecified = true
  } else {
    const weekday = remove(/(?:本周|这周|周)([一二三四五六日天])/)
    if (weekday) {
      weekdayTarget = { day: { 一: 0, 二: 1, 三: 2, 四: 3, 五: 4, 六: 5, 日: 6, 天: 6 }[weekday[1]], nextWeek: false }
      dateSpecified = true
    } else {
      const monthDay = remove(/(\d{1,2})月(\d{1,2})日/)
      const relativeDays = remove(/(\d+|[一二两三四五六七八九十]+)天后/)
      if (monthDay) {
        const year = now.getFullYear()
        date.setFullYear(year, Number(monthDay[1]) - 1, Number(monthDay[2]))
        if (date < startOfDay(now)) date.setFullYear(year + 1)
        dateSpecified = true
      } else if (relativeDays) {
        date.setDate(date.getDate() + parseNumber(relativeDays[1]))
        dateSpecified = true
      } else if (remove(/大后天/)) {
        date.setDate(date.getDate() + 3)
        dateSpecified = true
      } else if (remove(/后天/)) {
        date.setDate(date.getDate() + 2)
        dateSpecified = true
      } else if (remove(/明天/)) {
        date.setDate(date.getDate() + 1)
        dateSpecified = true
      } else if (remove(/今天|今日/)) {
        dateSpecified = true
      }
    }
  }

  const duration = remove(/(\d+|[一二两三四五六七八九十]+)\s*小时(?:\s*(\d+)\s*分钟?)?|((\d+|[一二两三四五六七八九十]+)\s*(分钟|分|钟头))/)
  if (duration) {
    const hours = duration[1] ? parseNumber(duration[1]) : 0
    const extraMinutes = duration[2] ? Number(duration[2]) : 0
    const standaloneMinutes = duration[4] ? parseNumber(duration[4]) * (duration[5] === '钟头' ? 60 : 1) : 0
    parsed.estimatedMinutes = Math.min(1440, Math.max(5, hours * 60 + extraMinutes + standaloneMinutes))
  }

  if (remove(/高优先级|优先级高/)) parsed.priority = 'HIGH'
  else if (remove(/低优先级|优先级低/)) parsed.priority = 'LOW'

  const doNotRemind = Boolean(remove(/不用提醒(?:我)?|不要提醒(?:我)?|不提醒(?:我)?/))
  const reminderPhrase = remove(/提醒我(?:一下)?|提醒一下|提醒/)
  const clock = parseClock(title)
  if (clock) {
    const normalized = normalizeClock(clock.hour, clock.minute, clock.period)
    if (normalized) {
      title = title.replace(clock.match, ' ').trim()
      if (weekdayTarget) {
        date = weekdayDate(date, weekdayTarget.day, weekdayTarget.nextWeek)
        if (!weekdayTarget.nextWeek && dateKey(date) === dateKey(now)) {
          const candidate = new Date(date)
          candidate.setHours(normalized.hour, normalized.minute, 0, 0)
          if (candidate <= now) date.setDate(date.getDate() + 7)
        }
      } else if (!dateSpecified) {
        const candidate = new Date(date)
        candidate.setHours(normalized.hour, normalized.minute, 0, 0)
        if (!normalized.nextDay && candidate <= now) date.setDate(date.getDate() + 1)
      }
      const scheduled = new Date(date)
      scheduled.setHours(normalized.hour, normalized.minute, 0, 0)
      if (normalized.nextDay) scheduled.setDate(scheduled.getDate() + 1)
      parsed.plannedDate = dateKey(scheduled)
      parsed.startAt = localDateTime(scheduled)
      parsed.reminderAt = doNotRemind ? null : parsed.startAt
    }
  }

  if (!parsed.plannedDate && dateSpecified) parsed.plannedDate = dateKey(weekdayTarget ? weekdayDate(date, weekdayTarget.day, weekdayTarget.nextWeek) : date)
  if (parsed.recurrenceRule && !parsed.plannedDate) parsed.plannedDate = dateKey(startOfDay(now))
  parsed.reminderRequested = Boolean(reminderPhrase) || Boolean(parsed.startAt && parsed.reminderAt)
  parsed.title = title.replace(/^[\s,，:：;；\-]+|[\s,，:：;；\-]+$/g, '').replace(/\s+/g, ' ').trim()
  return parsed
}
