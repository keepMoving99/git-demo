import fs from 'fs'
const data = fs.readFileSync('C:/Users/46842/AppData/Local/electron/Cache/electron-v36.4.0-win32-x64.zip')
let pos = data.length - 22
while (pos >= 0 && data.readUInt32LE(pos) !== 0x06054b50) pos--
const cdOffset = data.readUInt32LE(pos + 16)
const cdSize = data.readUInt32LE(pos + 12)
let cur = cdOffset
const names = []
while (cur < cdOffset + cdSize) {
  if (data.readUInt32LE(cur) !== 0x02014b50) break
  const fnLen = data.readUInt16LE(cur + 28)
  const name = data.slice(cur + 46, cur + 46 + fnLen).toString()
  if (name.endsWith('.exe')) names.push(name)
  cur += 46 + fnLen + data.readUInt16LE(cur + 30) + data.readUInt16LE(cur + 32)
}
console.log(names.join('\n') || '(no .exe found)')
