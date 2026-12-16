export interface ShortVideoRenderOptions {
  primary: string
  accent: string
  intensity: number
  headline: string
}

interface Particle {
  angle: number
  radius: number
  depth: number
  phase: number
  speed: number
  x: number
  y: number
  size: number
}

interface TextPoint {
  x: number
  y: number
}

const WIDTH = 540
const HEIGHT = 960
const PARTICLE_COUNT = 740
const FULL_TURN = Math.PI * 2

function smoothstep(start: number, end: number, value: number) {
  const progress = Math.max(0, Math.min(1, (value - start) / (end - start)))
  return progress * progress * (3 - 2 * progress)
}

function mix(start: number, end: number, amount: number) {
  return start + (end - start) * amount
}

function rgba(hex: string, opacity: number) {
  const value = Number.parseInt(hex.replace('#', ''), 16)
  return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${opacity})`
}

export function createShortVideoRenderer(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('当前浏览器无法绘制动画，请换用支持 Canvas 的浏览器。')

  const scale = Math.min(window.devicePixelRatio || 1, 1.5)
  canvas.width = Math.round(WIDTH * scale)
  canvas.height = Math.round(HEIGHT * scale)
  context.setTransform(scale, 0, 0, scale, 0, 0)

  const textCanvas = document.createElement('canvas')
  textCanvas.width = WIDTH
  textCanvas.height = HEIGHT
  const textContext = textCanvas.getContext('2d', { willReadFrequently: true })
  if (!textContext) throw new Error('当前浏览器无法创建文字粒子效果。')

  let randomSeed = 137
  function random() {
    randomSeed = (randomSeed * 16807) % 2147483647
    return (randomSeed - 1) / 2147483646
  }

  const particles: Particle[] = Array.from({ length: PARTICLE_COUNT }, () => ({
    angle: random() * FULL_TURN,
    radius: 65 + random() * 160,
    depth: random(),
    phase: random() * FULL_TURN,
    speed: 0.2 + random() * 0.7,
    x: random() * WIDTH,
    y: random() * HEIGHT,
    size: 0.7 + random() * 1.5,
  }))
  const stars = Array.from({ length: 105 }, () => ({
    x: random() * WIDTH,
    y: random() * HEIGHT,
    phase: random() * FULL_TURN,
    size: 0.3 + random() * 0.9,
  }))
  let cachedHeadline = ''
  let textPoints: TextPoint[] = []
  let destroyed = false

  function prepareText(headline: string) {
    if (headline === cachedHeadline && textPoints.length) return
    cachedHeadline = headline
    textContext.clearRect(0, 0, WIDTH, HEIGHT)
    const text = headline.trim().slice(0, 6) || '自由生长'
    const fontSize = Math.min(108, Math.floor(438 / text.length))
    textContext.fillStyle = '#fff'
    textContext.font = `800 ${fontSize}px "Microsoft YaHei", "Noto Sans SC", sans-serif`
    textContext.textAlign = 'center'
    textContext.textBaseline = 'middle'
    textContext.fillText(text, WIDTH / 2, 516)

    // 只在字幕变化时采样；播放和拖动进度时复用同一组文字坐标。
    const pixels = textContext.getImageData(0, 420, WIDTH, 180).data
    const targets: TextPoint[] = []
    for (let y = 0; y < 180; y += 3) {
      for (let x = 30; x < WIDTH - 30; x += 3) {
        if (pixels[(y * WIDTH + x) * 4 + 3] > 100) {
          targets.push({ x, y: y + 420 })
        }
      }
    }
    textPoints = targets.length ? targets : [{ x: WIDTH / 2, y: 516 }]
  }

  function drawBackdrop(time: number, primary: string, accent: string, pulse: number) {
    context.globalCompositeOperation = 'source-over'
    context.globalAlpha = 1
    context.fillStyle = '#051418'
    context.fillRect(0, 0, WIDTH, HEIGHT)

    const haze = context.createRadialGradient(330, 490, 20, 270, 530, 430)
    haze.addColorStop(0, rgba(primary, 0.12 + pulse * 0.025))
    haze.addColorStop(0.6, rgba(primary, 0.025))
    haze.addColorStop(1, 'transparent')
    context.fillStyle = haze
    context.fillRect(0, 0, WIDTH, HEIGHT)

    const lowerGlow = context.createRadialGradient(390, 840, 0, 390, 840, 350)
    lowerGlow.addColorStop(0, rgba(accent, 0.08))
    lowerGlow.addColorStop(1, 'transparent')
    context.fillStyle = lowerGlow
    context.fillRect(0, 0, WIDTH, HEIGHT)

    context.strokeStyle = rgba(primary, 0.035)
    context.lineWidth = 0.6
    context.beginPath()
    for (let x = 0; x <= WIDTH; x += 45) {
      context.moveTo(x, 0)
      context.lineTo(x, HEIGHT)
    }
    for (let y = -45; y <= HEIGHT; y += 45) {
      const offset = (time * 4) % 45
      context.moveTo(0, y + offset)
      context.lineTo(WIDTH, y + offset)
    }
    context.stroke()

    for (const star of stars) {
      const opacity = 0.18 + (Math.sin(time * 0.75 + star.phase) + 1) * 0.2
      context.fillStyle = rgba(primary, opacity)
      context.fillRect(star.x, (star.y + time * 1.7) % HEIGHT, star.size, star.size)
    }
  }

  function drawOrbit(time: number, primary: string, accent: string, opacity: number) {
    if (opacity <= 0) return
    context.save()
    context.translate(270, 530)
    context.globalCompositeOperation = 'lighter'
    for (let index = 0; index < 5; index++) {
      context.save()
      context.rotate(-0.6 + index * 0.3 + Math.sin(time * 0.25) * 0.12)
      context.strokeStyle = rgba(index % 2 ? accent : primary, opacity * (index === 2 ? 0.55 : 0.2))
      context.lineWidth = index === 2 ? 1.3 : 0.65
      context.beginPath()
      context.ellipse(0, 0, 190 + index * 9, 54 + index * 12, 0, 0, FULL_TURN)
      context.stroke()

      const angle = time * (0.45 + index * 0.12) + index * 1.7
      const x = Math.cos(angle) * (190 + index * 9)
      const y = Math.sin(angle) * (54 + index * 12)
      context.fillStyle = index % 2 ? accent : primary
      context.globalAlpha = opacity * 0.85
      context.beginPath()
      context.arc(x, y, index === 2 ? 3.1 : 1.8, 0, FULL_TURN)
      context.fill()
      context.restore()
    }

    const core = context.createRadialGradient(0, 0, 0, 0, 0, 75)
    core.addColorStop(0, rgba(accent, opacity * 0.52))
    core.addColorStop(0.12, rgba(primary, opacity * 0.4))
    core.addColorStop(1, 'transparent')
    context.fillStyle = core
    context.fillRect(-75, -75, 150, 150)
    context.restore()
  }

  function render(time: number, options: ShortVideoRenderOptions) {
    if (destroyed) return
    const elapsed = Math.max(0, Math.min(18, time))
    const intensity = Math.max(0.4, Math.min(1.4, options.intensity))
    const pulse = Math.pow((Math.sin(elapsed * Math.PI * 2.4) + 1) / 2, 7)
    const gather = smoothstep(0.6, 5.2, elapsed)
    const textIn = smoothstep(8.7, 10.3, elapsed)
    const burst = smoothstep(12.8, 15.1, elapsed)
    const returnToOrbit = smoothstep(16.1, 18, elapsed)
    const orbitVisibility = (0.25 + gather * 0.75) * (1 - textIn * 0.82) + returnToOrbit * 0.5
    prepareText(options.headline)
    drawBackdrop(elapsed, options.primary, options.accent, pulse)
    drawOrbit(elapsed, options.primary, options.accent, Math.min(1, orbitVisibility))

    context.globalCompositeOperation = 'lighter'
    const primaryColor = rgba(options.primary, 0.65)
    const accentColor = rgba(options.accent, 0.9)

    // 每一帧都由时间独立计算位置，暂停和任意寻帧不会积累旧画面。
    for (let index = 0; index < particles.length; index++) {
      const particle = particles[index]
      const angle = particle.angle + elapsed * particle.speed * 0.35
      const radius = particle.radius * (1 + pulse * 0.035 * intensity)
      const orbitX = 270 + Math.cos(angle) * radius
      const orbitY = 530 + Math.sin(angle) * radius * 0.4 + Math.cos(particle.phase + elapsed * 0.4) * 30
      const scatterX = particle.x + Math.sin(elapsed * 0.22 + particle.phase) * 28
      const scatterY = particle.y + Math.cos(elapsed * 0.16 + particle.angle) * 35
      let x = mix(scatterX, orbitX, gather)
      let y = mix(scatterY, orbitY, gather)
      const target = textPoints[Math.floor(index / particles.length * textPoints.length)]
      x = mix(x, target.x + Math.sin(particle.phase + elapsed * 2) * 0.6, textIn)
      y = mix(y, target.y + Math.cos(particle.phase + elapsed * 2) * 0.6, textIn)

      const burstRadius = (75 + particle.depth * 350) * intensity
      const burstX = 270 + Math.cos(particle.angle + elapsed * 0.1) * burstRadius
      const burstY = 530 + Math.sin(particle.angle + elapsed * 0.1) * burstRadius * 1.1
      x = mix(x, burstX, burst)
      y = mix(y, burstY, burst)
      x = mix(x, orbitX, returnToOrbit)
      y = mix(y, orbitY, returnToOrbit)

      const twinkle = 0.45 + (Math.sin(elapsed * 1.8 + particle.phase) + 1) * 0.22
      const size = particle.size * (0.7 + intensity * 0.35)
      context.globalAlpha = twinkle
      context.fillStyle = index % 5 === 0 ? accentColor : primaryColor
      context.fillRect(x - size / 2, y - size / 2, size, size)

      if (index % 49 === 0) {
        context.globalAlpha = twinkle * 0.5
        context.fillRect(x - 4, y - 0.35, 8, 0.7)
        context.fillRect(x - 0.35, y - 4, 0.7, 8)
      }
    }

    context.globalAlpha = 1
    context.globalCompositeOperation = 'source-over'
    const vignette = context.createRadialGradient(270, 490, 210, 270, 490, 640)
    vignette.addColorStop(0, 'transparent')
    vignette.addColorStop(1, 'rgba(0,5,10,0.72)')
    context.fillStyle = vignette
    context.fillRect(0, 0, WIDTH, HEIGHT)

    const sweep = (elapsed * 62) % (HEIGHT + 140) - 140
    context.fillStyle = rgba(options.primary, 0.025)
    context.fillRect(0, sweep, WIDTH, 1)
    context.strokeStyle = rgba(options.primary, 0.16)
    context.lineWidth = 0.7
    context.beginPath()
    context.moveTo(26, 330)
    context.lineTo(26, 356)
    context.moveTo(26, 330)
    context.lineTo(52, 330)
    context.moveTo(514, 690)
    context.lineTo(514, 664)
    context.moveTo(514, 690)
    context.lineTo(488, 690)
    context.stroke()
  }

  function destroy() {
    destroyed = true
    particles.length = 0
    stars.length = 0
    textPoints = []
    textCanvas.width = 0
    textCanvas.height = 0
  }

  return { render, destroy }
}
