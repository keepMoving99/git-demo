<script setup>
import { ref, toRefs } from 'vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  form: { type: Object, required: true },
  templates: { type: Array, default: () => [] },
  editingTaskId: { type: [Number, String], default: null },
  saving: { type: Boolean, default: false },
  error: { type: String, default: '' },
})
const { open, form, templates, editingTaskId, saving, error } = toRefs(props)

const emit = defineEmits([
  'close', 'submit', 'apply-template', 'delete-template', 'save-template',
  'change-focus-rank', 'change-reminder', 'change-schedule',
])
const subtaskDraft = ref('')

function createSubtaskId() {
  return globalThis.crypto?.randomUUID?.() || 'subtask-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)
}

function addSubtask() {
  const title = subtaskDraft.value.trim()
  if (!title || form.value.subtasks.length >= 40) return
  form.value.subtasks.push({ id: createSubtaskId(), title, completed: false })
  subtaskDraft.value = ''
}

function removeSubtask(id) {
  form.value.subtasks = form.value.subtasks.filter((item) => item.id !== id)
}

function handleTemplateChange() {
  emit('apply-template')
}

function handleReminderChange(event) {
  emit('change-reminder', event.target.value)
}

function handleFocusChange(event) {
  emit('change-focus-rank', event.target.value)
}
</script>

