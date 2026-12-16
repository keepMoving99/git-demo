<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { CSSProperties } from 'vue'

type PuzzleSize = 3 | 4 | 5

interface PuzzleRecord {
  time: number
  moves: number
}

interface MusicTrack {
  title: string
  artist: string
  file: string
}

const artworkSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f8cf9d"/><stop offset=".58" stop-color="#f5e5c4"/><stop offset="1" stop-color="#d7e5cf"/></linearGradient>
    <linearGradient id="river" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#b9d9cd"/><stop offset="1" stop-color="#629d91"/></linearGradient>
    <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#608873"/><stop offset="1" stop-color="#315c4d"/></linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#sky)"/>
  <circle cx="584" cy="180" r="82" fill="#f7aa68" opacity=".95"/>
  <circle cx="584" cy="180" r="105" fill="none" stroke="#fff4d8" stroke-width="3" opacity=".45"/>
  <g fill="#fff8e8" opacity=".72"><ellipse cx="178" cy="164" rx="100" ry="29"/><ellipse cx="117" cy="143" rx="62" ry="36"/><ellipse cx="225" cy="139" rx="69" ry="43"/></g>
  <path d="M0 405L169 226l105 113 107-93 197 170 90-86 132 101v206H0z" fill="#8da89a"/>
  <path d="M0 435l201-153 100 111 144-94 176 130 179-70v199H0z" fill="#587c70"/>
  <path d="M0 485l182-98 150 86 142-68 158 74 168-64v385H0z" fill="url(#hill)"/>
  <path d="M363 448c88 57 75 110 14 152-52 36-51 78 30 120 44 23 68 49 73 80H250c-20-69-11-125 46-167 72-53 63-95-9-139z" fill="url(#river)"/>
  <path d="M0 635c112-44 209-30 294 45-83 23-132 63-147 120H0z" fill="#244b40"/>
  <path d="M800 572c-112 1-198 50-248 146 90-14 159 15 192 82h56z" fill="#2b5546"/>
  <g stroke="#193e35" stroke-width="8" stroke-linecap="round"><path d="M104 615v119"/><path d="M671 549v133"/><path d="M721 598v104"/></g>
  <g fill="#1e493c"><path d="M104 475l-72 147h144z"/><path d="M104 520l-87 164h174z"/><path d="M671 427l-64 132h128z"/><path d="M671 474l-82 156h164z"/><path d="M721 503l-52 108h104z"/><path d="M721 545l-62 124h124z"/></g>
  <g fill="#efb074"><circle cx="85" cy="705" r="13"/><circle cx="126" cy="749" r="10"/><circle cx="610" cy="698" r="12"/><circle cx="690" cy="739" r="9"/></g>
  <g fill="#f7e6b7"><circle cx="58" cy="750" r="9"/><circle cx="168" cy="700" r="12"/><circle cx="570" cy="748" r="10"/><circle cx="738" cy="694" r="12"/></g>
  <g fill="none" stroke="#465e58" stroke-width="5" stroke-linecap="round"><path d="M310 174q17-16 34 0q17-16 34 0"/><path d="M397 121q12-12 24 0q12-12 24 0"/></g>
</svg>`
const defaultImage = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(artworkSvg)}`
const musicTracks: MusicTrack[] = [
  { title: '猪猪侠', artist: '陈洁丽', file: '陈洁丽-猪猪侠 (Single Version).mp3' },
  { title: '起风了', artist: '买辣椒也用券', file: '买辣椒也用券-起风了.mp3' },
  { title: '相思', artist: '毛阿敏', file: '毛阿敏-相思-《西游记后传》电视剧片尾曲.mp3' },
  { title: '奇迹再现', artist: '毛华锋', file: '毛华锋-奇迹再现-《迪迦奥特曼》特摄剧中文版片头曲.flac' },
  { title: '今生最爱 (DJ九零版)', artist: '田园', file: '田园-今生最爱 (DJ九零版).mp3' },
  { title: '月亮船', artist: '王英姿', file: '王英姿-月亮船-《快乐星球》电视剧片尾曲.mp3' },
  { title: '一样的月光', artist: '徐佳莹', file: '徐佳莹-一样的月光.mp3' },
]

