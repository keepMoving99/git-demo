<script setup>
import { computed, ref } from 'vue'
import { dateKey, formatDuration, isTaskOverdue } from '../utils/taskDisplay.js'

const props = defineProps({
  tasks: { type: Array, default: () => [] },
  now: { type: Date, required: true },
})

const period = ref('week')
const periodOffset = ref(0)
const PRIORITIES = [
  { key: 'HIGH', label: '高优先级', color: 'var(--danger)' },
  { key: 'MEDIUM', label: '普通', color: 'var(--green)' },
  { key: 'LOW', label: '低优先级', color: '#d6a65e' },
]

function shiftDate(source, amount) {
  const date = new Date(source)
  date.setDate(date.getDate() + amount)
  return date
}

const range = computed(() => {
  const anchor = new Date(props.now)
  if (period.value === 'week') {
    anchor.setDate(anchor.getDate() + periodOffset.value * 7)
    const start = new Date(anchor)
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
    start.setHours(0, 0, 0, 0)
    const end = shiftDate(start, 6)
    end.setHours(23, 59, 59, 999)
    return { start, end }
  }
  anchor.setDate(1)
  anchor.setMonth(anchor.getMonth() + periodOffset.value)
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  const end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0, 23, 59, 59, 999)
  return { start, end }
})

const rangeLabel = computed(() => {
  const format = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric' })
  if (period.value === 'month') {
    return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long' }).format(range.value.start)
  }
  return format.format(range.value.start) + ' — ' + format.format(range.value.end)
})

function isInRange(value) {
  if (!value) return false
  const date = new Date(value)
  return !Number.isNaN(date.getTime()) && date >= range.value.start && date <= range.value.end
}

const createdTasks = computed(() => props.tasks.filter((task) => isInRange(task.createdAt)))
const completedTasks = computed(() => props.tasks.filter((task) =>
  task.completed && !task.skipped && isInRange(task.completedAt)))
const activeTasks = computed(() => props.tasks.filter((task) => !task.completed && !task.skipped))
const overdueCount = computed(() => activeTasks.value.filter((task) => isTaskOverdue(task, props.now)).length)
const completionMinutes = computed(() => completedTasks.value.reduce((sum, task) => sum + (Number(task.estimatedMinutes) || 30), 0))
const completionRate = computed(() => {
  const total = createdTasks.value.length
  const completedFromCohort = createdTasks.value.filter((task) => task.completed && !task.skipped).length
  return total ? Math.round((completedFromCohort / total) * 100) : 0
})

const trendDays = computed(() => {
  const count = period.value === 'week' ? 7 : new Date(range.value.end.getFullYear(), range.value.end.getMonth() + 1, 0).getDate()
  return Array.from({ length: count }, (_, index) => {
    const date = shiftDate(range.value.start, index)
    const key = dateKey(date)
    const created = createdTasks.value.filter((task) => dateKey(task.createdAt) === key).length
    const completed = completedTasks.value.filter((task) => dateKey(task.completedAt) === key).length
    const showLabel = period.value === 'week' || index === 0 || (index + 1) % 5 === 0 || index === count - 1
    return {
      key,
      label: period.value === 'week'
        ? new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(date)
        : showLabel ? String(index + 1) : '',
      accessibleLabel: new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' }).format(date),
      created,
      completed,
    }
  })
})

const trendMax = computed(() => Math.max(1, ...trendDays.value.flatMap((day) => [day.created, day.completed])))

const priorityDistribution = computed(() => PRIORITIES.map((priority) => ({
  ...priority,
  count: activeTasks.value.filter((task) => (task.priority || 'MEDIUM') === priority.key).length,
})))

function countDimensions(getValues) {
  const counts = new Map()
  for (const task of activeTasks.value) {
    for (const value of getValues(task)) {
      if (value) counts.set(value, (counts.get(value) || 0) + 1)
    }
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label, 'zh-CN'))
    .slice(0, 5)
}

const projectDistribution = computed(() => countDimensions((task) => [task.project]))
const tagDistribution = computed(() => countDimensions((task) => task.tags || []))
const dimensionMax = computed(() => Math.max(1, ...projectDistribution.value.map((item) => item.count), ...tagDistribution.value.map((item) => item.count)))
const periodSummary = computed(() => {
  const peak = [...trendDays.value].sort((a, b) => b.completed - a.completed)[0]
  const peakText = peak?.completed
    ? peak.accessibleLabel + '完成最多（' + peak.completed + ' 项）'
    : '本期还没有完成任务'
  return `本${period.value === 'week' ? '周' : '月'}新增 ${createdTasks.value.length} 项，完成 ${completedTasks.value.length} 项，${peakText}。`
})

function changePeriod(value) {
  period.value = value
  periodOffset.value = 0
}
</script>

