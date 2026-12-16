<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { createShortVideoRenderer } from '../utils/shortVideoRenderer'
import { createDanceVideoRenderer } from '../utils/danceVideoRenderer'

type ClipId = 'orbit' | 'dance'

const DURATION = 18
const SCENE_DURATION = 4.5
const ORBIT_SCENES = [
  { name: '灵感初现', caption: 'THE SPARK', lead: '每一个灵感', title: '都值得发光', detail: '光点汇聚，故事开始。', start: 0 },
  { name: '星环流转', caption: 'BEYOND LIMITS', lead: '让想象', title: '突破边界', detail: '沿着自己的轨迹，向前。', start: 4.5 },
  { name: '粒子成字', caption: 'MAKE IT YOURS', lead: '微小的光', title: '也能汇成答案', detail: '让每一个想法，都有形状。', start: 9 },
  { name: '光芒绽放', caption: 'KEEP CREATING', lead: '从这一刻', title: '自由生长', detail: '下一段故事，由你书写。', start: 13.5 },
]
const DANCE_SCENES = [
  { name: '月光初舞', caption: 'UNDER THE MOON', lead: '月光为幕', title: '轻轻起舞', detail: '随光踏步，让舞台慢慢苏醒。', start: 0 },
  { name: '落日回旋', caption: 'GOLDEN HOUR', lead: '转身之间', title: '遇见落日', detail: '裙摆扬起，风景随身而换。', start: 4.5 },
  { name: '霓虹节拍', caption: 'FEEL THE RHYTHM', lead: '跟着心跳', title: '闪耀此刻', detail: '举手交叉步，走进霓虹舞台。', start: 9 },
  { name: '星光谢幕', caption: 'ONE LAST DANCE', lead: '这一支舞', title: '为你而舞', detail: '在星光里，留下最后一个定格。', start: 13.5 },
]
const VIDEO_CLIPS = {
  orbit: {
    id: 'orbit' as const,
    name: '流光粒子',
    summary: '星环、文字与光点绽放',
    subtitle: '一束光的 18 秒旅行。播放短片，也试着加入你的想法。',
    badge: '技术流动效 Demo',
    volume: 'VOL. 001',
    category: 'XUXU / MOTION',
    scenes: ORBIT_SCENES,
    defaultHeadline: '自由生长',
    ariaLabel: '星空粒子、旋转光环与文字汇聚的技术流短片',
    coordinate: 'CREATIVITY IN MOTION',
    footer: '每一束微光，都有自己的宇宙。',
    footerName: '灵感放映室',
    textHint: '会出现在粒子文字和片尾画面中。',
    lightLabel: '粒子光感',
    footnote: '原创交互动效 · 点击播放后开始，无声播放',
  },
  dance: {
    id: 'dance' as const,
    name: '女主角舞蹈',
    summary: '踏步、回旋与四幕舞台转场',
    subtitle: '跟随女主角的舞步，在月光、落日与霓虹之间转场。',
    badge: '卡通女主角 · 舞蹈转场',
    volume: 'VOL. 002',
    category: 'XUXU / DANCE',
    scenes: DANCE_SCENES,
    defaultHeadline: '为你而舞',
    ariaLabel: '卡通女主角踏步摆臂、旋转换景与霓虹舞台的原创舞蹈短片',
    coordinate: 'DANCE INTO THE LIGHT',
    footer: '把每一步，跳成自己的光。',
    footerName: '舞蹈放映室',
    textHint: '会出现在舞蹈短片的片尾画面中。',
    lightLabel: '舞台光感',
    footnote: '卡通女主角 · 原创舞蹈转场 · 无声播放',
  },
}
const CLIP_OPTIONS = [VIDEO_CLIPS.orbit, VIDEO_CLIPS.dance]
const clipHeadlines: Record<ClipId, string> = {
  orbit: VIDEO_CLIPS.orbit.defaultHeadline,
  dance: VIDEO_CLIPS.dance.defaultHeadline,
}
const PALETTES = [
  { id: 'jade', label: '翡翠流光', primary: '#69e3c6', accent: '#f1ce8c' },
  { id: 'aurora', label: '极光幻境', primary: '#93a7ff', accent: '#f5a9d1' },
  { id: 'ocean', label: '深海脉冲', primary: '#62d9f3', accent: '#acb8ff' },
]