const size = ref<PuzzleSize>(4)
const tiles = ref<number[]>([])
const moves = ref(0)
const seconds = ref(0)
const started = ref(false)
const paused = ref(false)
const previewing = ref(false)
const won = ref(false)
const showWinCover = ref(false)
const showNumbers = ref(false)
const message = ref('')
const currentImage = ref(defaultImage)
const artworkName = ref('山野来信')
const records = ref<Record<number, PuzzleRecord>>(loadRecords())
const soundEnabled = ref(false)
const confetti = ref<Array<{ id: number; color: string; left: number; delay: number; rotation: number }>>([])
const imageUpload = ref<HTMLInputElement | null>(null)
const bgmAudio = ref<HTMLAudioElement | null>(null)
const musicTrackIndex = ref(0)
const musicWantsToPlay = ref(false)
const musicPlaying = ref(false)
const musicMuted = ref(false)
const musicError = ref('')

let gameTimer: ReturnType<typeof setInterval> | undefined
let winTimer: ReturnType<typeof setTimeout> | undefined
let confettiTimer: ReturnType<typeof setTimeout> | undefined
let audioContext: AudioContext | null = null

const blankValue = computed(() => size.value * size.value - 1)
const currentBest = computed(() => records.value[size.value])
const currentTrack = computed(() => musicTracks[musicTrackIndex.value])
const musicStatus = computed(() => {
  const prefix = `${musicTrackIndex.value + 1} / ${musicTracks.length}`
  if (musicError.value) return `${prefix} · ${musicError.value}`
  let status = musicPlaying.value ? '播放中' : musicWantsToPlay.value ? '正在加载' : '已暂停'
  if (musicMuted.value) status += ' · 已静音'
  return `${prefix} · ${status}`
})

function loadRecords(): Record<number, PuzzleRecord> {
  try {
    return JSON.parse(localStorage.getItem('leisure-puzzle-records') || '{}')
  } catch {
    return {}
  }
}

function saveRecords() {
  try {
    localStorage.setItem('leisure-puzzle-records', JSON.stringify(records.value))
  } catch {
    message.value = '拼图完成，当前浏览器无法保存最佳纪录。'
  }
}

function formatTime(value: number) {
  const minutes = Math.floor(value / 60).toString().padStart(2, '0')
  const remaining = (value % 60).toString().padStart(2, '0')
  return `${minutes}:${remaining}`
}

function isAdjacent(first: number, second: number) {
  const firstRow = Math.floor(first / size.value)
  const secondRow = Math.floor(second / size.value)
  const firstCol = first % size.value
  const secondCol = second % size.value
  return Math.abs(firstRow - secondRow) + Math.abs(firstCol - secondCol) === 1
}

function availableMoves(blankIndex = tiles.value.indexOf(blankValue.value)) {
  const row = Math.floor(blankIndex / size.value)
  const col = blankIndex % size.value
  const choices = []
  if (row > 0) choices.push(blankIndex - size.value)
  if (row < size.value - 1) choices.push(blankIndex + size.value)
  if (col > 0) choices.push(blankIndex - 1)
  if (col < size.value - 1) choices.push(blankIndex + 1)
  return choices
}

function shuffleTiles() {
  tiles.value = Array.from({ length: size.value * size.value }, (_, index) => index)
  let previousBlank = -1
  for (let step = 0; step < size.value * size.value * 70; step++) {
    const blankIndex = tiles.value.indexOf(blankValue.value)
    const choices = availableMoves(blankIndex).filter(index => index !== previousBlank)
    const target = choices[Math.floor(Math.random() * choices.length)]
      ;[tiles.value[blankIndex], tiles.value[target]] = [tiles.value[target], tiles.value[blankIndex]]
    previousBlank = blankIndex
  }
  if (tiles.value.every((value, index) => value === index)) shuffleTiles()
}

function tileStyle(value: number, index: number): CSSProperties {
  const originalRow = Math.floor(value / size.value)
  const originalCol = value % size.value
  const row = Math.floor(index / size.value)
  const col = index % size.value
  return {
    width: `${100 / size.value}%`,
    height: `${100 / size.value}%`,
    transform: `translate(${col * 100}%, ${row * 100}%)`,
    backgroundImage: `url("${currentImage.value}")`,
    backgroundSize: `${size.value * 100}% ${size.value * 100}%`,
    backgroundPosition: `${originalCol * 100 / (size.value - 1)}% ${originalRow * 100 / (size.value - 1)}%`,
  }
}

function startTimer() {
  if (gameTimer) return
  gameTimer = setInterval(() => { seconds.value += 1 }, 1000)
}

