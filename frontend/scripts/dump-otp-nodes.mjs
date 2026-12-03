import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ADB = path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk', 'platform-tools', 'adb.exe')
function adb(...a) {
  try {
    return execFileSync(ADB, a, { encoding: 'utf8' }).trim()
  }
  catch (e) {
    const o = String(e.stdout || '') + String(e.stderr || '')
    if (/hierarchy dumped|hierchary dumped/.test(o)) return o
    throw e
  }
}
adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
adb('pull', '/sdcard/ui.xml', 'D:/dev/vaqtino/android-ui-run.xml')
const xml = fs.readFileSync('D:/dev/vaqtino/android-ui-run.xml', 'utf8')
const re = /<node\b([^>]*)\/?>/g
let m
while ((m = re.exec(xml))) {
  const a = m[1]
  const g = (n) => {
    const x = a.match(new RegExp(`${n}="([^"]*)"`))
    return x ? x[1] : ''
  }
  const row = {
    text: g('text'),
    desc: g('content-desc'),
    cls: g('class'),
    clickable: g('clickable'),
    focused: g('focused'),
    bounds: g('bounds'),
  }
  if (/EditText|pin|رقم|OTP|input|digit/i.test(`${row.cls} ${row.desc} ${row.text}`) || row.cls.includes('EditText')) {
    console.log(JSON.stringify(row))
  }
}
