/**
 * Focused probe: login → home business → رزرو نوبت → wizard → fake checkout.
 */
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Re-run by importing helpers via spawning the main script is heavy —
// keep a minimal inline copy of the booking path for debugging.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'

const DEFAULT_SDK = process.platform === 'win32'
  ? path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk')
  : path.join(os.homedir(), 'Android', 'Sdk')
const SDK = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || DEFAULT_SDK
const ADB = process.env.ADB_PATH || path.join(SDK, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb')
const PKG = 'app.nobati.mobile'
const DUMP = process.env.ANDROID_UI_DUMP || path.join(os.tmpdir(), 'nobati-android-ui-run.xml')
const OTP = '1234'
const PHONE = '09129998888'

function adb(...args) {
  try {
    return execFileSync(ADB, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  }
  catch (e) {
    const out = String(e.stdout || '') + String(e.stderr || '')
    if (out.includes('hierarchy dumped') || out.includes('hierchary dumped')) return out.trim()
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
function tap(x, y) {
  adb('shell', 'input', 'tap', String(x), String(y))
  sleep(900)
}
function texts(nodes) {
  return nodes.filter(n => n.text).map(n => n.text).slice(0, 25)
}

// Assume already logged in from previous run OR clear+login quickly via profile
try { adb('shell', 'pm', 'clear', PKG) } catch {}
sleep(600)
adb('shell', 'am', 'start', '-n', `${PKG}/.MainActivity`)
sleep(5000)

let nodes = parseNodes(dumpUi())
const profile = nodes.filter(n => n.cy > 2000 && n.clickable).slice(-1)[0]
if (profile) tap(profile.cx, profile.cy)
sleep(1500)
nodes = parseNodes(dumpUi())
console.log('login?', texts(nodes).slice(0, 8))

const phone = nodes.find(n => n.cls.includes('EditText'))
if (phone) {
  tap(phone.cx, phone.cy)
  adb('shell', 'input', 'keyevent', 'KEYCODE_MOVE_HOME')
  for (let i = 0; i < 24; i++) adb('shell', 'input', 'keyevent', 'KEYCODE_FORWARD_DEL')
  adb('shell', 'input', 'text', PHONE)
  sleep(400)
  const send = parseNodes(dumpUi()).find(n => /دریافت کد تأیید/.test(n.text))
  if (send) tap(send.cx, send.cy)
  sleep(3500)
  nodes = parseNodes(dumpUi())
  const pins = nodes.filter(n => n.cls.includes('EditText')).sort((a, b) => a.cx - b.cx)
  for (let i = 0; i < 4 && i < pins.length; i++) {
    tap(pins[i].cx, pins[i].cy)
    adb('shell', 'input', 'text', OTP[i])
  }
  const ver = parseNodes(dumpUi()).find(n => /تأیید و ورود/.test(n.text))
  if (ver) tap(ver.cx, ver.cy)
  sleep(4500)
}

// Home → business
nodes = parseNodes(dumpUi())
const home = nodes.find(n => n.text === 'خانه' && n.cy > 1800) || nodes.find(n => /خانه/.test(n.desc) && n.cy > 1800)
if (home) tap(home.cx, home.cy)
sleep(1500)
nodes = parseNodes(dumpUi())
console.log('home:', texts(nodes).slice(0, 15))
const biz = nodes.find(n => /آرایشگاه نمونه نوبتی/.test(n.text + n.desc))
if (!biz) {
  console.log('FAIL no biz')
  process.exit(1)
}
tap(biz.cx, biz.cy)
sleep(2500)
nodes = parseNodes(dumpUi())
console.log('business:', texts(nodes).slice(0, 20))
const book = nodes.find(n => /رزرو نوبت/.test(n.text))
if (!book) {
  console.log('FAIL no رزرو نوبت')
  process.exit(2)
}
tap(book.cx, book.cy)
sleep(2500)

for (let i = 0; i < 12; i++) {
  nodes = parseNodes(dumpUi())
  console.log(`step${i}:`, texts(nodes).slice(0, 12))
  if (nodes.some(n => /تأیید و ثبت رزرو/.test(n.text))) break
  if (nodes.some(n => /انتخاب خدمت/.test(n.text))) {
    const svc = nodes.find(n => n.clickable && n.cy > 450 && n.cy < 1900 && n.text && !/ادامه|بازگشت|انتخاب خدمت|نوبتی|Notifications/.test(n.text))
    if (svc) {
      console.log('tap svc', svc.text)
      tap(svc.cx, svc.cy)
    }
  }
  else if (nodes.some(n => /انتخاب متخصص/.test(n.text))) {
    const e = nodes.find(n => /فرقی نمی‌کند/.test(n.text + n.desc)) || nodes.find(n => n.clickable && n.cy > 500 && n.text && !/ادامه/.test(n.text))
    if (e) tap(e.cx, e.cy)
  }
  else if (nodes.some(n => /انتخاب تاریخ/.test(n.text))) {
    const d = nodes.find(n => n.clickable && n.cy > 450 && n.cy < 1600 && (/قابل رزرو/.test(n.desc) || /^\d{1,2}$/.test((n.text || '').trim())))
      || nodes.find(n => n.clickable && /\d/.test(n.text || n.desc) && n.cy > 500 && n.cy < 1400)
    if (d) {
      console.log('tap day', d.text, d.desc)
      tap(d.cx, d.cy)
    }
  }
  else if (nodes.some(n => /انتخاب زمان/.test(n.text))) {
    const s = nodes.find(n => n.clickable && /قابل رزرو/.test(n.desc)) || nodes.find(n => n.clickable && /:/.test(n.text || n.desc) && n.cy > 500)
    if (s) {
      console.log('tap slot', s.text, s.desc)
      tap(s.cx, s.cy)
    }
  }
  const cont = parseNodes(dumpUi()).find(n => n.text === 'ادامه' || /^ادامه$/.test(n.text))
  if (cont) tap(cont.cx, cont.cy)
  else {
    const c2 = parseNodes(dumpUi()).find(n => /ادامه/.test(n.text) && n.clickable)
    if (c2) tap(c2.cx, c2.cy)
  }
  sleep(1400)
}

nodes = parseNodes(dumpUi())
const confirm = nodes.find(n => /تأیید و ثبت رزرو/.test(n.text))
console.log('confirm?', !!confirm, texts(nodes).slice(0, 15))
if (!confirm) process.exit(3)
tap(confirm.cx, confirm.cy)
sleep(7000)
nodes = parseNodes(dumpUi())
console.log('after confirm:', texts(nodes).slice(0, 20))
const checkout = nodes.some(n => /درگاه آزمایشی|پرداخت موفق|انصراف از پرداخت/.test(n.text + n.desc))
console.log('checkout=', checkout)
process.exit(checkout ? 0 : 4)