function stopTimer() {
  clearInterval(gameTimer)
  gameTimer = undefined
}

function newGame() {
  stopTimer()
  clearTimeout(winTimer)
  clearTimeout(confettiTimer)
  moves.value = 0
  seconds.value = 0
  started.value = false
  paused.value = false
  previewing.value = false
  won.value = false
  showWinCover.value = false
  confetti.value = []
  shuffleTiles()
  message.value = `${size.value} × ${size.value} 拼图已打乱，移动图块即开始计时。`
}

function changeSize(value: PuzzleSize) {
  size.value = value
  newGame()
}

function attemptMove(value: number) {
  if (paused.value || previewing.value || won.value || value === blankValue.value) return
  const index = tiles.value.indexOf(value)
  const blankIndex = tiles.value.indexOf(blankValue.value)
  if (!isAdjacent(index, blankIndex)) {
    message.value = '这块暂时动不了，请选择空格旁边的图块。'
    playTone(150, 0.035)
    return
  }
  const nextTiles = [...tiles.value]
    ;[nextTiles[index], nextTiles[blankIndex]] = [nextTiles[blankIndex], nextTiles[index]]
  tiles.value = nextTiles
  moves.value += 1
  if (!started.value) {
    started.value = true
    startTimer()
  }
  message.value = moves.value === 1 ? '计时开始，慢慢来。' : '很好，继续寻找下一块的位置。'
  playTone(330, 0.035)
  if (tiles.value.every((tileValue, tileIndex) => tileValue === tileIndex)) finishGame()
}

function moveBlank(direction: string) {
  if (paused.value || previewing.value || won.value) return
  const blankIndex = tiles.value.indexOf(blankValue.value)
  const row = Math.floor(blankIndex / size.value)
  const col = blankIndex % size.value
  let target = -1
  if (direction === 'ArrowUp' && row > 0) target = blankIndex - size.value
  if (direction === 'ArrowDown' && row < size.value - 1) target = blankIndex + size.value
  if (direction === 'ArrowLeft' && col > 0) target = blankIndex - 1
  if (direction === 'ArrowRight' && col < size.value - 1) target = blankIndex + 1
  if (target >= 0) attemptMove(tiles.value[target])
}

function handleBoardKeydown(event: KeyboardEvent) {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
    event.preventDefault()
    moveBlank(event.key)
  }
}

function togglePause(forcePause = false) {
  if (!started.value || won.value || previewing.value) return
  paused.value = forcePause ? true : !paused.value
  if (paused.value) {
    stopTimer()
    message.value = '游戏已暂停，背景音乐不受影响。'
  } else {
    startTimer()
    message.value = '欢迎回来，继续拼图吧。'
  }
}

function togglePreview() {
  if (paused.value) return
  previewing.value = !previewing.value
  message.value = previewing.value ? '记住画面的颜色和线条，再回来接着拼。' : '继续拼图，移动图块即可。'
}

function finishGame() {
  won.value = true
  stopTimer()
  const previous = records.value[size.value]
  const isNewRecord = !previous || seconds.value < previous.time
    || (seconds.value === previous.time && moves.value < previous.moves)
  if (isNewRecord) {
    records.value = { ...records.value, [size.value]: { time: seconds.value, moves: moves.value } }
    saveRecords()
  }
  message.value = isNewRecord ? '新纪录！这一幅完成得很漂亮。' : '每一块都回到了自己的位置。'
  playWinSound()
  launchConfetti()
  winTimer = setTimeout(() => {
    if (won.value && !previewing.value) showWinCover.value = true
  }, 420)
}

function updateArtwork(image: string, name: string, isDefault = false) {
  currentImage.value = image
  artworkName.value = name
  if (isDefault && imageUpload.value) imageUpload.value.value = ''
  newGame()
}

function handleImageUpload(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (!file.type.startsWith('image/')) {
    message.value = '请选择图片文件。'
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    if (typeof reader.result !== 'string') return
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 1000
      canvas.height = 1000
      const context = canvas.getContext('2d')
      if (!context) {
        message.value = '当前浏览器无法处理这张图片。'
        return
      }
      const cropSize = Math.min(image.width, image.height)
      const sourceX = (image.width - cropSize) / 2
      const sourceY = (image.height - cropSize) / 2
      context.drawImage(image, sourceX, sourceY, cropSize, cropSize, 0, 0, 1000, 1000)
      updateArtwork(canvas.toDataURL('image/jpeg', 0.9), file.name)
      message.value = '图片已居中裁剪为正方形，开始拼图吧。'
      input.value = ''
    }
    image.onerror = () => { message.value = '这张图片无法读取，请换一张试试。' }
    image.src = reader.result
  }
  reader.onerror = () => { message.value = '图片读取失败，请重试。' }
  reader.readAsDataURL(file)
}

