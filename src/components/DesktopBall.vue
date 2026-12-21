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
        <div class=”permission-help-content ball-content”>
          <p>桌面悬浮球是一个独立的 Electron 应用，每 10 秒自动同步待办，关闭浏览器后仍持续运行。</p>
          <ol>
            <li>
              <a href=”/releases/xuxu-ball-setup.exe” download>下载桌面悬浮球安装包</a>（Windows），安装后从开始菜单或桌面快捷方式启动。
            </li>
            <li>首次启动会弹出登录窗口，输入{{ local ? '本机' : '线上' }}账号「{{ account }}」的用户名和密码登录。</li>
            <li>登录后悬浮球悬停在屏幕边缘，显示待办总数；到达提醒时间会发光、抖动。右键可立即同步、预览任务或退出。</li>
          </ol>
          <p class=”permission-help-note”>已安装旧版 PowerShell 悬浮球的，可在右键菜单选择退出后，改用新版桌面应用。在共享电脑上使用完毕请右键退出。</p>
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