const canvasElement = ref<HTMLCanvasElement | null>(null)
const previewElement = ref<HTMLElement | null>(null)
const isPlaying = ref(false)
const currentTime = ref(0)
const playbackSpeed = ref(1)
const loopEnabled = ref(true)
const selectedClipId = ref<ClipId>('dance')
const selectedPalette = ref('jade')
const headline = ref(VIDEO_CLIPS.dance.defaultHeadline)
const particleIntensity = ref(1)
const isFullscreen = ref(false)
const renderError = ref('')
const fullscreenError = ref('')

const palette = computed(() => PALETTES.find((item) => item.id === selectedPalette.value) || PALETTES[0])
const selectedClip = computed(() => VIDEO_CLIPS[selectedClipId.value])
const scenes = computed(() => selectedClip.value.scenes)
const displayHeadline = computed(() => headline.value.trim() || selectedClip.value.defaultHeadline)
const sceneIndex = computed(() => Math.min(scenes.value.length - 1, Math.floor(currentTime.value / SCENE_DURATION)))
const scene = computed(() => scenes.value[sceneIndex.value])
const currentTitle = computed(() => sceneIndex.value === 3 ? displayHeadline.value : scene.value.title)
const progress = computed(() => currentTime.value / DURATION * 100)
const timeLabel = computed(() => formatTime(currentTime.value))
const playLabel = computed(() => isPlaying.value ? '暂停播放' : currentTime.value >= DURATION ? '再次播放' : currentTime.value > 0 ? '继续播放' : '开始播放')
const statusLabel = computed(() => isPlaying.value ? '正在播放' : currentTime.value >= DURATION ? '播放结束' : currentTime.value > 0 ? '已暂停' : '等待播放')
const sceneTextStyle = computed(() => {
  const elapsed = currentTime.value - sceneIndex.value * SCENE_DURATION
  const arrival = sceneIndex.value === 0 ? 1 : Math.min(1, elapsed / 0.65)
  const departure = Math.max(0, Math.min(1, (SCENE_DURATION - elapsed) / 0.4))
  return {
    opacity: Math.min(arrival, departure),
    transform: `translateY(${(1 - arrival) * 16}px)`,
  }
})
const previewStyle = computed(() => ({ '--film-primary': palette.value.primary, '--film-accent': palette.value.accent }))

let renderer: ReturnType<typeof createShortVideoRenderer> | null = null
let animationFrame = 0
let lastFrameTime: number | null = null

function formatTime(seconds: number) {
  return `00:${String(Math.floor(seconds)).padStart(2, '0')}`
}

function formatSceneTime(seconds: number) {
  return formatTime(seconds) + (seconds % 1 ? '.5' : '')
}

function renderFrame() {
  try {
    renderer?.render(currentTime.value, {
      primary: palette.value.primary,
      accent: palette.value.accent,
      intensity: particleIntensity.value,
      headline: displayHeadline.value,
    })
  } catch {
    pausePlayback()
    renderError.value = '动效画面暂时未能加载，请重试。'
  }
}

function initializeRenderer() {
  if (!canvasElement.value) return
  try {
    renderer?.destroy()
    renderer = selectedClipId.value === 'dance'
      ? createDanceVideoRenderer(canvasElement.value)
      : createShortVideoRenderer(canvasElement.value)
    renderError.value = ''
    renderFrame()
  } catch {
    renderer = null
    pausePlayback()
    renderError.value = '动效画面暂时未能加载，请重试。'
  }
}

function changeClip(clipId: ClipId) {
  if (selectedClipId.value === clipId) return
  pausePlayback()
  clipHeadlines[selectedClipId.value] = headline.value
  selectedClipId.value = clipId
  currentTime.value = 0
  headline.value = clipHeadlines[clipId]
  fullscreenError.value = ''
  initializeRenderer()
}

function pausePlayback() {
  isPlaying.value = false
  cancelAnimationFrame(animationFrame)
  lastFrameTime = null
}

function animate(timestamp: number) {
  if (!isPlaying.value) return
  const delta = lastFrameTime === null ? 0 : Math.min((timestamp - lastFrameTime) / 1000, 0.1)
  lastFrameTime = timestamp
  const nextTime = currentTime.value + delta * playbackSpeed.value
  if (nextTime >= DURATION) {
    currentTime.value = loopEnabled.value ? nextTime % DURATION : DURATION
    if (!loopEnabled.value) pausePlayback()
  } else {
    currentTime.value = nextTime
  }
  renderFrame()
  if (isPlaying.value) animationFrame = requestAnimationFrame(animate)
}