function playTone(frequency: number, duration: number, delay = 0) {
  if (!soundEnabled.value) return
  try {
    audioContext ||= new AudioContext()
    const oscillator = audioContext.createOscillator()
    const gain = audioContext.createGain()
    const start = audioContext.currentTime + delay
    oscillator.type = 'sine'
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.045, start)
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration)
    oscillator.connect(gain).connect(audioContext.destination)
    oscillator.start(start)
    oscillator.stop(start + duration)
  } catch {
    soundEnabled.value = false
  }
}

function playWinSound() {
  ;[392, 494, 587, 784].forEach((note, index) => playTone(note, 0.22, index * 0.1))
}

function toggleSound() {
  soundEnabled.value = !soundEnabled.value
  if (soundEnabled.value) playTone(440, 0.08)
}

function launchConfetti() {
  const colors = ['#e68a57', '#67a282', '#f0ca78', '#87aeb0', '#d47c72']
  confetti.value = Array.from({ length: 34 }, (_, index) => ({
    id: index,
    color: colors[index % colors.length],
    left: Math.random() * 100,
    delay: Math.random() * 0.55,
    rotation: Math.random() * 180,
  }))
  confettiTimer = setTimeout(() => { confetti.value = [] }, 2500)
}

function syncMusicState() {
  const audio = bgmAudio.value
  musicPlaying.value = Boolean(audio && !audio.paused && !musicError.value)
  musicMuted.value = audio?.muted || false
}

function loadTrack() {
  const audio = bgmAudio.value
  if (!audio) return
  musicError.value = ''
  audio.src = `/audio/${encodeURIComponent(currentTrack.value.file)}`
  audio.load()
  syncMusicState()
  if (musicWantsToPlay.value) void playBackgroundMusic()
}

async function playBackgroundMusic() {
  const audio = bgmAudio.value
  if (!audio) return
  musicWantsToPlay.value = true
  musicError.value = ''
  try {
    await audio.play()
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return
    musicWantsToPlay.value = false
    musicError.value = error instanceof DOMException && error.name === 'NotAllowedError'
      ? '请再次点击播放'
      : '音频加载失败，请切换歌曲'
  } finally {
    syncMusicState()
  }
}

function toggleBackgroundMusic() {
  const audio = bgmAudio.value
  if (!audio) return
  if (!audio.paused && !musicError.value) {
    musicWantsToPlay.value = false
    audio.pause()
  } else {
    if (musicError.value) loadTrack()
    void playBackgroundMusic()
  }
}

function switchTrack(direction: number) {
  musicTrackIndex.value = (musicTrackIndex.value + direction + musicTracks.length) % musicTracks.length
  loadTrack()
}

function toggleMusicMute() {
  const audio = bgmAudio.value
  if (audio) audio.muted = !audio.muted
}

function handleMusicError() {
  musicWantsToPlay.value = false
  musicError.value = '音频加载失败，请切换歌曲'
  syncMusicState()
}

function handleMusicEnded() {
  musicWantsToPlay.value = true
  switchTrack(1)
}

function handleVisibilityChange() {
  if (document.hidden && started.value && !paused.value && !won.value) togglePause(true)
}

onMounted(() => {
  newGame()
  loadTrack()
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  stopTimer()
  clearTimeout(winTimer)
  clearTimeout(confettiTimer)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  bgmAudio.value?.pause()
  void audioContext?.close()
})
</script>

