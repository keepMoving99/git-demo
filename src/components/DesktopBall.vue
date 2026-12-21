<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps<{ account: string; hasTasks: boolean }>()
const open = ref(false)
const local = ['localhost', '127.0.0.1'].includes(location.hostname)
const preference = () => 'xuxu:ball-close:' + props.account
const confirmClose = ref(false)

function beforeLeave(event: BeforeUnloadEvent) {
  event.preventDefault()
  event.returnValue = true
}

watch(() => props.account, () => {
  confirmClose.value = localStorage.getItem(preference()) === 'yes'
}, { immediate: true })

watch([confirmClose, () => props.hasTasks], ([enabled, hasTasks]) => {
  if (enabled && hasTasks) window.addEventListener('beforeunload', beforeLeave)
  else window.removeEventListener('beforeunload', beforeLeave)
}, { immediate: true })

function savePreference() {
  localStorage.setItem(preference(), confirmClose.value ? 'yes' : 'no')
}

onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeLeave))
</script>

<template>
  <button class="ball-entry" type="button" @click="open = true">
    <span aria-hidden="true">◉</span> 桌面悬浮球 <small>设置</small>
  </button>
  <Teleport to="body">
    <div v-if="open" class="modal-backdrop" @click.self="open = false" @keydown.esc.stop="open = false">
      <section class="task-dialog permission-help-dialog" role="dialog" aria-modal="true" aria-labelledby="ball-title">
        <header class="dialog-header">
          <h2 id="ball-title">Windows 桌面悬浮球</h2>
          <button class="dialog-close" type="button" aria-label="关闭" @click="open = false">×</button>
        </header>
        <div class="permission-help-content ball-content">
          <p>悬浮球每 10 秒自动同步待办。关闭浏览器后，只需让悬浮球继续运行。</p>
          <ol>
            <li><a href="/xuxu-ball.ps1" :download="local ? 'xuxu-ball-local.ps1' : 'xuxu-ball.ps1'">下载新版悬浮球</a>，退出旧版后右键选择“使用 PowerShell 运行”。</li>
            <li>启动时登录{{ local ? '本机' : '线上' }}账号「{{ account }}」。悬浮球上的数字是待办总数，右键可立即同步或试播。</li>
          </ol>
          <p class="permission-help-note">设置了提醒时间的任务到点会发光、抖动。网页退出登录后，悬浮球仍会运行，在共享电脑上记得右键退出。</p>
          <label><input v-model="confirmClose" type="checkbox" @change="savePreference" /> 有待办时，在关闭或刷新页面前请求浏览器确认</label>
        </div>
        <footer class="dialog-actions permission-help-actions">
          <button class="primary-button" type="button" @click="open = false">完成</button>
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