<template>
  <div v-if="open" class="modal-backdrop" @click.self="emit('close')" @keydown.esc="emit('close')">
    <section class="task-dialog" role="dialog" aria-modal="true" aria-labelledby="task-dialog-title">
      <header class="dialog-header">
        <div><span class="dialog-kicker">{{ editingTaskId ? 'TASK DETAILS' : 'NEW TASK' }}</span><h2 id="task-dialog-title">{{ editingTaskId ? '编辑任务' : '新建任务' }}</h2></div>
        <button class="dialog-close" type="button" aria-label="关闭" @click="emit('close')">×</button>
      </header>
      <form class="task-form" @submit.prevent="emit('submit')">
        <div v-if="templates.length" class="form-field">
          <label for="task-template">从模板开始 <span class="optional-label">选填</span></label>
          <div class="template-picker">
            <select id="task-template" v-model="form.templateId" @change="handleTemplateChange">
              <option value="">不使用模板</option>
              <option v-for="template in templates" :key="template.id" :value="String(template.id)">{{ template.name }}</option>
            </select>
            <button v-if="form.templateId" class="text-button" type="button" @click="emit('delete-template')">删除模板</button>
          </div>
        </div>
        <label for="task-title">任务名称</label>
        <input id="task-title" v-model="form.title" maxlength="255" placeholder="例如：完成周报初稿" autofocus required />
        <label for="task-description">备注 <span class="optional-label">选填</span></label>
        <textarea id="task-description" v-model="form.description" maxlength="1000" rows="3" placeholder="补充一点细节，帮助自己快速进入状态"></textarea>

        <div class="form-grid project-tag-grid">
          <div class="form-field"><label for="task-project">项目</label><input id="task-project" v-model="form.project" maxlength="100" placeholder="例如：产品改版" /></div>
          <div class="form-field"><label for="task-tags">标签</label><input id="task-tags" v-model="form.tagsText" maxlength="360" placeholder="用逗号分隔，如：工作, 学习" /></div>
        </div>

        <div class="form-field checklist-editor">
          <label for="task-subtask">子任务清单 <span class="optional-label">{{ form.subtasks.length }} / 40</span></label>
          <div class="checklist-input-row">
            <input id="task-subtask" v-model="subtaskDraft" maxlength="200" placeholder="添加一个步骤" @keydown.enter.prevent="addSubtask" />
            <button class="secondary-button" type="button" :disabled="!subtaskDraft.trim() || form.subtasks.length >= 40" @click="addSubtask">添加</button>
          </div>
          <ul v-if="form.subtasks.length" class="editor-subtask-list">
            <li v-for="item in form.subtasks" :key="item.id">
              <label><input v-model="item.completed" type="checkbox" /><span :class="{ done: item.completed }">{{ item.title }}</span></label>
              <button class="text-button" type="button" aria-label="删除子任务" @click="removeSubtask(item.id)">删除</button>
            </li>
          </ul>
        </div>

        <div class="form-grid">
          <div class="form-field"><label for="task-start">开始时间 <span class="optional-label">选填</span></label><input id="task-start" v-model="form.startAt" type="datetime-local" @change="emit('change-schedule')" /></div>
          <div class="form-field"><label for="task-due">截止时间 <span class="optional-label">选填</span></label><input id="task-due" v-model="form.dueAt" type="datetime-local" @change="emit('change-schedule')" /></div>
        </div>

        <div class="form-grid">
          <div class="form-field"><label for="task-plan-date">计划日期 <span class="optional-label">加入我的今天或以后计划</span></label><input id="task-plan-date" v-model="form.plannedDate" type="date" /></div>
          <div class="form-field"><label for="task-estimate">预计时长</label><div class="input-suffix"><input id="task-estimate" v-model.number="form.estimatedMinutes" type="number" min="5" max="1440" step="5" /><span>分钟</span></div></div>
        </div>

        <div class="form-field">
          <label for="task-reminder">提醒</label>
          <select id="task-reminder" :value="form.reminderMode" @change="handleReminderChange">
            <option value="none">不提醒</option><option value="0">{{ form.dueAt ? '截止时提醒' : '开始时提醒' }}</option><option value="10">提前 10 分钟</option>
            <option value="60">提前 1 小时</option><option value="1440">提前 1 天</option><option value="custom">自定义时间</option>
          </select>
          <input v-if="form.reminderMode === 'custom'" v-model="form.customReminderAt" class="custom-reminder-input" type="datetime-local" aria-label="自定义提醒时间" />
          <small v-if="!form.dueAt && !form.startAt" class="field-hint">设置开始或截止时间后，将按当前选项提醒；新任务默认在开始时间提醒。</small>
        </div>

        <div class="form-grid aligned-form-grid">
          <div class="form-field">
            <label for="task-focus">当日重点</label>
            <select id="task-focus" :value="form.focusRank" @change="handleFocusChange">
              <option value="">普通安排</option><option value="1">重点 1</option><option value="2">重点 2</option><option value="3">重点 3</option>
            </select>
            <small class="field-hint">同一计划日期最多保留三个不同顺序；已有顺序会被替换，没有日期时自动安排到今天。</small>
          </div>
          <div class="form-field">
            <label for="task-repeat">重复</label>
            <select id="task-repeat" v-model="form.recurrenceRule">
              <option value="">不重复</option><option value="DAILY">每天</option><option value="WEEKDAYS">每个工作日</option>
              <option value="WEEKLY">每周</option><option value="BIWEEKLY">每两周</option><option value="MONTHLY">每月</option><option value="YEARLY">每年</option>
            </select>
            <small class="field-hint">完成本次后会自动生成下一次；也可跳过本次。</small>
          </div>
        </div>

        <fieldset class="priority-field">
          <legend>优先级</legend>
          <div class="priority-select">
            <button type="button" :class="{ chosen: form.priority === 'LOW' }" @click="form.priority = 'LOW'"><i class="priority-dot low-dot"></i>低</button>
            <button type="button" :class="{ chosen: form.priority === 'MEDIUM' }" @click="form.priority = 'MEDIUM'"><i class="priority-dot medium-dot"></i>普通</button>
            <button type="button" :class="{ chosen: form.priority === 'HIGH' }" @click="form.priority = 'HIGH'"><i class="priority-dot high-dot"></i>高</button>
          </div>
        </fieldset>

        <p v-if="error" class="error-message" role="alert">{{ error }}</p>
        <footer class="dialog-actions">
          <button class="secondary-button template-save" type="button" :disabled="!form.title.trim()" @click="emit('save-template')">保存为模板</button>
          <button class="secondary-button" type="button" @click="emit('close')">取消</button>
          <button class="primary-button" type="submit" :disabled="saving">{{ saving ? '保存中…' : editingTaskId ? '保存修改' : '创建任务' }}</button>
        </footer>
      </form>
    </section>
  </div>
</template>