<template>
  <section class="leisure-module" aria-labelledby="leisure-title">
    <header class="leisure-hero">
      <div>
        <p class="leisure-overline">TAKE A LITTLE BREAK</p>
        <h1 id="leisure-title">休闲娱乐</h1>
        <p>暂时放下任务，把打乱的风景一块块拼回来。</p>
      </div>
      <span class="leisure-badge"><i></i>今日宜放松</span>
    </header>

    <div class="game-layout">
      <section class="play-card" aria-label="滑块拼图游戏区">
        <div class="game-stats">
          <div><span>用时</span><strong>{{ formatTime(seconds) }}</strong></div>
          <div><span>步数</span><strong>{{ moves }}</strong></div>
          <div><span>当前难度最佳</span><strong class="best-value">{{ currentBest ? `${formatTime(currentBest.time)} ·
              ${currentBest.moves}步` : '暂无纪录' }}</strong></div>
        </div>

        <div class="board-shell">
          <div class="puzzle-board" :class="{ 'hide-numbers': !showNumbers, 'is-complete': won }" role="group"
            aria-label="滑块拼图，点击空格旁的图块或使用方向键移动" tabindex="0" @keydown="handleBoardKeydown">
            <button v-for="(value, index) in tiles" :key="value" class="puzzle-tile"
              :class="{ 'blank-tile': value === blankValue, movable: !won && !paused && !previewing && isAdjacent(index, tiles.indexOf(blankValue)) }"
              :style="tileStyle(value, index)" :tabindex="value === blankValue ? -1 : 0"
              :aria-hidden="value === blankValue ? true : undefined"
              :aria-label="value === blankValue ? '空格' : `图块 ${value + 1}`" type="button"
              @click="attemptMove(value)"><span v-if="value !== blankValue" class="tile-number">{{ value + 1
                }}</span></button>
          </div>

          <div v-if="previewing" class="board-cover preview-cover" aria-label="原图预览">
            <img :src="currentImage" alt="正在拼的原图">
          </div>
          <div v-if="paused" class="board-cover pause-cover">
            <strong>稍作休息</strong>
            <span>计时已暂停，点击“继续”回到拼图</span>
          </div>
          <div v-if="won && showWinCover && !previewing" class="board-cover win-cover">
            <span class="win-icon" aria-hidden="true">✓</span>
            <h2>拼图完成！</h2>
            <p class="win-result">{{ formatTime(seconds) }} · {{ moves }} 步</p>
            <p>{{ message }}</p>
            <div class="win-actions">
              <button class="game-secondary" type="button" @click="togglePreview">查看成品</button>
              <button class="game-primary" type="button" @click="newGame">再拼一次</button>
            </div>
          </div>
          <i v-for="piece in confetti" :key="piece.id" class="confetti"
            :style="{ left: `${piece.left}%`, background: piece.color, animationDelay: `${piece.delay}s`, transform: `rotate(${piece.rotation}deg)` }"></i>
        </div>

        <div class="under-board">
          <p aria-live="polite">{{ message }}</p>
          <button class="pause-button" type="button" :disabled="!started || won" @click="togglePause()">{{ paused ? '继续'
            : '暂停' }}</button>
        </div>
      </section>

      <aside class="game-settings">
        <section class="setting-section">
          <h2>选择难度</h2>
          <div class="difficulty-options">
            <button v-for="value in [3, 4, 5]" :key="value" :class="{ active: size === value }" type="button"
              @click="changeSize(value as PuzzleSize)">
              {{ value }} × {{ value }}<small>{{ value === 3 ? '轻松' : value === 4 ? '经典' : '挑战' }}</small>
            </button>
          </div>
        </section>

        <section class="setting-section">
          <button class="game-primary full-button" type="button" @click="newGame">重新打乱</button>
          <div class="setting-actions">
            <button class="game-secondary" type="button" @click="togglePreview">{{ previewing ? '返回拼图' : '预览原图'
              }}</button>
            <button class="game-secondary" type="button" :aria-pressed="soundEnabled" @click="toggleSound">音效：{{
              soundEnabled ? '开' : '关' }}</button>
          </div>
          <label class="number-switch"><span>显示图块编号</span><input v-model="showNumbers" type="checkbox"></label>
        </section>

        <section class="setting-section">
          <h2>背景音乐</h2>
          <div class="music-now-playing" :class="{ playing: musicPlaying }">
            <span class="music-disc" aria-hidden="true">BGM</span>
            <div class="music-copy">
              <strong :title="currentTrack.file">{{ currentTrack.title }} · {{ currentTrack.artist }}</strong>
              <span aria-live="polite">{{ musicStatus }}</span>
            </div>
          </div>
          <div class="music-controls">
            <button type="button" @click="switchTrack(-1)">上一首</button>
            <button class="music-play" type="button" @click="toggleBackgroundMusic">{{ musicPlaying ? '暂停' : '播放'
              }}</button>
            <button type="button" @click="switchTrack(1)">下一首</button>
            <button type="button" :aria-pressed="musicMuted" @click="toggleMusicMute">{{ musicMuted ? '取消静音' : '静音'
              }}</button>
          </div>
        </section>

        <section class="setting-section">
          <h2>拼图画面</h2>
          <div class="artwork-row">
            <img :src="currentImage" alt="当前拼图缩略图">
            <div><strong>{{ artworkName }}</strong><span>正方形裁剪 · 本地处理</span></div>
          </div>
          <input id="puzzle-image-upload" ref="imageUpload" class="upload-input" type="file" accept="image/*"
            @change="handleImageUpload">
          <label class="game-secondary upload-label" for="puzzle-image-upload">换成我的图片</label>
          <button v-if="currentImage !== defaultImage" class="restore-button" type="button"
            @click="updateArtwork(defaultImage, '山野来信', true)">恢复默认插画</button>
        </section>

        <section class="setting-section records-section">
          <h2>我的最佳纪录</h2>
          <div v-for="level in [3, 4, 5]" :key="level" class="record-row">
            <span>{{ level }} × {{ level }}</span>
            <strong>{{ records[level] ? `${formatTime(records[level].time)} · ${records[level].moves}步` : '—'
              }}</strong>
          </div>
        </section>

        <p class="game-tip">小技巧：先拼好第一行，再逐行归位。点击空格上下左右的图块即可移动，也可以使用键盘方向键。</p>
      </aside>
    </div>

    <audio ref="bgmAudio" preload="metadata" @play="syncMusicState" @pause="syncMusicState"
      @volumechange="syncMusicState" @ended="handleMusicEnded" @error="handleMusicError"></audio>
  </section>
