<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'

interface ReminderTask {
  id: string | number
  title: string
  completed: boolean
  skipped?: boolean
  reminderAt?: string
}
interface ReminderFile {
  getFile(): Promise<File>
  requestPermission(options: { mode: 'readwrite' }): Promise<PermissionState>
  createWritable(): Promise<FileSystemWritableFileStream>
}
const props = defineProps<{ tasks: ReminderTask[]; account: string }>()
const picker = (window as Window & {
  showOpenFilePicker?: (options: { types: { description: string; accept: Record<string, string[]> }[] }) => Promise<ReminderFile[]>
}).showOpenFilePicker
const open = ref(false)
const connected = ref(false)
const pending = ref(false)
const error = ref('')
const confirmClose = ref(true)
const count = ref(0)
const schedule = computed(() => props.tasks
  .filter(task => !task.completed && !task.skipped && task.reminderAt)
  .map(task => ({ id: String(task.id), title: task.title, at: Date.parse(task.reminderAt!) }))
  .filter(task => Number.isFinite(task.at)))

let file: ReminderFile | undefined
let startedAt = 0
let writes = Promise.resolve()
let revision = 0

// 先同步日程。关闭页面时即使最后一次写入被取消，桌面端仍有完整的提醒时间。
function sync(clear = false, away = document.hidden) {
  const target = file
  if (!target) return
  const current = ++revision
  const events = clear ? [] : schedule.value.filter(task => task.at >= startedAt)
  const data = JSON.stringify({ format: 'xuxu-ball-v1', away, events })
  pending.value = true
  writes = writes.then(async () => {
    if (!clear && current !== revision) return
    const writer = await target.createWritable()
    await writer.write(data)
    await writer.close()
    if (current !== revision) return
    count.value = events.filter(task => task.at > Date.now()).length
    connected.value = !clear
    error.value = ''
  }).catch(() => {
    if (current !== revision) return
    connected.value = false
    error.value = '同步失败，请重新关联文件。悬浮球可能仍按上一次的时间提醒。'
  }).finally(() => {
    if (current === revision) pending.value = false
  })
  return writes
}

async function connect() {
  if (!picker) return
  const account = props.account
  try {
    const [handle] = await picker.call(window, {
      types: [{ description: '循序悬浮球', accept: { 'application/json': ['.json'] } }],
    })
    const source = await handle.getFile()
    if (source.name !== 'xuxu-ball.json' || source.size > 10000000 ||
      JSON.parse(await source.text()).format !== 'xuxu-ball-v1') {
      throw new Error()
    }
    if (await handle.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error()
    if (!account || props.account !== account) return
    file = handle
    startedAt = Date.now()
    await sync()
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') return
    error.value = '请选择悬浮球创建的 xuxu-ball.json，并允许保存更改。'
  }
}

function disconnect() {
  sync(true)
  file = undefined
  connected.value = false
}
function onVisibility() {
  if (file && !pending.value) sync()
}
function beforeLeave(event: BeforeUnloadEvent) {
  if (connected.value && !pending.value) sync(false, true)
  event.preventDefault()
  event.returnValue = true
}
watch(schedule, () => sync())
watch(() => props.account, disconnect, { flush: 'sync' })
watch(() => pending.value || (confirmClose.value && connected.value), enabled => {
  if (enabled) window.addEventListener('beforeunload', beforeLeave)
  else window.removeEventListener('beforeunload', beforeLeave)
})
document.addEventListener('visibilitychange', onVisibility)
onBeforeUnmount(() => {
  // 工作区在退出登录时卸载，关闭浏览器标签则保留已写入的日程。
  disconnect()
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('beforeunload', beforeLeave)
})
</script>

<template>
  <button class="ball-entry" type="button" @click="open = true">
    <span aria-hidden="true">◉</span> 桌面悬浮球
    <small>{{ pending ? '同步中' : error ? '需处理' : connected ? '已同步' : '设置' }}</small>
  </button>
  <Teleport to="body">
    <div v-if="open" class="modal-backdrop" @click.self="open = false" @keydown.esc.stop="open = false">
      <section class="task-dialog permission-help-dialog" role="dialog" aria-modal="true" aria-labelledby="ball-title">
        <header class="dialog-header">
          <h2 id="ball-title">Windows 桌面悬浮球</h2>
          <button class="dialog-close" type="button" aria-label="关闭" @click="open = false">×</button>
        </header>
        <div class="permission-help-content ball-content">
          <p>悬浮球停靠在屏幕边缘，到点会抖动并发光。关闭浏览器后，请保持悬浮球运行。</p>
          <ol v-if="picker">
            <li><a href="/xuxu-ball.ps1" download>下载悬浮球</a>，右键选择“使用 PowerShell 运行”。首次启动会在桌面创建 xuxu-ball.json。</li>
            <li>点击“关联提醒文件”，选择这个文件并允许保存。任务名称和提醒时间会写入该文件，请勿共享。</li>
            <li>看到球上显示提醒数量后即可关页。重新打开或刷新网页后，需再次关联才能同步改动。</li>
          </ol>
          <p v-else>请用 Windows 上的 Chrome 或 Edge 普通窗口通过安全连接打开。</p>
          <label v-if="picker"><input v-model="confirmClose" type="checkbox" /> 关联后，关闭或刷新页面前请求浏览器确认</label>
          <p v-if="error" class="error-message" role="alert">{{ error }}</p>
          <p v-else-if="connected || pending" class="permission-help-note" role="status">
            {{ pending ? '正在同步，请稍后关页…' : '上次已写入 ' + count + ' 项待提醒任务。右键悬浮球可试播或退出。' }}
          </p>
        </div>
        <footer class="dialog-actions permission-help-actions">
          <button v-if="connected" class="secondary-button" type="button" :disabled="pending" @click="disconnect">断开并清空提醒</button>
          <button v-else-if="picker" class="primary-button" type="button" :disabled="pending" @click="connect">关联提醒文件</button>
          <button class="secondary-button" type="button" @click="open = false">完成</button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.ball-entry { display:flex; align-items:center; gap:8px; padding:9px 12px; color:var(--green); background:white; border:1px solid #dce7df; border-radius:10px; font-size:14px; }
.ball-entry small { margin-left:auto; }
.ball-content { overflow:auto; }
.ball-content a, input { color:var(--green); accent-color:var(--green); }
@media (max-width:720px) { .ball-entry { display:none; } }
</style>