function startPlayback() {
  if (!renderer || isPlaying.value || renderError.value) return
  if (currentTime.value >= DURATION) currentTime.value = 0
  isPlaying.value = true
  lastFrameTime = null
  animationFrame = requestAnimationFrame(animate)
}

function togglePlayback() {
  if (isPlaying.value) pausePlayback()
  else startPlayback()
}

function seekTo(seconds: number) {
  currentTime.value = Math.max(0, Math.min(DURATION, seconds))
  lastFrameTime = null
  renderFrame()
}

function handleSeek(event: Event) {
  const input = event.target as HTMLInputElement
  seekTo(Number(input.value))
}

function replay() {
  seekTo(0)
  startPlayback()
}

async function toggleFullscreen() {
  fullscreenError.value = ''
  try {
    if (document.fullscreenElement === previewElement.value) await document.exitFullscreen()
    else if (previewElement.value?.requestFullscreen) await previewElement.value.requestFullscreen()
    else fullscreenError.value = '当前浏览器不支持全屏播放，可直接在画面中播放。'
  } catch {
    fullscreenError.value = '未能进入全屏，请直接点击全屏按钮重试。'
  }
}

function handleFullscreenChange() {
  isFullscreen.value = document.fullscreenElement === previewElement.value
}

function handleVisibilityChange() {
  if (document.hidden) pausePlayback()
}

watch([selectedPalette, headline, particleIntensity], renderFrame)

