<script setup>
import { computed } from 'vue'
import { parseQuickCapture } from '../utils/quickCaptureParser.js'
import { formatDateTime } from '../utils/taskDisplay.js'

const props = defineProps({
  modelValue: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue', 'submit'])
const helperText = computed(() => {
  if (!props.modelValue.trim()) return '支持 今天/明天/周五、下午两点/15:30、30分钟、每周'
  const parsed = parseQuickCapture(props.modelValue)
  if (parsed.startAt) {
    return parsed.reminderAt
      ? '将安排 ' + formatDateTime(parsed.startAt) + ' 开始并提醒'
      : '将安排 ' + formatDateTime(parsed.startAt) + ' 开始（不发送提醒）'
  }
  if (parsed.reminderRequested) return '识别到提醒意图；请补充具体时间，例如“明天下午两点”'
  return '未识别到具体时间，收集后不会自动提醒'
})
</script>

<template>
  <form class="quick-capture" @submit.prevent="emit('submit')">
    <span class="quick-capture-mark" aria-hidden="true">＋</span>
    <input
      :value="modelValue"
      maxlength="500"
      aria-label="快速收集任务"
      placeholder="快速收集一件事，例如：明天下午两点打开音乐听歌 30分钟"
      @input="emit('update:modelValue', $event.target.value)"
    />
    <button class="primary-button" type="submit" :disabled="disabled">{{ disabled ? '收集中…' : '收集' }}</button>
    <small>{{ helperText }}</small>
  </form>
</template>
