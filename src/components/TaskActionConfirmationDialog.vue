<script setup>
import { computed } from 'vue'

const props = defineProps({
  task: { type: Object, default: null },
  tasks: { type: Array, default: () => [] },
  deleteSubject: { type: String, default: '任务' },
  action: { type: String, default: 'complete', validator: (value) => ['complete', 'delete'].includes(value) },
})

const emit = defineEmits(['cancel', 'confirm'])
const isDelete = computed(() => props.action === 'delete')
const isBulkDelete = computed(() => isDelete.value && props.tasks.length > 0)
const copy = computed(() => isDelete.value
  ? isBulkDelete.value ? {
      kicker: 'BULK DELETE CONFIRMATION',
      title: `确定删除选中的 ${props.tasks.length} 项任务吗？`,
      description: '这些任务删除后将无法恢复，请确认后继续。',
      icon: '!',
      confirmLabel: `删除 ${props.tasks.length} 项任务`,
    } : {
      kicker: 'DELETE CONFIRMATION',
      title: props.deleteSubject === '模板' ? '确定删除这个模板吗？' : '确定删除这项任务吗？',
      description: props.deleteSubject === '模板'
        ? '删除后无法恢复；已经用这个模板创建的任务不会受到影响。'
        : '删除后，这项任务会从列表中永久移除，无法从「已完成」中找回。',
      taskLabel: '即将删除的' + props.deleteSubject,
      icon: '!',
      confirmLabel: '删除' + props.deleteSubject,
      recurrenceNote: '只会删除当前这一项，重复安排中的其他任务会保留。',
    }
  : {
      kicker: 'TASK CONFIRMATION',
      title: '要完成这项任务吗？',
      description: '确认后，它会从当前待办列表移除，并保留在「已完成」中。',
      taskLabel: '即将完成',
      icon: '✓',
      confirmLabel: '确认完成',
      recurrenceNote: '完成本次后，系统会自动安排下一次。',
    })
</script>

<template>
  <div v-if="task || tasks.length" class="modal-backdrop" @click.self="emit('cancel')">
    <section
      class="task-dialog action-confirm-dialog"
      :class="{ 'is-delete': isDelete }"
      role="alertdialog"
      aria-modal="true"
      :aria-labelledby="isDelete ? 'delete-confirmation-title' : 'complete-confirmation-title'"
      :aria-describedby="isDelete ? 'delete-confirmation-description' : 'complete-confirmation-description'"
    >
      <header class="confirmation-header">
        <span class="confirmation-kicker">{{ copy.kicker }}</span>
        <button class="dialog-close" type="button" :aria-label="isDelete ? '取消删除' : '取消完成'" @click="emit('cancel')">×</button>
      </header>

      <div class="confirmation-content">
        <span class="confirmation-mark" aria-hidden="true">{{ copy.icon }}</span>
        <h2 :id="isDelete ? 'delete-confirmation-title' : 'complete-confirmation-title'">{{ copy.title }}</h2>
        <p :id="isDelete ? 'delete-confirmation-description' : 'complete-confirmation-description'">{{ copy.description }}</p>

        <div v-if="isBulkDelete" class="confirmation-task bulk-confirmation-task">
          <span>即将删除 {{ tasks.length }} 项任务</span>
          <ul>
            <li v-for="item in tasks.slice(0, 4)" :key="item.id">{{ item.title }}</li>
            <li v-if="tasks.length > 4" class="more-tasks">以及另外 {{ tasks.length - 4 }} 项</li>
          </ul>
        </div>
        <div v-else-if="task" class="confirmation-task">
          <span>{{ copy.taskLabel }}</span>
          <strong>{{ task.title }}</strong>
        </div>

        <p v-if="!isBulkDelete && task?.recurrenceRule" class="confirmation-note">{{ copy.recurrenceNote }}</p>

        <footer class="confirmation-actions">
          <button class="secondary-button" type="button" autofocus @click="emit('cancel')">再想想</button>
          <button class="primary-button" :class="{ 'delete-confirm-button': isDelete }" type="button" @click="emit('confirm')">
            {{ copy.confirmLabel }}
          </button>
        </footer>
      </div>
    </section>
  </div>
</template>

<style scoped>
.action-confirm-dialog {
  width: min(100%, 440px);
  max-height: min(90vh, 600px);
  flex: 0 1 auto;
  overflow: auto;
  scrollbar-width: thin;
}

.confirmation-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 19px 10px 23px;
}

.confirmation-kicker {
  color: #84958a;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: .14em;
}

.confirmation-content {
  display: grid;
  justify-items: start;
  padding: 3px 24px 23px;
}

.confirmation-mark {
  display: grid;
  width: 40px;
  height: 40px;
  margin-bottom: 13px;
  place-items: center;
  border: 1px solid #dce9df;
  border-radius: 13px;
  background: #edf5ef;
  color: #397354;
  font-size: 19px;
}

.action-confirm-dialog.is-delete .confirmation-mark {
  border-color: #f0d9d2;
  background: #fff3ef;
  color: #b65d4a;
  font-weight: 700;
}

.confirmation-content h2 {
  margin: 0;
  color: #303c34;
  font-size: 20px;
  font-weight: 650;
  letter-spacing: -.03em;
}

.confirmation-content > p {
  margin: 8px 0 0;
  color: #64746a;
  font-size: 14px;
  line-height: 1.6;
}

.confirmation-task {
  display: grid;
  width: 100%;
  gap: 5px;
  margin-top: 17px;
  padding: 11px 13px;
  border: 1px solid #e4ebe4;
  border-radius: 10px;
  background: #f8faf7;
}

.is-delete .confirmation-task {
  border-color: #f0e2de;
  background: #fffaf8;
}

.confirmation-task > span {
  color: #87948b;
  font-size: 11px;
}

.confirmation-task > strong {
  overflow-wrap: anywhere;
  color: #35463a;
  font-size: 14px;
  font-weight: 600;
}

.bulk-confirmation-task ul {
  display: grid;
  width: 100%;
  gap: 5px;
  margin: 3px 0 0;
  padding-left: 18px;
  color: #59675e;
  font-size: 13px;
  line-height: 1.45;
}

.bulk-confirmation-task li {
  overflow-wrap: anywhere;
}

.bulk-confirmation-task .more-tasks {
  color: #8a948d;
  list-style: none;
}

.confirmation-content > .confirmation-note {
  width: 100%;
  margin-top: 10px;
  padding: 9px 11px;
  border-radius: 8px;
  background: #f4f7ed;
  color: #69744f;
  font-size: 13px;
}

.confirmation-actions {
  display: flex;
  width: 100%;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
  padding-top: 14px;
  border-top: 1px solid #eff1ee;
}

.confirmation-actions button {
  min-width: 96px;
  min-height: 40px;
}

.delete-confirm-button {
  border-color: #b75e4a;
  background: #b75e4a;
}

.delete-confirm-button:hover:not(:disabled) {
  border-color: #9e4b3b;
  background: #9e4b3b;
  box-shadow: 0 4px 12px rgb(158 75 59 / 18%);
}

@media (max-width: 720px) {
  .action-confirm-dialog {
    width: 100%;
    max-height: 92vh;
    border-radius: 17px 17px 0 0;
  }
}
</style>