onMounted(() => {
  initializeRenderer()
  document.addEventListener('fullscreenchange', handleFullscreenChange)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  pausePlayback()
  renderer?.destroy()
  renderer = null
  document.removeEventListener('fullscreenchange', handleFullscreenChange)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<template>
  <section class="video-studio" aria-labelledby="video-studio-title">
    <header class="studio-heading">
      <div>
        <div class="studio-eyebrow"><span></span>循序 · 灵感放映室</div>
        <h1 id="video-studio-title">让灵感，<em>动起来。</em></h1>
        <p>{{ selectedClip.subtitle }}</p>
      </div>
      <span class="studio-demo-badge"><i></i>{{ selectedClip.badge }}</span>
    </header>

    <nav class="clip-selector" aria-label="选择短片">
      <button v-for="clip in CLIP_OPTIONS" :key="clip.id" class="clip-option" :class="{ selected: selectedClipId === clip.id }" type="button" :aria-pressed="selectedClipId === clip.id" @click="changeClip(clip.id)">
        <span class="clip-thumbnail" :class="'clip-thumbnail-' + clip.id" aria-hidden="true">
          <svg v-if="clip.id === 'orbit'" viewBox="0 0 56 66" fill="none"><ellipse cx="28" cy="34" rx="21" ry="8" transform="rotate(-28 28 34)" stroke="#82ddbf" stroke-width="1.1" /><ellipse cx="28" cy="34" rx="20" ry="9" transform="rotate(28 28 34)" stroke="#d9ca8b" stroke-width=".8" /><circle cx="28" cy="34" r="5" fill="#b6e2b5" /><circle cx="11" cy="44" r="1.8" fill="#f2d795" /><circle cx="41" cy="17" r="1.5" fill="#82ddbf" /><path d="M12 17h3m-1.5-1.5v3M43 48h3m-1.5-1.5v3" stroke="#82ddbf" stroke-width=".8" /></svg>
          <svg v-else viewBox="0 0 56 66" fill="none"><path d="M20 21c-3-8 1-15 8-15 9 0 11 10 7 18l-6 4Z" fill="#42415b" /><circle cx="28" cy="16" r="5.5" fill="#f4cfb8" /><path d="m26 22-4 13 9 2 2-14" fill="#ead0e2" /><path d="m23 32-7 17c7 5 17 5 25 0L32 33" fill="#b4a4e1" /><path d="m25 25-10 5-6-10m22 4 8-7 7 4M24 51l-4 10m11-10 7 10" stroke="#f4cfb8" stroke-width="3.5" stroke-linecap="round" /><circle cx="43" cy="38" r="1.4" fill="#f2d795" /><path d="m10 43 2 4 4 1-4 1-2 4-1-4-4-1 4-1Z" fill="#a8b6ef" /></svg>
        </span>
        <span class="clip-option-copy"><span class="clip-volume">{{ clip.volume }}</span><strong>{{ clip.name }}</strong><small>{{ clip.summary }}</small></span>
        <span class="clip-selection-mark" aria-hidden="true">{{ selectedClipId === clip.id ? '✓' : '›' }}</span>
      </button>
    </nav>

    <div class="studio-layout">
      <section class="preview-panel" aria-label="短片预览与播放控制">
        <header class="preview-heading"><span><i :class="{ playing: isPlaying }"></i>{{ statusLabel }}</span><span>9:16 <b>·</b> 18 SEC</span></header>
        <div ref="previewElement" class="preview-stage" :style="previewStyle">
          <div class="portrait-frame" :class="{ 'dance-film': selectedClipId === 'dance' }">
            <canvas ref="canvasElement" :aria-label="selectedClip.ariaLabel"></canvas>
            <div class="film-topline" aria-hidden="true"><span>{{ selectedClip.category }}</span><span>{{ selectedClip.volume }}</span></div>
            <div class="film-title" :style="sceneTextStyle">
              <span class="film-chapter">0{{ sceneIndex + 1 }} <i></i> {{ scene.caption }}</span>
              <p>{{ scene.lead }}<br /><strong>{{ currentTitle }}</strong></p>
              <span class="film-subtitle">{{ scene.detail }}</span>
            </div>
            <div class="film-coordinate" aria-hidden="true"><span>{{ selectedClip.coordinate }}</span><span>{{ (currentTime / DURATION * 100).toFixed(0).padStart(3, '0') }} / 100</span></div>
            <div class="film-bottomline"><span>{{ selectedClip.footer }}</span><strong>循序 <i>×</i> {{ selectedClip.footerName }}</strong></div>
            <button v-if="!isPlaying && !renderError" class="film-play-button" type="button" :aria-label="playLabel" @click="togglePlayback">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m9 5 11 7-11 7Z" /></svg>
            </button>
            <div v-if="renderError" class="film-error" role="alert"><p>{{ renderError }}</p><button type="button" @click="initializeRenderer">重新加载</button></div>
            <div class="fullscreen-controls"><button type="button" @click="togglePlayback">{{ playLabel }}</button><span>{{ timeLabel }} / 00:18</span><button type="button" @click="toggleFullscreen">退出全屏</button></div>
          </div>
        </div>

        <div class="player-controls">
          <label class="player-timeline"><span class="sr-only">播放进度</span><input type="range" min="0" :max="DURATION" step="0.01" :value="currentTime" :style="{ '--played': progress + '%' }" :aria-valuetext="`${timeLabel}，共18秒`" @input="handleSeek" /></label>
          <div class="player-actions">
            <button class="player-play" type="button" :disabled="!!renderError" :aria-label="playLabel" @click="togglePlayback"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path v-if="isPlaying" d="M6 5h4v14H6zm8 0h4v14h-4z" /><path v-else d="m9 5 11 7-11 7Z" /></svg>{{ isPlaying ? '暂停' : '播放' }}</button>
            <button class="player-icon" type="button" title="从头播放" aria-label="从头播放" :disabled="!!renderError" @click="replay"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 10a8 8 0 1 1 1 8M4 4v6h6" /></svg></button>
            <span class="player-time">{{ timeLabel }} <i>/ 00:18</i></span>
            <button class="player-icon player-fullscreen" type="button" :aria-label="isFullscreen ? '退出全屏' : '全屏播放'" title="全屏播放" @click="toggleFullscreen"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" /></svg></button>
          </div>
          <p v-if="fullscreenError" class="player-error" role="status">{{ fullscreenError }}</p>
        </div>
      </section>

      <aside class="studio-settings" aria-label="短片分镜与个性化设置">
        <section class="studio-card storyboard-card">
          <header class="studio-card-heading"><div><span>THE STORY</span><h2>四个瞬间，一个故事</h2></div><span class="card-counter">01 — 04</span></header>
          <div class="storyboard-list">
            <button v-for="(item, index) in scenes" :key="item.caption" class="storyboard-item" :class="{ active: sceneIndex === index }" type="button" :aria-pressed="sceneIndex === index" @click="seekTo(item.start)">
              <span class="scene-number">0{{ index + 1 }}</span><span class="scene-description"><strong>{{ item.name }}</strong><small>{{ item.detail }}</small></span><span class="scene-time">{{ formatSceneTime(item.start) }}<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></span>
            </button>
          </div>
          <p class="storyboard-hint">点击分镜跳转，拖动进度条查看每一帧。</p>
        </section>

        <section class="studio-card customization-card">
          <header class="studio-card-heading"><div><span>MAKE IT YOURS</span><h2>给灵感一点你的颜色</h2></div><svg class="sparkle-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z" /></svg></header>
          <label class="studio-field" for="video-headline"><span>你的片尾文案 <small>最多 6 个字</small></span><input id="video-headline" v-model="headline" type="text" maxlength="6" :placeholder="selectedClip.defaultHeadline" autocomplete="off" /><small>{{ selectedClip.textHint }}</small></label>
          <fieldset class="palette-field"><legend>画面配色</legend><div class="palette-options"><button v-for="item in PALETTES" :key="item.id" type="button" :class="{ selected: selectedPalette === item.id }" :aria-pressed="selectedPalette === item.id" @click="selectedPalette = item.id"><i :style="{ background: `linear-gradient(135deg, ${item.primary}, ${item.accent})` }"></i><span>{{ item.label }}</span><b v-if="selectedPalette === item.id" aria-hidden="true">✓</b></button></div></fieldset>
          <label class="studio-field intensity-field" for="particle-intensity"><span>{{ selectedClip.lightLabel }} <strong>{{ Math.round(particleIntensity * 100) }}%</strong></span><input id="particle-intensity" v-model.number="particleIntensity" type="range" min="0.4" max="1.4" step="0.1" /></label>
          <div class="playback-settings"><label>播放速度<select v-model.number="playbackSpeed" aria-label="播放速度"><option :value="0.5">0.5 倍</option><option :value="1">1 倍</option><option :value="1.5">1.5 倍</option></select></label><label class="loop-setting"><input v-model="loopEnabled" type="checkbox" /><span>循环播放</span></label></div>
        </section>
        <p class="studio-footnote"><span aria-hidden="true">✦</span> {{ selectedClip.footnote }}</p>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.video-studio { --studio-border: #e0e8df; --studio-muted: #87938a; width: min(100%, 1100px); margin: 0 auto; }
.studio-heading { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 7px 0 29px; }
.studio-eyebrow { display: flex; align-items: center; gap: 8px; color: #6b7e70; font-size: 12px; font-weight: 600; letter-spacing: .12em; }
.studio-eyebrow > span { width: 7px; height: 7px; border-radius: 50%; background: #78a38a; box-shadow: 0 0 0 4px #e4eee3; }
.studio-heading h1 { margin: 14px 0 9px; color: #243c2e; font-size: clamp(27px, 3vw, 38px); font-weight: 650; letter-spacing: -.06em; line-height: 1.3; }
.studio-heading em { color: #618d70; font-style: normal; }
.studio-heading p { margin: 0; color: var(--studio-muted); font-size: 14px; line-height: 1.7; }
.studio-demo-badge { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 7px; padding: 8px 11px; border: 1px solid #d9e5d8; border-radius: 7px; color: #5d7b65; background: #f7faf5; font-size: 12px; }
.studio-demo-badge i { width: 5px; height: 5px; border-radius: 50%; background: #6b9777; }
.clip-selector { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-bottom: 23px; }
.clip-option { display: flex; min-width: 0; align-items: center; gap: 14px; padding: 13px 16px; border: 1px solid var(--studio-border); border-radius: 14px; background: #ffffffc9; text-align: left; transition: border-color .18s, background .18s, box-shadow .18s; }
.clip-option:hover { border-color: #bfd2b8; background: #fafff7; }
.clip-option.selected { border-color: #a9c2a1; background: #f5f9f0; box-shadow: inset 0 0 0 1px #d7e5ce; }
.clip-thumbnail { display: grid; width: 50px; height: 60px; flex: 0 0 50px; place-items: center; overflow: hidden; border: 1px solid #36564b; border-radius: 8px; background: radial-gradient(ellipse at 40% 50%, #235245, #11231f); }
.clip-thumbnail-dance { border-color: #5b5374; background: radial-gradient(ellipse at 50% 50%, #564967, #252335); }
.clip-thumbnail svg { display: block; width: 100%; height: 100%; }
.clip-option-copy { display: grid; min-width: 0; gap: 5px; }
.clip-volume { color: #96a28f; font-size: 9px; letter-spacing: .1em; }
.clip-option-copy strong { color: #425d42; font-size: 15px; font-weight: 600; }
.clip-option-copy small { overflow: hidden; color: #8b9984; font-size: 12px; line-height: 1.5; text-overflow: ellipsis; white-space: nowrap; }
.clip-selection-mark { display: grid; width: 23px; height: 23px; flex: 0 0 23px; place-items: center; margin-left: auto; border: 1px solid #e0e9d8; border-radius: 50%; background: #fff; color: #99ab8e; font-size: 15px; }
.clip-option.selected .clip-selection-mark { border-color: #a5bda0; background: #8ea684; color: #fff; font-size: 12px; }
.studio-layout { display: grid; grid-template-columns: minmax(285px, 1fr) minmax(290px, 1fr); align-items: start; gap: 25px; }
.preview-panel { overflow: hidden; padding: 18px 19px 0; border: 1px solid #20382f; border-radius: 20px; background: radial-gradient(ellipse at 50% 35%, #203d34, transparent 65%), #11251e; box-shadow: 0 15px 35px rgb(33 57 41 / 13%); }
.preview-heading { display: flex; justify-content: space-between; gap: 12px; margin: 0 1px 17px; color: #8eaa9b; font-size: 10px; font-weight: 500; letter-spacing: .07em; }
.preview-heading > span:first-child { display: flex; align-items: center; gap: 6px; }
.preview-heading i { width: 5px; height: 5px; border-radius: 50%; background: #627e6e; }
.preview-heading i.playing { background: #9be3b1; box-shadow: 0 0 7px #9be3b144; }
.preview-heading b { padding: 0 7px; color: #486958; font-weight: 400; }
.preview-stage { width: min(100%, 340px); margin: 0 auto; }
.portrait-frame { position: relative; isolation: isolate; width: 100%; aspect-ratio: 9 / 16; overflow: hidden; border: 1px solid #365447; border-radius: 14px; background: #061714; container-type: inline-size; }
.portrait-frame canvas { position: absolute; z-index: -1; inset: 0; display: block; width: 100%; height: 100%; }
.film-topline { position: absolute; top: 5.3%; right: 7%; left: 7%; display: flex; justify-content: space-between; color: #b7d6ca; font-size: 8px; font-size: 2.2cqw; letter-spacing: .14em; opacity: .8; }
.film-title { position: absolute; top: 16%; right: 7%; left: 9%; color: #f2f5ed; pointer-events: none; }
.film-chapter { display: flex; align-items: center; gap: 9px; color: var(--film-primary); font-size: 9px; font-size: 2.3cqw; letter-spacing: .16em; }
.film-chapter i { width: 24px; height: 1px; background: currentColor; opacity: .5; }
.film-title p { margin: 15px 0 12px; font-size: 32px; font-size: 9cqw; line-height: 1.45; font-weight: 400; letter-spacing: .03em; text-shadow: 0 1px 20px #0007; }
.film-title strong { color: var(--film-accent); font-weight: 650; }
.film-subtitle { color: #afc6bb; font-size: 10px; font-size: 2.7cqw; letter-spacing: .1em; }
.dance-film .film-title { top: 11%; }
.dance-film .film-title p { margin: 11px 0 9px; font-size: 26px; font-size: 6.8cqw; line-height: 1.4; }
.dance-film .film-subtitle { font-size: 9px; font-size: 2.45cqw; }
.film-coordinate { position: absolute; top: 58%; right: 4%; left: 4%; display: flex; justify-content: space-between; color: #a2c9bb; font-size: 6px; font-size: 1.8cqw; letter-spacing: .2em; opacity: .55; pointer-events: none; }
.film-coordinate > span:first-child { writing-mode: vertical-rl; }
.film-coordinate > span:last-child { writing-mode: vertical-rl; }
.film-bottomline { position: absolute; right: 7%; bottom: 7%; left: 7%; display: grid; justify-items: center; gap: 11px; color: #b4cfc0; font-size: 10px; font-size: 2.6cqw; letter-spacing: .08em; }
.film-bottomline::before { width: 23px; height: 1px; margin-bottom: 4px; background: var(--film-accent); content: ''; opacity: .65; }
.film-bottomline strong { color: #dce9df; font-size: 9px; font-size: 2.35cqw; font-weight: 400; }
.film-bottomline i { padding: 0 6px; color: var(--film-accent); font-style: normal; }
.film-play-button { position: absolute; top: 55%; left: 50%; display: grid; width: 58px; height: 58px; place-items: center; padding: 0; transform: translate(-50%, -50%); border: 1px solid #cbefdf55; border-radius: 50%; background: #092c2366; color: #f5f9f0; backdrop-filter: blur(7px); box-shadow: 0 5px 25px #0003; transition: background .2s, border-color .2s; }
.film-play-button:hover { border-color: #cbefdfaa; background: #1f5945aa; }
.film-play-button svg { width: 24px; height: 24px; margin-left: 2px; }
.dance-film .film-play-button { top: auto; right: 6%; bottom: 16%; left: auto; width: 45px; height: 45px; transform: none; }
.player-controls { padding: 15px 0 14px; }
.player-timeline { display: block; }
.player-timeline input { display: block; width: 100%; height: 3px; margin: 4px 0 14px; appearance: none; border-radius: 99px; outline: none; background: linear-gradient(to right, #b7d8ad var(--played), #354c40 var(--played)); cursor: pointer; }
.player-timeline input::-webkit-slider-thumb { width: 9px; height: 9px; appearance: none; border-radius: 50%; background: #d9ead0; }
.player-timeline input::-moz-range-thumb { width: 9px; height: 9px; border: 0; border-radius: 50%; background: #d9ead0; }
.player-actions { display: flex; align-items: center; gap: 11px; }
.player-actions button { display: inline-flex; height: 29px; align-items: center; justify-content: center; gap: 4px; padding: 0 5px; border: 0; border-radius: 6px; background: transparent; color: #d4e7d7; font-size: 12px; }
.player-actions button:hover { background: #2b4937; }
.player-play svg { width: 18px; height: 18px; }
.player-icon svg { width: 17px; height: 17px; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.player-time { color: #a2bca8; font-size: 11px; font-variant-numeric: tabular-nums; }
.player-time i { margin-left: 3px; color: #728e7b; font-style: normal; }
.player-fullscreen { margin-left: auto; }
.player-error { margin: 9px 0 0; color: #efcaa4; font-size: 12px; line-height: 1.6; }
.film-error { position: absolute; inset: 40% 8% auto; padding: 15px; border: 1px solid #a8c5b6; border-radius: 10px; background: #133c2ef2; color: #dbe8dc; text-align: center; font-size: 13px; }
.film-error button { padding: 7px 12px; border: 1px solid #94bba6; border-radius: 6px; background: #2e6855; color: #fff; }
.studio-settings { display: grid; gap: 17px; }
.studio-card { padding: 21px; border: 1px solid var(--studio-border); border-radius: 16px; background: #ffffffed; box-shadow: 0 6px 18px #1f3c2d04; }
.studio-card-heading { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.studio-card-heading > div > span { color: #9ba69a; font-size: 9px; letter-spacing: .16em; }
.studio-card-heading h2 { margin: 7px 0 0; color: #354d3c; font-size: 16px; font-weight: 600; letter-spacing: -.03em; }
.card-counter { color: #9dab9d; font-size: 10px; letter-spacing: .08em; }
.storyboard-list { display: grid; gap: 6px; margin-top: 21px; }
.storyboard-item { display: flex; width: 100%; align-items: center; gap: 11px; padding: 12px 10px; border: 1px solid transparent; border-radius: 10px; background: transparent; text-align: left; transition: background .15s, border-color .15s; }
.storyboard-item:hover { background: #f7f9f4; }
.storyboard-item.active { border-color: #dce8d7; background: #f0f6ec; }
.scene-number { display: grid; width: 27px; height: 31px; flex: 0 0 27px; place-items: center; border-radius: 7px; color: #8a9a8d; font-size: 11px; }
.storyboard-item.active .scene-number { background: #dcebd5; color: #4b7352; }
.scene-description { display: grid; min-width: 0; gap: 5px; }
.scene-description strong { color: #4c6252; font-size: 14px; font-weight: 600; }
.scene-description small { color: #8d9a8e; font-size: 12px; line-height: 1.5; }
.scene-time { display: flex; align-items: center; gap: 7px; margin-left: auto; color: #8a9a8b; font-size: 10px; font-variant-numeric: tabular-nums; }
.scene-time svg { width: 12px; height: 12px; stroke: currentColor; stroke-width: 1.5; }
.storyboard-hint { margin: 15px 0 0; padding-top: 14px; border-top: 1px solid #edf1e9; color: #9aa59a; font-size: 11px; line-height: 1.5; }
.sparkle-icon { width: 22px; height: 22px; stroke: #9baf85; stroke-width: 1; }
.studio-field { display: grid; gap: 8px; margin-top: 22px; }
.studio-field > span { display: flex; align-items: center; justify-content: space-between; color: #5b6e5e; font-size: 14px; }
.studio-field small { color: #9ba69a; font-size: 11px; font-weight: 400; line-height: 1.5; }
.studio-field input[type='text'] { width: 100%; height: 40px; padding: 0 12px; border: 1px solid #dfe8db; border-radius: 8px; background: #fafcf8; color: #3b5943; font-size: 14px; }
.studio-field input::placeholder { color: #a6b0a4; }
.palette-field { min-width: 0; margin: 20px 0 0; padding: 0; border: 0; }
.palette-field legend { padding: 0; color: #5b6e5e; font-size: 14px; }
.palette-options { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 11px; }
.palette-options button { position: relative; display: inline-flex; min-height: 33px; align-items: center; gap: 6px; padding: 0 8px; border: 1px solid #e1e8dc; border-radius: 7px; background: #fff; color: #7f8c7e; font-size: 12px; }
.palette-options button.selected { border-color: #91af89; background: #f4f8f0; color: #476d4b; }
.palette-options i { width: 11px; height: 11px; border-radius: 50%; box-shadow: inset 0 0 0 1px #00000009; }
.palette-options b { font-size: 10px; font-weight: 400; }
.intensity-field { margin-top: 19px; }
.intensity-field strong { color: #81977c; font-size: 11px; font-weight: 500; }
.intensity-field input { width: 100%; height: 4px; margin: 7px 0; accent-color: #729568; cursor: pointer; }
.playback-settings { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 18px; padding-top: 16px; border-top: 1px solid #edf1e9; color: #879681; font-size: 12px; }
.playback-settings > label { display: flex; align-items: center; gap: 9px; }
.playback-settings select { padding: 5px 6px; border: 1px solid #e0e8d9; border-radius: 6px; background: #fff; color: #5d7858; font-size: 11px; }
.loop-setting input { width: 14px; height: 14px; margin: 0; accent-color: #719768; }
.studio-footnote { display: flex; gap: 7px; margin: 0 3px; color: #97a18f; font-size: 11px; line-height: 1.6; }
.studio-footnote > span { color: #b2b786; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.fullscreen-controls { display: none; }
.preview-stage:fullscreen { display: grid; width: 100%; height: 100%; place-items: center; background: #020907; }
.preview-stage:fullscreen .portrait-frame { width: min(100vw, 56.25vh); border: 0; border-radius: 0; }
.preview-stage:fullscreen .fullscreen-controls { position: absolute; right: 5%; bottom: 2%; left: 5%; display: flex; align-items: center; justify-content: space-between; gap: 12px; color: #e0eee4; font-size: 12px; }
.fullscreen-controls button { padding: 7px 11px; border: 1px solid #8bb59b55; border-radius: 6px; background: #1b3a2ddd; color: #e0eee4; font-size: 12px; }
@media (max-width: 1150px) { .studio-layout { gap: 18px; } .studio-card { padding: 16px; } .preview-panel { padding-right: 14px; padding-left: 14px; } .scene-description small { font-size: 10px; } .storyboard-item { gap: 6px; padding-right: 7px; padding-left: 7px; } }
@media (max-width: 980px) { .studio-layout { grid-template-columns: 1fr; } .preview-panel { width: 100%; padding-right: clamp(15px, 12vw, 100px); padding-left: clamp(15px, 12vw, 100px); } .studio-settings { grid-template-columns: 1fr 1fr; align-items: start; } .studio-footnote { grid-column: 1 / -1; } .studio-demo-badge { display: none; } .palette-options { gap: 5px; } .palette-options button { font-size: 10px; } }
@media (max-width: 720px) { .studio-heading { padding: 9px 3px 20px; } .studio-heading h1 { margin-top: 12px; font-size: 30px; } .studio-heading p { font-size: 13px; } .studio-layout { gap: 15px; } .preview-panel { padding-right: clamp(14px, 9vw, 50px); padding-left: clamp(14px, 9vw, 50px); border-radius: 17px; } .studio-settings { grid-template-columns: 1fr; gap: 14px; } .studio-card { padding: 19px; } .studio-card-heading h2 { font-size: 16px; } .scene-description small { font-size: 12px; } .scene-description strong, .studio-field > span, .palette-field legend { font-size: 14px; } .scene-time { font-size: 11px; } .studio-field input[type='text'] { font-size: 16px; } .palette-options button { font-size: 12px; } .storyboard-item { gap: 10px; } .playback-settings { font-size: 13px; } .clip-selector { gap: 8px; margin-bottom: 16px; } .clip-option { gap: 9px; padding: 11px 10px; } .clip-thumbnail { width: 37px; height: 49px; flex-basis: 37px; } .clip-option-copy strong { font-size: 14px; } .clip-option-copy small { font-size: 11px; white-space: normal; } .clip-selection-mark { display: none; } }
@media (prefers-reduced-motion: reduce) { .film-play-button, .storyboard-item, .clip-option { transition: none; } }
</style>
