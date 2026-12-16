import type { ShortVideoRenderOptions } from './shortVideoRenderer'

interface Point { x: number; y: number }
type PoseFrame = readonly [number, number, number, number, number, number, number, number, number, number, number]

const WIDTH = 540
const HEIGHT = 960
const TAU = Math.PI * 2
// 位移、躯干倾斜、左右上下臂、左右大腿小腿、裙摆张开程度。
const CHOREOGRAPHY: readonly PoseFrame[] = [
  [-12, -.03, -.65, -.4, .9, 1.7, -.12, .05, .15, -.1, .15],
  [24, .06, -1.3, -1, .25, .6, -.05, .15, .38, -.2, .2],
  [-28, -.07, -.25, -.9, 1.3, 1, -.38, .2, .05, -.15, .3],
  [20, .04, -1.8, -1.2, .7, .3, -.05, .1, .3, -.1, .35],
  [0, 0, -2.45, 2.75, 2.45, -2.75, .1, -.03, -.1, .03, .8],
  [0, -.03, -2.3, 2.5, 2.3, -2.5, -.15, .02, .15, -.02, 1],
  [0, .04, -1.5, -1.2, 1.5, 1.2, -.12, .04, .12, -.04, 1],
  [18, -.06, -1.1, -1.7, 2.5, -2.5, -.2, .1, .15, -.05, .7],
  [0, 0, -2.3, 2.5, .85, 1.5, .28, -.25, -.25, .2, .3],
  [24, .08, -.9, -.4, 2.3, -2.5, -.15, -.1, .3, -.3, .4],
  [-24, -.08, -2.4, 2.7, .75, .4, -.35, .15, .18, -.15, .4],
  [0, .02, -1.4, .4, 1.4, -.4, .2, -.18, -.18, .15, .5],
  [0, 0, -2.4, 2.7, 2.4, -2.7, -.1, .05, .1, -.05, .8],
  [18, -.05, -1.5, -1.2, 2.3, -2.7, -.25, .15, .2, -.1, .8],
  [-12, .04, -1.7, -2.1, 1.7, 2.1, -.12, .06, .12, -.04, .6],
  [0, -.02, -1.3, -1.8, 2.45, -2.6, -.22, .05, .12, -.03, .4],
  [0, -.02, -1.3, -1.8, 2.45, -2.6, -.22, .05, .12, -.03, .4],
]

function smooth(value: number) {
  const x = Math.max(0, Math.min(1, value))
  return x * x * (3 - 2 * x)
}

function rgba(hex: string, opacity: number) {
  const value = Number.parseInt(hex.replace('#', ''), 16)
  return `rgba(${value >> 16 & 255},${value >> 8 & 255},${value & 255},${Math.max(0, Math.min(1, opacity))})`
}

function shade(hex: string, amount: number) {
  const value = Number.parseInt(hex.replace('#', ''), 16)
  return `rgb(${Math.round((value >> 16 & 255) * amount)},${Math.round((value >> 8 & 255) * amount)},${Math.round((value & 255) * amount)})`
}

function joint(origin: Point, length: number, angle: number): Point {
  return { x: origin.x + Math.sin(angle) * length, y: origin.y + Math.cos(angle) * length }
}

function getPose(time: number): PoseFrame {
  const index = Math.min(CHOREOGRAPHY.length - 2, Math.floor(time / 1.125))
  const amount = smooth((time - index * 1.125) / 1.125)
  const from = CHOREOGRAPHY[index]
  const to = CHOREOGRAPHY[index + 1]
  const blend = (field: number) => from[field] + (to[field] - from[field]) * amount
  return [blend(0), blend(1), blend(2), blend(3), blend(4), blend(5), blend(6), blend(7), blend(8), blend(9), blend(10)]
}

