#!/usr/bin/env node
/**
 * scripts/gen-icon.mjs
 * 零依赖生成 electron/icon.png（256×256），图形与 public/favicon.svg 保持一致：
 * 深绿圆角底板 + 三根白色柱状图。
 * 执行方式：node scripts/gen-icon.mjs
 */
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const SIZE = 256
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.resolve(__dirname, '..', 'electron', 'icon.png')

// 圆角矩形的有符号距离：负值在内部，单位为像素。
function sdRoundRect(px, py, cx, cy, halfW, halfH, radius) {
  const dx = Math.abs(px - cx) - (halfW - radius)
  const dy = Math.abs(py - cy) - (halfH - radius)
  const ax = Math.max(dx, 0)
  const ay = Math.max(dy, 0)
  return Math.hypot(ax, ay) + Math.min(Math.max(dx, dy), 0) - radius
}

function coverage(sd) {
  // 1 像素内的边缘做平滑过渡。
  return Math.max(0, Math.min(1, 0.5 - sd))
}

// 与 favicon.svg 等比例放大的图形定义（原始 viewBox 32 → 256，×8）。
const BG = { cx: 128, cy: 128, halfW: 128, halfH: 128, radius: 80, color: [0x2e, 0x68, 0x55] }
const BARS = [
  { x: 9.5 * 8, y: 20.5 * 8, w: 5 * 8, h: 9 * 8, color: [255, 255, 255], alpha: 0.78 },
  { x: 16.5 * 8, y: 13 * 8, w: 5 * 8, h: 16 * 8, color: [255, 255, 255], alpha: 1 },
  { x: 23.5 * 8, y: 17 * 8, w: 5 * 8, h: 12 * 8, color: [255, 255, 255], alpha: 0.88 },
].map((bar) => ({
  cx: bar.x + bar.w / 2,
  cy: bar.y + bar.h / 2,
  halfW: bar.w / 2,
  halfH: bar.h / 2,
  radius: 2.5 * 8,
  color: bar.color,
  alpha: bar.alpha,
}))

const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1))
const SS = 2 // 每像素 2×2 超采样，兼顾质量与生成速度。
for (let y = 0; y < SIZE; y++) {
  const rowStart = y * (SIZE * 4 + 1)
  raw[rowStart] = 0 // PNG 过滤器类型：None
  for (let x = 0; x < SIZE; x++) {
    let r = 0, g = 0, b = 0, a = 0
    for (let sy = 0; sy < SS; sy++) {
      for (let sx = 0; sx < SS; sx++) {
        const px = x + (sx + 0.5) / SS
        const py = y + (sy + 0.5) / SS
        // alpha = 背景（不透明） × 各图形叠加
        let alpha = coverage(sdRoundRect(px, py, BG.cx, BG.cy, BG.halfW, BG.halfH, BG.radius))
        let cr = BG.color[0], cg = BG.color[1], cb = BG.color[2]
        for (const bar of BARS) {
          const barAlpha = coverage(sdRoundRect(px, py, bar.cx, bar.cy, bar.halfW, bar.halfH, bar.radius)) * bar.alpha
          if (barAlpha > 0) {
            cr = cr * (1 - barAlpha) + bar.color[0] * barAlpha
            cg = cg * (1 - barAlpha) + bar.color[1] * barAlpha
            cb = cb * (1 - barAlpha) + bar.color[2] * barAlpha
            alpha = Math.max(alpha, barAlpha)
          }
        }
        r += cr * alpha
        g += cg * alpha
        b += cb * alpha
        a += alpha
      }
    }
    const samples = SS * SS
    const pixelAlpha = a / samples
    const offset = rowStart + 1 + x * 4
    if (pixelAlpha <= 0) {
      raw[offset] = 0; raw[offset + 1] = 0; raw[offset + 2] = 0; raw[offset + 3] = 0
    } else {
      // 直通 alpha：颜色按覆盖度归一，避免边缘发绿。
      const norm = pixelAlpha
      raw[offset] = Math.round((r / samples) / norm)
      raw[offset + 1] = Math.round((g / samples) / norm)
      raw[offset + 2] = Math.round((b / samples) / norm)
      raw[offset + 3] = Math.round(pixelAlpha * 255)
    }
  }
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const out = Buffer.alloc(8 + data.length + 4)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'ascii')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}

const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(SIZE, 0)
ihdr.writeUInt32BE(SIZE, 4)
ihdr[8] = 8 // 位深
ihdr[9] = 6 // 颜色类型：RGBA
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
])

mkdirSync(path.dirname(OUT), { recursive: true })
writeFileSync(OUT, png)
console.log('✓ ' + OUT)
