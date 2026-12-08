<script setup>
import { computed, ref } from 'vue'

const username = ref('')
const password = ref('')
const isRegisterMode = ref(false)
const accessToken = ref('')
const signedInUsername = ref('')
const tasks = ref([])
const newTaskTitle = ref('')
const authError = ref('')
const pageError = ref('')
const loading = ref(false)
const savingTask = ref(false)
const completedCount = computed(() => tasks.value.filter((task) => task.completed).length)

async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {})
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (accessToken.value) {
    headers.set('Authorization', `Bearer ${accessToken.value}`)
  }

  const response = await fetch(path, { ...options, headers })
  if (response.status === 204) return null

  const contentType = response.headers.get('content-type') || ''
  const payload = contentType.includes('application/json') ? await response.json() : null
  if (!response.ok) {
    throw new Error(payload?.detail || payload?.message || `请求失败（HTTP ${response.status}）`)
  }
  return payload
}

async function submitAuth() {
  loading.value = true
  authError.value = ''
  const endpoint = isRegisterMode.value ? '/api/auth/register' : '/api/auth/login'

  try {
    const result = await apiRequest(endpoint, {
      method: 'POST',
      body: JSON.stringify({ username: username.value, password: password.value }),
    })
    accessToken.value = result.accessToken
    signedInUsername.value = result.username
    password.value = ''
    await loadTasks()
  } catch (error) {
    authError.value = error.message
  } finally {
    loading.value = false
  }
}

async function loadTasks() {
  pageError.value = ''
  try {
    tasks.value = await apiRequest('/api/tasks')
  } catch (error) {
    pageError.value = error.message
  }
}

async function createTask() {
  const title = newTaskTitle.value.trim()
  if (!title) return

  savingTask.value = true
  pageError.value = ''
  try {
    const task = await apiRequest('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({ title }),
    })
    tasks.value = [task, ...tasks.value]
    newTaskTitle.value = ''
  } catch (error) {
    pageError.value = error.message
  } finally {
    savingTask.value = false
  }
}

async function toggleTask(task) {
  pageError.value = ''
  try {
    await apiRequest(`/api/tasks/${task.id}/completion`, {
      method: 'PATCH',
      body: JSON.stringify({ completed: !task.completed }),
    })
    tasks.value = tasks.value.map((item) =>
      item.id === task.id ? { ...item, completed: !item.completed } : item,
    )
  } catch (error) {
    pageError.value = error.message
  }
}

async function deleteTask(task) {
  pageError.value = ''
  try {
    await apiRequest(`/api/tasks/${task.id}`, { method: 'DELETE' })
    tasks.value = tasks.value.filter((item) => item.id !== task.id)
  } catch (error) {
    pageError.value = error.message
  }
}

function logout() {
  accessToken.value = ''
  signedInUsername.value = ''
  tasks.value = []
  pageError.value = ''
  authError.value = ''
}
</script>

<template>
  <main class="page-shell">
    <header class="hero">
      <p class="eyebrow">FULL-STACK LEARNING · 03</p>
      <h1>把任务，一件件做好。</h1>
      <p class="hero-copy">登录后管理自己的任务，数据会保存在 MySQL 中。</p>
    </header>

    <section v-if="!accessToken" class="auth-card">
      <div class="auth-heading">
        <p class="section-label">YOUR ACCOUNT</p>
        <h2>{{ isRegisterMode ? '创建一个账号' : '欢迎回来' }}</h2>
        <p>{{ isRegisterMode ? '注册后即可开始记录任务。' : '登录后查看和管理你的任务。' }}</p>
      </div>

      <div class="auth-switch" role="tablist" aria-label="登录或注册">
        <button type="button" :class="{ selected: !isRegisterMode }" @click="isRegisterMode = false; authError = ''">
          登录
        </button>
        <button type="button" :class="{ selected: isRegisterMode }" @click="isRegisterMode = true; authError = ''">
          注册
        </button>
      </div>

      <form class="auth-form" @submit.prevent="submitAuth">
        <label for="username">用户名</label>
        <input
          id="username"
          v-model.trim="username"
          name="username"
          autocomplete="username"
          minlength="3"
          maxlength="32"
          pattern="[A-Za-z0-9_.-]{3,32}"
          placeholder="3–32位字母、数字、点、下划线或短横线"
          required
        />

        <label for="password">密码</label>
        <input
          id="password"
          v-model="password"
          name="password"
          type="password"
          :autocomplete="isRegisterMode ? 'new-password' : 'current-password'"
          minlength="8"
          maxlength="72"
          placeholder="至少8个字符"
          required
        />

        <p v-if="authError" class="error-message" role="alert">{{ authError }}</p>
        <button class="primary-button full-width" type="submit" :disabled="loading">
          {{ loading ? '正在处理…' : isRegisterMode ? '注册并登录' : '登录' }}
        </button>
      </form>
      <p class="auth-note">每个账号只能读取和修改自己的任务。</p>
    </section>

    <section v-else class="task-panel" aria-live="polite">
      <div class="panel-heading">
        <div>
          <p class="section-label">PERSONAL TASKS</p>
          <h2>我的任务 <span class="total-count">{{ tasks.length }}</span></h2>
        </div>
        <div class="account-actions">
          <span class="user-chip">{{ signedInUsername }}</span>
          <button class="quiet-button" type="button" @click="logout">退出</button>
        </div>
      </div>

      <form class="create-form" @submit.prevent="createTask">
        <input
          v-model="newTaskTitle"
          maxlength="255"
          placeholder="写下一个新任务…"
          aria-label="新任务标题"
          required
        />
        <button class="primary-button" type="submit" :disabled="savingTask || !newTaskTitle.trim()">
          {{ savingTask ? '添加中…' : '新增任务' }}
        </button>
      </form>

      <p v-if="pageError" class="error-message page-error" role="alert">{{ pageError }}</p>
      <p v-if="!tasks.length && !pageError" class="message">还没有任务，添加一条开始吧。</p>
      <ul v-else-if="tasks.length" class="task-list">
        <li v-for="task in tasks" :key="task.id" class="task-row">
          <button
            class="check-button"
            :class="{ checked: task.completed }"
            type="button"
            :aria-label="task.completed ? '标记为未完成' : '标记为已完成'"
            @click="toggleTask(task)"
          >
            <span v-if="task.completed">✓</span>
          </button>
          <div class="task-info">
            <h3 :class="{ crossed: task.completed }">{{ task.title }}</h3>
            <p>任务编号 {{ task.id }}</p>
          </div>
          <span :class="['status', task.completed ? 'status-done' : 'status-pending']">
            {{ task.completed ? '已完成' : '进行中' }}
          </span>
          <button class="delete-button" type="button" aria-label="删除任务" @click="deleteTask(task)">
            删除
          </button>
        </li>
      </ul>

      <div class="summary">
        <span>已完成 {{ completedCount }} / {{ tasks.length }} 项</span>
        <button class="quiet-button" type="button" @click="loadTasks">重新加载</button>
      </div>
    </section>

    <footer class="page-footer">
      <span>Vue → Spring Boot → MySQL</span>
      <code>POST · GET · PATCH · DELETE /api/tasks</code>
    </footer>
  </main>
</template>