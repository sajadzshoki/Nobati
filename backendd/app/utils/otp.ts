import { createHash, randomInt, timingSafeEqual } from 'node:crypto'

export function hashOtpCode(code: string, pepper: string): string {
  return createHash('sha256').update(`${pepper}:${code}`).digest('hex')
}

export function generateNumericOtp(length = 5): string {
  const max = 10 ** length
  return String(randomInt(0, max)).padStart(length, '0')
}

export function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8')
  const bb = Buffer.from(b, 'utf8')
  if (ba.length !== bb.length) return false
  return timingSafeEqual(ba, bb)
}
