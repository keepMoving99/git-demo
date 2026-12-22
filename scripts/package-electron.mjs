import { mkdir, mkdtemp } from 'node:fs/promises'
import path from 'node:path'
import { build } from 'electron-builder'

// Windows 会锁定运行中的 Electron 资源，每次打包使用独立目录。
const release = path.resolve('release')
await mkdir(release, { recursive: true })
const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-')
const output = await mkdtemp(path.join(release, stamp + '-'))
console.log('本次打包目录', output)

await build({
  dir: process.argv.includes('--dir'),
  config: { directories: { output } },
})
console.log('打包完成', output)
