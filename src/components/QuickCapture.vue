<script setup>
import { computed, useId } from 'vue'
import { parseQuickCapture } from '../utils/quickCaptureParser.js'
import { dateLabel, formatDateTime, recurrenceLabel } from '../utils/taskDisplay.js'

const props = defineProps({
  modelValue: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue', 'submit'])
const inputId = useId()
const helperText = computed(() => {
  if (!props.modelValue.trim()) return '试试：10分钟后提醒我喝水、下周五15:30交报告、每周一晨跑；也可加 #标签 和 @项目'
  const parsed = parseQuickCapture(props.modelValue)
  const summary = []
  if (parsed.startAt) {
    summary.push('开始 ' + formatDateTime(parsed.startAt))
    summary.push(parsed.reminderAt ? '到时提醒' : '不发送提醒')
  } else if (parsed.dueAt) {
    summary.push('截止 ' + formatDateTime(parsed.dueAt))
    summary.push(parsed.reminderAt ? '到时提醒' : '不发送提醒')
  } else if (parsed.plannedDate) {
    summary.push('加入 ' + dateLabel(parsed.plannedDate) + ' 计划')
  }
  if (parsed.estimatedMinutesSpecified) summary.push('预计 ' + parsed.estimatedMinutes + ' 分钟')
  if (parsed.recurrenceRule) summary.push(recurrenceLabel(parsed.recurrenceRule))
  if (parsed.priority === 'HIGH') summary.push('高优先级')
  if (parsed.project) summary.push('项目 ' + parsed.project)
  if (parsed.tags.length) summary.push('标签 ' + parsed.tags.join('、'))
  if (parsed.reminderRequested && !parsed.startAt && !parsed.dueAt) {
    summary.push('补充时间后即可安排提醒')
  }
  return summary.length ? '识别结果：' + summary.join(' · ') : '将作为普通任务收集，可稍后再补充时间和提醒'
})
</script>

<template>
  <form class="quick-capture" @submit.prevent="emit('submit')">
    <span class="quick-capture-mark" aria-hidden="true">＋</span>
    <div class="capture-copy">
      <label :for="inputId">快速收集</label>
      <input
        :id="inputId"
        :value="modelValue"
        :aria-describedby="inputId + '-hint'"
        maxlength="500"
        placeholder="例如：十分钟后提醒我喝水，或下周五下午三点前交报告"
        @input="emit('update:modelValue', $event.target.value)"
      />
      <small :id="inputId + '-hint'">{{ helperText }}</small>
    </div>
    <button class="primary-button" type="submit" :disabled="disabled">{{ disabled ? '收集中…' : '收集' }}</button>
  </form>
</template>

<style scoped>
.quick-capture {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: 13px;
  margin-bottom: 20px;
  padding: 14px 16px;
  border: 1px solid #d9e6dc;
  border-radius: 17px;
  background: linear-gradient(110deg, #f0f7f1, #fff 60%);
  box-shadow: var(--surface-shadow);
  transition: border-color .18s ease, box-shadow .18s ease;
}

.quick-capture:focus-within {
  border-color: #78a28b;
  box-shadow: 0 0 0 3px rgb(62 122 94 / 17%), var(--surface-shadow);
}

.quick-capture-mark {
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  border: 1px solid #d4e3d9;
  border-radius: 11px;
  background: #e2efe6;
  color: #32654e;
  font-size: 20px;
  line-height: 1;
}

.capture-copy {
  display: grid;
  min-width: 0;
  gap: 3px;
}

.capture-copy label {
  width: fit-content;
  color: #27463a;
  font-size: 13px;
  font-weight: 700;
}

.capture-copy input {
  width: 100%;
  min-width: 0;
  padding: 4px 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--ink);
  font-size: 14px;
  text-overflow: ellipsis;
}

.capture-copy input::placeholder, .capture-copy small {
  color: #586b60;
}

.capture-copy small {
  font-size: 12px;
  line-height: 1.5;
}

.quick-capture .primary-button {
  min-height: 36px;
  align-self: center;
  white-space: nowrap;
}

@media (max-width: 720px) {
  .quick-capture {
    gap: 8px;
    margin-bottom: 14px;
    padding: 12px 11px;
    border-radius: 14px;
  }

  .quick-capture-mark {
    width: 25px;
    height: 25px;
    border-radius: 8px;
    font-size: 16px;
  }

  .capture-copy input {
    font-size: 16px;
  }

  .quick-capture .primary-button {
    padding: 0 10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .quick-capture { transition: none; }
}
</style>