</template>

<style scoped>
.leisure-module {
  --game-green: #356f58;
  --game-green-dark: #285642;
  --game-mint: #eaf3ec;
  --game-ink: #263c32;
  --game-muted: #75837b;
  --game-line: #e2e9e3;
  color: var(--game-ink);
}

.leisure-hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 25px;
}

.leisure-overline {
  margin: 0 0 8px;
  color: #779383;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 2.2px;
}

.leisure-hero h1 {
  margin: 0;
  color: #233e31;
  font-family: Georgia, 'Noto Serif SC', serif;
  font-size: 34px;
  font-weight: 600;
  letter-spacing: 1px;
}

.leisure-hero h1+p {
  margin: 9px 0 0;
  color: var(--game-muted);
  font-size: 13px;
}

.leisure-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 9px 14px;
  border: 1px solid #dbe8dd;
  border-radius: 999px;
  background: #f1f7f2;
  color: #527562;
  font-size: 12px;
  white-space: nowrap;
}

.leisure-badge i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #6b9c7b;
  box-shadow: 0 0 0 4px #dfece2;
}

.game-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 310px;
  align-items: start;
  gap: 22px;
}

.play-card,
.game-settings {
  border: 1px solid rgb(222 231 223 / 85%);
  border-radius: 18px;
  background: rgb(255 255 255 / 88%);
  box-shadow: 0 8px 30px rgb(43 70 52 / 5%);
}

.play-card {
  min-width: 0;
  padding: 22px;
}

.game-stats {
  display: grid;
  grid-template-columns: 1fr 1fr 1.45fr;
  margin-bottom: 18px;
}

.game-stats>div {
  padding: 0 17px;
  border-right: 1px solid var(--game-line);
}

.game-stats>div:first-child {
  padding-left: 0;
}

.game-stats>div:last-child {
  padding-right: 0;
  border: 0;
}

.game-stats span {
  display: block;
  margin-bottom: 5px;
  color: var(--game-muted);
  font-size: 10px;
}

.game-stats strong {
  font-size: 25px;
  font-variant-numeric: tabular-nums;
  font-weight: 650;
}

.game-stats .best-value {
  font-size: 15px;
  line-height: 31px;
}

.board-shell {
  position: relative;
  overflow: hidden;
  padding: 9px;
  border-radius: 17px;
  background: #254f40;
  box-shadow: 0 12px 25px rgb(30 66 51 / 14%);
}

.puzzle-board {
  position: relative;
  overflow: hidden;
  width: 100%;
  aspect-ratio: 1;
  border-radius: 10px;
  background: #1d3b32;
  outline: none;
}

.puzzle-board:focus-visible {
  box-shadow: 0 0 0 3px #a9c7b3;
}

