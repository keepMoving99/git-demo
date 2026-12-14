<script setup>
import { computed, useId } from 'vue'
import { parseQuickCapture } from '../utils/quickCaptureParser.js'
import { formatDateTime } from '../utils/taskDisplay.js'

const props = defineProps({
  modelValue: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue', 'submit'])
const inputId = useId()
const helperText = computed(() => {
  if (!props.modelValue.trim()) return '支持 明天/周五、下午两点/15:30、30分钟、每周、#标签、@项目'
  const parsed = parseQuickCapture(props.modelValue)
  const categories = [parsed.project && '项目 ' + parsed.project, parsed.tags.length && '标签 ' + parsed.tags.join('、')].filter(Boolean).join(' · ')
  if (parsed.startAt) {
    const timing = parsed.reminderAt
      ? '将安排 ' + formatDateTime(parsed.startAt) + ' 开始并提醒'
      : '将安排 ' + formatDateTime(parsed.startAt) + ' 开始（不发送提醒）'
    return categories ? timing + ' · ' + categories : timing
  }
  if (parsed.reminderRequested) return '识别到提醒意图；请补充具体时间，例如“明天下午两点”'
  if (categories) return '收集后会归入' + categories
  return '未识别到具体时间，收集后不会自动提醒'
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
        placeholder="例如：明天下午两点听歌 30分钟 #休息 @个人安排"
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
