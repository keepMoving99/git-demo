const CHINESE_DIGITS = {
  零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5,
  六: 6, 七: 7, 八: 8, 九: 9,
}

const NUMBER_PATTERN = '\\d+(?:\\.\\d+)?|[零〇一二两三四五六七八九十]+'

function parseNumber(value) {
  if (!value) return 0
  if (value === '半') return 0.5
  if (/^\d+(?:\.\d+)?$/.test(value)) return Number(value)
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
  const periodPattern = '(凌晨|清晨|早上|上午|中午|下午|傍晚|晚上|夜里|夜间)?'
  const colon = text.match(new RegExp(periodPattern + '\\s*(\\d{1,2})\\s*:\\s*(\\d{1,2})'))
  if (colon) {
    return {
      match: colon[0],
      index: colon.index,
      period: colon[1] || '',
      hour: Number(colon[2]),
      minute: Number(colon[3]),
    }
  }

  const point = text.match(new RegExp(
    periodPattern + '\\s*(\\d{1,2}|[零〇一二两三四五六七八九十]+)\\s*(?:点|时)(?:钟|整)?'
      + '(?:\\s*(半|一刻|三刻|\\d{1,2}|[零〇一二两三四五六七八九十]+)\\s*分?)?',
  ))
  if (!point) return null
  const minuteToken = point[3]
  return {
    match: point[0],
    index: point.index,
    period: point[1] || '',
    hour: parseNumber(point[2]),
    minute: minuteToken === '半' ? 30 : minuteToken === '一刻' ? 15 : minuteToken === '三刻' ? 45 : parseNumber(minuteToken),
  }
}

function normalizeClock(hour, minute, period) {
  if (hour < 0 || hour > 24 || minute < 0 || minute > 59 || (hour === 24 && minute !== 0)) return null
  let nextDay = hour === 24
  if (period === '下午' || period === '傍晚' || period === '晚上' || period === '夜里' || period === '夜间') {
    if (hour < 12) hour += 12
    else if (hour === 12) {
      hour = 0
      nextDay = true
    }
  } else if (period === '中午' && hour < 11) {
    hour += 12
  } else if (period === '凌晨' && hour === 12) {
    hour = 0
  } else if ((period === '清晨' || period === '早上' || period === '上午') && hour === 12) {
    hour = 0
  }
  return { hour: hour === 24 ? 0 : hour, minute, nextDay }
}

function weekdayDate(today, weekday, nextWeek) {
  const mondayOffset = (today.getDay() + 6) % 7
  const monday = new Date(today)
  monday.setDate(monday.getDate() - mondayOffset + (nextWeek ? 7 : 0))
  monday.setDate(monday.getDate() + weekday)
  return monday
}

function validDate(year, month, day) {
  const value = new Date(year, month - 1, day)
  return value.getFullYear() === year && value.getMonth() === month - 1 && value.getDate() === day
    ? value
    : null
}

function durationMinutes(value) {
  if (value === '一刻钟') return 15
  if (value === '半小时') return 30
  const hoursAndMinutes = value.match(new RegExp('(' + NUMBER_PATTERN + ')\\s*小时(?:\\s*(半|' + NUMBER_PATTERN + ')\\s*(?:分钟|分)?)?'))
  if (hoursAndMinutes) {
    return parseNumber(hoursAndMinutes[1]) * 60 + (hoursAndMinutes[2] === '半' ? 30 : parseNumber(hoursAndMinutes[2]))
  }
  const hoursAndHalf = value.match(new RegExp('(' + NUMBER_PATTERN + ')\\s*小时半'))
  if (hoursAndHalf) return parseNumber(hoursAndHalf[1]) * 60 + 30
  const minutes = value.match(new RegExp('(' + NUMBER_PATTERN + ')\\s*(分钟|分|钟头)'))
  if (minutes) return parseNumber(minutes[1]) * (minutes[2] === '钟头' ? 60 : 1)
  return 0
}