.puzzle-tile {
  position: absolute;
  top: 0;
  left: 0;
  margin: 0;
  padding: 0;
  border: 1px solid rgb(255 255 255 / 30%);
  border-radius: 0;
  background-color: #d7e5cf;
  background-repeat: no-repeat;
  cursor: default;
  transition: transform .18s ease, filter .18s;
}

.puzzle-tile.movable {
  cursor: pointer;
}

.puzzle-tile.movable:hover {
  z-index: 1;
  filter: brightness(1.08);
  box-shadow: inset 0 0 0 2px rgb(255 255 255 / 75%);
}

.puzzle-tile:focus-visible {
  z-index: 2;
  outline: 3px solid #fff;
  outline-offset: -3px;
}

.blank-tile {
  opacity: 0;
  pointer-events: none;
}

.tile-number {
  position: absolute;
  top: 7px;
  left: 7px;
  display: grid;
  place-items: center;
  min-width: 24px;
  height: 24px;
  padding: 0 5px;
  border-radius: 7px;
  background: rgb(28 53 43 / 68%);
  color: #fff;
  font-size: 11px;
  box-shadow: 0 1px 4px rgb(0 0 0 / 12%);
}

.hide-numbers .tile-number {
  display: none;
}

.board-cover {
  position: absolute;
  z-index: 4;
  inset: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
}

.preview-cover img {
  width: 100%;
  height: 100%;
  border-radius: 10px;
  object-fit: cover;
}

.pause-cover {
  flex-direction: column;
  background: rgb(28 48 40 / 88%);
  color: #fff;
  text-align: center;
  backdrop-filter: blur(7px);
}

.pause-cover strong {
  margin-bottom: 9px;
  font-size: 25px;
}

.pause-cover span {
  color: rgb(255 255 255 / 70%);
  font-size: 12px;
}

.win-cover {
  flex-direction: column;
  padding: 20px;
  background: rgb(250 252 249 / 95%);
  text-align: center;
  backdrop-filter: blur(8px);
}

.win-icon {
  display: grid;
  place-items: center;
  width: 55px;
  height: 55px;
  margin-bottom: 12px;
  border-radius: 50%;
  background: var(--game-mint);
  color: var(--game-green);
  font-size: 27px;
  font-weight: 800;
}

.win-cover h2 {
  margin: 0 0 8px;
  font-size: 25px;
}

.win-cover p {
  margin: 4px 0;
  color: var(--game-muted);
  font-size: 12px;
}

.win-cover .win-result {
  color: var(--game-ink);
  font-size: 17px;
  font-weight: 700;
}

.win-actions {
  display: flex;
  gap: 9px;
  margin-top: 18px;
}

.under-board {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 15px;
}

.under-board p {
  margin: 0;
  color: var(--game-muted);
  font-size: 11px;
  line-height: 1.6;
}

.pause-button {
  flex: none;
  padding: 8px 12px;
  border: 1px solid var(--game-line);
  border-radius: 8px;
  background: #fff;
  color: #52685b;
  font-size: 12px;
}

.pause-button:disabled {
  opacity: .4;
  cursor: not-allowed;
}

.game-settings {
  padding: 20px;
}

.setting-section {
  margin-bottom: 18px;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--game-line);
}

.setting-section h2 {
  margin: 0 0 10px;
  color: var(--game-muted);
  font-size: 11px;
  font-weight: 500;
}

.difficulty-options {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 7px;
}

.difficulty-options button {
  padding: 9px 3px;
  border: 1px solid var(--game-line);
  border-radius: 10px;
  background: transparent;
  color: #52685b;
  font-size: 12px;
  font-weight: 650;
}

.difficulty-options button small {
  display: block;
  margin-top: 3px;
  color: #8a978f;
  font-size: 9px;
  font-weight: 400;
}

.difficulty-options button.active {
  border-color: var(--game-green);
  background: var(--game-green);
  color: #fff;
}

.difficulty-options button.active small {
  color: rgb(255 255 255 / 65%);
}

.game-primary,
.game-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 38px;
  padding: 0 13px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 600;
}

.game-primary {
  border: 1px solid var(--game-green);
  background: var(--game-green);
  color: #fff;
}

.game-primary:hover {
  border-color: var(--game-green-dark);
  background: var(--game-green-dark);
}

.game-secondary {
  border: 1px solid var(--game-line);
  background: #fff;
  color: #52685b;
}

.game-secondary:hover {
  border-color: #bfd0c3;
  background: #f9fcf9;
}

.full-button {
  width: 100%;
}

