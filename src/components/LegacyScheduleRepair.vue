<script setup>
defineProps({
  items: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
})

const emit = defineEmits(['repair'])
</script>

<template>
  <aside v-if="items.length" class="legacy-repair" aria-label="修复旧任务时间">
    <div class="legacy-repair-copy">
      <strong>发现 {{ items.length }} 项旧任务没有开始时间和提醒</strong>
      <p>检查识别结果后，点击按钮即可为这些任务补上原来写在标题里的时间。</p>
      <ul>
        <li v-for="item in items" :key="item.id">
          <span>{{ item.title }}</span>
          <time>{{ item.displayTime }}</time>
        </li>
      </ul>
    </div>
    <button class="secondary-button" type="button" :disabled="loading" @click="emit('repair')">
      {{ loading ? '正在修复…' : '补上开始时间和提醒' }}
    </button>
  </aside>
</template>
