<script setup>
import { computed } from 'vue'
import {
  dateLabel,
  formatDateTime,
  formatDuration,
  formatTaskDue,
  isTaskOverdue,
  recurrenceLabel,
  taskHasStarted,
} from '../utils/taskDisplay.js'

const props = defineProps({
  task: { type: Object, required: true },
  now: { type: Date, required: true },
  selected: { type: Boolean, default: false },
  selectionMode: { type: Boolean, default: false },
})

const emit = defineEmits(['toggle', 'skip', 'edit', 'delete', 'snooze', 'enable-reminder', 'toggle-subtask', 'select'])

const overdue = computed(() => isTaskOverdue(props.task, props.now))
const started = computed(() => taskHasStarted(props.task, props.now))
const dueLabel = computed(() => formatTaskDue(props.task, props.now))
</script>

<template>
  <article class="task-card" :class="{ completed: task.completed, skipped: task.skipped, overdue, selected }">
    <label v-if="selectionMode" class="task-select" title="加入批量操作"><input type="checkbox" :checked="selected" :aria-label="'加入批量操作：' + task.title" @change="emit('select', task.id)" /><span></span></label>
    <button class="task-check" :class="{ checked: task.completed }" type="button" :aria-label="task.completed ? '标记为未完成' : '标记为已完成'" @click="emit('toggle', task)">
      <Transition name="task-checkmark">
        <span v-if="task.completed" aria-hidden="true">✓</span>
      </Transition>
    </button>
    <div class="task-main">
      <div class="task-title-row">
        <h3>{{ task.title }}</h3>
        <span v-if="task.startAt && !task.completed" class="started-badge" :class="{ active: started }">{{ started ? '进行中' : '待开始' }}</span>
        <span v-if="task.focusRank" class="focus-badge">重点 {{ task.focusRank }}</span>
        <span class="priority-badge" :class="'priority-' + (task.priority || 'MEDIUM').toLowerCase()">
          <i></i>{{ task.priority === 'HIGH' ? '高优先级' : task.priority === 'LOW' ? '低优先级' : '普通' }}
        </span>
      </div>
      <p v-if="task.description" class="task-description">{{ task.description }}</p>
      <div v-if="task.project || task.tags?.length" class="task-categories">
        <span v-if="task.project" class="project-chip">{{ task.project }}</span>
        <span v-for="tag in task.tags || []" :key="tag" class="tag-chip"># {{ tag }}</span>
      </div>
      <ul v-if="task.subtasks?.length" class="task-subtasks" aria-label="子任务清单">
        <li v-for="item in task.subtasks" :key="item.id">
          <label><input type="checkbox" :checked="item.completed" :aria-label="item.title" @change="emit('toggle-subtask', task, item.id)" /><span :class="{ done: item.completed }">{{ item.title }}</span></label>
        </li>
      </ul>
      <div class="task-meta">
        <span class="task-due" :class="{ 'due-alert': overdue, 'due-done': task.completed }"><span class="meta-symbol">◷</span>{{ dueLabel }}</span>
        <span v-if="task.plannedDate" class="plan-meta">计划 {{ dateLabel(task.plannedDate) }}</span>
        <span class="estimate-meta">约 {{ formatDuration(task.estimatedMinutes) }}</span>
        <span v-if="task.recurrenceRule" class="repeat-meta">↻ {{ recurrenceLabel(task.recurrenceRule) }}</span>
        <span v-if="task.startAt && task.dueAt" class="range-meta">{{ formatDateTime(task.startAt) }} — {{ formatDateTime(task.dueAt) }}</span>
        <span v-if="task.reminderAt && !task.completed" class="reminder-meta" title="已设置提醒">♧ {{ formatDateTime(task.reminderAt) }}</span>
        <button v-else-if="(task.startAt || task.dueAt) && !task.completed" class="reminder-meta reminder-enable" type="button" title="按任务时间开启提醒" @click="emit('enable-reminder', task)">♧ 设置提醒</button>
      </div>
    </div>
    <div class="task-actions">
      <details v-if="task.reminderAt && !task.completed" class="snooze-menu">
        <summary class="icon-button" title="稍后提醒" aria-label="稍后提醒">◷</summary>
        <div class="snooze-options">
          <button type="button" @click="emit('snooze', task, 10)">10 分钟后</button>
          <button type="button" @click="emit('snooze', task, 60)">1 小时后</button>
          <button type="button" @click="emit('snooze', task, 1440)">明天</button>
        </div>
      </details>
      <button v-if="task.recurrenceRule && !task.completed" class="icon-button skip-action" type="button" aria-label="跳过本次" title="跳过本次并安排下一次" @click="emit('skip', task)">↷</button>
      <button class="icon-button" type="button" aria-label="编辑任务" title="编辑" @click="emit('edit', task)">✎</button>
      <button class="icon-button delete-action" type="button" aria-label="删除任务" title="删除" @click="emit('delete', task)">×</button>
    </div>
  </article>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .task-checkmark-enter-active {
    transition: transform .24s cubic-bezier(.2, .85, .32, 1.45), opacity .16s ease;
  }

  .task-checkmark-enter-from {
    transform: scale(.55);
    opacity: 0;
  }
}

.reminder-enable {
  padding: 0;
  border: 0;
  background: transparent;
  color: #286854;
  font: inherit;
  cursor: pointer;
}

.reminder-enable:hover {
  text-decoration: underline;
}
</style>