export function parseQuickCapture(source, now = new Date()) {
  let title = String(source || '').normalize('NFKC').trim()
  const parsed = {
    title,
    project: null,
    tags: [],
    plannedDate: null,
    startAt: null,
    dueAt: null,
    reminderAt: null,
    estimatedMinutes: 30,
    estimatedMinutesSpecified: false,
    recurrenceRule: null,
    priority: 'MEDIUM',
    reminderRequested: false,
  }
  const remove = (pattern) => {
    const match = title.match(pattern)
    if (!match) return null
    title = title.replace(match[0], ' ').replace(/\s+/g, ' ').trim()
    return match
  }

  parsed.tags = [...title.matchAll(/#([\u4e00-\u9fa5A-Za-z0-9_-]+)/g)].map((match) => match[1]).slice(0, 12)
  title = title.replace(/#[\u4e00-\u9fa5A-Za-z0-9_-]+/g, ' ')
  const project = title.match(/@([\u4e00-\u9fa5A-Za-z0-9_-]+)/)
  if (project) {
    parsed.project = project[1]
    title = title.replace(project[0], ' ')
  }
  title = title.replace(/\s+/g, ' ').trim()

  const recurrenceWeekday = remove(/每(?:周|星期)([一二三四五六日天])/)
  const biweeklyWeekday = recurrenceWeekday ? null : remove(/隔周([一二三四五六日天])/)
  const recurrenceWeekend = recurrenceWeekday || biweeklyWeekday ? null : remove(/每(?:个)?周末/)
  let recurringWeekday = null
  if (recurrenceWeekday) {
    parsed.recurrenceRule = 'WEEKLY'
    recurringWeekday = recurrenceWeekday[1]
  } else if (biweeklyWeekday) {
    parsed.recurrenceRule = 'BIWEEKLY'
    recurringWeekday = biweeklyWeekday[1]
  } else if (recurrenceWeekend) {
    parsed.recurrenceRule = 'WEEKLY'
  } else {
    const recurrencePatterns = [
      [/每个工作日|每周工作日|工作日重复/, 'WEEKDAYS'],
      [/每两周|隔周/, 'BIWEEKLY'],
      [/每天|每日/, 'DAILY'],
      [/每周|每星期/, 'WEEKLY'],
      [/每月/, 'MONTHLY'],
      [/每年/, 'YEARLY'],
    ]
    for (const [pattern, rule] of recurrencePatterns) {
      if (remove(pattern)) {
        parsed.recurrenceRule = rule
        break
      }
    }
  }

  let date = startOfDay(now)
  let dateSpecified = false
  let weekdayTarget = recurringWeekday
    ? { day: { 一: 0, 二: 1, 三: 2, 四: 3, 五: 4, 六: 5, 日: 6, 天: 6 }[recurringWeekday], nextWeek: false }
    : recurrenceWeekend ? { day: 5, nextWeek: false } : null
  if (weekdayTarget) dateSpecified = true

  const weekdayNames = { 一: 0, 二: 1, 三: 2, 四: 3, 五: 4, 六: 5, 日: 6, 天: 6 }
  const nextWeekday = remove(/下(?:个)?(?:周|星期)([一二三四五六日天])/)
  if (nextWeekday) {
    weekdayTarget = { day: weekdayNames[nextWeekday[1]], nextWeek: true }
    dateSpecified = true
  } else if (!weekdayTarget) {
    const weekday = remove(/(?:本周|这周|本星期|这星期|周|星期)([一二三四五六日天])/)
    if (weekday) {
      weekdayTarget = { day: weekdayNames[weekday[1]], nextWeek: false }
      dateSpecified = true
    }
  }

  if (!weekdayTarget) {
    const weekend = remove(/(下周末|下星期末|周末|星期末)/)
    if (weekend) {
      weekdayTarget = { day: 5, nextWeek: weekend[1].startsWith('下') }
      dateSpecified = true
    }
  }

  let implicitPeriod = ''
  const daypartDate = remove(/明早|明晨|明晚|明夜|明中午|今早|今晨|今晚|今夜|今中午|今下午/)
  if (daypartDate) {
    const token = daypartDate[0]
    if (token.startsWith('明')) {
      date.setDate(date.getDate() + 1)
      dateSpecified = true
    } else {
      dateSpecified = true
    }
    const part = token.slice(1)
    implicitPeriod = part.includes('晚') || part.includes('夜') ? '晚上'
      : part.includes('中午') ? '中午'
        : part.includes('下午') ? '下午'
          : part.includes('早') || part.includes('晨') ? '早上'
            : ''
  }

  if (!weekdayTarget) {
    const isoDate = remove(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
    const chineseDate = isoDate ? null : remove(/(?:(\d{4})年)?\s*(\d{1,2})月\s*(\d{1,2})[日号]/)
    if (isoDate) {
      const parsedDate = validDate(Number(isoDate[1]), Number(isoDate[2]), Number(isoDate[3]))
      if (parsedDate) {
        date = parsedDate
        dateSpecified = true
      } else {
        title = (isoDate[0] + ' ' + title).trim()
      }
    } else if (chineseDate) {
      const year = chineseDate[1] ? Number(chineseDate[1]) : now.getFullYear()
      const month = Number(chineseDate[2])
      const day = Number(chineseDate[3])
      let parsedDate = validDate(year, month, day)
      if (parsedDate && !chineseDate[1] && parsedDate < startOfDay(now)) {
        parsedDate = validDate(year + 1, month, day)
      }
      if (parsedDate) {
        date = parsedDate
        dateSpecified = true
      } else {
        title = (chineseDate[0] + ' ' + title).trim()
      }
    } else {
      const relativeDays = remove(new RegExp('(' + NUMBER_PATTERN + ')天(?:后|之后|以后)'))
      const nextMonthDate = remove(/下个月(\d{1,2})[日号]/)
      if (relativeDays) {
        date.setDate(date.getDate() + parseNumber(relativeDays[1]))
        dateSpecified = true
      } else if (remove(/大后天/)) {
        date.setDate(date.getDate() + 3)
        dateSpecified = true
      } else if (remove(/后天/)) {
        date.setDate(date.getDate() + 2)
        dateSpecified = true
      } else if (remove(/明天|明日/)) {
        date.setDate(date.getDate() + 1)
        dateSpecified = true
      } else if (remove(/今天|今日/)) {
        dateSpecified = true
      } else if (nextMonthDate) {
        date.setMonth(date.getMonth() + 1, 1)
        date.setDate(Math.min(Number(nextMonthDate[1]), new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()))
        dateSpecified = true
      } else {
        const endOfMonth = remove(/下个月月底|这个月底|本月底|月底/)
        if (endOfMonth) {
          if (endOfMonth[0].startsWith('下个月')) date.setMonth(date.getMonth() + 1, 1)
          date.setDate(new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate())
          dateSpecified = true
        }
      }
    }
  }

  if (dateSpecified) {
    const standalonePeriod = remove(/凌晨|清晨|早上|上午|中午|下午|傍晚|晚上|夜里|夜间/)
    if (standalonePeriod) implicitPeriod = standalonePeriod[0]
  }

  let doNotRemind = Boolean(remove(/不用提醒(?:我)?|不要提醒(?:我)?|不提醒(?:我)?|别提醒(?:我)?|无需提醒/))
  const reminderPhrase = remove(/(?:到时|记得)?提醒(?:我)?(?:一下)?|通知我/)
  const deadlineHint = Boolean(remove(/截止时间|截止|截至|最晚|之前完成|之前提交/))
  const relativeTime = remove(new RegExp(
    '(一刻钟|半小时|(?:' + NUMBER_PATTERN + ')\\s*小时(?:\\s*(?:半|' + NUMBER_PATTERN + ')\\s*(?:分钟|分)?)?|(?:'
      + NUMBER_PATTERN + ')\\s*(?:分钟|分))(?:后|之后|以后)',
  ))
  const clock = relativeTime ? null : parseClock(title)
  let scheduled = null

  if (relativeTime) {
    const minutes = durationMinutes(relativeTime[1])
    if (minutes > 0) {
      scheduled = new Date(now)
      scheduled.setMinutes(scheduled.getMinutes() + minutes)
    }
  } else if (clock) {
    const normalized = normalizeClock(clock.hour, clock.minute, clock.period || implicitPeriod)
    if (normalized) {
      const afterClock = title.slice(clock.index + clock.match.length)
      const hasDeadlineSuffix = /^\s*(?:之前|前)/.test(afterClock)
      const deadline = deadlineHint || hasDeadlineSuffix
      const prefix = title.slice(0, clock.index)
      const suffix = hasDeadlineSuffix
        ? afterClock.replace(/^\s*(?:之前|前)/, ' ')
        : afterClock
      title = prefix + ' ' + suffix
      if (weekdayTarget) {
        date = weekdayDate(date, weekdayTarget.day, weekdayTarget.nextWeek)
        const candidate = new Date(date)
        candidate.setHours(normalized.hour, normalized.minute, 0, 0)
        if (!weekdayTarget.nextWeek && candidate <= now) date.setDate(date.getDate() + 7)
      } else if (!dateSpecified) {
        const candidate = new Date(date)
        candidate.setHours(normalized.hour, normalized.minute, 0, 0)
        if (!normalized.nextDay && candidate <= now) date.setDate(date.getDate() + 1)
      }
      scheduled = new Date(date)
      scheduled.setHours(normalized.hour, normalized.minute, 0, 0)
      if (normalized.nextDay) scheduled.setDate(scheduled.getDate() + 1)
      if (deadline) parsed.dueAt = localDateTime(scheduled)
      else parsed.startAt = localDateTime(scheduled)
      parsed.plannedDate = dateKey(scheduled)
    }
  }

  if (scheduled) {
    if (deadlineHint) parsed.dueAt = localDateTime(scheduled)
    else if (!parsed.dueAt) parsed.startAt = localDateTime(scheduled)
    parsed.plannedDate = dateKey(scheduled)
    parsed.reminderAt = doNotRemind ? null : localDateTime(scheduled)
  }

  const duration = remove(new RegExp(
    '半小时|(?:' + NUMBER_PATTERN + ')\\s*小时半?|(?:' + NUMBER_PATTERN + ')\\s*(?:分钟|分|钟头)',
  ))
  if (duration) {
    parsed.estimatedMinutes = Math.min(1440, Math.max(5, durationMinutes(duration[0])))
    parsed.estimatedMinutesSpecified = true
  }

  if (remove(/高优先级|优先级高|优先处理|重要任务|很重要/)) parsed.priority = 'HIGH'
  else if (remove(/低优先级|优先级低|不着急/)) parsed.priority = 'LOW'

  if (weekdayTarget && !parsed.plannedDate) {
    const planned = weekdayDate(date, weekdayTarget.day, weekdayTarget.nextWeek)
    if (!weekdayTarget.nextWeek && planned < startOfDay(now)) planned.setDate(planned.getDate() + 7)
    parsed.plannedDate = dateKey(planned)
  }
  if (!parsed.plannedDate && dateSpecified) parsed.plannedDate = dateKey(date)
  if (parsed.recurrenceRule && !parsed.plannedDate) parsed.plannedDate = dateKey(startOfDay(now))

  title = title.replace(/^\s*(?:请帮我|帮我|请|记得|安排)\s*/, ' ')
  parsed.reminderRequested = Boolean(reminderPhrase) || Boolean((parsed.startAt || parsed.dueAt) && parsed.reminderAt)
  parsed.title = title.replace(/^[\s,，:：;；\-]+|[\s,，:：;；\-]+$/g, '').replace(/\s+/g, ' ').trim()
  if (doNotRemind) parsed.reminderRequested = false
  return parsed
}