export function createDanceVideoRenderer(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('当前浏览器无法绘制舞蹈动画。')
  const scale = Math.min(window.devicePixelRatio || 1, 1.5)
  canvas.width = Math.round(WIDTH * scale)
  canvas.height = Math.round(HEIGHT * scale)
  context.setTransform(scale, 0, 0, scale, 0, 0)
  let destroyed = false
  const stars = Array.from({ length: 76 }, (_, index) => ({
    x: (index * 173.27 + 31) % WIDTH,
    y: (index * 97.73 + 57) % 820,
    phase: index * 1.37,
    size: .6 + (index % 4) * .35,
  }))

  function ellipse(x: number, y: number, radiusX: number, radiusY: number, fill: string | CanvasGradient | CanvasPattern) {
    context.fillStyle = fill
    context.beginPath()
    context.ellipse(x, y, radiusX, radiusY, 0, 0, TAU)
    context.fill()
  }

  function glow(x: number, y: number, radius: number, color: string, opacity: number) {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, rgba(color, opacity))
    gradient.addColorStop(1, rgba(color, 0))
    context.fillStyle = gradient
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }

  function drawBackground(scene: number, time: number, options: ShortVideoRenderOptions) {
    const colors = [['#071e2e', '#163e47'], ['#391e47', '#b47870'], ['#10102d', '#29124c'], ['#101d36', '#214c4b']][scene]
    const gradient = context.createLinearGradient(0, 0, 0, 820)
    gradient.addColorStop(0, colors[0])
    gradient.addColorStop(1, colors[1])
    context.fillStyle = gradient
    context.fillRect(0, 0, WIDTH, HEIGHT)
    glow(270, 470, 400, options.primary, .12 * options.intensity)

    if (scene === 1) {
      const sunset = context.createLinearGradient(0, 325, 0, 650)
      sunset.addColorStop(0, '#ffd8a9')
      sunset.addColorStop(1, '#e08b96')
      ellipse(270, 485, 154, 154, sunset)
      context.fillStyle = '#283345'
      for (let i = 0; i < 14; i++) {
        const height = 35 + (i * 53 % 90)
        context.fillRect(i * 43 - 14, 695 - height, 34, height)
      }
    } else if (scene === 2) {
      context.lineWidth = 1.2
      for (let index = 0; index < 3; index++) {
        context.strokeStyle = rgba(index % 2 ? options.accent : options.primary, .35 - index * .08)
        context.strokeRect(83 + index * 21, 303 + index * 18, 374 - index * 42, 486 - index * 28)
      }
      for (let index = 0; index < 29; index++) {
        const height = 10 + (Math.sin(time * 3 + index * .8) + 1) * 20
        context.fillStyle = rgba(index % 3 ? options.primary : options.accent, .25)
        context.fillRect(54 + index * 15, 827 - height, 5, height)
      }
    } else {
      ellipse(412, 188, 29, 29, '#d6ebeb')
      ellipse(422, 179, 25, 25, colors[0])
      glow(410, 188, 73, options.accent, .1)
    }

    for (const star of stars) {
      const alpha = .14 + (Math.sin(time * .7 + star.phase) + 1) * .17
      ellipse(star.x, star.y, star.size, star.size, rgba(scene === 1 ? options.accent : options.primary, alpha))
    }
    const angle = Math.sin(time * .4) * 95
    for (const side of [-1, 1]) {
      const beam = context.createLinearGradient(270 + side * 220, 180, 270, 800)
      beam.addColorStop(0, rgba(options.primary, .08 * options.intensity))
      beam.addColorStop(1, rgba(options.primary, 0))
      context.fillStyle = beam
      context.beginPath()
      context.moveTo(270 + side * 220, 180)
      context.lineTo(270 + side * 100 + angle, 800)
      context.lineTo(270 - side * 180 + angle, 800)
      context.closePath()
      context.fill()
    }
  }

  function drawStage(time: number, options: ShortVideoRenderOptions) {
    const floor = context.createLinearGradient(0, 690, 0, HEIGHT)
    floor.addColorStop(0, 'rgba(3,16,28,0)')
    floor.addColorStop(.48, 'rgba(3,16,28,.8)')
    floor.addColorStop(1, '#071923')
    context.fillStyle = floor
    context.fillRect(0, 690, WIDTH, 270)
    glow(270, 795, 260, options.primary, .15)
    ellipse(270, 796, 210, 31, rgba(options.primary, .07))
    context.strokeStyle = rgba(options.primary, .3)
    context.lineWidth = .8
    context.beginPath()
    context.ellipse(270, 796, 210, 31, 0, 0, TAU)
    context.stroke()
    context.strokeStyle = rgba(options.accent, .13)
    context.beginPath()
    for (let index = -3; index <= 3; index++) {
      context.moveTo(270 + index * 36, 790)
      context.lineTo(270 + index * 140, 960)
    }
    context.stroke()
    for (let index = 0; index < 15; index++) {
      const angle = index * .67 + time * .35
      const x = 270 + Math.cos(angle) * (155 + index % 3 * 22)
      const y = 565 + Math.sin(angle) * 130
      ellipse(x, y, 1.2, 1.2, rgba(options.accent, .3))
    }
  }

  function strokeSegment(from: Point, to: Point, width: number, color: string) {
    context.strokeStyle = color
    context.lineWidth = width
    context.lineCap = 'round'
    context.beginPath()
    context.moveTo(from.x, from.y)
    context.lineTo(to.x, to.y)
    context.stroke()
  }

  function drawHand(point: Point, angle: number, side: number, accent: string) {
    context.save()
    context.translate(point.x, point.y)
    context.rotate(-angle)
    ellipse(0, 3, 5.4, 8, '#f5c7b5')
    for (let finger = 0; finger < 4; finger++) {
      strokeSegment({ x: -3.3 + finger * 2.1, y: 7 }, { x: -4 + finger * 2.6, y: 15 - Math.abs(1.5 - finger) * 1.5 }, 1.8, '#f6ccb9')
    }
    strokeSegment({ x: side * 3, y: 2 }, { x: side * 9, y: 7 }, 2.4, '#edb09f')
    strokeSegment({ x: -5, y: -4 }, { x: 5, y: -4 }, 2, accent)
    context.restore()
  }

  function drawArm(side: number, upperAngle: number, lowerAngle: number, options: ShortVideoRenderOptions) {
    const shoulder = { x: side * 31, y: -103 }
    const elbow = joint(shoulder, 62, upperAngle)
    const wrist = joint(elbow, 56, lowerAngle)
    strokeSegment(shoulder, elbow, 15, '#d99d91')
    strokeSegment({ x: shoulder.x - 1, y: shoulder.y }, { x: elbow.x - 1, y: elbow.y }, 11, '#f0bfae')
    strokeSegment(elbow, wrist, 11, '#f5c7b5')
    ellipse(elbow.x, elbow.y, 6, 6, '#efbdac')
    drawHand(wrist, lowerAngle, side, options.accent)
  }

  function drawLeg(side: number, thighAngle: number, shinAngle: number, accent: string) {
    const hip = { x: side * 20, y: 70 }
    const knee = joint(hip, 82, thighAngle)
    const ankle = joint(knee, 69, shinAngle)
    strokeSegment(hip, knee, 17, '#d59c92')
    strokeSegment(hip, knee, 12, '#ecc4b4')
    strokeSegment(knee, ankle, 11, '#efc8b7')
    context.save()
    context.translate(ankle.x, ankle.y)
    context.rotate(-shinAngle * .4)
    context.fillStyle = '#342b42'
    context.beginPath()
    context.moveTo(-6, -2)
    context.quadraticCurveTo(3, 4, 14 + side * 3, 7)
    context.quadraticCurveTo(18, 14, 2, 13)
    context.lineTo(-8, 9)
    context.closePath()
    context.fill()
    strokeSegment({ x: -4, y: 8 }, { x: -5, y: 16 }, 3, '#302a3a')
    strokeSegment({ x: -5, y: 0 }, { x: 5, y: 1 }, 2, accent)
    context.restore()
  }

  function drawHair(time: number, facing: number) {
    const drift = Math.sin(time * 2.3) * 9 + Math.sin(time * 1.2) * 6
    context.fillStyle = '#282135'
    context.beginPath()
    context.moveTo(-34, -162)
    context.bezierCurveTo(-49, -224, 39, -220, 38, -161)
    context.bezierCurveTo(43, -112, 27 + drift, -45, 49 + drift, -19)
    context.bezierCurveTo(6, -11, -31, -29, -39, -76)
    context.bezierCurveTo(-48, -114, -43, -139, -34, -162)
    context.fill()
    context.strokeStyle = facing < 0 ? '#5e4359' : '#5a3c51'
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(21, -191)
    context.bezierCurveTo(41, -157, 12 + drift, -71, 34 + drift, -38)
    context.stroke()
  }

  function drawHead(time: number, tilt: number, facing: number, accent: string) {
    context.save()
    context.translate(0, -162)
    context.rotate(-tilt * .6 + Math.sin(time * 1.5) * .035)
    if (facing > -.05) {
      const skin = context.createLinearGradient(-23, -27, 26, 31)
      skin.addColorStop(0, '#ffdec5')
      skin.addColorStop(1, '#e8aa9b')
      context.fillStyle = skin
      context.beginPath()
      context.ellipse(0, 0, 27, 35, 0, 0, TAU)
      context.fill()
      ellipse(-25, 4, 4, 8, '#efbba7')
      ellipse(25, 4, 4, 8, '#efbba7')
      for (const side of [-1, 1]) {
        context.strokeStyle = '#50333f'
        context.lineWidth = 1.8
        context.beginPath()
        context.moveTo(side * 6, -5)
        context.quadraticCurveTo(side * 13, -10, side * 19, -5)
        context.stroke()
        ellipse(side * 12, -3.5, 2.5, 3.4, '#392c39')
        ellipse(side * 11.3, -4.5, .9, 1.2, '#fff8e9')
        ellipse(side * 17, 9, 5.8, 2.2, 'rgba(218,109,123,.22)')
      }
      context.strokeStyle = '#c17f77'
      context.lineWidth = 1
      context.beginPath()
      context.moveTo(1, 2)
      context.quadraticCurveTo(-1, 10, 3, 9)
      context.stroke()
      context.strokeStyle = '#a95969'
      context.lineWidth = 1.8
      context.beginPath()
      context.moveTo(-7, 17)
      context.quadraticCurveTo(0, 23, 8, 16)
      context.stroke()
    } else {
      ellipse(0, -1, 29, 37, '#2b2238')
      strokeSegment({ x: -15, y: -12 }, { x: -7, y: 19 }, 1.2, '#66445b')
    }
    context.fillStyle = '#2e243b'
    context.beginPath()
    context.moveTo(-29, 7)
    context.bezierCurveTo(-42, -48, 30, -52, 30, -4)
    context.bezierCurveTo(12, -23, 13, -25, -4, -29)
    context.quadraticCurveTo(-16, -11, -29, 7)
    context.fill()
    ellipse(23, 13, 2.2, 4.5, accent)
    ellipse(-24, 13, 2.2, 4.5, accent)
    context.restore()
  }

  function drawDress(time: number, flare: number, options: ShortVideoRenderOptions) {
    const width = 81 + flare * 43
    const wave = Math.sin(time * 4.2) * (4 + flare * 7)
    const fabric = context.createLinearGradient(-90, -110, 100, 144)
    fabric.addColorStop(0, rgba(options.primary, .98))
    fabric.addColorStop(.4, shade(options.primary, .55))
    fabric.addColorStop(.72, rgba(options.primary, .92))
    fabric.addColorStop(1, shade(options.primary, .32))
    context.fillStyle = fabric
    context.beginPath()
    context.moveTo(-32, -108)
    context.lineTo(-14, -109)
    context.quadraticCurveTo(0, -87, 14, -109)
    context.lineTo(32, -108)
    context.bezierCurveTo(31, -74, 22, -51, 25, -22)
    context.bezierCurveTo(45, 6, width - 14, 63, width, 120 + wave)
    context.quadraticCurveTo(15, 146 - wave, -width, 120 - wave)
    context.bezierCurveTo(-width + 13, 63, -45, 6, -25, -22)
    context.bezierCurveTo(-22, -51, -31, -74, -32, -108)
    context.fill()
    context.lineCap = 'round'
    for (let index = -3; index <= 3; index++) {
      context.strokeStyle = rgba(index % 2 ? options.accent : '#e7fff0', .16)
      context.lineWidth = index === 0 ? 2.5 : 1.1
      context.beginPath()
      context.moveTo(index * 7, -18)
      context.quadraticCurveTo(index * width * .22, 55, index * width * .26, 126 - Math.abs(index) * 2 + wave * index / 4)
      context.stroke()
    }
    context.strokeStyle = rgba(options.accent, .8)
    context.lineWidth = 1.8
    context.beginPath()
    context.moveTo(-width, 120 - wave)
    context.quadraticCurveTo(15, 146 - wave, width, 120 + wave)
    context.stroke()
    strokeSegment({ x: -25, y: -20 }, { x: 25, y: -20 }, 3, options.accent)
    ellipse(0, -20, 3.5, 4.5, '#fff2c7')
  }

  function drawDancer(time: number, options: ShortVideoRenderOptions) {
    const pose = getPose(time)
    const turn = smooth((time - 4.9) / 2.9) * TAU + smooth((time - 13) / 2.4) * TAU
    const facing = Math.cos(turn)
    const bounce = Math.sin(time * Math.PI * 2.1) * 3.2 * (1 - smooth((time - 16.5) / 1.5))
    ellipse(270 + pose[0] * .7, 797, 65 + pose[10] * 20, 9, 'rgba(0,5,15,.32)')
    context.save()
    context.translate(270 + pose[0], 548 + bounce)
    // 转身保留侧面厚度，避免 90° 时整个人被压成一条线。
    context.scale(.4 + Math.abs(facing) * .6, 1)
    context.rotate(pose[1])
    drawHair(time, facing)
    drawLeg(-1, pose[6], pose[7], options.accent)
    drawLeg(1, pose[8], pose[9], options.accent)
    drawArm(1, pose[4], pose[5], options)
    strokeSegment({ x: 0, y: -135 }, { x: 0, y: -103 }, 17, '#efbda9')
    drawDress(time, pose[10], options)
    drawArm(-1, pose[2], pose[3], options)
    drawHead(time, pose[1], facing, options.accent)
    context.restore()
  }

  function drawTransition(time: number, options: ShortVideoRenderOptions) {
    for (const boundary of [4.5, 9, 13.5]) {
      const progress = (time - boundary + .22) / .68
      if (progress < 0 || progress > 1) continue
      const x = -600 + smooth(progress) * 1740
      const wash = context.createLinearGradient(x - 130, 0, x + 130, 0)
      wash.addColorStop(0, rgba(options.accent, 0))
      wash.addColorStop(.5, rgba(options.accent, .28))
      wash.addColorStop(1, rgba(options.primary, 0))
      context.save()
      context.transform(1, 0, -.35, 1, 170, 0)
      context.fillStyle = wash
      context.fillRect(x - 130, 0, 260, HEIGHT)
      context.restore()
    }
  }

  function render(time: number, options: ShortVideoRenderOptions) {
    if (destroyed) return
    const elapsed = Math.max(0, Math.min(18, time))
    const scene = Math.min(3, Math.floor(elapsed / 4.5))
    context.globalAlpha = 1
    context.globalCompositeOperation = 'source-over'
    const sceneTime = elapsed - scene * 4.5
    if (scene > 0 && sceneTime < .5) {
      drawBackground(scene - 1, elapsed, options)
      const edge = -360 + smooth(sceneTime / .5) * 1260
      context.save()
      context.beginPath()
      context.moveTo(0, 0)
      context.lineTo(edge + 170, 0)
      context.lineTo(edge - 170, HEIGHT)
      context.lineTo(0, HEIGHT)
      context.closePath()
      context.clip()
      drawBackground(scene, elapsed, options)
      context.restore()
    } else {
      drawBackground(scene, elapsed, options)
    }
    drawStage(elapsed, options)
    drawDancer(elapsed, options)
    drawTransition(elapsed, options)
  }

  function destroy() {
    destroyed = true
    stars.length = 0
  }

  return { render, destroy }
}