.setting-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 8px;
}

.number-switch {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 13px;
  color: #52685b;
  font-size: 12px;
  cursor: pointer;
}

.number-switch input {
  width: 34px;
  height: 18px;
  accent-color: var(--game-green);
}

.music-now-playing {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px;
  border-radius: 11px;
  background: var(--game-mint);
}

.music-disc {
  display: grid;
  place-items: center;
  flex: none;
  width: 25px;
  height: 25px;
  border: 7px solid var(--game-green);
  border-radius: 50%;
  background: #fff;
  color: var(--game-green);
  font-size: 6px;
  font-weight: 800;
}

.music-now-playing.playing .music-disc {
  animation: spin 4s linear infinite;
}

.music-copy {
  min-width: 0;
}

.music-copy strong {
  display: block;
  overflow: hidden;
  margin-bottom: 4px;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.music-copy span {
  display: block;
  color: var(--game-muted);
  font-size: 9px;
}

.music-controls {
  display: grid;
  grid-template-columns: .85fr 1fr .85fr .85fr;
  gap: 5px;
  margin-top: 9px;
}

.music-controls button {
  min-width: 0;
  padding: 8px 2px;
  border: 1px solid var(--game-line);
  border-radius: 8px;
  background: #fff;
  color: #52685b;
  font-size: 10px;
  white-space: nowrap;
}

.music-controls button.music-play {
  border-color: var(--game-green);
  background: var(--game-green);
  color: #fff;
}

.artwork-row {
  display: flex;
  align-items: center;
  gap: 11px;
}

.artwork-row img {
  flex: none;
  width: 50px;
  height: 50px;
  border: 2px solid #fff;
  border-radius: 10px;
  object-fit: cover;
  box-shadow: 0 2px 10px rgb(36 65 48 / 12%);
}

.artwork-row div {
  min-width: 0;
}

.artwork-row strong {
  display: block;
  overflow: hidden;
  margin-bottom: 4px;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.artwork-row span {
  color: var(--game-muted);
  font-size: 9px;
}

.upload-input {
  position: absolute;
  overflow: hidden;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.upload-label {
  width: 100%;
  margin-top: 12px;
  box-sizing: border-box;
  cursor: pointer;
}

.restore-button {
  display: block;
  margin: 8px auto 0;
  padding: 3px 6px;
  border: 0;
  background: transparent;
  color: var(--game-green);
  font-size: 10px;
}

.records-section {
  margin-bottom: 14px;
}

.record-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-top: 9px;
  font-size: 11px;
}

.record-row span {
  color: var(--game-muted);
}

.record-row strong {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.game-tip {
  margin: 0;
  padding: 11px 12px;
  border-radius: 10px;
  background: var(--game-mint);
  color: #61766a;
  font-size: 10px;
  line-height: 1.7;
}

.confetti {
  position: absolute;
  z-index: 6;
  top: -12px;
  width: 8px;
  height: 13px;
  border-radius: 2px;
  pointer-events: none;
  animation: fall 1.8s ease-in forwards;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes fall {
  to {
    transform: translateY(650px) rotate(540deg);
    opacity: 0;
  }
}

@media (max-width: 1100px) {
  .game-layout {
    grid-template-columns: 1fr;
  }

  .game-settings {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0 24px;
  }

  .game-tip {
    grid-column: 1 / -1;
  }
}

@media (max-width: 640px) {
  .leisure-hero {
    align-items: flex-start;
  }

  .leisure-hero h1 {
    font-size: 28px;
  }

  .leisure-badge {
    display: none;
  }

  .play-card {
    padding: 14px;
    border-radius: 15px;
  }

  .game-settings {
    display: block;
    padding: 16px;
  }

  .game-stats>div {
    padding: 0 10px;
  }

  .game-stats strong {
    font-size: 21px;
  }

  .game-stats .best-value {
    font-size: 12px;
    line-height: 27px;
  }

  .board-shell {
    padding: 7px;
  }

  .board-cover {
    inset: 7px;
  }

  .tile-number {
    top: 4px;
    left: 4px;
    min-width: 19px;
    height: 19px;
    font-size: 9px;
  }

  .under-board {
    align-items: flex-start;
  }
}

@media (prefers-reduced-motion: reduce) {
  .puzzle-tile {
    transition: none;
  }

  .music-now-playing.playing .music-disc,
  .confetti {
    animation: none;
  }
}
</style>
