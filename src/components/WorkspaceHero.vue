<script setup lang="ts">
defineProps<{
  title: string
  date: string
}>()

const emit = defineEmits<{
  add: []
}>()
</script>

<template>
  <header class="workspace-hero">
    <div class="hero-art" aria-hidden="true"></div>
    <div class="hero-content">
      <p class="hero-date">{{ date }}</p>
      <h1>{{ title }}</h1>
      <button class="primary-button hero-add" type="button" @click="emit('add')">
        <span aria-hidden="true">＋</span> 添加任务
      </button>
    </div>
  </header>
</template>

<style scoped>
.workspace-hero {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  margin-bottom: 21px;
  border: 1px solid #284e3d;
  border-radius: 23px;
  background: #0b261e;
  box-shadow: 0 12px 28px rgb(24 55 41 / 13%);
}

.hero-art {
  position: absolute;
  z-index: -1;
  inset: 0 0 0 auto;
  width: 86%;
  background: var(--workspace-art) center / cover no-repeat;
  mask-image: linear-gradient(90deg, transparent, #000 36%);
  pointer-events: none;
}

.hero-content {
  width: fit-content;
  padding: 22px clamp(20px, 3.8vw, 43px) 25px;
}

.hero-date {
  margin: 0 0 5px;
  color: #d1dfd3;
  font-size: 13px;
  font-weight: 500;
}

.hero-content h1 {
  margin: 0 0 15px;
  color: #fff9eb;
  font-size: clamp(28px, 3.1vw, 42px);
  font-weight: 650;
  line-height: 1.16;
  letter-spacing: -.04em;
}

.hero-add {
  min-height: 37px;
  padding: 0 13px;
  border-color: #f0dfba;
  background: #f4e8cb;
  color: #243b2c;
  box-shadow: 0 5px 15px rgb(13 28 21 / 18%);
}

.hero-add:hover:not(:disabled) {
  border-color: #fff5dd;
  background: #fff5dd;
}

.hero-add:focus-visible {
  outline-color: #f0dfba;
}

@media (max-width: 720px) {
  .workspace-hero {
    margin-bottom: 13px;
    border-radius: 17px;
  }

  .hero-art {
    width: 100%;
    background-position: 63% center;
    mask-image: linear-gradient(90deg, transparent 8%, #000 72%);
  }

  .hero-content {
    padding: 17px 17px 19px;
  }

  .hero-content h1 {
    margin-bottom: 12px;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .hero-art {
    animation: orbit-arrive .65s cubic-bezier(.22, 1, .36, 1);
    transform-origin: 70% 50%;
  }

  @keyframes orbit-arrive {
    from { opacity: .5; transform: scale(1.055); }
    to { opacity: 1; transform: scale(1); }
  }
}
</style>
