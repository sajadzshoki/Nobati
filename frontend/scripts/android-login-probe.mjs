/**
 * Quick login probe for AVD — opens profile tab first (guest home has no login form).
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const DEFAULT_SDK = process.platform === 'win32'
  ? path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk')
  : path.join(os.homedir(), 'Android', 'Sdk')
const SDK = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || DEFAULT_SDK
const ADB = process.env.ADB_PATH || path.join(SDK, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb')
const PKG = 'app.nobati.mobile'
const DUMP = process.env.ANDROID_UI_DUMP || path.join(os.tmpdir(), 'nobati-android-ui-run.xml')
const PHONE = '09127777777'
const OTP = '1234'

function adb(...args) {
  try {
    return execFileSync(ADB, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  }
  catch (e) {
    const out = String(e.stdout || '') + String(e.stderr || '')
    if (out.includes('hierchary dumped') || out.includes('hierarchy dumped')) return out.trim()
    throw e
  }
}
function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}
function dumpUi() {
  adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
  adb('pull', '/sdcard/ui.xml', DUMP)
  return fs.readFileSync(DUMP, 'utf8')
}
function parseNodes(xml) {
  const nodes = []
  const re = /<node\b([^>]*)\/?>/g
  let m
  while ((m = re.exec(xml))) {
    const attrs = m[1]
    const get = (name) => {
      const am = attrs.match(new RegExp(`${name}="([^"]*)"`))
      return am ? am[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"') : ''
    }
    const bounds = get('bounds')
    const bm = bounds.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/)
    nodes.push({
      text: get('text'),
      desc: get('content-desc'),
      cls: get('class'),
      clickable: get('clickable') === 'true',
      cx: bm ? Math.floor((+bm[1] + +bm[3]) / 2) : 0,
      cy: bm ? Math.floor((+bm[2] + +bm[4]) / 2) : 0,
    })
  }
  return nodes
}

adb('logcat', '-c')
try { adb('shell', 'pm', 'clear', PKG) } catch {}
sleep(800)
adb('shell', 'am', 'start', '-n', `${PKG}/.MainActivity`)
sleep(5500)

let nodes = []
for (let i = 0; i < 8; i++) {
  nodes = parseNodes(dumpUi())
  if (nodes.some(n => n.text)) break
  sleep(800)
}
console.log('home:', nodes.filter(n => n.text).map(n => n.text).slice(0, 12))

const profile = nodes.find(n => /پروفایل|حساب/.test(n.text + n.desc) && n.cy > 1800)
  || nodes.filter(n => n.cy > 2000 && n.clickable).slice(-1)[0]
if (profile) {
  adb('shell', 'input', 'tap', String(profile.cx), String(profile.cy))
  sleep(1800)
}
nodes = parseNodes(dumpUi())
console.log('profile:', nodes.filter(n => n.text).map(n => n.text).slice(0, 15))

const login = nodes.find(n => /ورود/.test(n.text + n.desc) && n.cx > 0)
if (login) {
  adb('shell', 'input', 'tap', String(login.cx), String(login.cy))
  sleep(2000)
}
nodes = parseNodes(dumpUi())
console.log('login page:', nodes.filter(n => n.text).map(n => n.text).slice(0, 15))

const phone = nodes.find(n => n.cls.includes('EditText') && n.cx > 0)
if (!phone) {
  console.log('FAIL no phone')
  process.exit(1)
}
adb('shell', 'input', 'tap', String(phone.cx), String(phone.cy))
sleep(300)
adb('shell', 'input', 'keyevent', 'KEYCODE_MOVE_HOME')
for (let i = 0; i < 24; i++) adb('shell', 'input', 'keyevent', 'KEYCODE_FORWARD_DEL')
adb('shell', 'input', 'text', PHONE)
sleep(500)

nodes = parseNodes(dumpUi())
const send = nodes.find(n => /دریافت کد/.test(n.text))
if (!send) {
  console.log('FAIL no send', nodes.filter(n => n.text).map(n => n.text))
  process.exit(1)
}
adb('shell', 'input', 'tap', String(send.cx), String(send.cy))
sleep(4500)
nodes = parseNodes(dumpUi())
console.log('otp page:', nodes.filter(n => n.text).map(n => n.text).slice(0, 20))
const logs = adb('logcat', '-d', '-t', '100').split(/\r?\n/).filter(l =>
  /Console|Error|failed|CORS|net::|SecureStorage|OTP|auth|chromium:.*E\//i.test(l)
)
console.log('logs:\n' + logs.slice(-25).join('\n'))

if (!nodes.some(n => /تأیید و ورود|کد/.test(n.text + n.desc))) process.exit(2)

const pins = nodes.filter(n => n.cls.includes('EditText') && n.cx > 0).sort((a, b) => a.cx - b.cx)
for (let i = 0; i < Math.min(4, pins.length); i++) {
  adb('shell', 'input', 'tap', String(pins[i].cx), String(pins[i].cy))
  adb('shell', 'input', 'text', OTP[i])
  sleep(200)
}
sleep(400)
nodes = parseNodes(dumpUi())
const verify = nodes.find(n => /تأیید و ورود/.test(n.text))
if (verify) adb('shell', 'input', 'tap', String(verify.cx), String(verify.cy))
sleep(5000)
nodes = parseNodes(dumpUi())
console.log('after verify:', nodes.filter(n => n.text).map(n => n.text).slice(0, 18))
const loggedIn = !nodes.some(n => /دریافت کد تأیید|کد تأیید را وارد کنید/.test(n.text))
console.log('OK login=', loggedIn)
process.exit(loggedIn ? 0 : 1)