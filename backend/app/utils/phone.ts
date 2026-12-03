const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const FA_DIGITS_RE = /[۰-۹]/g
const AR_DIGITS_RE = /[٠-٩]/g
const IR_MOBILE_RE = /^09\d{9}$/

export function normalizeDigits(input: string): string {
  return input
    .replace(FA_DIGITS_RE, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(AR_DIGITS_RE, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
}

/**
 * Normalize Iranian mobile to ASCII `09XXXXXXXXX`.
 * Accepts +98 / 0098 / 98 prefixes and Persian digits.
 */
export function normalizeIranianMobile(phone: string): string | null {
  let digits = normalizeDigits(phone).replace(/[\s\-()]/g, '')
  if (digits.startsWith('+')) digits = digits.slice(1)
  if (digits.startsWith('0098')) digits = `0${digits.slice(4)}`
  else if (digits.startsWith('98') && digits.length === 12) digits = `0${digits.slice(2)}`
  if (!IR_MOBILE_RE.test(digits)) return null
  return digits
}

export function isValidIranianMobile(phone: string): boolean {
  return normalizeIranianMobile(phone) !== null
}