<template>
  <section class="analytics-section">
    <header class="analytics-heading">
      <div>
        <p class="date-overline">TASK INSIGHTS</p>
        <h2>任务分析</h2>
        <p>看看任务进展、投入和分类分布，找到下一步的重点。</p>
      </div>
      <div class="analytics-period-control">
        <div class="analytics-period-tabs" role="tablist" aria-label="统计周期">
          <button type="button" :class="{ selected: period === 'week' }" @click="changePeriod('week')">周总结</button>
          <button type="button" :class="{ selected: period === 'month' }" @click="changePeriod('month')">月总结</button>
        </div>
        <div class="analytics-range-control">
          <button type="button" aria-label="上一个周期" @click="periodOffset--">‹</button>
          <strong>{{ rangeLabel }}</strong>
          <button type="button" aria-label="下一个周期" :disabled="periodOffset >= 0" @click="periodOffset++">›</button>
        </div>
      </div>
    </header>

    <div class="analytics-summary-grid">
      <article><span>本期新增</span><strong>{{ createdTasks.length }}</strong><small>项任务</small></article>
      <article><span>本期完成</span><strong>{{ completedTasks.length }}</strong><small>项任务</small></article>
      <article><span>本期新增完成率</span><strong>{{ completionRate }}%</strong><small>本期新增任务中已完成的比例</small></article>
      <article><span>完成任务预计投入</span><strong>{{ completedTasks.length ? formatDuration(completionMinutes) : '0分钟' }}</strong><small>按任务预计时长估算</small></article>
    </div>

    <article class="analytics-card analytics-trend-card">
      <header class="analytics-card-heading"><div><h3>新增与完成趋势</h3><p>按任务创建和完成日期统计</p></div><div class="analytics-legend"><span><i class="created-dot"></i>新增</span><span><i class="completed-dot"></i>完成</span></div></header>
      <div class="analytics-chart-scroll">
        <div class="analytics-bar-chart" :class="{ monthly: period === 'month' }" :style="{ '--analytics-day-count': trendDays.length }">
          <div v-for="day in trendDays" :key="day.key" class="analytics-bar-group" :aria-label="`${day.accessibleLabel}：新增 ${day.created} 项，完成 ${day.completed} 项`" :title="`${day.accessibleLabel} · 新增 ${day.created} · 完成 ${day.completed}`">
            <div class="analytics-bars"><span class="analytics-bar created-bar" :style="{ height: `${day.created ? Math.max(6, day.created / trendMax * 100) : 0}%` }"></span><span class="analytics-bar completed-bar" :style="{ height: `${day.completed ? Math.max(6, day.completed / trendMax * 100) : 0}%` }"></span></div>
            <small>{{ day.label }}</small>
          </div>
        </div>
      </div>
      <p class="analytics-summary-note">{{ periodSummary }}</p>
    </article>

    <div class="analytics-breakdown-grid">
      <article class="analytics-card">
        <header class="analytics-card-heading"><div><h3>当前优先级分布</h3><p>未完成任务</p></div></header>
        <div class="analytics-dimension-list">
          <div v-for="item in priorityDistribution" :key="item.key" class="analytics-dimension-row">
            <div class="analytics-dimension-label"><span>{{ item.label }}</span><strong>{{ item.count }}</strong></div>
            <div class="analytics-dimension-track"><span :style="{ width: `${activeTasks.length ? item.count / activeTasks.length * 100 : 0}%`, background: item.color }"></span></div>
          </div>
          <p v-if="!activeTasks.length" class="analytics-empty">目前没有未完成任务。</p>
        </div>
      </article>

      <article class="analytics-card">
        <header class="analytics-card-heading"><div><h3>项目与标签</h3><p>未完成任务中的热门分类</p></div></header>
        <div class="analytics-dimension-columns">
          <section><h4>项目</h4><div v-for="item in projectDistribution" :key="item.label" class="analytics-ranked-row"><span :title="item.label">{{ item.label }}</span><div class="analytics-dimension-track"><span :style="{ width: `${item.count / dimensionMax * 100}%` }"></span></div><strong>{{ item.count }}</strong></div><p v-if="!projectDistribution.length" class="analytics-empty">暂无项目分类。</p></section>
          <section><h4>标签</h4><div v-for="item in tagDistribution" :key="item.label" class="analytics-ranked-row"><span :title="item.label">#{{ item.label }}</span><div class="analytics-dimension-track"><span :style="{ width: `${item.count / dimensionMax * 100}%` }"></span></div><strong>{{ item.count }}</strong></div><p v-if="!tagDistribution.length" class="analytics-empty">暂无标签分类。</p></section>
        </div>
        <p class="analytics-overdue-note">当前逾期任务：<strong>{{ overdueCount }}</strong> 项</p>
      </article>
    </div>
  </section>
</template>
