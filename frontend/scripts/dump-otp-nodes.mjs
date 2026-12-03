import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const DEFAULT_SDK = process.platform === 'win32'
  ? path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk')
  : path.join(os.homedir(), 'Android', 'Sdk')
const SDK = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || DEFAULT_SDK
const ADB = process.env.ADB_PATH || path.join(SDK, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb')
const DUMP = process.env.ANDROID_UI_DUMP || path.join(os.tmpdir(), 'nobati-android-ui-run.xml')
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
adb('pull', '/sdcard/ui.xml', DUMP)
const xml = fs.readFileSync(DUMP, 'utf8')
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
